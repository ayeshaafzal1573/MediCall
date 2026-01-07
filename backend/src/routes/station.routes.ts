import { FastifyInstance } from "fastify";
import { StationController } from "../controllers/station.controller";

export default async function stationRoutes(fastify: FastifyInstance) {
  // Auth middleware helper
  const authMiddleware = async (request: any, reply: any) => {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.code(401).send({ error: "Unauthorized" });
    }
  };

  // Get all stations
  fastify.get(
    "/",
    {
      preHandler: [authMiddleware],
    },
    StationController.getAll
  );

  // Get station by ID
  fastify.get(
    "/:stationId",
    {
      preHandler: [authMiddleware],
    },
    StationController.getById
  );

  // Create station
  fastify.post(
    "/",
    {
      preHandler: [authMiddleware],
    },
    StationController.create
  );

  // Update station
  fastify.put(
    "/:stationId",
    {
      preHandler: [authMiddleware],
    },
    StationController.update
  );

  // Delete station
  fastify.delete(
    "/:stationId",
    {
      preHandler: [authMiddleware],
    },
    StationController.delete
  );

  // Bulk create stations (for Excel import)
  fastify.post(
    "/bulk",
    {
      preHandler: [authMiddleware],
    },
    StationController.bulkCreate
  );
}
