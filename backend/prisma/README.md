# Database Seed Script - Nurse Calling System

## Overview

The seed script populates the PostgreSQL database with a complete hospital structure including floors, stations, rooms, devices, ports, users, and system configuration.

---

## Quick Start

### Run Seed Script

```bash
# Navigate to backend directory
cd backend

# Run seed script
npx prisma db seed

# Alternative: Run directly
npx tsx prisma/seed.ts
```

---

## What Gets Created

### 1. Floors (2)

- **First Floor** (Floor 1) - Rooms 201-282
- **Second Floor** (Floor 2) - Rooms 301-358

### 2. Stations (3)

- **Ward-1** (First Floor) - Private Rooms
- **Ward-2** (First Floor) - Semi-Private & General Wards
- **Ward-3** (Second Floor) - Private & General Wards

### 3. Rooms (109 Total)

#### Ward-1: Private Rooms (20 rooms)

```
Room 201-220 (PRIVATE_ROOM)
Each room has:
  - 1 Bed (B-201 to B-220)
  - 1 Toilet (T-201 to T-220)
```

#### Ward-2: Mixed Types (31 rooms)

```
Room 252-254 (SEMI_PRIVATE_M) - Shared toilet T-252
Room 255-257 (SEMI_PRIVATE_M) - Shared toilet T-255
Room 258-282 (GENERAL_WARD_F) - Shared toilets every 3 rooms
```

#### Ward-3: Private & General (58 rooms)

```
Room 301-350 (PRIVATE_ROOM) - Individual toilets
Room 351-354 (GENERAL_WARD) - Shared toilet T-001
Room 355-358 (GENERAL_WARD) - Shared toilet T-002
```

### 4. Devices (109)

- One device per room
- Device ID format: `D-{room number}`
- Examples: D-201, D-202, ..., D-358

### 5. Device Ports (218+)

#### Bed Ports

```
B-201, B-202, B-203, ..., B-358
Total: 109 bed ports
```

#### Toilet Ports

```
Individual toilets: T-201, T-202, ..., T-350
Shared toilets:
  - T-252 (serves rooms 252-254)
  - T-255 (serves rooms 255-257)
  - T-001 (serves rooms 351-354)
  - T-002 (serves rooms 355-358)
  - Multiple others in Ward-2
```

### 6. Users (3)

| Role               | Email           | Password   | Stations    |
| ------------------ | --------------- | ---------- | ----------- |
| **ADMIN**          | admin@ncs.com   | admin123   | All         |
| **MANAGER**        | manager@ncs.com | manager123 | All         |
| **SHIFT_INCHARGE** | shift@ncs.com   | shift123   | Ward-1 only |

### 7. System Configuration (6)

**Shift Timings:**

- Morning: 08:30 - 14:30
- Evening: 14:30 - 20:30
- Night: 20:30 - 08:30

---

## Nomenclature Structure

### Device Nomenclature

```
Format: D-{RoomNumber}
Examples:
  - D-201 (Room 201)
  - D-252 (Room 252)
  - D-301 (Room 301)

Rare cases (2 devices per room):
  - D-201A, D-201B
```

### Port Nomenclature

```
Bed Ports: B-{RoomNumber}
  - B-201, B-252, B-301

Individual Toilets: T-{RoomNumber}
  - T-201, T-202, T-301

Shared Toilets: T-{SpecialID}
  - T-252 (serves rooms 252-254)
  - T-255 (serves rooms 255-257)
  - T-001 (general ward)
  - T-002 (general ward)
```

### MQTT Topics

```
Status Topic: ah/2/NCS/{DeviceID}/s
Example: ah/2/NCS/D-201/s

Event Topic: ah/2/NCS/{DeviceID}/{PortNumber}/t
Examples:
  - ah/2/NCS/D-201/1/t (Bed - Port 1)
  - ah/2/NCS/D-201/2/t (Toilet - Port 2)
```

---

## Room Type Enums

The seed script uses the following RoomType values:

| Enum Value       | Description                           |
| ---------------- | ------------------------------------- |
| `PRIVATE_ROOM`   | Private room with single bed + toilet |
| `SEMI_PRIVATE_M` | Semi-private bed for male patients    |
| `SEMI_PRIVATE_F` | Semi-private bed for female patients  |
| `GENERAL_WARD_M` | General ward for male patients        |
| `GENERAL_WARD_F` | General ward for female patients      |
| `GENERAL_WARD`   | General ward (unspecified)            |

---

## Seeded Room Examples

### Example 1: Private Room (Room 201)

```
Room Number: 201
Room Type: PRIVATE_ROOM
Station: Ward-1
Device: D-201
Ports:
  - B-201 (BED, Port 1)
    MQTT: ah/2/NCS/D-201/1/t
  - T-201 (TOILET, Port 2)
    MQTT: ah/2/NCS/D-201/2/t
    Shared: false
```

### Example 2: Semi-Private with Shared Toilet (Room 252)

```
Room Number: 252
Room Type: SEMI_PRIVATE_M
Station: Ward-2
Device: D-252
Ports:
  - B-252 (BED, Port 1)
    MQTT: ah/2/NCS/D-252/1/t
  - T-252 (TOILET, Port 2, SHARED)
    MQTT: ah/2/NCS/D-252/2/t
    Shared: true
    Serves Rooms: 252, 253, 254
```

