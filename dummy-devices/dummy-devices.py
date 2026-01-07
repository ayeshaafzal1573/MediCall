#!/usr/bin/env python3
"""
Nurse Calling System - Dummy Device Simulator
Simulates seeded devices publishing MQTT messages to local broker for testing ingestion script.
Based on NCS_V1.4.2 firmware specification.
"""

import paho.mqtt.client as mqtt
import json
import time
import random
import threading
from datetime import datetime
from typing import Dict, List

# Configuration
MQTT_BROKER = "localhost"
MQTT_PORT = 1883
MQTT_TOPIC_PREFIX = "ah/2/NCS"

# Build realistic device list aligned with Prisma seed data
def build_device_configs():
    """
    Returns list of device configs with unit layouts that mirror the seed data.
    Each config: {"device_id": "D-201", "ip": "192.168.1.101", "units": {port_num: type}}
    """
    configs = []
    ip_octet = 100

    def add_device(room_number: int, units: Dict[int, str]):
        nonlocal ip_octet
        ip_octet += 1
        configs.append(
            {
                "device_id": f"D-{room_number}",
                "ip": f"192.168.1.{ip_octet}",
                "units": units,
            }
        )

    # Ward-1: Rooms 201-220, each with Bed (1) and Toilet (2)
    for room in range(201, 221):
        add_device(room, {1: "b", 2: "t"})

    # Ward-2:
    # 252-254: Bed (1); only 252 has shared toilet (2)
    for room in range(252, 255):
        units = {1: "b"}
        if room == 252:
            units[2] = "t"
        add_device(room, units)

    # 255-257: Bed (1); only 255 has shared toilet (2)
    for room in range(255, 258):
        units = {1: "b"}
        if room == 255:
            units[2] = "t"
        add_device(room, units)

    # 258-282: Bed (1); every 3rd room gets Toilet (2)
    for room in range(258, 283):
        units = {1: "b"}
        if room % 3 == 0:
            units[2] = "t"
        add_device(room, units)

    # Ward-3:
    # 301-350: Private rooms with Bed (1) and Toilet (2)
    for room in range(301, 351):
        add_device(room, {1: "b", 2: "t"})

    # 351-354: General ward, Bed (1); only 351 has Toilet (2)
    for room in range(351, 355):
        units = {1: "b"}
        if room == 351:
            units[2] = "t"
        add_device(room, units)

    # 355-358: General ward, Bed (1); only 355 has Toilet (2)
    for room in range(355, 359):
        units = {1: "b"}
        if room == 355:
            units[2] = "t"
        add_device(room, units)

    return configs

DEVICE_CONFIGS = build_device_configs()
STATUS_INTERVAL = 5  # Publish status every 5 seconds (heartbeat)
EVENT_INTERVAL_MIN = 300  # Minimum time between events (5 minutes)
EVENT_INTERVAL_MAX = 900  # Maximum time between events (15 minutes)
CALL_DURATION_MIN = 60   # Minimum call duration (1 minute)
CALL_DURATION_MAX = 300  # Maximum call duration (5 minutes)


