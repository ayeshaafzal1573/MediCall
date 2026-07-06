#!/usr/bin/env python3
import sys
import io

# Force UTF-8 encoding for stdout/stderr to handle emoji logging on Windows
if sys.stdout and hasattr(sys.stdout, 'buffer'):
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
if sys.stderr and hasattr(sys.stderr, 'buffer'):
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

"""
Nurse Calling System - Independent MQTT Ingestion Script
Connects to local MQTT broker, subscribes to device topics, and inserts data into PostgreSQL database.
Includes HTTP fallback mechanism when MQTT connection is lost.
"""

import sys
import os
import signal
import ctypes  # Added for Windows QuickEdit fix
import json
import time
import threading
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, Optional, Tuple
from dataclasses import dataclass
from urllib.parse import urlparse

import paho.mqtt.client as mqtt
import psycopg2
from psycopg2.extras import RealDictCursor, execute_values
from psycopg2.pool import ThreadedConnectionPool
import requests
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configure logging with UTF-8 encoding for Windows compatibility

# Create handlers with UTF-8 encoding and rotation
from logging.handlers import RotatingFileHandler
file_handler = RotatingFileHandler('ingestion.log', maxBytes=5*1024*1024, backupCount=5, encoding='utf-8')
console_handler = logging.StreamHandler(sys.stdout)

# Set UTF-8 encoding for console on Windows
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
    sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[file_handler, console_handler]
)
logger = logging.getLogger(__name__)

# Configuration
MQTT_TOPIC_PREFIX = os.getenv('MQTT_TOPIC_PREFIX', 'ah/2/NCS')
DATABASE_URL = os.getenv('DATABASE_URL')

def get_local_ip():
    """Detect local IP address of this machine"""
    import socket
    try:
        # Create a temporary socket to determine the local IP
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        # Doesn't actually connect, but picks the right interface
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

# Detect if we should use localhost or auto-detect the local IP
# If Mosquitto is running on the same machine, 127.0.0.1 is always safer
LOCAL_BROKER_URL = os.getenv('Local_Broker_URL')
if not LOCAL_BROKER_URL or LOCAL_BROKER_URL == 'localhost':
    LOCAL_BROKER_URL = '127.0.0.1' 
    print(f"[CONFIG] Using localhost (127.0.0.1) for broker")
else:
    # If a specific IP was provided but doesn't exist, we could auto-detect
    # For now, we'll favor the .env but provide the option
    pass

LOCAL_BROKER_PORT = int(os.getenv('Local_Broker_PORT', '1883'))
HEARTBEAT_TIMEOUT_SECONDS = 10
HTTP_FALLBACK_INTERVAL_SECONDS = 10
HTTP_REQUEST_TIMEOUT_SECONDS = 5
ENABLE_AUTO_DEVICE_CREATION = os.getenv('ENABLE_AUTO_DEVICE_CREATION', 'true').lower() == 'true'

# Topic patterns
STATUS_TOPIC_PATTERN = f"{MQTT_TOPIC_PREFIX}/+/s"
EVENT_TOPIC_PATTERN = f"{MQTT_TOPIC_PREFIX}/+/+/t"


@dataclass
class DeviceHeartbeat:
    """Track device heartbeat status"""
    device_id: str
    last_status_time: datetime
    is_online: bool
    ip_address: Optional[str] = None


