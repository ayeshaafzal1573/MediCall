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
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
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
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
      ],
    },
    AuthController.verify
  );

  // Logout
  fastify.post(
    '/logout',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
      ],
    },
    AuthController.logout
  );

  // Check pending remarks (for SNI)
  fastify.get(
    '/pending-remarks',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
      ],
    },
    AuthController.checkPendingRemarks
  );
}
