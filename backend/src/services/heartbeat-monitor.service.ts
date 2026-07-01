import { prisma } from "../server";
import { EventEmitter } from "events";

interface DeviceHeartbeat {
  deviceId: string;
  lastStatusTime: Date;
  isOnline: boolean;
}

class HeartbeatMonitorService extends EventEmitter {
  private deviceHeartbeats: Map<string, DeviceHeartbeat> = new Map();
  private checkInterval: NodeJS.Timeout | null = null;
  private readonly HEARTBEAT_TIMEOUT_MS = 30000; // 30 seconds (was 10s - increased for dev testing)
  private readonly CHECK_INTERVAL_MS = 5000; // Check every 5 seconds

  async initialize() {
    this.startMonitoring();
  }

  private startMonitoring() {
    // Start monitoring loop
    this.checkInterval = setInterval(() => {
      this.checkDeviceHeartbeats();
    }, this.CHECK_INTERVAL_MS);
  }

  /**
   * Update heartbeat timestamp for a device
   */
  updateHeartbeat(deviceId: string) {
    const now = new Date();
    const heartbeat = this.deviceHeartbeats.get(deviceId) || {
      deviceId,
      lastStatusTime: now,
      isOnline: true,
    };

    const wasOffline = !heartbeat.isOnline;
    heartbeat.lastStatusTime = now;
    heartbeat.isOnline = true;

    this.deviceHeartbeats.set(deviceId, heartbeat);

    // If device just came back online, emit event
    if (wasOffline) {
      this.emit("device-online", { deviceId, timestamp: now });
    }
  }

  /**
   * Check all device heartbeats and detect timeouts
   */
  private async checkDeviceHeartbeats() {
    const now = new Date();

    for (const [deviceId, heartbeat] of this.deviceHeartbeats.entries()) {
      const timeSinceLastStatus =
        now.getTime() - heartbeat.lastStatusTime.getTime();

      if (
        timeSinceLastStatus > this.HEARTBEAT_TIMEOUT_MS &&
        heartbeat.isOnline
      ) {
        // Device has stopped sending status messages
        heartbeat.isOnline = false;
        this.deviceHeartbeats.set(deviceId, heartbeat);

        // Update device status in database
        await this.updateDeviceOffline(deviceId);

        // Emit event for HTTP fallback service
        this.emit("device-offline", {
          deviceId,
          timestamp: now,
          lastStatusTime: heartbeat.lastStatusTime,
        });
      }
    }
  }

  /**
   * Update device connection status to OFFLINE
   */
  private async updateDeviceOffline(deviceId: string) {
    try {
      const device = await prisma.device.findUnique({
        where: { deviceId },
      });

      if (device && device.connectionStatus === "ONLINE") {
        await prisma.device.update({
          where: { id: device.id },
          data: {
            connectionStatus: "OFFLINE",
            lastDisconnectedAt: new Date(),
          },
        });

        console.log(
          `⚠️  Device ${deviceId} marked as OFFLINE (no heartbeat for 30s)`
        );
      }
    } catch (error) {
      console.error(`❌ Error updating device ${deviceId} to OFFLINE:`, error);
    }
  }

  /**
   * Get device heartbeat status
   */
  getDeviceStatus(deviceId: string): DeviceHeartbeat | null {
    return this.deviceHeartbeats.get(deviceId) || null;
  }

  /**
   * Get all device statuses
   */
  getAllDeviceStatuses(): Map<string, DeviceHeartbeat> {
    return new Map(this.deviceHeartbeats);
  }

  /**
   * Cleanup
   */
  async shutdown() {
    this.stopMonitoring();
  }

  private stopMonitoring() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
}

export const heartbeatMonitorService = new HeartbeatMonitorService();
