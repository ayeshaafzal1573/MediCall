# Dummy Device Simulator

Python script that simulates 10 NCS devices publishing MQTT messages to the local broker for testing the ingestion script.

## Features

- ✅ Simulates 10 devices (ABCDEFG1 to ABCDEFG10)
- ✅ Publishes status/heartbeat messages every 5 seconds
- ✅ Simulates random CALL/RESET events
- ✅ Each device has 6 units (Units 1-4: Beds, Units 5-6: Toilets)
- ✅ Matches NCS_V1.4.1 firmware specification exactly

## Installation

```bash
pip install -r requirements-dummy.txt
```

## Usage

```bash
python dummy-devices.py
```

The script will:
1. Connect to local MQTT broker (localhost:1883)
2. Create 10 dummy devices
3. Start publishing status and event messages
4. Run until you press Ctrl+C

## Device Configuration

- **Device IDs**: ABCDEFG1, ABCDEFG2, ..., ABCDEFG10
- **IP Addresses**: 192.168.1.101 to 192.168.1.110
- **Status Topic**: `ah/2/NCS/<DeviceID>/s`
- **Event Topic**: `ah/2/NCS/<DeviceID>/<UnitNum>/t`

## Message Formats

### Status Message (every 5 seconds)
```json
{
  "ip": "192.168.1.101",
  "rs": 1,    // Relay Status (1=ON, 0=OFF)
  "ab": 2,    // Active Beds Count
  "at": 1,    // Active Toilets Count
  "ntp": 1    // NTP Sync Status (1=synced, 0=not synced)
}
```

### Event Message (CALL/RESET)
```json
{
  "lt": "b",           // Location Type: "b" (Bed) or "t" (Toilet)
  "s": 1,              // Status: 1 (Call Active), 0 (Reset)
  "t": 1708500000      // Unix Timestamp
}
```

## Behavior

- **Status Messages**: Published every 5 seconds (heartbeat)
- **Event Generation**: Random events with 10% probability per check interval
- **Call Duration**: Active calls are automatically reset after 5-30 seconds
- **Unit Types**: 
  - Units 1-4: Beds (type "b")
  - Units 5-6: Toilets (type "t")

## Testing with Ingestion Script

1. Start MQTT broker (Mosquitto)
2. Start ingestion script: `cd ingestion-script && python ingestion.py`
3. Start dummy devices: `python dummy-devices.py`
4. Watch the ingestion script process the messages

## Output Example

```
✅ Connected to MQTT broker
🔧 Creating 10 dummy devices...
✅ Created 10 devices
🚀 Starting all devices...
✅ Device ABCDEFG1 started (IP: 192.168.1.101)
✅ Device ABCDEFG2 started (IP: 192.168.1.102)
...
📊 [ABCDEFG1] Status: IP=192.168.1.101, RS=0, Beds=0, Toilets=0
📝 [ABCDEFG1] Unit 1 (B): CALL at 1708500000
📊 [ABCDEFG1] Status: IP=192.168.1.101, RS=1, Beds=1, Toilets=0
📝 [ABCDEFG1] Unit 1 (B): RESET at 1708500100
```

## Notes

- The script runs indefinitely until interrupted (Ctrl+C)
- All devices run in parallel using threading
- Events are simulated randomly to create realistic test data
- IP addresses are automatically assigned (192.168.1.101-110)

