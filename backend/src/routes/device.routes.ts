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
      preHandler: [fastify.authenticate, validate(deviceListSchema)],
    },
    DeviceController.getAll
  );

  // Get device by ID
  fastify.get(
    '/:deviceId',
    {
      preHandler: [fastify.authenticate, validate(deviceGetSchema)],
    },
    DeviceController.getById
  );

  // Get online devices
  fastify.get(
    '/online',
    {
      preHandler: [fastify.authenticate],
    },
    DeviceController.getOnline
  );

  // Send control/configuration command to device (ADMIN only)
  fastify.post(
    '/:deviceId/control',
    {
      preHandler: [
        fastify.authenticate,
        requireAdmin,
        validate(deviceControlSchema),
      ],
    },
    DeviceController.control
  );
}
