# Nurse Calling System (NCS) - Complete Implementation Plan

**Date:** 2026-01-06  
**Version:** 2.0  
**System Type:** On-Premises Local Installation

---

## 📋 EXECUTIVE SUMMARY

### System Overview

- **Deployment:** Localhost (On-Premises)
- **Installation:** `install_ncs.py` script
- **Components:** PostgreSQL, Node.js, Mosquitto MQTT
- **Architecture:** 1 Device = 1 Room (typically)

### Key Changes Required

1. ✅ Update all modal buttons to black background + white text theme
2. ✅ Add delete confirmation modal in Beds,Rooms,Stations,Devices Dashboard
3. ✅ Simplify Beds/Ports creation (auto-generate Port IDs)
4. ✅ Update schema with complete nomenclature
5. ✅ Create comprehensive seed script
6. ✅ Update dummy-devices script for realistic simulation
7. ✅ Update ingestion script for new "m" mode field
8. ✅ Add "Add New Device" button in Devices Dashboard

---

## 🏥 HOSPITAL NOMENCLATURE STRUCTURE

### Floor Structure

```
First Floor (Floor 1)  → Room Numbers: 201-282 (200 series)
Second Floor (Floor 2) → Room Numbers: 301-358 (300 series)
```

### Station/Ward Structure

```
Ward-1 (First Floor)  → Private Rooms
Ward-2 (First Floor)  → Semi-Private & General Wards
Ward-3 (Second Floor) → Private & General Wards
```

### Room Types

- **Pvt. Room** - Private Room (single bed + toilet)
- **S-Pvt Bed-M** - Semi-Private Bed Male (shared toilet)
- **S-Pvt Bed-F** - Semi-Private Bed Female (shared toilet)
- **GW-M** - General Ward Male
- **GW-F** - General Ward Female
- **General Ward** - General Ward (unspecified)

### Device Nomenclature

```
Device ID Format: D-{Room Number}
Examples: D-201, D-252, D-301
For 2 devices (rare): D-201A, D-201B
```

### Port Nomenclature

```
Bed Port:    B-{Room Number} → B-201, B-252, B-301
Toilet Port: T-{Room Number} → T-201, T-252 (shared), T-001 (general)
```

### MQTT Topic Structure

```
Status Topic:  ah/2/NCS/{DeviceID}/s
               Example: ah/2/NCS/D-201/s

Event Topic:   ah/2/NCS/{DeviceID}/{PortNumber}/t
               Example: ah/2/NCS/D-201/1/t (Port 1 - Bed)
               Example: ah/2/NCS/D-201/2/t (Port 2 - Toilet)

Control Topics: (used in DeviceControlPanel)
               - lt (Location Type)
               - rb (Remote Reset Bed)
               - tst (Test Mode)
               - rst (Restart)
               - ip (Update IP)
```

---

## 📊 COMPLETE NOMENCLATURE FROM IMAGE

### Ward-1 (First Floor) - Private Rooms (Room 201-220)

```
Room 201 (Pvt. Room) → Device: D-201 → Ports: B-201, T-201
Room 202 (Pvt. Room) → Device: D-202 → Ports: B-202, T-202
Room 203 (Pvt. Room) → Device: D-203 → Ports: B-203, T-203
Room 204 (Pvt. Room) → Device: D-204 → Ports: B-204, T-204
Room 205 (Pvt. Room) → Device: D-205 → Ports: B-205, T-205
Room 206 (Pvt. Room) → Device: D-206 → Ports: B-206, T-206
Room 207 (Pvt. Room) → Device: D-207 → Ports: B-207, T-207
Room 208 (Pvt. Room) → Device: D-208 → Ports: B-208, T-208
Room 209 (Pvt. Room) → Device: D-209 → Ports: B-209, T-209
Room 210 (Pvt. Room) → Device: D-210 → Ports: B-210, T-210
Room 211 (Pvt. Room) → Device: D-211 → Ports: B-211, T-211
Room 212 (Pvt. Room) → Device: D-212 → Ports: B-212, T-212
Room 213 (Pvt. Room) → Device: D-213 → Ports: B-213, T-213
Room 214 (Pvt. Room) → Device: D-214 → Ports: B-214, T-214
Room 215 (Pvt. Room) → Device: D-215 → Ports: B-215, T-215
Room 216 (Pvt. Room) → Device: D-216 → Ports: B-216, T-216
Room 217 (Pvt. Room) → Device: D-217 → Ports: B-217, T-217
Room 218 (Pvt. Room) → Device: D-218 → Ports: B-218, T-218
Room 219 (Pvt. Room) → Device: D-219 → Ports: B-219, T-219
Room 220 (Pvt. Room) → Device: D-220 → Ports: B-220, T-220
```

