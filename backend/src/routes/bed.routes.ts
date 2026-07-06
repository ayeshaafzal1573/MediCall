import { FastifyPluginAsync } from "fastify";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();

// Helper functions for auto-generation
const defaultPortDisplayName = (portType: "BED" | "TOILET", roomNumber: string): string => {
  const label = portType === "BED" ? "Bed" : "Toilet";
  return `${label} - Room ${roomNumber}`;
};

const generatePortId = async (
  roomNumber: string,
  portType: "BED" | "TOILET"
): Promise<string> => {
  const prefix = portType === "BED" ? "B" : "T";
  const basePortId = `${prefix}-${roomNumber}`;

  // Check if base portId already exists
  const existing = await prisma.devicePort.findUnique({
    where: { portId: basePortId },
  });

  if (!existing) {
    return basePortId;
  }

  // If exists, find next available sequence number
  let sequence = 1;
  let portId = `${basePortId}-${sequence}`;

  while (await prisma.devicePort.findUnique({ where: { portId } })) {
    sequence++;
    portId = `${basePortId}-${sequence}`;
  }

  return portId;
};

const generateMqttTopic = (deviceId: string, portNumber: number): string => {
  return `ah/2/NCS/${deviceId}/${portNumber}/t`;
};

const autoAssignPortNumber = async (
  deviceId: string,
  portType: "BED" | "TOILET"
): Promise<number> => {
  // BED ports always use port 1
  if (portType === "BED") {
    return 1;
  }

  // For toilets, find next available port (2+)
  const existingPorts = await prisma.devicePort.findMany({
    where: { deviceId },
    select: { portNumber: true },
    orderBy: { portNumber: "desc" },
  });

  if (existingPorts.length === 0) {
    return 2; // First toilet port
  }

  const maxPort = existingPorts[0].portNumber;
  return maxPort + 1;
};

// Validation schemas with optional auto-generated fields
const createBedSchema = z.object({
  deviceId: z.string().uuid().optional(), // Optional - beds can exist without device initially
  roomId: z.string().uuid(), // Room ID for this port
  portNumber: z.number().int().min(1).max(20).optional(), // Now optional (auto-assigned), max 20
  portId: z.string().optional(), // Now optional (auto-generated)
  portType: z.enum(["BED", "TOILET"]),
  displayName: z.string().optional(),
  mqttTopic: z.string().optional(), // Now optional (auto-generated)
  isActive: z.boolean().default(true),
  notes: z.string().optional(),
});

const updateBedSchema = z.object({
  deviceId: z.string().uuid().optional().nullable(), // Can be null or undefined
  roomId: z.string().uuid().optional(), // Room ID can be updated
  portNumber: z.number().int().min(1).max(20).optional(),
  portId: z.string().optional(), // Preserve custom portId if supplied
  portType: z.enum(["BED", "TOILET"]).optional(),
  displayName: z.string().optional(),
  mqttTopic: z.string().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().optional(),
});

