import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class LEDController {
  /**
   * Get LED dashboard data
   * Note: LED dashboard currently uses events API endpoint
   * This controller can be extended in the future if needed
   */
  static async getLED(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      eventType: 'CALL',
      status: { in: ['PENDING', 'IN_PROGRESS'] },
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

    const activeCalls = await prisma.callEvent.findMany({
      where,
      include: {
        port: {
          include: {
            device: {
              include: {
                room: {
                  include: {
                    roomType: {
                      select: {
                        id: true,
                        code: true,
                        name: true,
                        shortName: true,
                      },
                    },
                    station: {
                      include: { floor: true },
                    },
                  },
                },
              },
            },
          },
        },
        room: {
          include: {
            roomType: {
              select: {
                id: true,
                code: true,
                name: true,
                shortName: true,
              },
            },
            station: {
              include: { floor: true },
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

    // Map nested relations to top-level fields
    const calls = activeCalls.map((call) => {
      const room = (call as any).port?.device?.room || null;
      const station = room?.station || null;

      return {
        ...call,
        room,
        station,
      };
    });

    return {
      activeCalls: calls,
      totalActiveCalls: calls.length,
    };
  }
}

