# Excel Import Guide - Nurse Calling System

## Overview

This guide explains how to import hospital data (Floors, Stations, Rooms, Devices) into the Nurse Calling System using Excel files.

---

## Excel File Structure

### Required Sheets

Your Excel file must contain the following sheets (exact names):

1. **Floors** - Hospital floors
2. **Stations** - Wards/Nursing stations
3. **Rooms** - Patient rooms
4. **Devices** (Optional) - Hardware devices

---

## Sheet 1: Floors

### Columns

| Column      | Type    | Required | Description                   | Example                       |
| ----------- | ------- | -------- | ----------------------------- | ----------------------------- |
| floorNumber | Text    | ✅       | Floor number                  | "1", "2", "G"                 |
| name        | Text    | ❌       | Descriptive name              | "First Floor", "Ground Floor" |
| isActive    | Boolean | ❌       | Active status (default: true) | "true", "false"               |

### Example

| floorNumber | name         | isActive |
| ----------- | ------------ | -------- |
| 1           | First Floor  | true     |
| 2           | Second Floor | true     |

---

## Sheet 2: Stations

### Columns

| Column      | Type    | Required | Description                   | Example              |
| ----------- | ------- | -------- | ----------------------------- | -------------------- |
| floorNumber | Text    | ✅       | Reference to Floor            | "1", "2"             |
| name        | Text    | ✅       | Station/Ward name             | "Ward-1", "ICU"      |
| description | Text    | ❌       | Description                   | "Private rooms ward" |
| screenName  | Text    | ❌       | Display name for LED screens  | "Ward 1 Display"     |
| isActive    | Boolean | ❌       | Active status (default: true) | "true", "false"      |

### Example

| floorNumber | name   | description   | screenName     | isActive |
| ----------- | ------ | ------------- | -------------- | -------- |
| 1           | Ward-1 | Private rooms | Ward 1 Display | true     |
| 1           | Ward-2 | Semi-private  | Ward 2 Display | true     |
| 2           | Ward-3 | General wards | Ward 3 Display | true     |

---

## Sheet 3: Rooms

### Columns

| Column      | Type    | Required | Description                   | Example            |
| ----------- | ------- | -------- | ----------------------------- | ------------------ |
| stationName | Text    | ✅       | Reference to Station          | "Ward-1"           |
| roomNumber  | Text    | ✅       | Room number                   | "201", "252"       |
| roomType    | Text    | ✅       | Room type (see below)         | "PRIVATE_ROOM"     |
| displayName | Text    | ❌       | Custom display name           | "Private Room 201" |
| isActive    | Boolean | ❌       | Active status (default: true) | "true"             |

### Valid Room Types

| Room Type        | Description                           |
| ---------------- | ------------------------------------- |
| `PRIVATE_ROOM`   | Private room with single bed + toilet |
| `SEMI_PRIVATE_M` | Semi-private bed for male patients    |
| `SEMI_PRIVATE_F` | Semi-private bed for female patients  |
| `GENERAL_WARD_M` | General ward for male patients        |
| `GENERAL_WARD_F` | General ward for female patients      |
| `GENERAL_WARD`   | General ward (unspecified)            |

### Example

| stationName | roomNumber | roomType       | displayName           | isActive |
| ----------- | ---------- | -------------- | --------------------- | -------- |
| Ward-1      | 201        | PRIVATE_ROOM   | Private Room 201      | true     |
| Ward-1      | 202        | PRIVATE_ROOM   | Private Room 202      | true     |
| Ward-2      | 252        | SEMI_PRIVATE_M | Semi-Pvt Bed Male 252 | true     |
| Ward-3      | 351        | GENERAL_WARD   | General Ward 351      | true     |

---

## Sheet 4: Devices (Optional)

**Note:** If not provided, devices can be created manually via the admin panel or assigned later.

### Columns

| Column      | Type   | Required | Description                     | Example               |
| ----------- | ------ | -------- | ------------------------------- | --------------------- |
| deviceId    | Text   | ✅       | Device ID (D-{room})            | "D-201"               |
| roomNumber  | Text   | ✅       | Reference to Room               | "201"                 |
| displayName | Text   | ❌       | Custom display name             | "Device for Room 201" |
| totalPorts  | Number | ❌       | Total ports (default: 6)        | 6                     |
| status      | Text   | ❌       | Device status (default: ACTIVE) | "ACTIVE"              |

### Valid Device Status Values

