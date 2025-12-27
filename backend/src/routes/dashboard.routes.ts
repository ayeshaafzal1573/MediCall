import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { overviewSchema, callFrequencySchema, responseTimeSchema } from '../validations/dashboard.validation';
import { DashboardController } from '../controllers/dashboard.controller';

export default async function dashboardRoutes(fastify: FastifyInstance) {
  // Get overview dashboard data
  fastify.get(
    '/overview',
    {
      preHandler: [fastify.authenticate, validate(overviewSchema)],
    },
    DashboardController.getOverview
  );

  // Get call frequency data
  fastify.get(
    '/call-frequency',
    {
      preHandler: [fastify.authenticate, validate(callFrequencySchema)],
    },
    DashboardController.getCallFrequency
  );

  // Get response time data
  fastify.get(
    '/response-time',
    {
      preHandler: [fastify.authenticate, validate(responseTimeSchema)],
    },
    DashboardController.getResponseTime
  );
}