class DummyDevice:
    """Simulates a single NCS device"""
    
    def __init__(
        self,
        device_id: str,
        mqtt_client: mqtt.Client,
        ip_address: str,
        units_config: Dict[int, str],
    ):
        self.device_id = device_id
        self.client = mqtt_client
        self.ip_address = ip_address
        
        # Device state
        self.relay_status = 0  # 0 = OFF, 1 = ON
        self.active_beds = 0
        self.active_toilets = 0
        self.ntp_synced = 1  # 1 = synced, 0 = not synced
        self.active_mode = True  # Active mode (m=1), Test mode when False (m=0)
        
        # Unit states keyed by port number, based on seed layout
        # Each unit: {type: 'b'|'t', is_active: bool, call_time: timestamp or None, next_event_time: float}
        self.units = {}
        for unit_num, unit_type in units_config.items():
            # Stagger initial events across a wider window to avoid startup burst
            next_event_delay = random.uniform(60, EVENT_INTERVAL_MAX * 2)
            self.units[unit_num] = {
                "type": unit_type,
                "is_active": False,
                "call_time": None,
                "last_reset_time": None,
                "next_event_time": time.time() + next_event_delay,
            }
        
        # Threading
        self.running = False
        self.status_thread = None
        self.event_thread = None
    
    def get_status_topic(self) -> str:
        """Get status topic for this device"""
        return f"{MQTT_TOPIC_PREFIX}/{self.device_id}/s"
    
    def get_event_topic(self, unit_num: int) -> str:
        """Get event topic for a specific unit"""
        return f"{MQTT_TOPIC_PREFIX}/{self.device_id}/{unit_num}/t"
    
    def update_active_counts(self):
        """Update active beds and toilets count"""
        self.active_beds = sum(
            1 for u in self.units.values() if u["is_active"] and u["type"] == "b"
        )
        self.active_toilets = sum(
            1 for u in self.units.values() if u["is_active"] and u["type"] == "t"
        )
        self.relay_status = 1 if (self.active_beds + self.active_toilets) > 0 else 0
    
    def publish_status(self):
        """Publish status/heartbeat message"""
        self.update_active_counts()
        
        payload = {
            "ip": self.ip_address,
            "rs": self.relay_status,  # Relay Status (1=ON, 0=OFF)
            "ab": self.active_beds,   # Active Beds Count
            "at": self.active_toilets, # Active Toilets Count
            "ntp": self.ntp_synced,    # NTP Sync Status (1=synced, 0=not synced)
            "m": 1 if self.active_mode else 0,  # Mode: 1=Active, 0=Test
        }
        
        topic = self.get_status_topic()
        self.client.publish(topic, json.dumps(payload), qos=0)
    
    def publish_event(self, unit_num: int, event_type: str):
        """Publish unit event (CALL or RESET)"""
        unit = self.units[unit_num]
        unix_timestamp = int(time.time())
        
        if event_type == "CALL":
            unit["is_active"] = True
            unit["call_time"] = unix_timestamp
            status = 1
        else:  # RESET
            unit["is_active"] = False
            unit["last_reset_time"] = unix_timestamp
            unit["call_time"] = None
            status = 0
        
        payload = {
            "lt": unit["type"],  # Location Type: "b" (Bed) or "t" (Toilet)
            "s": status,         # Status: 1 (Call Active), 0 (Reset)
            "t": unix_timestamp  # Unix Timestamp
        }
        
        # Do not publish events while in Test Mode (m=0)
        if not self.active_mode:
            return

        topic = self.get_event_topic(unit_num)
        self.client.publish(topic, json.dumps(payload), qos=0)
    
    def simulate_random_event(self):
        """Simulate random call/reset events with realistic timing"""
        current_time = time.time()
        
        for unit_num, unit in self.units.items():
            # Check if it's time for next event
            if not self.active_mode:
                # Keep pushing next event window forward to avoid backlog
                unit["next_event_time"] = current_time + random.uniform(
                    EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX
                )
                continue

            if current_time >= unit["next_event_time"]:
                if unit["is_active"]:
                    # Reset active call (nurse has responded)
                    self.publish_event(unit_num, "RESET")
                    self.update_active_counts()
                    # Schedule next call after longer interval (patient resting)
                    next_delay = random.uniform(EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX)
                    unit["next_event_time"] = current_time + next_delay
                else:
                    # Trigger new call (patient needs assistance)
                    self.publish_event(unit_num, "CALL")
                    self.update_active_counts()
                    # Schedule reset after shorter duration (nurse responds)
                    next_delay = random.uniform(CALL_DURATION_MIN, CALL_DURATION_MAX)
                    unit["next_event_time"] = current_time + next_delay

    def reset_all_units(self):
        """Reset all unit states (used for restart or test exits)"""
        now = time.time()
        for unit in self.units.values():
            unit["is_active"] = False
            unit["call_time"] = None
            unit["last_reset_time"] = None
            unit["next_event_time"] = now + random.uniform(
                EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX
            )
        self.update_active_counts()

    def handle_command(self, payload: Dict):
        """Handle control commands from /x topic"""
        # Update unit types
        if "lt" in payload and isinstance(payload["lt"], dict):
            for port_str, port_type in payload["lt"].items():
                try:
                    port = int(port_str)
                except ValueError:
                    continue
                if port in self.units:
                    self.units[port]["type"] = "t" if port_type == "t" else "b"

        # Remote reset bed
        if "rb" in payload:
            try:
                port = int(payload["rb"])
                if port in self.units:
                    self.publish_event(port, "RESET")
            except ValueError:
                pass

        # Restart device: clear states
        if payload.get("rst"):
            self.reset_all_units()

        # Update IP
        if "ip" in payload and isinstance(payload["ip"], str):
            self.ip_address = payload["ip"]

        # Test mode toggle via tst (1 enter test, 0 exit)
        if "tst" in payload:
            self.active_mode = False if payload["tst"] == 1 else True
            if self.active_mode:
                self.reset_all_units()

        # Mode control via m (1 active, 0 test)
        if "m" in payload:
            self.active_mode = True if payload["m"] == 1 else False
            if self.active_mode:
                self.reset_all_units()
    
    def status_loop(self):
        """Continuously publish status messages"""
        while self.running:
            try:
                self.publish_status()
                time.sleep(STATUS_INTERVAL)
            except Exception as e:
                print(f"[ERROR] [{self.device_id}] Error in status loop: {e}")
                time.sleep(STATUS_INTERVAL)
    
    def event_loop(self):
        """Continuously check and publish events"""
        while self.running:
            try:
                self.simulate_random_event()
                time.sleep(5)  # Check every 5 seconds (reduced frequency)
            except Exception as e:
                print(f"[ERROR] [{self.device_id}] Error in event loop: {e}")
                time.sleep(5)
    
    def start(self):
        """Start device simulation"""
        if self.running:
            return
        
        self.running = True
        
        # Start status thread
        self.status_thread = threading.Thread(target=self.status_loop, daemon=True)
        self.status_thread.start()
        
        # Start event thread
        self.event_thread = threading.Thread(target=self.event_loop, daemon=True)
        self.event_thread.start()
        
        print(f"[OK] Device {self.device_id} started (IP: {self.ip_address})")
    
    def stop(self):
        """Stop device simulation"""
        self.running = False
        if self.status_thread:
            self.status_thread.join(timeout=1)
        if self.event_thread:
            self.event_thread.join(timeout=1)
        print(f"[STOP] Device {self.device_id} stopped")


