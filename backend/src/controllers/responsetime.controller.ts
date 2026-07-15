import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { getApplicableShiftsForUser, getShiftDate } from "../utils/shift";
import { getOutlierThreshold } from "../utils/config";

export class ResponseTimeController {
  /**
   * Get response time data
   */
  static async getResponseTime(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter, loggedByUserId } =
      validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);
    const isShiftIncharge = user.role === "SNI";
    const outlierThreshold = await getOutlierThreshold();

    // Base where clause for historical data
    const historicalWhere: any = {
      status: "RESOLVED",
      responseTimeSeconds: { not: null, gte: 0 },
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    // For SNI, filter by all applicable shifts (handles cross-shift users)
    if (isShiftIncharge) {
      const applicableShifts = await getApplicableShiftsForUser(user.id);
      historicalWhere.shift = { in: applicableShifts };
    }

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      historicalWhere.timestamp = { ...historicalWhere.timestamp, gte: start };
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      historicalWhere.timestamp = { ...historicalWhere.timestamp, lte: end };
    }
    if (roomId) {
      const roomIds = Array.isArray(roomId)
        ? roomId
        : (typeof roomId === "string" ? roomId.split(",") : [roomId]);
      historicalWhere.roomId = { in: roomIds };
    }
    if (stationId) {
      const requestedStations = Array.isArray(stationId)
        ? stationId
        : (typeof stationId === "string" ? stationId.split(",") : [stationId]);
      const allowedStations = stationIds.length > 0
        ? requestedStations.filter((id) => stationIds.includes(id))
        : requestedStations;
      if (allowedStations.length > 0) {
        historicalWhere.stationId = { in: allowedStations };
      }
    }

    // Filter by loggedByUserId (shift incharge)
    if (loggedByUserId) {
      historicalWhere.loggedByUserId = loggedByUserId;
    }

    // SNI: only see their own logged calls
    if (isShiftIncharge) {
      historicalWhere.loggedByUserId = user.id;
    }

    // Filter by response time range
    if (responseTimeFilter && responseTimeFilter !== "all") {
      const ranges: Record<
        string,
        { gte?: number; lte?: number; lt?: number; gt?: number }
      > = {
        less3: { lt: 180 }, // Less than 3 minutes
        "3to5": { gte: 180, lte: 300 }, // 3-5 minutes
        "5to10": { gte: 300, lte: 600 }, // 5-10 minutes
        more10: { gt: 600 }, // More than 10 minutes
      };
      if (ranges[responseTimeFilter]) {
        historicalWhere.responseTimeSeconds = ranges[responseTimeFilter];
      }
    }

    // Fetch historical resets
    const resets = await prisma.callEvent.findMany({
      where: historicalWhere,
      include: {
        port: {
          include: {
            device: {
              include: {
                room: true,
              },
            },
          },
        },
      },
      orderBy: { timestamp: "asc" },
    });

    const responseTimes = resets
      .map((r) => r.responseTimeSeconds)
      .filter((rt): rt is number => rt !== null && rt >= 0 && rt <= outlierThreshold);

    // Group historical data by date and shift for trends
    // We need to track both sum and count to calculate averages
    const trendsData: Record<
      string,
      {
        morning: { sum: number; count: number };
        evening: { sum: number; count: number };
        night: { sum: number; count: number };
        total: { sum: number; count: number };
      }
    > = {};

    const responseTimeByShift: Record<string, { sum: number; count: number }> = {
      MORNING: { sum: 0, count: 0 },
      EVENING: { sum: 0, count: 0 },
      NIGHT: { sum: 0, count: 0 },
    };

    for (const reset of resets) {
      const responseTime = reset.responseTimeSeconds ?? 0;
      // Skip negative values and outliers
      if (responseTime < 0 || responseTime > outlierThreshold) {
        continue;
      }

      const date = await getShiftDate(new Date(reset.timestamp));

      if (responseTimeByShift[reset.shift] === undefined) {
        responseTimeByShift[reset.shift] = { sum: 0, count: 0 };
      }
      responseTimeByShift[reset.shift].sum += responseTime;
      responseTimeByShift[reset.shift].count += 1;

      if (!trendsData[date]) {
        trendsData[date] = {
          morning: { sum: 0, count: 0 },
          evening: { sum: 0, count: 0 },
          night: { sum: 0, count: 0 },
          total: { sum: 0, count: 0 },
        };
      }

      const shiftKey = reset.shift.toLowerCase() as
        | "morning"
        | "evening"
        | "night";
      trendsData[date][shiftKey].sum += responseTime;
      trendsData[date][shiftKey].count += 1;
      trendsData[date].total.sum += responseTime;
      trendsData[date].total.count += 1;
    }

    // Convert to trends array with averages
    const trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }> = Object.keys(trendsData).map((date) => {
      const data = trendsData[date];
      return {
        date,
        morning:
          data.morning.count > 0 ? data.morning.sum / data.morning.count : 0,
        evening:
          data.evening.count > 0 ? data.evening.sum / data.evening.count : 0,
        night: data.night.count > 0 ? data.night.sum / data.night.count : 0,
        total: data.total.count > 0 ? data.total.sum / data.total.count : 0,
      };
    });

    // Calculate averages for historical data per shift
    const avgResponseTimeByShift: Record<string, number> = {};
    Object.keys(responseTimeByShift).forEach((shift) => {
      const shiftData = responseTimeByShift[shift];
      avgResponseTimeByShift[shift] = shiftData.count > 0 ? shiftData.sum / shiftData.count : 0;
    });

    // Sort trends by date
    trends.sort((a, b) => a.date.localeCompare(b.date));

    return {
      avgResponseTime:
        responseTimes.length > 0
          ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
          : 0,
      responseTimeByShift: avgResponseTimeByShift, // Correct averages per shift
      trends,
      min: responseTimes.length > 0 ? Math.min(...responseTimes) : 0,
      max: responseTimes.length > 0 ? Math.max(...responseTimes) : 0,
      avg:
        responseTimes.length > 0
          ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
          : 0,
    };
  }
}