### Ward-2 (First Floor) - Semi-Private & General Wards (Room 252-282)

```
Room 252 (S-Pvt Bed-M) → Device: D-252 → Ports: B-252, T-252 (shared for 252-254)
Room 253 (S-Pvt Bed-M) → Device: D-253 → Ports: B-253
Room 254 (S-Pvt Bed-M) → Device: D-254 → Ports: B-254
Room 255 (S-Pvt Bed-M) → Device: D-255 → Ports: B-255, T-255 (shared for 255-257)
Room 256 (S-Pvt Bed-M) → Device: D-256 → Ports: B-256
Room 257 (S-Pvt Bed-M) → Device: D-257 → Ports: B-257
Room 258 (GW-F) → Device: D-258 → Ports: B-258, T-258 (shared)
Room 259 (GW-F) → Device: D-259 → Ports: B-259
...continuing pattern...
Room 282 (S-Pvt Bed-M) → Device: D-282 → Ports: B-282, T-280 (shared)
```

### Ward-3 (Second Floor) - Private & General Wards (Room 301-358)

```
Room 301 (Pvt. Room) → Device: D-301 → Ports: B-301, T-301
Room 302 (Pvt. Room) → Device: D-302 → Ports: B-302, T-302
Room 303 (Pvt. Room) → Device: D-303 → Ports: B-303, T-303
...continuing pattern up to Room 350...

Room 351 (General Ward) → Device: D-351 → Ports: B-351, T-001 (shared)
Room 352 (General Ward) → Device: D-352 → Ports: B-352, T-001 (shared)
Room 353 (General Ward) → Device: D-353 → Ports: B-353, T-002 (shared)
Room 354 (General Ward) → Device: D-354 → Ports: B-354, T-002 (shared)
Room 355 (General Ward) → Device: D-355 → Ports: B-355, T-002 (shared)
Room 356 (General Ward) → Device: D-356 → Ports: B-356, T-002 (shared)
Room 357 (General Ward) → Device: D-357 → Ports: B-357, T-002 (shared)
Room 358 (General Ward) → Device: D-358 → Ports: B-358, T-002 (shared)
```

---

## 🎯 IMPLEMENTATION TASKS

### Phase 1: UI/UX Improvements (Frontend)

#### Task 1.1: Update Modal Button Theme Globally

**Files:** All dashboards with modals

- [x] Update all Cancel buttons: `bg-gray-200` → `bg-black text-white hover:bg-gray-800`
- [x] Update all action buttons (Add, Update, Create, etc.) to black theme
- [x] Ensure consistency across all modals

**Affected Files:**

- `BedsDashboard.tsx`
- `RoomsDashboard.tsx`
- `StationsDashboard.tsx`
- `StaffManagementDashboard.tsx`
- `DevicesDashboard.tsx`

#### Task 1.2: Add Delete Confirmation Modal in Beds Dashboard

**File:** `BedsDashboard.tsx`

- [ ] Create new state for delete confirmation modal
- [ ] Add confirmation modal component with:
  - Title: "Delete Bed?"
  - Message: "Are you sure you want to delete this bed? This action cannot be undone."
  - Buttons: "Yes" (black bg, white text) and "No" (black bg, white text)
- [ ] Replace direct delete with modal trigger
- [ ] Implement delete action on "Yes" click

#### Task 1.3: Simplify Beds Dashboard Form

**File:** `BedsDashboard.tsx`