### Example 3: General Ward with Shared Toilet (Room 351)

```
Room Number: 351
Room Type: GENERAL_WARD
Station: Ward-3
Device: D-351
Ports:
  - B-351 (BED, Port 1)
    MQTT: ah/2/NCS/D-351/1/t
  - T-001 (TOILET, Port 2, SHARED)
    MQTT: ah/2/NCS/D-351/2/t
    Shared: true
    Serves Rooms: 351, 352, 353, 354
```

---

## Default Login Credentials

### Admin Account

```
Email: admin@ncs.com
Password: admin123
Role: ADMIN
Access: Full system access
```

### Manager Account

```
Email: manager@ncs.com
Password: manager123
Role: MANAGER
Access: All stations
```

### Shift In-charge Account

```
Email: shift@ncs.com
Password: shift123
Role: SHIFT_INCHARGE
Access: Ward-1 only
```

**⚠️ IMPORTANT:** Change these passwords after first login in production!

---

## Seed Script Location

```
backend/prisma/seed.ts
```

### File Structure

```typescript
async function main() {
  1. Create Floors
  2. Create Stations
  3. Create Ward-1 Rooms (201-220)
  4. Create Ward-2 Rooms (252-282)
  5. Create Ward-3 Rooms (301-358)
  6. Create Devices and Ports
  7. Create Users
  8. Assign Shift In-charge
  9. Create System Config
}
```

---

## Re-running the Seed Script

The seed script uses `upsert` operations, so it's safe to run multiple times:

```bash
npx prisma db seed
```

**What happens:**

- Existing records are updated
- Missing records are created
- No duplicates are created
- Data integrity maintained

---

## Verifying Seeded Data

### Option 1: Prisma Studio (Recommended)

```bash
cd backend
npx prisma studio
```

Then browse tables in the web interface.

### Option 2: Database Query

```sql
-- Count rooms
SELECT COUNT(*) FROM rooms;  -- Should return 109

-- Count devices
SELECT COUNT(*) FROM devices;  -- Should return 109

-- Count ports
SELECT COUNT(*) FROM device_ports;  -- Should return 218+

-- List all stations
SELECT * FROM stations ORDER BY name;
```

### Option 3: Frontend

1. Login as admin@ncs.com / admin123
2. Navigate to each dashboard
3. Verify data appears correctly

---

## Customizing the Seed Script

### Add More Rooms

Edit `backend/prisma/seed.ts`:

```typescript
// Add your custom room
const customRoom = await prisma.room.upsert({
  where: {
    stationId_roomNumber: {
      stationId: ward1.id,
      roomNumber: "221",
    },
  },
  update: {},
  create: {
    stationId: ward1.id,
    roomNumber: "221",
    roomType: RoomType.PRIVATE_ROOM,
    displayName: "Private Room 221",
    isActive: true,
  },
});
```

### Add More Users

```typescript
const newUser = await prisma.user.upsert({
  where: { email: "nurse@ncs.com" },
  update: {},
  create: {
    email: "nurse@ncs.com",
    password: await bcrypt.hash("nurse123", 10),
    name: "Nurse Jane",
    role: "SHIFT_INCHARGE",
    isActive: true,
  },
});
```

---

## Troubleshooting

### Error: "Database URL not found"

**Solution:** Ensure `.env` file exists with `DATABASE_URL`

### Error: "Role 'postgres' does not exist"

**Solution:** Run the install script first: `python install_ncs.py`

### Error: "Unique constraint failed"

**Solution:** Database already has data. Either:

1. Clear database: `npx prisma migrate reset`
2. Or modify seed to skip existing records

### Data not appearing in frontend

**Solutions:**

1. Check database with Prisma Studio
2. Restart backend server
3. Clear browser cache
4. Check API network requests

---

## Database Reset

To completely reset and re-seed:

```bash
cd backend

# WARNING: This deletes ALL data
npx prisma migrate reset

# This will:
# 1. Drop database
# 2. Recreate database
# 3. Run all migrations
# 4. Run seed script
```

---

## Statistics

After successful seed:

```
✅ Floors: 2
✅ Stations: 3
✅ Rooms: 109
   - Ward-1: 20 Private Rooms
   - Ward-2: 31 Semi-Private & General
   - Ward-3: 58 Private & General
✅ Devices: 109
✅ Ports: 218+ (109 beds + 109+ toilets)
✅ Users: 3
✅ System Config: 6 settings
```

---

## Integration with MQTT

Once seeded, devices can start publishing to:

- **Status Topics:** `ah/2/NCS/D-{room}/s`
- **Event Topics:** `ah/2/NCS/D-{room}/{port}/t`

The ingestion script will:

1. Receive MQTT messages
2. Match deviceId to database
3. Update device status
4. Create event records

---

## Next Steps

After seeding:

1. ✅ **Login:** Use admin@ncs.com / admin123
2. ✅ **Verify:** Check all dashboards
3. ✅ **Test MQTT:** Run `dummy-devices.py`
4. ✅ **Monitor:** Run `ingestion.py`
5. ✅ **Customize:** Add more users/rooms as needed

---

**Last Updated:** 2026-01-06  
**Version:** 2.0  
**Seed File:** `backend/prisma/seed.ts`
