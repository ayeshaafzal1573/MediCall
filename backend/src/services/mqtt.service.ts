import mqtt, { MqttClient, IClientOptions } from 'mqtt';
import { EventEmitter } from 'events';
import { mqttTopicMapping } from '../config/mqtt.mapping';
import { websocketService } from './websocket.service';
import { heartbeatMonitorService } from './heartbeat-monitor.service';

type BrokerType = 'local' | 'cloud';

class MQTTService extends EventEmitter {
  private localClient: MqttClient | null = null;
  private cloudClient: MqttClient | null = null;
  private isInitialized = false;
  private currentBroker: BrokerType = 'local'; // Default to local broker

  async initialize() {
    if (this.isInitialized) {
      console.log('⚠️  MQTT service already initialized');
      return;
    }

    // Initialize with local broker by default
    await this.connectLocalBroker();

    this.isInitialized = true;
    console.log('✅ MQTT service initialized with local broker');
  }

  /**
   * Switch to a different broker
   */
  async switchBroker(brokerType: BrokerType): Promise<boolean> {
    if (this.currentBroker === brokerType) {
      console.log(`ℹ️  Already connected to ${brokerType} broker`);
      return true;
    }

    console.log(`🔄 Switching from ${this.currentBroker} to ${brokerType} broker...`);

    // Disconnect current broker
    await this.disconnectCurrentBroker();

    // Connect to new broker
    if (brokerType === 'local') {
      await this.connectLocalBroker();
    } else {
      await this.connectCloudBroker();
    }

    this.currentBroker = brokerType;
    console.log(`✅ Switched to ${brokerType} broker`);
    return true;
  }

  /**
   * Get current broker type
   */
  getCurrentBroker(): BrokerType {
    return this.currentBroker;
  }

  /**
   * Disconnect current broker
   */
  private async disconnectCurrentBroker() {
    if (this.currentBroker === 'local' && this.localClient) {
      this.localClient.end();
      this.localClient = null;
      console.log('🔌 Disconnected from local broker');
    } else if (this.currentBroker === 'cloud' && this.cloudClient) {
      this.cloudClient.end();
      this.cloudClient = null;
      console.log('🔌 Disconnected from cloud broker');
    }
  }

  private async connectLocalBroker() {
    const url = process.env.Local_Broker_URL || 'localhost';
    const port = parseInt(process.env.Local_Broker_PORT || '1883', 10);

    const brokerUrl = `mqtt://${url}:${port}`;

    const options: IClientOptions = {
      clientId: `ncs-backend-local-${Date.now()}`,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
    };

    console.log(`🔌 Connecting to local MQTT broker: ${brokerUrl}`);

    this.localClient = mqtt.connect(brokerUrl, options);

    this.localClient.on('connect', () => {
      console.log('✅ Connected to local MQTT broker');
      this.subscribeToTopics(this.localClient!, 'local');
    });

    this.localClient.on('error', (error) => {
      console.error('❌ Local MQTT broker error:', error);
    });

    this.localClient.on('reconnect', () => {
      console.log('🔄 Reconnecting to local MQTT broker...');
    });

    this.localClient.on('offline', () => {
      console.log('⚠️  Local MQTT broker offline');
    });

    this.localClient.on('message', (topic, message) => {
      this.handleMessage(topic, message);
    });
  }

