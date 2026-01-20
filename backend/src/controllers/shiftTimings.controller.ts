import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";

export class ShiftTimingsController {
  /**
   * Get all shift timings
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    try {
      const shiftConfigs = await prisma.systemConfig.findMany({
        where: {
          category: "SHIFT",
        },
        orderBy: {
          key: "asc",
        },
      });

      // Convert to a more usable format
      const timings: Record<string, string> = {};
      shiftConfigs.forEach((config) => {
        timings[config.key] = config.value;
      });

      return {
        timings: {
          morningStart: timings["SHIFT_MORNING_START"] || "08:30",
          morningEnd: timings["SHIFT_MORNING_END"] || "14:30",
          eveningStart: timings["SHIFT_EVENING_START"] || "14:30",
          eveningEnd: timings["SHIFT_EVENING_END"] || "20:30",
          nightStart: timings["SHIFT_NIGHT_START"] || "20:30",
          nightEnd: timings["SHIFT_NIGHT_END"] || "08:30",
        },
      };
    } catch (error) {
      console.error("Error fetching shift timings:", error);
      reply.code(500).send({ error: "Failed to fetch shift timings" });
    }
  }

  /**
   * Update shift timings
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const user = (request as any).user;
      const body = request.body as {
        morningStart?: string;
        morningEnd?: string;
        eveningStart?: string;
        eveningEnd?: string;
        nightStart?: string;
        nightEnd?: string;
      };

      // Validate time format (HH:MM)
      const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
      const timingsToUpdate = [
        { key: "SHIFT_MORNING_START", value: body.morningStart },
        { key: "SHIFT_MORNING_END", value: body.morningEnd },
        { key: "SHIFT_EVENING_START", value: body.eveningStart },
        { key: "SHIFT_EVENING_END", value: body.eveningEnd },
        { key: "SHIFT_NIGHT_START", value: body.nightStart },
        { key: "SHIFT_NIGHT_END", value: body.nightEnd },
      ];

      for (const timing of timingsToUpdate) {
        if (timing.value) {
          if (!timeRegex.test(timing.value)) {
            return reply
              .code(400)
              .send({ error: `Invalid time format for ${timing.key}. Use HH:MM format.` });
          }

          await prisma.systemConfig.upsert({
            where: { key: timing.key },
            update: {
              value: timing.value,
              updatedBy: user?.id || user?.name || "System",
            },
            create: {
              key: timing.key,
              value: timing.value,
              category: "SHIFT",
              description: `${timing.key.replace("SHIFT_", "").replace("_", " ")} time`,
              updatedBy: user?.id || user?.name || "System",
            },
          });
        }
      }

      // Return updated timings
      const shiftConfigs = await prisma.systemConfig.findMany({
        where: {
          category: "SHIFT",
        },
        orderBy: {
          key: "asc",
        },
      });

      const timings: Record<string, string> = {};
      shiftConfigs.forEach((config) => {
        timings[config.key] = config.value;
      });

      return {
        timings: {
          morningStart: timings["SHIFT_MORNING_START"] || "08:30",
          morningEnd: timings["SHIFT_MORNING_END"] || "14:30",
          eveningStart: timings["SHIFT_EVENING_START"] || "14:30",
          eveningEnd: timings["SHIFT_EVENING_END"] || "20:30",
          nightStart: timings["SHIFT_NIGHT_START"] || "20:30",
          nightEnd: timings["SHIFT_NIGHT_END"] || "08:30",
        },
        message: "Shift timings updated successfully",
      };
    } catch (error: any) {
      console.error("Error updating shift timings:", error);
      reply.code(500).send({ error: "Failed to update shift timings" });
    }
  }
}
