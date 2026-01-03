import type {
  LoginRequest,
  LoginResponse,
  User,
  CallEvent,
  Device,
  OverviewStats,
  DashboardFilters,
  BrokerStatus,
} from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class ApiService {
  private getToken(): string | null {
    return localStorage.getItem('token');
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = this.getToken();
    const url = `${API_URL}${endpoint}`;

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({
        error: 'An error occurred',
      }));
      const errorMessage = error.error || `HTTP error! status: ${response.status}`;
      const errorWithStatus = new Error(errorMessage);
      (errorWithStatus as any).status = response.status;
      throw errorWithStatus;
    }

    return response.json();
  }

  // Auth endpoints
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    return this.request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  async verify(): Promise<{ user: User }> {
    return this.request<{ user: User }>('/api/auth/verify');
  }

  // Dashboard endpoints
  async getOverview(filters?: DashboardFilters): Promise<{
    stats: OverviewStats;
    activeCalls: CallEvent[];
    recentCalls: CallEvent[];
  }> {
    const queryParams = new URLSearchParams();
    if (filters?.dateRange) {
      queryParams.append('startDate', filters.dateRange.start);
      queryParams.append('endDate', filters.dateRange.end);
    }
    if (filters?.roomId) {
      queryParams.append('roomId', filters.roomId);
    }
    if (filters?.stationId) {
      queryParams.append('stationId', filters.stationId);
    }

    const query = queryParams.toString();
    return this.request(
      `/api/dashboard/overview${query ? `?${query}` : ''}`
    );
  }

  async getCallFrequency(filters?: DashboardFilters): Promise<{
    totalCalls: number;
    callsByShift: Record<string, number>;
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
      queryParams.append('startDate', filters.dateRange.start);
      queryParams.append('endDate', filters.dateRange.end);
    }
    if (filters?.roomId) {
      queryParams.append('roomId', filters.roomId);
    }
    if (filters?.stationId) {
      queryParams.append('stationId', filters.stationId);
    }

    const query = queryParams.toString();
    return this.request(
      `/api/dashboard/call-frequency${query ? `?${query}` : ''}`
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
      queryParams.append('startDate', filters.dateRange.start);
      queryParams.append('endDate', filters.dateRange.end);
    }
    if (filters?.roomId) {
      queryParams.append('roomId', filters.roomId);
    }
    if (filters?.stationId) {
      queryParams.append('stationId', filters.stationId);
    }
    if (filters?.responseTimeFilter && filters.responseTimeFilter !== 'all') {
      queryParams.append('responseTimeFilter', filters.responseTimeFilter);
    }

    const query = queryParams.toString();
    return this.request(
      `/api/dashboard/response-time${query ? `?${query}` : ''}`
    );
  }

  // Device endpoints
  async getDevices(): Promise<{ devices: Device[] }> {
    return this.request<{ devices: Device[] }>('/api/devices');
  }

  async getDevice(deviceId: string): Promise<Device> {
    return this.request<Device>(`/api/devices/${deviceId}`);
  }

  async getOnlineDevices(): Promise<{ devices: Device[] }> {
    return this.request<{ devices: Device[] }>('/api/devices/online');
  }

  async sendDeviceControl(
    deviceId: string,
    payload: {
      lt?: Record<string, 'b' | 't'>; // Location Type
      rb?: number; // Remote Reset Bed (1-6)
      tst?: number; // Test Mode (0=OFF, 1=ON)
      rst?: number; // Restart (1)
      ip?: string; // Update Local IP
    }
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
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Event endpoints
  async getEvents(filters?: {
    status?: string;
    stationId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ events: CallEvent[] }> {
    const queryParams = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) queryParams.append(key, value);
      });
    }

    const query = queryParams.toString();
    return this.request(`/api/events${query ? `?${query}` : ''}`);
  }

  async assignNurse(
    eventId: string,
    nurseName: string
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ nurseName }),
    });
  }

  async resetCall(
    eventId: string,
    nurseName: string
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/reset`, {
      method: 'POST',
      body: JSON.stringify({ nurseName }),
    });
  }

  async logEvent(
    eventId: string,
    loggedBy: string
  ): Promise<{ success: boolean }> {
    return this.request(`/api/events/${eventId}/log`, {
      method: 'POST',
      body: JSON.stringify({ loggedBy }),
    });
  }

  // MQTT endpoints
  async getBrokerStatus(): Promise<BrokerStatus> {
    return this.request<BrokerStatus>('/api/mqtt/broker/status');
  }

  async switchBroker(brokerType: 'local' | 'cloud'): Promise<{
    success: boolean;
    message: string;
    broker: string;
  }> {
    return this.request(`/api/mqtt/broker/switch/${brokerType}`, {
      method: 'POST',
    });
  }

  // User Management endpoints (ADMIN/MANAGER only)
  async getUsers(filters?: {
    role?: string;
    stationId?: string;
  }): Promise<{ users: User[] }> {
    const queryParams = new URLSearchParams();
    if (filters?.role) {
      queryParams.append('role', filters.role);
    }
    if (filters?.stationId) {
      queryParams.append('stationId', filters.stationId);
    }

    const query = queryParams.toString();
    return this.request(`/api/users${query ? `?${query}` : ''}`);
  }

  async getUser(userId: string): Promise<{ user: User }> {
    return this.request<{ user: User }>(`/api/users/${userId}`);
  }

  async createUser(userData: {
    email: string;
    password: string;
    name: string;
    role: 'ADMIN' | 'MANAGER' | 'SHIFT_INCHARGE';
    stationIds?: string[];
  }): Promise<{ user: User }> {
    return this.request<{ user: User }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  async updateUser(
    userId: string,
    userData: {
      name?: string;
      role?: 'ADMIN' | 'MANAGER' | 'SHIFT_INCHARGE';
      isActive?: boolean;
      stationIds?: string[];
    }
  ): Promise<{ user: User }> {
    return this.request<{ user: User }>(`/api/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData),
    });
  }

  async deleteUser(userId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/users/${userId}`, {
      method: 'DELETE',
    });
  }

  // Station endpoints
  async getStations(): Promise<{ stations: any[] }> {
    return this.request<{ stations: any[] }>('/api/stations');
  }

  async getStation(stationId: string): Promise<{ station: any }> {
    return this.request<{ station: any }>(`/api/stations/${stationId}`);
  }
}

export const apiService = new ApiService();

