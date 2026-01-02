import { mqttService } from './mqtt.service';
import { prisma } from '../server';
import { mqttTopicMapping } from '../config/mqtt.mapping';
import { websocketService } from './websocket.service';
import { heartbeatMonitorService } from './heartbeat-monitor.service';

interface MQTTMessage {
  topic: string;
  topicInfo: any;
  data: any;
  timestamp: Date;
}

class IngestionService {
  private isInitialized = false;

  async initialize() {
    if (this.isInitialized) {
      console.log('⚠️  Ingestion service already initialized');
      return;
    }

    // Listen to MQTT messages
    mqttService.on('message', (message: MQTTMessage) => {
      this.processMessage(message);
    });

    this.isInitialized = true;
    console.log('✅ Ingestion service initialized');
  }

  private async processMessage(message: MQTTMessage) {
    const { topic, topicInfo, data, timestamp } = message;

    try {
      if (topicInfo.type === 'status') {
        await this.processStatusMessage(topic, topicInfo, data, timestamp);
      } else if (topicInfo.type === 'event') {
        await this.processEventMessage(topic, topicInfo, data, timestamp);
      } else if (topicInfo.type === 'control') {
        await this.processControlMessage(topic, topicInfo, data, timestamp);
      }
    } catch (error) {
      console.error('❌ Error processing MQTT message:', error);
    }
  }

  /**
   * Process device status/heartbeat messages
   * Topic: ah/2/NCS/<DeviceID>/s
   */
  private async processStatusMessage(topic: string, topicInfo: any, data: any, timestamp: Date) {
    const { deviceId } = topicInfo;

    // Find device by deviceId
    const device = await prisma.device.findUnique({
      where: { deviceId },
    });

    if (!device) {
      console.warn(`⚠️  Device not found: ${deviceId}`);
      return;
    }

    // Parse payload according to embedded firmware spec
    // Payload: {ip, rs, ab, at, ntp}
    // rs = Relay Status (1=ON, 0=OFF)
    // ab = Active Beds Count
    // at = Active Toilets Count
    // ntp = Time Sync Valid (1 or 0)
    const ipAddress = data.ip || null;
    const relayStatus = data.rs === 1;
    const activeBedsCount = data.ab || 0;
    const activeToiletsCount = data.at || 0;
    const ntpSynced = data.ntp === 1;

    // Update device connection status (assume ONLINE if receiving status)
    const connectionStatus = 'ONLINE';

    await prisma.device.update({
      where: { id: device.id },
      data: {
        connectionStatus,
        lastSeenAt: timestamp,
        lastConnectedAt: timestamp,
        ipAddress: ipAddress || device.ipAddress,
        timeSyncedAt: ntpSynced ? timestamp : device.timeSyncedAt,
      },
    });

    // Update heartbeat monitor
    heartbeatMonitorService.updateHeartbeat(deviceId);

    // Create heartbeat record
    await prisma.deviceHeartbeat.create({
      data: {
        deviceId: device.id,
        connectionStatus,
        wifiConnected: true, // If receiving status, WiFi is connected
        mqttConnected: true,  // If receiving status, MQTT is connected
        ntpSynced: ntpSynced,
        apModeActive: false,
        ipAddress: ipAddress,
        mqttTopic: topic,
        receivedAt: timestamp,
        metadata: {
          relayStatus,
          activeBedsCount,
          activeToiletsCount,
          ...data,
        },
      },
    });

    // Broadcast device status update
    websocketService.broadcast({
      type: 'DEVICE_STATUS_UPDATE',
      deviceId,
      connectionStatus,
      data,
      timestamp: timestamp.toISOString(),
    });
  }

