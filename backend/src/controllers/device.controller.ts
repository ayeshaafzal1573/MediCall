import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';
import { mqttService } from '../services/mqtt.service';
import { mqttTopicMapping } from '../config/mqtt.mapping';

export class DeviceController {
  /**
   * Get all devices
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { stationId, status, connectionStatus } = validated?.query || request.query || {};
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      room: {
        stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
      },
    };

    if (status) {
      where.status = status;
    }
    if (connectionStatus) {
      where.connectionStatus = connectionStatus;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.room = { stationId };
    }

    const devices = await prisma.device.findMany({
      where,
      include: {
        room: {
          include: {
            station: {
              include: { floor: true },
            },
          },
        },
        ports: {
          where: { isActive: true },
        },
      },
    });

    return { devices };
  }

  /**
   * Get device by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = (request.params as any);
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        room: {
          include: {
            station: true,
          },
        },
        ports: {
          where: { isActive: true },
          orderBy: { portNumber: 'asc' },
        },
      },
    });

    if (!device) {
      return reply.code(404).send({ error: 'Device not found' });
    }

    // Check access
    if (stationIds.length > 0 && !stationIds.includes(device.room.stationId)) {
      return reply.code(403).send({ error: 'Access denied' });
    }

    return { device };
  }

  /**
   * Get online devices
   */
  static async getOnline(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const devices = await prisma.device.findMany({
      where: {
        connectionStatus: 'ONLINE',
        lastSeenAt: {
          gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
        },
        room: {
          stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
        },
      },
      include: {
        room: {
          include: {
            station: {
              include: { floor: true },
            },
          },
        },
        ports: {
          where: { isActive: true },
        },
      },
    });

    return { devices };
  }

  /**
   * Send control/configuration command to device
   */
  static async control(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = (request.params as any);
    const { lt } = (request.body as any) || {};

    const device = await prisma.device.findUnique({
      where: { deviceId },
    });

    if (!device) {
      return reply.code(404).send({ error: 'Device not found' });
    }

    // Build control topic
    const topic = mqttTopicMapping.buildControlTopic(deviceId);

    // Build payload according to embedded firmware spec
    const payload: any = {};
    if (lt) {
      payload.lt = lt;
    }

    // Publish command to current broker
    const success = mqttService.publish(topic, payload);

    if (!success) {
      return reply.code(503).send({ error: 'Failed to send command - broker not connected' });
    }

    return { success: true, topic, payload, broker: mqttService.getCurrentBroker() };
  }
}