  private async connectCloudBroker() {
    const url = process.env.Cloud_Broker_URL;
    const port = parseInt(process.env.Cloud_Broker_PORT || '8883', 10);

    if (!url) {
      console.log('ℹ️  Cloud broker not configured, skipping...');
      return;
    }

    const brokerUrl = `mqtts://${url}:${port}`;

    const fs = require('fs');
    const options: IClientOptions = {
      clientId: `ncs-backend-cloud-${Date.now()}`,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
    };

    // Add SSL/TLS certificates if provided
    if (process.env.Cloud_Broker_CA_Path) {
      try {
        options.ca = fs.readFileSync(process.env.Cloud_Broker_CA_Path);
      } catch (error) {
        console.error('❌ Error reading CA certificate:', error);
      }
    }
    if (process.env.Cloud_Broker_Client_Cert_Path) {
      try {
        options.cert = fs.readFileSync(process.env.Cloud_Broker_Client_Cert_Path);
      } catch (error) {
        console.error('❌ Error reading client certificate:', error);
      }
    }
    if (process.env.Cloud_Broker_Client_Key_Path) {
      try {
        options.key = fs.readFileSync(process.env.Cloud_Broker_Client_Key_Path);
      } catch (error) {
        console.error('❌ Error reading client key:', error);
      }
    }

    console.log(`🔌 Connecting to cloud MQTT broker: ${brokerUrl}`);

    this.cloudClient = mqtt.connect(brokerUrl, options);

    this.cloudClient.on('connect', () => {
      console.log('✅ Connected to cloud MQTT broker');
      this.subscribeToTopics(this.cloudClient!, 'cloud');
    });

    this.cloudClient.on('error', (error) => {
      console.error('❌ Cloud MQTT broker error:', error);
    });

    this.cloudClient.on('reconnect', () => {
      console.log('🔄 Reconnecting to cloud MQTT broker...');
    });

    this.cloudClient.on('offline', () => {
      console.log('⚠️  Cloud MQTT broker offline');
    });

    this.cloudClient.on('message', (topic, message) => {
      this.handleMessage(topic, message);
    });
  }

  private subscribeToTopics(client: MqttClient, brokerType: BrokerType) {
    if (!client || !client.connected) {
      console.error(`❌ ${brokerType} MQTT client not connected`);
      return;
    }

    // Subscribe to all device status topics
    const statusTopic = mqttTopicMapping.getStatusTopicPattern();
    client.subscribe(statusTopic, (err) => {
      if (err) {
        console.error(`❌ Error subscribing to ${statusTopic} on ${brokerType}:`, err);
      } else {
        console.log(`✅ Subscribed to ${brokerType}: ${statusTopic}`);
      }
    });

    // Subscribe to all unit event topics
    const eventTopic = mqttTopicMapping.getEventTopicPattern();
    client.subscribe(eventTopic, (err) => {
      if (err) {
        console.error(`❌ Error subscribing to ${eventTopic} on ${brokerType}:`, err);
      } else {
        console.log(`✅ Subscribed to ${brokerType}: ${eventTopic}`);
      }
    });
  }

  private handleMessage(topic: string, message: Buffer) {
    try {
      const data = JSON.parse(message.toString());
      const topicInfo = mqttTopicMapping.parseTopic(topic);

      if (!topicInfo) {
        console.warn(`⚠️  Unknown topic format: ${topic}`);
        return;
      }

      // Update heartbeat monitor for status messages (for HTTP fallback detection)
      // Note: Database updates (including IP address) are handled by the Python ingestion script
      if (topicInfo.type === 'status' && topicInfo.deviceId) {
        heartbeatMonitorService.updateHeartbeat(topicInfo.deviceId);
      }

      // Broadcast via WebSocket for real-time frontend updates
      websocketService.broadcast({
        type: 'MQTT_MESSAGE',
        topic,
        topicInfo,
        data,
        source: this.currentBroker,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('❌ Error parsing MQTT message:', error);
    }
  }

  publish(topic: string, payload: any) {
    // Use current broker
    const client = this.currentBroker === 'local' 
      ? this.localClient 
      : this.cloudClient;

    if (!client || !client.connected) {
      console.error(`❌ ${this.currentBroker} MQTT client not connected`);
      return false;
    }

    const message = JSON.stringify(payload);
    client.publish(topic, message, (error) => {
      if (error) {
        console.error(`❌ Error publishing to ${topic}:`, error);
      } else {
        console.log(`✅ Published to ${topic} via ${this.currentBroker} broker`);
      }
    });

    return true;
  }

  async disconnect() {
    await this.disconnectCurrentBroker();
    this.isInitialized = false;
    console.log('🔌 MQTT service disconnected');
  }
}

export const mqttService = new MQTTService();

