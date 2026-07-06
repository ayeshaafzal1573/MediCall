import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { getOutlierThreshold } from "../utils/config";
import { getShiftTimingsFromDB } from "../utils/shift";

export class OverviewController {
  /**
   * Get overview dashboard data
   */
  static async getOverview(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter } =
      validated?.query || request.query || {};

    // Get accessible stations
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    const outlierThreshold = await getOutlierThreshold();

    // Build where clause
    const where: any = {
      eventType: "CALL",
    };

    if (stationIds.length > 0) {
      where.stationId = { in: stationIds };
    }

    if (roomId) {
      const roomIds = typeof roomId === "string" ? roomId.split(",") : [roomId];
      where.roomId = { in: roomIds };
    }
    if (stationId) {
      const requestedStations = typeof stationId === "string" ? stationId.split(",") : [stationId];
      const allowedStations = stationIds.length > 0
        ? requestedStations.filter((id) => stationIds.includes(id))
        : requestedStations;
      if (allowedStations.length > 0) {
        where.stationId = { in: allowedStations };
      }
    }

    // Determine time window: use provided date range or fall back to current shift
    const timings = await getShiftTimingsFromDB();
    const timeToMinutes = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };

    let timeWindowStart: Date;
    let timeWindowEnd: Date;

    if (startDate && endDate) {
      timeWindowStart = new Date(startDate);
      timeWindowEnd = new Date(endDate);
      timeWindowEnd.setHours(23, 59, 59, 999);
    } else {
      const now = new Date();
      const hour = now.getHours();
      const minute = now.getMinutes();
      const currentMinutes = hour * 60 + minute;

      const morningStart = timeToMinutes(timings.morningStart);
      const eveningStart = timeToMinutes(timings.eveningStart);
      const nightStart = timeToMinutes(timings.nightStart);

      if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
        timeWindowStart = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.morningStart.split(":").map(Number), 0, 0
        );
        timeWindowEnd = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.morningEnd.split(":").map(Number), 0, 0
        );
      } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
        timeWindowStart = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.eveningStart.split(":").map(Number), 0, 0
        );
        timeWindowEnd = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.eveningEnd.split(":").map(Number), 0, 0
        );
      } else if (currentMinutes >= nightStart) {
        timeWindowStart = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.nightStart.split(":").map(Number), 0, 0
        );
        const nextDay = new Date(now);
        nextDay.setDate(nextDay.getDate() + 1);
        timeWindowEnd = new Date(
          nextDay.getFullYear(), nextDay.getMonth(), nextDay.getDate(),
          ...timings.nightEnd.split(":").map(Number), 0, 0
        );
      } else {
        timeWindowStart = new Date(
          now.getFullYear(), now.getMonth(), now.getDate() - 1,
          ...timings.nightStart.split(":").map(Number), 0, 0
        );
        timeWindowEnd = new Date(
          now.getFullYear(), now.getMonth(), now.getDate(),
          ...timings.nightEnd.split(":").map(Number), 0, 0
        );
      }
    }

    // Add on-time calls count: resolved calls with responseTimeSeconds < 300 seconds (5 mins)
    const onTimeCallsCount = await prisma.callEvent.count({
      where: {
        ...where,
        status: "RESOLVED",
        responseTimeSeconds: { gte: 0, lt: 300 },
        timestamp: { gte: timeWindowStart, lt: timeWindowEnd },
      },
    });

    // Determine what to fetch based on responseTimeFilter
    // "all" = All active and resolved calls of the shift
    // Other values = Resolved calls filtered by response time
    let callsQuery: any;

    if (responseTimeFilter && responseTimeFilter !== "all") {
      // Fetch RESOLVED calls filtered by response time for CURRENT SHIFT ONLY
      const responseTimeRanges: Record<
        string,
        { gte?: number; lte?: number; lt?: number; gt?: number }
      > = {
        less3: { lt: 180 }, // Less than 3 minutes (0 to 179 seconds)
        "3to5": { gte: 180, lte: 300 }, // 3-5 minutes (180 to 300 seconds)
        "5to10": { gte: 300, lte: 600 }, // 5-10 minutes (300 to 600 seconds)
        more10: { gt: 600 }, // More than 10 minutes (> 600 seconds)
      };

      const rangeFilter = responseTimeRanges[responseTimeFilter];
      if (rangeFilter) {
        // Build the resolved calls where clause
        // For resolved calls with response time filter, always use shift timestamp (not startDate/endDate)
        // Prisma comparison operators (lt, gt, gte, lte) automatically exclude null values
        const resolvedWhere: any = {
          ...where,
          status: "RESOLVED",
          responseTimeSeconds: rangeFilter, // This automatically excludes null
          timestamp: {
            gte: timeWindowStart,
            lt: timeWindowEnd,
          },
        };

        callsQuery = {
          where: resolvedWhere,
          include: {
            port: {
              include: {
                device: {
                  include: {
                    room: {
                      include: {
                        roomType: true,
                        station: {
                          include: { floor: true },
                        },
                      },
                    },
                  },
                },
              },
            },
            loggedByUser: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
          },
          orderBy: [{ timestamp: "desc" }],
        };
      }
    }

    if (!callsQuery) {
      // Fetch all calls (active and resolved) of current shift when 'all' is selected
      callsQuery = {
        where: {
          ...where,
          timestamp: {
            gte: timeWindowStart,
            lt: timeWindowEnd,
          },
        },
        include: {
          port: {
            include: {
              device: {
                include: {
                  room: {
                    include: {
                      roomType: true,
                      station: {
                        include: { floor: true },
                      },
                    },
                  },
                },
              },
            },
          },
          loggedByUser: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
        orderBy: [{ status: "asc" }, { timestamp: "desc" }],
      };
    }

    const callsRaw = await prisma.callEvent.findMany(callsQuery);

    // Map nested relations to top-level fields expected by frontend
    const activeCalls = callsRaw.map((call) => {
      const room = (call as any).port?.device?.room || null;
      const station = room?.station || null;

      return {
        ...call,
        room,
        station,
      };
    });

    // ALWAYS calculate active calls count for stats (regardless of filter)
    const activeCallsStatsWhere = {
      ...where,
      status: { in: ["PENDING", "IN_PROGRESS"] },
      timestamp: {
        gte: timeWindowStart,
        lt: timeWindowEnd,
      },
    };

    const activeCallsCountForStats = await prisma.callEvent.count({
      where: activeCallsStatsWhere,
    });

    // Get total stats for the current shift window only
    // Total Calls = All CALL events in current shift (both resolved and in-progress)
    const shiftWhere = {
      ...where,
      eventType: "CALL", // Only count CALL events, not RESET events
      timestamp: {
        gte: timeWindowStart,
        lt: timeWindowEnd,
      },
    };

    const totalCalls = await prisma.callEvent.count({
      where: shiftWhere,
    });

    // Resolved calls = CALL events that have been resolved
    const resolvedCalls = await prisma.callEvent.count({
      where: {
        ...shiftWhere,
        status: "RESOLVED",
      },
    });

    // Avg Response Time = Average of responseTimeSeconds from RESOLVED calls only (outlier removal: lte 600)
    const avgResponseTimeResult = await prisma.callEvent.aggregate({
      where: {
        ...where,
        eventType: "CALL",
        status: "RESOLVED",
        responseTimeSeconds: { not: null, lte: outlierThreshold },
        timestamp: {
          gte: timeWindowStart,
          lt: timeWindowEnd,
        },
      },
      _avg: {
        responseTimeSeconds: true,
      },
    });

    const avgResponseTimeSeconds =
      avgResponseTimeResult._avg.responseTimeSeconds || 0;

    return {
      stats: {
        activeCalls: activeCallsCountForStats, // Always use the separate active calls count
        totalCalls: totalCalls,
        onTimeCallsCount: onTimeCallsCount,
        avgResponseTime:
          avgResponseTimeSeconds > 0
            ? Math.round((avgResponseTimeSeconds / 60) * 10) / 10
            : 0, // Convert to minutes, round to 1 decimal
        completionRate: totalCalls > 0 ? (resolvedCalls / totalCalls) * 100 : 0,
      },
      activeCalls: activeCalls, // This contains active and resolved calls of the shift when 'all' is selected
      recentCalls: activeCalls.slice(0, 50),
    };
  }
}
