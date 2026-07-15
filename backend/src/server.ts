import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import websocket from "@fastify/websocket";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import path from "path";
import { mqttService } from "./services/mqtt.service";
import { websocketService } from "./services/websocket.service";
import { heartbeatMonitorService } from "./services/heartbeat-monitor.service";
import { httpFallbackService } from "./services/http-fallback.service";
import authRoutes from "./routes/auth.routes";
import overviewRoutes from "./routes/overview.routes";
import callsFrequencyRoutes from "./routes/callsfrequency.routes";
import responseTimeRoutes from "./routes/responsetime.routes";
import ledRoutes from "./routes/led.routes";
import ledIndicatorRoutes from "./routes/ledIndicator.routes";
import deviceRoutes from "./routes/device.routes";
import eventRoutes from "./routes/event.routes";
import userRoutes from "./routes/user.routes";
import mqttRoutes from "./routes/mqtt.routes";
import stationRoutes from "./routes/station.routes";
import shiftTimingsRoutes from "./routes/shiftTimings.routes";
import thresholdRoutes from "./routes/threshold.routes";
import rolesRoutes from "./routes/roles.routes";
import notificationRoutes from "./routes/notification.routes";
import dashboardConfigRoutes from "./routes/dashboardConfig.routes";
import escalationRoutes from "./routes/escalation.routes";
// Load environment variables
dotenv.config();

// Initialize Prisma Client
export const prisma = new PrismaClient();

// Create Fastify instance
const fastify = Fastify({
  trustProxy: true, // Trust proxy for correct IP address extraction
  logger: {
    level: process.env.LOG_LEVEL || "info",
    transport:
      process.env.NODE_ENV === "development"
        ? {
            target: "pino-pretty",
            options: {
              translateTime: "HH:MM:ss Z",
              ignore: "pid,hostname",
            },
          }
        : undefined,
  },
});

// Register plugins
async function build() {
  // CORS
  await fastify.register(cors, {
    origin: true,
    credentials: true,
  });

  // JWT
  await fastify.register(jwt, {
    secret: process.env.JWT_SECRET || "ncs-secret",
  });

  // Multipart for file uploads
  await fastify.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10MB
    },
  });

  // Static files for uploaded audio
  await fastify.register(fastifyStatic, {
    root: path.join(__dirname, "../public"),
    prefix: "/public/",
  });

  // Auth plugin
  const { authPlugin } = await import("./plugins/auth.plugin");
  await fastify.register(authPlugin);

  // WebSocket
  await fastify.register(websocket);

  // Register routes
  await fastify.register(authRoutes, { prefix: "/api/auth" });
  await fastify.register(overviewRoutes, { prefix: "/api/dashboard" });
  await fastify.register(callsFrequencyRoutes, { prefix: "/api/dashboard" });
  await fastify.register(responseTimeRoutes, { prefix: "/api/dashboard" });
  await fastify.register(ledRoutes, { prefix: "/api/dashboard" });
  await fastify.register(ledIndicatorRoutes, { prefix: "/api" });
  await fastify.register(deviceRoutes, { prefix: "/api/devices" });
  await fastify.register(eventRoutes, { prefix: "/api/events" });
  await fastify.register(userRoutes, { prefix: "/api/users" });
  await fastify.register(mqttRoutes, { prefix: "/api/mqtt" });
  await fastify.register(stationRoutes, { prefix: "/api/stations" });
  await fastify.register(notificationRoutes, { prefix: "/api" });
  await fastify.register(shiftTimingsRoutes, { prefix: "/api" });
  await fastify.register(thresholdRoutes, { prefix: "/api" });
  await fastify.register(rolesRoutes, { prefix: "/api" });
  await fastify.register(dashboardConfigRoutes, { prefix: "/api" });
  await fastify.register(escalationRoutes, { prefix: "/api/escalations" });
  // Import and register new routes
  const roomRoutes = await import("./routes/room.routes");
  const bedRoutes = await import("./routes/bed.routes");
  const floorRoutes = await import("./routes/floor.routes");
  const roomTypeRoutes = await import("./routes/roomType.routes");
  await fastify.register(roomRoutes.default, { prefix: "/api/rooms" });
  await fastify.register(bedRoutes.default, { prefix: "/api/beds" });
  await fastify.register(floorRoutes.default, { prefix: "/api/floors" });
  await fastify.register(roomTypeRoutes.default, { prefix: "/api/room-types" });
  // WebSocket endpoint
  fastify.get("/ws", { websocket: true }, (connection, req) => {
    websocketService.handleConnection(connection, req);
  });

  // Health check
  fastify.get("/health", async (request, reply) => {
    return { status: "ok", timestamp: new Date().toISOString() };
  });
}

// Start server
async function start() {
  try {
    await build();

    const port = parseInt(process.env.PORT || "3000", 10);
    const host = process.env.HOST || "0.0.0.0";

    await fastify.listen({ port, host });

    // Initialize MQTT service
    await mqttService.initialize();

    // Initialize heartbeat monitor service
    await heartbeatMonitorService.initialize();

    // Initialize HTTP fallback service
    await httpFallbackService.initialize();
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGINT", async () => {
  await httpFallbackService.shutdown();
  await heartbeatMonitorService.shutdown();
  await mqttService.disconnect();
  await prisma.$disconnect();
  await fastify.close();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await httpFallbackService.shutdown();
  await heartbeatMonitorService.shutdown();
  await mqttService.disconnect();
  await prisma.$disconnect();
  await fastify.close();
  process.exit(0);
});

// Start the server
start();