class DatabaseManager:
    """Manages PostgreSQL database connections and operations"""
    
    def __init__(self, database_url: str):
        self.database_url = database_url
        self.pool = None
        self._init_pool()
    
    def _init_pool(self):
        """Initialize connection pool"""
        try:
            # Parse database URL
            parsed = urlparse(self.database_url)
            db_config = {
                'host': parsed.hostname,
                'port': parsed.port or 5432,
                'database': parsed.path[1:],  # Remove leading '/'
                'user': parsed.username,
                'password': parsed.password,
            }
            
            self.pool = ThreadedConnectionPool(
                minconn=1,
                maxconn=10,
                **db_config
            )
            # Database pool initialized silently
        except Exception as e:
            logger.error(f"[ERROR] Failed to initialize database pool: {e}")
            raise
    
    def get_connection(self):
        """Get a connection from the pool"""
        return self.pool.getconn()
    
    def return_connection(self, conn):
        """Return a connection to the pool"""
        self.pool.putconn(conn)
    
    def find_device_by_device_id(self, device_id: str) -> Optional[Dict]:
        """Find device by deviceId"""
        conn = self.get_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    "SELECT id, \"deviceId\", \"roomId\", \"connectionStatus\", \"ipAddress\", \"testMode\" FROM devices WHERE \"deviceId\" = %s",
                    (device_id,)
                )
                result = cur.fetchone()
                if result:
                    logger.debug(f"[DB] Found device {device_id} in database")
                else:
                    logger.debug(f"[DB] Device {device_id} not found in database")
                return result
        except Exception as e:
            logger.error(f"[DB] Error finding device {device_id}: {e}", exc_info=True)
            return None
        finally:
            self.return_connection(conn)
    
    def auto_create_device(self, device_id: str, ip_address: str = None) -> Optional[Dict]:
        """Auto-create device when it connects via MQTT (NO ports, NO room assignment)"""
        conn = self.get_connection()
        try:
            logger.info(f"[DEVICE_CREATE] Auto-creating device with IMEI/DeviceID: {device_id}")
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Create device WITHOUT room assignment and WITHOUT ports
                # Room assignment will be done via admin panel
                # Ports (beds/toilets) are pre-seeded and will be assigned to this device via admin panel
                logger.info(f"[DEVICE_CREATE] Creating device {device_id} (NO room, NO ports - admin will assign)")
                
                cur.execute("""
                    INSERT INTO devices (id, "deviceId", "roomId", "totalPorts", status, "connectionStatus", 
                                       "mqttTopicPrefix", "firmwareVersion", "ipAddress", "testMode", "createdAt", "updatedAt")
                    VALUES (gen_random_uuid(), %s, NULL, 6, 'ACTIVE', 'ONLINE', 'ah/2/NCS', 'V1.4.2', %s, false, NOW(), NOW())
                    RETURNING id, "deviceId", "roomId", "connectionStatus", "ipAddress", "testMode"
                """, (device_id, ip_address))
                
                device = cur.fetchone()
                logger.info(f"[DEVICE_CREATE] Device {device_id} created successfully with DB ID: {device['id']}")
                logger.info(f"[DEVICE_CREATE] ⚠️  NO PORTS CREATED - Beds/toilets are pre-seeded, admin will assign them to this device")
                logger.info(f"[DEVICE_CREATE] ⚠️  NO ROOM ASSIGNED - Admin will assign device to room via Devices Dashboard")
                
                conn.commit()
                return device
                
        except Exception as e:
            logger.error(f"[DEVICE_CREATE] Error auto-creating device {device_id}: {e}", exc_info=True)
            conn.rollback()
            return None
        finally:
            self.return_connection(conn)
    
    
    def update_device_status(
        self,
        device_id: str,
        connection_status: str,
        ip_address: Optional[str] = None,
        ntp_synced: bool = False,
        test_mode: bool = False
    ):
        """Update device connection status, IP, and test mode"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE devices 
                    SET "connectionStatus" = %s,
                        "lastSeenAt" = CASE WHEN %s = 'ONLINE' THEN NOW() ELSE "lastSeenAt" END,
                        "lastConnectedAt" = CASE WHEN %s = 'ONLINE' THEN NOW() ELSE "lastConnectedAt" END,
                        "lastDisconnectedAt" = CASE WHEN %s = 'OFFLINE' THEN NOW() ELSE "lastDisconnectedAt" END,
                        "ipAddress" = COALESCE(%s, "ipAddress"),
                        "testMode" = %s,
                        "timeSyncedAt" = CASE WHEN %s THEN NOW() ELSE "timeSyncedAt" END,
                        "updatedAt" = NOW()
                    WHERE "deviceId" = %s
                    """,
                    (connection_status, connection_status, connection_status, connection_status, ip_address, test_mode, ntp_synced, device_id)
                )
                rows_affected = cur.rowcount
                conn.commit()
                if rows_affected > 0:
                    logger.debug(f"[DB] Updated device {device_id} status: connection={connection_status}, IP={ip_address}, NTP={ntp_synced}, testMode={test_mode}")
                else:
                    logger.warning(f"[DB] No device found to update for deviceId: {device_id}")
        except Exception as e:
            logger.error(f"[DB] Error updating device status for {device_id}: {e}", exc_info=True)
            conn.rollback()
        finally:
            self.return_connection(conn)
    
    def create_heartbeat_record(
        self,
        device_db_id: str,
        connection_status: str,
        ip_address: Optional[str],
        ntp_synced: bool,
        test_mode: bool,
        metadata: Dict
    ):
        """Create device heartbeat record"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO device_heartbeats 
                    (id, "deviceId", "connectionStatus", "wifiConnected", "mqttConnected", 
                     "ntpSynced", "apModeActive", "ipAddress", "testMode", "mqttTopic", "receivedAt", "metadata")
                    VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), %s)
                    """,
                    (
                        device_db_id,
                        connection_status,
                        True,  # If receiving status, WiFi is connected
                        True,  # If receiving status, MQTT is connected
                        ntp_synced,
                        False,
                        ip_address,
                        test_mode,
                        metadata.get('topic', ''),
                        json.dumps(metadata)
                    )
                )
                conn.commit()
        except Exception as e:
            logger.error(f"[ERROR] Error creating heartbeat record: {e}")
            conn.rollback()
        finally:
            self.return_connection(conn)
    
    def find_port_by_device_and_unit(self, device_db_id: str, unit_num: int) -> Optional[Dict]:
        """Find device port by device ID and unit number"""
        conn = self.get_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT id, "portId", "portType", "deviceId", "portNumber"
                    FROM device_ports
                    WHERE "deviceId" = %s AND "portNumber" = %s
                    """,
                    (device_db_id, unit_num)
                )
                return cur.fetchone()
        except Exception as e:
            logger.error(f"[ERROR] Error finding port: {e}")
            return None
        finally:
            self.return_connection(conn)
    
    def update_port_state(
        self,
        port_db_id: str,
        port_type: str,
        is_call_active: bool,
        last_state_change: datetime
    ):
        """Update device port state - only updates portType and updatedAt since port state is tracked via CallEvent"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                # Only update portType and updatedAt - port state (isCallActive, relayActivated, lastStateChange) 
                # is tracked through CallEvent table, not directly on device_ports
                cur.execute(
                    """
                    UPDATE device_ports
                    SET "portType" = %s,
                        "updatedAt" = NOW()
                    WHERE id = %s
                    """,
                    (port_type, port_db_id)
                )
                conn.commit()
        except Exception as e:
            logger.error(f"[ERROR] Error updating port state: {e}")
            conn.rollback()
        finally:
            self.return_connection(conn)
    
    def create_or_update_call_event(
        self,
        port_db_id: str,  # port UUID (device_ports.id), not portId string
        device_db_id: str,
        room_id: str,
        station_id: str,
        event_type: str,
        priority: str,
        shift: str,
        timestamp: datetime,
        was_offline: bool = False
    ) -> Optional[str]:
        """Create or update call event, returns event ID"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                if event_type == 'CALL':
                    # Check for existing pending call
                    cur.execute(
                        """
                        SELECT id FROM call_events
                        WHERE "portId" = %s AND "eventType" = 'CALL' 
                        AND status IN ('PENDING', 'IN_PROGRESS')
                        ORDER BY timestamp DESC LIMIT 1
                        """,
                        (port_db_id,)
                    )
                    existing = cur.fetchone()
                    
                    if existing:
                        return existing[0]
                    
                    # Create new call event
                    cur.execute(
                        """
                        INSERT INTO call_events
                        (id, "eventType", "portId", "deviceId", "roomId", "stationId", 
                         shift, priority, status, timestamp, "wasOffline", "syncStatus", "syncedAt", "createdAt", "updatedAt")
                        VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, 'PENDING', %s, %s, 'SYNCED', NOW(), NOW(), NOW())
                        RETURNING id
                        """,
                        (event_type, port_db_id, device_db_id, room_id, station_id, shift, priority, timestamp, was_offline)
                    )
                    event_id = cur.fetchone()[0]
                    conn.commit()
                    return event_id
                
                elif event_type == 'RESET':
                    # Find pending call to reset
                    cur.execute(
                        """
                        SELECT id, timestamp FROM call_events
                        WHERE "portId" = %s AND "eventType" = 'CALL' 
                        AND status IN ('PENDING', 'IN_PROGRESS')
                        ORDER BY timestamp DESC LIMIT 1
                        """,
                        (port_db_id,)
                    )
                    pending_call = cur.fetchone()
                    
                    if pending_call:
                        call_id, call_timestamp = pending_call
                        response_time = int((timestamp - call_timestamp).total_seconds())
                        
                        cur.execute(
                            """
                            UPDATE call_events
                            SET status = 'RESOLVED',
                                "responseTimeSeconds" = %s,
                                "resetAt" = %s,
                                "updatedAt" = NOW()
                            WHERE id = %s
                            """,
                            (response_time, timestamp, call_id)
                        )
                        conn.commit()
                        return call_id
                
                return None
        except Exception as e:
            logger.error(f"[ERROR] Error creating/updating call event: {e}")
            conn.rollback()
            return None
        finally:
            self.return_connection(conn)
    
    def get_device_room_station(self, device_db_id: str) -> Optional[Tuple[str, str]]:
        """Get room ID and station ID for a device"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT r.id, r."stationId"
                    FROM rooms r
                    INNER JOIN devices d ON d."roomId" = r.id
                    WHERE d.id = %s
                    """,
                    (device_db_id,)
                )
                result = cur.fetchone()
                return result if result else None
        except Exception as e:
            logger.error(f"[ERROR] Error getting device room/station: {e}")
            return None
        finally:
            self.return_connection(conn)


class HTTPFallbackService:
    """Handles HTTP data sync when device reconnects after being offline.
    
    Flow:
    1. Device goes offline (WiFi disconnected)
    2. Device stores events locally in LittleFS (CSV files per unit)
    3. Device reconnects (WiFi back up, sends heartbeat)
    4. This service fetches ALL stored data from device's web interface
    5. Processes ALL entries chronologically to create proper CALL/RESET events
    """
    
    def __init__(self, db_manager: DatabaseManager):
        self.db = db_manager
        self.syncing_devices: set = set()  # Track devices currently being synced
        self.last_synced_timestamps: Dict[str, Dict[int, int]] = {}  # Track last synced timestamp per device/unit
    
    def fetch_unit_data(self, device_ip: str, unit_id: int) -> Optional[list]:
        """Fetch unit data from device via HTTP
        
        Device endpoint: http://<DeviceIP>/unit?id=X
        Returns CSV data: timestamp,status (e.g., "1708500000,1" for Call)
        """
        url = f"http://{device_ip}/unit?id={unit_id}"
        try:
            response = requests.get(url, timeout=HTTP_REQUEST_TIMEOUT_SECONDS)
            response.raise_for_status()
            
            # Parse CSV data
            lines = response.text.strip().split('\n')
            parsed = []
            for line in lines:
                line = line.strip()
                if not line:
                    continue
                parts = line.split(',')
                if len(parts) >= 2:
                    try:
                        timestamp = int(parts[0])
                        status = int(parts[1])
                        parsed.append({'timestamp': timestamp, 'status': status})
                    except ValueError:
                        continue
            
            # Sort by timestamp to ensure chronological processing
            parsed.sort(key=lambda x: x['timestamp'])
            return parsed if parsed else None
        except requests.exceptions.Timeout:
            logger.warning(f"[HTTP_SYNC] Timeout fetching unit {unit_id} from {device_ip}")
            return None
        except requests.exceptions.ConnectionError:
            logger.warning(f"[HTTP_SYNC] Connection error fetching unit {unit_id} from {device_ip}")
            return None
        except Exception as e:
            logger.error(f"[HTTP_SYNC] Error fetching unit {unit_id} from {device_ip}: {e}")
            return None
    
    def process_single_event(self, device_id: str, device_db_id: str, unit_id: int, entry: Dict, port: Dict):
        """Process a single event entry and create/update call event"""
        is_active = entry['status'] == 1
        # Convert UTC Unix timestamp to naive UTC datetime
        event_timestamp = datetime.utcfromtimestamp(entry['timestamp'])
        
        # Update port state
        port_type = port['portType']
        self.db.update_port_state(
            port['id'],
            port_type,
            is_active,
            event_timestamp
        )
        
        # Get room and station
        room_station = self.db.get_device_room_station(device_db_id)
        if not room_station:
            logger.warning(f"[HTTP_SYNC] Device {device_id} has no room assigned - skipping event")
            return None
        
        room_id, station_id = room_station
        
        # Determine priority and shift based on event timestamp
        priority = 'HIGH' if port_type == 'TOILET' else 'NORMAL'
        
        # Calculate shift based on event timestamp (not current time)
        event_hour = event_timestamp.hour
        event_minute = event_timestamp.minute
        time_in_minutes = event_hour * 60 + event_minute
        
        morning_start = 8 * 60 + 30  # 08:30
        evening_start = 14 * 60 + 30  # 14:30
        night_start = 20 * 60 + 30  # 20:30
        
        if morning_start <= time_in_minutes < evening_start:
            shift = 'MORNING'
        elif evening_start <= time_in_minutes < night_start:
            shift = 'EVENING'
        else:
            shift = 'NIGHT'
        
        # Create or update event
        event_type = 'CALL' if is_active else 'RESET'
        event_id = self.db.create_or_update_call_event(
            port['id'],
            device_db_id,
            room_id,
            station_id,
            event_type,
            priority,
            shift,
            event_timestamp,
            was_offline=True
        )
        
        return event_id
    
    def sync_device_data(self, device_id: str, device_ip: str):
        """Sync ALL stored data from device when it comes back online.
        
        This is called when device reconnects after being offline.
        Fetches all CSV data from device and processes entries that haven't been synced yet.
        """
        if device_id in self.syncing_devices:
            logger.debug(f"[HTTP_SYNC] Device {device_id} sync already in progress")
            return
        
        self.syncing_devices.add(device_id)
        logger.info(f"[HTTP_SYNC] ===== Starting data sync for device {device_id} at {device_ip} =====")
        
        try:
            device = self.db.find_device_by_device_id(device_id)
            if not device:
                logger.warning(f"[HTTP_SYNC] Device {device_id} not found in database")
                return
            
            # Check if device is in Test Mode
            if device.get('testMode') is True:
                logger.info(f"[HTTP_SYNC] Device {device_id} is in TEST MODE - skipping data sync")
                return
            
            # Initialize last synced timestamps for this device if not exists
            if device_id not in self.last_synced_timestamps:
                self.last_synced_timestamps[device_id] = {}
            
            total_events_synced = 0
            total_calls_created = 0
            total_resets_processed = 0
            
            # Fetch and process all units (1-6)
            for unit_id in range(1, 7):
                port = self.db.find_port_by_device_and_unit(device['id'], unit_id)
                if not port:
                    logger.debug(f"[HTTP_SYNC] No port found for device {device_id} unit {unit_id}")
                    continue
                
                logger.info(f"[HTTP_SYNC] Fetching unit {unit_id} data from device {device_id}...")
                data = self.fetch_unit_data(device_ip, unit_id)
                
                if not data or len(data) == 0:
                    logger.debug(f"[HTTP_SYNC] No data for unit {unit_id}")
                    continue
                
                # Get last synced timestamp for this unit
                last_synced_ts = self.last_synced_timestamps[device_id].get(unit_id, 0)
                
                # Filter to only new events (after last synced timestamp)
                new_events = [e for e in data if e['timestamp'] > last_synced_ts]
                
                if not new_events:
                    logger.debug(f"[HTTP_SYNC] No new events for unit {unit_id} (last synced: {last_synced_ts})")
                    continue
                
                logger.info(f"[HTTP_SYNC] Processing {len(new_events)} new events for unit {unit_id} (from device storage)")
                
                # Process each event in chronological order
                for entry in new_events:
                    event_type = 'CALL' if entry['status'] == 1 else 'RESET'
                    event_ts = datetime.utcfromtimestamp(entry['timestamp'])
                    
                    logger.info(f"[HTTP_SYNC] Processing {event_type} at {event_ts} for unit {unit_id} (FROM DEVICE STORAGE)")
                    
                    event_id = self.process_single_event(
                        device_id, device['id'], unit_id, entry, port
                    )
                    
                    if event_id:
                        total_events_synced += 1
                        if entry['status'] == 1:
                            total_calls_created += 1
                        else:
                            total_resets_processed += 1
                    
                    # Update last synced timestamp
                    self.last_synced_timestamps[device_id][unit_id] = entry['timestamp']
                
                # Small delay between units to avoid overwhelming the device
                time.sleep(0.2)
            
            logger.info(f"[HTTP_SYNC] ===== Sync complete for device {device_id} =====")
            logger.info(f"[HTTP_SYNC] Total events synced: {total_events_synced} (Calls: {total_calls_created}, Resets: {total_resets_processed})")
            
        except Exception as e:
            logger.error(f"[HTTP_SYNC] Error syncing device {device_id}: {e}", exc_info=True)
        finally:
            self.syncing_devices.discard(device_id)
    
    def start_fallback(self, device_id: str, device_ip: str):
        """Called when device goes offline - just mark it, don't try to fetch (WiFi is down)"""
        logger.info(f"[HTTP_SYNC] Device {device_id} went offline - will sync data when it reconnects")
        # Don't start periodic fetching - device has no WiFi, HTTP won't work
        # Data will be synced when device comes back online via sync_device_data()
    
    def stop_fallback(self, device_id: str):
        """Called when device comes back online - trigger data sync"""
        # This is now handled by sync_on_reconnect in HeartbeatMonitor
        logger.debug(f"[HTTP_SYNC] Device {device_id} fallback stopped")


