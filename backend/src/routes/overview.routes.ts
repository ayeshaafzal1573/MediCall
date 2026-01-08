import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { overviewSchema } from '../validations/dashboard.validation';
import { OverviewController } from '../controllers/overview.controller';

export default async function overviewRoutes(fastify: FastifyInstance) {
  // Get overview dashboard data
  fastify.get(
    '/overview',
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
    OverviewController.getOverview
  );
}

