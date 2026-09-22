// mock.ts — In-memory hospital dataset + live-call simulator.
// This file replaces the real backend entirely so the app runs as a
// self-contained static build that still behaves like a live system.

import type {
  Role,
  User,
  UserRole,
  Station,
  Floor,
  Room,
  CallEvent,
  Shift,
  ConnectionStatus,
  DeviceStatus,
  PortType,
} from "../types";
import {
  Shift as ShiftEnum,
  Priority as PriorityEnum,
  CallStatus as CallStatusEnum,
  EventType as EventTypeEnum,
  ConnectionStatus as ConnectionStatusEnum,
  DeviceStatus as DeviceStatusEnum,
  PortType as PortTypeEnum,
  BrokerType,
} from "../types";

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function rand(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomIp(): string {
  return `192.168.${rand(0, 20)}.${rand(10, 250)}`;
}

const delayMs = () => 60 + Math.random() * 220;

export function simulateLatency(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delayMs()));
}

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

/* ------------------------------------------------------------------ */
/* Store shapes                                                        */
/* ------------------------------------------------------------------ */

interface MockRoomType {
  id: string;
  code: string;
  name: string;
  shortName?: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
}

interface MockRoom extends Room {
  roomTypeId: string;
  shortName?: string;
  description?: string;
  roomTypeObj?: MockRoomType;
}

interface MockPort {
  id: string;
  portNumber: number;
  portId: string;
  portType: PortType;
  displayName?: string;
  isCallActive: boolean;
  isShared?: boolean;
  servesRooms?: string[];
  sharedToiletId?: string;
  mqttTopic?: string;
  notes?: string;
  isActive: boolean;
}

interface MockDeviceSeed {
  id: string;
  deviceId: string;
  roomId: string | null;
  displayName: string;
  totalPorts: number;
  status: DeviceStatus;
  connectionStatus: ConnectionStatus;
  ipAddress: string;
  lastSeenAt: string;
  testMode: boolean;
  ports: MockPort[];
}

interface MockUser extends User {
  password: string;
}

export interface MockCall extends CallEvent {
  portNumber: number;
  portType: PortType;
  resolved: boolean;
}

interface LoginLog {
  id: string;
  userId: string;
  loginAt: string;
  logoutAt: string | null;
  sessionDuration: number | null;
  ipAddress: string | null;
  userAgent: string | null;
  user: { id: string; name: string; email: string; role: string };
}

interface AuditLog {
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
}

interface Escalation {
  id: string;
  callEventId: string;
  nurseUserId?: string;
  nurseName: string;
  reason: string;
  createdAt: string;
  callEvent?: { room?: { roomNumber: string }; station?: { name: string } };
}

interface Threshold {
  key: string;
  value: string;
  category: string;
  description: string;
}

export interface ShiftTimings {
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  nightStart: string;
  nightEnd: string;
}

export interface LEDIndicatorConfig {
  id: string;
  name: string;
  greenThreshold: number;
  orangeThreshold: number;
  description?: string;
  isActive: boolean;
}

export interface NotificationConfig {
  id: string;
  useCustomTune: boolean;
  customTunePath: string;
  defaultTunePath: string;
  playDuration: number;
  playMode: "LOOP" | "ONCE" | "REPEAT";
  [key: string]: any;
}

export interface BrokerConfig {
  nodeEnv: string;
  host: string;
  port: number;
  logLevel: string;
  jwtSecret: string;
  localBrokerUrl: string;
  localBrokerPort: number;
  cloudBrokerUrl: string;
  cloudBrokerPort: number;
  databaseUrl: string;
  mqttTopicPrefix: string;
  frontendApiUrl: string;
  frontendWsUrl: string;
}

