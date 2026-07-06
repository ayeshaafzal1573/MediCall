## Deployment & Update Guide

This document describes the new deployment infrastructure updates for the Nurse Calling System (NCS).

### 🔧 Configuration Changes

#### 1. **Default IP Address (192.168.17.14)**

All deployment scripts now default to **192.168.17.14** as the base IP for device communication:

- **device_simulator.py**: `DEFAULT_DEVICE_IP = "192.168.17.14"`
- **ncs_launcher.py**: `get_current_machine_ip()` returns 192.168.17.14 as fallback isk according 
- **update_config.json**: `device_simulator.default_ip` set to 192.168.17.14

**Benefits:**
- Ensures device simulator works on local network without needing to manually set IPs
- Fallback IP prevents connection failures when network detection fails
- Consistent across all deployment scenarios

#### 2. **Update Scenarios (Skip Database Migrations)**

`update_config.json` defines 6 deployment scenarios:

| Scenario | Command | DB Migration | Services Updated |
|----------|---------|--------------|------------------|
| **Full Installation** | Menu Option 2 | ✅ Yes | Backend + Frontend + Ingestion |
| **Frontend & Backend Update** | Menu Option 3 | ❌ No | Backend + Frontend |
| **Full Update (No Migration)** | Menu Option 4 | ❌ No | Backend + Frontend + Ingestion |
| **Backend Update Only** | Menu Option 5 | ❌ No | Backend |
| **Frontend Update Only** | Menu Option 6 | ❌ No | Frontend |
| **Database Migration Only** | Menu Option 11 | ✅ Yes | None |

**Key Features:**
- Updates skip database migrations (preserves data)
- Perfect for team testing: "jab bhi script download ho database migration wala scenerio nh hona chhaiye"
- Each scenario has specific use case and safeguards

### 🤖 Device Simulator - Test Mode

#### Configuration

- **Enabled by Default**: `TEST_MODE_ENABLED = True` in device_simulator.py
- **Test Devices**: D-TEST-001 through D-TEST-006 (renamed from D-SIM-*)
- **IP Address**: All test devices use DEFAULT_DEVICE_IP (192.168.17.14)
- **Mode**: m=0 (test mode) - devices do NOT interact with hardware

#### Running Device Simulator

**From ncs_launcher.py (Recommended for Team):**
```
1. Run ncs_launcher.py with admin privileges
2. Select Menu Option 13: "Launch Device Simulator (Test Mode)"
3. Simulator starts in new window with 6 test devices
```

**From Command Line:**
```bash
# Interactive menu
python device_simulator.py

# Test mode with auto simulation (60 seconds)
python device_simulator.py --auto --test-mode

# Test mode with custom duration
python device_simulator.py --auto --duration 120 --test-mode

# Custom device in test mode
python device_simulator.py --device D-CUSTOM-001 --test-mode

# Auto status publish and exit
python device_simulator.py --status --test-mode
```

#### Environment Variables

Device simulator respects these .env settings:
- `Local_Broker_URL`: Broker IP (defaults to 192.168.17.14)
- `Local_Broker_PORT`: Broker port (default 1883)
- `MQTT_TOPIC_PREFIX`: Topic prefix (default ah/2/NCS)

### 📋 Service Manager Update Flow

#### NCSServiceManager Constructor

```python
service_mgr = NCSServiceManager(
    install_path,
    skip_migration=False,      # True = Skip DB migrations
    update_mode="full_install" # Scenario type
)
```

**Supported Modes:**
- `"full_install"` - Fresh installation with migrations
- `"frontend_backend_update"` - Update frontend/backend only
- `"full_update_no_migration"` - Update Frontend, Backend & Ingestion skipping migrations
- `"backend_only"` - Backend update only
- `"frontend_only"` - Frontend update only
- `"database_migration"` - Migrations only

#### Migration Logic

```python
def run_prisma_migrations(self):
    if self.skip_migration:
        print("⏭️  Skipping database migrations (update mode enabled)")
        return True
    
    # ... run migrations ...
```

