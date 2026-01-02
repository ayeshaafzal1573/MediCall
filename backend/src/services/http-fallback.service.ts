import { prisma } from '../server';
import { heartbeatMonitorService } from './heartbeat-monitor.service';
import { ingestionService } from './ingestion.service';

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
  private readonly FALLBACK_INTERVAL_MS = 10000; // Fetch every 10 seconds while offline
  private offlineDevices: Map<string, NodeJS.Timeout> = new Map(); // Track devices in offline mode

  async initialize() {
    if (this.isInitialized) {
      console.log('⚠️  HTTP fallback service already initialized');
      return;
    }

    // Listen for device offline events from heartbeat monitor
    heartbeatMonitorService.on('device-offline', async (data: { deviceId: string; timestamp: Date }) => {
      await this.startOfflineMonitoring(data.deviceId);
    });

    // Listen for device coming back online
    heartbeatMonitorService.on('device-online', async (data: { deviceId: string; timestamp: Date }) => {
      await this.stopOfflineMonitoring(data.deviceId);
    });

    this.isInitialized = true;
    console.log('✅ HTTP fallback service initialized');
  }

  /**
   * Start periodic HTTP fetching for offline device
   */
  private async startOfflineMonitoring(deviceId: string) {
    // Stop any existing monitoring for this device
    await this.stopOfflineMonitoring(deviceId);

    // Fetch immediately
    await this.handleDeviceOffline(deviceId);

    // Set up periodic fetching every 10 seconds
    const interval = setInterval(async () => {
      const device = await prisma.device.findUnique({
        where: { deviceId },
      });

      // Only continue if device is still offline
      if (device && device.connectionStatus === 'OFFLINE') {
        await this.handleDeviceOffline(deviceId);
      } else {
        // Device came back online, stop monitoring
        await this.stopOfflineMonitoring(deviceId);
      }
    }, this.FALLBACK_INTERVAL_MS);

    this.offlineDevices.set(deviceId, interval);
    console.log(`🔄 Started periodic HTTP fallback for device ${deviceId}`);
  }

  /**
   * Stop periodic HTTP fetching for device
   */
  private async stopOfflineMonitoring(deviceId: string) {
    const interval = this.offlineDevices.get(deviceId);
    if (interval) {
      clearInterval(interval);
      this.offlineDevices.delete(deviceId);
      console.log(`✅ Stopped HTTP fallback monitoring for device ${deviceId}`);
    }
  }

  /**
   * Handle device going offline - fetch data via HTTP
   */
  private async handleDeviceOffline(deviceId: string) {
    try {
      const device = await prisma.device.findUnique({
        where: { deviceId },
        include: {
          ports: {
            where: { isActive: true },
            orderBy: { portNumber: 'asc' },
          },
        },
      });

      if (!device || !device.ipAddress) {
        console.warn(`⚠️  Device ${deviceId} has no IP address, cannot fetch via HTTP`);
        return;
      }

      console.log(`🔄 Device ${deviceId} offline, fetching data via HTTP from ${device.ipAddress}`);

      // Fetch data for all units (1-6) as per firmware specification
      // Device has 6 units regardless of port configuration
      for (let unitNum = 1; unitNum <= 6; unitNum++) {
        await this.fetchUnitData(deviceId, device.ipAddress, unitNum);
        // Small delay between requests to avoid overwhelming the device
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    } catch (error) {
      console.error(`❌ Error handling device offline for ${deviceId}:`, error);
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
      const timeoutId = setTimeout(() => controller.abort(), this.REQUEST_TIMEOUT_MS);

      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'Accept': 'text/csv',
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const csvData = await response.text();
      const parsedData = this.parseCSVData(csvData);

      if (parsedData && parsedData.length > 0) {
        // Process the latest entry
        const latestEntry = parsedData[parsedData.length - 1];
        await this.processUnitData(deviceId, unitId, latestEntry);

        console.log(`✅ Fetched unit ${unitId} data from ${deviceId} via HTTP`);
      }

      return {
        success: true,
        deviceId,
        unitId,
        data: parsedData,
      };
    } catch (error: any) {
      const errorMessage = error.name === 'AbortError' 
        ? 'Request timeout' 
        : error.message || 'Unknown error';

      console.error(`❌ Error fetching unit ${unitId} data from ${deviceId}:`, errorMessage);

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
  private parseCSVData(csvData: string): Array<{ timestamp: number; status: number }> | null {
    if (!csvData || csvData.trim().length === 0) {
      return null;
    }

    const lines = csvData.trim().split('\n');
    const parsed: Array<{ timestamp: number; status: number }> = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const parts = trimmed.split(',');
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
      const eventTimestamp = new Date(entry.timestamp * 1000); // Convert Unix timestamp to Date

      // Update port state
      await prisma.devicePort.update({
        where: { id: port.id },
        data: {
          isCallActive: isActive,
          lastStateChange: eventTimestamp,
        },
      });

      // Check if we need to create a new event
      // Only create if this is a new call (status = 1) and no recent pending call exists
      if (isActive) {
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
          const priority = port.portType === 'BED' ? 'NORMAL' : 'HIGH';
          const shift = this.getCurrentShift();

          await prisma.callEvent.create({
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
              wasOffline: true,
              syncStatus: 'SYNCED',
              syncedAt: new Date(),
            },
          });
        }
      }
    } catch (error) {
      console.error(`❌ Error processing unit data for ${deviceId} unit ${unitId}:`, error);
    }
  }

  /**
   * Get current shift based on system time
   */
  private getCurrentShift(): 'MORNING' | 'EVENING' | 'NIGHT' {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return 'MORNING';
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return 'EVENING';
    } else {
      return 'NIGHT';
    }
  }

  /**
   * Cleanup - stop all monitoring
   */
  async shutdown() {
    for (const [deviceId, interval] of this.offlineDevices.entries()) {
      clearInterval(interval);
    }
    this.offlineDevices.clear();
    console.log('🔌 HTTP fallback service shut down');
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
            orderBy: { portNumber: 'asc' },
          },
        },
      });

      if (!device || !device.ipAddress) {
        return [{
          success: false,
          deviceId,
          error: 'Device not found or has no IP address',
        }];
      }

      const results: HTTPFallbackResult[] = [];

      for (const port of device.ports) {
        if (port.portNumber >= 1 && port.portNumber <= 6) {
          const result = await this.fetchUnitData(deviceId, device.ipAddress, port.portNumber);
          results.push(result);
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }

      return results;
    } catch (error: any) {
      return [{
        success: false,
        deviceId,
        error: error.message || 'Unknown error',
      }];
    }
  }
}

export const httpFallbackService = new HTTPFallbackService();

