import { FastifyInstance } from "fastify";
import { validate } from "../middleware/validation.middleware";
import { requireManager, requireRole } from "../middleware/rbac.middleware";
import {
  userListSchema,
  userGetSchema,
  userCreateSchema,
  userUpdateSchema,
  userDeleteSchema,
} from "../validations/user.validation";
import { UserController } from "../controllers/user.controller";

export default async function userRoutes(fastify: FastifyInstance) {
  // Get all users
  fastify.get(
    "/",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireRole("ADMIN", "HON", "HN"),
        validate(userListSchema),
      ],
    },
    UserController.getAll
  );

  // Get user by ID
  fastify.get(
    "/:userId",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
        validate(userGetSchema),
      ],
    },
    UserController.getById
  );

  // Create user
  fastify.post(
    "/",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
        validate(userCreateSchema),
      ],
    },
    UserController.create
  );

  // Bulk create users
  fastify.post(
    "/bulk",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
      ],
    },
    UserController.bulkCreate
  );

  // Update user
  fastify.put(
    "/:userId",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
        validate(userUpdateSchema),
      ],
    },
    UserController.update
  );

  // Delete user
  fastify.delete(
    "/:userId",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
        validate(userDeleteSchema),
      ],
    },
    UserController.delete
  );

  // Get user login logs
  fastify.get(
    "/login-logs",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireManager,
      ],
    },
    UserController.getLoginLogs
  );
}
