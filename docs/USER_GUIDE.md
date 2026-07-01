# User Guide — Device Simulator (Non-Dev)

## Installation
1. Download `device_simulator.exe`
2. Double-click to run — Console window opens automatically

---

## Menu Options

### 1 — CALL (Single Device Single Unit)
Manual trigger — select device, unit, then CALL event.

### 2 — RESET (Single Device Single Unit)
Manual trigger — select device, unit, then RESET event (ends the call).

### 3 — STATUS (Single Device)
Shows real-time status for one device.

### 4 — BEAT (Single Device)
Sends heartbeat for one device (brings it ONLINE).

### 5 — BEAT ALL
Sends heartbeat for ALL devices at once. Use this first when starting — all devices go ONLINE.

### 6 — CALL ALL
Sends CALL event on every port of every device simultaneously. Test the full system in one click.

### 7 — SHOW DEVICES
Displays list of all simulated devices (D-201..D-303) with their Ward and Room info.

### 8 — RESET ALL
Resets (ends) all active calls on every port of every device. Use after CALL ALL to test resolution flow.

### 9 — REMARKS TEST (Full Flow)
Automated test:
1. CALL all devices
2. Wait 10 seconds
3. RESET all
4. Login as SNI and logout — Remarks Required modal should appear

---

## What Each Option is For (Non-Dev Explanation)

| Option | English | Urdu |
|--------|---------|------|
| 1 CALL | Test one bed call | Ek bed se CALL test |
| 2 RESET | End one bed call | Ek bed ki CALL khatam |
| 3 STATUS | Check one device | Ek device ka status |
| 4 BEAT | Wake up one device | Ek device ko ONLINE karo |
| 5 BEAT ALL | Wake up ALL devices | Sare devices ko ONLINE karo |
| 6 CALL ALL | Trigger all bed calls | Sare beds se CALL karo |
| 7 SHOW DEVICES | Show device list | Sare devices ki list |
| 8 RESET ALL | End all calls | Sari calls khatam karo |
| 9 REMARKS TEST | Full test with remarks | Remarks feature ka test |

---

## Expected Behavior After Each Option

### After BEAT ALL (Option 5)
- All devices show ONLINE in Admin Panel → Devices
- LED Dashboard shows devices as connected

### After CALL ALL (Option 6)
- All beds show CALL status on LED Dashboard
- Overview Dashboard shows active calls
- Audio notification plays (if configured)

### After RESET ALL (Option 8)
- Calls become RESOLVED
- Response time calculated
- If response time > 5 min → SNI must add remarks before logout

### After REMARKS TEST (Option 9)
1. Calls triggered and resolved automatically
2. Login as SNI → Click Logout
3. Modal appears — type remark and Save
4. After saving all, logout succeeds

---

## Troubleshooting

### "No devices showing ONLINE"
- Run Option 5 (BEAT ALL) first
- Check Mosquitto broker is running
- Check backend is running on port 3000

### "CALL not showing on LED Dashboard"
- Device must have Room assigned in Admin Panel
- Or run seed: `npx prisma db seed` from backend folder

### "Remarks modal not appearing"
- Response time must be > 5 min (300 seconds default)
- Or admin can change threshold in Settings → Shift Timings → SNI Remarks Threshold
- Use Option 9 for automatic test

### "Simulator shows error connecting to broker"
- Check Mosquitto is installed and running
- Run as Administrator on Windows
- Check Windows Firewall for port 1883

---

## Note
This simulator is for **testing and development only**. It does NOT connect to real hospital hardware. It mimics what real bedside devices send to the MQTT broker.
