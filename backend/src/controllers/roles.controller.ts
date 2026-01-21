import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";

export class RolesController {
  /**
   * Get all roles
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    try {
      const roles = await prisma.role.findMany({
        where: { isActive: true },
        orderBy: { accessLevel: "desc" },
        include: {
          _count: {
            select: { users: true },
          },
        },
      });

      return { roles };
    } catch (error) {
      console.error("Error fetching roles:", error);
      reply.code(500).send({ error: "Failed to fetch roles" });
    }
  }

  /**
   * Get a single role by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };

      const role = await prisma.role.findUnique({
        where: { id },
        include: {
          _count: {
            select: { users: true },
          },
        },
      });

      if (!role) {
        return reply.code(404).send({ error: "Role not found" });
      }

      return { role };
    } catch (error) {
      console.error("Error fetching role:", error);
      reply.code(500).send({ error: "Failed to fetch role" });
    }
  }

  /**
   * Create a new role
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    try {
      const body = request.body as {
        code: string;
        name: string;
        description?: string;
        accessLevel?: number;
        canAccessAllStations?: boolean;
        canAccessAllShifts?: boolean;
      };

      // Validate required fields
      if (!body.code || !body.name) {
        return reply
          .code(400)
          .send({ error: "Role identifier and name are required" });
      }

      // Check if role code already exists
      const existingRole = await prisma.role.findUnique({
        where: { code: body.code.toUpperCase() },
      });

      if (existingRole) {
        return reply
          .code(400)
          .send({ error: "Role with this identifier already exists" });
      }

      const role = await prisma.role.create({
        data: {
          code: body.code.toUpperCase(),
          name: body.name,
          description: body.description,
          accessLevel: body.accessLevel || 1,
          canAccessAllStations: body.canAccessAllStations || false,
          canAccessAllShifts: body.canAccessAllShifts || false,
          isSystemRole: false,
        },
      });

      return reply
        .code(201)
        .send({ role, message: "Role created successfully" });
    } catch (error: any) {
      console.error("Error creating role:", error);
      reply.code(500).send({ error: error.message || "Failed to create role" });
    }
  }

  /**
   * Update a role
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };
      const body = request.body as {
        code?: string;
        name?: string;
        description?: string;
        accessLevel?: number;
        canAccessAllStations?: boolean;
        canAccessAllShifts?: boolean;
        isActive?: boolean;
      };

      // Check if role exists
      const existingRole = await prisma.role.findUnique({
        where: { id },
      });

      if (!existingRole) {
        return reply.code(404).send({ error: "Role not found" });
      }

      // Prevent modifying system role code
      if (
        existingRole.isSystemRole &&
        body.code &&
        body.code !== existingRole.code
      ) {
        return reply
          .code(400)
          .send({ error: "Cannot modify identifier of system roles" });
      }

      // Check for code conflicts if changing
      if (body.code && body.code.toUpperCase() !== existingRole.code) {
        const codeConflict = await prisma.role.findUnique({
          where: { code: body.code.toUpperCase() },
        });
        if (codeConflict) {
          return reply
            .code(400)
            .send({ error: "Role with this identifier already exists" });
        }
      }

      const role = await prisma.role.update({
        where: { id },
        data: {
          code: body.code?.toUpperCase(),
          name: body.name,
          description: body.description,
          accessLevel: body.accessLevel,
          canAccessAllStations: body.canAccessAllStations,
          canAccessAllShifts: body.canAccessAllShifts,
          isActive: body.isActive,
        },
      });

      return { role, message: "Role updated successfully" };
    } catch (error: any) {
      console.error("Error updating role:", error);
      reply.code(500).send({ error: error.message || "Failed to update role" });
    }
  }

  /**
   * Delete a role
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };

      // Check if role exists
      const role = await prisma.role.findUnique({
        where: { id },
        include: {
          _count: {
            select: { users: true },
          },
        },
      });

      if (!role) {
        return reply.code(404).send({ error: "Role not found" });
      }

      // Prevent deleting system roles
      if (role.isSystemRole) {
        return reply.code(400).send({ error: "Cannot delete system roles" });
      }

      // Prevent deleting roles with assigned users
      if (role._count.users > 0) {
        return reply.code(400).send({
          error: `Cannot delete role. ${role._count.users} user(s) are assigned to this role.`,
        });
      }

      await prisma.role.delete({
        where: { id },
      });

      return { message: "Role deleted successfully" };
    } catch (error: any) {
      console.error("Error deleting role:", error);
      reply.code(500).send({ error: error.message || "Failed to delete role" });
    }
  }
}
