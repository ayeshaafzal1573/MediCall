import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { responseTimeSchema } from '../validations/dashboard.validation';
import { ResponseTimeController } from '../controllers/responsetime.controller';

export default async function responseTimeRoutes(fastify: FastifyInstance) {
  // Get response time data
  fastify.get(
    '/response-time',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(responseTimeSchema),
      ],
    },
    ResponseTimeController.getResponseTime
  );
}

