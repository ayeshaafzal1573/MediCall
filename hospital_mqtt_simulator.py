#!/usr/bin/env python3
"""
Hospital Call System MQTT Simulator with WebSocket Bridge
Publishes realistic dummy data and provides WebSocket interface for dashboard
"""
import paho.mqtt.client as mqtt
import json
import time
import random
import threading
import asyncio
import websockets
import logging
from datetime import datetime
from typing import Set
import signal
import sys
# NEW: Import threading for checking main thread
import threading

# Configure logging
logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class HospitalMQTTWebSocketBridge:
    def __init__(self, broker_host="test.mosquitto.org",
                 broker_port=1883, websocket_port=8765):
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.websocket_port = websocket_port

        try:
            self.mqtt_client = mqtt.Client(
                callback_api_version=mqtt.CallbackAPIVersion.VERSION2)
        except (TypeError, AttributeError):
            self.mqtt_client = mqtt.Client()

        self.mqtt_client.on_connect = self.on_mqtt_connect
        self.mqtt_client.on_disconnect = self.on_mqtt_disconnect

        # For broadcasting MQTT messages to websockets
        self.ws_clients: Set[websockets.WebSocketServerProtocol] = set()

        self.active_calls = {}
        self.running = False

        # Floors config - FIXED DISTRIBUTION
        self.floors = {
            "1": {
                "stations": {
                    "NS1": {
                        "nurses": ["Nurse A", "Nurse B"],
                        "rooms": {
                            f"{str(i).zfill(2)}": {"beds": 1, "toilets": 1}
                            for i in range(1, 19)  # Rooms 01–18, each with 1 bed + 1 toilet
                        },
                    },
                    "NS2": {
                        "nurses": ["Nurse C", "Nurse D"],
                        "rooms": {
                            # 8 rooms with total 27 beds distributed: 3,3,3,4,4,3,3,4
                            "01": {"beds": 3, "toilets": 1},
                            "02": {"beds": 3, "toilets": 1},
                            "03": {"beds": 3, "toilets": 1},
                            "04": {"beds": 4, "toilets": 1},
                            "05": {"beds": 4, "toilets": 1},
                            "06": {"beds": 3, "toilets": 1},
                            "07": {"beds": 3, "toilets": 1},
                            "08": {"beds": 4, "toilets": 1},
                        },
                    },
                }
            },
            "2": {
                "stations": {
                    "NS1": {
                        "nurses": ["Nurse E", "Nurse F"],
                        "rooms": {
                            # 15 rooms with total 22 beds and 16 toilets distributed
                            "01": {"beds": 2, "toilets": 2},
                            "02": {"beds": 2, "toilets": 1},
                            "03": {"beds": 1, "toilets": 1},
                            "04": {"beds": 2, "toilets": 1},
                            "05": {"beds": 1, "toilets": 1},
                            "06": {"beds": 2, "toilets": 1},
                            "07": {"beds": 1, "toilets": 1},
                            "08": {"beds": 2, "toilets": 1},
                            "09": {"beds": 1, "toilets": 1},
                            "10": {"beds": 2, "toilets": 1},
                            "11": {"beds": 1, "toilets": 1},
                            "12": {"beds": 2, "toilets": 1},
                            "13": {"beds": 1, "toilets": 1},
                            "14": {"beds": 2, "toilets": 1},
                            "15": {"beds": 2, "toilets": 1},
                        },
                    }
                }
            },
        }

    # ---------------- MQTT HANDLERS ----------------
    def on_mqtt_connect(self, client, userdata, flags, rc, properties=None):
        if rc == 0:
            logger.info(f"✅ Connected to MQTT broker {self.broker_host}:{self.broker_port}")
        else:
            logger.error(f"❌ MQTT connection failed: {rc}")

    def on_mqtt_disconnect(self, client, userdata, rc, properties=None):
        logger.warning("⚠️ Disconnected from MQTT broker")

    # ---------------- UTILS ----------------
    def get_timestamp(self):
        return datetime.now().isoformat()

    def get_current_shift(self):
        hour = datetime.now().hour
        return "A" if 8 <= hour < 20 else "B"

    def get_random_nurse(self, station):
        return random.choice(station["nurses"])

    async def broadcast_ws(self, message: str):
        """Send a JSON string to all connected websocket clients."""
        if not self.ws_clients:
            return
        dead = []
        for ws in self.ws_clients:
            try:
                await ws.send(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_clients.discard(ws)

    # ---------------- EVENT PUBLISHERS ----------------
    def publish_call(self, floor, station_name, room_id, device_type, device_num):
        station = self.floors[floor]["stations"][station_name]
        nurse = self.get_random_nurse(station)
        payload = {
            "timestamp": self.get_timestamp(),
            "shift": self.get_current_shift(),
            "floor": floor,
            "station": station_name,
            "room_id": room_id,
            "device_type": device_type,
            "device_number": device_num,
            "device_id": f"{room_id}_{device_type}_{device_num}",
            "event": "call",
            "priority": "high" if device_type == "toilet" and random.random() < 0.3 else "normal",
            "assigned_nurse": nurse,
        }
        topic = f"hospital/floor/{floor}/station/{station_name}/room/{room_id}/{device_type}/{device_num}/call"
        self.mqtt_client.publish(topic, json.dumps(payload), qos=1)
        logger.info(f"📞 CALL: Floor {floor} {station_name} Room {room_id} {device_type}-{device_num} → Nurse {nurse}")
        self.active_calls[payload["device_id"]] = datetime.now()
        asyncio.run_coroutine_threadsafe(self.broadcast_ws(json.dumps(payload)), self.loop)

    def publish_reset(self, floor, station_name, room_id, device_type, device_num):
        station = self.floors[floor]["stations"][station_name]
        nurse = self.get_random_nurse(station)
        device_id = f"{room_id}_{device_type}_{device_num}"
        response_time = None
        if device_id in self.active_calls:
            response_time = int((datetime.now() - self.active_calls[device_id]).total_seconds())
            del self.active_calls[device_id]
        payload = {
            "timestamp": self.get_timestamp(),
            "shift": self.get_current_shift(),
            "floor": floor,
            "station": station_name,
            "room_id": room_id,
            "device_type": device_type,
            "device_number": device_num,
            "device_id": device_id,
            "event": "reset",
            "reset_by": nurse,
            "response_time_seconds": response_time,
            "status": "resolved",
        }
        topic = f"hospital/floor/{floor}/station/{station_name}/room/{room_id}/{device_type}/{device_num}/reset"
        self.mqtt_client.publish(topic, json.dumps(payload), qos=1)
        logger.info(f"✅ RESET: Floor {floor} {station_name} Room {room_id} {device_type}-{device_num} by {nurse} ({response_time}s)")
        asyncio.run_coroutine_threadsafe(self.broadcast_ws(json.dumps(payload)), self.loop)

    # ---------------- SIMULATION ----------------
    def simulate_events(self):
        while self.running:
            time.sleep(random.randint(3, 8))
            floor = random.choice(list(self.floors.keys()))
            station_name = random.choice(list(self.floors[floor]["stations"].keys()))
            room_id, config = random.choice(list(self.floors[floor]["stations"][station_name]["rooms"].items()))
            device_type = random.choice(["bed", "toilet"])
            device_num = random.randint(1, config[device_type + "s"]) if config[device_type + "s"] > 0 else 1
            if random.random() < 0.6:
                self.publish_call(floor, station_name, room_id, device_type, device_num)
            elif self.active_calls:
                device_id = random.choice(list(self.active_calls.keys()))
                parts = device_id.split("_")
                room_id, device_type, device_num = parts[0], parts[1], parts[2]
                for f, floor_data in self.floors.items():
                    for s, station_data in floor_data["stations"].items():
                        if room_id in station_data["rooms"]:
                            self.publish_reset(f, s, room_id, device_type, device_num)
                            break

    # ---------------- WEBSOCKET SERVER ----------------
    async def ws_handler(self, websocket):
        logger.info(f"New WS client connected from {websocket.remote_address}")
        self.ws_clients.add(websocket)
        try:
            async for _ in websocket:  # just keep alive
                pass
        finally:
            self.ws_clients.discard(websocket)
            logger.info(f"WS client {websocket.remote_address} disconnected")

    async def start_ws_server(self):
        server = await websockets.serve(self.ws_handler, "0.0.0.0", self.websocket_port)
        logger.info(f"🌐 WebSocket server listening on ws://0.0.0.0:{self.websocket_port}")
        await server.wait_closed()

    # ---------------- START ----------------
    def start(self):
        self.mqtt_client.connect(self.broker_host, self.broker_port, 60)
        self.mqtt_client.loop_start()
        self.running = True
        logger.info("🏥 Hospital Simulation Started")

        # Print configuration summary
        logger.info("📋 Configuration Summary:")
        for floor_id, floor_data in self.floors.items():
            for station_id, station_data in floor_data["stations"].items():
                total_beds = sum(room["beds"] for room in station_data["rooms"].values())
                total_toilets = sum(room["toilets"] for room in station_data["rooms"].values())
                room_count = len(station_data["rooms"])
                logger.info(f"   Floor {floor_id} {station_id}: {room_count} rooms, {total_beds} beds, {total_toilets} toilets")

        sim_thread = threading.Thread(target=self.simulate_events, daemon=True)
        sim_thread.start()

        # Create and run the websocket server in its own event loop thread
        self.loop = asyncio.new_event_loop()
        ws_thread = threading.Thread(
            target=self.loop.run_until_complete,
            args=(self.start_ws_server(),),
            daemon=True,
        )
        ws_thread.start()
        return True

# ---------------- MAIN ----------------
def signal_handler(sig, frame):
    logger.info("\n🛑 Stopping simulation...")
    sys.exit(0)

def main():
    # FIX: Only set signal handler if in main thread to avoid ValueError in threaded/bundled runs
    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGINT, signal_handler)

    # Use default values - no user input needed
    broker_host = "test.mosquitto.org"
    broker_port = 1883
    websocket_port = 8765

    logger.info("🏥 Hospital Call System MQTT + WebSocket Bridge")
    logger.info(f"📡 MQTT Broker: {broker_host}:{broker_port}")
    logger.info(f"🌐 WebSocket Port: {websocket_port}")
    logger.info("=" * 60)

    bridge = HospitalMQTTWebSocketBridge(broker_host, broker_port, websocket_port)
    success = bridge.start()

    if not success:
        logger.error("❌ Failed to start the simulator. Please check your connection settings.")
        sys.exit(1)

    # keep main thread alive
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logger.info("\n🛑 Shutting down gracefully...")
        sys.exit(0)

if __name__ == "__main__":
    main()