### 🎯 Team Testing Workflow

**Scenario: Multiple team members testing without affecting database**

1. **Initial Setup** (First Run):
   ```
   Menu Option 2: Install NCS Services
   - Downloads prerequisites
   - Creates Windows services
   - Runs database migrations
   - Seeds initial data
   ```

2. **Code Update** (Team members update frontend/backend):
   ```
   Menu Option 3: Update Frontend & Backend
   - Pulls latest code
   - Skips database migrations (preserves test data)
   - Restarts services
   ```

3. **Full Update (No Migration)** (Team members update all services):
   ```
   Menu Option 4: Update Frontend, Backend & Ingestion (Skip DB Migrations)
   - Stops all 3 services
   - Re-installs/updates dependencies
   - Restarts services without migrations
   ```

4. **Device Testing** (Team members test device simulator):
   ```
   Menu Option 13: Launch Device Simulator
   - Starts 6 test devices (D-TEST-001 to D-TEST-006)
   - Test mode (m=0): NO hardware interaction
   - MQTT publishes to 192.168.17.14:1883
   - Each dev can spawn multiple windows for parallel testing
   ```

5. **Database Changes** (When schema updates are needed):
   ```
   Menu Option 11: Run Database Migrations & Seed
   - Only runs migrations (once-per-team)
   - Applied to shared database
   ```

### 📝 Configuration Files

#### device_simulator.py (Key Settings)

```python
DEFAULT_DEVICE_IP = "192.168.17.14" # Default IP
BROKER_HOST = "127.0.0.1"           # Can override via --broker
TEST_MODE_ENABLED = True             # Enable test mode by default

FAKE_DEVICES = [
    {"id": "D-TEST-001", "ip": DEFAULT_DEVICE_IP, "m": 0, ...},
    {"id": "D-TEST-002", "ip": DEFAULT_DEVICE_IP, "m": 0, ...},
    # ... 6 test devices total
]
```

#### ncs_launcher.py (New Params)

```python
class NCSServiceManager:
    def __init__(self, install_path, skip_migration=False, update_mode=None):
        self.skip_migration = skip_migration
        self.update_mode = update_mode or "full_install"
```

#### update_config.json (New File)

Centralized configuration for deployment scenarios with detailed metadata.

### 🚀 Migration from Old Script

If updating from old device_simulator.py:

1. **Backup old version**:
   ```bash
   copy device_simulator.py device_simulator.py.backup
   ```

2. **Update scripts**:
   - Replace device_simulator.py (new version with test mode)
   - Replace ncs_launcher.py (new version with update modes)
   - Copy update_config.json to root directory

3. **Test**:
   ```bash
   python ncs_launcher.py
   # Select Menu Option 13 to verify device simulator works
   ```

### 💡 Key Improvements

✅ **Database Safety**: Updates never touch database unless explicitly chosen  
✅ **Team Testing**: Multiple developers can test without conflicts  
✅ **Network Defaults**: 192.168.17.14 default IP for local development  
✅ **Test Mode**: Device simulator runs but doesn't sync with hardware (m=0)  
✅ **Flexible Updates**: Frontend-only, backend-only, or both-together updates  
✅ **Centralized Config**: update_config.json defines all deployment scenarios  

### 📖 Troubleshooting

**Device Simulator Won't Connect:**
- Check if MQTT broker is running on port 1883
- Verify 192.168.17.14 is reachable on your network
- Try: `python device_simulator.py --broker localhost --auto`

**Database Migration Issues:**
- Only occurs on fresh install (Menu 2) or explicit DB migration (Menu 11)
- Updates (Menu 3-6) automatically skip migrations
- Check backend/.env for valid DATABASE_URL

**Services Not Starting:**
- Verify Windows services are installed: `sc query NCS_Backend`
- Run ncs_launcher.py with admin privileges
- Check logs in service description

---

**Version**: 1.0.0  
**Date**: 2025-02-10  
**Target**: NCS Production Deployment Infrastructure
