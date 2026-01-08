import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class CallsFrequencyController {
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
}

