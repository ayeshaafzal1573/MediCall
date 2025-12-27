import { FastifyInstance } from 'fastify';
import { StationController } from '../controllers/station.controller';

export default async function stationRoutes(fastify: FastifyInstance) {
  // Get all stations
  fastify.get(
    '/',
    {
      preHandler: [fastify.authenticate],
    },
    StationController.getAll
  );

  // Get station by ID
  fastify.get(
    '/:stationId',
    {
      preHandler: [fastify.authenticate],
    },
    StationController.getById
  );
}

