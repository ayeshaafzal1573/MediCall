import { FastifyRequest, FastifyReply } from 'fastify';
import bcrypt from 'bcryptjs';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class AuthController {
  /**
   * Login user
   */
  static async login(request: FastifyRequest, reply: FastifyReply) {
    const { email, password } = request.body as { email: string; password: string };

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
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
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    if (!user.isActive) {
      return reply.code(403).send({ error: 'Account is inactive' });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const fastify = request.server;
    const token = fastify.jwt.sign({
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });

    // Get accessible stations for SHIFT_INCHARGE
    const stations = user.role === 'SHIFT_INCHARGE'
      ? user.stationAssignments.map(a => a.stationId)
      : [];

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        stationAssignments: user.stationAssignments,
      },
    };
  }

  /**
   * Register new user (ADMIN only)
   */
  static async register(request: FastifyRequest, reply: FastifyReply) {
    const { email, password, name, role } = request.body as { email: string; password: string; name: string; role: string };

    // Check if user already exists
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

    return {
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
      },
    };
  }

  /**
   * Verify JWT token
   */
  static async verify(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    return { user };
  }
}

