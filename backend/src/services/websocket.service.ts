import { WebSocket } from "@fastify/websocket";
import { EventEmitter } from "events";

interface WebSocketConnection {
  socket: WebSocket;
  userId?: string;
  role?: string;
  stations?: string[];
}

class WebSocketService extends EventEmitter {
  private connections: Map<string, WebSocketConnection> = new Map();
  private connectionCounter = 0;

  handleConnection(connection: { socket: WebSocket }, req: any) {
    const connectionId = `conn_${++this.connectionCounter}_${Date.now()}`;
    const socket = connection.socket;

    // console.log(`🔌 New WebSocket connection: ${connectionId}`);

    this.connections.set(connectionId, {
      socket: socket,
    });

    // Send welcome message
    socket.send(
      JSON.stringify({
        type: "CONNECTED",
        connectionId,
        timestamp: new Date().toISOString(),
      })
    );

    socket.on("message", (message: Buffer) => {
      try {
        const data = JSON.parse(message.toString());
        this.handleMessage(connectionId, data);
      } catch (error) {
        console.error("❌ Error parsing WebSocket message:", error);
        socket.send(
          JSON.stringify({
            type: "ERROR",
            message: "Invalid message format",
          })
        );
      }
    });

    socket.on("close", () => {
      // console.log(`🔌 WebSocket connection closed: ${connectionId}`);
      this.connections.delete(connectionId);
    });

    socket.on("error", (error) => {
      console.error(`❌ WebSocket error for ${connectionId}:`, error);
      this.connections.delete(connectionId);
    });
  }

  private handleMessage(connectionId: string, data: any) {
    const connection = this.connections.get(connectionId);
    if (!connection) return;

    switch (data.type) {
      case "AUTH":
        // Handle authentication
        connection.userId = data.userId;
        connection.role = data.role;
        connection.stations = data.stations || [];
        connection.socket.send(
          JSON.stringify({
            type: "AUTH_SUCCESS",
            timestamp: new Date().toISOString(),
          })
        );
        break;

      case "PING":
        connection.socket.send(
          JSON.stringify({
            type: "PONG",
            timestamp: new Date().toISOString(),
          })
        );
        break;

      default:
        console.warn(`⚠️  Unknown message type: ${data.type}`);
    }
  }

  /**
   * Broadcast message to all connected clients
   */
  broadcast(message: any) {
    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    this.connections.forEach((connection, connectionId) => {
      try {
        if (connection.socket.readyState === 1) {
          // OPEN
          connection.socket.send(messageStr);
          sentCount++;
        }
      } catch (error) {
        console.error(`❌ Error sending to ${connectionId}:`, error);
      }
    });

    if (sentCount > 0) {
      // console.log(`📡 Broadcasted to ${sentCount} client(s)`);
    }
  }

  /**
   * Broadcast message to specific user
   */
  broadcastToUser(userId: string, message: any) {
    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    this.connections.forEach((connection, connectionId) => {
      if (connection.userId === userId) {
        try {
          if (connection.socket.readyState === 1) {
            connection.socket.send(messageStr);
            sentCount++;
          }
        } catch (error) {
          console.error(`❌ Error sending to ${connectionId}:`, error);
        }
      }
    });

    return sentCount;
  }

  /**
   * Broadcast message to users with specific role
   */
  broadcastToRole(role: string, message: any) {
    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    this.connections.forEach((connection, connectionId) => {
      if (connection.role === role) {
        try {
          if (connection.socket.readyState === 1) {
            connection.socket.send(messageStr);
            sentCount++;
          }
        } catch (error) {
          console.error(`❌ Error sending to ${connectionId}:`, error);
        }
      }
    });

    return sentCount;
  }

  /**
   * Broadcast message to users with access to specific stations
   */
  broadcastToStations(stationIds: string[], message: any) {
    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    this.connections.forEach((connection, connectionId) => {
      // Check if user has access to any of the stations
      const hasAccess =
        connection.stations?.some((stationId) =>
          stationIds.includes(stationId)
        ) || false;

      if (
        hasAccess ||
        connection.role === "ADMIN" ||
        connection.role === "MANAGER"
      ) {
        try {
          if (connection.socket.readyState === 1) {
            connection.socket.send(messageStr);
            sentCount++;
          }
        } catch (error) {
          console.error(`❌ Error sending to ${connectionId}:`, error);
        }
      }
    });

    return sentCount;
  }

  /**
   * Get connection count
   */
  getConnectionCount(): number {
    return this.connections.size;
  }
}

export const websocketService = new WebSocketService();
