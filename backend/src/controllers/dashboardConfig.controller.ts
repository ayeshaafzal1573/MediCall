import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";

const VIEW_MODE_KEY = "LED_DASHBOARD_VIEW_MODE";

export class DashboardConfigController {
  /**
   * Get LED dashboard view mode configuration
   * Returns "ward" or "floor" based on admin configuration
   */
  static async getViewMode(request: FastifyRequest, reply: FastifyReply) {
    try {
      const config = await prisma.systemConfig.findUnique({
        where: { key: VIEW_MODE_KEY },
      });

      const viewMode = config?.value || "ward";
      return { viewMode };
    } catch (error) {
      console.error("Error fetching dashboard view mode:", error);
      return { viewMode: "ward" };
    }
  }

  /**
   * Update LED dashboard view mode (admin only)
   */
  static async updateViewMode(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { viewMode } = request.body as { viewMode: string };

      if (viewMode !== "ward" && viewMode !== "floor") {
        return reply.code(400).send({
          error: "Invalid view mode. Must be 'ward' or 'floor'.",
        });
      }

      await prisma.systemConfig.upsert({
        where: { key: VIEW_MODE_KEY },
        update: { value: viewMode },
        create: {
          key: VIEW_MODE_KEY,
          value: viewMode,
          category: "LED_DASHBOARD",
          description: "LED Dashboard grouping mode (ward or floor)",
        },
      });

      return { success: true, viewMode };
    } catch (error) {
      console.error("Error updating dashboard view mode:", error);
      return reply.code(500).send({ error: "Failed to update view mode" });
    }
  }
}