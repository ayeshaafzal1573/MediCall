import { FastifyInstance } from 'fastify';
import { NotificationController } from '../controllers/notification.controller';
import { requireAdmin } from '../middleware/rbac.middleware';

export default async function notificationRoutes(fastify: FastifyInstance) {
  // Public (Dashboard needs this)
  fastify.get('/notification-config', NotificationController.getConfig);

  // Admin Only
  fastify.patch('/notification-config/:id', { preHandler: [requireAdmin] }, NotificationController.updateConfig);
  fastify.post('/upload-audio', { preHandler: [requireAdmin] }, NotificationController.uploadAudio);
}