const bedRoutes: FastifyPluginAsync = async (fastify) => {
  // Get all beds/ports
  fastify.get("/", async (request, reply) => {
    try {
      const beds = await prisma.devicePort.findMany({
        include: {
          device: {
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
            },
          },
          room: {
            include: {
              station: {
                include: {
                  floor: true,
                },
              },
            },
          },
        },
        orderBy: [
          {
            room: {
              roomNumber: "asc", // Group by room number (201, 202, etc.)
            },
          },
          {
            portType: "asc", // BED comes before TOILET alphabetically
          },
        ],
      });

      return { beds };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to fetch beds" });
    }
  });

  // Get bed by ID
  fastify.get("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };

      const bed = await prisma.devicePort.findUnique({
        where: { id },
        include: {
          device: {
            include: {
              room: {
                include: {
                  station: true,
                },
              },
            },
          },
        },
      });

      if (!bed) {
        return reply.status(404).send({ error: "Bed not found" });
      }

      return { bed };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to fetch bed" });
    }
  });

  // Create bed/port with auto-generation
  fastify.post("/", async (request, reply) => {
    try {
      const inputData = createBedSchema.parse(request.body);

      // Get room to extract room number for port ID generation
      const room = await prisma.room.findUnique({
        where: { id: inputData.roomId },
      });

      if (!room) {
        return reply.status(404).send({ error: "Room not found" });
      }

      // Verify device exists (only if deviceId provided)
      let device = null;
      if (inputData.deviceId) {
        device = await prisma.device.findUnique({
          where: { id: inputData.deviceId },
        });

        if (!device) {
          return reply.status(404).send({ error: "Device not found" });
        }
      }

      // Auto-assign port number if not provided AND deviceId is provided
      let portNumber = inputData.portNumber;
      if (!portNumber && inputData.deviceId) {
        portNumber = await autoAssignPortNumber(
          inputData.deviceId,
          inputData.portType
        );
      } else if (!portNumber) {
        // If no deviceId and no portNumber, default to 1
        portNumber = 1;
      }

      // Auto-generate portId only if not provided (custom IDs are preserved)
      const portId =
        inputData.portId ??
        (await generatePortId(room.roomNumber, inputData.portType));

      // Auto-generate MQTT topic if not provided AND device exists
      let mqttTopic = inputData.mqttTopic;
      if (!mqttTopic && device) {
        mqttTopic = generateMqttTopic(device.deviceId, portNumber);
      } else if (!mqttTopic) {
        mqttTopic = ""; // Empty topic for unassigned beds
      }

      // Create the bed/port with all required fields properly assigned
      const bed = await prisma.devicePort.create({
        data: {
          deviceId: inputData.deviceId || null, // Can be null for pre-seeded beds
          roomId: inputData.roomId, // Store the selected room
          portNumber: portNumber, // Guaranteed to be number
          portId: portId, // Guaranteed to be string
          portType: inputData.portType,
          mqttTopic: mqttTopic, // Can be empty string for unassigned
          displayName:
            inputData.displayName?.trim() ||
            defaultPortDisplayName(inputData.portType, room.roomNumber),
          isActive: inputData.isActive,
          notes: inputData.notes,
        },
        include: {
          device: {
            include: {
              room: {
                include: {
                  station: true,
                },
              },
            },
          },
        },
      });

      return { bed };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to create bed" });
    }
  });

  // Update bed/port
  fastify.put("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const data = updateBedSchema.parse(request.body);

      // Fetch existing bed to get current values
      const existingBed = await prisma.devicePort.findUnique({
        where: { id },
        include: {
          device: {
            include: {
              room: true,
            },
          },
          room: true,
        },
      });

      if (!existingBed) {
        return reply.status(404).send({ error: "Bed not found" });
      }

      let updateData: any = { ...data };

      // Determine the device to use (new or existing)
      const targetDeviceId = data.deviceId ?? existingBed.deviceId;

      // If device is changing, get the new device info
      let targetDevice = existingBed.device;
      if (data.deviceId && data.deviceId !== existingBed.deviceId) {
        const newDevice = await prisma.device.findUnique({
          where: { id: data.deviceId },
          include: { room: true },
        });

        if (!newDevice) {
          return reply.status(404).send({ error: "New device not found" });
        }

        targetDevice = newDevice;
      }

      const targetPortNumber = data.portNumber ?? existingBed.portNumber;
      const targetPortType = data.portType ?? existingBed.portType;

      // Get target room for port ID generation
      let targetRoom = existingBed.room;
      if (data.roomId && data.roomId !== existingBed.roomId) {
        const newRoom = await prisma.room.findUnique({
          where: { id: data.roomId },
        });

        if (!newRoom) {
          return reply.status(404).send({ error: "Room not found" });
        }

        targetRoom = newRoom;
      }

      if (!targetRoom) {
        return reply.status(400).send({
          error: "Room is required for port assignment",
        });
      }

      // Only regenerate portId if roomId or portType changed AND no custom portId supplied
      const roomChanged = data.roomId && data.roomId !== existingBed.roomId;
      const portTypeChanged = data.portType && data.portType !== existingBed.portType;

      if ((roomChanged || portTypeChanged) && !data.portId) {
        const newPortId = await generatePortId(
          targetRoom.roomNumber,
          targetPortType
        );
        updateData.portId = newPortId;
      } else if (data.portId) {
        // Preserve the custom portId provided in the request
        updateData.portId = data.portId;
      }

      // Regenerate MQTT topic if device or port number changed
      if (targetDevice && (data.deviceId || data.portNumber)) {
        const newMqttTopic = generateMqttTopic(
          targetDevice.deviceId,
          targetPortNumber
        );
        updateData.mqttTopic = newMqttTopic;
      }

      const bed = await prisma.devicePort.update({
        where: { id },
        data: updateData,
        include: {
          device: {
            include: {
              room: {
                include: {
                  station: true,
                },
              },
            },
          },
        },
      });

      return { bed };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to update bed" });
    }
  });

  // Delete bed/port
  fastify.delete("/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };

      await prisma.devicePort.delete({
        where: { id },
      });

      return { success: true };
    } catch (error) {
      fastify.log.error(error);
      return reply.status(500).send({ error: "Failed to delete bed" });
    }
  });

  // Bulk create beds (for Excel import)
  fastify.post("/bulk", async (request, reply) => {
    try {
      const { beds } = request.body as { beds: any[] };

      const createdBeds = [];

      for (const bedData of beds) {
        const inputData = createBedSchema.parse(bedData);

        // Get room for portId/displayName generation
        const room = await prisma.room.findUnique({
          where: { id: inputData.roomId },
        });

        if (!room) {
          throw new Error(`Room not found: ${inputData.roomId}`);
        }

        // Get device for auto-generation (optional)
        let device = null;
        if (inputData.deviceId) {
          device = await prisma.device.findUnique({
            where: { id: inputData.deviceId },
          });

          if (!device) {
            throw new Error(`Device not found: ${inputData.deviceId}`);
          }
        }

        const portNumber =
          inputData.portNumber ??
          (inputData.deviceId
            ? await autoAssignPortNumber(inputData.deviceId, inputData.portType)
            : 1);
        const portId =
          inputData.portId ??
          (await generatePortId(room.roomNumber, inputData.portType));
        const mqttTopic =
          inputData.mqttTopic ??
          (device ? generateMqttTopic(device.deviceId, portNumber) : "");

        const bed = await prisma.devicePort.create({
          data: {
            deviceId: inputData.deviceId || null,
            roomId: inputData.roomId,
            portNumber: portNumber,
            portId: portId,
            portType: inputData.portType,
            mqttTopic: mqttTopic,
            displayName:
              inputData.displayName?.trim() ||
              defaultPortDisplayName(inputData.portType, room.roomNumber),
            isActive: inputData.isActive,
            notes: inputData.notes,
          },
        });

        createdBeds.push(bed);
      }

      return { beds: createdBeds, count: createdBeds.length };
    } catch (error: any) {
      fastify.log.error(error);
      if (error.name === "ZodError") {
        return reply
          .status(400)
          .send({ error: "Invalid input", details: error.errors });
      }
      return reply.status(500).send({ error: "Failed to bulk create beds" });
    }
  });
};

export default bedRoutes;
