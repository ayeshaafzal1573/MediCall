import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireAdmin } from '../middleware/rbac.middleware';
import { brokerStatusSchema } from '../validations/mqtt.validation';
import { MqttController } from '../controllers/mqtt.controller';

export default async function mqttRoutes(fastify: FastifyInstance) {
  // Get current broker status
  fastify.get(
    '/broker/status',
    {
      preHandler: [fastify.authenticate, validate(brokerStatusSchema)],
    },
    MqttController.getBrokerStatus
  );

  // Switch to local broker
  fastify.post(
    '/broker/switch/local',
    {
      preHandler: [fastify.authenticate, requireAdmin],
    },
    MqttController.switchToLocal
  );

  // Switch to cloud broker
  fastify.post(
    '/broker/switch/cloud',
    {
      preHandler: [fastify.authenticate, requireAdmin],
    },
    MqttController.switchToCloud
  );
}
