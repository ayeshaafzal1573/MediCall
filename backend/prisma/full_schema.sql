-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED');
CREATE TYPE "ConnectionStatus" AS ENUM ('ONLINE', 'OFFLINE', 'AP_MODE', 'CONNECTING');
CREATE TYPE "SyncStatus" AS ENUM ('SYNCED', 'PENDING', 'SYNCING');
CREATE TYPE "PortType" AS ENUM ('BED', 'TOILET');
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'HON', 'HN', 'SNI');
CREATE TYPE "Shift" AS ENUM ('MORNING', 'EVENING', 'NIGHT');
CREATE TYPE "EventType" AS ENUM ('CALL', 'RESET');
CREATE TYPE "Priority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'CRITICAL');
CREATE TYPE "CallStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED');

-- CreateTable: floors
CREATE TABLE "floors" (
    "id" TEXT NOT NULL,
    "floorNumber" VARCHAR(10) NOT NULL,
    "name" VARCHAR(100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "floors_pkey" PRIMARY KEY ("id")
);

-- CreateTable: stations
CREATE TABLE "stations" (
    "id" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(255),
    "screenName" VARCHAR(100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable: room_type_configs
CREATE TABLE "room_type_configs" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "shortName" VARCHAR(20),
    "description" VARCHAR(255),
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "room_type_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: rooms
CREATE TABLE "rooms" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "roomNumber" VARCHAR(20) NOT NULL,
    "roomTypeId" TEXT NOT NULL,
    "displayName" VARCHAR(100),
    "description" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable: devices
CREATE TABLE "devices" (
    "id" TEXT NOT NULL,
    "deviceId" VARCHAR(50) NOT NULL,
    "roomId" TEXT,
    "displayName" VARCHAR(100),
    "manufacturer" VARCHAR(100),
    "model" VARCHAR(100),
    "serialNumber" VARCHAR(100),
    "firmwareVersion" VARCHAR(50),
    "totalPorts" INTEGER NOT NULL DEFAULT 6,
    "status" "DeviceStatus" NOT NULL DEFAULT 'ACTIVE',
    "connectionStatus" "ConnectionStatus" NOT NULL DEFAULT 'OFFLINE',
    "lastSeenAt" TIMESTAMP(3),
    "lastConnectedAt" TIMESTAMP(3),
    "lastDisconnectedAt" TIMESTAMP(3),
    "ipAddress" VARCHAR(50),
    "testMode" BOOLEAN NOT NULL DEFAULT false,
    "mqttBrokerHost" VARCHAR(255),
    "mqttBrokerPort" INTEGER,
    "mqttTopicPrefix" VARCHAR(100),
    "mqttClientId" VARCHAR(100),
    "wifiSsid" VARCHAR(100),
    "wifiPassword" VARCHAR(255),
    "apModeSsid" VARCHAR(100),
    "apModePassword" VARCHAR(255),
    "ntpServer" VARCHAR(255),
    "timeSyncedAt" TIMESTAMP(3),
    "timeOffset" INTEGER,
    "eepromState" JSONB,
    "csvLogPath" VARCHAR(500),
    "purchaseDate" TIMESTAMP(3),
    "warrantyExpiry" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable: device_ports
CREATE TABLE "device_ports" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT,
    "roomId" TEXT,
    "portNumber" INTEGER NOT NULL,
    "portId" VARCHAR(50) NOT NULL,
    "portType" "PortType" NOT NULL,
    "displayName" VARCHAR(100),
    "mqttTopic" VARCHAR(200),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "device_ports_pkey" PRIMARY KEY ("id")
);

-- CreateTable: device_history
CREATE TABLE "device_history" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "fromRoomId" TEXT,
    "toRoomId" TEXT NOT NULL,
    "movedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "movedBy" VARCHAR(100),
    "reason" VARCHAR(255),
    "notes" TEXT,
    CONSTRAINT "device_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable: device_heartbeats
CREATE TABLE "device_heartbeats" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "connectionStatus" "ConnectionStatus" NOT NULL,
    "wifiConnected" BOOLEAN NOT NULL DEFAULT false,
    "mqttConnected" BOOLEAN NOT NULL DEFAULT false,
    "ntpSynced" BOOLEAN NOT NULL DEFAULT false,
    "apModeActive" BOOLEAN NOT NULL DEFAULT false,
    "firmwareVersion" VARCHAR(50),
    "uptimeSeconds" INTEGER,
    "freeMemory" INTEGER,
    "rssi" INTEGER,
    "ipAddress" VARCHAR(50),
    "testMode" BOOLEAN NOT NULL DEFAULT false,
    "mqttTopic" VARCHAR(500),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,
    CONSTRAINT "device_heartbeats_pkey" PRIMARY KEY ("id")
);

-- CreateTable: device_sync_events
CREATE TABLE "device_sync_events" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "portNumber" INTEGER NOT NULL,
    "portId" TEXT,
    "eventType" "EventType" NOT NULL,
    "isActive" BOOLEAN NOT NULL,
    "relayActivated" BOOLEAN NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "mqttTopic" VARCHAR(500),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,
    CONSTRAINT "device_sync_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable: users
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "role" "UserRole" NOT NULL,
    "shift" VARCHAR(20),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable: user_station_assignments
CREATE TABLE "user_station_assignments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "shift" "Shift",
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedBy" VARCHAR(100),
    "unassignedAt" TIMESTAMP(3),
    "unassignedBy" VARCHAR(100),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "user_station_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: user_login_logs
CREATE TABLE "user_login_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "loginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "logoutAt" TIMESTAMP(3),
    "sessionDuration" INTEGER,
    "ipAddress" VARCHAR(50),
    "userAgent" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_login_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: call_events
CREATE TABLE "call_events" (
    "id" TEXT NOT NULL,
    "eventType" "EventType" NOT NULL,
    "portId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "shift" "Shift" NOT NULL,
    "priority" "Priority" NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'PENDING',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responseTimeSeconds" INTEGER,
    "resetBy" VARCHAR(100),
    "resetAt" TIMESTAMP(3),
    "loggedBy" VARCHAR(100),
    "loggedByUserId" TEXT,
    "mqttTopic" VARCHAR(500),
    "mqttReceivedAt" TIMESTAMP(3),
    "mqttPublishedAt" TIMESTAMP(3),
    "syncStatus" "SyncStatus" NOT NULL DEFAULT 'SYNCED',
    "wasOffline" BOOLEAN NOT NULL DEFAULT false,
    "offlineTimestamp" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3),
    "csvLogLine" INTEGER,
    "csvLogPath" VARCHAR(500),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedUserId" TEXT,
    "resetUserId" TEXT,
    "assignedNurseName" VARCHAR(100),
    "remarks" TEXT,
    CONSTRAINT "call_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable: system_config
CREATE TABLE "system_config" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value" TEXT NOT NULL,
    "category" VARCHAR(50),
    "description" VARCHAR(255),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" VARCHAR(100),
    CONSTRAINT "system_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable: led_indicator_configs
CREATE TABLE "led_indicator_configs" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "greenThreshold" INTEGER NOT NULL DEFAULT 5,
    "orangeThreshold" INTEGER NOT NULL DEFAULT 10,
    "description" VARCHAR(255),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" VARCHAR(100),
    CONSTRAINT "led_indicator_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable: notification_configs
CREATE TABLE "notification_configs" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "defaultTunePath" TEXT NOT NULL DEFAULT '/assets/audio/default_chime.mp3',
    "customTunePath" VARCHAR(500),
    "useCustomTune" BOOLEAN NOT NULL DEFAULT false,
    "playDuration" INTEGER NOT NULL DEFAULT 10,
    "playMode" TEXT NOT NULL DEFAULT 'LOOP',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "notification_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX "floors_floorNumber_key" ON "floors"("floorNumber");
CREATE INDEX "floors_floorNumber_idx" ON "floors"("floorNumber");
CREATE INDEX "stations_floorId_idx" ON "stations"("floorId");
CREATE INDEX "stations_name_idx" ON "stations"("name");
CREATE UNIQUE INDEX "stations_floorId_name_key" ON "stations"("floorId", "name");
CREATE UNIQUE INDEX "room_type_configs_code_key" ON "room_type_configs"("code");
CREATE INDEX "room_type_configs_code_idx" ON "room_type_configs"("code");
CREATE INDEX "room_type_configs_isActive_idx" ON "room_type_configs"("isActive");
CREATE INDEX "rooms_stationId_idx" ON "rooms"("stationId");
CREATE INDEX "rooms_roomNumber_idx" ON "rooms"("roomNumber");
CREATE INDEX "rooms_roomTypeId_idx" ON "rooms"("roomTypeId");
CREATE UNIQUE INDEX "rooms_stationId_roomNumber_key" ON "rooms"("stationId", "roomNumber");
CREATE UNIQUE INDEX "devices_deviceId_key" ON "devices"("deviceId");
CREATE UNIQUE INDEX "devices_serialNumber_key" ON "devices"("serialNumber");
CREATE INDEX "devices_deviceId_idx" ON "devices"("deviceId");
CREATE INDEX "devices_roomId_idx" ON "devices"("roomId");
CREATE INDEX "devices_status_idx" ON "devices"("status");
CREATE INDEX "devices_connectionStatus_idx" ON "devices"("connectionStatus");
CREATE INDEX "devices_lastSeenAt_idx" ON "devices"("lastSeenAt");
CREATE UNIQUE INDEX "device_ports_portId_key" ON "device_ports"("portId");
CREATE INDEX "device_ports_deviceId_idx" ON "device_ports"("deviceId");
CREATE INDEX "device_ports_roomId_idx" ON "device_ports"("roomId");
CREATE INDEX "device_ports_portId_idx" ON "device_ports"("portId");
CREATE INDEX "device_ports_portType_idx" ON "device_ports"("portType");
CREATE INDEX "device_ports_isActive_idx" ON "device_ports"("isActive");
CREATE INDEX "device_history_deviceId_idx" ON "device_history"("deviceId");
CREATE INDEX "device_history_toRoomId_idx" ON "device_history"("toRoomId");
CREATE INDEX "device_history_movedAt_idx" ON "device_history"("movedAt");
CREATE INDEX "device_heartbeats_deviceId_idx" ON "device_heartbeats"("deviceId");
CREATE INDEX "device_heartbeats_receivedAt_idx" ON "device_heartbeats"("receivedAt");
CREATE INDEX "device_heartbeats_connectionStatus_idx" ON "device_heartbeats"("connectionStatus");
CREATE INDEX "device_sync_events_deviceId_idx" ON "device_sync_events"("deviceId");
CREATE INDEX "device_sync_events_portNumber_idx" ON "device_sync_events"("portNumber");
CREATE INDEX "device_sync_events_receivedAt_idx" ON "device_sync_events"("receivedAt");
CREATE INDEX "device_sync_events_syncedAt_idx" ON "device_sync_events"("syncedAt");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_email_idx" ON "users"("email");
CREATE INDEX "users_role_idx" ON "users"("role");
CREATE INDEX "user_station_assignments_userId_idx" ON "user_station_assignments"("userId");
CREATE INDEX "user_station_assignments_stationId_idx" ON "user_station_assignments"("stationId");
CREATE INDEX "user_station_assignments_shift_idx" ON "user_station_assignments"("shift");
CREATE INDEX "user_station_assignments_isActive_idx" ON "user_station_assignments"("isActive");
CREATE UNIQUE INDEX "user_station_assignments_userId_stationId_isActive_key" ON "user_station_assignments"("userId", "stationId", "isActive");
CREATE INDEX "user_login_logs_userId_idx" ON "user_login_logs"("userId");
CREATE INDEX "user_login_logs_loginAt_idx" ON "user_login_logs"("loginAt");
CREATE INDEX "user_login_logs_logoutAt_idx" ON "user_login_logs"("logoutAt");
CREATE INDEX "user_login_logs_createdAt_idx" ON "user_login_logs"("createdAt");
CREATE INDEX "call_events_portId_idx" ON "call_events"("portId");
CREATE INDEX "call_events_deviceId_idx" ON "call_events"("deviceId");
CREATE INDEX "call_events_roomId_idx" ON "call_events"("roomId");
CREATE INDEX "call_events_stationId_idx" ON "call_events"("stationId");
CREATE INDEX "call_events_eventType_idx" ON "call_events"("eventType");
CREATE INDEX "call_events_shift_idx" ON "call_events"("shift");
CREATE INDEX "call_events_timestamp_idx" ON "call_events"("timestamp");
CREATE INDEX "call_events_status_idx" ON "call_events"("status");
CREATE INDEX "call_events_priority_idx" ON "call_events"("priority");
CREATE INDEX "call_events_loggedByUserId_idx" ON "call_events"("loggedByUserId");
CREATE INDEX "call_events_syncStatus_idx" ON "call_events"("syncStatus");
CREATE INDEX "call_events_wasOffline_idx" ON "call_events"("wasOffline");
CREATE INDEX "call_events_createdAt_idx" ON "call_events"("createdAt");
CREATE UNIQUE INDEX "system_config_key_key" ON "system_config"("key");
CREATE INDEX "system_config_key_idx" ON "system_config"("key");
CREATE INDEX "system_config_category_idx" ON "system_config"("category");
CREATE UNIQUE INDEX "led_indicator_configs_name_key" ON "led_indicator_configs"("name");
CREATE INDEX "led_indicator_configs_isActive_idx" ON "led_indicator_configs"("isActive");
CREATE INDEX "led_indicator_configs_name_idx" ON "led_indicator_configs"("name");
CREATE UNIQUE INDEX "notification_configs_name_key" ON "notification_configs"("name");
CREATE INDEX "notification_configs_isActive_idx" ON "notification_configs"("isActive");

-- CreateTable: remarks_audit_logs
CREATE TABLE "remarks_audit_logs" (
    "id" TEXT NOT NULL,
    "callEventId" TEXT NOT NULL,
    "previousRemark" TEXT,
    "updatedRemark" TEXT NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "remarks_audit_logs_pkey" PRIMARY KEY ("id")
);

-- AddForeignKeys
ALTER TABLE "stations" ADD CONSTRAINT "stations_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "floors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_roomTypeId_fkey" FOREIGN KEY ("roomTypeId") REFERENCES "room_type_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "devices" ADD CONSTRAINT "devices_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_ports" ADD CONSTRAINT "device_ports_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_ports" ADD CONSTRAINT "device_ports_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_history" ADD CONSTRAINT "device_history_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_history" ADD CONSTRAINT "device_history_fromRoomId_fkey" FOREIGN KEY ("fromRoomId") REFERENCES "rooms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "device_history" ADD CONSTRAINT "device_history_toRoomId_fkey" FOREIGN KEY ("toRoomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_heartbeats" ADD CONSTRAINT "device_heartbeats_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "device_sync_events" ADD CONSTRAINT "device_sync_events_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_station_assignments" ADD CONSTRAINT "user_station_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_station_assignments" ADD CONSTRAINT "user_station_assignments_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_login_logs" ADD CONSTRAINT "user_login_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_portId_fkey" FOREIGN KEY ("portId") REFERENCES "device_ports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_resetUserId_fkey" FOREIGN KEY ("resetUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_loggedByUserId_fkey" FOREIGN KEY ("loggedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Audit logs indexes and FK
CREATE INDEX "remarks_audit_logs_callEventId_idx" ON "remarks_audit_logs"("callEventId");
CREATE INDEX "remarks_audit_logs_updatedByUserId_idx" ON "remarks_audit_logs"("updatedByUserId");
CREATE INDEX "remarks_audit_logs_updatedAt_idx" ON "remarks_audit_logs"("updatedAt");
ALTER TABLE "remarks_audit_logs" ADD CONSTRAINT "remarks_audit_logs_callEventId_fkey" FOREIGN KEY ("callEventId") REFERENCES "call_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "remarks_audit_logs" ADD CONSTRAINT "remarks_audit_logs_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

