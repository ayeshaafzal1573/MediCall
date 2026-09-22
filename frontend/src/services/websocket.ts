// websocket.ts — SIMULATED real-time feed.
// No real socket is opened. Instead, a timer emits realistic MQTT
// call/reset events so the app stays visibly "live" while being static.

import type { WebSocketMessage } from "../types";
import { fireRandomCall, simulateLatency } from "./mock";

class WebSocketService {
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private isConnecting = false;
  private connected = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private connectDelay: ReturnType<typeof setTimeout> | null = null;
  private processedMessages: Set<string> = new Set();

  connect(): void {
    if (this.isConnecting || this.connected) return;
    this.isConnecting = true;

    this.connectDelay = setTimeout(() => {
      this.isConnecting = false;
      this.connected = true;
      this.emit("connected", {});
      this.startSimulator();
    }, 350);
  }

  disconnect(): void {
    if (this.connectDelay) {
      clearTimeout(this.connectDelay);
      this.connectDelay = null;
    }
    this.stopSimulator();
    if (this.connected) {
      this.connected = false;
      this.emit("disconnected", {});
    }
    this.isConnecting = false;
    this.listeners.clear();
    this.processedMessages.clear();
  }

  private startSimulator(): void {
    if (this.timer) return;
    // Kick off the first event quickly so the screen feels alive immediately
    setTimeout(() => this.tick(), 1200);
    this.timer = setInterval(() => this.tick(), 4200);
  }

  private stopSimulator(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(): Promise<void> {
    if (!this.connected) return;
    try {
      // Small chance there are no events; otherwise fire a call or reset.
      if (Math.random() < 0.18) return;
      const isCall = Math.random() < 0.62;
      await simulateLatency();
      const { message } = fireRandomCall(isCall);
      this.handleMessage(message);
    } catch (e) {
      console.error("[Simulated WS] error:", e);
    }
  }

  private handleMessage(message: WebSocketMessage): void {
    // Mirrors the original dedupe logic so consumers behave identically
    if (message.type === "MQTT_MESSAGE" && message.topicInfo) {
      const { deviceId, unitNum, type } = message.topicInfo;
      const data = message.data || {};
      const status = data.s;
      const timestampWindow = Math.floor(Date.now() / 100);
      const messageId = `${deviceId}-${unitNum}-${type}-${status}-${timestampWindow}`;
      if (this.processedMessages.has(messageId)) return;
      this.processedMessages.add(messageId);
    }

    if (message.type) {
      this.emit(message.type, message);
    }
    this.emit("message", message);
  }

  on(event: string, callback: (data: any) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => {
      const callbacks = this.listeners.get(event);
      if (callbacks) {
        callbacks.delete(callback);
        if (callbacks.size === 0) this.listeners.delete(event);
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
    return this.connected;
  }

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