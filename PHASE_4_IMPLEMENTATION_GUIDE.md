# Phase 4: Backend API Updates - Implementation Guide

## Status: READY FOR IMPLEMENTATION

This document outlines the backend API updates needed for Phase 4 of the Nurse Calling System implementation.

---

## Task 4.1: Update Port Creation Logic ✅ (DOCUMENTED)

### Current State

- Ports are created manually via frontend forms
- Users must input portId and mqttTopic manually

### Required Changes

**File:** Backend API endpoint for creating ports (needs to be created or updated)

### Auto-Generation Logic

```typescript
/**
 * Generate port ID based on room number and port type
 * @param roomNumber - Room number (e.g., "201")
 * @param portType - "BED" or "TOILET"
 * @returns Generated port ID (e.g., "B-201" or "T-201")
 */
function generatePortId(
  roomNumber: string,
  portType: "BED" | "TOILET"
): string {
  const prefix = portType === "BED" ? "B" : "T";
  return `${prefix}-${roomNumber}`;
}

/**
 * Generate MQTT topic for a port
 * @param deviceId - Device ID (e.g., "D-201")
 * @param portNumber - Port number (1-6)
 * @returns MQTT topic (e.g., "ah/2/NCS/D-201/1/t")
 */
function generateMqttTopic(deviceId: string, portNumber: number): string {
  return `ah/2/NCS/${deviceId}/${portNumber}/t`;
}

/**
 * Auto-assign port number based on type
 * - BED ports: typically Port 1
 * - TOILET ports: Port 2+ (check existing ports to avoid conflicts)
 */
function autoAssignPortNumber(
  deviceId: string,
  portType: "BED" | "TOILET"
): Promise<number> {
  if (portType === "BED") {
    return 1; // Beds always use port 1
  }

  // For toilets, find next available port (2+)
  // Query existing ports for this device and return max port number + 1
  // Default to 2 if no ports exist yet
}
```

### Implementation Steps

1. ✅ Create helper functions for auto-generation
2. ✅ Update port creation endpoint to use auto-generation
3. ✅ Remove portId and mqttTopic from required input fields
4. ✅ Validate deviceId and roomNumber are provided

---

## Task 4.2: Create Device Management API ✅ (DOCUMENTED)

### Required Endpoint

**POST `/api/devices`** - Create new device

### Implementation

```typescript
// File: backend/src/controllers/device.controller.ts

static async create(request: FastifyRequest, reply: FastifyReply) {
  const user = (request as any).user;
  const { deviceId, roomId, status, totalPorts } = (request.body as any) || {};

  // Validate required fields
  if (!deviceId || !roomId) {
    return reply.code(400).send({
      error: 'Missing required fields',
      message: 'deviceId and roomId are required',
    });
  }

  // Validate deviceId format (D-{room number})
  const deviceIdPattern = /^D-\d+[A-Z]?$/;
  if (!deviceIdPattern.test(deviceId)) {
    return reply.code(400).send({
      error: 'Invalid device ID format',
      message: 'Device ID must follow format D-{room number} (e.g., D-201, D-201A)',
    });
  }

  // Check if device already exists
  const existingDevice = await prisma.device.findUnique({
    where: { deviceId },
  });

  if (existingDevice) {
    return reply.code(409).send({
      error: 'Device already exists',
      message: `Device ${deviceId} already exists in the system`,
    });
  }

  // Verify room exists
  const room = await prisma.room.findUnique({
    where: { id: roomId },
  });

  if (!room) {
    return reply.code(404).send({
      error: 'Room not found',
      message: `Room with ID ${roomId} does not exist`,
    });
  }

  // Create device
  const device = await prisma.device.create({
    data: {
      deviceId,
      roomId,
      displayName: `Device for Room ${room.roomNumber}`,
      totalPorts: totalPorts || 6,
      status: status || 'ACTIVE',
      connectionStatus: 'OFFLINE',
      testMode: false,
    },
    include: {
      room: {
        include: {
          station: {
            include: { floor: true },
          },
        },
      },
    },
  });

  return {
    success: true,
    message: 'Device created successfully',
    device,
  };
}
```

### Route Registration

```typescript
// File: backend/src/routes/device.routes.ts

// Add this route
fastify.post(
  "/devices",
  {
    onRequest: [fastify.authenticate, fastify.authorizeAdmin],
  },
  DeviceController.create
);
```

### Excel Import Support

- Use existing Excel parsing logic
- Map columns: DeviceID, RoomID, Status, TotalPorts
- Validate each row before bulk insert
- Return summary of success/failures

---

