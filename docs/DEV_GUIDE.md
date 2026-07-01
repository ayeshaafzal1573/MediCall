# DEV Guide — Nurse Calling System

## Overview
Full-stack app: Fastify (backend) + React (frontend) + PostgreSQL + Mosquitto MQTT

---

## 1. Prerequisites
- Node.js 18+
- Python 3.8+
- PostgreSQL 14+
- Mosquitto MQTT Broker
- Git

## 2. Setup

### Backend
```bash
cd backend
npm install
cp .env.example .env   # Edit DB creds, JWT_SECRET etc.
npx prisma db seed     # Creates tables + seed data
npx tsc --noEmit       # Check TS errors
npm run dev            # Starts on port 3000
```

### Frontend
```bash
cd frontend
npm install
npm run dev            # Starts on port 5173
```

### Device Simulator
```bash
python device_simulator.py
```

### MQTT Broker (Mosquitto)
```bash
# Check status
nssm status NCS_Mosquitto
# Or run manually:
mosquitto -v
```

---

## 3. Key Architecture

### Backend (Fastify)
```
backend/src/
  server.ts              # Entry point — registers routes, plugins
  plugins/auth.plugin.ts # JWT verification on every request
  middleware/
    rbac.middleware.ts    # Role/station access checks
  controllers/
    auth.controller.ts    # Login, logout, checkPendingRemarks
    event.controller.ts   # CALL/RESET/remarks CRUD
    overview.controller.ts# Dashboard stats + filtered calls
    threshold.controller.ts # Outlier + response time threshold
    mqtt.controller.ts    # MQTT connection settings
  services/
    mqtt.service.ts       # MQTT message handler — status + events
    heartbeat-monitor.service.ts # Marks devices OFFLINE after timeout
    http-fallback.service.ts # HTTP endpoint for device events
  config/
    mqtt.mapping.ts       # Topic parsing (status/event/control)
  utils/
    shift.ts              # Shift boundary calculation
    rbac.ts               # getUserAccessibleStations()
prisma/
  schema.prisma           # DB schema
  seed.ts                 # Full seed — users, wards, rooms, devices, configs
```

### Frontend (React + Vite)
```
frontend/src/
  pages/dashboard/
    components/
      HospitalDashboard.tsx     # Main layout + sidebar + logout modal
      OverviewDashboard.tsx     # Call list with remarks column
      CallsFrequencyDashboard.tsx
      CallsResponseTimeDashboard.tsx
      LEDDashboard.tsx
  pages/admin/
    components/
      ShiftTimingsConfigDashboard.tsx  # Shift + Threshold + LED config
  services/
    api.ts                 # All API calls
    websocket.ts           # Real-time event stream
```

### Device Simulator (`device_simulator.py`)
```
FAKE_DEVICES = [D-201..D-205, D-252..D-254, D-301..D-303]
Topics: ah/2/NCS/<DeviceID>/s  (status)
        ah/2/NCS/<DeviceID>/<UnitNum>/t  (event)
```

---

## 4. Common Fixes

### "Device goes OFFLINE randomly"
**File:** `backend/src/services/heartbeat-monitor.service.ts`
- Increase `HEARTBEAT_TIMEOUT_MS` (default 30000ms)
- Simulator sends status every 5s — keep timeout > 15s

### "Events not saving to DB"
1. Device must have `roomId` set (admin panel → assign room)
2. Check MQTT topic matches `ah/2/NCS/<DeviceID>/<UnitNum>/t`
3. Check backend logs for `[MQTT]` messages
4. Device auto-creates on first message but without room — events dropped until room assigned

### "Remarks modal not appearing"
**Backend** (`auth.controller.ts`):
- `checkPendingRemarks()` filters: `status=RESOLVED`, `resetAt` within shift, `responseTimeSeconds >= threshold`, `remarks=null`
- Default threshold = 300s (5 min) — configurable in admin panel → Shift Timings → SNI Remarks Threshold

**Frontend** (`HospitalDashboard.tsx`):
- SNI clicks Logout → calls `checkPendingRemarks` → modal opens if count > 0

### "Seed data not matching guide"
`backend/prisma/seed.ts` has 4 users:
| Role | Email | Password |
|------|-------|----------|
| ADMIN | admin@imamclinic.com | Admin@imam |
| HON | hon@imamclinic.com | Hon@imam |
| HN Ward-1 | hn.ward1@imamclinic.com | Hn@W1 |
| SNI Ward-1 Morning | sni.ward1.morning@imamclinic.com | Sni@W1M |

### "All Responses filter not showing resolved calls"
Fixed in `OverviewDashboard.tsx` - now shows ALL calls (PENDING + RESOLVED) sorted by timestamp.

### "Response Time table has 5 separate column filters"
Fixed in `CallsResponseTimeDashboard.tsx` — replaced with single global search bar.

---

## 5. Testing Flow (E2E)

1. Backend running on `http://127.0.0.1:3000`
2. Simulator running (`python device_simulator.py`):
   - Option `9` → BEAT all devices (marks ONLINE)
   - Option `10` → CALL all devices all units
   - Wait 10s+ (or set threshold to 0 for instant)
   - Option `8` → RESET all
3. Login as SNI (`sni.ward1.morning@imamclinic.com`)
4. Click Logout → Remarks Required modal appears
5. Type remark → Save → Verify it's removed from list
6. Check Overview dashboard → Remarks column shows saved text

---

## 6. Admin Panel — Configurable Thresholds
Settings → Connection Settings → Shift Timings:
- **Response Time Outlier Threshold** (stats exclusion)
- **SNI Remarks Threshold** (default 300s = 5 min)

---

## 7. Build for Production

### Backend
```bash
cd backend
npm run build          # Compiles TS → dist/
node dist/server.js    # Run production
```

### Frontend
```bash
cd frontend
npm run build          # Builds to dist/
# Serve dist/ via nginx or backend static
```

### Simulator → EXE
```bash
pip install pyinstaller
pyinstaller --onefile --console device_simulator.py
# Exe in dist/device_simulator.exe
```
