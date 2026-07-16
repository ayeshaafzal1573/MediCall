import { prisma } from "../server";
import { heartbeatMonitorService } from "./heartbeat-monitor.service";
// Dedup handled by DB unique constraint on (portId, eventType, timestamp)

interface HTTPFallbackResult {
  success: boolean;
  deviceId: string;
  unitId?: number;
  data?: any;
  error?: string;
}

class HTTPFallbackService {
  private isInitialized = false;
  private readonly REQUEST_TIMEOUT_MS = 5000; // 5 second timeout for HTTP requests
  private syncingDevices: Set<string> = new Set(); // Track devices currently being synced
  private lastSyncedTimestamps: Map<string, Map<number, number>> = new Map(); // Track last synced timestamp per device/unit

  async initialize() {
    if (this.isInitialized) {
      return;
    }

    // Listen for device offline events - just log, don't try to fetch (WiFi is down)
    heartbeatMonitorService.on(
      "device-offline",
      async (data: { deviceId: string; timestamp: Date }) => {
        console.log(
          `📴 [HTTP_SYNC] Device ${data.deviceId} went offline - will sync stored data when it reconnects`
        );
      }
    );

    // Listen for device coming back online - trigger data sync
    heartbeatMonitorService.on(
      "device-online",
      async (data: { deviceId: string; timestamp: Date }) => {
        console.log(
          `📶 [HTTP_SYNC] Device ${data.deviceId} came back ONLINE - triggering data sync...`
        );
        await this.syncDeviceData(data.deviceId);
      }
    );

    this.isInitialized = true;
    console.log(
      "✅ [HTTP_SYNC] HTTP Fallback Service initialized (sync-on-reconnect mode)"
    );
  }

  /**
   * Sync ALL stored data from device when it comes back online
   * This fetches all CSV data from the device and processes entries that haven't been synced yet
   */
  async syncDeviceData(deviceId: string): Promise<void> {
    if (this.syncingDevices.has(deviceId)) {
      console.log(`⏳ [HTTP_SYNC] Device ${deviceId} sync already in progress`);
      return;
    }

    this.syncingDevices.add(deviceId);
    console.log(
      `📥 [HTTP_SYNC] ===== Starting data sync for device ${deviceId} =====`
    );

    try {
      const device = await prisma.device.findUnique({
        where: { deviceId },
        include: {
          room: { include: { station: true } },
          ports: { where: { isActive: true }, orderBy: { portNumber: "asc" } },
        },
      });

      if (!device) {
        console.warn(
          `⚠️  [HTTP_SYNC] Device ${deviceId} not found in database`
        );
        return;
      }

      if (!device.ipAddress) {
        console.warn(
          `⚠️  [HTTP_SYNC] Device ${deviceId} has no IP address, cannot sync`
        );
        return;
      }

      if (device.testMode) {
        console.log(
          `🧪 [HTTP_SYNC] Device ${deviceId} is in TEST MODE - skipping data sync`
        );
        return;
      }

      // Initialize last synced timestamps for this device if not exists
      if (!this.lastSyncedTimestamps.has(deviceId)) {
        this.lastSyncedTimestamps.set(deviceId, new Map());
      }
      const deviceTimestamps = this.lastSyncedTimestamps.get(deviceId)!;

      let totalEventsSynced = 0;
      let totalCallsCreated = 0;
      let totalResetsProcessed = 0;

      // Fetch and process all units (1-6)
      for (let unitNum = 1; unitNum <= 6; unitNum++) {
        console.log(
          `📡 [HTTP_SYNC] Fetching unit ${unitNum} data from device ${deviceId}...`
        );

        const result = await this.fetchUnitData(
          deviceId,
          device.ipAddress,
          unitNum
        );

        if (!result.success || !result.data || result.data.length === 0) {
          continue;
        }

        // Get last synced timestamp for this unit
        const lastSyncedTs = deviceTimestamps.get(unitNum) || 0;

        // Filter to only new events (after last synced timestamp)
        const newEvents = result.data.filter(
          (e: { timestamp: number }) => e.timestamp > lastSyncedTs
        );

        if (newEvents.length === 0) {
          console.log(`✓ [HTTP_SYNC] No new events for unit ${unitNum}`);
          continue;
        }

        console.log(
          `📊 [HTTP_SYNC] Processing ${newEvents.length} new events for unit ${unitNum} (FROM DEVICE STORAGE)`
        );

        // Process each event in chronological order
        for (const entry of newEvents) {
          const eventType = entry.status === 1 ? "CALL" : "RESET";
          const eventTs = new Date(entry.timestamp * 1000);

          console.log(
            `📝 [HTTP_SYNC] Processing ${eventType} at ${eventTs.toISOString()} for unit ${unitNum}`
          );

          await this.processUnitData(deviceId, unitNum, entry);
          totalEventsSynced++;

          if (entry.status === 1) {
            totalCallsCreated++;
          } else {
            totalResetsProcessed++;
          }

          // Update last synced timestamp
          deviceTimestamps.set(unitNum, entry.timestamp);
        }

        // Small delay between units
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      console.log(
        `✅ [HTTP_SYNC] ===== Sync complete for device ${deviceId} =====`
      );
      console.log(
        `📊 [HTTP_SYNC] Total events synced: ${totalEventsSynced} (Calls: ${totalCallsCreated}, Resets: ${totalResetsProcessed})`
      );
    } catch (error) {
      console.error(`❌ [HTTP_SYNC] Error syncing device ${deviceId}:`, error);
    } finally {
      this.syncingDevices.delete(deviceId);
    }
  }

  /**
   * Fetch unit data from device via HTTP
   * Endpoint: http://<DeviceIP>/unit?id=X
   */
  private async fetchUnitData(
    deviceId: string,
    deviceIp: string,
    unitId: number
  ): Promise<HTTPFallbackResult> {
    const url = `http://${deviceIp}/unit?id=${unitId}`;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        this.REQUEST_TIMEOUT_MS
      );

      const response = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: {
          Accept: "text/csv",
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const csvData = await response.text();
      const parsedData = this.parseCSVData(csvData);

      // NOTE: Do NOT process data here — syncDeviceData() handles all processing
      // to avoid duplicate events being created.

      return {
        success: true,
        deviceId,
        unitId,
        data: parsedData,
      };
    } catch (error: any) {
      const errorMessage =
        error.name === "AbortError"
          ? "Request timeout"
          : error.message || "Unknown error";

      console.error(
        `❌ Error fetching unit ${unitId} data from ${deviceId}:`,
        errorMessage
      );

      return {
        success: false,
        deviceId,
        unitId,
        error: errorMessage,
      };
    }
  }

