/**
 * MQTT Topic Mapping Configuration
 * Based on Embedded Firmware V1.4.1
 * 
 * Topic Structure:
 * - Status: ah/2/NCS/<DeviceID>/s (heartbeat every 5s)
 * - Event: ah/2/NCS/<DeviceID>/<UnitNum>/t (published on status changes)
 * - Control: ah/2/NCS/<DeviceID>/x (no unitNum - configures all units)
 * 
 * Status Payload: {ip, rs, ab, at, ntp}
 * Event Payload: {lt, s, t}
 * Control Payload: {lt, rb, tst, rst, ip}
 */

export interface TopicInfo {
  type: 'status' | 'event' | 'control';
  deviceId: string;
  unitNum?: number;
}

class MQTTTopicMapping {
  private topicPrefix: string;

  constructor() {
    // Access process.env - will be available at runtime in Node.js
    const prefix = (globalThis as any).process?.env?.MQTT_TOPIC_PREFIX;
    this.topicPrefix = prefix || 'ah/2/NCS';
  }

  /**
   * Get status topic pattern for subscription (wildcard)
   * Example: ah/2/NCS/+/s
   */
  getStatusTopicPattern(): string {
    return `${this.topicPrefix}/+/s`;
  }

  /**
   * Get event topic pattern for subscription (wildcard)
   * Example: ah/2/NCS/+/+/t
   */
  getEventTopicPattern(): string {
    return `${this.topicPrefix}/+/+/t`;
  }

  /**
   * Get control topic pattern for subscription (wildcard)
   * Example: ah/2/NCS/+/x
   */
  getControlTopicPattern(): string {
    return `${this.topicPrefix}/+/x`;
  }

  /**
   * Build status topic for a specific device
   * Example: ah/2/NCS/D-201/s
   */
  buildStatusTopic(deviceId: string): string {
    return `${this.topicPrefix}/${deviceId}/s`;
  }

  /**
   * Build event topic for a specific device and unit
   * Example: ah/2/NCS/D-201/1/t
   */
  buildEventTopic(deviceId: string, unitNum: number): string {
    return `${this.topicPrefix}/${deviceId}/${unitNum}/t`;
  }

  /**
   * Build control topic for a specific device
   * Example: ah/2/NCS/D-201/x
   */
  buildControlTopic(deviceId: string): string {
    return `${this.topicPrefix}/${deviceId}/x`;
  }

  /**
   * Parse MQTT topic to extract information
   * Returns null if topic format is invalid
   */
  parseTopic(topic: string): TopicInfo | null {
    const parts = topic.split('/');

    // Expected format: ah/2/NCS/<DeviceID>/s
    // Or: ah/2/NCS/<DeviceID>/<UnitNum>/t
    // Or: ah/2/NCS/<DeviceID>/x (control/config - no unitNum)

    if (parts.length < 4) {
      return null;
    }

    // Check if topic starts with our prefix
    const prefixParts = this.topicPrefix.split('/');
    for (let i = 0; i < prefixParts.length; i++) {
      if (parts[i] !== prefixParts[i]) {
        return null;
      }
    }

    const deviceIdIndex = prefixParts.length;
    const deviceId = parts[deviceIdIndex];

    // Status topic: .../<DeviceID>/s
    if (parts.length === deviceIdIndex + 2 && parts[deviceIdIndex + 1] === 's') {
      return {
        type: 'status',
        deviceId,
      };
    }

    // Event or Control topic: .../<DeviceID>/<UnitNum>/t or .../<DeviceID>/<UnitNum>/x
    if (parts.length === deviceIdIndex + 3) {
      const unitNum = parseInt(parts[deviceIdIndex + 1], 10);
      const suffix = parts[deviceIdIndex + 2];

      if (isNaN(unitNum)) {
        return null;
      }

      if (suffix === 't') {
        return {
          type: 'event',
          deviceId,
          unitNum,
        };
      }

    }

    // Control topic: .../<DeviceID>/x (no unitNum)
    if (parts.length === deviceIdIndex + 2 && parts[deviceIdIndex + 1] === 'x') {
      return {
        type: 'control',
        deviceId,
      };
    }

    return null;
  }

  /**
   * Extract DeviceID from topic
   */
  extractDeviceId(topic: string): string | null {
    const topicInfo = this.parseTopic(topic);
    return topicInfo?.deviceId || null;
  }

  /**
   * Extract UnitNum from topic
   */
  extractUnitNum(topic: string): number | null {
    const topicInfo = this.parseTopic(topic);
    return topicInfo?.unitNum || null;
  }
}

export const mqttTopicMapping = new MQTTTopicMapping();

