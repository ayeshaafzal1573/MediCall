import { FastifyInstance } from 'fastify';
import { StationController } from '../controllers/station.controller';

export default async function stationRoutes(fastify: FastifyInstance) {
  // Get all stations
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
    StationController.getAll
  );

  // Get station by ID
  fastify.get(
    '/:stationId',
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
    StationController.getById
  );
}

