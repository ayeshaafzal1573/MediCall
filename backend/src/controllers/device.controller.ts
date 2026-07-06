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

    const where: any = {};

    // Handle RBAC: Include devices with room assignments in accessible stations + unassigned devices
    if (stationIds.length > 0) {
      where.OR = [
        { room: { stationId: { in: stationIds } } }, // Devices in accessible stations
        { roomId: null }, // Include unassigned devices (available to all)
      ];
    }

    if (status) {
      where.status = status;
    }
    if (connectionStatus) {
      where.connectionStatus = connectionStatus;
    }
    if (stationId && stationIds.includes(stationId)) {
      // Override OR filter when specific station is requested
      where.OR = [
        { room: { stationId } },
        { roomId: null }, // Include unassigned devices
      ];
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

    // Check access - allow access if device has no room OR user has access to device's station
    if (stationIds.length > 0) {
      if (device.room && !stationIds.includes(device.room.stationId)) {
        return reply.code(403).send({ error: "Access denied" });
      }
      // If device has no room, allow access (devices without rooms are visible to all)
    }

    return { device };
  }

  /**
   * Get online devices
   */
  static async getOnline(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      connectionStatus: "ONLINE",
    };

    // Handle RBAC: Filter by station if user has limited access
    if (stationIds.length > 0) {
      where.OR = [
        { room: { stationId: { in: stationIds } } },
        { roomId: null }, // Include unassigned devices
      ];
    }

    where.lastSeenAt = {
      gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
    };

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

    // Validate required fields - deviceId is required, roomId is optional
    if (!deviceId) {
      return reply.code(400).send({
        error: "Missing required fields",
        message: "deviceId is required",
      });
    }

    // Validate deviceId format - accept IMEI format (alphanumeric, 8+ chars) or D-{room} format
    const deviceIdPattern = /^(D-\d+[A-Z]?|[A-Z0-9]{8,50})$/;
    if (!deviceIdPattern.test(deviceId)) {
      return reply.code(400).send({
        error: "Invalid device ID format",
        message:
          "Device ID must be IMEI format (8-50 alphanumeric chars, e.g., NCSABCDE) or D-{room number} format (e.g., D-201)",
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

    // Verify room exists if roomId is provided
    let room = null;
    if (roomId) {
      room = await prisma.room.findUnique({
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
    }

    // Create device (roomId is optional)
    const device = await prisma.device.create({
      data: {
        deviceId,
        roomId: roomId || null,
        displayName:
          displayName ||
          (room ? `Device for Room ${room.roomNumber}` : `Device ${deviceId}`),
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
          // Validate device ID format - accept IMEI or D-{room} format
          const deviceIdPattern = /^(D-\d+[A-Z]?|[A-Z0-9]{8,50})$/;
          if (
            !deviceData.deviceId ||
            !deviceIdPattern.test(deviceData.deviceId)
          ) {
            results.failed.push({
              deviceId: deviceData.deviceId || "UNKNOWN",
              error:
                "Invalid device ID format (IMEI format or D-{room number})",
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

          // Verify room exists if roomId is provided (roomId is optional)
          let room = null;
          if (deviceData.roomId) {
            room = await prisma.room.findUnique({
              where: { id: deviceData.roomId },
            });

            if (!room) {
              results.failed.push({
                deviceId: deviceData.deviceId,
                error: `Room not found: ${deviceData.roomId}`,
              });
              continue;
            }
          }

          // Create device (roomId is optional)
          const device = await prisma.device.create({
            data: {
              deviceId: deviceData.deviceId,
              roomId: deviceData.roomId || null,
              displayName:
                deviceData.displayName ||
                (room
                  ? `Device for Room ${room.roomNumber}`
                  : `Device ${deviceData.deviceId}`),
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
   * Update device (assign room, update status, etc.)
   * When room is assigned, updates all portIds to use roomNumber format
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = request.params as any;
    const { roomId, status, displayName, connectionStatus } =
      (request.body as any) || {};

    const device = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        ports: true,
      },
    });

    if (!device) {
      return reply.code(404).send({
        error: "Device not found",
        message: `Device ${deviceId} does not exist in the database`,
      });
    }

    const updateData: any = {};
    if (status) updateData.status = status;
    if (displayName) updateData.displayName = displayName;
    if (connectionStatus) updateData.connectionStatus = connectionStatus;

    let room = null;
    let shouldUpdatePortIds = false;

    // Handle room assignment
    if (roomId !== undefined) {
      if (roomId === null) {
        // Unassign room
        updateData.roomId = null;
      } else {
        // Assign/change room
        room = await prisma.room.findUnique({
          where: { id: roomId },
        });

        if (!room) {
          return reply.code(404).send({
            error: "Room not found",
            message: `Room with ID ${roomId} does not exist`,
          });
        }

        // Only update portIds if room is being assigned (was null) or changed
        if (!device.roomId || device.roomId !== roomId) {
          shouldUpdatePortIds = true;
        }
        updateData.roomId = roomId;
      }
    } else if (device.roomId && !room) {
      // If roomId not provided but device has a room, get it for portId update check
      room = await prisma.room.findUnique({
        where: { id: device.roomId },
      });
    }

    // Update device
    const updatedDevice = await prisma.device.update({
      where: { deviceId },
      data: updateData,
      include: {
        room: {
          include: {
            station: {
              include: {
                floor: true,
              },
            },
          },
        },
        ports: {
          where: { isActive: true },
        },
      },
    });

    // Update portIds if room was assigned/changed
    if (shouldUpdatePortIds && room) {
      // Fetch ports after device update to ensure we have the latest data
      const ports = await prisma.devicePort.findMany({
        where: { deviceId: device.id },
      });

      // Update each port's portId and roomId
      // Use format: B-{roomNumber} or T-{roomNumber} (add sequence if conflict)
      for (const port of ports) {
        const prefix = port.portType === "TOILET" ? "T" : "B";
        const basePortId = `${prefix}-${room.roomNumber}`;

        // Check if base portId already exists for a different port
        let finalPortId = basePortId;
        let sequence = 1;
        while (true) {
          const existing = await prisma.devicePort.findFirst({
            where: {
              portId: finalPortId,
              id: { not: port.id },
            },
          });

          if (!existing) break;
          finalPortId = `${basePortId}-${sequence}`;
          sequence++;
        }

        // Update port with new portId and roomId
        await prisma.devicePort.update({
          where: { id: port.id },
          data: {
            portId: finalPortId,
            roomId: room.id,
          },
        });
      }
    } else if (roomId === null && device.roomId) {
      // If room was unassigned, reset port roomIds but keep portIds (will be updated when reassigned)
      await prisma.devicePort.updateMany({
        where: { deviceId: device.id },
        data: { roomId: null },
      });
    }

    // Fetch updated device with refreshed ports
    const finalDevice = await prisma.device.findUnique({
      where: { deviceId },
      include: {
        room: {
          include: {
            station: {
              include: {
                floor: true,
              },
            },
          },
        },
        ports: {
          where: { isActive: true },
          orderBy: { portNumber: "asc" },
        },
      },
    });

    return {
      success: true,
      message: "Device updated successfully",
      device: finalDevice,
    };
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

  /**
   * Delete device
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    const { deviceId } = request.params as any;

    const device = await prisma.device.findUnique({
      where: { deviceId },
    });

    if (!device) {
      return reply.code(404).send({
        error: "Device not found",
        message: `Device ${deviceId} does not exist in the database`,
      });
    }

    await prisma.device.delete({
      where: { deviceId },
    });

    return {
      success: true,
      message: "Device deleted successfully",
    };
  }
}
