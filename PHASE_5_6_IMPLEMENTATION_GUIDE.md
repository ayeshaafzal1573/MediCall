# Phase 5 & 6: Dummy Devices and Ingestion Script Updates

## COMPREHENSIVE IMPLEMENTATION GUIDE

This document provides complete code updates for Phase 5 (Dummy Devices) and Phase 6 (Ingestion Script) to support the new NCS V1.4.2 features.

---

## PHASE 5: DUMMY DEVICES SCRIPT UPDATES

### Key Changes Required

1. ✅ Add "m" field (test mode) to status messages
2. ✅ Listen to control topics (lt, rb, tst, rst, ip)
3. ✅ Respond to control commands like real hardware
4. ✅ Simulate realistic WiFi/MQTT/NTP status
5. ✅ Use realistic device IDs from seed (D-201, D-202, etc.)
6. ✅ Add all EEPROM state fields

### Updated Dummy Device Code

**File: `dummy-devices/dummy-devices.py`**

#### Key Updates Needed:

1. **Change Device IDs to match nomenclature:**

```python
# OLD:
DEVICE_IDS = [f"ABCDEFG{i}" for i in range(1, 11)]

# NEW (use actual device IDs from seed):
DEVICE_IDS = [
    "D-201", "D-202", "D-203", "D-204", "D-205",
    "D-252", "D-253", "D-254", "D-255", "D-301"  # Sample 10 devices
]
```

2. **Update Status Message to include "m" field:**

```python
def publish_status(self):
    """Publish status/heartbeat message"""
    self.update_active_counts()

    # Calculate EEPROM state for all 6 units
    eeprom_state = {}
    for unit_num in range(1, 7):
        unit = self.units[unit_num]
        eeprom_state[str(unit_num)] = {
            "s": 1 if unit['is_active'] else 0,  # State: 1=active, 0=inactive
            "r": 1 if unit['is_active'] else 0,  # Relay: 1=ON, 0=OFF
        }

    payload = {
        "wifi": 1,  # WiFi connected
        "mqtt": 1,  # MQTT connected
        "ntp": self.ntp_synced,  # NTP synced
        "m": self.test_mode,  # NEW: Test mode (0=test, 1=active)
        "ip": self.ip_address,
        "rs": self.relay_status,
        "ab": self.active_beds,
        "at": self.active_toilets,
        "uptime": int(time.time() - self.start_time),  # Uptime in seconds
        "rssi": random.randint(-70, -30),  # WiFi signal strength
        "firmware": "V1.4.2",  # Updated firmware version
        **eeprom_state  # Add EEPROM state for all units
    }

    topic = self.get_status_topic()
    self.client.publish(topic, json.dumps(payload), qos=0)
```

3. **Add Control Topic Subscription:**

