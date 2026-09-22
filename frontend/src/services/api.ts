// api.ts — STATIC simulation of the former backend API.
// Every call resolves against an in-memory hospital dataset so the app
// runs as a fully static build; live-looking activity is fed by the
// simulated WebSocket in websocket.ts.

import type {
  LoginRequest,
  LoginResponse,
  User,
  UserRole,
  CallEvent,
  Device,
  OverviewStats,
  DashboardFilters,
  BrokerStatus,
  BrokerType,
  PortType,
} from "../types";
import {
  Shift as ShiftEnum,
  CallStatus as CallStatusEnum,
  EventType as EventTypeEnum,
  ConnectionStatus as ConnectionStatusEnum,
  PortType as PortTypeEnum,
} from "../types";
import {
  getStore,
  simulateLatency,
  eventView,
  stationView,
  roomView,
  floorView,
  deviceView,
  daysAgo,
  isoDate,
  getActiveCallCount,
  type MockCall,
  type MockDB,
  type NotificationConfig,
  type BrokerConfig,
  type LEDIndicatorConfig,
  type ShiftTimings,
} from "./mock";

function httpError(message: string, status = 400): Error & { status?: number } {
  const err = new Error(message) as Error & { status?: number };
  err.status = status;
  return err;
}

function publicUser(u: any): User {
  const role = getStore().roles.find((r) => r.id === u.roleId) || getStore().roles.find((r) => r.code === u.role);
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    roleId: u.roleId,
    roleRef: role,
    shift: u.shift,
    isActive: u.isActive,
    stationAssignments: u.stationAssignments,
  };
}

function fakeToken(userId: string): string {
  const body = btoa(
    unescape(encodeURIComponent(JSON.stringify({ sub: userId, iat: Date.now(), demo: true }))),
  );
  return `demo.${body}.signature-static`;
}

function isSameDate(iso: string, dateStr: string): boolean {
  return isoDate(new Date(iso)) === dateStr;
}

function toStrArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value === "string" && value.length > 0) return value.split(",");
  return [];
}

/* ---------- filter helpers ---------- */

function applyRange(
  calls: MockCall[],
  startDate?: string,
  endDate?: string,
): MockCall[] {
  let out = calls;
  if (startDate) out = out.filter((c) => c.timestamp >= startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    out = out.filter((c) => new Date(c.timestamp).getTime() <= end.getTime());
  }
  return out;
}

function applyFilters(calls: MockCall[], filters?: DashboardFilters): MockCall[] {
  let out = calls;
  if (filters?.dateRange) {
    out = applyRange(out, filters.dateRange.start, filters.dateRange.end);
  }
  const roomIds = toStrArray(filters?.roomId as any);
  if (roomIds.length > 0) {
    out = out.filter((c) => c.roomId && roomIds.includes(c.roomId));
  }
  const stationIds = toStrArray(filters?.stationId as any);
  if (stationIds.length > 0) {
    out = out.filter((c) => c.stationId && stationIds.includes(c.stationId));
  }
  if (filters?.shift) {
    out = out.filter((c) => c.shift === filters.shift);
  }
  if (filters?.loggedByUserId) {
    out = out.filter((c) => c.loggedByUserId === filters.loggedByUserId);
  }
  if (filters?.responseTimeFilter && filters.responseTimeFilter !== "all") {
    out = out.filter((c) => {
      const s = c.responseTimeSeconds;
      if (s === null || s === undefined) return false;
      switch (filters.responseTimeFilter) {
        case "less3":
          return s < 180;
        case "3to5":
          return s >= 180 && s < 300;
        case "5to10":
          return s >= 300 && s < 600;
        case "more10":
          return s >= 600;
        default:
          return true;
      }
    });
  }
  return out;
}

function sortedByLatest(calls: MockCall[]): MockCall[] {
  return [...calls].sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
}

function avg(list: number[]): number {
  if (list.length === 0) return 0;
  return Math.round(list.reduce((a, b) => a + b, 0) / list.length);
}

function currentShiftKey(): string {
  const h = new Date().getHours();
  if (h >= 8 && h < 14) return "MORNING";
  if (h >= 14 && h < 20) return "EVENING";
  return "NIGHT";
}

/* ---------- CRUD helpers ---------- */

function nextEntityId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

function touchUser(user: any): User {
  return { ...publicUser(user) };
}

class ApiService {
  public baseUrl = "";

  /* ===================== AUTH ===================== */

  private currentUserId(): string | null {
    try {
      const user = localStorage.getItem("user");
      if (!user) return null;
      return JSON.parse(user).id;
    } catch {
      return null;
    }
  }

  async login(credentials: LoginRequest): Promise<LoginResponse> {
    await simulateLatency();
    const db = getStore();
    const email = (credentials.email || "").trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !user.isActive) {
      throw httpError("Invalid email or password", 401);
    }
    if (credentials.password && credentials.password !== user.password) {
      throw httpError("Invalid email or password", 401);
    }

    db.loginLogs.unshift({
      id: nextEntityId("ll"),
      userId: user.id,
      loginAt: new Date().toISOString(),
      logoutAt: null,
      sessionDuration: null,
      ipAddress: credentials.clientIp || "192.168.50.10",
      userAgent: navigator.userAgent,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });

