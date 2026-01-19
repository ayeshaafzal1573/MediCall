# 🏥 Nurse Calling System (Asani Health)

A comprehensive nurse calling system with real-time MQTT data ingestion, WebSocket communication, and a React-based dashboard.

---

## 📋 Installation & Setup

### Prerequisites

Before starting, ensure you have the following installed:
- **Python 3.x** (required for installation script and ingestion)
- **Node.js 18.x or higher** (required for backend and frontend)
  - Check version: `node --version`
  - Download from: https://nodejs.org/
- **npm** (comes with Node.js)
  - Check version: `npm --version`

**Note:** The installation script (`install_ncs.py`) will automatically install PostgreSQL and Mosquitto if they are not already installed.

---

Follow these steps **in order** to install and run the system:

### Step 1: Install Required Software

Run the installation script to automatically install PostgreSQL, Mosquitto MQTT broker, and set up the database:

```bash
python install_ncs.py
```

This script will:
- Install PostgreSQL database
- Install Mosquitto MQTT broker
- Create the database schema
- Configure MQTT broker
- Run Prisma migrations (includes `npx prisma generate`)

**Note:** The installation may take a few minutes. Please wait for it to complete.

---

### Step 2: Backend Setup

Navigate to the backend directory and install dependencies:

```bash
cd backend
npm install
```

Generate Prisma Client (required before seeding or running the server):

```bash
npx prisma generate
```

**Note:** If you ran `install_ncs.py` in Step 1, Prisma Client was already generated. However, you should still run this command if setting up manually or after pulling new schema changes.

**Important:** You **must** run the database seed to create initial data and users:

```bash
npm run seed
```

This will create:
- Default floors, stations, and rooms
- Initial user accounts with credentials (see below)

After seeding, start the backend server:

```bash
npm run dev
```

The backend will run on `http://localhost:3000` (or the port configured in your environment).

---

### Step 3: Frontend Setup

Open a **new terminal window** and navigate to the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

The frontend will run on `http://localhost:5173` (default Vite port).

Open your browser and navigate to `http://localhost:5173` to access the dashboard.

---

### Step 4: Ingestion Script Setup

Open **another terminal window** and navigate to the ingestion-script directory:

```bash
cd ingestion-script
```

Install Python dependencies:

```bash
pip install -r requirements.txt
```

Run the ingestion script:

```bash
python ingestion.py
```

This script will:
- Connect to the MQTT broker
- Listen for device messages
- Ingest data into the PostgreSQL database

---

## 🔐 Default Login Credentials

After running `npm run seed` in the backend, the following users are created:

### Admin User
- **Email:** `admin@ncs.com`
- **Password:** `admin123`
- **Role:** ADMIN (Full system access)

### House of Nursing (HON)
- **Email:** `hon@ncs.com`
- **Password:** `hon123`
- **Role:** HOUSE_OF_NURSING

### House Nursing (HN)
- **Email:** `hn@ncs.com`
- **Password:** `hn123`
- **Role:** HOUSE_NURSING

### Shift In-charge (SI)
- **Email:** `shift@ncs.com`
- **Password:** `shift123`
- **Role:** SHIFT_INCHARGE

## 🛠️ System Architecture

- **Backend:** Node.js with Fastify, Prisma ORM, PostgreSQL
- **Frontend:** React.js with Vite, Tailwind CSS
- **MQTT Broker:** Mosquitto (port 1883)
- **Database:** PostgreSQL (port 5432)
- **Ingestion:** Python script for MQTT data processing

---

## 📝 Notes

- Make sure PostgreSQL and Mosquitto services are running before starting the backend and ingestion script
- The backend must be running before starting the frontend
- The ingestion script should run continuously to process MQTT messages
- All three services (backend, frontend, ingestion) should run simultaneously for full functionality

---

## 🐛 Troubleshooting

- **Database connection errors:** Ensure PostgreSQL is installed and the service is running
- **MQTT connection errors:** Verify Mosquitto is installed and the service is running
- **Port already in use:** Check if another application is using ports 3000, 5173, or 1883
