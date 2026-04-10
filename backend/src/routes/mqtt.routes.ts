import { FastifyInstance } from 'fastify';
import { validate } from '../middleware/validation.middleware';
import { requireAdmin } from '../middleware/rbac.middleware';
import { brokerStatusSchema, brokerConfigSchema } from '../validations/mqtt.validation';
import { MqttController } from '../controllers/mqtt.controller';

export default async function mqttRoutes(fastify: FastifyInstance) {
  // Get current broker status
  fastify.get(
    '/broker/status',
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: 'Unauthorized' });
          }
        },
        validate(brokerStatusSchema),
      ],
    },
    MqttController.getBrokerStatus
  );

  // Switch to local broker
  fastify.post(
    '/broker/switch/local',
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
      ],
    },
    MqttController.switchToLocal
  );

  // Switch to cloud broker
  fastify.post(
    '/broker/switch/cloud',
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
      ],
    },
    MqttController.switchToCloud
  );

  // Get broker configuration
  fastify.get(
    '/config',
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
      ],
    },
    MqttController.getBrokerConfig
  );

  // Update broker configuration
  fastify.put(
    '/config',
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
        validate(brokerConfigSchema),
      ],
    },
    MqttController.updateBrokerConfig
  );
}
