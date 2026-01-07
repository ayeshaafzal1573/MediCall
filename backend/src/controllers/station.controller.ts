import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { z } from "zod";

// Validation schemas
const createStationSchema = z.object({
  floorId: z.string().uuid(),
  name: z.string(),
  description: z.string().optional(),
  screenName: z.string().optional(),
  isActive: z.boolean().default(true),
});

const updateStationSchema = z.object({
  floorId: z.string().uuid().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  screenName: z.string().optional(),
  isActive: z.boolean().optional(),
});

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
        _count: {
          select: {
            rooms: true,
          },
        },
      },
      orderBy: {
        name: "asc",
      },
    });

    return { stations };
  }

  /**
   * Get station by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { stationId } = request.params as any;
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
      return reply.code(404).send({ error: "Station not found" });
    }

    // Check access
    if (stationIds.length > 0 && !stationIds.includes(station.id)) {
      return reply.code(403).send({ error: "Access denied" });
    }

    return { station };
  }

  /**
   * Create station
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    try {
      const data = createStationSchema.parse(request.body);

      const station = await prisma.station.create({
        data,
        include: {
          floor: true,
        },
      });

      return { station };
    } catch (error: any) {
      if (error.name === "ZodError") {
        return reply
          .code(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      throw error;
    }
  }

  /**
   * Update station
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { stationId } = request.params as any;
      const data = updateStationSchema.parse(request.body);

      const station = await prisma.station.update({
        where: { id: stationId },
        data,
        include: {
          floor: true,
        },
      });

      return { station };
    } catch (error: any) {
      if (error.name === "ZodError") {
        return reply
          .code(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      if (error.code === "P2025") {
        return reply.code(404).send({ error: "Station not found" });
      }
      throw error;
    }
  }

  /**
   * Delete station
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { stationId } = request.params as any;

      await prisma.station.delete({
        where: { id: stationId },
      });

      return { success: true };
    } catch (error: any) {
      if (error.code === "P2025") {
        return reply.code(404).send({ error: "Station not found" });
      }
      throw error;
    }
  }

  /**
   * Bulk create stations (for Excel import)
   */
  static async bulkCreate(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { stations } = request.body as { stations: any[] };

      const createdStations = await prisma.$transaction(
        stations.map((station) =>
          prisma.station.create({
            data: createStationSchema.parse(station),
            include: {
              floor: true,
            },
          })
        )
      );

      return { stations: createdStations, count: createdStations.length };
    } catch (error: any) {
      if (error.name === "ZodError") {
        return reply
          .code(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      throw error;
    }
  }
}