class HeartbeatMonitor:
    """Monitors device heartbeats and detects timeouts"""
    
    def __init__(self, db_manager: DatabaseManager, http_fallback: HTTPFallbackService):
        self.db = db_manager
        self.http_fallback = http_fallback
        self.device_heartbeats: Dict[str, DeviceHeartbeat] = {}
        self.monitoring = False
        self.monitor_thread = None
    
    def record_heartbeat(self, device_id: str, ip_address: Optional[str] = None):
        """Record heartbeat for a device"""
        now = datetime.now()
        
        if device_id in self.device_heartbeats:
            heartbeat = self.device_heartbeats[device_id]
            was_offline = not heartbeat.is_online
            heartbeat.last_status_time = now
            heartbeat.is_online = True
            if ip_address:
                heartbeat.ip_address = ip_address
            
            # If device just came back online, sync stored data
            if was_offline and ip_address:
                logger.info(f"[HEARTBEAT] Device {device_id} came back ONLINE at {ip_address}")
                logger.info(f"[HEARTBEAT] Triggering HTTP data sync to retrieve stored events from device...")
                # Run sync in background thread to not block heartbeat processing
                sync_thread = threading.Thread(
                    target=self.http_fallback.sync_device_data,
                    args=(device_id, ip_address),
                    daemon=True
                )
                sync_thread.start()
            elif was_offline:
                logger.info(f"[HEARTBEAT] Device {device_id} came back ONLINE (no IP for sync)")
        else:
            self.device_heartbeats[device_id] = DeviceHeartbeat(
                device_id=device_id,
                last_status_time=now,
                is_online=True,
                ip_address=ip_address
            )
    
    def start_monitoring(self):
        """Start monitoring thread"""
        if self.monitoring:
            return
        
        self.monitoring = True
        
        def monitor_loop():
            while self.monitoring:
                self._check_heartbeats()
                time.sleep(2)  # Check every 2 seconds
        
        self.monitor_thread = threading.Thread(target=monitor_loop, daemon=True)
        self.monitor_thread.start()
        # Heartbeat monitor started silently
    
    def stop_monitoring(self):
        """Stop monitoring"""
        self.monitoring = False
        if self.monitor_thread:
            self.monitor_thread.join(timeout=1)
        # Heartbeat monitor stopped silently
    
    def _check_heartbeats(self):
        """Check all device heartbeats for timeouts"""
        now = datetime.now()
        timeout_delta = timedelta(seconds=HEARTBEAT_TIMEOUT_SECONDS)
        
        for device_id, heartbeat in list(self.device_heartbeats.items()):
            if not heartbeat.is_online:
                continue
            
            time_since_last = now - heartbeat.last_status_time
            
            if time_since_last > timeout_delta:
                # Device timeout detected
                heartbeat.is_online = False
                logger.warning(f"[HEARTBEAT] Device {device_id} offline (no heartbeat for {time_since_last.total_seconds():.0f}s)")
                self.db.update_device_status(device_id, 'OFFLINE', heartbeat.ip_address, False)
                
                # Start HTTP fallback if IP is available
                if heartbeat.ip_address:
                    logger.info(f"[HEARTBEAT] Starting HTTP fallback for device {device_id} at IP {heartbeat.ip_address}")
                    self.http_fallback.start_fallback(device_id, heartbeat.ip_address)
                else:
                    logger.warning(f"[HEARTBEAT] Device {device_id} has no IP address, skipping HTTP fallback")


