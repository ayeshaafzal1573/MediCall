import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { getOutlierThreshold, getResponseTimeThreshold } from "../utils/config";
import { getShiftTimingsFromDB } from "../utils/shift";

export class OverviewController {
  /**
   * Get overview dashboard data
   */
  static async getOverview(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter, shift: shiftFilter } =
      validated?.query || request.query || {};

    // Get accessible stations
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    const outlierThreshold = await getOutlierThreshold();
    const responseTimeThreshold = await getResponseTimeThreshold();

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

    // Shift filter support
    if (shiftFilter && shiftFilter !== "all" && ["MORNING", "EVENING", "NIGHT"].includes(shiftFilter)) {
      where.shift = shiftFilter;
    }

    // SNI: station filter from getUserAccessibleStations already restricts to their ward
    // Don't force loggedByUserId — ingestion script creates calls with loggedByUserId=NULL

    // Determine time window: use provided date range or fall back to current shift
    const timings = await getShiftTimingsFromDB();
    const timeToMinutes = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };

    let timeWindowStart: Date;
    let timeWindowEnd: Date;
    let skipTimeWindowFilter = false;

    if (startDate && endDate) {
      timeWindowStart = new Date(startDate);
      timeWindowEnd = new Date(endDate);
      timeWindowEnd.setHours(23, 59, 59, 999);
    } else if (user.role === "SNI" && !shiftFilter) {
      // SNI without explicit date range: skip timestamp filter, rely on shift filter only
      // This allows SNI to see their logged calls across all applicable shifts
      skipTimeWindowFilter = true;
      // Set dummy values (won't be used)
      timeWindowStart = new Date(0);
      timeWindowEnd = new Date();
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

    // Conditionally apply timestamp filter (SNI without date range skips it)
    const timestampFilter = skipTimeWindowFilter
      ? {}
      : { timestamp: { gte: timeWindowStart, lt: timeWindowEnd } };

    // Today's date range (00:00:00 to 23:59:59) for scoping active calls and today's stats
    const nowForToday = new Date();
    const todayStart = new Date(nowForToday.getFullYear(), nowForToday.getMonth(), nowForToday.getDate(), 0, 0, 0);
    const todayEnd = new Date(nowForToday.getFullYear(), nowForToday.getMonth(), nowForToday.getDate(), 23, 59, 59, 999);
    const todayTimestampFilter = skipTimeWindowFilter
      ? {}
      : { timestamp: { gte: todayStart, lt: todayEnd } };

    // On-time calls count: resolved calls today with responseTimeSeconds <= threshold
    const onTimeCallsCount = await prisma.callEvent.count({
      where: {
        ...where,
        status: "RESOLVED",
        responseTimeSeconds: { gte: 0, lte: responseTimeThreshold },
        ...todayTimestampFilter,
      },
    });

    // Determine what to fetch based on responseTimeFilter
    let callsQuery: any;

    if (responseTimeFilter && responseTimeFilter !== "all") {
      const responseTimeRanges: Record<
        string,
        { gte?: number; lte?: number; lt?: number; gt?: number }
      > = {
        less3: { lt: 180 },
        "3to5": { gte: 180, lte: 300 },
        "5to10": { gte: 300, lte: 600 },
        more10: { gt: 600 },
      };

      const rangeFilter = responseTimeRanges[responseTimeFilter];
      if (rangeFilter) {
        const resolvedWhere: any = {
          ...where,
          status: "RESOLVED",
          responseTimeSeconds: rangeFilter,
          ...timestampFilter,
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

    // Build the main calls query
    // Active calls (PENDING/IN_PROGRESS) always show regardless of time window
    // Resolved calls only show within the time window
    const callsInclude = {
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
    };

    if (!callsQuery) {
      if (skipTimeWindowFilter) {
        // SNI: no time window, just station filter
        callsQuery = {
          where: { ...where },
          include: callsInclude,
          orderBy: [{ status: "asc" }, { timestamp: "desc" }],
        };
      } else {
        // ADMIN/HON/HN: active calls within today, resolved within shift window
        callsQuery = {
          where: {
            ...where,
            OR: [
              { status: { in: ["PENDING", "IN_PROGRESS"] }, ...todayTimestampFilter },
              timestampFilter,
            ],
          },
          include: callsInclude,
          orderBy: [{ status: "asc" }, { timestamp: "desc" }],
        };
      }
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

    // Active calls count for stats: scoped to today (not all-time) to avoid inflated counts
    const activeCallsStatsWhere = {
      ...where,
      status: { in: ["PENDING", "IN_PROGRESS"] },
      ...todayTimestampFilter,
    };

    const activeCallsCountForStats = await prisma.callEvent.count({
      where: activeCallsStatsWhere,
    });

    // Get total stats for today (not just current shift)
    const todayWhere = {
      ...where,
      eventType: "CALL",
      ...todayTimestampFilter,
    };

    const totalCalls = await prisma.callEvent.count({
      where: todayWhere,
    });

    // Resolved calls = CALL events that have been resolved today
    const resolvedCalls = await prisma.callEvent.count({
      where: {
        ...todayWhere,
        status: "RESOLVED",
      },
    });

    // Avg Response Time = Average of responseTimeSeconds from TODAY's RESOLVED calls
    const avgResponseTimeResult = await prisma.callEvent.aggregate({
      where: {
        ...where,
        eventType: "CALL",
        status: "RESOLVED",
        responseTimeSeconds: { not: null, gte: 0 },
        ...todayTimestampFilter,
      },
      _avg: {
        responseTimeSeconds: true,
      },
    });

    const avgResponseTimeSeconds =
      avgResponseTimeResult._avg.responseTimeSeconds || 0;

    // Per-user metrics: avg response time per user (TODAY's resolved calls)
    const perUserAvgResponse = await prisma.callEvent.groupBy({
      by: ["loggedByUserId"],
      where: {
        ...where,
        eventType: "CALL",
        status: "RESOLVED",
        responseTimeSeconds: { not: null, gte: 0 },
        loggedByUserId: { not: null },
        ...todayTimestampFilter,
      },
      _avg: { responseTimeSeconds: true },
      _count: { responseTimeSeconds: true },
    });

    const userIds = perUserAvgResponse
      .map((r) => r.loggedByUserId)
      .filter((id): id is string => id !== null);
    const users = userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u.name]));

    const perUserMetrics = perUserAvgResponse.map((r) => ({
      userId: r.loggedByUserId,
      userName: userMap.get(r.loggedByUserId || "") || "Unknown",
      avgResponseTimeSeconds: r._avg.responseTimeSeconds || 0,
      callCount: r._count.responseTimeSeconds,
    }));

    return {
      stats: {
        activeCalls: activeCallsCountForStats,
        totalCalls: totalCalls,
        onTimeCallsCount: onTimeCallsCount,
        avgResponseTime:
          avgResponseTimeSeconds > 0
            ? Math.round((avgResponseTimeSeconds / 60) * 10) / 10
            : 0,
        completionRate: totalCalls > 0 ? (resolvedCalls / totalCalls) * 100 : 0,
      },
      perUserMetrics,
      config: {
        responseTimeThreshold,
        outlierThreshold,
      },
      activeCalls: activeCalls,
      recentCalls: activeCalls.slice(0, 50),
    };
  }
}
