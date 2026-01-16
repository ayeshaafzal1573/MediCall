import { FastifyInstance } from 'fastify';
import { LEDIndicatorController } from '../controllers/ledIndicator.controller';

export default async function ledIndicatorRoutes(fastify: FastifyInstance) {
  // Get all LED indicator configurations
  fastify.get(
    '/led-indicators',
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
    LEDIndicatorController.getAll
  );

  // Get active LED indicator configuration
  fastify.get(
    '/led-indicators/active',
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
    LEDIndicatorController.getActive
  );

  // Get LED indicator configuration by ID
  fastify.get(
    '/led-indicators/:id',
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
    LEDIndicatorController.getById
  );

  // Create new LED indicator configuration
  fastify.post(
    '/led-indicators',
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
    LEDIndicatorController.create
  );

  // Update LED indicator configuration
  fastify.put(
    '/led-indicators/:id',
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
    LEDIndicatorController.update
  );

  // Delete LED indicator configuration
  fastify.delete(
    '/led-indicators/:id',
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
    LEDIndicatorController.delete
  );
}