class MQTTIngestionService:
    """Main MQTT ingestion service"""
    
    def __init__(self):
        if not DATABASE_URL:
            raise ValueError("DATABASE_URL environment variable is required")
        
        self.db = DatabaseManager(DATABASE_URL)
        self.http_fallback = HTTPFallbackService(self.db)
        self.heartbeat_monitor = HeartbeatMonitor(self.db, self.http_fallback)
        
        # MQTT client
        self.client = mqtt.Client(client_id=f"ncs-ingestion-{int(time.time())}")
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.on_disconnect = self._on_disconnect
    
    def _on_connect(self, client, userdata, flags, rc):
        """MQTT connection callback"""
        if rc == 0:
            logger.info(f"[MQTT] Connected to MQTT broker at {LOCAL_BROKER_URL}:{LOCAL_BROKER_PORT}")
            # Subscribe to topics
            logger.info(f"[MQTT] Subscribing to status topic pattern: {STATUS_TOPIC_PATTERN}")
            status_result = client.subscribe(STATUS_TOPIC_PATTERN)
            if status_result[0] == mqtt.MQTT_ERR_SUCCESS:
                logger.info(f"[MQTT] Successfully subscribed to status topics (QoS: {status_result[1]})")
            else:
                logger.error(f"[MQTT] Failed to subscribe to status topics, error code: {status_result[0]}")
            
            logger.info(f"[MQTT] Subscribing to event topic pattern: {EVENT_TOPIC_PATTERN}")
            event_result = client.subscribe(EVENT_TOPIC_PATTERN)
            if event_result[0] == mqtt.MQTT_ERR_SUCCESS:
                logger.info(f"[MQTT] Successfully subscribed to event topics (QoS: {event_result[1]})")
            else:
                logger.error(f"[MQTT] Failed to subscribe to event topics, error code: {event_result[0]}")
        else:
            logger.error(f"[MQTT] Failed to connect to MQTT broker, return code {rc}")
    
    def _on_disconnect(self, client, userdata, rc):
        """MQTT disconnection callback"""
        if rc != 0:
            logger.warning(f"[MQTT] Unexpected disconnection from MQTT broker (return code: {rc})")
        else:
            logger.info(f"[MQTT] Disconnected from MQTT broker")
    
    def _on_message(self, client, userdata, msg):
        """MQTT message callback"""
        try:
            topic = msg.topic
            payload = json.loads(msg.payload.decode('utf-8'))
            timestamp = datetime.now()
            
            logger.debug(f"[MQTT] Received message on topic: {topic}, payload: {payload}")
            
            # Parse topic
            topic_info = self._parse_topic(topic)
            if not topic_info:
                logger.warning(f"[MQTT] Unable to parse topic format or invalid topic: {topic}")
                return

            # Additional safety check for device_id
            device_id = topic_info.get('device_id', '').strip()
            if not device_id:
                logger.warning(f"[MQTT] Empty device ID after parsing topic: {topic} - discarding message")
                return
            
            logger.debug(f"[MQTT] Parsed topic info: {topic_info}")
            
            if topic_info['type'] == 'status':
                self._process_status_message(topic, topic_info, payload, timestamp)
            elif topic_info['type'] == 'event':
                self._process_event_message(topic, topic_info, payload, timestamp)
            else:
                logger.warning(f"[MQTT] Unknown topic type: {topic_info.get('type')} for topic: {topic}")
        
        except json.JSONDecodeError as e:
            logger.error(f"[MQTT] Failed to parse JSON from topic {msg.topic}: {e}, payload: {msg.payload.decode('utf-8', errors='ignore')}")
        except Exception as e:
            logger.error(f"[MQTT] Error processing message from {msg.topic}: {e}", exc_info=True)
    
    def _parse_topic(self, topic: str) -> Optional[Dict]:
        """Parse MQTT topic to extract device ID and type"""
        parts = topic.split('/')
        prefix_parts = MQTT_TOPIC_PREFIX.split('/')
        
        if len(parts) < len(prefix_parts) + 2:
            logger.debug(f"[PARSE] Topic too short: {topic}")
            return None
        
        # Check prefix
        for i, part in enumerate(prefix_parts):
            if parts[i] != part:
                logger.debug(f"[PARSE] Topic prefix mismatch at position {i}: expected '{part}', got '{parts[i]}' in topic: {topic}")
                return None
        
        device_id_index = len(prefix_parts)
        device_id = parts[device_id_index]

        # CRITICAL: Reject empty device IDs
        if not device_id or device_id.strip() == '':
            logger.warning(f"[PARSE] Empty device ID detected in topic: {topic} - skipping")
            return None
        
        # Status topic: .../<DeviceID>/s
        if len(parts) == device_id_index + 2 and parts[device_id_index + 1] == 's':
            logger.debug(f"[PARSE] Parsed status topic: device_id={device_id}")
            return {'type': 'status', 'device_id': device_id}
        
        # Event topic: .../<DeviceID>/<UnitNum>/t
        if len(parts) == device_id_index + 3 and parts[device_id_index + 2] == 't':
            try:
                unit_num = int(parts[device_id_index + 1])
                logger.debug(f"[PARSE] Parsed event topic: device_id={device_id}, unit_num={unit_num}")
                return {'type': 'event', 'device_id': device_id, 'unit_num': unit_num}
            except ValueError:
                logger.warning(f"[PARSE] Invalid unit number '{parts[device_id_index + 1]}' in topic: {topic}")
                return None
        
        logger.debug(f"[PARSE] Unknown topic format: {topic}")
        return None
    
    def _send_timestamp_to_device(self, device_id: str):
        """Send Unix timestamp to device control topic when NTP is not synced"""
        try:
            # Build control topic: ah/2/NCS/<DeviceID>/x
            control_topic = f"{MQTT_TOPIC_PREFIX}/{device_id}/x"
            
            # Get current Unix timestamp
            unix_timestamp = int(time.time())
            
            # Prepare payload
            payload = {"ts": unix_timestamp}
            payload_json = json.dumps(payload)
            
            # Publish to control topic
            result = self.client.publish(control_topic, payload_json, qos=0)
            
            if result.rc == mqtt.MQTT_ERR_SUCCESS:
                logger.info(f"[NTP_SYNC] Sent Unix timestamp {unix_timestamp} to device {device_id} control topic: {control_topic}")
            else:
                logger.error(f"[NTP_SYNC] Failed to send timestamp to device {device_id}, MQTT error code: {result.rc}")
        except Exception as e:
            logger.error(f"[NTP_SYNC] Error sending timestamp to device {device_id}: {e}", exc_info=True)
    
    def _process_status_message(self, topic: str, topic_info: Dict, data: Dict, timestamp: datetime):
        """Process status/heartbeat message"""
        device_id = topic_info['device_id']
        
        logger.debug(f"[STATUS] Received status message from device {device_id} on topic {topic}")
        
        # Find device
        device = self.db.find_device_by_device_id(device_id)
        if not device:
            # Auto-create device for testing (if enabled)
            if ENABLE_AUTO_DEVICE_CREATION:
                logger.info(f"[STATUS] Device {device_id} not found in database, attempting auto-creation...")
                ip_address = data.get('ip', None)
                device = self.db.auto_create_device(device_id, ip_address)
                if not device:
                    logger.warning(f"[STATUS] Failed to auto-create device {device_id}, skipping status processing")
                    return
            else:
                logger.warning(f"[STATUS] Received message from unknown device {device_id} and auto-creation is DISABLED. Skipping.")
                return
        
        # Parse payload: {ip, rs, ab, at, ntp, m}
        ip_address = data.get('ip')
        ntp_value = data.get('ntp')
        ntp_synced = ntp_value == 1
        m_value = data.get('m')
        
        logger.debug(f"[STATUS] Device {device_id} - IP: {ip_address}, NTP: {ntp_value}, Mode: {m_value}")
        
        # Firmware spec: m = 1 -> Active Mode, m = 0 -> Test Mode
        if m_value is None:
            # If "m" not present, assume Active Mode (m=1) to allow data insertion
            # Use False here; DB update will preserve previous value via COALESCE
            test_mode = False
            is_test_mode = False
        else:
            test_mode = (m_value == 0)
            is_test_mode = (m_value == 0)
        
        # Log mode changes for debugging
        if m_value is not None:
            mode_str = "TEST" if test_mode else "ACTIVE"
            logger.info(f"[STATUS] Device {device_id} mode: {mode_str} (m={m_value})")
        
        # Check if device is in Test Mode - skip database insertions
        if is_test_mode:
            logger.info(f"[STATUS] Device {device_id} is in TEST MODE (m=0) - skipping database insertions")
            # Still send NTP timestamp if needed (for device sync)
            if ntp_value == 0:
                logger.info(f"[STATUS] Device {device_id} has NTP=0 (not synced), sending Unix timestamp to control topic")
                self._send_timestamp_to_device(device_id)
            # Still update basic device status (connection, IP, testMode flag) but don't create heartbeat records
            logger.debug(f"[STATUS] Updating device {device_id} basic status only (connection, IP, testMode)")
            self.db.update_device_status(device_id, 'ONLINE', ip_address, ntp_synced, test_mode)
            # Record heartbeat for monitoring (connection tracking) but don't insert to database
            self.heartbeat_monitor.record_heartbeat(device_id, ip_address)
            logger.debug(f"[STATUS] Status processed for device {device_id} (TEST MODE - no data inserted)")
            return
        
        # Active Mode (m=1) - proceed with normal database operations
        logger.debug(f"[STATUS] Device {device_id} is in ACTIVE MODE (m=1) - processing data normally")
        
        # Check if NTP is not synced (ntp = 0) and send Unix timestamp
        if ntp_value == 0:
            logger.info(f"[STATUS] Device {device_id} has NTP=0 (not synced), sending Unix timestamp to control topic")
            self._send_timestamp_to_device(device_id)
        elif ntp_value == 1:
            logger.debug(f"[STATUS] Device {device_id} has NTP=1 (synced)")
        
        # Update device status with test mode
        logger.debug(f"[STATUS] Updating device {device_id} status in database")
        self.db.update_device_status(device_id, 'ONLINE', ip_address, ntp_synced, test_mode)
        
        # Record heartbeat
        self.heartbeat_monitor.record_heartbeat(device_id, ip_address)
        
        # Create heartbeat record with test mode (only in Active Mode)
        metadata = {
            'topic': topic,
            'relayStatus': data.get('rs'),
            'activeBedsCount': data.get('ab'),
            'activeToiletsCount': data.get('at'),
            'testMode': test_mode,
            **data
        }
        self.db.create_heartbeat_record(
            device['id'],
            'ONLINE',
            ip_address,
            ntp_synced,
            test_mode,
            metadata
        )
        
        logger.debug(f"[STATUS] Status update processed and inserted into database for device {device_id}")
    
    def _process_event_message(self, topic: str, topic_info: Dict, data: Dict, timestamp: datetime):
        """Process unit event message (CALL/RESET)"""
        device_id = topic_info['device_id']
        unit_num = topic_info['unit_num']
        
        logger.debug(f"[EVENT] Received event message from device {device_id}, unit {unit_num} on topic {topic}")
        
        # Find device
        device = self.db.find_device_by_device_id(device_id)
        if not device:
            # Auto-create device for testing (if enabled)
            if ENABLE_AUTO_DEVICE_CREATION:
                logger.info(f"[EVENT] Device {device_id} not found in database, attempting auto-creation...")
                device = self.db.auto_create_device(device_id)
                if not device:
                    logger.warning(f"[EVENT] Failed to auto-create device {device_id}, skipping event processing")
                    return
            else:
                logger.warning(f"[EVENT] Received event from unknown device {device_id} and auto-creation is DISABLED. Skipping.")
                return
        
        # Check if device is in Test Mode - skip all event processing and database operations
        if device.get('testMode') is True:
            logger.info(f"[EVENT] Device {device_id} is in TEST MODE (testMode=true) - skipping all event data processing and database insertions")
            return
        
        # Find port
        port = self.db.find_port_by_device_and_unit(device['id'], unit_num)
        if not port:
            logger.warning(f"[EVENT] Port not found for device {device_id}, unit {unit_num}. Attempting AUTO-CREATION...")
            # Auto-create missing port and link to the same room as the device
            port_id = f"{device_id}-U{unit_num}-{int(time.time())}"
            port_type = 'TOILET' if unit_num == 6 else 'BED'
            
            # Use device's room if available
            room_id = device.get('roomId')
            
            # Insert missing port into DB
            conn = self.db.get_connection()
            try:
                with conn.cursor(cursor_factory=RealDictCursor) as cur:
                    cur.execute(
                        "INSERT INTO device_ports (id, \"deviceId\", \"roomId\", \"portNumber\", \"portId\", \"portType\", \"displayName\", \"isActive\", \"createdAt\", \"updatedAt\") "
                        "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW()) RETURNING *",
                        (str(uuid.uuid4()), device['id'], room_id, unit_num, port_id, port_type, f"Auto Unit {unit_num}", True)
                    )
                    port = cur.fetchone()
                    conn.commit()
                    logger.info(f"[EVENT] Successfully auto-created missing port {unit_num} for device {device_id}")
            except Exception as e:
                conn.rollback()
                logger.error(f"[EVENT] Failed to auto-create port: {e}")
                return
            finally:
                self.db.return_connection(conn)

        if not port:
            logger.warning(f"[EVENT] Port could not be found or created for device {device_id}, unit {unit_num}")
            return
        
        logger.debug(f"[EVENT] Found port {port.get('portId')} for device {device_id}, unit {unit_num}")
        
        # Parse payload: {lt, s, t}
        # Note: 't' is Unix timestamp in UTC from hardware
        location_type = data.get('lt', 'b')
        status = data.get('s', 0)
        unix_timestamp = data.get('t', timestamp.timestamp())
        # Convert UTC Unix timestamp to naive UTC datetime
        # Using utcfromtimestamp() gives naive datetime in UTC (no timezone info)
        # PostgreSQL TIMESTAMP WITHOUT TIME ZONE will store this as-is
        event_timestamp = datetime.utcfromtimestamp(unix_timestamp)
        
        port_type = 'TOILET' if location_type == 't' else 'BED'
        is_active = status == 1
        event_type = 'CALL' if is_active else 'RESET'
        
        logger.info(f"[EVENT] Device {device_id}, Unit {unit_num} ({port_type}): {event_type} at {event_timestamp} (ACTIVE MODE)")
        
        # Update port state (only in Active Mode)
        logger.debug(f"[EVENT] Updating port state for device {device_id}, unit {unit_num}")
        self.db.update_port_state(
            port['id'],
            port_type,
            is_active,
            event_timestamp
        )
        
        # Get room and station (device may not have room assigned yet)
        room_station = self.db.get_device_room_station(device['id'])
        if not room_station:
            logger.warning(f"[EVENT] Device {device_id} has no room assigned - cannot create event. Please assign device to a room via admin panel.")
            return
        
        room_id, station_id = room_station
        
        # Determine priority and shift
        priority = 'HIGH' if port_type == 'TOILET' else 'NORMAL'
        shift = self._get_current_shift()
        
        logger.debug(f"[EVENT] Creating/updating call event: type={event_type}, priority={priority}, shift={shift}")
        
        # Create or update event
        event_id = self.db.create_or_update_call_event(
            port['id'],  # Use port UUID (device_ports.id), not portId string
            device['id'],
            room_id,
            station_id,
            event_type,
            priority,
            shift,
            event_timestamp,
            was_offline=False
        )
        
        if event_id:
            logger.info(f"[EVENT] Event {event_type} processed successfully for device {device_id}, unit {unit_num}, event ID: {event_id}")
        else:
            logger.warning(f"[EVENT] Failed to create/update event for device {device_id}, unit {unit_num}")
    
    def _get_current_shift(self) -> str:
        """Get current shift based on time"""
        now = datetime.now()
        hour = now.hour
        minute = now.minute
        time_in_minutes = hour * 60 + minute
        
        morning_start = 8 * 60 + 30  # 08:30
        evening_start = 14 * 60 + 30  # 14:30
        night_start = 20 * 60 + 30  # 20:30
        
        if morning_start <= time_in_minutes < evening_start:
            return 'MORNING'
        elif evening_start <= time_in_minutes < night_start:
            return 'EVENING'
        else:
            return 'NIGHT'
    
    def start(self):
        """Start the ingestion service"""
        logger.info("=" * 60)
        logger.info("Starting MQTT Ingestion Service...")
        logger.info(f"[CONFIG] Database URL: {DATABASE_URL.split('@')[1] if '@' in DATABASE_URL else 'configured'}")
        logger.info(f"[CONFIG] MQTT Broker: {LOCAL_BROKER_URL}:{LOCAL_BROKER_PORT}")
        logger.info(f"[CONFIG] Topic Prefix: {MQTT_TOPIC_PREFIX}")
        logger.info(f"[CONFIG] Heartbeat Timeout: {HEARTBEAT_TIMEOUT_SECONDS}s")
        logger.info(f"[CONFIG] Auto Device Creation: {'ENABLED' if ENABLE_AUTO_DEVICE_CREATION else 'DISABLED'}")
        logger.info("=" * 60)
        
        # Start heartbeat monitor
        logger.info("[MONITOR] Starting heartbeat monitor...")
        self.heartbeat_monitor.start_monitoring()
        
        # Connect to MQTT broker
        try:
            logger.info(f"[MQTT] Connecting to MQTT broker at {LOCAL_BROKER_URL}:{LOCAL_BROKER_PORT}...")
            self.client.connect(LOCAL_BROKER_URL, LOCAL_BROKER_PORT, 60)
            self.client.loop_start()
            logger.info("[SYSTEM] MQTT Ingestion Service started successfully")
        except Exception as e:
            logger.error(f"[SYSTEM] Failed to start ingestion service: {e}", exc_info=True)
            raise
    
    def stop(self):
        """Stop the ingestion service"""
        logger.info("[SYSTEM] Stopping MQTT Ingestion Service...")
        logger.info("[MONITOR] Stopping heartbeat monitor...")
        self.heartbeat_monitor.stop_monitoring()
        logger.info("[MQTT] Disconnecting from MQTT broker...")
        self.client.loop_stop()
        self.client.disconnect()
        logger.info("[SYSTEM] MQTT Ingestion Service stopped")


