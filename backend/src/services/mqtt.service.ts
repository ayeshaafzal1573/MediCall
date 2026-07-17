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
      console.log("[MQTT] Service already initialized");
      return;
    }

    console.log("[MQTT] === INITIALIZING MQTT SERVICE ===");
    console.log(`[MQTT] Local broker: ${process.env.Local_Broker_URL || "localhost"}:${process.env.Local_Broker_PORT || "1883"}`);
    console.log(`[MQTT] Cloud broker: ${process.env.Cloud_Broker_URL || "NOT CONFIGURED"}`);

    // Initialize with local broker by default
    await this.connectLocalBroker();

    this.isInitialized = true;
    console.log("[MQTT] === MQTT SERVICE INITIALIZED ===");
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
    console.log(`[MQTT] Attempting to connect to LOCAL broker: ${brokerUrl}`);

    const options: IClientOptions = {
      clientId: `ncs-backend-local-${Date.now()}`,
      clean: true,
      reconnectPeriod: 5000,
      connectTimeout: 30000,
    };

    this.localClient = mqtt.connect(brokerUrl, options);

    this.localClient.on("connect", () => {
      console.log(`✅ [MQTT-LOCAL] Connected to broker at ${brokerUrl}`);
      this.subscribeToTopics(this.localClient!, "local");
    });

    this.localClient.on("error", (error) => {
      console.error(`❌ [MQTT-LOCAL] Connection error:`, error.message || error);
    });

    this.localClient.on("reconnect", () => {
      console.log(`🔄 [MQTT-LOCAL] Reconnecting to ${brokerUrl}...`);
    });

    this.localClient.on("offline", () => {
      console.warn(`⚠️  [MQTT-LOCAL] Broker offline - devices will use HTTP fallback`);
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
      console.warn(`⚠️  [MQTT-CLOUD] No Cloud_Broker_URL configured - skipping cloud connection`);
      return;
    }

    const brokerUrl = `mqtts://${url}:${port}`;
    console.log(`[MQTT] Attempting to connect to CLOUD broker: ${brokerUrl}`);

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
        console.log(`[MQTT-CLOUD] Loaded CA certificate: ${caPath}`);
      } catch (error) {
        console.error("❌ Error reading CA certificate:", error);
      }
    }
    if (certPath) {
      try {
        options.cert = fs.readFileSync(certPath);
        console.log(`[MQTT-CLOUD] Loaded client certificate: ${certPath}`);
      } catch (error) {
        console.error("❌ Error reading client certificate:", error);
      }
    }
    if (keyPath) {
      try {
        options.key = fs.readFileSync(keyPath);
        console.log(`[MQTT-CLOUD] Loaded client key: ${keyPath}`);
      } catch (error) {
        console.error("❌ Error reading client key:", error);
      }
    }

    this.cloudClient = mqtt.connect(brokerUrl, options);

    this.cloudClient.on("connect", () => {
      console.log(`✅ [MQTT-CLOUD] Connected to broker at ${brokerUrl}`);
      this.subscribeToTopics(this.cloudClient!, "cloud");
    });

    this.cloudClient.on("error", (error) => {
      console.error(`❌ [MQTT-CLOUD] Connection error:`, error.message || error);
    });

    this.cloudClient.on("reconnect", () => {
      console.log(`🔄 [MQTT-CLOUD] Reconnecting to ${brokerUrl}...`);
    });

    this.cloudClient.on("offline", () => {
      console.warn(`⚠️  [MQTT-CLOUD] Broker offline`);
    });

    this.cloudClient.on("message", (topic, message) => {
      this.handleMessage(topic, message);
    });
  }

  private subscribeToTopics(client: MqttClient, brokerType: BrokerType) {
    if (!client || !client.connected) {
      console.error(`❌ [MQTT-${brokerType.toUpperCase()}] Client not connected - cannot subscribe`);
      return;
    }

    // Subscribe to all device status topics
    const statusTopic = mqttTopicMapping.getStatusTopicPattern();
    console.log(`[MQTT-${brokerType.toUpperCase()}] Subscribing to status topic: ${statusTopic}`);
    client.subscribe(statusTopic, (err) => {
      if (err) {
        console.error(
          `❌ [MQTT-${brokerType.toUpperCase()}] Error subscribing to ${statusTopic}:`,
          err
        );
      } else {
        console.log(`✅ [MQTT-${brokerType.toUpperCase()}] Successfully subscribed to ${statusTopic}`);
      }
    });

    // Subscribe to all unit event topics
    const eventTopic = mqttTopicMapping.getEventTopicPattern();
    console.log(`[MQTT-${brokerType.toUpperCase()}] Subscribing to event topic: ${eventTopic}`);
    client.subscribe(eventTopic, (err) => {
      if (err) {
        console.error(
          `❌ [MQTT-${brokerType.toUpperCase()}] Error subscribing to ${eventTopic}:`,
          err
        );
      } else {
        console.log(`✅ [MQTT-${brokerType.toUpperCase()}] Successfully subscribed to ${eventTopic}`);
      }
    });
  }

  private async handleMessage(topic: string, message: Buffer) {
    try {
      const data = JSON.parse(message.toString());
      const topicInfo = mqttTopicMapping.parseTopic(topic);

      if (!topicInfo) {
        console.warn(`⚠️  [MQTT] Unknown topic format: ${topic}`);
        return;
      }

      console.log(`[MQTT] Received ${topicInfo.type} message from device: ${topicInfo.deviceId} on topic: ${topic}`);

      // Update heartbeat monitor for status messages
      if (topicInfo.type === "status" && topicInfo.deviceId) {
        heartbeatMonitorService.updateHeartbeat(topicInfo.deviceId);

        // Auto-create or update device
        try {
          const device = await prisma.device.findUnique({
            where: { deviceId: topicInfo.deviceId },
          });
          if (device) {
            const updateData: any = {
              lastSeenAt: new Date(),
              connectionStatus: "ONLINE",
            };
            if (data.ip && data.ip !== device.ipAddress) {
              updateData.ipAddress = data.ip;
            }
            await prisma.device.update({
              where: { id: device.id },
              data: updateData,
            });
          } else {
            // Auto-create device if it doesn't exist
            const newDevice = await prisma.device.create({
              data: {
                deviceId: topicInfo.deviceId,
                ipAddress: data.ip || "0.0.0.0",
                connectionStatus: "ONLINE",
                lastSeenAt: new Date(),
                lastConnectedAt: new Date(),
                status: "ACTIVE",
                totalPorts: 6,
                testMode: data.m === 0,
              },
            });
            // Create 6 default ports for the new device
            const portData = Array.from({ length: 6 }, (_, i) => ({
              deviceId: newDevice.id,
              portNumber: i + 1,
              portId: `${topicInfo.deviceId}-P${i + 1}`,
              portType: "BED" as const,
              isActive: true,
            }));
            await prisma.devicePort.createMany({ data: portData });
            console.log(`[MQTT] Auto-created device ${topicInfo.deviceId} with 6 ports`);
          }
        } catch (error) {
          console.error(`[MQTT] Error processing device ${topicInfo.deviceId}:`, error);
        }

        console.log(`[MQTT] Updated heartbeat for device: ${topicInfo.deviceId} IP: ${data.ip || 'unknown'}`);
      }

      // Broadcast via WebSocket for instant UI refresh
      // (DB writes are handled exclusively by ingestion.py)
      websocketService.broadcast({
        type: "MQTT_MESSAGE",
        topic,
        topicInfo,
        data,
        source: this.currentBroker,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ [MQTT] Error parsing MQTT message:", error);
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