export interface MockDB {
  roles: Role[];
  users: MockUser[];
  floors: Floor[];
  stations: Station[];
  roomTypes: MockRoomType[];
  rooms: MockRoom[];
  devices: MockDeviceSeed[];
  calls: MockCall[];
  loginLogs: LoginLog[];
  auditLogs: AuditLog[];
  escalations: Escalation[];
  shiftTimings: ShiftTimings;
  thresholds: { outlier: Threshold; responseTime: Threshold };
  ledConfigs: LEDIndicatorConfig[];
  ledViewMode: string;
  notificationConfig: NotificationConfig;
  brokerConfig: BrokerConfig;
  brokerStatus: { currentBroker: BrokerType; isConnected: boolean };
}

/* ------------------------------------------------------------------ */
/* Seed data                                                           */
/* ------------------------------------------------------------------ */

const SYSTEM_ROLES: Role[] = [
  {
    id: "role-admin",
    code: "ADMIN",
    name: "Administrator",
    description: "Full system access",
    accessLevel: 100,
    canAccessAllStations: true,
    canAccessAllShifts: true,
    isSystemRole: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 864e5).toISOString(),
    updatedAt: new Date(Date.now() - 90 * 864e5).toISOString(),
  },
  {
    id: "role-hon",
    code: "HON",
    name: "Head of Nursing",
    description: "All wards and all shifts",
    accessLevel: 80,
    canAccessAllStations: true,
    canAccessAllShifts: true,
    isSystemRole: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 864e5).toISOString(),
    updatedAt: new Date(Date.now() - 90 * 864e5).toISOString(),
  },
  {
    id: "role-hn",
    code: "HN",
    name: "Head Nurse",
    description: "One ward, all shifts",
    accessLevel: 60,
    canAccessAllStations: false,
    canAccessAllShifts: true,
    isSystemRole: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 864e5).toISOString(),
    updatedAt: new Date(Date.now() - 90 * 864e5).toISOString(),
  },
  {
    id: "role-sni",
    code: "SNI",
    name: "Shift Incharge",
    description: "One ward, one shift",
    accessLevel: 40,
    canAccessAllStations: false,
    canAccessAllShifts: false,
    isSystemRole: true,
    isActive: true,
    createdAt: new Date(Date.now() - 90 * 864e5).toISOString(),
    updatedAt: new Date(Date.now() - 90 * 864e5).toISOString(),
  },
  {
    id: "role-nurse",
    code: "NURSE",
    name: "Staff Nurse",
    description: "Assigned ward & shift",
    accessLevel: 20,
    canAccessAllStations: false,
    canAccessAllShifts: false,
    isSystemRole: false,
    isActive: true,
    createdAt: new Date(Date.now() - 60 * 864e5).toISOString(),
    updatedAt: new Date(Date.now() - 60 * 864e5).toISOString(),
  },
];

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 864e5).toISOString();
}

