import { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface CreateRoomTypeBody {
  code?: string;
  name: string;
  shortName?: string;
  description?: string;
}

interface UpdateRoomTypeBody {
  name?: string;
  shortName?: string;
  description?: string;
  isActive?: boolean;
}

interface RoomTypeParams {
  id: string;
}

interface GetRoomTypesQuery {
  includeInactive?: string;
}

const roomTypeRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/room-types - Get all room types
  fastify.get<{ Querystring: GetRoomTypesQuery }>(
    "/",
    async (request, reply) => {
      try {
        const { includeInactive } = request.query;

        const roomTypes = await prisma.roomTypeConfig.findMany({
          where: includeInactive === "true" ? {} : { isActive: true },
          include: {
            _count: {
              select: { rooms: true },
            },
          },
          orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        });

        return { roomTypes };
      } catch (error) {
        console.error("Error fetching room types:", error);
        reply.code(500).send({ error: "Failed to fetch room types" });
      }
    }
  );

  // GET /api/room-types/:id - Get single room type
  fastify.get<{ Params: RoomTypeParams }>("/:id", async (request, reply) => {
    try {
      const { id } = request.params;

      const roomType = await prisma.roomTypeConfig.findUnique({
        where: { id },
        include: {
          _count: {
            select: { rooms: true },
          },
        },
      });

      if (!roomType) {
        return reply.code(404).send({ error: "Room type not found" });
      }

      return { roomType };
    } catch (error) {
      console.error("Error fetching room type:", error);
      reply.code(500).send({ error: "Failed to fetch room type" });
    }
  });

  // POST /api/room-types - Create new room type
  fastify.post<{ Body: CreateRoomTypeBody }>("/", async (request, reply) => {
    try {
      const { code, name, shortName, description } = request.body;

      if (!name) {
        return reply.code(400).send({ error: "Name is required" });
      }

      // Generate code from name if not provided
      const finalCode = code || name.toUpperCase().replace(/[^A-Z0-9]/g, "_");

      // Check if code already exists
      const existing = await prisma.roomTypeConfig.findUnique({
        where: { code: finalCode },
      });

      if (existing) {
        return reply
          .code(400)
          .send({ error: "Room type with this code already exists" });
      }

      const roomType = await prisma.roomTypeConfig.create({
        data: {
          code: finalCode,
          name,
          shortName: shortName || name,
          description,
          isDefault: false,
          isActive: true,
        },
      });

      reply.code(201).send({ roomType });
    } catch (error) {
      console.error("Error creating room type:", error);
      reply.code(500).send({ error: "Failed to create room type" });
    }
  });

  // PUT /api/room-types/:id - Update room type
  fastify.put<{ Params: RoomTypeParams; Body: UpdateRoomTypeBody }>(
    "/:id",
    async (request, reply) => {
      try {
        const { id } = request.params;
        const { name, shortName, description, isActive } = request.body;

        const existing = await prisma.roomTypeConfig.findUnique({
          where: { id },
        });

        if (!existing) {
          return reply.code(404).send({ error: "Room type not found" });
        }

        const roomType = await prisma.roomTypeConfig.update({
          where: { id },
          data: {
            name: name !== undefined ? name : existing.name,
            shortName: shortName !== undefined ? shortName : existing.shortName,
            description:
              description !== undefined ? description : existing.description,
            isActive: isActive !== undefined ? isActive : existing.isActive,
          },
        });

        return { roomType };
      } catch (error) {
        console.error("Error updating room type:", error);
        reply.code(500).send({ error: "Failed to update room type" });
      }
    }
  );

  // DELETE /api/room-types/:id - Delete room type
  fastify.delete<{ Params: RoomTypeParams }>("/:id", async (request, reply) => {
    try {
      const { id } = request.params;

      const existing = await prisma.roomTypeConfig.findUnique({
        where: { id },
        include: {
          _count: {
            select: { rooms: true },
          },
        },
      });

      if (!existing) {
        return reply.code(404).send({ error: "Room type not found" });
      }

      // Check if it's a default room type
      if (existing.isDefault) {
        return reply.code(400).send({
          error:
            "Cannot delete default room types. You can deactivate them instead.",
        });
      }

      // Check if any rooms are using this type
      if (existing._count.rooms > 0) {
        return reply.code(400).send({
          error: `Cannot delete room type. ${existing._count.rooms} room(s) are using this type.`,
        });
      }

      await prisma.roomTypeConfig.delete({
        where: { id },
      });

      return { message: "Room type deleted successfully" };
    } catch (error) {
      console.error("Error deleting room type:", error);
      reply.code(500).send({ error: "Failed to delete room type" });
    }
  });
};

export default roomTypeRoutes;
