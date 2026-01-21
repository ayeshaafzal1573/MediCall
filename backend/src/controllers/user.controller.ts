import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import bcrypt from "bcryptjs";

export class UserController {
  /**
   * Get all users
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    const validated = (request as any).validated;
    const { role, stationId } = validated?.query || request.query || {};

    const where: any = {};
    if (role) {
      where.role = role;
    }

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        shift: true,
        isActive: true,
        createdAt: true,
        roleId: true,
        roleRef: {
          select: {
            id: true,
            code: true,
            name: true,
            accessLevel: true,
            canAccessAllStations: true,
            canAccessAllShifts: true,
          },
        },
        stationAssignments: {
          where: { isActive: true },
          include: {
            station: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Filter by station if provided
    let filteredUsers = users;
    if (stationId) {
      filteredUsers = users.filter((user) =>
        user.stationAssignments.some(
          (assignment) => assignment.stationId === stationId,
        ),
      );
    }

    return { users: filteredUsers };
  }

  /**
   * Get user by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { userId } = request.params as any;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        roleRef: true,
        stationAssignments: {
          where: { isActive: true },
          include: {
            station: true,
          },
        },
      },
    });

    if (!user) {
      return reply.code(404).send({ error: "User not found" });
    }

    return { user };
  }

  /**
   * Create user
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { email, password, name, role, roleId, stationIds, shift } =
      (request.body as any) || {};

    // For dynamic roles, we'll check the role being assigned
    let targetRoleCode = role;
    if (roleId) {
      const targetRole = await prisma.role.findUnique({
        where: { id: roleId },
      });
      if (targetRole) targetRoleCode = targetRole.code as any;
    }

    // ADMIN can create all, HON can create HN/SNI
    if (
      user.role === "HON" &&
      (targetRoleCode === "ADMIN" || targetRoleCode === "HON")
    ) {
      return reply.code(403).send({
        error: "HON can only create HN or SNI users",
      });
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return reply.code(409).send({ error: "User already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role: role || (targetRoleCode as any) || "SNI",
        roleId,
        shift,
      },
    });

    // Assign stations if provided and user is SNI or HN
    if (
      (role === "SNI" || role === "HN") &&
      stationIds &&
      Array.isArray(stationIds)
    ) {
      await Promise.all(
        stationIds.map((stationId: string) =>
          prisma.userStationAssignment.create({
            data: {
              userId: newUser.id,
              stationId,
              assignedBy: user.id,
              isActive: true,
            },
          }),
        ),
      );
    }

    return { user: newUser };
  }

  /**
   * Bulk create users
   */
  static async bulkCreate(request: FastifyRequest, reply: FastifyReply) {
    const currentUser = (request as any).user;
    const { users } = request.body as { users: any[] };

    if (!users || !Array.isArray(users) || users.length === 0) {
      return reply.code(400).send({ error: "No users provided" });
    }

    const allRoles = await prisma.role.findMany({ where: { isActive: true } });

    const results = {
      created: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const userData of users) {
      try {
        const { email, password, name, role, stationIds, shift } = userData;

        // Find dynamic role matching the code
        const targetRoleCode = role || "SNI";
        const matchedRole = allRoles.find((r) => r.code === targetRoleCode);
        const roleId = matchedRole?.id;

        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
          where: { email },
        });

        if (existingUser) {
          results.failed++;
          results.errors.push(`${email}: User already exists`);
          continue;
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(
          password || "Hospital@123",
          10,
        );

        // Create user
        const newUser = await prisma.user.create({
          data: {
            email,
            password: hashedPassword,
            name,
            role: targetRoleCode as any,
            roleId,
            shift: shift || null,
          },
        });

        // Assign stations if provided
        if (stationIds && Array.isArray(stationIds) && stationIds.length > 0) {
          await Promise.all(
            stationIds.map((stationId: string) =>
              prisma.userStationAssignment.create({
                data: {
                  userId: newUser.id,
                  stationId,
                  assignedBy: currentUser.id,
                  isActive: true,
                },
              }),
            ),
          );
        }

        results.created++;
      } catch (err: any) {
        results.failed++;
        results.errors.push(
          `${userData.email || "Unknown"}: ${err.message || "Unknown error"}`,
        );
      }
    }

    return {
      success: results.created > 0,
      message: `Created ${results.created} user(s), ${results.failed} failed`,
      ...results,
    };
  }

  /**
   * Update user
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { userId } = request.params as any;
    const { name, role, roleId, isActive, stationIds, shift, email, password } =
      (request.body as any) || {};

    const updateData: any = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (role) updateData.role = role;
    if (roleId) updateData.roleId = roleId;
    if (shift !== undefined) updateData.shift = shift;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    // Update station assignments if provided
    if (
      stationIds &&
      Array.isArray(stationIds) &&
      (updatedUser.role === "SNI" || updatedUser.role === "HN")
    ) {
      // Delete all current assignments for this user
      await prisma.userStationAssignment.deleteMany({
        where: { userId },
      });

      // Create new assignments
      if (stationIds.length > 0) {
        await Promise.all(
          stationIds.map((stationId: string) =>
            prisma.userStationAssignment.create({
              data: {
                userId,
                stationId,
                assignedBy: user.id,
                isActive: true,
              },
            }),
          ),
        );
      }
    }

    return { user: updatedUser };
  }

  /**
   * Delete user
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { userId } = request.params as any;

    // Cannot delete yourself
    if (userId === user.id) {
      return reply.code(400).send({ error: "Cannot delete your own account" });
    }

    await prisma.user.delete({
      where: { id: userId },
    });

    return { success: true };
  }

  /**
   * Get user login logs
   */
  static async getLoginLogs(request: FastifyRequest, reply: FastifyReply) {
    const { startDate, endDate, userId } = request.query as any;

    const where: any = {};

    if (startDate) {
      // Parse start date - if it's just a date string, set to start of day
      const start = new Date(startDate);
      if (startDate.length === 10) {
        // Format: YYYY-MM-DD
        start.setHours(0, 0, 0, 0);
      }
      where.loginAt = { ...where.loginAt, gte: start };
    }
    if (endDate) {
      // Parse end date - if it's just a date string, set to end of day (23:59:59.999)
      const end = new Date(endDate);
      if (endDate.length === 10) {
        // Format: YYYY-MM-DD
        end.setHours(23, 59, 59, 999);
      }
      where.loginAt = { ...where.loginAt, lte: end };
    }
    if (userId) {
      where.userId = userId;
    }

    const loginLogs = await prisma.userLoginLog.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            roleRef: true,
          },
        },
      },
      orderBy: { loginAt: "desc" },
    });

    return { loginLogs };
  }
}
