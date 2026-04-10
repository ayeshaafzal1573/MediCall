import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { z } from "zod";

// Validation schemas
const createFloorSchema = z.object({
  floorNumber: z.string(),
  name: z.string().optional(),
  isActive: z.boolean().default(true),
});

const updateFloorSchema = z.object({
  floorNumber: z.string().optional(),
  name: z.string().optional(),
  isActive: z.boolean().optional(),
});

export class FloorController {
  /**
   * Get all floors
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const floors = await prisma.floor.findMany({
      include: {
        _count: {
          select: {
            stations: true,
          },
        },
      },
      orderBy: {
        floorNumber: "asc",
      },
    });

    return { floors };
  }

  /**
   * Get floor by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { floorId } = request.params as any;

    const floor = await prisma.floor.findUnique({
      where: { id: floorId },
      include: {
        stations: {
          where: { isActive: true },
          include: {
            _count: {
              select: {
                rooms: true,
              },
            },
          },
        },
        _count: {
          select: {
            stations: true,
          },
        },
      },
    });

    if (!floor) {
      return reply.code(404).send({ error: "Floor not found" });
    }

    return { floor };
  }

  /**
   * Create floor
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    try {
      const data = createFloorSchema.parse(request.body);

      const floor = await prisma.floor.create({
        data,
        include: {
          _count: {
            select: {
              stations: true,
            },
          },
        },
      });

      return { floor };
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
   * Bulk create floors
   */
  static async bulkCreate(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { floors } = request.body as { floors: any[] };

      if (!floors || !Array.isArray(floors) || floors.length === 0) {
        return reply.code(400).send({ error: "No floors provided" });
      }

      const results = {
        created: 0,
        failed: 0,
        errors: [] as string[],
      };

      for (const floorData of floors) {
        try {
          const data = createFloorSchema.parse({
            floorNumber: floorData.floorNumber?.toString(),
            name: floorData.name,
            isActive: floorData.isActive ?? true,
          });

          await prisma.floor.create({ data });
          results.created++;
        } catch (err: any) {
          results.failed++;
          results.errors.push(
            `Floor ${floorData.floorNumber}: ${err.message || "Unknown error"}`
          );
        }
      }

      return {
        success: results.created > 0,
        message: `Created ${results.created} floor(s), ${results.failed} failed`,
        ...results,
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message });
    }
  }

  /**
   * Update floor
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { floorId } = request.params as any;
      const data = updateFloorSchema.parse(request.body);

      const floor = await prisma.floor.update({
        where: { id: floorId },
        data,
        include: {
          _count: {
            select: {
              stations: true,
            },
          },
        },
      });

      return { floor };
    } catch (error: any) {
      if (error.name === "ZodError") {
        return reply
          .code(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      if (error.code === "P2025") {
        return reply.code(404).send({ error: "Floor not found" });
      }
      throw error;
    }
  }

  /**
   * Delete floor
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { floorId } = request.params as any;

      await prisma.floor.delete({
        where: { id: floorId },
      });

      return { success: true };
    } catch (error: any) {
      if (error.code === "P2025") {
        return reply.code(404).send({ error: "Floor not found" });
      }
      throw error;
    }
  }
}