- `ACTIVE` - Device is active
- `INACTIVE` - Device is inactive
- `MAINTENANCE` - Under maintenance
- `RETIRED` - Decommissioned

### Example

| deviceId | roomNumber | displayName         | totalPorts | status |
| -------- | ---------- | ------------------- | ---------- | ------ |
| D-201    | 201        | Device for Room 201 | 6          | ACTIVE |
| D-202    | 202        | Device for Room 202 | 6          | ACTIVE |
| D-252    | 252        | Device for Room 252 | 6          | ACTIVE |

---

## Nomenclature Rules

### Device ID Format

```
Format: D-{RoomNumber}
Examples: D-201, D-252, D-301

For rare cases with 2 devices per room:
Format: D-{RoomNumber}{Letter}
Examples: D-201A, D-201B
```

### Port ID Format (Auto-generated)

```
Bed Port:    B-{RoomNumber}  → B-201, B-252
Toilet Port: T-{RoomNumber}  → T-201, T-252
Shared Toilet: T-{SpecialID} → T-001, T-002, T-252
```

### MQTT Topics (Auto-generated)

```
Status Topic: ah/2/NCS/{DeviceID}/s
Example: ah/2/NCS/D-201/s

Event Topic: ah/2/NCS/{DeviceID}/{PortNumber}/t
Example: ah/2/NCS/D-201/1/t (Bed)
Example: ah/2/NCS/D-201/2/t (Toilet)
```

---

## Import Process

### Step 1: Prepare Excel File

1. Download the template: `excel-templates/NCS_Import_Template.xlsx`
2. Fill in your data following the structure above
3. Save the file

### Step 2: Import via Admin Panel

1. Login as **Admin** (admin@ncs.com)
2. Navigate to appropriate dashboard:
   - Floors → Import in Floors section
   - Stations → Import in Stations section
   - Rooms → Import in Rooms section
   - Devices → Import in Devices section
3. Click **"Import Excel"** button
4. Select your prepared Excel file
5. Review the import summary
6. Confirm import

### Step 3: Verify Import

1. Check that all records were created
2. Verify relationships (Room → Station → Floor)
3. Check for any error messages
4. Manually fix any issues if needed

---

## Example Complete Excel File

### Floors Sheet

```
floorNumber | name
1          | First Floor
2          | Second Floor
```

### Stations Sheet

```
floorNumber | name    | description
1          | Ward-1  | Private rooms
1          | Ward-2  | Semi-private
2          | Ward-3  | General wards
```

### Rooms Sheet

```
stationName | roomNumber | roomType
Ward-1     | 201        | PRIVATE_ROOM
Ward-1     | 202        | PRIVATE_ROOM
Ward-2     | 252        | SEMI_PRIVATE_M
Ward-3     | 301        | GENERAL_WARD
```

### Devices Sheet (Optional)

```
deviceId | roomNumber | totalPorts | status
D-201   | 201        | 6          | ACTIVE
D-202   | 202        | 6          | ACTIVE
D-252   | 252        | 6          | ACTIVE
```

---

## Common Issues & Solutions

### Issue 1: "Floor not found"

**Solution:** Ensure Floor is imported before Stations

### Issue 2: "Station not found"

**Solution:** Ensure Station is imported before Rooms

### Issue 3: "Invalid room type"

**Solution:** Use exact RoomType values (case-sensitive):

- ✅ `PRIVATE_ROOM`
- ❌ `Private Room`
- ❌ `private_room`

### Issue 4: "Device ID already exists"

**Solution:** Device IDs must be unique. Use D-{room}A, D-{room}B for multiple devices

### Issue 5: "Room not found"

**Solution:** Ensure Room is imported before assigning Devices

---

## Import Order

**IMPORTANT:** Import sheets in this order:

1. **Floors** first
2. **Stations** second (references Floors)
3. **Rooms** third (references Stations)
4. **Devices** last (references Rooms)

---

## Download Templates

Pre-configured Excel templates are available in:

```
excel-templates/
├── NCS_Import_Template.xlsx (blank template)
├── NCS_Sample_Data.xlsx (example with 10 rooms)
└── NCS_Complete_Hospital.xlsx (complete 109 rooms from seed)
```

---

## Need Help?

- Contact system administrator
- Check logs in admin panel
- Review database directly via Prisma Studio: `npx prisma studio`

---

**Last Updated:** 2026-01-06  
**Version:** 2.0
