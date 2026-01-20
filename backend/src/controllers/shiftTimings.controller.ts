import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";

export class ShiftTimingsController {
  /**
   * Get active shift timings
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Get active shift timing configuration
      let shiftTiming = await prisma.shiftTiming.findFirst({
        where: {
          isActive: true,
        },
        orderBy: {
          updatedAt: "desc",
        },
      });

      // If no active configuration exists, create default one
      if (!shiftTiming) {
        shiftTiming = await prisma.shiftTiming.create({
          data: {
            morningStart: "08:30",
            morningEnd: "14:30",
            eveningStart: "14:30",
            eveningEnd: "20:30",
            nightStart: "20:30",
            nightEnd: "08:30",
            isActive: true,
            description: "Default shift timings",
          },
        });
      }

      return {
        timings: {
          morningStart: shiftTiming.morningStart,
          morningEnd: shiftTiming.morningEnd,
          eveningStart: shiftTiming.eveningStart,
          eveningEnd: shiftTiming.eveningEnd,
          nightStart: shiftTiming.nightStart,
          nightEnd: shiftTiming.nightEnd,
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
        description?: string;
      };

      // Validate time format (HH:MM)
      const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
      const timingsToValidate = [
        { field: "morningStart", value: body.morningStart },
        { field: "morningEnd", value: body.morningEnd },
        { field: "eveningStart", value: body.eveningStart },
        { field: "eveningEnd", value: body.eveningEnd },
        { field: "nightStart", value: body.nightStart },
        { field: "nightEnd", value: body.nightEnd },
      ];

      for (const timing of timingsToValidate) {
        if (timing.value && !timeRegex.test(timing.value)) {
          return reply
            .code(400)
            .send({ error: `Invalid time format for ${timing.field}. Use HH:MM format.` });
        }
      }

      // Get current active configuration
      const currentActive = await prisma.shiftTiming.findFirst({
        where: { isActive: true },
      });

      // Prepare update data
      const updateData: any = {
        updatedBy: user?.id || user?.name || "System",
      };

      if (body.morningStart) updateData.morningStart = body.morningStart;
      if (body.morningEnd) updateData.morningEnd = body.morningEnd;
      if (body.eveningStart) updateData.eveningStart = body.eveningStart;
      if (body.eveningEnd) updateData.eveningEnd = body.eveningEnd;
      if (body.nightStart) updateData.nightStart = body.nightStart;
      if (body.nightEnd) updateData.nightEnd = body.nightEnd;
      if (body.description !== undefined) updateData.description = body.description;

      let updatedTiming;

      if (currentActive) {
        // Update existing active configuration
        updatedTiming = await prisma.shiftTiming.update({
          where: { id: currentActive.id },
          data: updateData,
        });
      } else {
        // Create new active configuration with defaults
        updatedTiming = await prisma.shiftTiming.create({
          data: {
            morningStart: body.morningStart || "08:30",
            morningEnd: body.morningEnd || "14:30",
            eveningStart: body.eveningStart || "14:30",
            eveningEnd: body.eveningEnd || "20:30",
            nightStart: body.nightStart || "20:30",
            nightEnd: body.nightEnd || "08:30",
            isActive: true,
            description: body.description || "Shift timings configuration",
            updatedBy: user?.id || user?.name || "System",
          },
        });
      }

      return {
        timings: {
          morningStart: updatedTiming.morningStart,
          morningEnd: updatedTiming.morningEnd,
          eveningStart: updatedTiming.eveningStart,
          eveningEnd: updatedTiming.eveningEnd,
          nightStart: updatedTiming.nightStart,
          nightEnd: updatedTiming.nightEnd,
        },
        message: "Shift timings updated successfully",
      };
    } catch (error: any) {
      console.error("Error updating shift timings:", error);
      reply.code(500).send({ error: "Failed to update shift timings" });
    }
  }
}