- [ ] **Remove fields:**
  - Port ID (auto-generate from B-{room number})
  - MQTT Topic (internal system concern)
  - Notes field
- [ ] **Clarify UUID field:**
  - Either remove or rename to "System ID" (auto-generated, not editable)
- [ ] **Auto-generate logic:**
  - Port ID = `B-{room number}` for beds, `T-{room number}` for toilets
  - Port number assignment based on type (1 for bed, 2+ for toilet)

#### Task 1.4: Add "Add New Device" Button in Devices Dashboard

**File:** `DevicesDashboard.tsx`

- [ ] Add "Add New Device" button next to "Import Excel"
- [ ] Use black background + white text theme
- [ ] Create modal for adding new device
- [ ] Fields: Device ID (auto-suggest D-{room}), Room selection, Status

---

### Phase 2: Database Schema Updates

#### Task 2.1: Add RoomType Enum to Schema

**File:** `backend/prisma/schema.prisma`

- [ ] Create `RoomType` enum with values:
  ```prisma
  enum RoomType {
    PRIVATE_ROOM      // "Pvt. Room"
    SEMI_PRIVATE_M    // "S-Pvt Bed-M"
    SEMI_PRIVATE_F    // "S-Pvt Bed-F"
    GENERAL_WARD_M    // "GW-M"
    GENERAL_WARD_F    // "GW-F"
    GENERAL_WARD      // "General Ward"
  }
  ```
- [ ] Update Room model to use enum instead of String

#### Task 2.2: Add Shared Toilet Support

**File:** `backend/prisma/schema.prisma`

- [ ] Add to DevicePort model:
  ```prisma
  isShared      Boolean   @default(false)
  servesRooms   String[]  // Room IDs served by shared toilet
  sharedToiletId String?  // Reference to shared toilet portId
  ```

#### Task 2.3: Add Test Mode Field

**File:** `backend/prisma/schema.prisma`

- [ ] Add to Device model:
  ```prisma
  testMode      Boolean   @default(false) // 0=test, 1=active (from "m" field)
  ```
- [ ] Add to DeviceHeartbeat model:
  ```prisma
  testMode      Boolean   @default(false) // Mode: 0=test, 1=active
  ```

#### Task 2.4: Run Migration

- [ ] Generate migration: `npx prisma migrate dev --name add_nomenclature_enums`
- [ ] Apply migration to database

---

### Phase 3: Seed Script - Complete Nomenclature

#### Task 3.1: Update seed.ts with Complete Hospital Data

**File:** `backend/prisma/seed.ts`

- [ ] Create 2 floors (FirstFloor, Second Floor)
- [ ] Create 3 stations (Ward-1, Ward-2, Ward-3)
- [ ] **Ward-1:** Create all 20 private rooms (201-220)
- [ ] **Ward-2:** Create semi-private and general ward rooms (252-282)
- [ ] **Ward-3:** Create private and general ward rooms (301-358)
- [ ] Auto-create devices for each room (D-201, D-202, etc.)
- [ ] Auto-create ports for each device:
  - Port 1: Bed (B-{room})
  - Port 2: Toilet (T-{room} or shared)
- [ ] Set up shared toilet relationships
- [ ] Add realistic display names

---

### Phase 4: Backend API Updates

#### Task 4.1: Update Port Creation Logic

**File:** `backend/src/controllers/bedController.ts` (if exists) or relevant controller

- [ ] Auto-generate portId from room number
- [ ] Auto-assign port numbers (1 for bed, 2+ for toilets)
- [ ] Auto-generate MQTT topic based on device and port
- [ ] Remove user input for portId and mqttTopic

#### Task 4.2: Update Device Management API

**File:** `backend/src/controllers/deviceController.ts`

- [ ] Add POST `/devices` endpoint for manual device creation
- [ ] Validate device ID format (D-{room number})
- [ ] Support Excel import with complete nomenclature

#### Task 4.3: Handle Test Mode in MQTT Ingestion

**File:** Backend MQTT handler

- [ ] Parse "m" field from status topic
- [ ] Update device.testMode based on value (0=test, 1=active)
- [ ] Store in DeviceHeartbeat records

