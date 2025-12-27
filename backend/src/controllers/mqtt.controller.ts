import { FastifyRequest, FastifyReply } from 'fastify';
import { mqttService } from '../services/mqtt.service';

export class MqttController {
  /**
   * Get current broker status
   */
  static async getBrokerStatus(request: FastifyRequest, reply: FastifyReply) {
    const currentBroker = mqttService.getCurrentBroker();
    const mqttServiceInternal = mqttService as any;

    return {
      currentBroker,
      isConnected:
        currentBroker === 'local'
          ? mqttServiceInternal.localClient?.connected || false
          : mqttServiceInternal.cloudClient?.connected || false,
    };
  }

  /**
   * Switch to local broker
   */
  static async switchToLocal(request: FastifyRequest, reply: FastifyReply) {
    try {
      const success = await mqttService.switchBroker('local');

      if (success) {
        return {
          success: true,
          message: 'Switched to local broker',
          broker: 'local',
        };
      } else {
        return reply.code(500).send({ error: 'Failed to switch to local broker' });
      }
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to switch broker' });
    }
  }

  /**
   * Switch to cloud broker
   */
  static async switchToCloud(request: FastifyRequest, reply: FastifyReply) {
    try {
      const success = await mqttService.switchBroker('cloud');

      if (success) {
        return {
          success: true,
          message: 'Switched to cloud broker',
          broker: 'cloud',
        };
      } else {
        return reply.code(500).send({ error: 'Failed to switch to cloud broker' });
      }
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to switch broker' });
    }
  }
}

