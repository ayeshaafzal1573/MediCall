#!/usr/bin/env python3
"""
Nurse Calling System - Dummy Device Simulator
Simulates 10 devices publishing MQTT messages to local broker for testing ingestion script.
Based on NCS_V1.4.1 firmware specification.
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
DEVICE_IDS = [f"ABCDEFG{i}" for i in range(1, 11)]  # ABCDEFG1 to ABCDEFG10

# Device configuration
NUM_UNITS_PER_DEVICE = 6
STATUS_INTERVAL = 5  # Publish status every 5 seconds (heartbeat)
EVENT_INTERVAL_MIN = 30  # Minimum time between events (30 seconds)
EVENT_INTERVAL_MAX = 60  # Maximum time between events (60 seconds)


class DummyDevice:
    """Simulates a single NCS device"""
    
    def __init__(self, device_id: str, mqtt_client: mqtt.Client, ip_address: str):
        self.device_id = device_id
        self.client = mqtt_client
        self.ip_address = ip_address
        
        # Device state
        self.relay_status = 0  # 0 = OFF, 1 = ON
        self.active_beds = 0
        self.active_toilets = 0
        self.ntp_synced = 1  # 1 = synced, 0 = not synced
        
        # Unit states (1-6)
        # Each unit: {type: 'b' or 't', is_active: bool, call_time: timestamp or None, next_event_time: float}
        self.units = {}
        for unit_num in range(1, 7):
            # Units 1-4 are beds, Units 5-6 are toilets (default)
            unit_type = 'b' if unit_num <= 4 else 't'
            # Schedule first event randomly between 30-60 seconds
            next_event_delay = random.uniform(EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX)
            self.units[unit_num] = {
                'type': unit_type,
                'is_active': False,
                'call_time': None,
                'last_reset_time': None,
                'next_event_time': time.time() + next_event_delay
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
        self.active_beds = sum(1 for u in self.units.values() 
                              if u['is_active'] and u['type'] == 'b')
        self.active_toilets = sum(1 for u in self.units.values() 
                                 if u['is_active'] and u['type'] == 't')
        self.relay_status = 1 if (self.active_beds + self.active_toilets) > 0 else 0
    
    def publish_status(self):
        """Publish status/heartbeat message"""
        self.update_active_counts()
        
        payload = {
            "ip": self.ip_address,
            "rs": self.relay_status,  # Relay Status (1=ON, 0=OFF)
            "ab": self.active_beds,   # Active Beds Count
            "at": self.active_toilets, # Active Toilets Count
            "ntp": self.ntp_synced     # NTP Sync Status (1=synced, 0=not synced)
        }
        
        topic = self.get_status_topic()
        self.client.publish(topic, json.dumps(payload), qos=0)
    
    def publish_event(self, unit_num: int, event_type: str):
        """Publish unit event (CALL or RESET)"""
        unit = self.units[unit_num]
        unix_timestamp = int(time.time())
        
        if event_type == 'CALL':
            unit['is_active'] = True
            unit['call_time'] = unix_timestamp
            status = 1
        else:  # RESET
            unit['is_active'] = False
            unit['last_reset_time'] = unix_timestamp
            unit['call_time'] = None
            status = 0
        
        payload = {
            "lt": unit['type'],  # Location Type: "b" (Bed) or "t" (Toilet)
            "s": status,         # Status: 1 (Call Active), 0 (Reset)
            "t": unix_timestamp  # Unix Timestamp
        }
        
        topic = self.get_event_topic(unit_num)
        self.client.publish(topic, json.dumps(payload), qos=0)
    
    def simulate_random_event(self):
        """Simulate random call/reset events with realistic timing"""
        current_time = time.time()
        
        for unit_num, unit in self.units.items():
            # Check if it's time for next event
            if current_time >= unit['next_event_time']:
                if unit['is_active']:
                    # Reset active call
                    self.publish_event(unit_num, 'RESET')
                    self.update_active_counts()
                    # Schedule next call after 30-60 seconds
                    next_delay = random.uniform(EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX)
                    unit['next_event_time'] = current_time + next_delay
                else:
                    # Trigger new call
                    self.publish_event(unit_num, 'CALL')
                    self.update_active_counts()
                    # Schedule reset after 30-60 seconds
                    next_delay = random.uniform(EVENT_INTERVAL_MIN, EVENT_INTERVAL_MAX)
                    unit['next_event_time'] = current_time + next_delay
    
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
                time.sleep(1)  # Check every second
            except Exception as e:
                print(f"[ERROR] [{self.device_id}] Error in event loop: {e}")
                time.sleep(1)
    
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
        
        try:
            self.client.connect(MQTT_BROKER, MQTT_PORT, 60)
            self.client.loop_start()
            time.sleep(1)  # Wait for connection
        except Exception as e:
            print(f"[ERROR] Error connecting to MQTT broker: {e}")
            raise
    
    def create_devices(self):
        """Create dummy devices"""
        print(f"Creating {len(DEVICE_IDS)} dummy devices...")
        
        for i, device_id in enumerate(DEVICE_IDS):
            # Generate IP address: 192.168.1.10X (where X is device number)
            ip_address = f"192.168.1.{100 + i + 1}"
            
            device = DummyDevice(device_id, self.client, ip_address)
            self.devices.append(device)
        
        print(f"[OK] Created {len(self.devices)} devices")
    
    def start_all(self):
        """Start all devices"""
        if self.running:
            return
        
        print("[START] Starting all devices...")
        self.running = True
        
        for device in self.devices:
            device.start()
            time.sleep(0.5)  # Stagger device starts
        
        print(f"[OK] All {len(self.devices)} devices are running")
        print("\n" + "=" * 60)
        print("  Dummy Device Simulator Running")
        print("=" * 60)
        print(f"  Devices: {len(self.devices)}")
        print(f"  MQTT Broker: {MQTT_BROKER}:{MQTT_PORT}")
        print(f"  Status Interval: {STATUS_INTERVAL}s")
        print(f"  Event Interval: {EVENT_INTERVAL_MIN}-{EVENT_INTERVAL_MAX}s")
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
    print("  Simulating 10 devices for testing ingestion script")
    print("=" * 60)
    print()
    
    simulator = DummyDeviceSimulator()
    simulator.run()


if __name__ == "__main__":
    main()

