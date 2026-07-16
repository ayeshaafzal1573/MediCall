import mqtt, { MqttClient, IClientOptions } from "mqtt";
import { EventEmitter } from "events";
import { mqttTopicMapping } from "../config/mqtt.mapping";
import { websocketService } from "./websocket.service";
import { heartbeatMonitorService } from "./heartbeat-monitor.service";
import { prisma } from "../server";
// Dedup handled by DB unique constraint on (portId, eventType, timestamp)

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

  /**
   * Normalize a firmware-supplied deviceId string so that case/whitespace
   * differences never produce two distinct Device rows for the same
   * physical device. ALL lookups/creates for Device.deviceId must go
   * through this helper.
   */
  private normalizeDeviceId(rawDeviceId: string): string {
    return rawDeviceId.trim().toUpperCase();
  }

  /**
   * Single source of truth for "find or create" a Device + its 6 default
   * ports. Both the status-topic handler and the event-topic handler
   * (saveCallEvent) used to have their own separate find->create blocks,
   * which raced each other for a brand-new device and could each end up
   * creating a Device row. This version is atomic (upsert on the unique
   * deviceId) and shared, so there is exactly one code path that can
   * ever create a Device row.
   */
  private async findOrCreateDevice(rawDeviceId: string, data: any) {
    const deviceId = this.normalizeDeviceId(rawDeviceId);

    // upsert is atomic at the DB level against the unique constraint on
    // deviceId - unlike findFirst()+create(), two concurrent callers
    // (status handler + event handler) cannot both win and create two rows.
    const device = await prisma.device.upsert({
      where: { deviceId },
      update: {
        lastSeenAt: new Date(),
        connectionStatus: "ONLINE",
        ...(data.ip ? { ipAddress: data.ip } : {}),
      },
      create: {
        deviceId,
        ipAddress: data.ip || "0.0.0.0",
        connectionStatus: "ONLINE",
        lastSeenAt: new Date(),
        lastConnectedAt: new Date(),
        status: "ACTIVE",
        totalPorts: 6,
        testMode: data.m === 0,
      },
    });

    // Only create the 6 default ports the first time this device is seen.
    const existingPortCount = await prisma.devicePort.count({
      where: { deviceId: device.id },
    });

    if (existingPortCount === 0) {
      const portData = Array.from({ length: 6 }, (_, i) => ({
        deviceId: device.id,
        portNumber: i + 1,
        portId: `${deviceId}-P${i + 1}`,
        portType: "BED" as const,
        isActive: true,
        displayName: `Bed - ${deviceId} P${i + 1}`,
      }));
      try {
        await prisma.devicePort.createMany({ data: portData, skipDuplicates: true });
        console.log(`[MQTT] Auto-created device ${deviceId} with 6 ports`);
      } catch (err) {
        console.error(`[MQTT] Error auto-creating ports for ${deviceId}:`, err);
      }
    }

    return device;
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
        heartbeatMonitorService.updateHeartbeat(this.normalizeDeviceId(topicInfo.deviceId));

        try {
          await this.findOrCreateDevice(topicInfo.deviceId, data);
        } catch (error) {
          console.error(`[MQTT] Error processing device ${topicInfo.deviceId}:`, error);
        }

        console.log(`[MQTT] Updated heartbeat for device: ${topicInfo.deviceId} IP: ${data.ip || 'unknown'}`);
      }

      // Save CALL/RESET events to database directly
      if (topicInfo.type === "event" && topicInfo.deviceId && topicInfo.unitNum !== undefined) {
        try {
          await this.saveCallEvent(topicInfo.deviceId, topicInfo.unitNum, data, topic);
        } catch (error) {
          console.error(`[MQTT] Error saving event for device ${topicInfo.deviceId}:`, error);
        }
      }

      // Broadcast via WebSocket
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

  private async saveCallEvent(rawDeviceId: string, unitNum: number, data: any, topic: string) {
    const deviceIdStr = this.normalizeDeviceId(rawDeviceId);

    // Same shared helper as the status handler - no more separate
    // find->create block here, so no more race between the two.
    await this.findOrCreateDevice(rawDeviceId, data);

    const device = await prisma.device.findFirst({
      where: { deviceId: deviceIdStr },
      include: {
        room: true,
        ports: { where: { portNumber: unitNum } },
      },
    });

    if (!device) return;

    if (!device.room) {
      console.warn(`[MQTT] Device ${deviceIdStr} has no room assigned - cannot save event (assign room via admin panel)`);
      return;
    }

    const port = device.ports[0];
    if (!port) {
      console.warn(`[MQTT] Port ${unitNum} not found for device ${deviceIdStr}`);
      return;
    }

    const locationType: string = data.lt || 'b';
    const status: number = data.s ?? 0;
    const unixTimestamp: number = data.t || Math.floor(Date.now() / 1000);
    const eventTimestamp = new Date(unixTimestamp * 1000);
    const isActive = status === 1;
    const portType = locationType === 't' ? 'TOILET' : 'BED';
    const priority = portType === 'TOILET' ? 'HIGH' : 'NORMAL';

    // Load shift timings from DB
    const shiftConfigs = await prisma.systemConfig.findMany({
      where: { category: 'SHIFT' },
    });
    const timings: Record<string, string> = {};
    shiftConfigs.forEach((c) => { timings[c.key] = c.value; });
    const morningStart = timings['SHIFT_MORNING_START'] || '08:30';
    const morningEnd = timings['SHIFT_MORNING_END'] || '14:30';
    const eveningStart = timings['SHIFT_EVENING_START'] || '14:30';
    const eveningEnd = timings['SHIFT_EVENING_END'] || '20:30';

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    let shift: string;
    if (timeStr >= morningStart && timeStr < morningEnd) {
      shift = 'MORNING';
    } else if (timeStr >= eveningStart && timeStr < eveningEnd) {
      shift = 'EVENING';
    } else {
      shift = 'NIGHT';
    }

    if (isActive) {
      // Check for duplicate CALL event based on exact timestamp (status-agnostic)
      const existing = await prisma.callEvent.findFirst({
        where: {
          portId: port.id,
          eventType: 'CALL',
          timestamp: eventTimestamp,
        },
      });
      if (existing) {
        console.log(`⏭️ [MQTT] Skipping duplicate CALL for device ${deviceIdStr} port ${port.portId} at ${eventTimestamp.toISOString()} (already exists as ${existing.id})`);
        return;
      }

      // DB unique constraint on (portId, eventType, timestamp) acts as atomic dedup against HTTP-sync race
      try {
        await prisma.callEvent.create({
          data: {
            eventType: 'CALL',
            portId: port.id,
            deviceId: device.id,
            roomId: device.room.id,
            stationId: device.room.stationId,
            shift: shift as any,
            priority: priority as any,
            status: 'PENDING',
            timestamp: eventTimestamp,
            mqttTopic: topic,
            mqttReceivedAt: new Date(),
            mqttPublishedAt: eventTimestamp,
            syncStatus: 'SYNCED',
            wasOffline: false,
            syncedAt: new Date(),
          },
        });
        console.log(`[MQTT] Created CALL event for device ${deviceIdStr} port ${unitNum}`);
      } catch (err: any) {
        if (err.code === 'P2002') {
          console.log(`[MQTT] Skipped duplicate CALL for device ${deviceIdStr} port ${unitNum} (unique constraint collision)`);
        } else {
          throw err;
        }
      }
    } else {
      const activeCall = await prisma.callEvent.findFirst({
        where: {
          portId: port.id,
          eventType: 'CALL',
          status: { in: ['PENDING', 'IN_PROGRESS'] },
          timestamp: { lte: eventTimestamp }, // ensure call happened before reset
        },
        orderBy: { timestamp: 'desc' },
      });

      if (activeCall) {
        const timeDiff = Math.abs(eventTimestamp.getTime() - activeCall.timestamp.getTime());
        const SAFE_WINDOW_MS = 4 * 60 * 60 * 1000; // 4 hours
        if (timeDiff > SAFE_WINDOW_MS) {
          console.warn(`[MQTT] Stale reset ignored – mismatch exceeds safe window (${SAFE_WINDOW_MS / 3600000}h)`);
          return;
        }
        const responseTimeSeconds = Math.round(
          (eventTimestamp.getTime() - activeCall.timestamp.getTime()) / 1000,
        );
        await prisma.callEvent.update({
          where: { id: activeCall.id },
          data: {
            status: 'RESOLVED',
            responseTimeSeconds: Math.max(0, responseTimeSeconds),
            resetAt: eventTimestamp,
          },
        });
        console.log(`[MQTT] Resolved CALL ${activeCall.id} for device ${deviceIdStr} port ${unitNum}`);
      }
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