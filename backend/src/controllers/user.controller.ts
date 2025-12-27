import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import bcrypt from 'bcryptjs';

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
        isActive: true,
        createdAt: true,
        stationAssignments: {
          where: { isActive: true },
          include: {
            station: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Filter by station if provided
    let filteredUsers = users;
    if (stationId) {
      filteredUsers = users.filter((user) =>
        user.stationAssignments.some((assignment) => assignment.stationId === stationId)
      );
    }

    return { users: filteredUsers };
  }

  /**
   * Get user by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    const { userId } = (request.params as any);

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        stationAssignments: {
          where: { isActive: true },
          include: {
            station: true,
          },
        },
      },
    });

    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }

    return { user };
  }

  /**
   * Create user
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { email, password, name, role, stationIds } = (request.body as any) || {};

    // ADMIN can create MANAGER, MANAGER can create SHIFT_INCHARGE
    if (user.role === 'MANAGER' && role !== 'SHIFT_INCHARGE') {
      return reply.code(403).send({ error: 'MANAGER can only create SHIFT_INCHARGE users' });
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return reply.code(409).send({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        role,
      },
    });

    // Assign stations if provided and user is SHIFT_INCHARGE
    if (role === 'SHIFT_INCHARGE' && stationIds && Array.isArray(stationIds)) {
      await Promise.all(
        stationIds.map((stationId: string) =>
          prisma.userStationAssignment.create({
            data: {
              userId: newUser.id,
              stationId,
              assignedBy: user.id,
              isActive: true,
            },
          })
        )
      );
    }

    return { user: newUser };
  }

  /**
   * Update user
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { userId } = (request.params as any);
    const { name, role, isActive, stationIds } = (request.body as any) || {};

    const updateData: any = {};
    if (name) updateData.name = name;
    if (role) updateData.role = role;
    if (isActive !== undefined) updateData.isActive = isActive;

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    // Update station assignments if provided
    if (stationIds && Array.isArray(stationIds) && updatedUser.role === 'SHIFT_INCHARGE') {
      // Deactivate all current assignments
      await prisma.userStationAssignment.updateMany({
        where: { userId },
        data: { isActive: false },
      });

      // Create new assignments
      await Promise.all(
        stationIds.map((stationId: string) =>
          prisma.userStationAssignment.create({
            data: {
              userId,
              stationId,
              assignedBy: user.id,
              isActive: true,
            },
          })
        )
      );
    }

    return { user: updatedUser };
  }

  /**
   * Delete user
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const { userId } = (request.params as any);

    // Cannot delete yourself
    if (userId === user.id) {
      return reply.code(400).send({ error: 'Cannot delete your own account' });
    }

    await prisma.user.delete({
      where: { id: userId },
    });

    return { success: true };
  }
}