function buildUsers(stations: Station[]): MockUser[] {
  const stationIds = stations.map((s) => s.id);
  const base: MockUser = {
    id: "user-admin",
    email: "admin@medicall.demo",
    name: "System Administrator",
    role: "ADMIN" as UserRole,
    roleId: "role-admin",
    shift: "MORNING",
    isActive: true,
    password: "MediCall@123",
    stationAssignments: stationIds.slice(0, 2).map((stationId) => ({
      id: `ua-admin-${stationId}`,
      stationId,
      isActive: true,
    })),
  };

  const hon: MockUser = {
    id: "user-hon",
    email: "hon@medicall.demo",
    name: "Amara Oyelaran",
    role: "HON" as UserRole,
    roleId: "role-hon",
    shift: "MORNING",
    isActive: true,
    password: "MediCall@123",
  };

  const hn = stations.slice(0, 4).map((station, i) => ({
    id: `user-hn-${i + 1}`,
    email: `hn.${station.name.toLowerCase().replace(/[^a-z]/g, "")}@medicall.demo`,
    name: `Head Nurse ${station.name}`,
    role: "HN" as UserRole,
    roleId: "role-hn",
    shift: i % 2 === 0 ? ("MORNING" as const) : ("EVENING" as const),
    isActive: true,
    password: "MediCall@123",
    stationAssignments: [
      { id: `ua-hn-${station.id}`, stationId: station.id, isActive: true },
    ],
  }));

  const shifts = ["MORNING", "EVENING", "NIGHT"] as const;
  const snis: MockUser[] = [];
  stations.forEach((station, i) => {
    shifts.forEach((shift, j) => {
      snis.push({
        id: `user-sni-${station.id}-${j}`,
        email: `sni.${station.name.toLowerCase().replace(/[^a-z]/g, "")}.${shift.toLowerCase()}@medicall.demo`,
        name: `Shift Incharge ${station.name} (${shift})`,
        role: "SNI" as UserRole,
        roleId: "role-sni",
        shift,
        isActive: true,
        password: "MediCall@123",
        stationAssignments: [
          { id: `ua-sni-${station.id}-${j}`, stationId: station.id, isActive: true },
        ],
      });
      void i;
    });
  });

  const nurses = stations.slice(0, 4).map((station, i) => ({
    id: `user-nurse-${i + 1}`,
    email: `nurse.${station.name.toLowerCase().replace(/[^a-z]/g, "")}@medicall.demo`,
    name: `Staff Nurse ${station.name}`,
    role: "SNI" as UserRole,
    roleId: "role-nurse",
    shift: shifts[i % 3],
    isActive: true,
    password: "MediCall@123",
    stationAssignments: [
      { id: `ua-nurse-${station.id}`, stationId: station.id, isActive: true },
    ],
  }));

  return [base, hon, ...(hn as MockUser[]), ...snis, ...(nurses as MockUser[])];
}

const ROOM_TYPES: MockRoomType[] = [
  {
    id: "rt-private",
    code: "PRIVATE_ROOM",
    name: "Private Room",
    shortName: "PR",
    description: "Single occupancy room",
    isDefault: false,
    isActive: true,
  },
  {
    id: "rt-semi",
    code: "SEMI_PRIVATE",
    name: "Semi Private",
    shortName: "SP",
    description: "Two to four beds",
    isDefault: false,
    isActive: true,
  },
  {
    id: "rt-general",
    code: "GENERAL_WARD",
    name: "General Ward",
    shortName: "GW",
    description: "General ward beds",
    isDefault: true,
    isActive: true,
  },
];

function buildRooms(stations: Station[]): MockRoom[] {
  const rooms: MockRoom[] = [];
  stations.forEach((station, si) => {
    const floorNo = Number(station.floor?.floorNumber || 1);
    if (station.floor) {
      // floor id/name are attached later via stationView; keep floor lookup simple
    }
    const count = 10 + (si % 3) * 2;
    for (let i = 1; i <= count; i += 1) {
      const roomNumber = String(floorNo * 100 + i);
      rooms.push({
        id: `room-${station.id}-${i}`,
        stationId: station.id,
        roomNumber,
        roomTypeId: pick(ROOM_TYPES).id,
        displayName: `Room ${roomNumber}`,
        shortName: `R${roomNumber}`,
        description: "",
        isActive: true,
      } as MockRoom);
    }
  });
  return rooms;
}

function buildDevices(rooms: MockRoom[]): MockDeviceSeed[] {
  const devices: MockDeviceSeed[] = [];
  rooms.forEach((room, i) => {
    const hasToilet = i % 4 === 0;
    const totalPorts = hasToilet ? 5 : 4;
    const ports: MockPort[] = [];
    for (let p = 1; p <= totalPorts; p += 1) {
      const isToilet = hasToilet && p === 5;
      const portType: PortType = isToilet ? PortTypeEnum.TOILET : PortTypeEnum.BED;
      ports.push({
        id: nextId("prt"),
        portNumber: p,
        portId: `NCS-${room.roomNumber}-U${p}`,
        portType,
        displayName: isToilet ? `Toilet ${room.roomNumber}` : `Bed ${room.roomNumber} U${p}`,
        isCallActive: false,
        isShared: isToilet,
        isActive: true,
        mqttTopic: `medicall/2/NCS/NCS-${room.roomNumber}/U${p}`,
        notes: isToilet ? "Shared toilet" : "",
      });
    }
    devices.push({
      id: nextId("dev"),
      deviceId: `NCS-${room.roomNumber}`,
      roomId: room.id,
      displayName: room.displayName || `NCS-${room.roomNumber}`,
      totalPorts,
      status: DeviceStatusEnum.ACTIVE,
      connectionStatus: i % 9 === 0 ? ConnectionStatusEnum.OFFLINE : ConnectionStatusEnum.ONLINE,
      ipAddress: randomIp(),
      lastSeenAt: nowIso(),
      testMode: false,
      ports,
    });
  });
  return devices;
}