  /**
   * Parse CSV data from device
   * Format: Timestamp,Status (e.g., "1708500000,1" for Call, "1708500100,0" for Reset)
   */
  private parseCSVData(
    csvData: string
  ): Array<{ timestamp: number; status: number }> | null {
    if (!csvData || csvData.trim().length === 0) {
      return null;
    }

    const lines = csvData.trim().split("\n");
    const parsed: Array<{ timestamp: number; status: number }> = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const parts = trimmed.split(",");
      if (parts.length >= 2) {
        const timestamp = parseInt(parts[0], 10);
        const status = parseInt(parts[1], 10);

        if (!isNaN(timestamp) && !isNaN(status)) {
          parsed.push({ timestamp, status });
        }
      }
    }

    return parsed.length > 0 ? parsed : null;
  }

  /**
   * Process unit data and create/update events in database
   */
  private async processUnitData(
    deviceId: string,
    unitId: number,
    entry: { timestamp: number; status: number }
  ) {
    try {
      const device = await prisma.device.findUnique({
        where: { deviceId },
        include: {
          room: {
            include: { station: true },
          },
          ports: {
            where: { portNumber: unitId },
          },
        },
      });

      if (!device || device.ports.length === 0) {
        return;
      }

      const port = device.ports[0];
      const isActive = entry.status === 1;
      // Normalize timestamp (seconds vs milliseconds) for consistent dedup
      const ts = entry.timestamp;
      const eventTimestamp = ts > 1e12 ? new Date(ts) : new Date(ts * 1000); // Convert to Date


      // Update port state - just update timestamp
      await prisma.devicePort.update({
        where: { id: port.id },
        data: {
          updatedAt: eventTimestamp,
        },
      });

      // Handle CALL events (status = 1)
      if (isActive) {
        // Check for duplicate CALL event based on exact timestamp (status‑agnostic)
        const existingCall = await prisma.callEvent.findFirst({
          where: {
            portId: port.id,
            eventType: "CALL",
            timestamp: eventTimestamp,
          },
        });
        if (existingCall) {
          console.log(`⏭️ [HTTP_SYNC] Skipping duplicate CALL for unit ${unitId} at ${eventTimestamp.toISOString()} (already exists as ${existingCall.id})`);
          return;
        }

        // Removed redundant status‑based duplicate check (timestamp guard already applied)

        // DB unique constraint on (portId, eventType, timestamp) acts as atomic dedup against MQTT race
        if (device.roomId && device.room) {
          const priority = port.portType === "BED" ? "NORMAL" : "HIGH";
          const shift = this.getCurrentShift();

          try {
            await prisma.callEvent.create({
              data: {
                eventType: "CALL",
                portId: port.id,
                deviceId: device.id,
                roomId: device.roomId,
                stationId: device.room.stationId,
                shift,
                priority,
                status: "PENDING",
                timestamp: eventTimestamp,
                wasOffline: true,
                syncStatus: "SYNCED",
                syncedAt: new Date(),
              },
            });
            console.log(
              `✅ [HTTP_SYNC] Created CALL event for unit ${unitId} at ${eventTimestamp.toISOString()}`
            );
          } catch (err: any) {
            if (err.code === "P2002") {
              console.log(
                `⏭️  [HTTP_SYNC] Skipping duplicate CALL for unit ${unitId} at ${eventTimestamp.toISOString()} (unique constraint collision)`
              );
            } else {
              throw err;
            }
          }
        }
      } else {
        // Handle RESET events (status = 0)
        // Find pending call to resolve with timestamp check
        const pendingCall = await prisma.callEvent.findFirst({
          where: {
            portId: port.id,
            eventType: "CALL",
            status: { in: ["PENDING", "IN_PROGRESS"] },
            timestamp: { lte: eventTimestamp }, // ensure call before reset
          },
          orderBy: { timestamp: "desc" },
        });

        if (pendingCall) {
          const timeDiff = Math.abs(eventTimestamp.getTime() - pendingCall.timestamp.getTime());
          const SAFE_WINDOW_MS = 4 * 60 * 60 * 1000; // 4 hours
          if (timeDiff > SAFE_WINDOW_MS) {
            console.warn(`[HTTP_SYNC] Stale reset ignored – mismatch exceeds safe window (${SAFE_WINDOW_MS / 3600000}h)`);
            return;
          }
          // Calculate response time from call timestamp to reset timestamp
          const responseTimeSeconds = Math.floor(
            (eventTimestamp.getTime() - pendingCall.timestamp.getTime()) / 1000,
          );

          await prisma.callEvent.update({
            where: { id: pendingCall.id },
            data: {
              status: "RESOLVED",
              responseTimeSeconds,
              resetAt: eventTimestamp,
              updatedAt: new Date(),
            },
          });
          console.log(
            `✅ [HTTP_SYNC] Resolved CALL event ${pendingCall.id} at ${eventTimestamp.toISOString()} (response time: ${responseTimeSeconds}s)`,
          );
        }
      }
    } catch (error) {
      console.error(
        `❌ Error processing unit data for ${deviceId} unit ${unitId}:`,
        error
      );
    }
  }

  /**
   * Get current shift based on system time
   */
  private getCurrentShift(): "MORNING" | "EVENING" | "NIGHT" {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return "MORNING";
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return "EVENING";
    } else {
      return "NIGHT";
    }
  }

  async shutdown() {
    // Clear syncing state
    this.syncingDevices.clear();
    this.lastSyncedTimestamps.clear();
  }

  /**
   * Manually trigger HTTP fetch for a device (for testing/admin use)
   */
  async fetchDeviceData(deviceId: string): Promise<HTTPFallbackResult[]> {
    try {
      const device = await prisma.device.findUnique({
        where: { deviceId },
        include: {
          ports: {
            where: { isActive: true },
            orderBy: { portNumber: "asc" },
          },
        },
      });

      if (!device || !device.ipAddress) {
        return [
          {
            success: false,
            deviceId,
            error: "Device not found or has no IP address",
          },
        ];
      }

      const results: HTTPFallbackResult[] = [];

      for (const port of device.ports) {
        if (port.portNumber >= 1 && port.portNumber <= 6) {
          const result = await this.fetchUnitData(
            deviceId,
            device.ipAddress,
            port.portNumber
          );
          results.push(result);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }

      return results;
    } catch (error: any) {
      return [
        {
          success: false,
          deviceId,
          error: error.message || "Unknown error",
        },
      ];
    }
  }
}

export const httpFallbackService = new HTTPFallbackService();
