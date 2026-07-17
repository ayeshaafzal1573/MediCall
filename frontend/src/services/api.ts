import type {
  LoginRequest,
  LoginResponse,
  User,
  CallEvent,
  Device,
  OverviewStats,
  DashboardFilters,
  BrokerStatus,
} from "../types";

declare global {
  interface Window {
    NCS_CONFIG?: {
      VITE_API_URL?: string;
    };
  }
}

const API_URL = window.NCS_CONFIG?.VITE_API_URL || import.meta.env.VITE_API_URL || "http://localhost:3000";

class ApiService {
  public baseUrl = API_URL;
  private getToken(): string | null {
    return localStorage.getItem("token");
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<T> {
    const token = this.getToken();
    const url = `${API_URL}${endpoint}`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers: { ...headers, ...options.headers },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({
        error: "An error occurred",
      }));
      const errorMessage =
        error.error || `HTTP error! status: ${response.status}`;
      const errorWithStatus = new Error(errorMessage);
      (errorWithStatus as any).status = response.status;
      throw errorWithStatus;
    }

    return response.json();
  }

  // Auth endpoints
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    return this.request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
  }

  async verify(): Promise<{ user: User }> {
    return this.request<{ user: User }>("/api/auth/verify");
  }

  async logout(): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      "/api/auth/logout",
      {
        method: "POST",
        body: JSON.stringify({}), // Send empty object to satisfy Fastify's JSON parser
      },
    );
  }

  // Dashboard endpoints
  async getOverview(filters?: DashboardFilters): Promise<{
    stats: OverviewStats;
    activeCalls: CallEvent[];
    recentCalls: CallEvent[];
  }> {
    const queryParams = new URLSearchParams();
    if (filters?.dateRange) {
      queryParams.append("startDate", filters.dateRange.start);
      queryParams.append("endDate", filters.dateRange.end);
    }
    if (filters?.roomId) {
      queryParams.append("roomId", Array.isArray(filters.roomId) ? filters.roomId.join(",") : filters.roomId);
    }
    if (filters?.stationId) {
      queryParams.append("stationId", Array.isArray(filters.stationId) ? filters.stationId.join(",") : filters.stationId);
    }
    if (filters?.responseTimeFilter) {
      queryParams.append("responseTimeFilter", filters.responseTimeFilter);
    }

    const query = queryParams.toString();
    return this.request(`/api/dashboard/overview${query ? `?${query}` : ""}`);
  }

  async getCallFrequency(filters?: DashboardFilters): Promise<{
    totalCalls: number;
    callsByShift: Record<string, number>;
    currentShiftStats: Record<string, number>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
    }>;
    min: number;
    max: number;
    avg: number;
  }> {
    const queryParams = new URLSearchParams();
    if (filters?.dateRange) {
      queryParams.append("startDate", filters.dateRange.start);
      queryParams.append("endDate", filters.dateRange.end);
    }
    if (filters?.roomId) {
      if (Array.isArray(filters.roomId)) {
        filters.roomId.forEach((id) => queryParams.append("roomId", id));
      } else {
        queryParams.append("roomId", filters.roomId);
      }
    }
    if (filters?.stationId) {
      if (Array.isArray(filters.stationId)) {
        filters.stationId.forEach((id) => queryParams.append("stationId", id));
      } else {
        queryParams.append("stationId", filters.stationId);
      }
    }
    if (filters?.loggedByUserId) {
      queryParams.append("loggedByUserId", filters.loggedByUserId);
    }
    if (filters?.responseTimeFilter && filters.responseTimeFilter !== "all") {
      queryParams.append("responseTimeFilter", filters.responseTimeFilter);
    }

    const query = queryParams.toString();
    return this.request(
      `/api/dashboard/call-frequency${query ? `?${query}` : ""}`,
    );
  }

  async getResponseTime(filters?: DashboardFilters): Promise<{
    avgResponseTime: number;
    responseTimeByShift: Record<string, number>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }>;
    min: number;
    max: number;
    avg: number;
  }> {
    const queryParams = new URLSearchParams();
    if (filters?.dateRange) {
      queryParams.append("startDate", filters.dateRange.start);
      queryParams.append("endDate", filters.dateRange.end);
    }
    if (filters?.roomId) {
      if (Array.isArray(filters.roomId)) {
        filters.roomId.forEach(id => queryParams.append('roomId', id));
      } else {
        queryParams.append('roomId', filters.roomId);
      }
    }
    if (filters?.stationId) {
      if (Array.isArray(filters.stationId)) {
        filters.stationId.forEach(id => queryParams.append('stationId', id));
      } else {
        queryParams.append('stationId', filters.stationId);
      }
    }
    if (filters?.responseTimeFilter && filters.responseTimeFilter !== "all") {
      queryParams.append("responseTimeFilter", filters.responseTimeFilter);
    }
    if (filters?.loggedByUserId) {
      queryParams.append("loggedByUserId", filters.loggedByUserId);
    }

    const query = queryParams.toString();
    return this.request(
      `/api/dashboard/response-time${query ? `?${query}` : ""}`,
    );
  }

  // Device endpoints
  async getDevices(): Promise<{ devices: Device[] }> {
    return this.request<{ devices: Device[] }>("/api/devices");
  }

  async getDevice(deviceId: string): Promise<{ device: Device }> {
    return this.request<{ device: Device }>(`/api/devices/${deviceId}`);
  }

  async getOnlineDevices(): Promise<{ devices: Device[] }> {
    return this.request<{ devices: Device[] }>("/api/devices/online");
  }

  async createDevice(deviceData: {
    deviceId: string;
    roomId?: string | null; // Optional - device can be created without room assignment
    displayName?: string;
    totalPorts?: number;
    status?: string;
  }): Promise<{ success: boolean; message: string; device: Device }> {
    return this.request<{ success: boolean; message: string; device: Device }>(
      "/api/devices",
      {
        method: "POST",
        body: JSON.stringify(deviceData),
      },
    );
  }

  async updateDevice(
    deviceId: string,
    deviceData: {
      roomId?: string | null; // Optional - can assign/unassign room
      displayName?: string;
      status?: string;
      connectionStatus?: string;
    },
  ): Promise<{ success: boolean; message: string; device: Device }> {
    return this.request<{ success: boolean; message: string; device: Device }>(
      `/api/devices/${deviceId}`,
      {
        method: "PUT",
        body: JSON.stringify(deviceData),
      },
    );
  }

  async deleteDevice(
    deviceId: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/api/devices/${deviceId}`,
      {
        method: "DELETE",
      },
    );
  }

  async bulkCreateDevices(devices: any[]): Promise<{
    success: boolean;
    message: string;
    created: number;
    failed: number;
    results: any;
  }> {
    return this.request<{
      success: boolean;
      message: string;
      created: number;
      failed: number;
      results: any;
    }>("/api/devices/bulk", {
      method: "POST",
      body: JSON.stringify({ devices }),
    });
  }

  async sendDeviceControl(
    deviceId: string,
    payload: {
      lt?: Record<string, "b" | "t">; // Location Type
      rb?: number; // Remote Reset Bed (1-6)
      tst?: number; // Test Mode (0=OFF, 1=ON)
      rst?: number; // Restart (1)
      ip?: string; // Update Local IP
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
    return this.request(`/api/devices/${deviceId}/control`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Event endpoints
  async getEvents(filters?: {
    status?: string;
    stationId?: string;
    startDate?: string;
    endDate?: string;
    roomId?: string;
    shift?: string;
    loggedByUserId?: string;
    responseTimeFilter?: string;
  }): Promise<{ events: CallEvent[] }> {
    const queryParams = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
    }

    const query = queryParams.toString();
    return this.request(`/api/events${query ? `?${query}` : ""}`);
  }

  async assignNurse(
    eventId: string,
    nurseName: string,
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/assign`, {
      method: "POST",
      body: JSON.stringify({ nurseName }),
    });
  }

  async resetCall(
    eventId: string,
    nurseName: string,
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/reset`, {
      method: "POST",
      body: JSON.stringify({ nurseName }),
    });
  }

  async updateRemarks(
    eventId: string,
    remarks: string,
  ): Promise<{ event: CallEvent }> {
    return this.request<{ event: CallEvent }>(
      `/api/events/${eventId}/remarks`,
      {
        method: "PATCH",
        body: JSON.stringify({ remarks }),
      },
    );
  }

  async bulkUpdateRemarks(
    items: Array<{ eventId: string; remark: string }>,
  ): Promise<{ updated: number; events: CallEvent[] }> {
    return this.request<{ updated: number; events: CallEvent[] }>(
      "/api/events/remarks/bulk",
      {
        method: "POST",
        body: JSON.stringify({ items }),
      },
    );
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
    return this.request("/api/auth/pending-remarks");
  }

  async logEvent(
    eventId: string,
    loggedBy: string,
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/log`, {
      method: "POST",
      body: JSON.stringify({ loggedBy }),
    });
  }

  // Audit log endpoints
  async getEventAuditLogs(
    eventId: string,
  ): Promise<{
    auditLogs: Array<{
      id: string;
      callEventId: string;
      previousRemark: string | null;
      updatedRemark: string;
      updatedAt: string;
      updatedByUser: { id: string; name: string; email: string };
    }>;
  }> {
    return this.request(`/api/events/${eventId}/audit-logs`);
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
    const queryParams = new URLSearchParams();
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);
    const query = queryParams.toString();
    return this.request(`/api/events/audit-logs${query ? `?${query}` : ""}`);
  }

  // LED Dashboard view mode endpoints
  async getLEDDashboardViewMode(): Promise<{
    viewMode: string;
  }> {
    return this.request("/api/led-dashboard-view-mode");
  }

  async updateLEDDashboardViewMode(
    viewMode: string,
  ): Promise<{ success: boolean; viewMode: string }> {
    return this.request("/api/led-dashboard-view-mode", {
      method: "POST",
      body: JSON.stringify({ viewMode }),
    });
  }

  // MQTT endpoints
  async getBrokerStatus(): Promise<BrokerStatus> {
    return this.request<BrokerStatus>("/api/mqtt/broker/status");
  }

  async switchBroker(brokerType: "local" | "cloud"): Promise<{
    success: boolean;
    message: string;
    broker: string;
  }> {
    return this.request(`/api/mqtt/broker/switch/${brokerType}`, {
      method: "POST",
    });
  }

  async getBrokerConfig(): Promise<{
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
  }> {
    return this.request("/api/mqtt/config");
  }

  async updateBrokerConfig(config: {
    nodeEnv?: string;
    host?: string;
    port?: number;
    logLevel?: string;
    jwtSecret?: string;
    localBrokerUrl?: string;
    localBrokerPort?: number;
    cloudBrokerUrl?: string | null;
    cloudBrokerPort?: number | null;
    databaseUrl?: string | null;
  }): Promise<{
    success: boolean;
    message: string;
  }> {
    return this.request("/api/mqtt/config", {
      method: "PUT",
      body: JSON.stringify(config),
    });
  }

  // User Management endpoints (ADMIN/MANAGER only)
  async getUsers(filters?: {
    role?: string;
    stationId?: string;
  }): Promise<{ users: User[] }> {
    const queryParams = new URLSearchParams();
    if (filters?.role) {
      queryParams.append("role", filters.role);
    }
    if (filters?.stationId) {
      queryParams.append("stationId", filters.stationId);
    }

    const query = queryParams.toString();
    return this.request(`/api/users${query ? `?${query}` : ""}`);
  }

  async getUser(userId: string): Promise<{ user: User }> {
    return this.request<{ user: User }>(`/api/users/${userId}`);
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
    return this.request<{ user: User }>("/api/users", {
      method: "POST",
      body: JSON.stringify(userData),
    });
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
    return this.request<{ user: User }>(`/api/users/${userId}`, {
      method: "PUT",
      body: JSON.stringify(userData),
    });
  }

  async deleteUser(userId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/users/${userId}`, {
      method: "DELETE",
    });
  }

  // Station endpoints
  async getStations(): Promise<{ stations: any[] }> {
    return this.request<{ stations: any[] }>("/api/stations");
  }

  async getStation(stationId: string): Promise<{ station: any }> {
    return this.request<{ station: any }>(`/api/stations/${stationId}`);
  }

  async createStation(stationData: {
    floorId: string;
    name: string;
    description?: string;
    screenName?: string;
    isActive?: boolean;
  }): Promise<{ station: any }> {
    return this.request<{ station: any }>("/api/stations", {
      method: "POST",
      body: JSON.stringify(stationData),
    });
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
    return this.request<{ station: any }>(`/api/stations/${stationId}`, {
      method: "PUT",
      body: JSON.stringify(stationData),
    });
  }

  async deleteStation(stationId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/stations/${stationId}`, {
      method: "DELETE",
    });
  }

  async bulkCreateStations(
    stations: any[],
  ): Promise<{ stations: any[]; count: number }> {
    return this.request<{ stations: any[]; count: number }>(
      "/api/stations/bulk",
      {
        method: "POST",
        body: JSON.stringify({ stations }),
      },
    );
  }

  // Room endpoints
  async getRooms(): Promise<{ rooms: any[] }> {
    return this.request<{ rooms: any[] }>("/api/rooms");
  }

  async getRoom(roomId: string): Promise<{ room: any }> {
    return this.request<{ room: any }>(`/api/rooms/${roomId}`);
  }

  async createRoom(roomData: {
    stationId: string;
    roomNumber: string;
    roomTypeId: string;
    displayName?: string;
    description?: string;
    isActive?: boolean;
  }): Promise<{ room: any }> {
    return this.request<{ room: any }>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(roomData),
    });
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
    return this.request<{ room: any }>(`/api/rooms/${roomId}`, {
      method: "PUT",
      body: JSON.stringify(roomData),
    });
  }

  async deleteRoom(roomId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/rooms/${roomId}`, {
      method: "DELETE",
    });
  }

  async bulkCreateRooms(
    rooms: any[],
  ): Promise<{ rooms: any[]; count: number }> {
    return this.request<{ rooms: any[]; count: number }>("/api/rooms/bulk", {
      method: "POST",
      body: JSON.stringify({ rooms }),
    });
  }

  // Room Type endpoints
  async getRoomTypes(): Promise<{ roomTypes: any[] }> {
    return this.request<{ roomTypes: any[] }>("/api/room-types");
  }

  async getRoomType(roomTypeId: string): Promise<{ roomType: any }> {
    return this.request<{ roomType: any }>(`/api/room-types/${roomTypeId}`);
  }

  async createRoomType(roomTypeData: {
    code?: string;
    name: string;
    shortName?: string;
    description?: string;
  }): Promise<{ roomType: any }> {
    return this.request<{ roomType: any }>("/api/room-types", {
      method: "POST",
      body: JSON.stringify(roomTypeData),
    });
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
    return this.request<{ roomType: any }>(`/api/room-types/${roomTypeId}`, {
      method: "PUT",
      body: JSON.stringify(roomTypeData),
    });
  }

  async deleteRoomType(roomTypeId: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/api/room-types/${roomTypeId}`, {
      method: "DELETE",
    });
  }

  // Bed endpoints
  async getBeds(): Promise<{ beds: any[] }> {
    return this.request<{ beds: any[] }>("/api/beds");
  }

  async getBed(bedId: string): Promise<{ bed: any }> {
    return this.request<{ bed: any }>(`/api/beds/${bedId}`);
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
    return this.request<{ bed: any }>("/api/beds", {
      method: "POST",
      body: JSON.stringify(bedData),
    });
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
    return this.request<{ bed: any }>(`/api/beds/${bedId}`, {
      method: "PUT",
      body: JSON.stringify(bedData),
    });
  }

  async deleteBed(bedId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/beds/${bedId}`, {
      method: "DELETE",
    });
  }

  async bulkCreateBeds(beds: any[]): Promise<{ beds: any[]; count: number }> {
    return this.request<{ beds: any[]; count: number }>("/api/beds/bulk", {
      method: "POST",
      body: JSON.stringify({ beds }),
    });
  }

  // Floor endpoints
  async getFloors(): Promise<{ floors: any[] }> {
    return this.request<{ floors: any[] }>("/api/floors");
  }

  async getFloor(floorId: string): Promise<{ floor: any }> {
    return this.request<{ floor: any }>(`/api/floors/${floorId}`);
  }

  async createFloor(floorData: {
    name: string;
    floorNumber: number;
    description?: string;
    isActive?: boolean;
  }): Promise<{ floor: any }> {
    return this.request<{ floor: any }>("/api/floors", {
      method: "POST",
      body: JSON.stringify(floorData),
    });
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
    return this.request<{ floor: any }>(`/api/floors/${floorId}`, {
      method: "PUT",
      body: JSON.stringify(floorData),
    });
  }

  async deleteFloor(floorId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/floors/${floorId}`, {
      method: "DELETE",
    });
  }

  async bulkCreateFloors(floors: any[]): Promise<{
    success: boolean;
    created: number;
    failed: number;
    errors: string[];
    message: string;
  }> {
    return this.request<{
      success: boolean;
      created: number;
      failed: number;
      errors: string[];
      message: string;
    }>("/api/floors/bulk", {
      method: "POST",
      body: JSON.stringify({ floors }),
    });
  }

  async bulkCreateUsers(users: any[]): Promise<{
    success: boolean;
    created: number;
    failed: number;
    errors: string[];
    message: string;
  }> {
    return this.request<{
      success: boolean;
      created: number;
      failed: number;
      errors: string[];
      message: string;
    }>("/api/users/bulk", {
      method: "POST",
      body: JSON.stringify({ users }),
    });
  }

  async getLoginLogs(params?: {
    startDate?: string;
    endDate?: string;
    userId?: string;
  }): Promise<{
    loginLogs: Array<{
      id: string;
      userId: string;
      loginAt: string;
      logoutAt: string | null;
      sessionDuration: number | null;
      ipAddress: string | null;
      userAgent: string | null;
      user: {
        id: string;
        name: string;
        email: string;
        role: string;
      };
    }>;
  }> {
    const queryParams = new URLSearchParams();
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);
    if (params?.userId) queryParams.append("userId", params.userId);

    const queryString = queryParams.toString();
    return this.request<{
      loginLogs: Array<{
        id: string;
        userId: string;
        loginAt: string;
        logoutAt: string | null;
        sessionDuration: number | null;
        ipAddress: string | null;
        userAgent: string | null;
        user: {
          id: string;
          name: string;
          email: string;
          role: string;
        };
      }>;
    }>(`/api/users/login-logs${queryString ? `?${queryString}` : ""}`);
  }

  // LED Indicator Config endpoints
  async getLEDIndicatorConfigs(): Promise<{ configs: any[] }> {
    return this.request<{ configs: any[] }>("/api/led-indicators");
  }

  async getActiveLEDIndicatorConfig(): Promise<{ config: any }> {
    return this.request<{ config: any }>("/api/led-indicators/active");
  }

  // Notification Config
  async getNotificationConfig(): Promise<any> {
    return this.request<any>("/api/notification-config");
  }

  async updateNotificationConfig(id: string, data: any): Promise<any> {
    return this.request<any>(`/api/notification-config/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async uploadAudio(file: File): Promise<{ success: boolean; path: string }> {
    const formData = new FormData();
    formData.append('audio', file);
    
    const response = await fetch(`${this.baseUrl}/api/upload-audio`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload audio');
    }

    return response.json();
  }

  async getLEDIndicatorConfig(id: string): Promise<{ config: any }> {
    return this.request<{ config: any }>(`/api/led-indicators/${id}`);
  }

  async createLEDIndicatorConfig(configData: {
    name: string;
    greenThreshold: number;
    orangeThreshold: number;
    description?: string;
    isActive?: boolean;
  }): Promise<{ config: any }> {
    return this.request<{ config: any }>("/api/led-indicators", {
      method: "POST",
      body: JSON.stringify(configData),
    });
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
  ): Promise<{ config: any }> {
    return this.request<{ config: any }>(`/api/led-indicators/${id}`, {
      method: "PUT",
      body: JSON.stringify(configData),
    });
  }

  async deleteLEDIndicatorConfig(id: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/api/led-indicators/${id}`, {
      method: "DELETE",
    });
  }

  // Shift Timings endpoints
  async getShiftTimings(): Promise<{
    timings: {
      morningStart: string;
      morningEnd: string;
      eveningStart: string;
      eveningEnd: string;
      nightStart: string;
      nightEnd: string;
    };
  }> {
    return this.request<{
      timings: {
        morningStart: string;
        morningEnd: string;
        eveningStart: string;
        eveningEnd: string;
        nightStart: string;
        nightEnd: string;
      };
    }>("/api/shift-timings");
  }

  async updateShiftTimings(timings: {
    morningStart?: string;
    morningEnd?: string;
    eveningStart?: string;
    eveningEnd?: string;
    nightStart?: string;
    nightEnd?: string;
  }): Promise<{
    timings: {
      morningStart: string;
      morningEnd: string;
      eveningStart: string;
      eveningEnd: string;
      nightStart: string;
      nightEnd: string;
    };
    message: string;
  }> {
    return this.request<{
      timings: {
        morningStart: string;
        morningEnd: string;
        eveningStart: string;
        eveningEnd: string;
        nightStart: string;
        nightEnd: string;
      };
      message: string;
    }>("/api/shift-timings", {
      method: "PUT",
      body: JSON.stringify(timings),
    });
  }

  // ============================
  // OUTLIER THRESHOLD API
  // ============================

  async getOutlierThreshold(): Promise<{
    key: string;
    value: string;
    category: string;
    description: string;
  }> {
    return this.request<{
      key: string;
      value: string;
      category: string;
      description: string;
    }>("/api/threshold/outlier");
  }

  async updateOutlierThreshold(value: string): Promise<{
    key: string;
    value: string;
    category: string;
    description: string;
  }> {
    return this.request<{
      key: string;
      value: string;
      category: string;
      description: string;
    }>("/api/threshold/outlier", {
      method: "PUT",
      body: JSON.stringify({ value }),
    });
  }

  // ============================
  // RESPONSE TIME THRESHOLD API
  // ============================

  async getResponseTimeThreshold(): Promise<{
    key: string;
    value: string;
    category: string;
    description: string;
  }> {
    return this.request<{
      key: string;
      value: string;
      category: string;
      description: string;
    }>("/api/threshold/response-time");
  }

  async updateResponseTimeThreshold(value: string): Promise<{
    key: string;
    value: string;
    category: string;
    description: string;
  }> {
    return this.request<{
      key: string;
      value: string;
      category: string;
      description: string;
    }>("/api/threshold/response-time", {
      method: "PUT",
      body: JSON.stringify({ value }),
    });
  }

  // ============================
  // ROLES API
  // ============================

  async getRoles(): Promise<{
    roles: Array<{
      id: string;
      code: string;
      name: string;
      description?: string;
      accessLevel: number;
      canAccessAllStations: boolean;
      canAccessAllShifts: boolean;
      isSystemRole: boolean;
      isActive: boolean;
      _count?: { users: number };
    }>;
  }> {
    return this.request<{
      roles: Array<{
        id: string;
        code: string;
        name: string;
        description?: string;
        accessLevel: number;
        canAccessAllStations: boolean;
        canAccessAllShifts: boolean;
        isSystemRole: boolean;
        isActive: boolean;
        _count?: { users: number };
      }>;
    }>("/api/roles");
  }

  async createRole(data: {
    code: string;
    name: string;
    description?: string;
    accessLevel?: number;
    canAccessAllStations?: boolean;
    canAccessAllShifts?: boolean;
  }): Promise<{ role: any; message: string }> {
    return this.request<{ role: any; message: string }>("/api/roles", {
      method: "POST",
      body: JSON.stringify(data),
    });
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
    return this.request<{ role: any; message: string }>(`/api/roles/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteRole(id: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/api/roles/${id}`, {
      method: "DELETE",
    });
  }

  // Escalation endpoints
  async createEscalation(data: {
    callEventId: string;
    nurseUserId?: string;
    nurseName: string;
    reason: string;
  }): Promise<{ escalation: any }> {
    return this.request<{ escalation: any }>("/api/escalations", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getEscalations(params?: {
    startDate?: string;
    endDate?: string;
    stationId?: string;
    nurseUserId?: string;
  }): Promise<{ escalations: any[] }> {
    const queryParams = new URLSearchParams();
    if (params?.startDate) queryParams.append("startDate", params.startDate);
    if (params?.endDate) queryParams.append("endDate", params.endDate);
    if (params?.stationId) queryParams.append("stationId", params.stationId);
    if (params?.nurseUserId) queryParams.append("nurseUserId", params.nurseUserId);
    const query = queryParams.toString();
    return this.request<{ escalations: any[] }>(
      `/api/escalations${query ? `?${query}` : ""}`
    );
  }
}

export const apiService = new ApiService();
