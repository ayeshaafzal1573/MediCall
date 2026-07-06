# User Guide — Nurse Calling System (Non-Dev)

---

## Service Manager Menu (NCS Service Manager)

Jab aap NCS Service Manager chalayenge to ye menu dikhega:

### --- INSTALLATION ---

| Option | Kya Hoga | Urdu |
|--------|----------|------|
| **1. Install Prerequisites** | Python, Node.js, PostgreSQL, Mosquitto install hoga | Pehli baar setup ke liye |
| **2. Install NCS Services (Full Installation)** | Full setup — sab kuch install + configure | Poora system ek baar mein |

### --- UPDATES ---

| Option | Kya Hoga | Urdu |
|--------|----------|------|
| **3. Update Frontend & Backend (Skip DB Migrations)** | Sirf Frontend + Backend update, DB nahi badlega | Code update, DB data safe |
| **4. Update Frontend, Backend & Ingestion (Skip DB Migrations)** | Frontend + Backend + Ingestion update, DB nahi badlega | Sab code update |
| **5. Update Backend Only (Skip DB Migrations)** | Sirf Backend update | Sirf backend change |
| **6. Update Frontend Only (Skip DB Migrations)** | Sirf Frontend update | Sirf frontend change |

### --- SERVICE MANAGEMENT ---

| Option | Kya Hoga | Urdu |
|--------|----------|------|
| **7. Start Services** | Backend, Frontend, Ingestion teeno start | Sab ON karo |
| **8. Stop Services** | Teeno band | Sab OFF karo |
| **9. Remove Services** | Services hata deta hai | Uninstall karo |
| **10. Show Service Status** | Kaunsa service chal raha hai dikhata hai | Status check |

### --- MAINTENANCE ---

| Option | Kya Hoga | Urdu |
|--------|----------|------|
| **11. Run Database Migrations & Seed** | DB table update + seed data dalta hai | Seed chalao |
| **12. Open Dashboard** | Browser mein Frontend/Dashboard kholta hai | Dashboard kholo |
| **13. Launch Device Simulator (Test Mode)** | Simulator test mode mein chalta hai — CALL bhej sakte ho | Test simulator |
| **14. Run Migrations + Update All (No Seed)** | DB update + code update, seed nahi chalega | Quick update |
| **15. Launch Device Simulator (Dummy Run)** | **Sirf ek baar status bhejta hai, CALL nahi** — ye check karta hai ke MQTT connection theek hai ya nahi | Dummy test |
| **16. Exit** | Service Manager band | Bahar niklo |

---

## Device Simulator Menu (Options 13/15 se launch)

Jab simulator chalta hai to ye options milte hain:

| Option | English | Urdu |
|--------|---------|------|
| **1 CALL** | CALL on one bed | Ek bed se CALL |
| **2 RESET** | End one bed call | Ek bed ki CALL khatam |
| **3 STATUS** | Check one device | Ek device ka status dekho |
| **4 BEAT** | Wake up one device | Ek device ONLINE karo |
| **5 BEAT ALL** | Wake up ALL devices | Sare devices ONLINE karo |
| **6 CALL ALL** | Trigger ALL bed calls | Sare beds se CALL karo |
| **7 SHOW DEVICES** | List of all devices | Sare devices ki list |
| **8 RESET ALL** | End ALL calls | Sari calls khatam karo |
| **9 REMARKS TEST** | Full test: CALL → wait → RESET → check remarks | Remarks ka poora test |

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
- Run BEAT ALL first
- Check Mosquitto broker is running
- Check backend is running

### "CALL not showing on LED Dashboard"
- Device must have Room assigned in Admin Panel
- Or run seed from Service Manager Option 11

### "Remarks modal not appearing"
- Response time must be > 5 min (300 seconds default)
- Admin can change threshold in Settings → Shift Timings → SNI Remarks Threshold
- Use Option 9 for automatic test

### "Simulator shows error connecting to broker"
- Check Mosquitto is installed and running
- Run as Administrator on Windows
- Check Windows Firewall for port 1883

### "Option 15 (Dummy Run) kya karta hai?"
Sirf **ek baar** sab devices ka status publish karta hai, phir exit ho jata hai. CALL nahi bhejta. Ye sirf check karne ke liye hai ke MQTT broker aur backend ke beech connection sahi hai ya nahi.

---

## Note
This system is for **testing and development**. It does NOT connect to real hospital hardware. It mimics what real bedside devices send to the MQTT broker.
