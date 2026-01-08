import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { callFrequencySchema } from '../validations/dashboard.validation';
import { CallsFrequencyController } from '../controllers/callsfrequency.controller';

export default async function callsFrequencyRoutes(fastify: FastifyInstance) {
  // Get call frequency data
  fastify.get(
    '/call-frequency',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(callFrequencySchema),
      ],
    },
    CallsFrequencyController.getCallFrequency
  );
}

