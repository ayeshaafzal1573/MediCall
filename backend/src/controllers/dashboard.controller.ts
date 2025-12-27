import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class DashboardController {
  /**
   * Get overview dashboard data
   */
  static async getOverview(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId } = validated?.query || request.query || {};

    // Get accessible stations
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    // Build where clause
    const where: any = {
      eventType: 'CALL',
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

    // Get active calls
    const activeCalls = await prisma.callEvent.findMany({
      where: {
        ...where,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
      },
      include: {
        port: {
          include: {
            device: {
              include: {
                room: {
                  include: {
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
      orderBy: [
        { status: 'asc' },
        { timestamp: 'desc' },
      ],
    });

    // Get total stats
    const totalCalls = await prisma.callEvent.count({
      where: {
        ...where,
        timestamp: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        },
      },
    });

    const resolvedCalls = await prisma.callEvent.count({
      where: {
        ...where,
        status: 'RESOLVED',
        timestamp: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      },
    });

    const avgResponseTimeResult = await prisma.callEvent.aggregate({
      where: {
        eventType: 'RESET',
        responseTimeSeconds: { not: null },
        stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
        timestamp: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      },
      _avg: {
        responseTimeSeconds: true,
      },
    });

    const avgResponseTimeSeconds = avgResponseTimeResult._avg.responseTimeSeconds || 0;

    return {
      stats: {
        activeCalls: activeCalls.length,
        totalCallsToday: totalCalls,
        avgResponseTime: Math.round(avgResponseTimeSeconds / 60 * 10) / 10, // Convert to minutes
        completionRate: totalCalls > 0 ? (resolvedCalls / totalCalls) * 100 : 0,
      },
      activeCalls,
      recentCalls: activeCalls.slice(0, 50),
    };
  }

  /**
   * Get call frequency data
   */
  static async getCallFrequency(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      eventType: 'CALL',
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

    const calls = await prisma.callEvent.findMany({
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

    // Group by date and shift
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

    calls.forEach((call) => {
      const date = new Date(call.timestamp).toISOString().split('T')[0];
      callsByShift[call.shift] = (callsByShift[call.shift] || 0) + 1;

      let trend = trends.find((t) => t.date === date);
      if (!trend) {
        trend = { date, morning: 0, evening: 0, night: 0 };
        trends.push(trend);
      }
      trend[call.shift.toLowerCase() as 'morning' | 'evening' | 'night']++;
    });

    const responseTimes = calls.map(() => 0); // Placeholder
    const responseTimeValues = responseTimes.filter((rt): rt is number => rt > 0);

    return {
      totalCalls: calls.length,
      callsByShift,
      trends,
      min: responseTimeValues.length > 0 ? Math.min(...responseTimeValues) : 0,
      max: responseTimeValues.length > 0 ? Math.max(...responseTimeValues) : 0,
      avg: responseTimeValues.length > 0
        ? responseTimeValues.reduce((a, b) => a + b, 0) / responseTimeValues.length
        : 0,
    };
  }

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