function shiftForHour(hour: number): Shift {
  if (hour >= 8 && hour < 14) return ShiftEnum.MORNING;
  if (hour >= 14 && hour < 20) return ShiftEnum.EVENING;
  return ShiftEnum.NIGHT;
}

function weightHour(): number {
  // Weighted toward daytime / evening calls, lighter at night
  const r = Math.random();
  if (r < 0.12) return rand(0, 5); // night (rare)
  if (r < 0.5) return rand(6, 11); // morning surge
  if (r < 0.85) return rand(12, 19); // afternoon/evening
  return rand(20, 23); // late evening
}

function buildCallHistory(db: { devices: MockDeviceSeed[]; users: MockUser[] }): MockCall[] {
  const calls: MockCall[] = [];
  const candidatePorts = db.devices.flatMap((d) =>
    d.ports.filter((p) => p.portType === PortTypeEnum.BED).slice(0, 3).map((p) => ({ d, p })),
  );
  const nurses = db.users.filter((u) => u.role !== "ADMIN");

  for (let day = 29; day >= 0; day -= 1) {
    const dayStart = new Date();
    dayStart.setDate(dayStart.getDate() - day);
    dayStart.setHours(0, 0, 0, 0);

    const callCount = rand(40, 70);
    for (let c = 0; c < callCount; c += 1) {
      const hourOfDay = weightHour();
      const at = new Date(dayStart);
      at.setHours(hourOfDay, rand(0, 59), rand(0, 59), 0);

const { d, p } = pick(candidatePorts);
      const isCancelled = Math.random() < 0.05;
      const responseTime =
        40 + Math.random() < 0.85
          ? rand(45, 420)
          : rand(600, 1500);
      const nurse = pick(nurses);

      const call: MockCall = {
        id: nextId("evt"),
        eventType: EventTypeEnum.CALL,
        portId: p.portId,
        deviceId: d.deviceId,
        roomId: d.roomId || "",
        stationId: lookupStationOfRoom(d.roomId || ""),
        shift: shiftForHour(at.getHours()),
        priority:
          Math.random() < 0.12
            ? PriorityEnum.HIGH
            : Math.random() < 0.04
              ? PriorityEnum.CRITICAL
              : PriorityEnum.NORMAL,
        status: isCancelled ? CallStatusEnum.CANCELLED : CallStatusEnum.RESOLVED,
        timestamp: at.toISOString(),
        responseTimeSeconds: isCancelled ? undefined : responseTime,
        resetBy: isCancelled ? undefined : nurse.name,
        resetAt: isCancelled ? undefined : new Date(at.getTime() + responseTime * 1000).toISOString(),
        loggedBy: nurse.name,
        loggedByUserId: nurse.id,
        remarks: Math.random() < 0.35 ? "Patient stabilized after nurse visit" : undefined,
        portNumber: p.portNumber,
        portType: p.portType,
        resolved: !isCancelled,
        loggedByUser: { id: nurse.id, name: nurse.name, role: nurse.role },
      };
      calls.push(call);
    }
  }
  return calls;
}

function lookupStationOfRoom(roomId: string): string {
  const room = seedRoomsCache.find((r) => r.id === roomId);
  return room ? room.stationId : "";
}

