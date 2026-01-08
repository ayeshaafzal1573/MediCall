import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class ResponseTimeController {
  /**
   * Get response time data
   */
  static async getResponseTime(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      eventType: 'RESET',
      responseTimeSeconds: { not: null },
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      where.timestamp = { ...where.timestamp, gte: new Date(startDate) };
    }
    if (endDate) {
      where.timestamp = { ...where.timestamp, lte: new Date(endDate) };
    }
    if (roomId) {
      where.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.stationId = stationId;
    }

    // Filter by response time range
    if (responseTimeFilter && responseTimeFilter !== 'all') {
      const ranges: Record<string, { gte?: number; lte?: number; lt?: number; gt?: number }> = {
        less3: { lt: 180 }, // Less than 3 minutes
        '3to5': { gte: 180, lte: 300 }, // 3-5 minutes
        '5to10': { gte: 300, lte: 600 }, // 5-10 minutes
        more10: { gt: 600 }, // More than 10 minutes
      };
      if (ranges[responseTimeFilter]) {
        where.responseTimeSeconds = ranges[responseTimeFilter];
      }
    }

    const resets = await prisma.callEvent.findMany({
      where,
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
      orderBy: { timestamp: 'asc' },
    });

    const responseTimes = resets
      .map((r) => r.responseTimeSeconds)
      .filter((rt): rt is number => rt !== null);

    // Group by date and shift
    const trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }> = [];

    const responseTimeByShift: Record<string, number> = {
      MORNING: 0,
      EVENING: 0,
      NIGHT: 0,
    };

    resets.forEach((reset) => {
      const date = new Date(reset.timestamp).toISOString().split('T')[0];
      const responseTime = reset.responseTimeSeconds || 0;

      if (responseTimeByShift[reset.shift] === undefined) {
        responseTimeByShift[reset.shift] = 0;
      }
      responseTimeByShift[reset.shift] += responseTime;

      let trend = trends.find((t) => t.date === date);
      if (!trend) {
        trend = { date, morning: 0, evening: 0, night: 0, total: 0 };
        trends.push(trend);
      }
      trend[reset.shift.toLowerCase() as 'morning' | 'evening' | 'night'] += responseTime;
      trend.total += responseTime;
    });

    // Calculate averages
    Object.keys(responseTimeByShift).forEach((shift) => {
      const count = resets.filter((r) => r.shift === shift).length;
      if (count > 0) {
        responseTimeByShift[shift] = responseTimeByShift[shift] / count;
      }
    });

    return {
      avgResponseTime: responseTimes.length > 0
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
        : 0,
      responseTimeByShift,
      trends,
      min: responseTimes.length > 0 ? Math.min(...responseTimes) : 0,
      max: responseTimes.length > 0 ? Math.max(...responseTimes) : 0,
      avg: responseTimes.length > 0
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
        : 0,
    };
  }
}

