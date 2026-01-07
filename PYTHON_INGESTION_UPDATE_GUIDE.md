# Python Ingestion Script Updates for Test Mode Support

## Changes Required

The following updates add support for the "m" field (test mode) in the ingestion script.

---

### 1. Update `update_device_status` method (Line ~180-212)

**Location:** `DatabaseManager` class

**Changes:**

- Extract "m" field from status data
- Convert 0/1 to boolean
- Update Device.testMode field

**Updated Code:**

```python
def update_device_status(self, device_id: str, connection_status: str, ip_address: Optional[str], ntp_synced: bool, test_mode: bool = False):
    """Update device connection status and sync info"""
    conn = self.get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE devices
                SET \"connectionStatus\" = %s,
                    \"lastSeenAt\" = CASE WHEN %s = 'ONLINE' THEN NOW() ELSE \"lastSeenAt\" END,
                    \"ipAddress\" = COALESCE(%s, \"ipAddress\"),
                    \"testMode\" = %s,
                    \"timeSyncedAt\" = CASE WHEN %s THEN NOW() ELSE \"timeSyncedAt\" END,
                    \"updatedAt\" = NOW()
                WHERE \"deviceId\" = %s
                """,
                (connection_status, connection_status, ip_address, test_mode, ntp_synced, device_id)
            )
            conn.commit()
    except Exception as e:
        logger.error(f"[ERROR] Error updating device status for {device_id}: {e}")
        conn.rollback()
    finally:
        self.return_connection(conn)
```

---

### 2. Update `create_heartbeat_record` method (Line ~214-250)

**Location:** `DatabaseManager` class

**Changes:**

- Add testMode parameter
- Store testMode in DeviceHeartbeat table

**Updated Code:**

```python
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
                (id, \"deviceId\", \"connectionStatus\", \"wifiConnected\", \"mqttConnected\",
                 \"ntpSynced\", \"apModeActive\", \"ipAddress\", \"testMode\", \"mqttTopic\", \"receivedAt\", \"metadata\")
                VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), %s)
                """,
                (
                    device_db_id,
                    connection_status,
                    True,  # If receiving status, WiFi is connected
                    True,  # If receiving status, MQTT is connected
                    ntp_synced,
                    False,  # AP mode
                    ip_address,
                    test_mode,  # NEW: Test mode field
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
```

---

### 3. Update `_process_status_message` method (Line ~719-755)

**Location:** `MQTTIngester` class

**Changes:**

- Extract "m" field from data
- Convert 0/1 to boolean (0=test/false, 1=active/true)
- Pass testMode to update methods

**Updated Code:**

```python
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
    test_mode_value = data.get('m', 0)  # NEW: Extract "m" field (default 0=test)
    test_mode = test_mode_value == 1  # NEW: Convert to boolean (0=test/false, 1=active/true)

    # Log test mode changes for debugging
    if 'm' in data:
        mode_str = "ACTIVE" if test_mode else "TEST"
        logger.debug(f"Device {device_id} test mode: {mode_str} (m={test_mode_value})")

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
        'testMode': test_mode,  # NEW: Include in metadata
        **data
    }
    self.db.create_heartbeat_record(
        device['id'],
        'ONLINE',
        ip_address,
        ntp_synced,
        test_mode,  # NEW: Pass test mode
        metadata
    )
```

---

### 4. Update `auto_create_device` method (Line ~126-170)

**Location:** `DatabaseManager` class

**Changes:**

- Set testMode=false by default for auto-created devices

**Updated Code:**

```python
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
            conn.commit()
            logger.info(f"✅ Auto-created device {device_id} in room {room['roomNumber']} with testMode=false")
            return device
    except Exception as e:
        logger.error(f"Error auto-creating device {device_id}: {e}")
        conn.rollback()
        return None
    finally:
        self.return_connection(conn)
```

---

## Summary of Changes

1. ✅ Added `testMode` parameter to `update_device_status()`
2. ✅ Added `testMode` parameter to `create_heartbeat_record()`
3. ✅ Extract "m" field in `_process_status_message()`
4. ✅ Convert 0/1 to boolean (0=test/false, 1=active/true)
5. ✅ Store testMode in Device table
6. ✅ Store testMode in DeviceHeartbeat table
7. ✅ Default testMode to false for auto-created devices
8. ✅ Log test mode changes for debugging

---

## Testing

After applying these changes:

1. Run dummy devices with "m" field
2. Verify ingestion logs show test mode updates
3. Check database:
   ```sql
   SELECT "deviceId", "testMode" FROM devices;
   SELECT "deviceId", "testMode", "receivedAt" FROM device_heartbeats ORDER BY "receivedAt" DESC LIMIT 10;
   ```
4. Test control command from DeviceControlPanel
5. Verify mode changes in real-time

---

## File Location

`ingestion-script/ingestion.py`

---

**Status:** READY TO IMPLEMENT  
**Estimated Changes:** ~50 lines across 4 methods