function lookupPortMqttTopic(portId: string): string | undefined {
  for (const d of seedDevicesCache) {
    const p = d.ports.find((pp) => pp.portId === portId);
    if (p) return p.mqttTopic;
  }
  return undefined;
}

/* Caches used while seeding (kept in module state) */
let seedRoomsCache: MockRoom[] = [];
let seedDevicesCache: MockDeviceSeed[] = [];

function buildActiveCalls(devices: MockDeviceSeed[], users: MockUser[]): MockCall[] {
  const calls: MockCall[] = [];
  const candidatePorts = devices.flatMap((d) =>
    d.ports.map((p) => ({ d, p })),
  );
  const nurses = users.filter((u) => u.role !== "ADMIN");
  const activeCount = rand(4, 7);

  for (let i = 0; i < activeCount; i += 1) {
    const { d, p } = pick(candidatePorts);
    const minutesAgo = rand(2, 25);
    const at = new Date(Date.now() - minutesAgo * 60000);
    const nurse = pick(nurses);
    const isInProgress = i % 2 === 0;
    calls.push({
      id: nextId("evt"),
      eventType: EventTypeEnum.CALL,
      portId: p.portId,
      deviceId: d.deviceId,
      roomId: d.roomId || "",
      stationId: lookupStationOfRoom(d.roomId || ""),
      shift: shiftForHour(at.getHours()),
      priority: minutesAgo > 10 ? PriorityEnum.HIGH : PriorityEnum.NORMAL,
      status: isInProgress ? CallStatusEnum.IN_PROGRESS : CallStatusEnum.PENDING,
      timestamp: at.toISOString(),
      responseTimeSeconds: undefined,
      resetBy: undefined,
      resetAt: undefined,
      loggedBy: undefined,
      loggedByUserId: undefined,
      assignedNurseName: isInProgress ? nurse.name : undefined,
      portNumber: p.portNumber,
      portType: p.portType,
      resolved: false,
    });
    p.isCallActive = true;
  }
  return calls;
}

function buildLoginLogs(users: MockUser[]): LoginLog[] {
  const logs: LoginLog[] = [];
  users.slice(0, 8).forEach((user, i) => {
    for (let day = 0; day < 7; day += 1) {
      for (let s = 0; s < 2; s += 1) {
        const at = new Date();
        at.setDate(at.getDate() - day);
        at.setHours(8 + s * 9, rand(0, 59), 0, 0);
        const duration = rand(30, 480);
        const logout = new Date(at.getTime() + duration * 60000);
        logs.push({
          id: nextId("ll"),
          userId: user.id,
          loginAt: at.toISOString(),
          logoutAt: logout.toISOString(),
          sessionDuration: duration * 60,
          ipAddress: randomIp(),
          userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
          user: { id: user.id, name: user.name, email: user.email, role: user.role },
        });
      }
      void i;
    }
  });
  return logs;
}

function buildAuditLogs(calls: MockCall[], users: MockUser[]): AuditLog[] {
  const withRemarks = calls.filter((c) => c.remarks);
  return withRemarks.slice(0, 14).map((call) => {
    const user = pick(users);
    return {
      id: nextId("al"),
      callEventId: call.id,
      previousRemark: null,
      updatedRemark: call.remarks || "",
      updatedAt: call.timestamp,
      updatedByUser: { id: user.id, name: user.name, email: user.email },
      callEvent: {
        id: call.id,
        timestamp: call.timestamp,
      },
    };
  });
}

