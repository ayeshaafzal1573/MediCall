import { FastifyInstance } from 'fastify';
import { EscalationController } from '../controllers/escalation.controller';

export default async function escalationRoutes(fastify: FastifyInstance) {
  // Create escalation
  fastify.post(
    '/',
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
    EscalationController.create
  );

  // Get all escalations
  fastify.get(
    '/',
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
    EscalationController.getAll
  );
}