---

### Phase 5: Dummy Devices Script Updates

#### Task 5.1: Make Dummy Script Realistic

**File:** `dummy-devices/` scripts

- [ ] Update to simulate realistic device behavior from NCS_V1.4.2.docx
- [ ] Implement status topic publishing with:
  - All EEPROM state (6 ports)
  - WiFi/MQTT/NTP status
  - "m" field for mode (0/1)
  - IP address, uptime, RSSI
- [ ] Implement event topic publishing
- [ ] **Listen to control topics:**
  - `ah/2/NCS/{DeviceID}/lt` - Location Type
  - `ah/2/NCS/{DeviceID}/rb` - Remote Reset
  - `ah/2/NCS/{DeviceID}/tst` - Test Mode
  - `ah/2/NCS/{DeviceID}/rst` - Restart
  - `ah/2/NCS/{DeviceID}/ip` - Update IP
- [ ] Respond to control commands like real device
- [ ] Simulate realistic timing and behavior

---

### Phase 6: Ingestion Script Updates

#### Task 6.1: Update to Handle New Fields

**File:** `ingestion-script/` files

- [ ] Parse "m" field from status messages
- [ ] Update device and heartbeat records with test mode
- [ ] Handle shared toilet port assignments
- [ ] Validate against new schema structure

---

### Phase 7: Frontend Type Updates

#### Task 7.1: Update TypeScript Types

**File:** `frontend/src/types/index.ts`

- [ ] Add RoomType enum matching Prisma
- [ ] Add testMode to Device interface
- [ ] Update DevicePort interface for shared toilets

---

### Phase 8: Documentation

#### Task 8.1: Create Excel Import README

**File:** `docs/EXCEL_IMPORT_GUIDE.md`

- [ ] Document Excel file structure for:
  - Floors sheet
  - Stations sheet
  - Rooms sheet
  - Devices sheet (optional)
- [ ] Provide template Excel file
- [ ] Explain nomenclature rules
- [ ] Include examples

#### Task 8.2: Update Seed Script Documentation

**File:** `backend/prisma/README.md`

- [ ] Document how to run seed script
- [ ] Explain what data it creates
- [ ] List default credentials
- [ ] Explain nomenclature structure

---

## 🚀 EXECUTION ORDER

1. **Day 1: UI/UX** (Tasks 1.1-1.4)

   - Update all modal buttons to black theme
   - Add delete confirmation modal
   - Simplify Beds form
   - Add "Add New Device" button

2. **Day 2: Schema** (Tasks 2.1-2.4)

   - Update Prisma schema
   - Run migrations
   - Test database structure

3. **Day 3: Seed Script** (Task 3.1)

   - Implement complete hospital nomenclature
   - Test seed data creation

4. **Day 4: Backend APIs** (Tasks 4.1-4.3)

   - Update controllers
   - Add new endpoints
   - Test API responses

5. **Day 5: Scripts** (Tasks 5.1, 6.1)

   - Update dummy-devices
   - Update ingestion script
   - Test end-to-end flow

6. **Day 6: Types & Docs** (Tasks 7.1, 8.1-8.2)
   - Update TypeScript types
   - Create documentation
   - Final testing

---

## ✅ SUCCESS CRITERIA

- [ ] All modals use black button theme consistently
- [ ] Delete confirmation works in Beds Dashboard
- [ ] Port IDs auto-generate correctly (B-201, T-201, etc.)
- [ ] Schema supports complete nomenclature
- [ ] Seed script creates all 72 rooms with devices and ports
- [ ] Dummy devices behave like real hardware
- [ ] Ingestion handles test mode field
- [ ] Excel import documented with templates
- [ ] All documentation complete and accurate

---

## 📝 NOTES

- **Important:** System is for localhost deployment only
- **Installation:** Users run `install_ncs.py` first
- **Data Entry:** Either Excel import OR seed script
- **Devices:** Can be assigned to rooms later from Devices Management
- **MQTT Topics:** Internal concern, not user-facing
- **Control Topics:** User-facing in DeviceControlPanel modal

---

**End of Implementation Plan**
