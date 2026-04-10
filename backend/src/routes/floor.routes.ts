import { FastifyInstance } from "fastify";
import { FloorController } from "../controllers/floor.controller";

export default async function floorRoutes(fastify: FastifyInstance) {
  // Auth middleware helper
  const authMiddleware = async (request: any, reply: any) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.code(401).send({ error: "Unauthorized" });
    }
  };

  // Get all floors
  fastify.get(
    "/",
    {
      preHandler: [authMiddleware],
    },
    FloorController.getAll
  );

  // Get floor by ID
  fastify.get(
    "/:floorId",
    {
      preHandler: [authMiddleware],
    },
    FloorController.getById
  );

  // Create floor
  fastify.post(
    "/",
    {
      preHandler: [authMiddleware],
    },
    FloorController.create
  );

  // Bulk create floors
  fastify.post(
    "/bulk",
    {
      preHandler: [authMiddleware],
    },
    FloorController.bulkCreate
  );

  // Update floor
  fastify.put(
    "/:floorId",
    {
      preHandler: [authMiddleware],
    },
    FloorController.update
  );

  // Delete floor
  fastify.delete(
    "/:floorId",
    {
      preHandler: [authMiddleware],
    },
    FloorController.delete
  );
}
