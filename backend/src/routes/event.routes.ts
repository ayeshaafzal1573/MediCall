import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { eventListSchema, eventAssignSchema, eventResetSchema, eventLogSchema, eventUpdateRemarksSchema } from '../validations/event.validation';
import { EventController } from '../controllers/event.controller';

export default async function eventRoutes(fastify: FastifyInstance) {
  // Get all events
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
        validate(eventListSchema),
      ],
    },
    EventController.getAll
  );

  // Assign nurse to call
  fastify.post(
    '/:eventId/assign',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(eventAssignSchema),
      ],
    },
    EventController.assign
  );

  // Reset call
  fastify.post(
    '/:eventId/reset',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(eventResetSchema),
      ],
    },
    EventController.reset
  );

  // Log event (for SNI)
  fastify.post(
    '/:eventId/log',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        requireRole('SNI'),
        validate(eventLogSchema),
      ],
    },
    EventController.log
  );

  // Update remarks (for SNI)
  fastify.patch(
    '/:eventId/remarks',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        requireRole('SNI'),
        validate(eventUpdateRemarksSchema),
      ],
    },
    EventController.updateRemarks
  );
}
