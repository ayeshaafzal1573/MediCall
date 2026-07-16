import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";

export class EscalationController {
  /**
   * Create an escalation for an outlier call
   * HON can escalate a call that exceeded the outlier threshold for a specific nurse
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;

    // Only HON can create escalations
    if (user.role !== "HON") {
      return reply.code(403).send({ error: "Only HON can create escalations" });
    }

    const { callEventId, nurseUserId, nurseName, reason } = (request.body as any) as {
      callEventId: string;
      nurseUserId?: string;
      nurseName: string;
      reason: string;
    };

    if (!callEventId || !nurseName || !reason) {
      return reply.code(400).send({ error: "callEventId, nurseName, and reason are required" });
    }

    // Verify the call event exists
    const callEvent = await prisma.callEvent.findUnique({
      where: { id: callEventId },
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
    });

    if (!callEvent) {
      return reply.code(404).send({ error: "Call event not found" });
    }

    // Check access
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    if (stationIds.length > 0 && !stationIds.includes(callEvent.stationId)) {
      return reply.code(403).send({ error: "Access denied" });
    }

    // Create the escalation
    const escalation = await prisma.escalation.create({
      data: {
        callEventId,
        escalatedByUserId: user.id,
        nurseUserId: nurseUserId || null,
        nurseName,
        reason,
        responseTimeSeconds: callEvent.responseTimeSeconds,
        outlierThreshold: null, // Will be set from config if needed
        stationId: callEvent.stationId,
        shift: callEvent.shift,
      },
      include: {
        escalatedByUser: {
          select: { id: true, name: true, email: true },
        },
        nurseUser: {
          select: { id: true, name: true, email: true },
        },
        callEvent: {
          select: {
            id: true,
            timestamp: true,
            responseTimeSeconds: true,
            shift: true,
            status: true,
          },
        },
      },
    });

    return { escalation };
  }

  /**
   * Get all escalations with optional filters
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;

    // Only ADMIN, HON, and HN can view escalations
    if (!["ADMIN", "HON", "HN"].includes(user.role)) {
      return reply.code(403).send({ error: "Access denied" });
    }

    const { startDate, endDate, stationId, nurseUserId } = (request.query as any) || {};

    const where: any = {};

    // Access control
    const stationIds = await getUserAccessibleStations(user.id, user.role);
    if (stationIds.length > 0) {
      where.stationId = { in: stationIds };
    }

    if (stationId) {
      where.stationId = stationId;
    }

    if (nurseUserId) {
      where.nurseUserId = nurseUserId;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        where.createdAt.gte = start;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    const escalations = await prisma.escalation.findMany({
      where,
      include: {
        escalatedByUser: {
          select: { id: true, name: true, email: true },
        },
        nurseUser: {
          select: { id: true, name: true, email: true },
        },
        callEvent: {
          select: {
            id: true,
            timestamp: true,
            responseTimeSeconds: true,
            shift: true,
            status: true,
            room: {
              select: { roomNumber: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return { escalations };
  }
}
