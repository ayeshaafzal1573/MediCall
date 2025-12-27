import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { eventListSchema, eventAssignSchema, eventResetSchema, eventLogSchema } from '../validations/event.validation';
import { EventController } from '../controllers/event.controller';

export default async function eventRoutes(fastify: FastifyInstance) {
  // Get all events
  fastify.get(
    '/',
    {
      preHandler: [fastify.authenticate, validate(eventListSchema)],
    },
    EventController.getAll
  );

  // Assign nurse to call
  fastify.post(
    '/:eventId/assign',
    {
      preHandler: [fastify.authenticate, validate(eventAssignSchema)],
    },
    EventController.assign
  );

  // Reset call
  fastify.post(
    '/:eventId/reset',
    {
      preHandler: [fastify.authenticate, validate(eventResetSchema)],
    },
    EventController.reset
  );

  // Log event (for SHIFT_INCHARGE)
  fastify.post(
    '/:eventId/log',
    {
      preHandler: [
        fastify.authenticate,
        requireRole('SHIFT_INCHARGE'),
        validate(eventLogSchema),
      ],
    },
    EventController.log
  );
}
