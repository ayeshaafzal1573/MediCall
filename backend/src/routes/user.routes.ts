import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireManager } from '../middleware/rbac.middleware';
import { userListSchema, userGetSchema, userCreateSchema, userUpdateSchema, userDeleteSchema } from '../validations/user.validation';
import { UserController } from '../controllers/user.controller';

export default async function userRoutes(fastify: FastifyInstance) {
  // Get all users
  fastify.get(
    '/',
    {
      preHandler: [fastify.authenticate, requireManager, validate(userListSchema)],
    },
    UserController.getAll
  );

  // Get user by ID
  fastify.get(
    '/:userId',
    {
      preHandler: [fastify.authenticate, requireManager, validate(userGetSchema)],
    },
    UserController.getById
  );

  // Create user
  fastify.post(
    '/',
    {
      preHandler: [fastify.authenticate, requireManager, validate(userCreateSchema)],
    },
    UserController.create
  );

  // Update user
  fastify.put(
    '/:userId',
    {
      preHandler: [fastify.authenticate, requireManager, validate(userUpdateSchema)],
    },
    UserController.update
  );

  // Delete user
  fastify.delete(
    '/:userId',
    {
      preHandler: [fastify.authenticate, requireManager, validate(userDeleteSchema)],
    },
    UserController.delete
  );
}