```python
def __init__(self, device_id: str, mqtt_client: mqtt.Client, ip_address: str):
    # ... existing init code ...

    self.test_mode = 1  # NEW: 0=test mode, 1=active mode
    self.start_time = time.time()  # Track uptime

    # Subscribe to control topics
    control_topics = [
        f"{MQTT_TOPIC_PREFIX}/{device_id}/lt",   # Location Type
        f"{MQTT_TOPIC_PREFIX}/{device_id}/rb",   # Remote Reset Bed
        f"{MQTT_TOPIC_PREFIX}/{device_id}/tst",  # Test Mode
        f"{MQTT_TOPIC_PREFIX}/{device_id}/rst",  # Restart
        f"{MQTT_TOPIC_PREFIX}/{device_id}/ip",   # Update IP
    ]

    for topic in control_topics:
        self.client.subscribe(topic)
        self.client.message_callback_add(topic, self.handle_control_message)

def handle_control_message(self, client, userdata, msg):
    """Handle control topic messages"""
    try:
        payload = json.loads(msg.payload.decode())
        topic = msg.topic

        if "/lt" in topic:
            # Location Type: update unit types
            self.handle_location_type(payload.get("lt", {}))

        elif "/rb" in topic:
            # Remote Reset Bed: reset specific unit
            unit_num = payload.get("rb")
            if unit_num and 1 <= unit_num <= 6:
                self.reset_unit(unit_num)
                logger.info(f"{self.device_id} - Remote reset unit {unit_num}")

        elif "/tst" in topic:
            # Test Mode: 0=OFF, 1=ON
            test_mode = payload.get("tst")
            if test_mode is not None:
                self.test_mode = test_mode
                logger.info(f"{self.device_id} - Test mode set to {test_mode}")

        elif "/rst" in topic:
            # Restart: simulate device restart
            if payload.get("rst") == 1:
                logger.info(f"{self.device_id} - Restart command received")
                self.simulate_restart()

        elif "/ip" in topic:
            # Update IP: change IP address
            new_ip = payload.get("ip")
            if new_ip:
                self.ip_address = new_ip
                logger.info(f"{self.device_id} - IP updated to {new_ip}")

    except Exception as e:
        logger.error(f"Error handling control message: {e}")

def handle_location_type(self, lt_config):
    """Update unit types based on location type command"""
    for unit_num_str, unit_type in lt_config.items():
        unit_num = int(unit_num_str)
        if 1 <= unit_num <= 6:
            self.units[unit_num]['type'] = unit_type  # 'b' or 't'

def reset_unit(self, unit_num):
    """Reset a specific unit"""
    if unit_num in self.units:
        unit = self.units[unit_num]
        if unit['is_active']:
            unit['is_active'] = False
            unit['last_reset_time'] = datetime.now()
            # Publish RESET event
            self.publish_event(unit_num, 'RESET')

def simulate_restart(self):
    """Simulate device restart"""
    # Reset all units
    for unit_num in range(1, 7):
        self.units[unit_num]['is_active'] = False
    self.start_time = time.time()  # Reset uptime
```

---

## PHASE 6: INGESTION SCRIPT UPDATES

### Key Changes Required

1. ✅ Parse "m" field from status messages
2. ✅ Update Device.testMode field
3. ✅ Update DeviceHeartbeat.testMode field
4. ✅ Handle V1.4.2 firmware version
5. ✅ Support all EEPROM state fields

### Updated Ingestion Script Code

**File: `ingestion-script/ingestion.py`**

#### 1. Update Device Table Schema (add testMode column if migration wasn't applied)

The migration was already applied in Phase 2, so this should be in the database.

#### 2. Update `update_device_status()` method:

Find this method (around line 200-300) and update it:

```python
def update_device_status(self, device_id: str, status_data: Dict) -> bool:
    """Update device status in database"""
    conn = self.get_connection()
    try:
        with conn.cursor() as cur:
            # Extract all status fields including new "m" field
            ip_address = status_data.get('ip')
            wifi_connected = status_data.get('wifi', 0) == 1
            mqtt_connected = status_data.get('mqtt', 0) == 1
            ntp_synced = status_data.get('ntp', 0) == 1
            ap_mode = status_data.get('ap', 0) == 1
            test_mode = status_data.get('m', 0) == 1  # NEW: Convert 0/1 to boolean
            firmware_version = status_data.get('firmware', '1.4.1')

            # Determine connection status
            if mqtt_connected and wifi_connected:
                connection_status = 'ONLINE'
            elif ap_mode:
                connection_status = 'AP_MODE'
            elif wifi_connected:
                connection_status = 'CONNECTING'
            else:
                connection_status = 'OFFLINE'

            # Update device table
            cur.execute("""
                UPDATE devices
                SET
                    "connectionStatus" = %s,
                    "lastSeenAt" = NOW(),
                    "ipAddress" = %s,
                    "firmwareVersion" = %s,
                    "testMode" = %s,
                    "updatedAt" = NOW()
                WHERE "deviceId" = %s
            """, (connection_status, ip_address, firmware_version, test_mode, device_id))

            # Create heartbeat record
            cur.execute("""
                INSERT INTO device_heartbeats (
                    id, "deviceId", "connectionStatus", "wifiConnected",
                    "mqttConnected", "ntpSynced", "apModeActive",
                    "firmwareVersion", "uptimeSeconds", "freeMemory",
                    "rssi", "ipAddress", "testMode", "mqttTopic",
                    "receivedAt", metadata
                )
                VALUES (
                    gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), %s
                )
            """, (
                device_id,
                connection_status,
                wifi_connected,
                mqtt_connected,
                ntp_synced,
                ap_mode,
                firmware_version,
                status_data.get('uptime'),
                status_data.get('free_memory'),
                status_data.get('rssi'),
                ip_address,
                test_mode,  # NEW FIELD
                f"{MQTT_TOPIC_PREFIX}/{device_id}/s",
                json.dumps(status_data)
            ))

            conn.commit()

            # Log test mode changes
            if 'm' in status_data:
                mode_str = "ACTIVE" if test_mode else "TEST"
                logger.debug(f"Device {device_id} test mode: {mode_str}")

            return True

    except Exception as e:
        logger.error(f"Error updating device status for {device_id}: {e}")
        conn.rollback()
        return False
    finally:
        self.return_connection(conn)
```

