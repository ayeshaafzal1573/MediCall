import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { mqttService } from "../services/mqtt.service";
import { mqttTopicMapping } from "../config/mqtt.mapping";

export class DeviceController {
  /**
   * Get all devices
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { stationId, status, connectionStatus } =
      validated?.query || request.query || {};
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      room: {
        stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
      },
    };

    if (status) {
      where.status = status;
    }
    if (connectionStatus) {
      where.connectionStatus = connectionStatus;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.room = { stationId };
    }

    const devices = await prisma.device.findMany({
      where,
      include: {
        room: {
          include: {
            station: {
              include: { floor: true },
            },
          },
        },
        ports: {
          where: { isActive: true },
          include: {
            room: true, // Include room to detect if port is in different room
          },
        },
      },
    });

    return { devices };
  }

  /**
   * Get device by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = request.params as any;
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        room: {
          include: {
            station: true,
          },
        },
        ports: {
          where: { isActive: true },
          orderBy: { portNumber: "asc" },
        },
      },
    });

    if (!device) {
      return reply.code(404).send({ error: "Device not found" });
    }

    // Check access
    if (stationIds.length > 0 && !stationIds.includes(device.room.stationId)) {
      return reply.code(403).send({ error: "Access denied" });
    }

    return { device };
  }

  /**
   * Get online devices
   */
  static async getOnline(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const devices = await prisma.device.findMany({
      where: {
        connectionStatus: "ONLINE",
        lastSeenAt: {
          gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
        },
        room: {
          stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
        },
      },
      include: {
        room: {
          include: {
            station: {
              include: { floor: true },
            },
          },
        },
        ports: {
          where: { isActive: true },
        },
      },
    });

    return { devices };
  }

  /**
   * Create new device
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { deviceId, roomId, status, totalPorts, displayName } =
      (request.body as any) || {};

    // Validate required fields
    if (!deviceId || !roomId) {
      return reply.code(400).send({
        error: "Missing required fields",
        message: "deviceId and roomId are required",
      });
    }

    // Validate deviceId format (D-{room number} or D-{room number}{letter})
    const deviceIdPattern = /^D-\d+[A-Z]?$/;
    if (!deviceIdPattern.test(deviceId)) {
      return reply.code(400).send({
        error: "Invalid device ID format",
        message:
          "Device ID must follow format D-{room number} (e.g., D-201, D-201A)",
      });
    }

    // Check if device already exists
    const existingDevice = await prisma.device.findUnique({
      where: { deviceId },
    });

    if (existingDevice) {
      return reply.code(409).send({
        error: "Device already exists",
        message: `Device ${deviceId} already exists in the system`,
      });
    }

    // Verify room exists
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: {
        station: true,
      },
    });

    if (!room) {
      return reply.code(404).send({
        error: "Room not found",
        message: `Room with ID ${roomId} does not exist`,
      });
    }

    // Create device
    const device = await prisma.device.create({
      data: {
        deviceId,
        roomId,
        displayName: displayName || `Device for Room ${room.roomNumber}`,
        totalPorts: totalPorts || 6,
        status: status || "ACTIVE",
        connectionStatus: "OFFLINE",
        testMode: false,
      },
      include: {
        room: {
          include: {
            station: {
              include: { floor: true },
            },
          },
        },
      },
    });

    return {
      success: true,
      message: "Device created successfully",
      device,
    };
  }

  /**
   * Bulk create devices (for Excel import)
   */
  static async bulkCreate(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { devices } = (request.body as any) || {};

    if (!devices || !Array.isArray(devices) || devices.length === 0) {
      return reply.code(400).send({
        error: "Invalid input",
        message: "devices array is required and must not be empty",
      });
    }

    try {
      const results = {
        success: [] as any[],
        failed: [] as any[],
      };

      // Process each device
      for (const deviceData of devices) {
        try {
          // Validate device ID format
          const deviceIdPattern = /^D-\d+[A-Z]?$/;
          if (
            !deviceData.deviceId ||
            !deviceIdPattern.test(deviceData.deviceId)
          ) {
            results.failed.push({
              deviceId: deviceData.deviceId || "UNKNOWN",
              error: "Invalid device ID format (must be D-{room number})",
            });
            continue;
          }

          // Check if device already exists
          const existingDevice = await prisma.device.findUnique({
            where: { deviceId: deviceData.deviceId },
          });

          if (existingDevice) {
            results.failed.push({
              deviceId: deviceData.deviceId,
              error: "Device already exists",
            });
            continue;
          }

          // Verify room exists
          if (!deviceData.roomId) {
            results.failed.push({
              deviceId: deviceData.deviceId,
              error: "roomId is required",
            });
            continue;
          }

          const room = await prisma.room.findUnique({
            where: { id: deviceData.roomId },
          });

          if (!room) {
            results.failed.push({
              deviceId: deviceData.deviceId,
              error: `Room not found: ${deviceData.roomId}`,
            });
            continue;
          }

          // Create device
          const device = await prisma.device.create({
            data: {
              deviceId: deviceData.deviceId,
              roomId: deviceData.roomId,
              displayName:
                deviceData.displayName || `Device for Room ${room.roomNumber}`,
              totalPorts: deviceData.totalPorts || 6,
              status: deviceData.status || "ACTIVE",
              connectionStatus: "OFFLINE",
              testMode: false,
            },
          });

          results.success.push(device);
        } catch (error: any) {
          results.failed.push({
            deviceId: deviceData.deviceId || "UNKNOWN",
            error: error.message || "Failed to create device",
          });
        }
      }

      return {
        success: true,
        message: `Created ${results.success.length} devices, ${results.failed.length} failed`,
        created: results.success.length,
        failed: results.failed.length,
        results,
      };
    } catch (error: any) {
      return reply.code(500).send({
        error: "Bulk creation failed",
        message: error.message || "An unexpected error occurred",
      });
    }
  }

