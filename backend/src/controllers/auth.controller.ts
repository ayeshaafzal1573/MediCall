import { FastifyRequest, FastifyReply } from "fastify";
import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../server";
import { getUserAccessibleStations } from "../utils/rbac";
import { getShiftBoundaries, getApplicableShiftsForUser } from "../utils/shift";

export class AuthController {
  /**
   * Login user
   */
  static async login(request: FastifyRequest, reply: FastifyReply) {
    const { email, password, clientIp } = request.body as {
      email: string;
      password: string;
      clientIp?: string;
    };

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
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
      return reply.code(401).send({ error: "Invalid credentials" });
    }

    if (!user.isActive) {
      return reply.code(403).send({ error: "Account is inactive" });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return reply.code(401).send({ error: "Invalid credentials" });
    }

    // Generate JWT token
    const fastify = request.server;
    const token = fastify.jwt.sign({
      id: user.id,
      email: user.email,
      role: user.role,
      roleId: user.roleId,
      name: user.name,
    });

    // Get IP address and user agent from request
    // Priority: client-provided IP > x-forwarded-for > x-real-ip > cf-connecting-ip > request.ip > socket.remoteAddress
    let ipAddress: string | null = null;

    // First, try to use client-provided IP (public IP from frontend)
    if (clientIp && clientIp.trim() !== "") {
      ipAddress = clientIp.trim();
      console.log(`[LOGIN] Using client-provided IP: ${ipAddress}`);
    } else {
      // Extract from headers (prioritize proxy headers)
      const forwardedFor = (request.headers["x-forwarded-for"] as string)
        ?.split(",")[0]
        ?.trim();
      const realIp = request.headers["x-real-ip"] as string;
      const cfConnectingIp = request.headers["cf-connecting-ip"] as string; // Cloudflare
      const socketIp = request.socket.remoteAddress;

      ipAddress =
        forwardedFor ||
        realIp ||
        cfConnectingIp ||
        request.ip ||
        socketIp ||
        null;

      // Clean up IPv6-mapped IPv4 addresses (::ffff:127.0.0.1 -> 127.0.0.1)
      if (ipAddress && ipAddress.startsWith("::ffff:")) {
        ipAddress = ipAddress.substring(7);
      }

      // For development: store localhost IPs, but log them
      // For production: these should be real IPs from proxy headers
      if (ipAddress) {
        console.log(`[LOGIN] Extracted IP from headers: ${ipAddress}`);
      }
    }

    const userAgent = (request.headers["user-agent"] as string) || null;

    // Create login log entry
    try {
      const loginLog = await prisma.userLoginLog.create({
        data: {
          userId: user.id,
          loginAt: new Date(),
          ipAddress: ipAddress?.substring(0, 50) || null, // Limit to 50 chars
          userAgent: userAgent?.substring(0, 500) || null, // Limit to 500 chars
        },
      });
      console.log(
        `[LOGIN] Created login log for user ${user.id}, IP: ${
          loginLog.ipAddress || "N/A"
        }`,
      );
    } catch (error) {
      // Log error but don't fail login
      console.error("Error creating login log:", error);
    }

