import { FastifyRequest, FastifyReply } from 'fastify';
import { mqttService } from '../services/mqtt.service';
import { prisma } from '../server';
import fs from 'fs';
import path from 'path';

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
  /**
   * Helper to read .env
   */
  private static readEnv() {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return {};
    
    const content = fs.readFileSync(envPath, 'utf8');
    const lines = content.split('\n');
    const env: Record<string, string> = {};
    
    for (const line of lines) {
      if (line.trim().startsWith('#') || !line.includes('=')) continue;
      const [key, ...rest] = line.split('=');
      const value = rest.join('=').trim().replace(/^["'](.*)["']$/, '$1'); // remove quotes
      if (key) env[key.trim()] = value;
    }
    return env;
  }

  /**
   * Helper to write a variable to a specific .env file
   */
  private static updateEnvFile(envPath: string, updates: Record<string, string | undefined>) {
    let content = '';
    if (fs.existsSync(envPath)) {
      content = fs.readFileSync(envPath, 'utf8');
    }

    const lines = content.split('\n');
    const resultLines: string[] = [];
    const keysHandled = new Set<string>();

    for (let line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        resultLines.push(line);
        continue;
      }

      const [key] = line.split('=');
      const cleanKey = key.trim();

      if (updates[cleanKey] !== undefined) {
        // Update the line
        const val = updates[cleanKey] || '';
        // Add quotes if it has spaces, special characters, or is the DATABASE_URL
        const needsQuotes = cleanKey === 'DATABASE_URL' || val.includes(' ') || val.includes('&') || val.includes('?');
        resultLines.push(`${cleanKey}=${needsQuotes ? `"${val}"` : val}`);
        keysHandled.add(cleanKey);
      } else {
        resultLines.push(line);
      }
    }

    // Append new keys
    for (const [key, value] of Object.entries(updates)) {
      if (!keysHandled.has(key) && value !== undefined) {
        const needsQuotes = key === 'DATABASE_URL' || value.includes(' ') || value.includes('&') || value.includes('?');
        resultLines.push(`${key}=${needsQuotes ? `"${value}"` : value}`);
      }
    }

    fs.writeFileSync(envPath, resultLines.join('\n'));
  }

  /**
   * Helper to write env-config.js for Frontend
   */
  private static updateFrontendConfig(apiUrl: string, wsUrl: string) {
    const configContent = `window.NCS_CONFIG = {\n  VITE_API_URL: "${apiUrl}",\n  VITE_WS_URL: "${wsUrl}"\n};\n`;
    
    // Potential paths for env-config.js
    const paths = [
      // Source development path
      path.resolve(process.cwd(), '../frontend/public/env-config.js'),
      // Production path (relative to backend dist in EXE)
      path.resolve(process.cwd(), '../frontend/env-config.js'),
      // Nested production path (vite dist folder)
      path.resolve(process.cwd(), '../frontend/dist/env-config.js'),
      // Root level path for some deployments
      path.resolve(process.cwd(), 'env-config.js')
    ];

    console.log(`[Config] Updating frontend config with URL: ${apiUrl}`);
    
    for (const p of paths) {
      try {
        const dir = path.dirname(p);
        if (fs.existsSync(dir)) {
          fs.writeFileSync(p, configContent);
          console.log(`[Config] Successfully updated: ${p}`);
        }
      } catch (err) {
        console.error(`[Config] Failed to update ${p}:`, err);
      }
    }
  }

  /**
   * Get broker configuration
   */
  static async getBrokerConfig(request: FastifyRequest, reply: FastifyReply) {
    try {
      const env = MqttController.readEnv();

      return {
        nodeEnv: env['NODE_ENV'] || process.env.NODE_ENV || 'development',
        host: env['HOST'] || process.env.HOST || '0.0.0.0',
        port: parseInt(env['PORT'] || process.env.PORT || '3000', 10),
        logLevel: env['LOG_LEVEL'] || process.env.LOG_LEVEL || 'info',
        jwtSecret: env['JWT_SECRET'] || process.env.JWT_SECRET || '',
        localBrokerUrl: env['Local_Broker_URL'] || process.env.Local_Broker_URL || 'localhost',
        localBrokerPort: parseInt(env['Local_Broker_PORT'] || process.env.Local_Broker_PORT || '1883', 10),
        cloudBrokerUrl: env['Cloud_Broker_URL'] || process.env.Cloud_Broker_URL || '',
        cloudBrokerPort: parseInt(env['Cloud_Broker_PORT'] || process.env.Cloud_Broker_PORT || '8883', 10),
        mqttTopicPrefix: env['MQTT_TOPIC_PREFIX'] || process.env.MQTT_TOPIC_PREFIX || 'ah/2/NCS',
        databaseUrl: env['DATABASE_URL'] || process.env.DATABASE_URL || '',
        frontendApiUrl: env['VITE_API_URL'] || process.env.VITE_API_URL || 'http://localhost:3000',
        frontendWsUrl: env['VITE_WS_URL'] || process.env.VITE_WS_URL || 'ws://localhost:3000',
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to get broker config' });
    }
  }

  /**
   * Update configuration
   */
  static async updateBrokerConfig(request: FastifyRequest, reply: FastifyReply) {
    try {
      const data = request.body as any;
      const user = (request as any).user;

      const updates: Record<string, string> = {};
      if (data.nodeEnv !== undefined) updates['NODE_ENV'] = data.nodeEnv;
      if (data.host !== undefined) updates['HOST'] = data.host;
      if (data.port !== undefined) updates['PORT'] = data.port.toString();
      if (data.logLevel !== undefined) updates['LOG_LEVEL'] = data.logLevel;
      if (data.jwtSecret !== undefined) updates['JWT_SECRET'] = data.jwtSecret;
      
      if (data.localBrokerUrl !== undefined) updates['Local_Broker_URL'] = data.localBrokerUrl;
      if (data.localBrokerPort !== undefined) updates['Local_Broker_PORT'] = data.localBrokerPort.toString();
      if (data.cloudBrokerUrl !== undefined) updates['Cloud_Broker_URL'] = data.cloudBrokerUrl || '';
      if (data.cloudBrokerPort !== undefined) updates['Cloud_Broker_PORT'] = data.cloudBrokerPort ? data.cloudBrokerPort.toString() : '';
      if (data.mqttTopicPrefix !== undefined) updates['MQTT_TOPIC_PREFIX'] = data.mqttTopicPrefix;
      if (data.databaseUrl !== undefined) updates['DATABASE_URL'] = data.databaseUrl;
      if (data.frontendApiUrl !== undefined) updates['VITE_API_URL'] = data.frontendApiUrl;
      if (data.frontendWsUrl !== undefined) updates['VITE_WS_URL'] = data.frontendWsUrl;

      // Update Backend .env
      const backendEnvPath = path.resolve(process.cwd(), '.env');
      MqttController.updateEnvFile(backendEnvPath, updates);

      // Update Frontend Dynamic Config if URL provided
      if (data.frontendApiUrl || data.frontendWsUrl) {
        const env = MqttController.readEnv(); // Get current values if one is missing
        const apiUrl = data.frontendApiUrl || env['VITE_API_URL'] || 'http://localhost:3000';
        const wsUrl = data.frontendWsUrl || env['VITE_WS_URL'] || 'ws://localhost:3000';
        MqttController.updateFrontendConfig(apiUrl, wsUrl);
      }

      // Update Ingestion Script .env
      const ingestionEnvPath = path.resolve(process.cwd(), '../ingestion-script/.env');
      const ingestionUpdates: Record<string, string> = {};
      if (data.databaseUrl !== undefined) ingestionUpdates['DATABASE_URL'] = data.databaseUrl;
      if (data.localBrokerUrl !== undefined) ingestionUpdates['Local_Broker_URL'] = data.localBrokerUrl;
      if (data.localBrokerPort !== undefined) ingestionUpdates['Local_Broker_PORT'] = data.localBrokerPort.toString();
      
      MqttController.updateEnvFile(ingestionEnvPath, ingestionUpdates);

      return {
        success: true,
        message: 'Configuration updated successfully. Some changes require a backend restart.',
        config: data,
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to update config' });
    }
  }
}

