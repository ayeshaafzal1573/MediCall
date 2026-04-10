import { FastifyInstance } from "fastify";
import { ShiftTimingsController } from "../controllers/shiftTimings.controller";
import { requireAdmin } from "../middleware/rbac.middleware";

export default async function shiftTimingsRoutes(fastify: FastifyInstance) {
  // Get all shift timings
  fastify.get(
    "/shift-timings",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
      ],
    },
    ShiftTimingsController.getAll
  );

  // Update shift timings (Admin only)
  fastify.put(
    "/shift-timings",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireAdmin,
      ],
    },
    ShiftTimingsController.update
  );
}
