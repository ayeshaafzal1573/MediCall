import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { overviewSchema } from '../validations/dashboard.validation';
import { LEDController } from '../controllers/led.controller';

export default async function ledRoutes(fastify: FastifyInstance) {
  // Get LED dashboard data
  fastify.get(
    '/led',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(overviewSchema),
      ],
    },
    LEDController.getLED
  );
}

