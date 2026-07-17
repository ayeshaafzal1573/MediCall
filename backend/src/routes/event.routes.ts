import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireRole } from '../middleware/rbac.middleware';
import { eventListSchema, eventAssignSchema, eventResetSchema, eventLogSchema, eventUpdateRemarksSchema, eventBulkUpdateRemarksSchema } from '../validations/event.validation';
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

  // Bulk update remarks (for SNI, ADMIN, HON, HN)
  fastify.post(
    '/remarks/bulk',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        requireRole('SNI', 'ADMIN', 'HON', 'HN'),
        validate(eventBulkUpdateRemarksSchema),
      ],
    },
    EventController.bulkUpdateRemarks
  );

  // Update remarks (for SNI, ADMIN, HON, HN)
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
        requireRole('SNI', 'ADMIN', 'HON', 'HN'),
        validate(eventUpdateRemarksSchema),
      ],
    },
    EventController.updateRemarks
  );

  // Get all remarks audit logs (for reporting) - MUST be before /:eventId/audit-logs
  fastify.get(
    '/audit-logs',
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
    EventController.getAllAuditLogs
  );

  // Get audit logs for a specific call event
  fastify.get(
    '/:eventId/audit-logs',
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
    EventController.getAuditLogs
  );
}
