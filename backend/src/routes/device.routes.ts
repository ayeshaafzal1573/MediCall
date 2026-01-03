import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireAdmin } from '../middleware/rbac.middleware';
import { deviceListSchema, deviceGetSchema, deviceControlSchema } from '../validations/device.validation';
import { DeviceController } from '../controllers/device.controller';

export default async function deviceRoutes(fastify: FastifyInstance) {
  // Get all devices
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
        validate(deviceListSchema),
      ],
    },
    DeviceController.getAll
  );

  // Get device by ID
  fastify.get(
    '/:deviceId',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(deviceGetSchema),
      ],
    },
    DeviceController.getById
  );

  // Get online devices
  fastify.get(
    '/online',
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
    DeviceController.getOnline
  );

  // Send control/configuration command to device (ADMIN only)
  fastify.post(
    '/:deviceId/control',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        requireAdmin,
        validate(deviceControlSchema),
      ],
    },
    DeviceController.control
  );
}