class DummyDeviceSimulator:
    """Manages multiple dummy devices"""
    
    def __init__(self):
        self.client = mqtt.Client(client_id=f"ncs-dummy-simulator-{int(time.time())}")
        self.devices: List[DummyDevice] = []
        self.device_map: Dict[str, DummyDevice] = {}
        self.running = False
    
    def on_connect(self, client, userdata, flags, rc):
        """MQTT connection callback"""
        if rc == 0:
            print("[OK] Connected to MQTT broker")
        else:
            print(f"[ERROR] Failed to connect to MQTT broker, return code {rc}")
    
    def on_disconnect(self, client, userdata, rc):
        """MQTT disconnection callback"""
        print("[WARN] Disconnected from MQTT broker")
    
    def connect(self):
        """Connect to MQTT broker"""
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message
        
        try:
            self.client.connect(MQTT_BROKER, MQTT_PORT, 60)
            self.client.loop_start()
            time.sleep(1)  # Wait for connection
        except Exception as e:
            print(f"[ERROR] Error connecting to MQTT broker: {e}")
            raise
    
    def create_devices(self):
        """Create dummy devices"""
        print(f"Creating {len(DEVICE_CONFIGS)} dummy devices...")

        for cfg in DEVICE_CONFIGS:
            device = DummyDevice(
                cfg["device_id"],
                self.client,
                cfg["ip"],
                cfg["units"],
            )
            self.devices.append(device)
            self.device_map[cfg["device_id"]] = device

        print(f"[OK] Created {len(self.devices)} devices")

        # Subscribe to control channel for all devices
        self.client.subscribe(f"{MQTT_TOPIC_PREFIX}/+/x")

    def on_message(self, client, userdata, msg):
        """Handle control commands for devices"""
        try:
            payload = json.loads(msg.payload.decode("utf-8"))
        except Exception:
            print(f"[WARN] Invalid JSON on {msg.topic}")
            return

        parts = msg.topic.split("/")
        if len(parts) < 4:
            return

        device_id = parts[-2]
        device = self.device_map.get(device_id)
        if not device:
            return

        device.handle_command(payload)
    
    def start_all(self):
        """Start all devices"""
        if self.running:
            return
        
        print("[START] Starting all devices...")
        self.running = True
        
        for device in self.devices:
            device.start()
            time.sleep(0.1)  # Stagger device starts
        
        print(f"[OK] All {len(self.devices)} devices are running")
        print("\n" + "=" * 60)
        print("  Dummy Device Simulator Running")
        print("=" * 60)
        print(f"  Devices: {len(self.devices)}")
        print(f"  MQTT Broker: {MQTT_BROKER}:{MQTT_PORT}")
        print(f"  Status Interval: {STATUS_INTERVAL}s")
        print(f"  Event Interval: {EVENT_INTERVAL_MIN}-{EVENT_INTERVAL_MAX}s")
        print(f"  Call Duration: {CALL_DURATION_MIN}-{CALL_DURATION_MAX}s")
        print("\n  Press Ctrl+C to stop...")
        print("=" * 60 + "\n")
    
    def stop_all(self):
        """Stop all devices"""
        if not self.running:
            return
        
        print("\n[STOP] Stopping all devices...")
        self.running = False
        
        for device in self.devices:
            device.stop()
        
        self.client.loop_stop()
        self.client.disconnect()
        print("[OK] All devices stopped")
    
    def run(self):
        """Run the simulator"""
        try:
            self.connect()
            self.create_devices()
            self.start_all()
            
            # Keep running until interrupted
            while self.running:
                time.sleep(1)
        
        except KeyboardInterrupt:
            print("\n\n[STOP] Received interrupt signal")
        except Exception as e:
            print(f"\n[ERROR] Error: {e}")
            import traceback
            traceback.print_exc()
        finally:
            self.stop_all()


def main():
    """Main entry point"""
    print("=" * 60)
    print("  NCS Dummy Device Simulator")
    print(f"  Simulating {len(DEVICE_CONFIGS)} devices for testing ingestion script")
    print("=" * 60)
    print()
    
    simulator = DummyDeviceSimulator()
    simulator.run()


if __name__ == "__main__":
    main()
    