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
    const { startDate, endDate, eventType, status, stationId, roomId, portId, shift, loggedByUserId, responseTimeFilter } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      where.timestamp = { ...where.timestamp, gte: start };
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.timestamp = { ...where.timestamp, lte: end };
    }
    if (eventType) {
      where.eventType = eventType;
    }
    if (status) {
      if (status === "all") {
        // No filter on status
      } else {
        where.status = status;
      }
    }
    if (stationId) {
      const requestedStations = Array.isArray(stationId)
        ? stationId
        : (typeof stationId === "string" ? stationId.split(",") : [stationId]);
      const allowedStations = stationIds.length > 0
        ? requestedStations.filter((id) => stationIds.includes(id))
        : requestedStations;
      if (allowedStations.length > 0) {
        where.stationId = { in: allowedStations };
      }
    }
    if (roomId) {
      const roomIds = Array.isArray(roomId)
        ? roomId
        : (typeof roomId === "string" ? roomId.split(",") : [roomId]);
      where.roomId = { in: roomIds };
    }
    if (portId) {
      where.portId = portId;
    }
    if (shift && shift !== "all") {
      where.shift = shift;
    }
    // SNI: station filter from getUserAccessibleStations already restricts to their ward
    // Don't force loggedByUserId here — ingestion script creates calls with loggedByUserId=NULL
    // Admin/HN can filter by specific SNI via dropdown below
    if (loggedByUserId && user.role !== "SNI") {
      // Admin/HN dropdown: resolve selected user's station assignments + shift
      const inchargeAssignments = await prisma.userStationAssignment.findMany({
        where: { userId: loggedByUserId, isActive: true },
        select: { stationId: true, shift: true },
      });
      if (inchargeAssignments.length > 0) {
        const stationIdsOnly = [...new Set(inchargeAssignments.map(a => a.stationId))];
        const shiftsOnly = inchargeAssignments
          .map(a => a.shift)
          .filter((s): s is NonNullable<typeof s> => s !== null);

        if (shiftsOnly.length > 0) {
          // Has both station and shift assignments
          const stationShiftPairs = inchargeAssignments
            .filter(a => a.shift !== null)
            .map(a => ({
              stationId: a.stationId,
              shift: a.shift as string,
            }));
          if (stationShiftPairs.length > 0) {
            where.AND = (where.AND || []).concat([
              {
                OR: stationShiftPairs.map(pair => ({
                  AND: [
                    { stationId: pair.stationId },
                    { shift: pair.shift },
                  ],
                })),
              },
            ]);
          } else {
            where.stationId = { in: stationIdsOnly };
          }
        } else {
          // Station-only assignments (shift is null) — filter by station only
          where.stationId = { in: stationIdsOnly };
        }
      } else {
        where.loggedByUserId = loggedByUserId;
      }
    }
    if (responseTimeFilter && responseTimeFilter !== "all") {
      const ranges: Record<string, { gte?: number; lte?: number; lt?: number; gt?: number }> = {
        less3: { lt: 180 },
        "3to5": { gte: 180, lte: 300 },
        "5to10": { gte: 300, lte: 600 },
        more10: { gt: 600 },
      };
      if (ranges[responseTimeFilter]) {
        where.responseTimeSeconds = ranges[responseTimeFilter];
      }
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
        station: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
      take: 1000,
    });

    // Resolve shift in-charge from station assignments for events without loggedByUser
    const eventsNeedingIncharge = events.filter(e => !e.loggedByUser && e.stationId);
    if (eventsNeedingIncharge.length > 0) {
      const stationIds = [...new Set(eventsNeedingIncharge.map(e => e.stationId))];
      // Fetch assignments for these stations (shift may be null)
      const assignments = await prisma.userStationAssignment.findMany({
        where: {
          stationId: { in: stationIds },
          isActive: true,
          user: { role: 'SNI' },
        },
        include: { user: { select: { id: true, name: true, role: true } } },
      });
      // Map by station‑shift and by station only (for null shift)
      const assignmentMap = new Map<string, { id: string; name: string; role: string }>();
      const stationOnlyMap = new Map<string, { id: string; name: string; role: string }>();
      for (const a of assignments) {
        if (a.shift) {
          assignmentMap.set(`${a.stationId}-${a.shift}`, a.user);
        } else {
          // If multiple users assign to same station without shift, keep first
          if (!stationOnlyMap.has(a.stationId)) {
            stationOnlyMap.set(a.stationId, a.user);
          }
        }
      }
      for (const event of eventsNeedingIncharge) {
        const key = `${event.stationId}-${event.shift}`;
        let incharge = assignmentMap.get(key);
        if (!incharge) {
          // Fallback to station‑only assignment when shift not defined
          incharge = stationOnlyMap.get(event.stationId);
        }
        if (incharge) {
          (event as any).loggedByUser = incharge;
        }
      }
    }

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
   * Update remarks for a call event (SNI, ADMIN, HON, HN)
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

    const previousRemark = event.remarks;

    const updatedEvent = await prisma.callEvent.update({
      where: { id: eventId },
      data: { remarks },
    });

    // Create audit log entry
    try {
      await (prisma as any).remarksAuditLog.create({
        data: {
          callEventId: eventId,
          previousRemark: previousRemark || null,
          updatedRemark: remarks,
          updatedByUserId: user.id,
        },
      });
    } catch (auditErr) {
      console.error('Failed to create remarks audit log:', auditErr);
    }

    return { event: updatedEvent };
  }

  /**
   * Bulk update remarks for multiple call events in a single transaction
   */
  static async bulkUpdateRemarks(request: FastifyRequest, reply: FastifyReply) {
    const { items } = (request.body as any);
    const user = (request as any).user;

    const eventIds = items.map((i: any) => i.eventId);
    const events = await prisma.callEvent.findMany({
      where: { id: { in: eventIds } },
    });

    if (events.length === 0) {
      return reply.code(404).send({ error: 'No events found' });
    }

    const eventMap = new Map(events.map((e) => [e.id, e]));
    const auditEntries: any[] = [];
    const updateCalls: { where: { id: string }; data: { remarks: string } }[] = [];

    for (const item of items) {
      const event = eventMap.get(item.eventId);
      if (!event) continue;

      auditEntries.push({
        callEventId: item.eventId,
        previousRemark: event.remarks || null,
        updatedRemark: item.remark,
        updatedByUserId: user.id,
      });

      updateCalls.push({
        where: { id: item.eventId },
        data: { remarks: item.remark },
      });
    }

    const updatedEvents = await prisma.$transaction(async (tx) => {
      const results = await Promise.all(
        updateCalls.map((c) => tx.callEvent.update(c)),
      );
      await (tx as any).remarksAuditLog.createMany({ data: auditEntries });
      return results;
    });

    return { updated: updatedEvents.length, events: updatedEvents };
  }

  /**
   * Get audit logs for a specific call event
   */
  static async getAuditLogs(request: FastifyRequest, reply: FastifyReply) {
    const { eventId } = (request.params as any);

    const auditLogs = await (prisma as any).remarksAuditLog.findMany({
      where: { callEventId: eventId },
      include: {
        updatedByUser: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return { auditLogs };
  }

  /**
   * Get all remarks audit logs (admin/reporting)
   */
  static async getAllAuditLogs(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { startDate, endDate } = (request.query as any) || {};

    const where: any = {};

    if (startDate || endDate) {
      where.updatedAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        where.updatedAt.gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.updatedAt.lte = end;
      }
    }

    const auditLogs = await (prisma as any).remarksAuditLog.findMany({
      where,
      include: {
        updatedByUser: {
          select: { id: true, name: true, email: true },
        },
        callEvent: {
          select: {
            id: true,
            roomId: true,
            stationId: true,
            timestamp: true,
            port: {
              include: {
                device: {
                  include: {
                    room: {
                      select: { roomNumber: true, displayName: true },
                    },
                  },
                },
              },
            },
            station: {
              select: { name: true },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });

    return { auditLogs };
  }
}