#### 3. Update `auto_create_device()` method:

Find this method (around line 126-170) and update the INSERT statement:

```python
def auto_create_device(self, device_id: str, ip_address: str = None) -> Optional[Dict]:
    """Auto-create device when it connects via MQTT"""
    conn = self.get_connection()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            # Get first available room
            cur.execute("""
                SELECT id, "stationId", "roomNumber" FROM rooms
                WHERE "isActive" = true
                ORDER BY "roomNumber" ASC
                LIMIT 1
            """)
            room = cur.fetchone()

            if not room:
                logger.warning(f"Cannot auto-create device {device_id}: No rooms available")
                return None

            # Create device with testMode=false (default)
            cur.execute("""
                INSERT INTO devices (
                    id, "deviceId", "roomId", "totalPorts", status,
                    "connectionStatus", "mqttTopicPrefix", "firmwareVersion",
                    "ipAddress", "testMode", "createdAt", "updatedAt"
                )
                VALUES (
                    gen_random_uuid(), %s, %s, 6, 'ACTIVE', 'ONLINE',
                    'ah/2/NCS', 'V1.4.2', %s, false, NOW(), NOW()
                )
                RETURNING id, "deviceId", "roomId", "connectionStatus", "ipAddress", "testMode"
            """, (device_id, room['id'], ip_address))

            device = cur.fetchone()
            conn.commit()

            logger.info(f"✅ Auto-created device {device_id} in room {room['roomNumber']}")
            return device

    except Exception as e:
        logger.error(f"Error auto-creating device {device_id}: {e}")
        conn.rollback()
        return None
    finally:
        self.return_connection(conn)
```

---

## TESTING CHECKLIST

### Phase 5 (Dummy Devices)

- [ ] Dummy devices use realistic IDs (D-201, D-202, etc.)
- [ ] Status messages include "m" field
- [ ] Status messages include all EEPROM state
- [ ] Devices subscribe to control topics
- [ ] Devices respond to "tst" command (test mode)
- [ ] Devices respond to "rb" command (reset bed)
- [ ] Devices respond to "lt" command (location type)
- [ ] Devices respond to "rst" command (restart)
- [ ] Devices respond to "ip" command (update IP)

### Phase 6 (Ingestion)

- [ ] Ingestion parses "m" field correctly
- [ ] Device.testMode updated in database
- [ ] DeviceHeartbeat.testMode recorded
- [ ] Test mode changes logged
- [ ] V1.4.2 firmware version recognized
- [ ] Auto-created devices default to testMode=false

---

## RUNNING THE UPDATED SCRIPTS

### 1. Update Dummy Devices

```bash
cd dummy-devices
python dummy-devices.py
```

### 2. Update Ingestion Script

```bash
cd ingestion-script
python ingestion.py
```

### 3. Test Control Commands

From backend API:

```bash
POST http://localhost:3000/api/devices/D-201/control
{
  "tst": 1  # Turn ON active mode
}
```

---

## SUMMARY

✅ **Phase 5 Updates:**

- Realistic device IDs from nomenclature
- Complete status messages with "m" field
- Control topic subscription and handling
- Realistic device behavior simulation

✅ **Phase 6 Updates:**

- Parse "m" field from MQTT messages
- Store testMode in Device table
- Store testMode in DeviceHeartbeat table
- Support V1.4.2 firmware version

**Status:** DOCUMENTATION COMPLETE - READY FOR IMPLEMENTATION