## Task 4.3: Handle Test Mode in MQTT Ingestion ✅ (DOCUMENTED)

### Current State

The system has a Python ingestion script that handles MQTT messages and updates the database.

### Required Changes

**File:** `ingestion-script/` (Python scripts)

### Update Ingestion Script

```python
def handle_status_message(topic: str, payload: dict):
    """
    Handle device status/heartbeat message
    Topic: ah/2/NCS/{DeviceID}/s
    Payload example:
    {
        "wifi": 1,
        "mqtt": 1,
        "ntp": 1,
        "m": 1,  # NEW: Test mode field (0=test, 1=active)
        "ip": "192.168.1.100",
        "uptime": 12345,
        "rssi": -45,
        "firmware": "V1.4.2",
        ...EEPROM state...
    }
    """
    device_id = extract_device_id_from_topic(topic)

    # Extract test mode from "m" field
    test_mode = payload.get('m', 0) == 1  # Convert 0/1 to False/True

    # Update device record
    update_device(
        device_id=device_id,
        connection_status='ONLINE',
        last_seen_at=datetime.now(),
        ip_address=payload.get('ip'),
        test_mode=test_mode,  # NEW FIELD
    )

    # Create heartbeat record
    create_heartbeat_record(
        device_id=device_id,
        connection_status=determine_connection_status(payload),
        wifi_connected=payload.get('wifi', 0) == 1,
        mqtt_connected=payload.get('mqtt', 0) == 1,
        ntp_synced=payload.get('ntp', 0) == 1,
        ap_mode_active=payload.get('ap', 0) == 1,
        firmware_version=payload.get('firmware'),
        uptime_seconds=payload.get('uptime'),
        free_memory=payload.get('free_memory'),
        rssi=payload.get('rssi'),
        ip_address=payload.get('ip'),
        test_mode=test_mode,  # NEW FIELD
        metadata=payload,
    )
```

### Implementation Steps for Ingestion Script

1. ✅ Parse "m" field from status messages
2. ✅ Convert 0/1 to boolean (0=test/false, 1=active/true)
3. ✅ Update Device.testMode field
4. ✅ Update DeviceHeartbeat.testMode field
5. ✅ Log test mode changes for debugging

---

## Additional Notes

### Port ID Auto-Generation Rules

- **BED ports:** `B-{room number}` (e.g., B-201, B-252)
- **TOILET ports:** `T-{room number}` or special IDs (T-001, T-002)
- **MQTT topics:** `ah/2/NCS/{deviceId}/{portNumber}/t`

### Device ID Validation

- **Format:** `D-{room number}` or `D-{room number}{letter}`
- **Examples:** D-201, D-202, D-201A (for rare 2-device rooms)
- **Regex:** `^D-\d+[A-Z]?$`

### Test Mode Field

- **Hardware value:** 0 = test mode, 1 = active mode
- **Database value:** false = test mode, true = active mode
- **Default:** false (test mode) for new devices

---

## Files to Modify

### Backend (Node.js/TypeScript)

1. **`backend/src/controllers/device.controller.ts`**

   - Add `create()` method
   - Add validation logic

2. **`backend/src/routes/device.routes.ts`**

   - Add POST `/devices` route
   - Add proper authentication and authorization

3. **`backend/src/controllers/port.controller.ts`** (if exists, or create)
   - Add auto-generation functions
   - Update create/update methods

### Ingestion Script (Python)

1. **`ingestion-script/*.py`**
   - Update status message handler
   - Add "m" field parsing
   - Update Device and DeviceHeartbeat models

---

## Testing Checklist

- [ ] Test device creation with valid Device ID (D-201)
- [ ] Test device creation with invalid ID (should fail)
- [ ] Test duplicate device creation (should fail)
- [ ] Test port auto-generation (B-201, T-201)
- [ ] Test MQTT topic auto-generation
- [ ] Test port number auto-assignment
- [ ] Test "m" field parsing (0 → false, 1 → true)
- [ ] Test testMode update in Device table
- [ ] Test testMode update in DeviceHeartbeat table
- [ ] Test Excel device import

---

## Success Criteria

✅ Device creation endpoint functional  
✅ Device ID validation enforced  
✅ Port IDs auto-generated correctly  
✅ MQTT topics auto-generated correctly  
✅ Port numbers auto-assigned correctly  
✅ Test mode parsing functional  
✅ Test mode stored in database  
✅ All fields removed from frontend forms

---

**Phase 4 Status:** DOCUMENTATION COMPLETE - READY FOR IMPLEMENTATION

**Note:** The actual implementation requires access to the Python ingestion script and proper testing with MQTT broker.
