#!/usr/bin/env python3
"""
Hospital Call System MQTT Simulator with WebSocket Bridge
Publishes realistic dummy data with actual hospital nomenclature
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

        # Hospital configuration with actual nomenclature
        self.floors = {
            "1": {
                "stations": {
                    "Ward-1": {
                        "nurses": ["Nurse A", "Nurse B"],
                        "rooms": {
                            # Private rooms 201-220, each with 1 bed + 1 toilet
                            "201": {"type": "Pvt. Room", "beds": [{"id": "B-201"}], "toilets": [{"id": "T-201"}]},
                            "202": {"type": "Pvt. Room", "beds": [{"id": "B-202"}], "toilets": [{"id": "T-202"}]},
                            "203": {"type": "Pvt. Room", "beds": [{"id": "B-203"}], "toilets": [{"id": "T-203"}]},
                            "204": {"type": "Pvt. Room", "beds": [{"id": "B-204"}], "toilets": [{"id": "T-204"}]},
                            "205": {"type": "Pvt. Room", "beds": [{"id": "B-205"}], "toilets": [{"id": "T-205"}]},
                            "206": {"type": "Pvt. Room", "beds": [{"id": "B-206"}], "toilets": [{"id": "T-206"}]},
                            "207": {"type": "Pvt. Room", "beds": [{"id": "B-207"}], "toilets": [{"id": "T-207"}]},
                            "208": {"type": "Pvt. Room", "beds": [{"id": "B-208"}], "toilets": [{"id": "T-208"}]},
                            "209": {"type": "Pvt. Room", "beds": [{"id": "B-209"}], "toilets": [{"id": "T-209"}]},
                            "212": {"type": "Pvt. Room", "beds": [{"id": "B-212"}], "toilets": [{"id": "T-212"}]},
                            "213": {"type": "Pvt. Room", "beds": [{"id": "B-213"}], "toilets": [{"id": "T-213"}]},
                            "214": {"type": "Pvt. Room", "beds": [{"id": "B-214"}], "toilets": [{"id": "T-214"}]},
                            "215": {"type": "Pvt. Room", "beds": [{"id": "B-215"}], "toilets": [{"id": "T-215"}]},
                            "216": {"type": "Pvt. Room", "beds": [{"id": "B-216"}], "toilets": [{"id": "T-216"}]},
                            "217": {"type": "Pvt. Room", "beds": [{"id": "B-217"}], "toilets": [{"id": "T-217"}]},
                            "218": {"type": "Pvt. Room", "beds": [{"id": "B-218"}], "toilets": [{"id": "T-218"}]},
                            "219": {"type": "Pvt. Room", "beds": [{"id": "B-219"}], "toilets": [{"id": "T-219"}]},
                            "220": {"type": "Pvt. Room", "beds": [{"id": "B-220"}], "toilets": [{"id": "T-220"}]},
                        },
                    },
                    "Ward-2": {
                        "nurses": ["Nurse C", "Nurse D"],
                        "rooms": {
                            # S-Pvt Bed-M (252-254) - 3 beds, shared toilet T-252
                            "252": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-252"}], "toilets": [{"id": "T-252"}]},
                            "253": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-253"}], "toilets": []},
                            "254": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-254"}], "toilets": []},
                            
                            # S-Pvt Bed-F (255-257) - 3 beds, shared toilet T-255
                            "255": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-255"}], "toilets": [{"id": "T-255"}]},
                            "256": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-256"}], "toilets": []},
                            "257": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-257"}], "toilets": []},
                            
                            # GW-F (258-260) - 4 beds, shared toilet T-258
                            "258": {"type": "GW-F", "beds": [{"id": "B-258"}], "toilets": [{"id": "T-258"}]},
                            "259": {"type": "GW-F", "beds": [{"id": "B-259"}], "toilets": []},
                            "260": {"type": "GW-F", "beds": [{"id": "B-260"}], "toilets": []},
                            "261": {"type": "GW-F", "beds": [{"id": "B-261"}], "toilets": []},
                            
                            # GW-M (262-265) - 4 beds, shared toilet T-262
                            "262": {"type": "GW-M", "beds": [{"id": "B-262"}], "toilets": [{"id": "T-262"}]},
                            "263": {"type": "GW-M", "beds": [{"id": "B-263"}], "toilets": []},
                            "264": {"type": "GW-M", "beds": [{"id": "B-264"}], "toilets": []},
                            "265": {"type": "GW-M", "beds": [{"id": "B-265"}], "toilets": []},
                            
                            # GW-F (270-273) - 3 beds, shared toilet T-270
                            "270": {"type": "GW-F", "beds": [{"id": "B-270"}], "toilets": [{"id": "T-270"}]},
                            "271": {"type": "GW-F", "beds": [{"id": "B-271"}], "toilets": []},
                            "272": {"type": "GW-F", "beds": [{"id": "B-272"}], "toilets": []},
                            "273": {"type": "GW-F", "beds": [{"id": "B-273"}], "toilets": []},
                            
                            # S-Pvt Bed-F (274-276) - 3 beds, shared toilet T-274
                            "274": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-274"}], "toilets": [{"id": "T-274"}]},
                            "275": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-275"}], "toilets": []},
                            "276": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-276"}], "toilets": []},
                            
                            # S-Pvt Bed-F (277-279) - 3 beds, shared toilet T-277
                            "277": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-277"}], "toilets": [{"id": "T-277"}]},
                            "278": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-278"}], "toilets": []},
                            "279": {"type": "S-Pvt Bed-F", "beds": [{"id": "B-279"}], "toilets": []},
                            
                            # S-Pvt Bed-M (280-282) - 4 beds, shared toilet T-280
                            "280": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-280"}], "toilets": [{"id": "T-280"}]},
                            "281": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-281"}], "toilets": []},
                            "282": {"type": "S-Pvt Bed-M", "beds": [{"id": "B-282"}], "toilets": []},
                        },
                    }
                }
            },
            "2": {
                "stations": {
                    "Ward-3": {
                        "nurses": ["Nurse E", "Nurse F"],
                        "rooms": {
                            # Private rooms 301-314, each with 1 bed + 1 toilet
                            "301": {"type": "Pvt. Room", "beds": [{"id": "B-301"}], "toilets": [{"id": "T-301"}]},
                            "302": {"type": "Pvt. Room", "beds": [{"id": "B-302"}], "toilets": [{"id": "T-302"}]},
                            "303": {"type": "Pvt. Room", "beds": [{"id": "B-303"}], "toilets": [{"id": "T-303"}]},
                            "304": {"type": "Pvt. Room", "beds": [{"id": "B-304"}], "toilets": [{"id": "T-304"}]},
                            "305": {"type": "Pvt. Room", "beds": [{"id": "B-305"}], "toilets": [{"id": "T-305"}]},
                            "306": {"type": "Pvt. Room", "beds": [{"id": "B-306"}], "toilets": [{"id": "T-306"}]},
                            "307": {"type": "Pvt. Room", "beds": [{"id": "B-307"}], "toilets": [{"id": "T-307"}]},
                            "308": {"type": "Pvt. Room", "beds": [{"id": "B-308"}], "toilets": [{"id": "T-308"}]},
                            "309": {"type": "Pvt. Room", "beds": [{"id": "B-309"}], "toilets": [{"id": "T-309"}]},
                            "310": {"type": "Pvt. Room", "beds": [{"id": "B-310"}], "toilets": [{"id": "T-310"}]},
                            "311": {"type": "Pvt. Room", "beds": [{"id": "B-311"}], "toilets": [{"id": "T-311"}]},
                            "312": {"type": "Pvt. Room", "beds": [{"id": "B-312"}], "toilets": [{"id": "T-312"}]},
                            "313": {"type": "Pvt. Room", "beds": [{"id": "B-313"}], "toilets": [{"id": "T-313"}]},
                            "314": {"type": "Pvt. Room", "beds": [{"id": "B-314"}], "toilets": [{"id": "T-314"}]},
                            
                            # General Ward rooms 351-358 with shared toilets T-001, T-002
                            "351": {"type": "General Ward", "beds": [{"id": "B-351"}], "toilets": []},
                            "352": {"type": "General Ward", "beds": [{"id": "B-352"}], "toilets": [{"id": "T-001"}]},
                            "353": {"type": "General Ward", "beds": [{"id": "B-353"}], "toilets": []},
                            "354": {"type": "General Ward", "beds": [{"id": "B-354"}], "toilets": []},
                            "355": {"type": "General Ward", "beds": [{"id": "B-355"}], "toilets": []},
                            "356": {"type": "General Ward", "beds": [{"id": "B-356"}], "toilets": [{"id": "T-002"}]},
                            "357": {"type": "General Ward", "beds": [{"id": "B-357"}], "toilets": []},
                            "358": {"type": "General Ward", "beds": [{"id": "B-358"}], "toilets": []},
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
        """
        Get current shift based on time:
        Morning: 08:30 AM - 02:30 PM
        Evening: 02:30 PM - 08:30 PM
        Night: 08:30 PM - 08:30 AM
        """
        now = datetime.now()
        hour = now.hour
        minute = now.minute
    
        # Convert to total minutes since midnight for easier comparison
        current_minutes = hour * 60 + minute
    
        # Shift timings in minutes
        morning_start = 8 * 60 + 30   # 08:30 = 510 minutes
        evening_start = 14 * 60 + 30  # 14:30 = 870 minutes
        night_start = 20 * 60 + 30    # 20:30 = 1230 minutes
    
        if morning_start <= current_minutes < evening_start:
            return "Morning"
        elif evening_start <= current_minutes < night_start:
            return "Evening"
        else:
            return "Night"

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
    def publish_call(self, floor, station_name, room_id, device_type, device_id):
        station = self.floors[floor]["stations"][station_name]
        room_data = self.floors[floor]["stations"][station_name]["rooms"][room_id]
        nurse = self.get_random_nurse(station)
        
        payload = {
            "timestamp": self.get_timestamp(),
            "shift": self.get_current_shift(),
            "floor": floor,
            "station": station_name,
            "room_id": room_id,
            "room_type": room_data["type"],
            "device_type": device_type,
            "device_id": device_id,
            "event": "call",
            "priority": "normal",
            "assigned_nurse": nurse,
        }
        topic = f"hospital/floor/{floor}/station/{station_name}/room/{room_id}/{device_type}/{device_id}/call"
        self.mqtt_client.publish(topic, json.dumps(payload), qos=1)
        logger.info(f"📞 CALL: Floor {floor} {station_name} Room {room_id} ({room_data['type']}) {device_id} → Nurse {nurse}")
        self.active_calls[device_id] = datetime.now()
        asyncio.run_coroutine_threadsafe(self.broadcast_ws(json.dumps(payload)), self.loop)

    def publish_reset(self, floor, station_name, room_id, device_type, device_id):
        station = self.floors[floor]["stations"][station_name]
        room_data = self.floors[floor]["stations"][station_name]["rooms"][room_id]
        nurse = self.get_random_nurse(station)
        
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
            "room_type": room_data["type"],
            "device_type": device_type,
            "device_id": device_id,
            "event": "reset",
            "reset_by": nurse,
            "response_time_seconds": response_time,
            "status": "resolved",
        }
        topic = f"hospital/floor/{floor}/station/{station_name}/room/{room_id}/{device_type}/{device_id}/reset"
        self.mqtt_client.publish(topic, json.dumps(payload), qos=1)
        logger.info(f"✅ RESET: Floor {floor} {station_name} Room {room_id} {device_id} by {nurse} ({response_time}s)")
        asyncio.run_coroutine_threadsafe(self.broadcast_ws(json.dumps(payload)), self.loop)

    # ---------------- SIMULATION ----------------
    def simulate_events(self):
        while self.running:
            time.sleep(random.randint(3, 8))
            
            # Select random floor, station, and room
            floor = random.choice(list(self.floors.keys()))
            station_name = random.choice(list(self.floors[floor]["stations"].keys()))
            room_id, room_data = random.choice(list(self.floors[floor]["stations"][station_name]["rooms"].items()))
            
            # Decide device type (bed or toilet)
            device_type = random.choice(["bed", "toilet"])
            
            if device_type == "bed":
                if room_data["beds"]:
                    device_id = random.choice(room_data["beds"])["id"]
                else:
                    continue
            else:  # toilet
                if room_data["toilets"]:
                    device_id = random.choice(room_data["toilets"])["id"]
                else:
                    continue
            
            # 60% chance for call, 40% for reset
            if random.random() < 0.6:
                self.publish_call(floor, station_name, room_id, device_type, device_id)
            elif self.active_calls:
                # Reset a random active call
                device_id_to_reset = random.choice(list(self.active_calls.keys()))
                
                # Find the device location
                found = False
                for f, floor_data in self.floors.items():
                    for s, station_data in floor_data["stations"].items():
                        for r_id, r_data in station_data["rooms"].items():
                            # Check beds
                            for bed in r_data["beds"]:
                                if bed["id"] == device_id_to_reset:
                                    self.publish_reset(f, s, r_id, "bed", device_id_to_reset)
                                    found = True
                                    break
                            # Check toilets
                            for toilet in r_data["toilets"]:
                                if toilet["id"] == device_id_to_reset:
                                    self.publish_reset(f, s, r_id, "toilet", device_id_to_reset)
                                    found = True
                                    break
                            if found:
                                break
                        if found:
                            break
                    if found:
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
                total_beds = sum(len(room["beds"]) for room in station_data["rooms"].values())
                total_toilets = sum(len(room["toilets"]) for room in station_data["rooms"].values())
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
    # Only set signal handler if in main thread
    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGINT, signal_handler)

    # Default configuration or broker.hivemq.com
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

    # Keep main thread alive
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logger.info("\n🛑 Shutting down gracefully...")
        sys.exit(0)

if __name__ == "__main__":
    main()