// websocket.ts - COMPLETE REPLACEMENT
import type { WebSocketMessage } from "../types";

const WS_URL = window.NCS_CONFIG?.VITE_WS_URL || import.meta.env.VITE_WS_URL || "ws://localhost:3000";

class WebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private isConnecting = false;
  private processedMessages: Set<string> = new Set();
  private messageCleanupInterval: NodeJS.Timeout | null = null;

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN || this.isConnecting) {
      return;
    }

    this.isConnecting = true;
    const url = `${WS_URL}/ws`;

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        console.log("✅ WebSocket connected");
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.emit("connected", {});

        // Start message cleanup interval (clear processed messages every 30 seconds)
        if (!this.messageCleanupInterval) {
          this.messageCleanupInterval = setInterval(() => {
            this.processedMessages.clear();
          }, 30000);
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (error) {
          console.error("Error parsing WebSocket message:", error);
        }
      };

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error);
        this.isConnecting = false;
        this.emit("error", { error });
      };

      this.ws.onclose = () => {
        console.log("WebSocket disconnected");
        this.isConnecting = false;
        this.emit("disconnected", {});

        // Clear cleanup interval
        if (this.messageCleanupInterval) {
          clearInterval(this.messageCleanupInterval);
          this.messageCleanupInterval = null;
        }

        // Attempt to reconnect
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++;
          setTimeout(() => {
            this.connect();
          }, this.reconnectDelay * this.reconnectAttempts);
        }
      };
    } catch (error) {
      console.error("Error creating WebSocket connection:", error);
      this.isConnecting = false;
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.messageCleanupInterval) {
      clearInterval(this.messageCleanupInterval);
      this.messageCleanupInterval = null;
    }
    this.listeners.clear();
    this.processedMessages.clear();
  }

  private handleMessage(message: WebSocketMessage): void {
    // CRITICAL: Deduplicate MQTT messages to prevent multiple API calls
    if (message.type === "MQTT_MESSAGE" && message.topicInfo) {
      const { deviceId, unitNum, type } = message.topicInfo;
      const data = message.data || {};
      const status = data.s;

      // Create unique message ID: deviceId + unitNum + status + timestamp window (100ms)
      const timestampWindow = Math.floor(Date.now() / 100);
      const messageId = `${deviceId}-${unitNum}-${type}-${status}-${timestampWindow}`;

      // Skip if we've already processed this exact message recently
      if (this.processedMessages.has(messageId)) {
        console.log(`[WebSocket] Skipping duplicate message: ${messageId}`);
        return;
      }

      // Mark as processed
      this.processedMessages.add(messageId);
    }

    // Emit specific message types
    if (message.type) {
      this.emit(message.type, message);
    }

    // Emit all messages
    this.emit("message", message);
  }

  on(event: string, callback: (data: any) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    // Return unsubscribe function
    return () => {
      const callbacks = this.listeners.get(event);
      if (callbacks) {
        callbacks.delete(callback);
        // Clean up empty sets
        if (callbacks.size === 0) {
          this.listeners.delete(event);
        }
      }
    };
  }

  private emit(event: string, data: any): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error("Error in WebSocket callback:", error);
        }
      });
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  // Get listener count for debugging
  getListenerCount(event?: string): number {
    if (event) {
      return this.listeners.get(event)?.size || 0;
    }
    let total = 0;
    this.listeners.forEach((set) => (total += set.size));
    return total;
  }
}

export const websocketService = new WebSocketService();