def disable_quick_edit():
    """
    Disables QuickEdit mode in Windows CMD to prevent the script from 
    getting stuck when the user clicks on the terminal window.
    """
    if os.name == 'nt':
        try:
            kernel32 = ctypes.windll.kernel32
            # STD_INPUT_HANDLE = -10
            h_stdin = kernel32.GetStdHandle(-10)
            mode = ctypes.c_uint()
            kernel32.GetConsoleMode(h_stdin, ctypes.byref(mode))
            # ENABLE_QUICK_EDIT_MODE = 0x0040
            # Clear the QuickEdit bit
            mode.value &= ~0x0040
            # ENABLE_EXTENDED_FLAGS = 0x0080 (necessary to make QuickEdit change stick)
            mode.value |= 0x0080
            kernel32.SetConsoleMode(h_stdin, mode)
            print("[INFO] Windows QuickEdit mode disabled to prevent terminal freezing.")
        except Exception as e:
            print(f"[WARN] Failed to disable QuickEdit mode: {e}")


def main():
    """Main entry point"""
    try:
        logger.info("="*80)
        logger.info("INGESTION SCRIPT STARTUP")
        logger.info("="*80)
        
        # Validate environment variables
        logger.info("[STARTUP] Checking environment variables...")
        if not DATABASE_URL:
            raise ValueError("❌ DATABASE_URL environment variable is required!")
        logger.info(f"[STARTUP] ✅ DATABASE_URL configured")
        logger.info(f"[STARTUP] ✅ MQTT Broker: {LOCAL_BROKER_URL}:{LOCAL_BROKER_PORT}")
        logger.info(f"[STARTUP] ✅ MQTT Topic Prefix: {MQTT_TOPIC_PREFIX}")
        
        # Validate dependencies
        logger.info("[STARTUP] Checking dependencies...")
        try:
            import paho.mqtt.client
            logger.info(f"[STARTUP] ✅ paho-mqtt available")
        except ImportError as e:
            raise ImportError(f"❌ paho-mqtt not installed: {e}")
        
        try:
            import psycopg2
            logger.info(f"[STARTUP] ✅ psycopg2 available")
        except ImportError as e:
            raise ImportError(f"❌ psycopg2 not installed: {e}")
        
        logger.info("[STARTUP] All checks passed - starting service...")
        logger.info("="*80)
        
        service = MQTTIngestionService()
        service.start()
        
        # Keep running
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            logger.info("\nReceived interrupt signal")
        finally:
            service.stop()
    
    except Exception as e:
        logger.error(f"[ERROR] Fatal error during startup: {e}")
        logger.error(f"[ERROR] Traceback:", exc_info=True)
        # Write error to stderr for Windows service debugging
        import traceback
        traceback.print_exc(file=sys.stderr)
        raise


if __name__ == '__main__':
    # Disable QuickEdit on Windows to prevent freezing
    disable_quick_edit()
    main()
