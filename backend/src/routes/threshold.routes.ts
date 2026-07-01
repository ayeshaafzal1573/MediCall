import { FastifyInstance } from "fastify";
import { ThresholdController } from "../controllers/threshold.controller";
import { requireAdmin } from "../middleware/rbac.middleware";

export default async function thresholdRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/threshold/outlier",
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
    ThresholdController.get
  );

  fastify.put(
    "/threshold/outlier",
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
    ThresholdController.update
  );

  fastify.get(
    "/threshold/response-time",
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
    ThresholdController.getResponseThreshold
  );

  fastify.put(
    "/threshold/response-time",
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
    ThresholdController.updateResponseThreshold
  );
}
