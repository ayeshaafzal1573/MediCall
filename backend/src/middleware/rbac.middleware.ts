import { FastifyRequest, FastifyReply } from "fastify";
import { UserRole } from "@prisma/client";
import { canPerformAction, hasStationAccess } from "../utils/rbac";

export function requireRole(...allowedRoles: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    let user = (request as any).user;

    if (!user) {
      try {
        user = await request.jwtVerify();
        (request as any).user = user;
      } catch (err) {
        return reply.code(401).send({ error: "Unauthorized", message: "Invalid or missing token" });
      }
    }

    if (!user || !allowedRoles.includes(user.role)) {
      return reply.code(403).send({
        error: "Forbidden",
        message: `Access denied. Required role: ${allowedRoles.join(" or ")}`,
      });
    }
  };
}

export function requireAction(action: Parameters<typeof canPerformAction>[1]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = (request as any).user;

    if (!user) {
      return reply.code(401).send({ error: "Unauthorized" });
    }

    if (!(await canPerformAction(user.role, action, user.roleId))) {
      return reply.code(403).send({
        error: "Forbidden",
        message: `You don't have permission to ${action}`,
      });
    }
  };
}

export function requireStationAccess() {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = (request as any).user;

    if (!user) {
      return reply.code(401).send({ error: "Unauthorized" });
    }

    const stationId =
      (request.params as any)?.stationId || (request.query as any)?.stationId;

    if (!stationId) {
      return reply.code(400).send({ error: "Station ID is required" });
    }

    const hasAccess = await hasStationAccess(user.id, user.role, stationId, user.roleId);

    if (!hasAccess) {
      return reply.code(403).send({
        error: "Forbidden",
        message: "You do not have access to this station",
      });
    }
  };
}

export const requireAdmin = requireRole("ADMIN");
export const requireManager = requireRole("ADMIN", "HON");
export const requireAnyRole = requireRole("ADMIN", "HON", "HN", "SNI");
