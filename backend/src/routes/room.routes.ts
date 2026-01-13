import { FastifyPluginAsync } from "fastify";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();

// Validation schemas
const createRoomSchema = z.object({
  stationId: z.string().uuid(),
  roomNumber: z.string(),
  roomTypeId: z.string().uuid(),
  displayName: z.string().optional(),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
});

const updateRoomSchema = z.object({
  stationId: z.string().uuid().optional(),
  roomNumber: z.string().optional(),
  roomTypeId: z.string().uuid().optional(),
  displayName: z.string().optional(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

const roomRoutes: FastifyPluginAsync = async (fastify) => {
  // Get all rooms
  fastify.get("/", async (request, reply) => {
    try {
      const rooms = await prisma.room.findMany({
        include: {
          station: {
            include: {
              floor: true,
            },
          },
          roomType: true,
          devices: true,
          ports: true, // Include ports assigned to this room
        },
        orderBy: {
          roomNumber: "asc",
        },
      });

      return { rooms };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to fetch rooms" });
    }
  });

  // Get room by ID
  fastify.get("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };

      const room = await prisma.room.findUnique({
        where: { id },
        include: {
          station: {
            include: {
              floor: true,
            },
          },
          roomType: true,
          devices: {
            include: {
              ports: true,
            },
          },
        },
      });

      if (!room) {
        return reply.status(404).send({ error: "Room not found" });
      }

      return { room };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to fetch room" });
    }
  });

  // Create room
  fastify.post("/", async (request, reply) => {
    try {
      const data = createRoomSchema.parse(request.body);

      const room = await prisma.room.create({
        data,
        include: {
          station: {
            include: {
              floor: true,
            },
          },
        },
      });

      return { room };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to create room" });
    }
  });

  // Update room
  fastify.put("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const data = updateRoomSchema.parse(request.body);

      const room = await prisma.room.update({
        where: { id },
        data,
        include: {
          station: {
            include: {
              floor: true,
            },
          },
        },
      });

      return { room };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to update room" });
    }
  });

  // Delete room
  fastify.delete("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };

      await prisma.room.delete({
        where: { id },
      });

      return { success: true };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to delete room" });
    }
  });

  // Bulk create rooms (for Excel import)
  fastify.post("/bulk", async (request, reply) => {
    try {
      const { rooms } = request.body as { rooms: any[] };

      const createdRooms = await prisma.$transaction(
        rooms.map((room) =>
          prisma.room.create({
            data: createRoomSchema.parse(room),
          })
        )
      );

      return { rooms: createdRooms, count: createdRooms.length };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to bulk create rooms" });
    }
  });
};

export default roomRoutes;
