#!/usr/bin/env python3
"""
Nurse Calling System - Independent MQTT Ingestion Script
Connects to local MQTT broker, subscribes to device topics, and inserts data into PostgreSQL database.
Includes HTTP fallback mechanism when MQTT connection is lost.
"""

import os
import json
import time
import threading
import logging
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
import sys

# Create handlers with UTF-8 encoding
file_handler = logging.FileHandler('ingestion.log', encoding='utf-8')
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
LOCAL_BROKER_URL = os.getenv('Local_Broker_URL', 'localhost')
LOCAL_BROKER_PORT = int(os.getenv('Local_Broker_PORT', '1883'))
HEARTBEAT_TIMEOUT_SECONDS = 10
HTTP_FALLBACK_INTERVAL_SECONDS = 10
HTTP_REQUEST_TIMEOUT_SECONDS = 5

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
                    "SELECT id, \"deviceId\", \"roomId\", \"connectionStatus\", \"ipAddress\" FROM devices WHERE \"deviceId\" = %s",
                    (device_id,)
                )
                return cur.fetchone()
        except Exception as e:
            logger.error(f"Error finding device {device_id}: {e}")
            return None
        finally:
            self.return_connection(conn)
    
    def auto_create_device(self, device_id: str, ip_address: str = None) -> Optional[Dict]:
        """Auto-create device when it connects via MQTT (devices are independent)"""
        conn = self.get_connection()
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                # Get first available room (device must have a room - can be reassigned later via admin)
                cur.execute("""
                    SELECT id, "stationId", "roomNumber" FROM rooms 
                    WHERE "isActive" = true 
                    ORDER BY "roomNumber" ASC 
                    LIMIT 1
                """)
                room = cur.fetchone()
                
                if not room:
                    # If no rooms exist, device cannot be created (roomId is required in schema)
                    logger.warning(f"Cannot auto-create device {device_id}: No rooms available. Please run seed script first.")
                    return None
                
                # Create device (assigned to first available room - can be reassigned later via admin panel)
                cur.execute("""
                    INSERT INTO devices (id, "deviceId", "roomId", "totalPorts", status, "connectionStatus", 
                                       "mqttTopicPrefix", "firmwareVersion", "ipAddress", "testMode", "createdAt", "updatedAt")
                    VALUES (gen_random_uuid(), %s, %s, 6, 'ACTIVE', 'ONLINE', 'ah/2/NCS', 'V1.4.2', %s, false, NOW(), NOW())
                    RETURNING id, "deviceId", "roomId", "connectionStatus", "ipAddress", "testMode"
                """, (device_id, room['id'], ip_address))
                
                device = cur.fetchone()
                
                # Create 6 ports for the device
                # portId format: B-{roomNumber}-{portNumber} or T-{roomNumber}-{portNumber}
                room_number = room['roomNumber']
                for port_num in range(1, 7):
                    # Default: Units 1-4 are Beds, Units 5-6 are Toilets
                    port_type = 'TOILET' if port_num in [5, 6] else 'BED'
                    port_id = f"{'T' if port_type == 'TOILET' else 'B'}-{room_number}-{port_num}"
                    
                    cur.execute("""
                        INSERT INTO device_ports (id, "deviceId", "portNumber", "portId", "portType", 
                                                 "mqttTopic", "isActive", "createdAt", "updatedAt")
                        VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, true, NOW(), NOW())
                        ON CONFLICT DO NOTHING
                    """, (device['id'], port_num, port_id, port_type, 
                          f"ah/2/NCS/{device_id}/{port_num}/t"))
                
                conn.commit()
                # Device auto-created silently
                return device
                
        except Exception as e:
            logger.error(f"Error auto-creating device {device_id}: {e}")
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
                conn.commit()
        except Exception as e:
            logger.error(f"[ERROR] Error updating device status for {device_id}: {e}")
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
        """Update device port state"""
        conn = self.get_connection()
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE device_ports
                    SET "portType" = %s,
                        "isCallActive" = %s,
                        "relayActivated" = %s,
                        "lastStateChange" = %s,
                        "updatedAt" = NOW()
                    WHERE id = %s
                    """,
                    (port_type, is_call_active, is_call_active, last_state_change, port_db_id)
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
    """Handles HTTP fallback when MQTT connection is lost"""
    
    def __init__(self, db_manager: DatabaseManager):
        self.db = db_manager
        self.active_fallbacks: Dict[str, threading.Timer] = {}
    
    def fetch_unit_data(self, device_ip: str, unit_id: int) -> Optional[list]:
        """Fetch unit data from device via HTTP"""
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
                if len(parts) == 2:
                    try:
                        timestamp = int(parts[0])
                        status = int(parts[1])
                        parsed.append({'timestamp': timestamp, 'status': status})
                    except ValueError:
                        continue
            
            return parsed if parsed else None
        except Exception as e:
            # HTTP fetch failed silently
            return None
    
    def process_unit_data(self, device_id: str, unit_id: int, entry: Dict):
        """Process unit data and create/update events"""
        device = self.db.find_device_by_device_id(device_id)
        if not device:
            return
        
        port = self.db.find_port_by_device_and_unit(device['id'], unit_id)
        if not port:
            # Port not found silently
            return
        
        is_active = entry['status'] == 1
        # Convert UTC Unix timestamp to naive UTC datetime
        # Using utcfromtimestamp() gives naive datetime in UTC (no timezone info)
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
        room_station = self.db.get_device_room_station(device['id'])
        if not room_station:
            return
        
        room_id, station_id = room_station
        
        # Determine priority and shift
        priority = 'HIGH' if port_type == 'TOILET' else 'NORMAL'
        shift = self._get_current_shift()
        
        # Create or update event
        event_type = 'CALL' if is_active else 'RESET'
        self.db.create_or_update_call_event(
            port['id'],  # Use port UUID (device_ports.id), not portId string
            device['id'],
            room_id,
            station_id,
            event_type,
            priority,
            shift,
            event_timestamp,
            was_offline=True
        )
    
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
    
    def start_fallback(self, device_id: str, device_ip: str):
        """Start periodic HTTP fallback for a device"""
        if device_id in self.active_fallbacks:
            return  # Already active
        
        def fetch_and_process():
            if device_id not in self.active_fallbacks:
                return
            
            device = self.db.find_device_by_device_id(device_id)
            if not device or device['connectionStatus'] != 'OFFLINE':
                self.stop_fallback(device_id)
                return
            
            # HTTP fallback fetching silently
            
            # Fetch all units (1-6)
            for unit_id in range(1, 7):
                data = self.fetch_unit_data(device_ip, unit_id)
                if data and len(data) > 0:
                    # Process latest entry
                    latest = data[-1]
                    self.process_unit_data(device_id, unit_id, latest)
                time.sleep(0.2)  # Small delay between requests
            
            # Schedule next fetch
            timer = threading.Timer(HTTP_FALLBACK_INTERVAL_SECONDS, fetch_and_process)
            timer.daemon = True
            self.active_fallbacks[device_id] = timer
            timer.start()
        
        # Start immediately
        fetch_and_process()
        # HTTP fallback started silently
    
    def stop_fallback(self, device_id: str):
        """Stop HTTP fallback for a device"""
        if device_id in self.active_fallbacks:
            self.active_fallbacks[device_id].cancel()
            del self.active_fallbacks[device_id]
            # HTTP fallback stopped silently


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
            
            # If device just came back online, stop HTTP fallback
            if was_offline:
                self.http_fallback.stop_fallback(device_id)
                logger.info(f"Device {device_id} came back online")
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
                self.db.update_device_status(device_id, 'OFFLINE', heartbeat.ip_address, False)
                logger.warning(f"Device {device_id} offline (no heartbeat for {time_since_last.total_seconds():.0f}s)")
                
                # Start HTTP fallback if IP is available
                if heartbeat.ip_address:
                    self.http_fallback.start_fallback(device_id, heartbeat.ip_address)
                else:
                    pass  # Device has no IP, skipping HTTP fallback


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
            logger.info("Connected to MQTT broker")
            # Subscribe to topics
            client.subscribe(STATUS_TOPIC_PATTERN)
            client.subscribe(EVENT_TOPIC_PATTERN)
        else:
            logger.error(f"[ERROR] Failed to connect to MQTT broker, return code {rc}")
    
    def _on_disconnect(self, client, userdata, rc):
        """MQTT disconnection callback"""
        logger.warning(f"Disconnected from MQTT broker")
    
    def _on_message(self, client, userdata, msg):
        """MQTT message callback"""
        try:
            topic = msg.topic
            payload = json.loads(msg.payload.decode('utf-8'))
            timestamp = datetime.now()
            
            # Parse topic
            topic_info = self._parse_topic(topic)
            if not topic_info:
                return
            
            if topic_info['type'] == 'status':
                self._process_status_message(topic, topic_info, payload, timestamp)
            elif topic_info['type'] == 'event':
                self._process_event_message(topic, topic_info, payload, timestamp)
        
        except json.JSONDecodeError as e:
            logger.error(f"[ERROR] Failed to parse JSON from topic {msg.topic}: {e}")
        except Exception as e:
            logger.error(f"[ERROR] Error processing message from {msg.topic}: {e}")
    
    def _parse_topic(self, topic: str) -> Optional[Dict]:
        """Parse MQTT topic to extract device ID and type"""
        parts = topic.split('/')
        prefix_parts = MQTT_TOPIC_PREFIX.split('/')
        
        if len(parts) < len(prefix_parts) + 2:
            return None
        
        # Check prefix
        for i, part in enumerate(prefix_parts):
            if parts[i] != part:
                return None
        
        device_id_index = len(prefix_parts)
        device_id = parts[device_id_index]
        
        # Status topic: .../<DeviceID>/s
        if len(parts) == device_id_index + 2 and parts[device_id_index + 1] == 's':
            return {'type': 'status', 'device_id': device_id}
        
        # Event topic: .../<DeviceID>/<UnitNum>/t
        if len(parts) == device_id_index + 3 and parts[device_id_index + 2] == 't':
            try:
                unit_num = int(parts[device_id_index + 1])
                return {'type': 'event', 'device_id': device_id, 'unit_num': unit_num}
            except ValueError:
                return None
        
        return None
    
    def _process_status_message(self, topic: str, topic_info: Dict, data: Dict, timestamp: datetime):
        """Process status/heartbeat message"""
        device_id = topic_info['device_id']
        
        # Find device
        device = self.db.find_device_by_device_id(device_id)
        if not device:
            # Auto-create device for testing (dummy devices)
            ip_address = data.get('ip', None)
            device = self.db.auto_create_device(device_id, ip_address)
            if not device:
                return
        
        # Parse payload: {ip, rs, ab, at, ntp, m}
        ip_address = data.get('ip')
        ntp_synced = data.get('ntp') == 1
        m_value = data.get('m')
        # Firmware spec: m = 1 -> Active Mode, m = 0 -> Test Mode
        if m_value is None:
            # If "m" not present, keep existing testMode flag (don't override)
            # Use False here; DB update will preserve previous value via COALESCE
            test_mode = False
        else:
            test_mode = (m_value == 0)
        
        # Log mode changes for debugging
        if m_value is not None:
            mode_str = "TEST" if test_mode else "ACTIVE"
            logger.debug(f"Device {device_id} mode: {mode_str} (m={m_value})")
        
        # Update device status with test mode
        self.db.update_device_status(device_id, 'ONLINE', ip_address, ntp_synced, test_mode)
        
        # Record heartbeat
        self.heartbeat_monitor.record_heartbeat(device_id, ip_address)
        
        # Create heartbeat record with test mode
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
        
        # Status update processed silently
    
    def _process_event_message(self, topic: str, topic_info: Dict, data: Dict, timestamp: datetime):
        """Process unit event message (CALL/RESET)"""
        device_id = topic_info['device_id']
        unit_num = topic_info['unit_num']
        
        # Find device
        device = self.db.find_device_by_device_id(device_id)
        if not device:
            # Auto-create device for testing (dummy devices)
            device = self.db.auto_create_device(device_id)
            if not device:
                return
        
        # Find port
        port = self.db.find_port_by_device_and_unit(device['id'], unit_num)
        if not port:
            return
        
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
        
        # Update port state
        self.db.update_port_state(
            port['id'],
            port_type,
            is_active,
            event_timestamp
        )
        
        # Get room and station
        room_station = self.db.get_device_room_station(device['id'])
        if not room_station:
            return
        
        room_id, station_id = room_station
        
        # Determine priority and shift
        priority = 'HIGH' if port_type == 'TOILET' else 'NORMAL'
        shift = self._get_current_shift()
        
        # Create or update event
        self.db.create_or_update_call_event(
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
        
        # Event processed silently
    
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
        logger.info("Starting MQTT Ingestion Service...")
        
        # Start heartbeat monitor
        self.heartbeat_monitor.start_monitoring()
        
        # Connect to MQTT broker
        try:
            self.client.connect(LOCAL_BROKER_URL, LOCAL_BROKER_PORT, 60)
            self.client.loop_start()
            logger.info("Ingestion service started")
        except Exception as e:
            logger.error(f"[ERROR] Failed to start ingestion service: {e}")
            raise
    
    def stop(self):
        """Stop the ingestion service"""
        logger.info("Stopping MQTT Ingestion Service...")
        self.client.loop_stop()
        self.client.disconnect()
        self.heartbeat_monitor.stop_monitoring()
        logger.info("Ingestion service stopped")


def main():
    """Main entry point"""
    try:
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
        logger.error(f"[ERROR] Fatal error: {e}")
        raise


if __name__ == '__main__':
    main()

