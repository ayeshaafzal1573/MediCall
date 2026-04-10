import { FastifyInstance } from "fastify";
import { RolesController } from "../controllers/roles.controller";
import { requireManager, requireAdmin } from "../middleware/rbac.middleware";

export default async function rolesRoutes(fastify: FastifyInstance) {
  // Get all roles (protected, managers and above can view)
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

  // Get single role by ID (protected)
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

  // Create a new role (Admin only)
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

  // Update a role (Admin only)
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

  // Delete a role (Admin only)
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
