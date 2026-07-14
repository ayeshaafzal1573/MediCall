// User Types
export enum UserRole {
  ADMIN = "ADMIN", // Administration IT - Super user - full system access
  HON = "HON", // Head of Nursing - All wards & all shifts
  HN = "HN", // Head Nurse - 1 ward assigned & all shifts
  SNI = "SNI", // Shift Incharge - Only assigned ward & shift
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string;
  accessLevel: number;
  canAccessAllStations: boolean;
  canAccessAllShifts: boolean;
  isSystemRole: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole; // Legacy enum support
  roleId?: string; // NEW: Dynamic role reference
  roleRef?: Role; // NEW: Role details
  shift?: string;
  isActive: boolean;
  stationAssignments?: UserStationAssignment[];
}

export interface UserStationAssignment {
  id: string;
  stationId: string;
  station?: Station;
  isActive: boolean;
}

// Auth Types
export interface LoginRequest {
  email: string;
  password: string;
  clientIp?: string; // Optional client public IP
}

export interface LoginResponse {
  token: string;
  user: User;
}

// Station Types
export interface Station {
  id: string;
  floorId: string;
  name: string;
  description?: string;
  screenName?: string;
  isActive: boolean;
  floor?: Floor;
}

export interface Floor {
  id: string;
  floorNumber: string;
  name?: string;
  isActive: boolean;
}

// Room Types
export enum RoomType {
  PRIVATE_ROOM = "PRIVATE_ROOM",
  SEMI_PRIVATE_M = "SEMI_PRIVATE_M",
  SEMI_PRIVATE_F = "SEMI_PRIVATE_F",
  GENERAL_WARD_M = "GENERAL_WARD_M",
  GENERAL_WARD_F = "GENERAL_WARD_F",
  GENERAL_WARD = "GENERAL_WARD",
}

export interface Room {
  id: string;
  stationId: string;
  roomNumber: string;
  roomType: RoomType; // Changed from string to RoomType enum
  displayName?: string;
  isActive: boolean;
  station?: Station;
}

// Device Types
export enum DeviceStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  MAINTENANCE = "MAINTENANCE",
  RETIRED = "RETIRED",
}

export enum ConnectionStatus {
  ONLINE = "ONLINE",
  OFFLINE = "OFFLINE",
  AP_MODE = "AP_MODE",
  CONNECTING = "CONNECTING",
}

export interface Device {
  id: string;
  deviceId: string;
  roomId: string | null; // Optional - device can exist without room assignment
  displayName?: string;
  totalPorts: number;
  status: DeviceStatus;
  connectionStatus: ConnectionStatus;
  ipAddress?: string;
  lastSeenAt?: string;
  testMode?: boolean; // Test mode field (0=test, 1=active)
  room?: Room | null; // Optional - device may not have room assigned
  ports?: DevicePort[];
}

export enum PortType {
  BED = "BED",
  TOILET = "TOILET",
}

export interface DevicePort {
  id: string;
  deviceId: string;
  portNumber: number;
  portId: string;
  portType: PortType;
  displayName?: string;
  isCallActive: boolean;
  // Shared Toilet Support
  isShared?: boolean; // NEW: Is this toilet shared?
  servesRooms?: string[]; // NEW: Room IDs this toilet serves
  sharedToiletId?: string; // NEW: Reference to shared toilet portId
  device?: Device;
}

// Event Types
export enum Shift {
  MORNING = "MORNING",
  EVENING = "EVENING",
  NIGHT = "NIGHT",
}

export enum EventType {
  CALL = "CALL",
  RESET = "RESET",
}

export enum Priority {
  LOW = "LOW",
  NORMAL = "NORMAL",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL",
}

export enum CallStatus {
  PENDING = "PENDING",
  IN_PROGRESS = "IN_PROGRESS",
  RESOLVED = "RESOLVED",
  CANCELLED = "CANCELLED",
}

export interface CallEvent {
  id: string;
  eventType: EventType;
  portId: string;
  deviceId: string;
  roomId: string;
  stationId: string;
  shift: Shift;
  priority: Priority;
  status: CallStatus;
  timestamp: string;
  responseTimeSeconds?: number;
  resetBy?: string;
  resetAt?: string;
  loggedBy?: string;
  loggedByUserId?: string;
  assignedNurseName?: string;
  remarks?: string;
  port?: DevicePort;
  device?: Device;
  room?: Room;
  station?: Station;
  loggedByUser?: {
    id: string;
    name: string;
    role: string;
  };
  assignedUser?: {
    id: string;
    name: string;
    role: string;
  };
}

// Dashboard Types
export interface OverviewStats {
  activeCalls: number;
  totalCalls: number;
  avgResponseTime: number;
  completionRate: number;
}

export interface DashboardFilters {
  dateRange?: {
    start: string;
    end: string;
  };
  roomId?: string[];
  stationId?: string[];
  shift?: string;
  responseTimeFilter?: "all" | "less3" | "3to5" | "5to10" | "more10";
  loggedByUserId?: string;
}

// MQTT Types
export enum BrokerType {
  LOCAL = "local",
  CLOUD = "cloud",
}

export interface BrokerStatus {
  currentBroker: BrokerType;
  isConnected: boolean;
}

// WebSocket Types
export interface WebSocketMessage {
  type: string;
  data?: any;
  topic?: string;
  topicInfo?: any;
  source?: BrokerType;
  timestamp?: string;
}