    return { token: fakeToken(user.id), user: touchUser(user) };
  }

  async verify(): Promise<{ user: User }> {
    await simulateLatency();
    const raw = localStorage.getItem("user");
    if (!raw) throw httpError("Not authenticated", 401);
    try {
      return { user: JSON.parse(raw) as User };
    } catch {
      throw httpError("Invalid session", 401);
    }
  }

  async logout(): Promise<{ success: boolean; message: string }> {
    await simulateLatency();
    const userId = this.currentUserId();
    if (userId) {
      const db = getStore();
      const log = db.loginLogs.find(
        (l) => l.userId === userId && l.logoutAt === null,
      );
      if (log) {
        log.logoutAt = new Date().toISOString();
        log.sessionDuration = Math.max(
          0,
          Math.round((new Date(log.logoutAt).getTime() - new Date(log.loginAt).getTime()) / 1000),
        );
      }
    }
    localStorage.removeItem("token");
    return { success: true, message: "Logged out" };
  }

  /* ===================== DASHBOARD ===================== */

  async getOverview(filters?: DashboardFilters): Promise<{
    stats: OverviewStats & { onTimeCallsCount: number };
    activeCalls: CallEvent[];
    recentCalls: CallEvent[];
    perUserMetrics: Array<{
      userId: string | null;
      userName: string;
      avgResponseTimeSeconds: number;
      callCount: number;
    }>;
    config: { responseTimeThreshold: number };
  }> {
    await simulateLatency();
    const db = getStore();
    const threshold = Number(db.thresholds.responseTime.value) || 300;
    const calls = applyFilters(db.calls, filters);
    const active = calls.filter(
      (c) =>
        c.eventType === EventTypeEnum.CALL &&
        (c.status === CallStatusEnum.PENDING || c.status === CallStatusEnum.IN_PROGRESS),
    );
    const resolved = calls.filter(
      (c) => c.status === CallStatusEnum.RESOLVED && c.responseTimeSeconds !== null && c.responseTimeSeconds !== undefined,
    );
    const onTime = resolved.filter((c) => (c.responseTimeSeconds as number) <= threshold);

    const perUser: Record<string, { userName: string; seconds: number[] }> = {};
    resolved.forEach((c) => {
      const key = c.loggedByUserId || "unassigned";
      if (!perUser[key]) perUser[key] = { userName: c.loggedBy || "Unassigned", seconds: [] };
      perUser[key].seconds.push(c.responseTimeSeconds as number);
    });
    const perUserMetrics = Object.entries(perUser).map(([userId, v]) => ({
      userId: userId === "unassigned" ? null : userId,
      userName: v.userName,
      avgResponseTimeSeconds: avg(v.seconds),
      callCount: v.seconds.length,
    }));

    return {
      stats: {
        activeCalls: active.length,
        totalCalls: calls.length,
        avgResponseTime: avg(resolved.map((c) => c.responseTimeSeconds as number)),
        completionRate: calls.length
          ? Math.round((resolved.length / calls.length) * 100)
          : 0,
        onTimeCallsCount: onTime.length,
      },
      activeCalls: sortedByLatest(active).map(eventView),
      recentCalls: sortedByLatest(resolved).slice(0, 12).map(eventView),
      perUserMetrics,
      config: { responseTimeThreshold: threshold },
    };
  }

  async getCallFrequency(filters?: DashboardFilters): Promise<{
    totalCalls: number;
    callsByShift: Record<string, number>;
    currentShiftStats: Record<string, number>;
    trends: Array<{ date: string; morning: number; evening: number; night: number }>;
    min: number;
    max: number;
    avg: number;
  }> {
    await simulateLatency();
    const db = getStore();
    const calls = applyFilters(db.calls, filters);

    const callsByShift = {
      MORNING: calls.filter((c) => c.shift === ShiftEnum.MORNING).length,
      EVENING: calls.filter((c) => c.shift === ShiftEnum.EVENING).length,
      NIGHT: calls.filter((c) => c.shift === ShiftEnum.NIGHT).length,
    };
    const currentKey = currentShiftKey();
    const currentShiftStats = {
      total: calls.filter((c) => c.shift === currentKey).length,
      [currentKey]: calls.filter((c) => c.shift === currentKey).length,
    };

    const trends: Array<{ date: string; morning: number; evening: number; night: number }> = [];
    for (let d = 6; d >= 0; d -= 1) {
      const dateStr = isoDate(new Date(Date.now() - d * 864e5));
      const dayCalls = calls.filter((c) => isSameDate(c.timestamp, dateStr));
      trends.push({
        date: dateStr,
        morning: dayCalls.filter((c) => c.shift === ShiftEnum.MORNING).length,
        evening: dayCalls.filter((c) => c.shift === ShiftEnum.EVENING).length,
        night: dayCalls.filter((c) => c.shift === ShiftEnum.NIGHT).length,
      });
    }

    const dailyTotals = trends.map((t) => t.morning + t.evening + t.night);
    return {
      totalCalls: calls.length,
      callsByShift,
      currentShiftStats,
      trends,
      min: dailyTotals.length ? Math.min(...dailyTotals) : 0,
      max: dailyTotals.length ? Math.max(...dailyTotals) : 0,
      avg: dailyTotals.length ? avg(dailyTotals) : 0,
    };
  }

  async getResponseTime(filters?: DashboardFilters): Promise<{
    avgResponseTime: number;
    responseTimeByShift: Record<string, number>;
    trends: Array<{ date: string; morning: number; evening: number; night: number; total: number }>;
    min: number;
    max: number;
    avg: number;
  }> {
    await simulateLatency();
    const db = getStore();
    const calls = applyFilters(db.calls, filters).filter(
      (c) => c.responseTimeSeconds !== null && c.responseTimeSeconds !== undefined,
    );

    const rt = (list: MockCall[]) => avg(list.map((c) => c.responseTimeSeconds as number));

    const trends: Array<{ date: string; morning: number; evening: number; night: number; total: number }> = [];
    for (let d = 6; d >= 0; d -= 1) {
      const dateStr = isoDate(new Date(Date.now() - d * 864e5));
      const dayCalls = calls.filter((c) => isSameDate(c.timestamp, dateStr));
      const m = dayCalls.filter((c) => c.shift === ShiftEnum.MORNING);
      const e = dayCalls.filter((c) => c.shift === ShiftEnum.EVENING);
      const n = dayCalls.filter((c) => c.shift === ShiftEnum.NIGHT);
      trends.push({ date: dateStr, morning: rt(m), evening: rt(e), night: rt(n), total: rt(dayCalls) });
    }

    const min = trends.length ? Math.min(...trends.map((t) => t.total)) : 0;
    const max = trends.length ? Math.max(...trends.map((t) => t.total)) : 0;

    return {
      avgResponseTime: rt(calls),
      responseTimeByShift: {
        MORNING: rt(calls.filter((c) => c.shift === ShiftEnum.MORNING)),
        EVENING: rt(calls.filter((c) => c.shift === ShiftEnum.EVENING)),
        NIGHT: rt(calls.filter((c) => c.shift === ShiftEnum.NIGHT)),
      },
      trends,
      min,
      max,
      avg: trends.length ? avg(trends.map((t) => t.total)) : 0,
    };
  }

  /* ===================== DEVICES ===================== */

  async getDevices(): Promise<{ devices: Device[] }> {
    await simulateLatency();
    const sorted = [...getStore().devices].sort((a, b) =>
      a.deviceId.localeCompare(b.deviceId),
    );
    return { devices: sorted.map((d) => deviceView(d) as unknown as Device) };
  }

  async getDevice(deviceId: string): Promise<{ device: Device }> {
    await simulateLatency();
    const device = getStore().devices.find((d) => d.deviceId === deviceId);
    if (!device) throw httpError("Device not found", 404);
    return { device: deviceView(device) as unknown as Device };
  }

  async getOnlineDevices(): Promise<{ devices: Device[] }> {
    await simulateLatency();
    const online = getStore().devices.filter(
      (d) => d.connectionStatus === ConnectionStatusEnum.ONLINE,
    );
    return { devices: online.map((d) => deviceView(d) as unknown as Device) };
  }

  async createDevice(deviceData: {
    deviceId: string;
    roomId?: string | null;
    displayName?: string;
    totalPorts?: number;
    status?: string;
  }): Promise<{ success: boolean; message: string; device: Device }> {
    await simulateLatency();
    const db = getStore();
    if (db.devices.some((d) => d.deviceId === deviceData.deviceId)) {
      throw httpError(`Device with ID ${deviceData.deviceId} already exists`, 409);
    }
    const totalPorts = deviceData.totalPorts || 4;
    const ports = Array.from({ length: totalPorts }, (_, i) => {
      const n = i + 1;
      return {
        id: nextEntityId("prt"),
        portNumber: n,
        portId: `${deviceData.deviceId}-U${n}`,
        portType: PortTypeEnum.BED,
        displayName: `Unit ${n}`,
        isCallActive: false,
        isActive: true,
        mqttTopic: `medicall/2/NCS/${deviceData.deviceId}/U${n}`,
      };
    });
    const device = {
      id: nextEntityId("dev"),
      deviceId: deviceData.deviceId,
      roomId: deviceData.roomId || null,
      displayName: deviceData.displayName || deviceData.deviceId,
      totalPorts,
      status: (deviceData.status || "ACTIVE") as any,
      connectionStatus: ConnectionStatusEnum.ONLINE,
      ipAddress: `192.168.${Math.floor(Math.random() * 20)}.${Math.floor(Math.random() * 240) + 10}`,
      lastSeenAt: new Date().toISOString(),
      testMode: false,
      ports,
    };
    db.devices.push(device as any);
    return {
      success: true,
      message: "Device created successfully",
      device: deviceView(device as any) as unknown as Device,
    };
  }

  async updateDevice(
    deviceId: string,
    deviceData: {
      roomId?: string | null;
      displayName?: string;
      status?: string;
      connectionStatus?: string;
    },
  ): Promise<{ success: boolean; message: string; device: Device }> {
    await simulateLatency();
    const db = getStore();
    const device = db.devices.find((d) => d.deviceId === deviceId);
    if (!device) throw httpError("Device not found", 404);
    if (deviceData.roomId !== undefined) device.roomId = deviceData.roomId;
    if (deviceData.displayName !== undefined) device.displayName = deviceData.displayName;
    if (deviceData.status !== undefined) device.status = deviceData.status as any;
    if (deviceData.connectionStatus !== undefined) {
      device.connectionStatus = deviceData.connectionStatus as any;
    }
    device.lastSeenAt = new Date().toISOString();
    return {
      success: true,
      message: "Device updated successfully",
      device: deviceView(device) as unknown as Device,
    };
  }

  async deleteDevice(deviceId: string): Promise<{ success: boolean; message: string }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.devices.findIndex((d) => d.deviceId === deviceId);
    if (idx === -1) throw httpError("Device not found", 404);
    db.devices.splice(idx, 1);
    return { success: true, message: "Device deleted" };
  }

  async bulkCreateDevices(devices: any[]): Promise<{
    success: boolean;
    message: string;
    created: number;
    failed: number;
    results: any;
  }> {
    let created = 0;
    let failed = 0;
    const results: any[] = [];
    for (const d of devices) {
      try {
        await this.createDevice(d);
        created += 1;
        results.push({ deviceId: d.deviceId, status: "created" });
      } catch {
        failed += 1;
        results.push({ deviceId: d.deviceId, status: "failed" });
      }
    }
    return {
      success: failed === 0,
      message: `Created ${created}, failed ${failed}`,
      created,
      failed,
      results,
    };
  }

  async sendDeviceControl(
    deviceId: string,
    payload: {
      lt?: Record<string, "b" | "t">;
      rb?: number;
      tst?: number;
      rst?: number;
      ip?: string;
    },
  ): Promise<{
    success: boolean;
    message: string;
    topic: string;
    payload: any;
    broker: string;
    deviceId: string;
    timestamp: string;
    error?: string;
  }> {
    await simulateLatency();
    const db = getStore();
    const device = db.devices.find((d) => d.deviceId === deviceId);
    if (!device) throw httpError("Device not found", 404);

    if (payload.tst !== undefined) {
      device.testMode = payload.tst === 1;
      device.lastSeenAt = new Date().toISOString();
    }
    if (payload.rb !== undefined) {
      const port = device.ports.find((p) => p.portNumber === payload.rb);
      if (port) port.isCallActive = false;
      const call = db.calls
        .filter(
          (c) =>
            c.deviceId === deviceId &&
            c.portNumber === payload.rb &&
            (c.status === CallStatusEnum.PENDING || c.status === CallStatusEnum.IN_PROGRESS),
        )
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))[0];
      if (call) {
        call.status = CallStatusEnum.RESOLVED;
        call.resolved = true;
        call.responseTimeSeconds = Math.max(
          1,
          Math.round((Date.now() - new Date(call.timestamp).getTime()) / 1000),
        );
        call.resetAt = new Date().toISOString();
      }
    }
    if (payload.lt) {
      Object.entries(payload.lt).forEach(([unit, type]) => {
        const port = device.ports.find((p) => p.portNumber === Number(unit));
        if (port) port.portType = type === "t" ? PortTypeEnum.TOILET : PortTypeEnum.BED;
      });
    }
    if (payload.ip) {
      device.ipAddress = payload.ip;
    }

    return {
      success: true,
      message: `Command sent to ${deviceId}`,
      topic: `medicall/2/NCS/${deviceId}/control`,
      payload,
      broker: db.brokerStatus.currentBroker,
      deviceId,
      timestamp: new Date().toISOString(),
    };
  }

  /* ===================== EVENTS ===================== */

  async getEvents(filters?: {
    status?: string;
    stationId?: string;
    startDate?: string;
    endDate?: string;
    roomId?: string;
    shift?: string;
    loggedByUserId?: string;
    responseTimeFilter?: string;
    eventType?: string;
  }): Promise<{ events: CallEvent[] }> {
    await simulateLatency();
    const db = getStore();
    let calls = [...db.calls];
    if (filters) {
      if (filters.status && filters.status !== "all") {
        calls = calls.filter((c) => c.status === filters.status);
      }
      if (filters.stationId) {
        const ids = filters.stationId.split(",");
        calls = calls.filter((c) => c.stationId && ids.includes(c.stationId));
      }
      calls = applyRange(calls, filters.startDate, filters.endDate);
      if (filters.roomId) {
        const ids = filters.roomId.split(",");
        calls = calls.filter((c) => c.roomId && ids.includes(c.roomId));
      }
      if (filters.shift) calls = calls.filter((c) => c.shift === filters.shift);
      if (filters.loggedByUserId) {
        calls = calls.filter((c) => c.loggedByUserId === filters.loggedByUserId);
      }
      if (filters.eventType) calls = calls.filter((c) => c.eventType === filters.eventType);
    }
    return { events: sortedByLatest(calls).map(eventView) };
  }

  async assignNurse(eventId: string, nurseName: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const call = getStore().calls.find((c) => c.id === eventId);
    if (!call) throw httpError("Event not found", 404);
    call.status = CallStatusEnum.IN_PROGRESS;
    call.assignedNurseName = nurseName;
    call.assignedUser = { id: "user-assigned", name: nurseName, role: "SNI" };
    return { success: true };
  }

  async resetCall(eventId: string, nurseName: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    const call = db.calls.find((c) => c.id === eventId);
    if (!call) throw httpError("Event not found", 404);
    const now = Date.now();
    call.status = CallStatusEnum.RESOLVED;
    call.resolved = true;
    call.responseTimeSeconds = Math.max(
      1,
      Math.round((now - new Date(call.timestamp).getTime()) / 1000),
    );
    call.resetBy = nurseName;
    call.resetAt = new Date(now).toISOString();
    const device = db.devices.find((d) => d.deviceId === call.deviceId);
    if (device) {
      const port = device.ports.find((p) => p.portNumber === call.portNumber);
      if (port) port.isCallActive = false;
    }
    return { success: true };
  }

  async updateRemarks(eventId: string, remarks: string): Promise<{ event: CallEvent }> {
    await simulateLatency();
    const db = getStore();
    const call = db.calls.find((c) => c.id === eventId);
    if (!call) throw httpError("Event not found", 404);
    call.remarks = remarks;
    db.auditLogs.push({
      id: nextEntityId("al"),
      callEventId: call.id,
      previousRemark: null,
      updatedRemark: remarks,
      updatedAt: new Date().toISOString(),
      updatedByUser: {
        id: this.currentUserId() || "user-admin",
        name: "Current User",
        email: "user@medicall.demo",
      },
      callEvent: { id: call.id, timestamp: call.timestamp },
    });
    return { event: eventView(call) };
  }

  async bulkUpdateRemarks(
    items: Array<{ eventId: string; remark: string }>,
  ): Promise<{ updated: number; events: CallEvent[] }> {
    let updated = 0;
    const events: CallEvent[] = [];
    for (const item of items) {
      try {
        const { event } = await this.updateRemarks(item.eventId, item.remark);
        updated += 1;
        events.push(event);
      } catch {
        // skip failures
      }
    }
    return { updated, events };
  }

  async checkPendingRemarks(): Promise<{
    pendingCount: number;
    pendingCalls: Array<{
      id: string;
      portId: string;
      portDisplayName: string | null;
      portDeviceId: string | null;
      deviceId: string | null;
      roomNumber: string | null;
      stationName: string | null;
      status: string;
      responseTimeSeconds: number | null;
      timestamp: string;
    }>;
  }> {
    await simulateLatency();
    const db = getStore();
    const threshold = Number(db.thresholds.responseTime.value) || 300;
    const pending = db.calls.filter(
      (c) =>
        c.status === CallStatusEnum.RESOLVED &&
        !c.remarks &&
        c.responseTimeSeconds !== null &&
        c.responseTimeSeconds !== undefined &&
        (c.responseTimeSeconds as number) >= threshold,
    );
    const pendingCalls = pending.slice(0, 20).map((c) => ({
      id: c.id,
      portId: c.portId,
      portDisplayName: null,
      portDeviceId: c.deviceId,
      deviceId: c.deviceId,
      roomNumber: db.rooms.find((r) => r.id === c.roomId)?.roomNumber || null,
      stationName: db.stations.find((s) => s.id === c.stationId)?.name || null,
      status: c.status,
      responseTimeSeconds: c.responseTimeSeconds as number | null,
      timestamp: c.timestamp,
    }));
    return { pendingCount: pendingCalls.length, pendingCalls };
  }

  async logEvent(eventId: string, loggedBy: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const call = getStore().calls.find((c) => c.id === eventId);
    if (!call) throw httpError("Event not found", 404);
    call.loggedBy = loggedBy;
    return { success: true };
  }

  async getEventAuditLogs(eventId: string): Promise<{
    auditLogs: Array<{
      id: string;
      callEventId: string;
      previousRemark: string | null;
      updatedRemark: string;
      updatedAt: string;
      updatedByUser: { id: string; name: string; email: string };
    }>;
  }> {
    await simulateLatency();
    const logs = getStore().auditLogs
      .filter((l) => l.callEventId === eventId)
      .map((l) => ({
        id: l.id,
        callEventId: l.callEventId,
        previousRemark: l.previousRemark,
        updatedRemark: l.updatedRemark,
        updatedAt: l.updatedAt,
        updatedByUser: l.updatedByUser,
      }));
    return { auditLogs: logs };
  }

  async getAllAuditLogs(params?: {
    startDate?: string;
    endDate?: string;
  }): Promise<{
    auditLogs: Array<{
      id: string;
      callEventId: string;
      previousRemark: string | null;
      updatedRemark: string;
      updatedAt: string;
      updatedByUser: { id: string; name: string; email: string };
      callEvent: {
        id: string;
        timestamp: string;
        port?: {
          device?: {
            room?: { roomNumber: string; displayName?: string };
            station?: { name: string };
          };
        };
      };
    }>;
  }> {
    await simulateLatency();
    const db = getStore();
    let logs = [...db.auditLogs];
    if (params?.startDate) logs = logs.filter((l) => l.updatedAt >= params.startDate!);
    if (params?.endDate) logs = logs.filter((l) => l.updatedAt <= params.endDate!);
    logs = logs.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

    const withCall = logs.map((l) => {
      const call = db.calls.find((c) => c.id === l.callEventId);
      const room = db.rooms.find((r) => r.id === call?.roomId);
      const station = db.stations.find((s) => s.id === call?.stationId);
      return {
        ...l,
        callEvent: {
          id: l.callEventId,
          timestamp: call?.timestamp || l.updatedAt,
          port: {
            device: {
              room: room ? { roomNumber: room.roomNumber, displayName: room.displayName } : undefined,
              station: station ? { name: station.name } : undefined,
            },
          },
        },
      };
    });
    return { auditLogs: withCall };
  }

  /* ===================== LED / CONFIG ===================== */

  async getLEDDashboardViewMode(): Promise<{ viewMode: string }> {
    await simulateLatency();
    return { viewMode: getStore().ledViewMode };
  }

  async updateLEDDashboardViewMode(
    viewMode: string,
  ): Promise<{ success: boolean; viewMode: string }> {
    await simulateLatency();
    getStore().ledViewMode = viewMode;
    return { success: true, viewMode };
  }

  async getBrokerStatus(): Promise<BrokerStatus> {
    await simulateLatency();
    return { ...getStore().brokerStatus };
  }

  async switchBroker(brokerType: "local" | "cloud"): Promise<{
    success: boolean;
    message: string;
    broker: string;
  }> {
    await simulateLatency();
    const db = getStore();
    db.brokerStatus.currentBroker = brokerType as BrokerType;
    db.brokerStatus.isConnected = true;
    return {
      success: true,
      message: `Switched to ${brokerType} broker`,
      broker: brokerType,
    };
  }

  async getBrokerConfig(): Promise<BrokerConfig> {
    await simulateLatency();
    return { ...getStore().brokerConfig };
  }

  async updateBrokerConfig(config: Partial<BrokerConfig>): Promise<{
    success: boolean;
    message: string;
  }> {
    await simulateLatency();
    const db = getStore();
    Object.assign(db.brokerConfig, config);
    return { success: true, message: "Configuration saved (static demo)" };
  }

  /* ===================== USERS ===================== */

  async getUsers(filters?: { role?: string; stationId?: string }): Promise<{ users: User[] }> {
    await simulateLatency();
    let users = [...getStore().users];
    if (filters?.role) {
      users = users.filter((u) => u.role === filters.role || u.roleId === filters.role);
    }
    if (filters?.stationId) {
      users = users.filter(
        (u) => u.stationAssignments?.some((a) => a.stationId === filters.stationId),
      );
    }
    return { users: users.map(touchUser) };
  }

  async getUser(userId: string): Promise<{ user: User }> {
    await simulateLatency();
    const user = getStore().users.find((u) => u.id === userId);
    if (!user) throw httpError("User not found", 404);
    return { user: touchUser(user) };
  }

  async createUser(userData: {
    email: string;
    password: string;
    name: string;
    role: "ADMIN" | "HON" | "HN" | "SNI";
    roleId?: string;
    stationIds?: string[];
    shift?: string;
  }): Promise<{ user: User }> {
    await simulateLatency();
    const db = getStore();
    if (db.users.some((u) => u.email.toLowerCase() === (userData.email || "").toLowerCase())) {
      throw httpError("A user with this email already exists", 409);
    }
    const user = {
      id: nextEntityId("user"),
      email: userData.email,
      password: userData.password || "MediCall@123",
      name: userData.name,
      role: userData.role as UserRole,
      roleId: userData.roleId || (userData.role === "ADMIN" ? "role-admin" : `role-${userData.role.toLowerCase()}`),
      shift: userData.shift || "MORNING",
      isActive: true,
      stationAssignments: (userData.stationIds || []).map((stationId) => ({
        id: nextEntityId("ua"),
        stationId,
        isActive: true,
      })),
    };
    db.users.push(user);
    return { user: touchUser(user) };
  }

  async updateUser(
    userId: string,
    userData: {
      name?: string;
      email?: string;
      password?: string;
      role?: "ADMIN" | "HON" | "HN" | "SNI";
      roleId?: string;
      isActive?: boolean;
      stationIds?: string[];
      shift?: string;
    },
  ): Promise<{ user: User }> {
    await simulateLatency();
    const user = getStore().users.find((u) => u.id === userId);
    if (!user) throw httpError("User not found", 404);
    if (userData.name !== undefined) user.name = userData.name;
    if (userData.email !== undefined) user.email = userData.email;
    if (userData.password !== undefined && userData.password) user.password = userData.password;
    if (userData.role !== undefined) user.role = userData.role as UserRole;
    if (userData.roleId !== undefined) user.roleId = userData.roleId;
    if (userData.isActive !== undefined) user.isActive = userData.isActive;
    if (userData.shift !== undefined) user.shift = userData.shift;
    if (userData.stationIds !== undefined) {
      user.stationAssignments = userData.stationIds.map((stationId) => ({
        id: nextEntityId("ua"),
        stationId,
        isActive: true,
      }));
    }
    return { user: touchUser(user) };
  }

  async deleteUser(userId: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) throw httpError("User not found", 404);
    db.users.splice(idx, 1);
    return { success: true };
  }

  async bulkCreateUsers(users: any[]): Promise<{
    success: boolean;
    created: number;
    failed: number;
    errors: string[];
    message: string;
  }> {
    let created = 0;
    const errors: string[] = [];
    for (const u of users) {
      try {
        await this.createUser(u);
        created += 1;
      } catch (e: any) {
        errors.push(e.message || "failed");
      }
    }
    return {
      success: errors.length === 0,
      created,
      failed: errors.length,
      errors,
      message: `Created ${created} users`,
    };
  }

  async getLoginLogs(params?: {
    startDate?: string;
    endDate?: string;
    userId?: string;
  }): Promise<{ loginLogs: any[] }> {
    await simulateLatency();
    let logs = [...getStore().loginLogs];
    if (params?.startDate) logs = logs.filter((l) => l.loginAt >= params.startDate!);
    if (params?.endDate) logs = logs.filter((l) => l.loginAt <= params.endDate!);
    if (params?.userId) logs = logs.filter((l) => l.userId === params.userId);
    logs = logs.sort((a, b) => (a.loginAt < b.loginAt ? 1 : -1));
    return { loginLogs: logs.map((l) => ({ ...l })) };
  }

  /* ===================== STATIONS ===================== */

  async getStations(): Promise<{ stations: any[] }> {
    await simulateLatency();
    const sorted = [...getStore().stations].sort((a, b) => a.name.localeCompare(b.name));
    return { stations: sorted.map(stationView) };
  }

  async getStation(stationId: string): Promise<{ station: any }> {
    await simulateLatency();
    const station = getStore().stations.find((s) => s.id === stationId);
    if (!station) throw httpError("Station not found", 404);
    return { station: stationView(station) };
  }

  async createStation(stationData: {
    floorId: string;
    name: string;
    description?: string;
    screenName?: string;
    isActive?: boolean;
  }): Promise<{ station: any }> {
    await simulateLatency();
    const db = getStore();
    const station = {
      id: nextEntityId("st"),
      floorId: stationData.floorId,
      name: stationData.name,
      description: stationData.description || "",
      screenName: stationData.screenName || stationData.name,
      isActive: stationData.isActive !== false,
      floor: db.floors.find((f) => f.id === stationData.floorId),
    };
    db.stations.push(station);
    return { station: stationView(station) };
  }

  async updateStation(
    stationId: string,
    stationData: {
      floorId?: string;
      name?: string;
      description?: string;
      screenName?: string;
      isActive?: boolean;
    },
  ): Promise<{ station: any }> {
    await simulateLatency();
    const db = getStore();
    const station = db.stations.find((s) => s.id === stationId);
    if (!station) throw httpError("Station not found", 404);
    if (stationData.floorId !== undefined) station.floorId = stationData.floorId;
    if (stationData.name !== undefined) station.name = stationData.name;
    if (stationData.description !== undefined) station.description = stationData.description;
    if (stationData.screenName !== undefined) station.screenName = stationData.screenName;
    if (stationData.isActive !== undefined) station.isActive = stationData.isActive;
    station.floor = db.floors.find((f) => f.id === station.floorId);
    return { station: stationView(station) };
  }

  async deleteStation(stationId: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.stations.findIndex((s) => s.id === stationId);
    if (idx === -1) throw httpError("Station not found", 404);
    db.stations.splice(idx, 1);
    return { success: true };
  }

  async bulkCreateStations(stations: any[]): Promise<{ stations: any[]; count: number }> {
    const created: any[] = [];
    for (const s of stations) {
      const { station } = await this.createStation(s);
      created.push(station);
    }
    return { stations: created, count: created.length };
  }

  /* ===================== ROOMS ===================== */

  async getRooms(): Promise<{ rooms: any[] }> {
    await simulateLatency();
    const sorted = [...getStore().rooms].sort((a, b) =>
      Number(a.roomNumber) - Number(b.roomNumber),
    );
    return { rooms: sorted.map(roomView) };
  }

  async getRoom(roomId: string): Promise<{ room: any }> {
    await simulateLatency();
    const room = getStore().rooms.find((r) => r.id === roomId);
    if (!room) throw httpError("Room not found", 404);
    return { room: roomView(room) };
  }

  async createRoom(roomData: {
    stationId: string;
    roomNumber: string;
    roomTypeId: string;
    displayName?: string;
    description?: string;
    isActive?: boolean;
  }): Promise<{ room: any }> {
    await simulateLatency();
    const db = getStore();
    const room = {
      id: nextEntityId("room"),
      stationId: roomData.stationId,
      roomNumber: roomData.roomNumber,
      roomTypeId: roomData.roomTypeId,
      displayName: roomData.displayName || `Room ${roomData.roomNumber}`,
      shortName: `R${roomData.roomNumber}`,
      description: roomData.description || "",
      isActive: roomData.isActive !== false,
    };
    db.rooms.push(room as any);
    if (db.devices.find((d) => d.roomId === room.id) === undefined) {
      // give every new room a device so beds/ports stay consistent
      const deviceId = `NCS-${roomData.roomNumber}`;
      await this.createDevice({
        deviceId,
        roomId: room.id,
        displayName: room.displayName,
        totalPorts: 4,
      });
    }
    return { room: roomView(room as any) };
  }

  async updateRoom(
    roomId: string,
    roomData: {
      stationId?: string;
      roomNumber?: string;
      roomTypeId?: string;
      displayName?: string;
      description?: string;
      isActive?: boolean;
    },
  ): Promise<{ room: any }> {
    await simulateLatency();
    const db = getStore();
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) throw httpError("Room not found", 404);
    if (roomData.stationId !== undefined) room.stationId = roomData.stationId;
    if (roomData.roomNumber !== undefined) room.roomNumber = roomData.roomNumber;
    if (roomData.roomTypeId !== undefined) room.roomTypeId = roomData.roomTypeId;
    if (roomData.displayName !== undefined) room.displayName = roomData.displayName;
    if (roomData.description !== undefined) room.description = roomData.description;
    if (roomData.isActive !== undefined) room.isActive = roomData.isActive;
    return { room: roomView(room) };
  }

  async deleteRoom(roomId: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.rooms.findIndex((r) => r.id === roomId);
    if (idx === -1) throw httpError("Room not found", 404);
    db.rooms.splice(idx, 1);
    return { success: true };
  }

  async bulkCreateRooms(rooms: any[]): Promise<{ rooms: any[]; count: number }> {
    const created: any[] = [];
    for (const r of rooms) {
      const { room } = await this.createRoom(r);
      created.push(room);
    }
    return { rooms: created, count: created.length };
  }

  /* ===================== ROOM TYPES ===================== */

  async getRoomTypes(): Promise<{ roomTypes: any[] }> {
    await simulateLatency();
    return { roomTypes: [...getStore().roomTypes] };
  }

  async getRoomType(roomTypeId: string): Promise<{ roomType: any }> {
    await simulateLatency();
    const rt = getStore().roomTypes.find((r) => r.id === roomTypeId);
    if (!rt) throw httpError("Room type not found", 404);
    return { roomType: rt };
  }

  async createRoomType(roomTypeData: {
    code?: string;
    name: string;
    shortName?: string;
    description?: string;
  }): Promise<{ roomType: any }> {
    await simulateLatency();
    const rt = {
      id: nextEntityId("rt"),
      code: roomTypeData.code || roomTypeData.name.toUpperCase().replace(/\s+/g, "_"),
      name: roomTypeData.name,
      shortName: roomTypeData.shortName || "",
      description: roomTypeData.description || "",
      isDefault: false,
      isActive: true,
    };
    getStore().roomTypes.push(rt);
    return { roomType: rt };
  }

  async updateRoomType(
    roomTypeId: string,
    roomTypeData: {
      name?: string;
      shortName?: string;
      description?: string;
      isActive?: boolean;
    },
  ): Promise<{ roomType: any }> {
    await simulateLatency();
    const rt = getStore().roomTypes.find((r) => r.id === roomTypeId);
    if (!rt) throw httpError("Room type not found", 404);
    if (roomTypeData.name !== undefined) rt.name = roomTypeData.name;
    if (roomTypeData.shortName !== undefined) rt.shortName = roomTypeData.shortName;
    if (roomTypeData.description !== undefined) rt.description = roomTypeData.description;
    if (roomTypeData.isActive !== undefined) rt.isActive = roomTypeData.isActive;
    return { roomType: rt };
  }

  async deleteRoomType(roomTypeId: string): Promise<{ message: string }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.roomTypes.findIndex((r) => r.id === roomTypeId);
    if (idx === -1) throw httpError("Room type not found", 404);
    db.roomTypes.splice(idx, 1);
    return { message: "Room type deleted" };
  }

  /* ===================== BEDS ===================== */

  private bedView(device: any, port: any): any {
    const room = device.roomId
      ? getStore().rooms.find((r) => r.id === device.roomId)
      : undefined;
    return {
      id: port.id,
      portNumber: port.portNumber,
      portId: port.portId,
      portType: port.portType,
      displayName: port.displayName,
      isCallActive: port.isCallActive,
      isShared: port.isShared,
      servesRooms: port.servesRooms,
      sharedToiletId: port.sharedToiletId,
      mqttTopic: port.mqttTopic,
      notes: port.notes,
      isActive: port.isActive ?? true,
      deviceId: device.deviceId,
      roomId: device.roomId,
      device: deviceView(device),
      room: room ? roomView(room) : undefined,
    };
  }

  async getBeds(): Promise<{ beds: any[] }> {
    await simulateLatency();
    const db = getStore();
    const beds = db.devices.flatMap((d) =>
      d.ports.map((p) => this.bedView(d, p)),
    );
    return { beds };
  }

  async getBed(bedId: string): Promise<{ bed: any }> {
    await simulateLatency();
    const db = getStore();
    for (const d of db.devices) {
      const p = d.ports.find((pp) => pp.id === bedId);
      if (p) return { bed: this.bedView(d, p) };
    }
    throw httpError("Bed not found", 404);
  }

  async createBed(bedData: {
    deviceId: string;
    roomId: string;
    portNumber?: number;
    portId?: string;
    portType: "BED" | "TOILET";
    displayName?: string;
    mqttTopic?: string;
    isActive?: boolean;
    notes?: string;
  }): Promise<{ bed: any }> {
    await simulateLatency();
    const db = getStore();
    const device = db.devices.find((d) => d.deviceId === bedData.deviceId);
    if (!device) throw httpError("Device not found", 404);
    const portNumber = bedData.portNumber || device.ports.length + 1;
    const port = {
      id: nextEntityId("prt"),
      portNumber,
      portId: bedData.portId || `${bedData.deviceId}-U${portNumber}`,
      portType: bedData.portType as PortType,
      displayName: bedData.displayName || `Unit ${portNumber}`,
      isCallActive: false,
      isActive: bedData.isActive !== false,
      mqttTopic: bedData.mqttTopic || `medicall/2/NCS/${bedData.deviceId}/U${portNumber}`,
      notes: bedData.notes || "",
    };
    device.ports.push(port);
    device.totalPorts = device.ports.length;
    return { bed: this.bedView(device, port) };
  }

  async updateBed(
    bedId: string,
    bedData: {
      deviceId?: string;
      roomId?: string;
      portNumber?: number;
      portType?: "BED" | "TOILET";
      displayName?: string;
      mqttTopic?: string;
      isActive?: boolean;
      notes?: string;
    },
  ): Promise<{ bed: any }> {
    await simulateLatency();
    const db = getStore();
    for (const d of db.devices) {
      const p = d.ports.find((pp) => pp.id === bedId);
      if (p) {
        if (bedData.displayName !== undefined) p.displayName = bedData.displayName;
        if (bedData.portType !== undefined) p.portType = bedData.portType as any;
        if (bedData.portNumber !== undefined) p.portNumber = bedData.portNumber;
        if (bedData.mqttTopic !== undefined) p.mqttTopic = bedData.mqttTopic;
        if (bedData.isActive !== undefined) p.isActive = bedData.isActive;
        if (bedData.notes !== undefined) p.notes = bedData.notes;
        return { bed: this.bedView(d, p) };
      }
    }
    throw httpError("Bed not found", 404);
  }

  async deleteBed(bedId: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    for (const d of db.devices) {
      const idx = d.ports.findIndex((pp) => pp.id === bedId);
      if (idx !== -1) {
        d.ports.splice(idx, 1);
        d.totalPorts = d.ports.length;
        return { success: true };
      }
    }
    throw httpError("Bed not found", 404);
  }

  async bulkCreateBeds(beds: any[]): Promise<{ beds: any[]; count: number }> {
    const created: any[] = [];
    for (const b of beds) {
      const { bed } = await this.createBed(b);
      created.push(bed);
    }
    return { beds: created, count: created.length };
  }

  /* ===================== FLOORS ===================== */

  async getFloors(): Promise<{ floors: any[] }> {
    await simulateLatency();
    const sorted = [...getStore().floors].sort((a, b) =>
      Number(a.floorNumber) - Number(b.floorNumber),
    );
    return { floors: sorted.map(floorView) };
  }

  async getFloor(floorId: string): Promise<{ floor: any }> {
    await simulateLatency();
    const floor = getStore().floors.find((f) => f.id === floorId);
    if (!floor) throw httpError("Floor not found", 404);
    return { floor: floorView(floor) };
  }

  async createFloor(floorData: {
    name: string;
    floorNumber: number;
    description?: string;
    isActive?: boolean;
  }): Promise<{ floor: any }> {
    await simulateLatency();
    const floor = {
      id: nextEntityId("floor"),
      name: floorData.name,
      floorNumber: String(floorData.floorNumber),
      isActive: floorData.isActive !== false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    getStore().floors.push(floor);
    return { floor: floorView(floor) };
  }

  async updateFloor(
    floorId: string,
    floorData: {
      name?: string;
      floorNumber?: number;
      description?: string;
      isActive?: boolean;
    },
  ): Promise<{ floor: any }> {
    await simulateLatency();
    const floor = getStore().floors.find((f) => f.id === floorId);
    if (!floor) throw httpError("Floor not found", 404);
    if (floorData.name !== undefined) floor.name = floorData.name;
    if (floorData.floorNumber !== undefined) floor.floorNumber = String(floorData.floorNumber);
    if (floorData.isActive !== undefined) floor.isActive = floorData.isActive;
    return { floor: floorView(floor) };
  }

  async deleteFloor(floorId: string): Promise<{ success: boolean }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.floors.findIndex((f) => f.id === floorId);
    if (idx === -1) throw httpError("Floor not found", 404);
    db.floors.splice(idx, 1);
    return { success: true };
  }

  async bulkCreateFloors(floors: any[]): Promise<{
    success: boolean;
    created: number;
    failed: number;
    errors: string[];
    message: string;
  }> {
    let created = 0;
    const errors: string[] = [];
    for (const f of floors) {
      try {
        await this.createFloor(f);
        created += 1;
      } catch (e: any) {
        errors.push(e.message || "failed");
      }
    }
    return {
      success: errors.length === 0,
      created,
      failed: errors.length,
      errors,
      message: `Created ${created} floors`,
    };
  }

  /* ===================== LED INDICATOR CONFIGS ===================== */

  async getLEDIndicatorConfigs(): Promise<{ configs: LEDIndicatorConfig[] }> {
    await simulateLatency();
    return { configs: [...getStore().ledConfigs] };
  }

  async getActiveLEDIndicatorConfig(): Promise<{ config: LEDIndicatorConfig | undefined }> {
    await simulateLatency();
    const config = getStore().ledConfigs.find((c) => c.isActive) || getStore().ledConfigs[0];
    return { config };
  }

  async getLEDIndicatorConfig(id: string): Promise<{ config: LEDIndicatorConfig | undefined }> {
    await simulateLatency();
    return { config: getStore().ledConfigs.find((c) => c.id === id) };
  }

  async createLEDIndicatorConfig(configData: {
    name: string;
    greenThreshold: number;
    orangeThreshold: number;
    description?: string;
    isActive?: boolean;
  }): Promise<{ config: LEDIndicatorConfig }> {
    await simulateLatency();
    const config = {
      id: nextEntityId("led"),
      name: configData.name,
      greenThreshold: configData.greenThreshold,
      orangeThreshold: configData.orangeThreshold,
      description: configData.description || "",
      isActive: configData.isActive === true,
    };
    getStore().ledConfigs.push(config);
    return { config };
  }

  async updateLEDIndicatorConfig(
    id: string,
    configData: {
      name?: string;
      greenThreshold?: number;
      orangeThreshold?: number;
      description?: string;
      isActive?: boolean;
    },
  ): Promise<{ config: LEDIndicatorConfig | undefined }> {
    await simulateLatency();
    const config = getStore().ledConfigs.find((c) => c.id === id);
    if (config && configData.name !== undefined) config.name = configData.name;
    if (config && configData.greenThreshold !== undefined) config.greenThreshold = configData.greenThreshold;
    if (config && configData.orangeThreshold !== undefined) config.orangeThreshold = configData.orangeThreshold;
    if (config && configData.description !== undefined) config.description = configData.description;
    if (config && configData.isActive !== undefined) config.isActive = configData.isActive;
    return { config };
  }

  async deleteLEDIndicatorConfig(id: string): Promise<{ message: string }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.ledConfigs.findIndex((c) => c.id === id);
    if (idx === -1) throw httpError("Config not found", 404);
    db.ledConfigs.splice(idx, 1);
    return { message: "LED config deleted" };
  }

  /* ===================== NOTIFICATION CONFIG ===================== */

  async getNotificationConfig(): Promise<NotificationConfig> {
    await simulateLatency();
    return { ...getStore().notificationConfig };
  }

  async updateNotificationConfig(id: string, data: any): Promise<any> {
    await simulateLatency();
    const db = getStore();
    Object.assign(db.notificationConfig, data, { id });
    return { ...db.notificationConfig };
  }

  async uploadAudio(file: File): Promise<{ success: boolean; path: string }> {
    await simulateLatency();
    const path = URL.createObjectURL(file);
    getStore().notificationConfig.customTunePath = path;
    return { success: true, path };
  }

  /* ===================== SHIFT TIMINGS ===================== */

  async getShiftTimings(): Promise<{ timings: ShiftTimings }> {
    await simulateLatency();
    return { timings: { ...getStore().shiftTimings } };
  }

  async updateShiftTimings(timings: Partial<ShiftTimings>): Promise<{
    timings: ShiftTimings;
    message: string;
  }> {
    await simulateLatency();
    const db = getStore();
    Object.assign(db.shiftTimings, timings);
    return { timings: { ...db.shiftTimings }, message: "Shift timings updated" };
  }

  /* ===================== THRESHOLDS ===================== */

  private async getThreshold(key: "outlier" | "responseTime") {
    await simulateLatency();
    return { ...getStore().thresholds[key] };
  }

  private async updateThreshold(
    key: "outlier" | "responseTime",
    value: string,
  ) {
    await simulateLatency();
    getStore().thresholds[key].value = value;
    return { ...getStore().thresholds[key] };
  }

  async getOutlierThreshold() {
    return this.getThreshold("outlier");
  }

  async updateOutlierThreshold(value: string) {
    return this.updateThreshold("outlier", value);
  }

  async getResponseTimeThreshold() {
    return this.getThreshold("responseTime");
  }

  async updateResponseTimeThreshold(value: string) {
    return this.updateThreshold("responseTime", value);
  }

  /* ===================== ROLES ===================== */

  async getRoles(): Promise<{ roles: any[] }> {
    await simulateLatency();
    const db = getStore();
    return {
      roles: db.roles.map((r) => ({
        ...r,
        _count: { users: db.users.filter((u) => u.roleId === r.id).length },
      })),
    };
  }

  async createRole(data: {
    code: string;
    name: string;
    description?: string;
    accessLevel?: number;
    canAccessAllStations?: boolean;
    canAccessAllShifts?: boolean;
  }): Promise<{ role: any; message: string }> {
    await simulateLatency();
    const role = {
      id: nextEntityId("role"),
      code: data.code,
      name: data.name,
      description: data.description || "",
      accessLevel: data.accessLevel ?? 10,
      canAccessAllStations: data.canAccessAllStations ?? false,
      canAccessAllShifts: data.canAccessAllShifts ?? false,
      isSystemRole: false,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    getStore().roles.push(role);
    return { role, message: "Role created" };
  }

  async updateRole(
    id: string,
    data: {
      code?: string;
      name?: string;
      description?: string;
      accessLevel?: number;
      canAccessAllStations?: boolean;
      canAccessAllShifts?: boolean;
      isActive?: boolean;
    },
  ): Promise<{ role: any; message: string }> {
    await simulateLatency();
    const role = getStore().roles.find((r) => r.id === id);
    if (!role) throw httpError("Role not found", 404);
    if (data.code !== undefined) role.code = data.code;
    if (data.name !== undefined) role.name = data.name;
    if (data.description !== undefined) role.description = data.description;
    if (data.accessLevel !== undefined) role.accessLevel = data.accessLevel;
    if (data.canAccessAllStations !== undefined) role.canAccessAllStations = data.canAccessAllStations;
    if (data.canAccessAllShifts !== undefined) role.canAccessAllShifts = data.canAccessAllShifts;
    if (data.isActive !== undefined) role.isActive = data.isActive;
    return { role, message: "Role updated" };
  }

  async deleteRole(id: string): Promise<{ message: string }> {
    await simulateLatency();
    const db = getStore();
    const idx = db.roles.findIndex((r) => r.id === id);
    if (idx === -1) throw httpError("Role not found", 404);
    db.roles.splice(idx, 1);
    return { message: "Role deleted" };
  }

  /* ===================== ESCALATIONS ===================== */

  async createEscalation(data: {
    callEventId: string;
    nurseUserId?: string;
    nurseName: string;
    reason: string;
  }): Promise<{ escalation: any }> {
    await simulateLatency();
    const db = getStore();
    const escalation = {
      id: nextEntityId("esc"),
      callEventId: data.callEventId,
      nurseUserId: data.nurseUserId,
      nurseName: data.nurseName,
      reason: data.reason,
      createdAt: new Date().toISOString(),
    };
    db.escalations.push(escalation);
    return { escalation };
  }

  async getEscalations(params?: {
    startDate?: string;
    endDate?: string;
    stationId?: string;
    nurseUserId?: string;
  }): Promise<{ escalations: any[] }> {
    await simulateLatency();
    const db = getStore();
    let list = [...db.escalations];
    if (params?.startDate) list = list.filter((e) => e.createdAt >= params.startDate!);
    if (params?.endDate) list = list.filter((e) => e.createdAt <= params.endDate!);
    if (params?.nurseUserId) list = list.filter((e) => e.nurseUserId === params.nurseUserId);
    list = list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return {
      escalations: list.map((e) => {
        const call = db.calls.find((c) => c.id === e.callEventId);
        const room = db.rooms.find((r) => r.id === call?.roomId);
        const station = db.stations.find((s) => s.id === call?.stationId);
        return {
          ...e,
          callEvent: {
            room: room ? { roomNumber: room.roomNumber } : undefined,
            station: station ? { name: station.name } : undefined,
          },
        };
      }),
    };
  }

  /* Alias to keep a small static hook available where needed */
  getActiveCallCount(): number {
    return getActiveCallCount();
  }

  /* Reference access (used by a few components expecting an API base) */
  getApiVersion(): string {
    return "static-demo";
  }

  async getStatsSummary(): Promise<{
    totalCalls: number;
    activeCalls: number;
    recentDate: string;
    snapshotDays: string[];
  }> {
    await simulateLatency();
    const db = getStore();
    const days: string[] = [];
    for (let d = 6; d >= 0; d -= 1) days.push(isoDate(new Date(Date.now() - d * 864e5)));
    return {
      totalCalls: db.calls.length,
      activeCalls: getActiveCallCount(),
      recentDate: daysAgo(0),
      snapshotDays: days,
    };
  }

  /* Completion-rate helper for reference */
  async getOverviewLegacy(): Promise<{ stats: any }> {
    return this.getOverview();
  }

  /* Pull the store reference (used by offline/static tooling) */
  getDB(): MockDB {
    return getStore();
  }

  /* Keep helper exports stable */
  daysAgo(n: number): string {
    return daysAgo(n);
  }
}

export const apiService = new ApiService();