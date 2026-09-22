# MediCall — Nurse Calling System

---

## 📋 Overview

**MediCall** is a hospital nurse-calling dashboard that monitors, analyses, and manages patient call events across wards and departments — with real-time LED displays, response-time analytics, and a full admin panel.

> ⚡ This build is **fully static**: there is no backend, database, or MQTT broker. All data is generated in-browser from realistic seed data and a built-in live-call simulator, so the app behaves like a live hospital system while running anywhere (any static host, `file://` not required but any web server works).

### Key Features

- 🔔 **Real-time Call Monitoring** – Instant notifications when patients press call buttons
- ⏱️ **Response Time Tracking** – Monitor and analyze nurse response times
- 🏥 **Multi-Ward Support** – Manage multiple wards/stations from a single dashboard
- 📊 **Shift-Based Reporting** – Track performance across Morning, Evening, and Night shifts
- 📥 **Export Capabilities** – Export reports to PDF and Excel formats
- 📺 **Configurable LED Display** – Wall-mounted monitor with customizable urgency thresholds
- 🔐 **Role-Based Access Control** – Roles with granular permissions

---

## 🖥️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│               MediCall (React + Vite, static)               │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐│
│  │ Overview │ │   LED    │ │Frequency │ │ Response Time    ││
│  │Dashboard │ │Dashboard │ │Dashboard │ │ Dashboard        ││
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘│
│  ┌──────────────────────────────────────────────────────────┐│
│  │                    Admin Panel                            ││
│  │ Devices | Beds | Rooms | Wards | Floors | Staff | Roles ││
│  │ Staff Activity Report | Shift Timings & LED Config       ││
│  └──────────────────────────────────────────────────────────┘│
│                ┌────────────────────────────┐               │
│                │  In-memory data store      │               │
│                │  (mock.ts) + live-call     │               │
│                │  simulator (websocket.ts)  │               │
│                └────────────────────────────┘               │
└─────────────────────────────────────────────────────────────┘
```

Everything lives in the browser (`frontend/src/services/`):

- **`mock.ts`** – Seeded hospital dataset (users, floors, wards, rooms, devices, ~30 days of call history) plus the helper functions that build the "live" feed.
- **`api.ts`** – Drop-in replacement for the old REST client; every component still calls the same `apiService.*` methods, now against memory.
- **`websocket.ts`** – Simulated WebSocket that emits realistic call events every few seconds while a dashboard is open.

---

## 📱 Dashboards

### Regular Dashboards (All Users)

| Dashboard               | Description                                              |
| ----------------------- | -------------------------------------------------------- |
| **Overview**            | Main dashboard with active calls, KPIs, and call history |
| **LED Dashboard**       | Full-screen real-time monitor for nurse stations         |
| **Calls Frequency**     | Analytics on call patterns with charts and trends        |
| **Calls Response Time** | Response time analytics and performance metrics          |

### Admin Panel (Administrators Only)

| Section                        | Description                                  |
| ------------------------------ | -------------------------------------------- |
| **Devices Management**         | Manage NCS devices, view status              |
| **Beds Management**            | Assign beds/ports to devices                 |
| **Rooms Management**           | Manage hospital rooms and room types         |
| **Wards Management**           | Manage nursing stations/wards                |
| **Floors Management**          | Manage hospital floors                       |
| **Staff Management**           | Manage user accounts and assignments         |
| **Staff Roles**                | Configure role permissions and access levels |
| **Staff Activity Report**      | View login/logout activity logs              |
| **Shift Timings & LED Config** | Configure shifts and LED display thresholds  |

---

## 👥 Demo Accounts

Every seeded account uses the same password: **`MediCall@123`**

| Role                | Email                                    | Access Level |
| ------------------- | ---------------------------------------- | ------------ |
| **Administrator**   | `admin@medicall.demo`                    | Full access  |
| **Head of Nursing** | `hon@medicall.demo`                      | Hospital-wide monitoring |
| **Head Nurse**      | `hn.*@medicall.demo` (e.g. `hn.icu`)     | Ward-level supervision |
| **Shift Incharge**  | `sni.*.*@medicall.demo`                  | Shift-level supervision |

Admin logs straight into the **Beds** management tab; other roles land on the **Overview** dashboard.

---

## 🚀 Quick Start

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Building for Production

```bash
npm run build      # outputs to frontend/dist
npm run preview    # serve the built bundle locally
```

The `dist/` folder is fully static — deploy it to any web server or CDN.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action             |
| -------- | ------------------ |
| `Ctrl+S` | Exit LED Dashboard |
| `Ctrl+B` | Toggle Sidebar     |
| `F5`     | Refresh page       |
| `Esc`    | Close modal/popup  |

---

## 🏥 Room Types

| Code           | Name                | Short Name   |
| -------------- | ------------------- | ------------ |
| PRIVATE_ROOM   | Private Room        | Pvt. Room    |
| SEMI_PRIVATE_M | Semi-Private Male   | S-Pvt Bed-M  |
| SEMI_PRIVATE_F | Semi-Private Female | S-Pvt Bed-F  |
| GENERAL_WARD_M | General Ward Male   | GW-M         |
| GENERAL_WARD_F | General Ward Female | GW-F         |
| GENERAL_WARD   | General Ward        | General Ward |

---

## ⚠️ Note on Data

All data is simulated client-side and resets when you refresh the page. Changes you make in the admin panel are kept in memory for the current session only.