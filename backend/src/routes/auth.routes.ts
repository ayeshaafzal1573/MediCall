import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireAdmin } from '../middleware/rbac.middleware';
import { loginSchema, registerSchema } from '../validations/auth.validation';
import { AuthController } from '../controllers/auth.controller';

export default async function authRoutes(fastify: FastifyInstance) {
  // Login
  fastify.post(
    '/login',
    { preHandler: [validate(loginSchema)] },
    AuthController.login
  );

  // Register (only for ADMIN)
  fastify.post(
    '/register',
    {
      preHandler: [
        fastify.authenticate,
        requireAdmin,
        validate(registerSchema),
      ],
    },
    AuthController.register
  );

  // Verify token
  fastify.get(
    '/verify',
    {
      preHandler: [fastify.authenticate],
    },
    AuthController.verify
  );
}
