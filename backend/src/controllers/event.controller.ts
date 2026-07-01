import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class EventController {
  /**
   * Get all events
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, eventType, status, stationId, roomId, portId } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      where.timestamp = { ...where.timestamp, gte: new Date(startDate) };
    }
    if (endDate) {
      where.timestamp = { ...where.timestamp, lte: new Date(endDate) };
    }
    if (eventType) {
      where.eventType = eventType;
    }
    if (status) {
      where.status = status;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.stationId = stationId;
    }
    if (roomId) {
      where.roomId = roomId;
    }
    if (portId) {
      where.portId = portId;
    }

    const events = await prisma.callEvent.findMany({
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
      orderBy: { timestamp: 'desc' },
      take: 1000,
    });

    return { events };
  }

  /**
   * Assign nurse to call
   */
  static async assign(request: FastifyRequest, reply: FastifyReply) {
    const { eventId } = (request.params as any);
    const { nurseName } = (request.body as any);
    const user = (request as any).user;

    const event = await prisma.callEvent.findUnique({
      where: { id: eventId },
      include: {
        room: {
          include: { station: true },
        },
      },
    });

    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    // Check access
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    if (stationIds.length > 0 && !stationIds.includes(event.room.stationId)) {
      return reply.code(403).send({ error: 'Access denied' });
    }

    // Update event
    const updatedEvent = await prisma.callEvent.update({
      where: { id: eventId },
      data: {
        assignedNurseName: nurseName,
        assignedUserId: user.id,
        status: 'IN_PROGRESS',
      },
    });

    return { event: updatedEvent };
  }

  /**
   * Reset call
   */
  static async reset(request: FastifyRequest, reply: FastifyReply) {
    const { eventId } = (request.params as any);
    const { nurseName } = (request.body as any);
    const user = (request as any).user;

    const event = await prisma.callEvent.findUnique({
      where: { id: eventId },
      include: {
        room: {
          include: { station: true },
        },
      },
    });

    if (!event || event.eventType !== 'CALL') {
      return reply.code(404).send({ error: 'Call event not found' });
    }

    // Check access
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    if (stationIds.length > 0 && !stationIds.includes(event.room.stationId)) {
      return reply.code(403).send({ error: 'Access denied' });
    }

    // Calculate response time (ensure non‑negative)
    const resetTime = new Date();
    const callTime = event.timestamp;
    const rawResponseTime = Math.floor((resetTime.getTime() - callTime.getTime()) / 1000);
    const responseTimeSeconds = Math.max(0, rawResponseTime);

    // Update event
    const updatedEvent = await prisma.callEvent.update({
      where: { id: eventId },
      data: {
        status: 'RESOLVED',
        responseTimeSeconds,
        resetBy: nurseName || event.assignedNurseName || null,
        resetAt: resetTime,
        resetUserId: user.id,
      },
    });

    return { event: updatedEvent, responseTimeSeconds };
  }

  /**
   * Log event (for SNI)
   */
  static async log(request: FastifyRequest, reply: FastifyReply) {
    const { eventId } = (request.params as any);
    const { loggedBy } = (request.body as any);
    const user = (request as any).user;

    const event = await prisma.callEvent.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    // Update event
    const updatedEvent = await prisma.callEvent.update({
      where: { id: eventId },
      data: {
        loggedBy: loggedBy || user.name,
        loggedByUserId: user.id,
      },
    });

    return { event: updatedEvent };
  }

  /**
   * Update remarks for a call event (SNI only)
   */
  static async updateRemarks(request: FastifyRequest, reply: FastifyReply) {
    const { eventId } = (request.params as any);
    const { remarks } = (request.body as any);
    const user = (request as any).user;

    const event = await prisma.callEvent.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    const updatedEvent = await prisma.callEvent.update({
      where: { id: eventId },
      data: { remarks },
    });

    return { event: updatedEvent };
  }
}

