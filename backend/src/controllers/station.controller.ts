import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class StationController {
  /**
   * Get all stations (filtered by user access)
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const stations = await prisma.station.findMany({
      where: {
        id: stationIds.length > 0 ? { in: stationIds } : undefined,
        isActive: true,
      },
      include: {
        floor: true,
      },
      orderBy: {
        name: 'asc',
      },
    });

    return { stations };
  }

  /**
   * Get station by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { stationId } = (request.params as any);
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const station = await prisma.station.findUnique({
      where: { id: stationId },
      include: {
        floor: true,
        rooms: {
          where: { isActive: true },
        },
      },
    });

    if (!station) {
      return reply.code(404).send({ error: 'Station not found' });
    }

    // Check access
    if (stationIds.length > 0 && !stationIds.includes(station.id)) {
      return reply.code(403).send({ error: 'Access denied' });
    }

    return { station };
  }
}

