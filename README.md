# 🏥 Nurse Calling System (Asani Health)

This project is a **Proof of Concept (POC)** health dashboard that visualizes hospital metrics in real-time using **MQTT** and **WebSocket** communication.  

It consists of:
- A **Python backend** (`hospital_mqtt_simulator.py`) that simulates hospital MQTT data and serves it via WebSocket.  
- A **React.js frontend** (`frontend-dashboard`) that displays live insights like Overview, LED Dashboard, Call Frequency, and Call Response Time.

---

## 🚀 Project Structure

```

Nurse-Calling-System/
├── hospital_mqtt_simulator.py    # Python MQTT & WebSocket simulator (backend)
└──frontend-dashboard/           # React frontend dashboard

````

---

## ⚙️ Prerequisites

Before running the project, ensure you have the following installed:

- [Python 3.8+](https://www.python.org/downloads/)
- [Node.js 18+](https://nodejs.org/en/download/)
- npm (comes with Node.js)

---

## 🧠 Backend Setup

1. Open your terminal and navigate to the project root folder:
   ```bash
   cd Nurse-Calling-System
   pip install paho-mqtt websockets asyncio typing-extensions json5
   ```

2. Run the MQTT simulator (backend):

   ```bash
   python hospital_mqtt_simulator.py
   ````

> This will start a WebSocket server and simulate hospital call data pushed via MQTT.

## Create .exe file 

1. Open your terminal and navigate to the project root folder:
   ```bash
   cd Nurse-Calling-System
   ```

2. Run : 
   ```bash
   pyinstaller --clean --onefile --icon=icon.ico --add-data "hospital_mqtt_simulator.py;." --add-data "frontend-dashboard;frontend-dashboard" --name "AsaniHealth" --hidden-import=paho.mqtt --hidden-import=websockets launcher.py
   ````

> This will takes 3-5 minutes to create a .exe in the dist folder then Run the .exe file it will start frontend & backend scripts runs at localhost:5173

---

## 💻 Frontend Setup

1. Navigate to the React dashboard folder:

   ```bash
   cd frontend-dashboard
   ````

2. Install dependencies:

   ```bash
   npm install
   ````

3. Start the development server:

   ```bash
   npm run dev
   ````

4. Open the browser and visit:

   ```bash
   http://localhost:5173/
   ````

---

## 🧩 Features

* ✅ Real-time data streaming using WebSocket
* ✅ Dummy data simulation using MQTT
* ✅ Overview dashboard
* ✅ LED dashboard visualization
* ✅ Call frequency analytics
* ✅ Response time insights

---

## 🧠 Notes

* Ensure the backend (`hospital_mqtt_simulator.py`) is **running before** starting the frontend, so the dashboard can receive real-time data.
* You can modify the dummy MQTT data or simulation logic in `hospital_mqtt_simulator.py`.

---

## 🛠️ Tech Stack

| Layer         | Technology                   |
| ------------- | ---------------------------- |
| Frontend      | React.js, Vite, Tailwind CSS |
| Backend       | Python, paho-mqtt, WebSocket |
| Communication | MQTT + WebSocket             |
| Data Type     | JSON                         |