    // Get accessible stations for SNI
    const stations =
      user.role === "SNI"
        ? user.stationAssignments.map((a) => a.stationId)
        : [];

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        roleId: user.roleId,
        roleRef: user.roleRef,
        stationAssignments: user.stationAssignments,
      },
    };
  }

  /**
   * Register new user (ADMIN only)
   */
  static async register(request: FastifyRequest, reply: FastifyReply) {
    const { email, password, name, role } = request.body as {
      email: string;
      password: string;
      name: string;
      role: string;
    };

    // Check if user already exists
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
        role: role as UserRole,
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

  /**
   * Check pending remarks for SNI user - calls with responseTimeSeconds > 300 and no remarks
   */
  static async checkPendingRemarks(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;

    if (!user) {
      return reply.code(401).send({ error: "Unauthorized" });
    }

    if (user.role !== "SNI") {
      return { pendingCount: 0, pendingCalls: [] };
    }

    const responseThreshold = await (async () => {
      try {
        const config = await prisma.systemConfig.findUnique({ where: { key: "RESPONSE_TIME_THRESHOLD" } });
        return parseInt(config?.value || "300", 10);
      } catch { return 300; }
    })();
const now = new Date();
    const applicableShifts = await getApplicableShiftsForUser(user.id);
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    // Build a boundary window per applicable shift, then OR them together
    // so an SNI who started on MORNING but is still active in EVENING sees
    // pending remarks from BOTH shifts, not just the current one.
    const shiftRanges = await Promise.all(
      applicableShifts.map(async (shift, index) => {
        let shiftDate = now;
        // Only the wrap-around case (assigned NIGHT, now MORNING/EVENING next day)
        // has a leading NIGHT entry that actually belongs to yesterday.
        if (index === 0 && shift === "NIGHT" && applicableShifts.length > 1) {
          shiftDate = new Date(now);
          shiftDate.setDate(shiftDate.getDate() - 1);
        }
        return getShiftBoundaries(shiftDate, shift as "MORNING" | "EVENING" | "NIGHT");
      })
    );

    const pendingCalls = await prisma.callEvent.findMany({
      where: {
        status: "RESOLVED",
        OR: shiftRanges.map((b) => ({ resetAt: { gte: b.start, lte: b.end } })),
        responseTimeSeconds: { gte: responseThreshold },
        remarks: null,
        ...(stationIds.length > 0 ? { room: { stationId: { in: stationIds } } } : {}),
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            displayName: true,
          },
        },
        port: {
          select: {
            portId: true,
            displayName: true,
          },
        },
        device: {
          select: {
            deviceId: true,
          },
        },
        station: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { timestamp: "desc" },
    });

    return {
      pendingCount: pendingCalls.length,
      pendingCalls: pendingCalls.map((c) => ({
        id: c.id,
        portId: c.portId,
        portDisplayName: c.port?.displayName || null,
        portDeviceId: c.port?.portId || null,
        deviceId: c.device?.deviceId || null,
        roomNumber: c.room?.roomNumber || null,
        stationName: c.station?.name || null,
        status: c.status,
        responseTimeSeconds: c.responseTimeSeconds,
        timestamp: c.timestamp,
      })),
    };
  }

  /**
   * Logout user - updates login log with logout time and session duration
   */
  static async logout(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;

    if (!user) {
      return reply.code(401).send({ error: "Unauthorized" });
    }

    try {
      // Find the most recent login log entry for this user that hasn't been logged out
      const loginLog = await prisma.userLoginLog.findFirst({
        where: {
          userId: user.id,
          logoutAt: null, // Only update entries that haven't been logged out
        },
        orderBy: {
          loginAt: "desc",
        },
      });

      if (loginLog) {
        const logoutAt = new Date();
        const sessionDuration = Math.floor(
          (logoutAt.getTime() - loginLog.loginAt.getTime()) / 1000,
        );

        // Update login log with logout time and session duration
        const updated = await prisma.userLoginLog.update({
          where: { id: loginLog.id },
          data: {
            logoutAt,
            sessionDuration,
          },
        });

        console.log(
          `[LOGOUT] Updated login log for user ${user.id}, loginLogId: ${loginLog.id}, session duration: ${sessionDuration}s, logoutAt: ${updated.logoutAt}`,
        );
      } else {
        console.warn(`[LOGOUT] No active login log found for user ${user.id}`);
      }

      return { success: true, message: "Logged out successfully" };
    } catch (error) {
      console.error("[LOGOUT] Error updating logout log:", error);
      // Don't fail logout even if logging fails
      return { success: true, message: "Logged out successfully" };
    }
  }
}
