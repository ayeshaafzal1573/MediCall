import { FastifyInstance } from "fastify";
import { DashboardConfigController } from "../controllers/dashboardConfig.controller";
import { requireAdmin } from "../middleware/rbac.middleware";

export default async function dashboardConfigRoutes(fastify: FastifyInstance) {
  // Get LED dashboard view mode (any authenticated user)
  fastify.get(
    "/led-dashboard-view-mode",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
      ],
    },
    DashboardConfigController.getViewMode
  );

  // Update LED dashboard view mode (admin only)
  fastify.post(
    "/led-dashboard-view-mode",
    {
      preHandler: [
        async (request, reply) => {
          try {
            await request.jwtVerify();
          } catch (err) {
            reply.code(401).send({ error: "Unauthorized" });
          }
        },
        requireAdmin,
      ],
    },
    DashboardConfigController.updateViewMode
  );
}