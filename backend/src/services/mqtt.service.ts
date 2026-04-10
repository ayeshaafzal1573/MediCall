import mqtt, { MqttClient, IClientOptions } from "mqtt";
import { EventEmitter } from "events";
import { mqttTopicMapping } from "../config/mqtt.mapping";
import { websocketService } from "./websocket.service";
import { heartbeatMonitorService } from "./heartbeat-monitor.service";
import { prisma } from "../server";

type BrokerType = "local" | "cloud";

class MQTTService extends EventEmitter {
  private localClient: MqttClient | null = null;
  private cloudClient: MqttClient | null = null;
  private isInitialized = false;
  private currentBroker: BrokerType = "local"; // Default to local broker

  async initialize() {
    if (this.isInitialized) {
      return;
    }

    // Initialize with local broker by default
    await this.connectLocalBroker();

    this.isInitialized = true;
  }

  /**
   * Switch to a different broker
   */
  async switchBroker(brokerType: BrokerType): Promise<boolean> {
    if (this.currentBroker === brokerType) {
      return true;
    }

    // Disconnect current broker
    await this.disconnectCurrentBroker();

    // Connect to new broker
    if (brokerType === "local") {
      await this.connectLocalBroker();
    } else {
      await this.connectCloudBroker();
    }

    this.currentBroker = brokerType;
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
    if (this.currentBroker === "local" && this.localClient) {
      this.localClient.end();
      this.localClient = null;
    } else if (this.currentBroker === "cloud" && this.cloudClient) {
      this.cloudClient.end();
      this.cloudClient = null;
    }
  }

  private async connectLocalBroker() {
    let url = process.env.Local_Broker_URL || "localhost";
    let port = parseInt(process.env.Local_Broker_PORT || "1883", 10);

    try {
      const dbConfig = await prisma.systemConfig.findUnique({ where: { key: 'MQTT_CONFIG' } });
      if (dbConfig) {
        const parsed = JSON.parse(dbConfig.value);
        if (parsed.localBrokerUrl) url = parsed.localBrokerUrl;
        if (parsed.localBrokerPort) port = parseInt(parsed.localBrokerPort, 10);
      }
    } catch (err) {
      console.error("Failed to load local broker config from DB:", err);
    }

    const brokerUrl = `mqtt://${url}:${port}`;

    const options: IClientOptions = {
      clientId: `ncs-backend-local-${Date.now()}`,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
    };

    this.localClient = mqtt.connect(brokerUrl, options);

    this.localClient.on("connect", () => {
      this.subscribeToTopics(this.localClient!, "local");
    });

    this.localClient.on("error", (error) => {
      console.error("❌ Local MQTT broker error:", error);
    });

    this.localClient.on("reconnect", () => {
      // Reconnecting silently
    });

    this.localClient.on("offline", () => {
      // Offline - handled by heartbeat monitor
    });

    this.localClient.on("message", (topic, message) => {
      this.handleMessage(topic, message);
    });
  }

  private async connectCloudBroker() {
    let url = process.env.Cloud_Broker_URL;
    let port = parseInt(process.env.Cloud_Broker_PORT || "8883", 10);
    let caPath = process.env.Cloud_Broker_CA_Path;
    let certPath = process.env.Cloud_Broker_Client_Cert_Path;
    let keyPath = process.env.Cloud_Broker_Client_Key_Path;

    try {
      const dbConfig = await prisma.systemConfig.findUnique({ where: { key: 'MQTT_CONFIG' } });
      if (dbConfig) {
        const parsed = JSON.parse(dbConfig.value);
        if (parsed.cloudBrokerUrl) url = parsed.cloudBrokerUrl;
        if (parsed.cloudBrokerPort) port = parseInt(parsed.cloudBrokerPort, 10);
        if (parsed.cloudBrokerCaPath) caPath = parsed.cloudBrokerCaPath;
        if (parsed.cloudBrokerClientCertPath) certPath = parsed.cloudBrokerClientCertPath;
        if (parsed.cloudBrokerClientKeyPath) keyPath = parsed.cloudBrokerClientKeyPath;
      }
    } catch (err) {
      console.error("Failed to load cloud broker config from DB:", err);
    }

    if (!url) {
      return;
    }

    const brokerUrl = `mqtts://${url}:${port}`;

    const fs = require("fs");
    const options: IClientOptions = {
      clientId: `ncs-backend-cloud-${Date.now()}`,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
    };

    // Add SSL/TLS certificates if provided
    if (caPath) {
      try {
        options.ca = fs.readFileSync(caPath);
      } catch (error) {
        console.error("❌ Error reading CA certificate:", error);
      }
    }
    if (certPath) {
      try {
        options.cert = fs.readFileSync(certPath);
      } catch (error) {
        console.error("❌ Error reading client certificate:", error);
      }
    }
    if (keyPath) {
      try {
        options.key = fs.readFileSync(keyPath);
      } catch (error) {
        console.error("❌ Error reading client key:", error);
      }
    }

    this.cloudClient = mqtt.connect(brokerUrl, options);

    this.cloudClient.on("connect", () => {
      this.subscribeToTopics(this.cloudClient!, "cloud");
    });

    this.cloudClient.on("error", (error) => {
      console.error("❌ Cloud MQTT broker error:", error);
    });

    this.cloudClient.on("reconnect", () => {
      // Reconnecting silently
    });

    this.cloudClient.on("offline", () => {
      // Offline - handled by heartbeat monitor
    });

    this.cloudClient.on("message", (topic, message) => {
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
        console.error(
          `❌ Error subscribing to ${statusTopic} on ${brokerType}:`,
          err
        );
      }
    });

    // Subscribe to all unit event topics
    const eventTopic = mqttTopicMapping.getEventTopicPattern();
    client.subscribe(eventTopic, (err) => {
      if (err) {
        console.error(
          `❌ Error subscribing to ${eventTopic} on ${brokerType}:`,
          err
        );
      }
    });
  }

  private async handleMessage(topic: string, message: Buffer) {
    try {
      const data = JSON.parse(message.toString());
      const topicInfo = mqttTopicMapping.parseTopic(topic);

      if (!topicInfo) {
        console.warn(`⚠️  Unknown topic format: ${topic}`);
        return;
      }

      // Update heartbeat monitor for status messages
      if (topicInfo.type === "status" && topicInfo.deviceId) {
        heartbeatMonitorService.updateHeartbeat(topicInfo.deviceId);
      }

      // CRITICAL FIX: Add delay for event messages to allow Python script to commit to database
      // Python script processes MQTT messages and writes to PostgreSQL
      // Without delay, WebSocket broadcast happens before DB commit completes
      if (topicInfo.type === "event") {
        // Wait 150ms for Python ingestion script to complete database write
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      // Broadcast via WebSocket AFTER database write has time to complete
      websocketService.broadcast({
        type: "MQTT_MESSAGE",
        topic,
        topicInfo,
        data,
        source: this.currentBroker,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ Error parsing MQTT message:", error);
    }
  }

  publish(topic: string, payload: any) {
    // Use current broker
    const client =
      this.currentBroker === "local" ? this.localClient : this.cloudClient;

    if (!client || !client.connected) {
      console.error(`❌ ${this.currentBroker} MQTT client not connected`);
      return false;
    }

    const message = JSON.stringify(payload);
    client.publish(topic, message, (error) => {
      if (error) {
        console.error(`❌ Error publishing to ${topic}:`, error);
      }
    });

    return true;
  }

  async disconnect() {
    await this.disconnectCurrentBroker();
    this.isInitialized = false;
  }
}

export const mqttService = new MQTTService();
