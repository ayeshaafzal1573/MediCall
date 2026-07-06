import { FastifyInstance } from "fastify";
import { RolesController } from "../controllers/roles.controller";
import { requireManager, requireAdmin } from "../middleware/rbac.middleware";

export default async function rolesRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/roles",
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
    RolesController.getAll,
  );

  fastify.get(
    "/roles/:id",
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
    RolesController.getById,
  );

  fastify.post(
    "/roles",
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
    RolesController.create,
  );

  fastify.put(
    "/roles/:id",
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
    RolesController.update,
  );

  fastify.delete(
    "/roles/:id",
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
    RolesController.delete,
  );
}
