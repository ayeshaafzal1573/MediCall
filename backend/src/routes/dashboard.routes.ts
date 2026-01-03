import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { overviewSchema, callFrequencySchema, responseTimeSchema } from '../validations/dashboard.validation';
import { DashboardController } from '../controllers/dashboard.controller';

export default async function dashboardRoutes(fastify: FastifyInstance) {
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
    DashboardController.getOverview
  );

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
    DashboardController.getCallFrequency
  );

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
    DashboardController.getResponseTime
  );
}
