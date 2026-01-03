# Nurse Calling System - MQTT Ingestion Script

Independent Python script that connects to the local MQTT broker, subscribes to device topics, and inserts data into the PostgreSQL database. Includes HTTP fallback mechanism when MQTT connection is lost.

## Features

- ✅ **MQTT Integration**: Connects to local MQTT broker and subscribes to device topics
- ✅ **Status Monitoring**: Tracks device heartbeats (status topic every 5s)
- ✅ **Event Processing**: Processes CALL/RESET events from device units
- ✅ **Database Integration**: Inserts data directly into PostgreSQL database
- ✅ **HTTP Fallback**: Automatically fetches data via HTTP when MQTT connection is lost (10s timeout)
- ✅ **Heartbeat Monitoring**: Detects device disconnections and triggers HTTP fallback
- ✅ **Independent Operation**: Runs separately from backend, uses its own configuration

## Prerequisites

- Python 3.8 or higher
- PostgreSQL database (same as backend)
- Local MQTT broker running
- Network access to devices for HTTP fallback

## Installation

1. **Install Python dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

2. **Configure environment variables**:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Update `.env` file**:
   ```env
   DATABASE_URL=postgresql://username:password@localhost:5432/ncs_database
   Local_Broker_URL=localhost
   Local_Broker_PORT=1883
   MQTT_TOPIC_PREFIX=ah/2/NCS
   ```

## Usage

**Run the ingestion script**:
```bash
python ingestion.py
```

The script will:
- Connect to the MQTT broker
- Subscribe to status and event topics
- Process incoming messages
- Insert data into the database
- Monitor device heartbeats
- Automatically use HTTP fallback when devices go offline

**Stop the script**: Press `Ctrl+C`

## MQTT Topics

The script subscribes to:

- **Status Topic**: `ah/2/NCS/+/s` (heartbeat every 5 seconds)
  - Payload: `{ip, rs, ab, at, ntp}`
  
- **Event Topic**: `ah/2/NCS/+/+/t` (unit events)
  - Payload: `{lt, s, t}`

## HTTP Fallback

When a device's status topic stops publishing for 10+ seconds:

1. Device is marked as `OFFLINE` in the database
2. HTTP fallback automatically starts
3. Fetches data from `http://<DeviceIP>/unit?id=X` (units 1-6)
4. Parses CSV data: `timestamp,status`
5. Creates/updates events in the database
6. Continues fetching every 10 seconds until device comes back online

## Logging

Logs are written to:
- **Console**: Real-time output
- **File**: `ingestion.log` (in the same directory)

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `Local_Broker_URL` | MQTT broker hostname/IP | `localhost` |
| `Local_Broker_PORT` | MQTT broker port | `1883` |
| `MQTT_TOPIC_PREFIX` | MQTT topic prefix | `ah/2/NCS` |

### Timeouts

- **Heartbeat Timeout**: 10 seconds (device marked offline if no status for 10s)
- **HTTP Fallback Interval**: 10 seconds (fetch data every 10s while offline)
- **HTTP Request Timeout**: 5 seconds (timeout for HTTP requests)

## Database Schema

The script uses the same database schema as the backend. Ensure the database is set up with Prisma migrations:

```bash
cd backend
npx prisma migrate deploy
```

## Troubleshooting

**Connection Issues**:
- Verify MQTT broker is running and accessible
- Check database connection string in `.env`
- Ensure database is accessible from the script location

**No Messages Received**:
- Verify devices are publishing to correct topics
- Check MQTT broker logs
- Ensure topic prefix matches device configuration

**HTTP Fallback Not Working**:
- Verify device IP addresses are stored in database
- Check network connectivity to devices
- Verify device HTTP endpoints are accessible

## Running as a Service

### Linux (systemd)

Create `/etc/systemd/system/ncs-ingestion.service`:

```ini
[Unit]
Description=NCS MQTT Ingestion Service
After=network.target postgresql.service

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/ingestion-script
ExecStart=/usr/bin/python3 /path/to/ingestion-script/ingestion.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable ncs-ingestion
sudo systemctl start ncs-ingestion
```

### Windows (Task Scheduler)

Create a scheduled task to run `python ingestion.py` on system startup.

## License

Part of the Nurse Calling System project.

