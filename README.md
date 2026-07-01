# Nurse Calling System (NCS)

---

## 📋 Overview

The **Nurse Calling System (NCS)** is a real-time hospital communication platform designed to streamline nurse-patient communication. It provides monitoring, analytics, and management of nurse call events across hospital wards and departments.

### Key Features

- 🔔 **Real-time Call Monitoring** – Instant notifications when patients press call buttons
- ⏱️ **Response Time Tracking** – Monitor and analyze nurse response times
- 🏥 **Multi-Ward Support** – Manage multiple wards/stations from a single dashboard
- 📊 **Shift-Based Reporting** – Track performance across Morning, Evening, and Night shifts
- 🔄 **Offline Data Sync** – Automatic data recovery when devices reconnect
- 📥 **Export Capabilities** – Export reports to PDF and Excel formats
- 📺 **Configurable LED Display** – Wall-mounted monitor with customizable urgency thresholds
- 🔐 **Role-Based Access Control** – Customizable roles with granular permissions

---

## 🖥️ System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Frontend (React + Vite)                   │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐│
│  │ Overview │ │   LED    │ │Frequency │ │ Response Time    ││
│  │Dashboard │ │Dashboard │ │Dashboard │ │ Dashboard        ││
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘│
│  ┌──────────────────────────────────────────────────────────┐│
│  │                    Admin Panel                            ││
│  │ Devices | Beds | Rooms | Wards | Floors | Staff | Roles ││
│  │ Staff Activity Report | Shift Timings & LED Config       ││
│  └──────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                 Backend (Node.js + Express)                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐│
│  │   REST   │ │WebSocket │ │   MQTT   │ │    Prisma ORM    ││
│  │   API    │ │  Server  │ │  Client  │ │                  ││
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘│
└─────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
      ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
      │  PostgreSQL  │ │   Mosquitto  │ │   NCS        │
      │   Database   │ │ MQTT Broker  │ │   Devices    │
      └──────────────┘ └──────────────┘ └──────────────┘
```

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

## 👥 User Roles

| Role                | Code  | Access Level | Description              |
| ------------------- | ----- | ------------ | ------------------------ |
| **Administrator**   | ADMIN | 100          | Full system access       |
| **Head of Nursing** | HON   | 80           | Hospital-wide monitoring |
| **Head Nurse**      | HN    | 60           | Ward-level supervision   |
| **Shift Incharge**  | SNI   | 40           | Shift-level supervision  |

---

## 🚀 Quick Start

### Prerequisites

- Node.js v18+
- PostgreSQL 15+
- Mosquitto MQTT Broker

### Installation

```bash
# Clone the repository
git clone https://github.com/Asani-io/Nurse-Calling-System.git
cd Nurse-Calling-System

# Install backend dependencies
cd backend
npm install

# Setup database
npx prisma generate
npx prisma migrate deploy
npx prisma db seed

# Install frontend dependencies
cd ../frontend
npm install
```

### Running the Application

```bash
# Terminal 1: Start backend
cd backend
npm run dev

# Terminal 2: Start frontend
cd frontend
npm run dev
```

Access the application at: `http://localhost:5173`

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action             |
| -------- | ------------------ |
| `Ctrl+S` | Exit LED Dashboard |
| `Ctrl+B` | Toggle Sidebar     |
| `F5`     | Refresh page       |
| `Esc`    | Close modal/popup  |

---

## 📖 Documentation

- **[User Guide](docs/NCS_User_Guide.html)** – Comprehensive user documentation
- **[Deployment Guide](DEPLOYMENT_GUIDE.md)** – Production deployment instructions
- **[Build Instructions](BUILD_INSTRUCTIONS.md)** – Building the application
- **[Quick Start](QUICK_START.md)** – Getting started guide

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

## 📄 License

© 2026 Asani.io - All Rights Reserved
