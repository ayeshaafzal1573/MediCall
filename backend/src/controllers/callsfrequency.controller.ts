import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { getCurrentShift } from "../utils/shift";

export class CallsFrequencyController {
  /**
   * Get call frequency data
   */
  static async getCallFrequency(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId } =
      validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);
    const currentShift = getCurrentShift();
    const isShiftIncharge = user.role === "SHIFT_INCHARGE";

    // Base where clause for historical data (respects date range)
    const historicalWhere: any = {
      eventType: "CALL",
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    // For SHIFT_INCHARGE, filter historical data by their shift
    if (isShiftIncharge) {
      historicalWhere.shift = currentShift;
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
      historicalWhere.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      historicalWhere.stationId = stationId;
    }

    // Fetch historical calls for the selected date range
    const historicalCalls = await prisma.callEvent.findMany({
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

    // Get today's calls for KPI cards (current shift stats)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayEnd = new Date(today);
    todayEnd.setHours(23, 59, 59, 999);

    const currentStatsWhere: any = {
      eventType: "CALL",
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
      timestamp: {
        gte: today,
        lte: todayEnd,
      },
    };

    if (roomId) {
      currentStatsWhere.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      currentStatsWhere.stationId = stationId;
    }

    const todayCalls = await prisma.callEvent.findMany({
      where: currentStatsWhere,
    });

    // Calculate current shift stats (for KPI cards)
    const currentShiftStats: Record<string, number> = {
      MORNING: 0,
      EVENING: 0,
      NIGHT: 0,
    };

    todayCalls.forEach((call) => {
      if (call.shift) {
        currentShiftStats[call.shift] =
          (currentShiftStats[call.shift] || 0) + 1;
      }
    });

    // Group historical data by date and shift for trends
    const trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
    }> = [];

    const callsByShift: Record<string, number> = {
      MORNING: 0,
      EVENING: 0,
      NIGHT: 0,
    };

    historicalCalls.forEach((call) => {
      const date = new Date(call.timestamp).toISOString().split("T")[0];
      callsByShift[call.shift] = (callsByShift[call.shift] || 0) + 1;

      let trend = trends.find((t) => t.date === date);
      if (!trend) {
        trend = { date, morning: 0, evening: 0, night: 0 };
        trends.push(trend);
      }
      trend[call.shift.toLowerCase() as "morning" | "evening" | "night"]++;
    });

    // Sort trends by date
    trends.sort((a, b) => a.date.localeCompare(b.date));

    return {
      totalCalls: historicalCalls.length,
      callsByShift, // Historical data for the selected date range
      currentShiftStats, // Today's data for KPI cards
      trends,
      min: 0,
      max: 0,
      avg: 0,
    };
  }
}