  /**
   * Send control/configuration command to device
   * Supports: lt (location type), rb (remote reset bed), tst (test mode), rst (restart), ip (update local IP)
   */
  static async control(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = request.params as any;
    const { lt, rb, tst, rst, ip } = (request.body as any) || {};

    const device = await prisma.device.findUnique({
      where: { deviceId },
    });

    if (!device) {
      return reply.code(404).send({
        success: false,
        error: "Device not found",
        message: `Device ${deviceId} does not exist in the database`,
      });
    }

    // Validate that at least one command is provided
    if (
      !lt &&
      rb === undefined &&
      tst === undefined &&
      rst === undefined &&
      !ip
    ) {
      return reply.code(400).send({
        success: false,
        error: "No command provided",
        message:
          "At least one control command (lt, rb, tst, rst, ip) must be provided",
      });
    }

    // Build control topic
    const topic = mqttTopicMapping.buildControlTopic(deviceId);

    // Build payload according to embedded firmware V1.4.1 spec
    const payload: any = {};

    if (lt) {
      // Location Type: { "lt": { "1": "b", "2": "t", ... } }
      payload.lt = lt;
    }

    if (rb !== undefined) {
      // Remote Reset Bed: { "rb": 2 } (unit number 1-6)
      if (rb < 1 || rb > 6) {
        return reply.code(400).send({
          success: false,
          error: "Invalid unit number",
          message: "Unit number (rb) must be between 1 and 6",
        });
      }
      payload.rb = rb;
    }

    if (tst !== undefined) {
      // Test Mode: { "tst": 1 } for ON, { "tst": 0 } for OFF
      if (tst !== 0 && tst !== 1) {
        return reply.code(400).send({
          success: false,
          error: "Invalid test mode value",
          message: "Test mode (tst) must be 0 (OFF) or 1 (ON)",
        });
      }
      payload.tst = tst;
    }

    if (rst !== undefined) {
      // Restart: { "rst": 1 } to restart device
      if (rst !== 1) {
        return reply.code(400).send({
          success: false,
          error: "Invalid restart value",
          message: "Restart (rst) must be 1 to restart the device",
        });
      }
      payload.rst = rst;
    }

    if (ip) {
      // Update Local IP: { "ip": "192.168.1.50" }
      // Validate IP format (basic validation)
      const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/;
      if (!ipRegex.test(ip)) {
        return reply.code(400).send({
          success: false,
          error: "Invalid IP address format",
          message: "IP address must be in format xxx.xxx.xxx.xxx",
        });
      }
      payload.ip = ip;
    }

    // Publish command to current broker
    const success = mqttService.publish(topic, payload);

    if (!success) {
      return reply.code(503).send({
        success: false,
        error: "Broker not connected",
        message: `Failed to send command - ${mqttService.getCurrentBroker()} broker is not connected`,
      });
    }

    // Build success message based on command type
    let message = "Command sent successfully";
    if (lt) message += " (Location Type updated)";
    if (rb !== undefined) message += ` (Unit ${rb} reset)`;
    if (tst !== undefined)
      message += ` (Test Mode ${tst === 1 ? "ON" : "OFF"})`;
    if (rst !== undefined) message += " (Device restart initiated)";
    if (ip) message += ` (Local IP updated to ${ip})`;

    return {
      success: true,
      message,
      topic,
      payload,
      broker: mqttService.getCurrentBroker(),
      deviceId,
      timestamp: new Date().toISOString(),
    };
  }
}