function buildEscalations(calls: MockCall[], users: MockUser[]): Escalation[] {
  return calls.slice(0, 6).map((call) => {
    const nurse = pick(users);
    return {
      id: nextId("esc"),
      callEventId: call.id,
      nurseUserId: nurse.id,
      nurseName: nurse.name,
      reason: Math.random() < 0.5 ? "Response time threshold exceeded" : "Patient condition escalated",
      createdAt: call.timestamp,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Store building                                                      */
/* ------------------------------------------------------------------ */

let store: MockDB | null = null;

function buildStore(): MockDB {
  const floors: Floor[] = [
    { id: "floor-g", name: "Ground Floor", floorNumber: "1", isActive: true },
    { id: "floor-1", name: "First Floor", floorNumber: "2", isActive: true },
    { id: "floor-2", name: "Second Floor", floorNumber: "3", isActive: true },
  ];

  const stationDefs: Array<{ id: string; name: string; screenName: string; floorId: string }> = [
    { id: "st-emergency", name: "Emergency Ward", screenName: "Emergency", floorId: "floor-g" },
    { id: "st-cardio", name: "Cardiology Ward", screenName: "Cardiology", floorId: "floor-g" },
    { id: "st-genmed", name: "General Medicine", screenName: "General Medicine", floorId: "floor-1" },
    { id: "st-peds", name: "Pediatrics", screenName: "Pediatrics", floorId: "floor-1" },
    { id: "st-maternity", name: "Maternity", screenName: "Maternity", floorId: "floor-2" },
    { id: "st-surgery", name: "Surgery Ward", screenName: "Surgery", floorId: "floor-2" },
  ];

  const stations: Station[] = stationDefs.map((def) => ({
    id: def.id,
    floorId: def.floorId,
    name: def.name,
    screenName: def.screenName,
    description: "",
    isActive: true,
    floor: floors.find((f) => f.id === def.floorId),
  }));

  seedRoomsCache = buildRooms(stations);
  seedDevicesCache = buildDevices(seedRoomsCache);

  const users = buildUsers(stations);
  const calls = [
    ...buildCallHistory({ devices: seedDevicesCache, users }),
    ...buildActiveCalls(seedDevicesCache, users),
  ];

  store = {
    roles: SYSTEM_ROLES.map((r) => ({ ...r })),
    users,
    floors,
    stations,
    roomTypes: ROOM_TYPES.map((r) => ({ ...r })),
    rooms: seedRoomsCache,
    devices: seedDevicesCache,
    calls,
    loginLogs: buildLoginLogs(users),
    auditLogs: buildAuditLogs(calls, users),
    escalations: buildEscalations(calls, users),
    shiftTimings: {
      morningStart: "08:30",
      morningEnd: "14:30",
      eveningStart: "14:30",
      eveningEnd: "20:30",
      nightStart: "20:30",
      nightEnd: "08:30",
    },
    thresholds: {
      outlier: {
        key: "OUTLIER_THRESHOLD_SECONDS",
        value: "600",
        category: "REPORTING",
        description: "Calls above this duration are treated as outliers",
      },
      responseTime: {
        key: "RESPONSE_TIME_THRESHOLD_SECONDS",
        value: "300",
        category: "REPORTING",
        description: "Response time threshold for on-time completion",
      },
    },
    ledConfigs: [
      {
        id: "led-standard",
        name: "Standard",
        greenThreshold: 5,
        orangeThreshold: 10,
        description: "Green up to 5 min, orange up to 10 min, red above",
        isActive: true,
      },
      {
        id: "led-strict",
        name: "Strict",
        greenThreshold: 3,
        orangeThreshold: 7,
        description: "Tighter response expectations",
        isActive: false,
      },
    ],
    ledViewMode: "ward",
    notificationConfig: {
      id: "notif-1",
      useCustomTune: false,
      customTunePath: "",
      defaultTunePath: "/audio/doorbell.mp3",
      playDuration: 10,
      playMode: "LOOP",
    },
    brokerConfig: {
      nodeEnv: "production",
      host: "127.0.0.1",
      port: 3000,
      logLevel: "info",
      jwtSecret: "static-demo-secret",
      localBrokerUrl: "127.0.0.1",
      localBrokerPort: 1883,
      cloudBrokerUrl: "simulated.cloud",
      cloudBrokerPort: 8883,
      databaseUrl: "in-memory",
      mqttTopicPrefix: "medicall/2/NCS",
      frontendApiUrl: "",
      frontendWsUrl: "",
    },
    brokerStatus: { currentBroker: BrokerType.LOCAL, isConnected: true },
  };

  return store;
}

export function getStore(): MockDB {
  if (!store) {
    store = buildStore();
  }
  return store;
}

/* ------------------------------------------------------------------ */
/* Relation views (attach nested records for the UI)                   */
/* ------------------------------------------------------------------ */

export function roomTypeView(id: string) {
  return getStore().roomTypes.find((rt) => rt.id === id);
}

export function stationView(station: Station) {
  const db = getStore();
  const rooms = db.rooms.filter((r) => r.stationId === station.id);
  return {
    ...station,
    floor: db.floors.find((f) => f.id === station.floorId),
    _count: { rooms: rooms.length },
  };
}

export function roomView(room: MockRoom) {
  const db = getStore();
  const station = db.stations.find((s) => s.id === room.stationId);
  const stationVw = station ? stationView(station) : undefined;
  const devices = db.devices.filter((d) => d.roomId === room.id);
  return {
    ...room,
    roomType: roomTypeView(room.roomTypeId),
    station: stationVw,
    devices,
    ports: devices.flatMap((d) => d.ports),
  };
}

export function floorView(floor: Floor) {
  const db = getStore();
  const stations = db.stations.filter((s) => s.floorId === floor.id);
  return {
    ...floor,
    _count: { stations: stations.length },
  };
}

export function deviceView(device: MockDeviceSeed) {
  const db = getStore();
  const room = device.roomId ? db.rooms.find((r) => r.id === device.roomId) : undefined;
  return {
    ...device,
    testMode: device.testMode ? 1 : 0,
    room: room ? roomView(room) : null,
    ports: device.ports,
  };
}

export function eventView(call: MockCall): CallEvent {
  const db = getStore();
  const device = db.devices.find((d) => d.deviceId === call.deviceId);
  const port = device?.ports.find((p) => p.portId === call.portId);
  const room = db.rooms.find((r) => r.id === call.roomId) || (device && device.roomId ? db.rooms.find((r) => r.id === device.roomId) : undefined);
  const station = room ? db.stations.find((s) => s.id === room.stationId) : undefined;

  return {
    ...call,
    mqttTopic: port?.mqttTopic || lookupPortMqttTopic(call.portId),
    port: port ? { ...port, device: device ? deviceView(device) : undefined } : undefined,
    device: device ? deviceView(device) : undefined,
    room: room ? roomView(room) : undefined,
    station: station ? stationView(station) : undefined,
  } as unknown as CallEvent;
}

/* ------------------------------------------------------------------ */
/* Live call simulation (driven by the fake websocket)                 */
/* ------------------------------------------------------------------ */

export interface RandomCallResult {
  message: {
    type: string;
    topic: string;
    topicInfo: { type: string; deviceId: string; unitNum: number };
    data: { s: 1 | 0; lt: "b" | "t" };
    source: BrokerType;
    timestamp: string;
  };
  call?: CallEvent;
}

export function fireRandomCall(active: boolean): RandomCallResult {
  const db = getStore();
  const candidates = db.devices.flatMap((d) =>
    d.ports.map((p) => ({ d, p })),
  );
  const pickCandidates = candidates.filter(({ p }) => p.isCallActive !== active);
  const pool = pickCandidates.length > 0 ? pickCandidates : candidates;
  const { d, p } = pick(pool);
  const portNumber = p.portNumber;
  const lt: "b" | "t" = p.portType === PortTypeEnum.TOILET ? "t" : "b";

  if (active) {
    p.isCallActive = true;
    const at = new Date();
    const call: MockCall = {
      id: nextId("evt"),
      eventType: EventTypeEnum.CALL,
      portId: p.portId,
      deviceId: d.deviceId,
      roomId: d.roomId || "",
      stationId: lookupStationOfRoom(d.roomId || ""),
      shift: shiftForHour(at.getHours()),
      priority: Math.random() < 0.15 ? PriorityEnum.HIGH : PriorityEnum.NORMAL,
      status: CallStatusEnum.PENDING,
      timestamp: at.toISOString(),
      responseTimeSeconds: undefined,
      portNumber,
      portType: p.portType,
      resolved: false,
    };
    db.calls.push(call);
    return {
      message: {
        type: "MQTT_MESSAGE",
        topic: p.mqttTopic || `medicall/2/NCS/${d.deviceId}/U${portNumber}`,
        topicInfo: { type: "event", deviceId: d.deviceId, unitNum: portNumber },
        data: { s: 1 as const, lt },
        source: BrokerType.LOCAL,
        timestamp: at.toISOString(),
      },
      call: eventView(call),
    };
  }

  // Resolve an existing active call if possible
  const activeCall = db.calls.find(
    (c) =>
      c.eventType === EventTypeEnum.CALL &&
      (c.status === CallStatusEnum.PENDING || c.status === CallStatusEnum.IN_PROGRESS) &&
      c.deviceId === d.deviceId &&
      c.portNumber === portNumber,
  );
  const targetCall = activeCall || fetchCall(d.deviceId, portNumber);

  if (targetCall) {
    const resolvedCall = db.calls.find((c) => c.id === targetCall.id) || targetCall;
    if (targetCall.resolved && targetCall.status === CallStatusEnum.RESOLVED) {
      return fireRandomCall(true);
    }
    const now = new Date();
    resolvedCall.status = CallStatusEnum.RESOLVED;
    resolvedCall.resolved = true;
    resolvedCall.responseTimeSeconds =
      Math.round((now.getTime() - new Date(resolvedCall.timestamp).getTime()) / 1000);
    resolvedCall.resetAt = now.toISOString();
    const dbUser = getStore().users.find((u) => u.role !== "ADMIN");
    if (dbUser) {
      resolvedCall.resetBy = dbUser.name;
      resolvedCall.loggedByUserId = dbUser.id;
      resolvedCall.loggedBy = dbUser.name;
    }
  }

  p.isCallActive = false;

  return {
    message: {
      type: "MQTT_MESSAGE",
      topic: p.mqttTopic || `medicall/2/NCS/${d.deviceId}/U${portNumber}`,
      topicInfo: { type: "event", deviceId: d.deviceId, unitNum: portNumber },
      data: { s: 0 as const, lt },
      source: BrokerType.LOCAL,
      timestamp: new Date().toISOString(),
    },
    call: targetCall ? eventView(targetCall) : undefined,
  };
}

function fetchCall(deviceId: string, portNumber: number): MockCall | undefined {
  const db = getStore();
  return db.calls
    .filter((c) => c.deviceId === deviceId && c.portNumber === portNumber)
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))[0];
}

/* Expose a couple of helpers used outside the store */
export function getActiveCallCount(): number {
  return getStore().calls.filter(
    (c) =>
      c.eventType === EventTypeEnum.CALL &&
      (c.status === CallStatusEnum.PENDING || c.status === CallStatusEnum.IN_PROGRESS),
  ).length;
}

export function getOverviewStatic(roomId?: string, stationId?: string) {
  void roomId;
  void stationId;
  const daysToKeep = isoDate(new Date(Date.now() - 6 * 864e5));
  return daysToKeep;
}

/* Reset for testability */
export function resetStore(): MockDB {
  store = null;
  return getStore();
}

/* Shift timing helpers used by consumers */
export function defaultShiftTimings(): ShiftTimings {
  return {
    morningStart: "08:30",
    morningEnd: "14:30",
    eveningStart: "14:30",
    eveningEnd: "20:30",
    nightStart: "20:30",
    nightEnd: "08:30",
  };
}

export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));
}

export { daysAgo, isoDate, shiftForHour, rand, pick };