  /**
   * Process unit event messages (CALL/RESET)
   * Topic: ah/2/NCS/<DeviceID>/<UnitNum>/t
   */
  private async processEventMessage(topic: string, topicInfo: any, data: any, timestamp: Date) {
    const { deviceId, unitNum } = topicInfo;

    // Find device
    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        room: {
          include: {
            station: true,
          },
        },
        ports: {
          where: { portNumber: unitNum },
        },
      },
    });

    if (!device) {
      console.warn(`⚠️  Device not found: ${deviceId}`);
      return;
    }

    const port = device.ports[0];
    if (!port) {
      console.warn(`⚠️  Port ${unitNum} not found for device ${deviceId}`);
      return;
    }

    // Parse payload according to embedded firmware spec
    // Payload: {lt: "b"|"t", s: 1|0, t: timestamp}
    // lt = Location Type: "b" (Bed) or "t" (Toilet)
    // s = Status: 1 (Call Active), 0 (Reset)
    // t = Unix Timestamp
    const locationType = data.lt === 't' ? 'TOILET' : 'BED';
    const status = data.s === 1;
    const eventType = status ? 'CALL' : 'RESET';
    const isActive = status;
    const eventTimestamp = data.t ? new Date(data.t * 1000) : timestamp;

    // Update port type if it changed (from locationType in payload)
    const portType = locationType === 'TOILET' ? 'TOILET' : 'BED';
    
    // Update port state
    await prisma.devicePort.update({
      where: { id: port.id },
      data: {
        portType: portType, // Update port type if changed
        isCallActive: isActive,
        relayActivated: isActive, // Relay ON when call active
        lastStateChange: eventTimestamp,
      },
    });

    // Determine priority based on port type
    const priority = portType === 'BED' ? 'NORMAL' : 'HIGH';

    // Get current shift
    const shift = this.getCurrentShift();

    // Check if this is a startup sync event (device reconnects and publishes all unit states)
    // We detect this by checking if device just came online
    const isStartupSync = device.connectionStatus === 'OFFLINE' || 
                         (device.lastSeenAt && 
                          (timestamp.getTime() - device.lastSeenAt.getTime()) > 30000); // 30 seconds gap

    if (isStartupSync) {
      // Create sync event record
      await prisma.deviceSyncEvent.create({
        data: {
          deviceId: device.id,
          portNumber: unitNum,
          portId: port.portId,
          eventType,
          isActive,
          relayActivated: isActive,
          timestamp: eventTimestamp,
          mqttTopic: topic,
          receivedAt: timestamp,
          syncedAt: timestamp,
          metadata: data,
        },
      });
    }

    // Create or update call event
    if (eventType === 'CALL') {
      // Check if there's an existing pending call for this port
      const existingCall = await prisma.callEvent.findFirst({
        where: {
          portId: port.id,
          eventType: 'CALL',
          status: { in: ['PENDING', 'IN_PROGRESS'] },
        },
        orderBy: { timestamp: 'desc' },
      });

      if (!existingCall) {
        // Create new call event
        const callEvent = await prisma.callEvent.create({
          data: {
            eventType: 'CALL',
            portId: port.id,
            deviceId: device.id,
            roomId: device.roomId,
            stationId: device.room.stationId,
            shift,
            priority,
            status: 'PENDING',
            timestamp: eventTimestamp,
            mqttTopic: topic,
            mqttReceivedAt: timestamp,
            mqttPublishedAt: eventTimestamp,
            syncStatus: 'SYNCED',
            wasOffline: device.connectionStatus === 'OFFLINE',
            offlineTimestamp: device.connectionStatus === 'OFFLINE' ? eventTimestamp : null,
            syncedAt: timestamp,
            metadata: data,
          },
        });

        // Broadcast new call event
        websocketService.broadcastToStations([device.room.stationId], {
          type: 'NEW_CALL_EVENT',
          event: callEvent,
          timestamp: timestamp.toISOString(),
        });
      }
    } else if (eventType === 'RESET') {
      // Find the most recent pending call for this port
      const pendingCall = await prisma.callEvent.findFirst({
        where: {
          portId: port.id,
          eventType: 'CALL',
          status: { in: ['PENDING', 'IN_PROGRESS'] },
        },
        orderBy: { timestamp: 'desc' },
      });

      if (pendingCall) {
        // Calculate response time
        const resetTime = eventTimestamp;
        const callTime = pendingCall.timestamp;
        const responseTimeSeconds = Math.floor((resetTime.getTime() - callTime.getTime()) / 1000);

        // Update call event
        await prisma.callEvent.update({
          where: { id: pendingCall.id },
          data: {
            status: 'RESOLVED',
            responseTimeSeconds,
            resetBy: data.resetBy || null,
            resetAt: resetTime,
            resetUserId: data.resetUserId || null,
          },
        });

        // Create reset event record
        await prisma.callEvent.create({
          data: {
            eventType: 'RESET',
            portId: port.id,
            deviceId: device.id,
            roomId: device.roomId,
            stationId: device.room.stationId,
            shift,
            priority,
            status: 'RESOLVED',
            timestamp: resetTime,
            responseTimeSeconds,
            resetBy: data.resetBy || null,
            resetAt: resetTime,
            mqttTopic: topic,
            mqttReceivedAt: timestamp,
            mqttPublishedAt: resetTime,
            syncStatus: 'SYNCED',
            wasOffline: device.connectionStatus === 'OFFLINE',
            metadata: data,
          },
        });

        // Broadcast reset event
        websocketService.broadcastToStations([device.room.stationId], {
          type: 'CALL_RESET',
          eventId: pendingCall.id,
          responseTimeSeconds,
          timestamp: timestamp.toISOString(),
        });
      }
    }
  }

  /**
   * Process control/configuration messages
   * Topic: ah/2/NCS/<DeviceID>/x
   * Payload: {lt: {"1": "b", "2": "t", "5": "b"}} - Partial updates allowed
   */
  private async processControlMessage(topic: string, topicInfo: any, data: any, timestamp: Date) {
    const { deviceId } = topicInfo;

    // Find device
    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        ports: {
          orderBy: { portNumber: 'asc' },
        },
      },
    });

    if (!device) {
      console.warn(`⚠️  Device not found: ${deviceId}`);
      return;
    }

    // Process location type updates
    if (data.lt && typeof data.lt === 'object') {
      for (const [unitNumStr, locationType] of Object.entries(data.lt)) {
        const unitNum = parseInt(unitNumStr, 10);
        const portType = locationType === 't' ? 'TOILET' : 'BED';

        // Find or create port
        let port = device.ports.find(p => p.portNumber === unitNum);

        if (port) {
          // Update existing port
          await prisma.devicePort.update({
            where: { id: port.id },
            data: {
              portType: portType,
            },
          });
          console.log(`✅ Updated port ${unitNum} to ${portType} for device ${deviceId}`);
        } else {
          // Create new port (shouldn't happen normally, but handle it)
          const portId = portType === 'BED' ? `B-${deviceId.replace('D-', '')}-${unitNum}` : `T-${deviceId.replace('D-', '')}-${unitNum}`;
          await prisma.devicePort.create({
            data: {
              deviceId: device.id,
              portNumber: unitNum,
              portId: portId,
              portType: portType,
            },
          });
          console.log(`✅ Created port ${unitNum} as ${portType} for device ${deviceId}`);
        }
      }
    }

    // Broadcast configuration update
    websocketService.broadcast({
      type: 'DEVICE_CONFIG_UPDATE',
      deviceId,
      data,
      timestamp: timestamp.toISOString(),
    });
  }

  /**
   * Get current shift based on time
   */
  private getCurrentShift(): 'MORNING' | 'EVENING' | 'NIGHT' {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const timeInMinutes = hour * 60 + minute;

    // MORNING: 08:30 - 14:30
    // EVENING: 14:30 - 20:30
    // NIGHT: 20:30 - 08:30

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (timeInMinutes >= morningStart && timeInMinutes < eveningStart) {
      return 'MORNING';
    } else if (timeInMinutes >= eveningStart && timeInMinutes < nightStart) {
      return 'EVENING';
    } else {
      return 'NIGHT';
    }
  }
}

export const ingestionService = new IngestionService();

