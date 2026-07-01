#!/usr/bin/env python3
"""
=============================================================
  NCS Device Simulator — MQTT Publish Script
  Nurse Calling System | Local Testing Tool
=============================================================

Yeh script local MQTT broker par fake device messages publish
karta hai — taki aap hardware devices ke bina system test kar sako.

USAGE:
  python device_simulator.py                     # Interactive menu
  python device_simulator.py --auto              # Auto simulation mode
  python device_simulator.py --device D-TEST-01  # Custom Device ID

TOPICS (Firmware V1.4.2):
  Status:  ah/2/NCS/<DeviceID>/s
  Event:   ah/2/NCS/<DeviceID>/<UnitNum>/t
  Control: ah/2/NCS/<DeviceID>/x  (listen only)

PAYLOAD FORMAT:
  Status:  {ip, rs, ab, at, ntp, m}
  Event:   {lt, s, t}
=============================================================
"""

import paho.mqtt.client as mqtt
import json
import time
import argparse
import threading
import random
import sys
import os
from datetime import datetime

# ---------------------------------------------
#  CONFIGURATION — Yahan apni settings change karein
# ---------------------------------------------
DEFAULT_DEVICE_IP = "192.168.17.14" # Default device IP for simulator
BROKER_HOST   = "127.0.0.1"        # Local MQTT Broker IP/hostname
BROKER_PORT   = 1883               # MQTT Port
TOPIC_PREFIX  = "ah/2/NCS"        # Topic prefix (firmware ke saath match hona chahiye)
STATUS_INTERVAL = 5                # Heartbeat bhejne ka interval (seconds)
TEST_MODE_ENABLED = False          # Disabled - devices should be in Active Mode (m=1)

# Runtime-mutable config (argparse se override hoga)
CFG = {
    "host":   BROKER_HOST,
    "port":   BROKER_PORT,
    "prefix": TOPIC_PREFIX,
    "test_mode": TEST_MODE_ENABLED,
    "default_ip": DEFAULT_DEVICE_IP,
}

# ---------------------------------------------
#  FAKE DEVICES — Yahan devices add/remove karein
# ---------------------------------------------
FAKE_DEVICES = [
    # Ward-1 devices (rooms 201-205)
    {"id": "D-201", "ip": "192.168.1.101", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-202", "ip": "192.168.1.102", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-203", "ip": "192.168.1.103", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-204", "ip": "192.168.1.104", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-205", "ip": "192.168.1.105", "ntp": 1, "m": 1, "units": 2},
    # Ward-2 devices (rooms 252-254)
    {"id": "D-252", "ip": "192.168.1.106", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-253", "ip": "192.168.1.107", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-254", "ip": "192.168.1.108", "ntp": 1, "m": 1, "units": 2},
    # Ward-3 devices (rooms 301-303)
    {"id": "D-301", "ip": "192.168.1.109", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-302", "ip": "192.168.1.110", "ntp": 1, "m": 1, "units": 2},
    {"id": "D-303", "ip": "192.168.1.111", "ntp": 1, "m": 1, "units": 2},
]
# NOTES:
# - m=0: Test Mode (for team testing and development)
# - m=1: Active Mode (for production)
# - Default IP 192.168.17.14 ensures connectivity in local network


# ---------------------------------------------
#  COLORS (Windows CMD + PowerShell support)
# ---------------------------------------------
class C:
    RESET  = "\033[0m"
    BOLD   = "\033[1m"
    GREEN  = "\033[92m"
    YELLOW = "\033[93m"
    RED    = "\033[91m"
    CYAN   = "\033[96m"
    BLUE   = "\033[94m"
    MAGENTA= "\033[95m"
    WHITE  = "\033[97m"

def enable_colors():
    """Windows par ANSI colors enable karo"""
    if sys.platform == "win32":
        os.system("")  # Enable ANSI escape codes in Windows CMD

def log(msg, level="INFO"):
    ts = datetime.now().strftime("%H:%M:%S")
    color = {
        "INFO":    C.WHITE,
        "OK":      C.GREEN,
        "WARN":    C.YELLOW,
        "ERR":     C.RED,
        "PUB":     C.CYAN,
        "STATUS":  C.BLUE,
        "EVENT":   C.MAGENTA,
    }.get(level, C.WHITE)
    print(f"{C.BOLD}[{ts}]{C.RESET} {color}[{level}]{C.RESET} {msg}")

# ---------------------------------------------
#  MQTT CLIENT
# ---------------------------------------------
client = mqtt.Client(client_id=f"ncs-simulator-{int(time.time())}")
connected = False

def on_connect(c, userdata, flags, rc):
    global connected
    if rc == 0:
        connected = True
        log(f"MQTT Broker se connected! ({BROKER_HOST}:{BROKER_PORT})", "OK")
        # Control topic subscribe karo (optional — broker se commands receive karne ke liye)
        c.subscribe(f"{CFG['prefix']}/+/x")
        log(f"Control topic subscribe kiya: {CFG['prefix']}/+/x", "INFO")
    else:
        connected = False
        codes = {
            1: "Wrong Protocol Version",
            2: "Client ID Rejected",
            3: "Server Unavailable",
            4: "Bad Credentials",
            5: "Not Authorized",
        }
        log(f"Connection fail! Code {rc}: {codes.get(rc, 'Unknown')}", "ERR")

def on_disconnect(c, userdata, rc):
    global connected
    connected = False
    if rc != 0:
        log(f"Unexpected disconnect (code {rc}), reconnect hoga...", "WARN")

def on_message(c, userdata, msg):
    """Backend/broker se control message aaye to yahan handle hoga"""
    try:
        payload = json.loads(msg.payload.decode("utf-8"))
        log(f"Control message mila: {msg.topic} → {payload}", "WARN")
    except Exception:
        log(f"Control message: {msg.topic} → {msg.payload}", "WARN")

def on_publish(c, userdata, mid):
    pass  # Silent publish confirmation

client.on_connect    = on_connect
client.on_disconnect = on_disconnect
client.on_message    = on_message
client.on_publish    = on_publish

# ---------------------------------------------
#  PUBLISH FUNCTIONS
# ---------------------------------------------

def publish_status(device: dict):
    """
    Heartbeat / Status message publish karo.
    Topic:   ah/2/NCS/<DeviceID>/s
    Payload: {ip, rs, ab, at, ntp, m}
    Backend isi topic ko heartbeat monitor ke liye use karta hai.
    """
    topic = f"{CFG['prefix']}/{device['id']}/s"
    payload = {
        "ip":  device["ip"],
        "rs":  0,          # Relay status (0=off)
        "ab":  0,          # Active beds count (simulated)
        "at":  0,          # Active toilets count (simulated)
        "ntp": device["ntp"],   # NTP synced: 1=yes, 0=no
        "m":   device["m"],     # Mode: 1=Active, 0=Test
    }
    msg = json.dumps(payload)
    result = client.publish(topic, msg, qos=0)
    if result.rc == mqtt.MQTT_ERR_SUCCESS:
        log(f"STATUS  | {device['id']} | {topic} | {msg}", "STATUS")
    else:
        log(f"STATUS publish fail! Device: {device['id']}", "ERR")

def publish_beat(device: dict):
    """
    Explicit BEAT message — backend ke heartbeat monitor ko trigger karta hai.
    Same topic: ah/2/NCS/<DeviceID>/s
    Minimal payload sirf backend ko device online batane ke liye.
    """
    topic = f"{CFG['prefix']}/{device['id']}/s"
    payload = {
        "ip":  device["ip"],
        "rs":  0,
        "ab":  0,
        "at":  0,
        "ntp": device["ntp"],
        "m":   device["m"],
        "beat": True,
        "ts":  int(time.time()),
    }
    msg = json.dumps(payload)
    result = client.publish(topic, msg, qos=0)
    if result.rc == mqtt.MQTT_ERR_SUCCESS:
        log(f"BEAT    | {device['id']} | {topic} | alive (ts={payload['ts']})", "STATUS")
    else:
        log(f"BEAT publish fail! Device: {device['id']}", "ERR")

def publish_event(device: dict, unit_num: int, location_type: str = "b", is_active: bool = True):
    """
    Call / Reset event publish karo.
    Topic:   ah/2/NCS/<DeviceID>/<UnitNum>/t
    Payload: {lt, s, t}

    Args:
        device:        Device dict
        unit_num:      Unit number (1-6)
        location_type: 'b' = Bed, 't' = Toilet
        is_active:     True = CALL, False = RESET
    """
    topic = f"{CFG['prefix']}/{device['id']}/{unit_num}/t"
    unix_ts = int(time.time())
    payload = {
        "lt": location_type,      # Location type: 'b'=Bed, 't'=Toilet
        "s":  1 if is_active else 0,  # Status: 1=Call, 0=Reset
        "t":  unix_ts,            # Unix timestamp (UTC)
    }
    msg = json.dumps(payload)
    action = "CALL" if is_active else "RESET"
    location = "BED" if location_type == "b" else "TOILET"
    result = client.publish(topic, msg, qos=1)
    if result.rc == mqtt.MQTT_ERR_SUCCESS:
        log(f"EVENT   | {device['id']} | Unit {unit_num} ({location}) | {action} | {topic}", "EVENT")
    else:
        log(f"EVENT publish fail! Device: {device['id']}, Unit: {unit_num}", "ERR")

# ---------------------------------------------
#  HEARTBEAT THREAD
# ---------------------------------------------

heartbeat_active = False
heartbeat_thread = None

def heartbeat_loop(devices):
    """Har device ke liye periodic status messages bhejta rahe"""
    global heartbeat_active
    log(f"Heartbeat thread shuru hua ({STATUS_INTERVAL}s interval)", "OK")
    while heartbeat_active:
        if connected:
            for device in devices:
                publish_status(device)
        time.sleep(STATUS_INTERVAL)

def start_heartbeat(devices):
    global heartbeat_active, heartbeat_thread
    heartbeat_active = True
    heartbeat_thread = threading.Thread(
        target=heartbeat_loop,
        args=(devices,),
        daemon=True
    )
    heartbeat_thread.start()

def stop_heartbeat():
    global heartbeat_active
    heartbeat_active = False
    if heartbeat_thread:
        heartbeat_thread.join(timeout=2)

# ---------------------------------------------
#  AUTO SIMULATION
# ---------------------------------------------

def auto_simulate(devices, duration=60):
    """
    Automatic simulation — random CALL aur RESET events bhejta hai.
    """
    log(f"Auto simulation shuru ({duration} seconds)", "OK")
    log("Press Ctrl+C to stop\n", "INFO")

    start_time = time.time()
    event_count = 0

    # Active calls track karne ke liye
    active_calls = {}  # key: (device_id, unit_num) → True/False

    while time.time() - start_time < duration:
        # Random device aur unit select karo
        device = random.choice(devices)
        unit_num = random.randint(1, device["units"])
        location_type = random.choice(["b", "b", "b", "t"])  # 75% bed, 25% toilet

        call_key = (device["id"], unit_num)

        # Agar already active hai to reset karo, warna call karo
        if active_calls.get(call_key):
            publish_event(device, unit_num, location_type, is_active=False)
            active_calls[call_key] = False
        else:
            publish_event(device, unit_num, location_type, is_active=True)
            active_calls[call_key] = True

        event_count += 1
        elapsed = int(time.time() - start_time)
        remaining = duration - elapsed

        print(f"\r{C.CYAN}  Events: {event_count} | Elapsed: {elapsed}s | Remaining: {remaining}s{C.RESET}", end="", flush=True)

        # Random delay between events (2-8 seconds)
        time.sleep(random.uniform(2, 8))

    print()
    log(f"Auto simulation khatam! Total events: {event_count}", "OK")

# ---------------------------------------------
#  INTERACTIVE MENU
# ---------------------------------------------

def print_header():
    print(f"""
{C.BOLD}{C.CYAN}========================================================
           NCS Device Simulator — MQTT Publisher         
      Nurse Calling System | Local Testing Tool          
========================================================{C.RESET}
""")

def print_devices(devices):
    print(f"\n{C.BOLD}--- Registered Fake Devices ---{C.RESET}")
    for i, d in enumerate(devices):
        mode = f"{C.GREEN}ACTIVE{C.RESET}" if d["m"] == 1 else f"{C.YELLOW}TEST{C.RESET}"
        ntp  = f"{C.GREEN}Synced{C.RESET}" if d["ntp"] == 1 else f"{C.RED}Not Synced{C.RESET}"
        print(f"  [{i+1}] {C.BOLD}{d['id']}{C.RESET} | IP: {d['ip']} | Mode: {mode} | NTP: {ntp} | Units: {d['units']}")
    print()

def print_menu():
    print(f"""{C.BOLD}--- Menu ---{C.RESET}
  {C.GREEN}1{C.RESET} -> Sab devices ka ek status (heartbeat) bhejo
  {C.GREEN}2{C.RESET} -> Ek specific device ka status bhejo
  {C.GREEN}3{C.RESET} -> CALL event bhejo (unit active karo)
  {C.GREEN}4{C.RESET} -> RESET event bhejo (unit reset karo)
  {C.GREEN}5{C.RESET} -> CALL phir RESET bhejo (complete cycle)
  {C.GREEN}6{C.RESET} -> Auto simulation shuru karo
  {C.GREEN}7{C.RESET} -> Device list dekhein
  {C.GREEN}8{C.RESET} -> Sab units ka RESET bhejo (saari calls clear karo)
  {C.GREEN}9{C.RESET} -> BEAT bhejo — all devices (heartbeat test)
  {C.GREEN}10{C.RESET} -> CALL bhejo — ALL devices, ALL units (remarks testing)
  {C.GREEN}11{C.RESET} -> CALL bhejo — ek device, ALL units
  {C.GREEN}12{C.RESET} -> Remarks Test Flow: CALL → wait → RESET (all devices)
  {C.RED}0{C.RESET} -> Exit
""")

def select_device(devices):
    print_devices(devices)
    while True:
        try:
            choice = int(input(f"  Device select karo (1-{len(devices)}): ")) - 1
            if 0 <= choice < len(devices):
                return devices[choice]
            print(f"  {C.RED}Invalid choice!{C.RESET}")
        except ValueError:
            print(f"  {C.RED}Number enter karo!{C.RESET}")

def select_unit(device):
    while True:
        try:
            unit = int(input(f"  Unit number (1-{device['units']}): "))
            if 1 <= unit <= device["units"]:
                return unit
            print(f"  {C.RED}Invalid unit!{C.RESET}")
        except ValueError:
            print(f"  {C.RED}Number enter karo!{C.RESET}")

def interactive_menu(devices):
    print_header()
    log(f"Broker: {CFG['host']}:{CFG['port']} | Prefix: {CFG['prefix']}", "INFO")
    print_devices(devices)

    # Heartbeat shuru karo
    start_heartbeat(devices)
    log("Heartbeat thread active hai (background mein status bhejta rahega)", "OK")

    while True:
        print_menu()
        choice = input(f"{C.BOLD}> Option:{C.RESET} ").strip()

        if choice == "1":
            print()
            for d in devices:
                publish_status(d)
            print()

        elif choice == "2":
            device = select_device(devices)
            publish_status(device)
            print()

        elif choice == "3":
            device = select_device(devices)
            unit = select_unit(device)
            lt = input("  Location type? (b=Bed, t=Toilet) [default: b]: ").strip() or "b"
            lt = lt if lt in ["b", "t"] else "b"
            publish_event(device, unit, lt, is_active=True)
            print()

        elif choice == "4":
            device = select_device(devices)
            unit = select_unit(device)
            lt = input("  Location type? (b=Bed, t=Toilet) [default: b]: ").strip() or "b"
            lt = lt if lt in ["b", "t"] else "b"
            publish_event(device, unit, lt, is_active=False)
            print()

        elif choice == "5":
            device = select_device(devices)
            unit = select_unit(device)
            lt = input("  Location type? (b=Bed, t=Toilet) [default: b]: ").strip() or "b"
            lt = lt if lt in ["b", "t"] else "b"
            delay = input("  CALL aur RESET ke beech delay (seconds) [default: 3]: ").strip()
            delay = int(delay) if delay.isdigit() else 3

            publish_event(device, unit, lt, is_active=True)
            log(f"{delay} second baad RESET bhejega...", "INFO")
            time.sleep(delay)
            publish_event(device, unit, lt, is_active=False)
            print()

        elif choice == "6":
            dur = input("  Simulation duration (seconds) [default: 60]: ").strip()
            dur = int(dur) if dur.isdigit() else 60
            auto_simulate(devices, duration=dur)
            print()

        elif choice == "7":
            print_devices(devices)

        elif choice == "8":
            print()
            log("Sab units ka RESET bhej raha hai...", "WARN")
            for device in devices:
                for unit in range(1, device["units"] + 1):
                    publish_event(device, unit, "b", is_active=False)
                    time.sleep(0.1)
            log("Sab calls clear ho gayi!", "OK")
            print()

        elif choice == "9":
            print()
            log("BEAT bhej raha hai sab devices ko...", "INFO")
            for d in devices:
                publish_beat(d)
                time.sleep(0.05)
            log("Sab devices ka BEAT bhej diya!", "OK")
            print()

        elif choice == "10":
            print()
            log("CALL bhej raha hai — ALL devices, ALL units...", "WARN")
            count = 0
            for d in devices:
                for u in range(1, d["units"] + 1):
                    publish_event(d, u, "b", is_active=True)
                    count += 1
                    time.sleep(0.05)
            log(f"{count} CALL events bhej di gayin! Ab remarks testing ke liye resolve karo.", "OK")
            print()

        elif choice == "11":
            print()
            device = select_device(devices)
            lt = input("  Location type? (b=Bed, t=Toilet) [default: b]: ").strip() or "b"
            lt = lt if lt in ["b", "t"] else "b"
            log(f"{device['id']} ke saare units CALL ho rahe hain...", "WARN")
            for u in range(1, device["units"] + 1):
                publish_event(device, u, lt, is_active=True)
                time.sleep(0.1)
            log(f"{device['id']} — {device['units']} units CALL ho gaye!", "OK")
            print()

        elif choice == "12":
            print()
            delay = input("  CALL aur RESET ke beech delay (seconds) [default: 300 = 5min]: ").strip()
            delay = int(delay) if delay.isdigit() else 300
            log(f"REMARKS TEST FLOW: Sab devices CALL → {delay}s wait → RESET", "WARN")
            log("CALL bhej raha hai...", "INFO")
            for d in devices:
                for u in range(1, d["units"] + 1):
                    publish_event(d, u, "b", is_active=True)
                    time.sleep(0.05)
            log(f"Sab CALL ho gaye! {delay} seconds wait karega phir RESET karega...", "INFO")
            log(f"NOTE: Response time = {delay}s (>5min = remarks required)", "WARN")
            time.sleep(delay)
            log("RESET bhej raha hai...", "INFO")
            for d in devices:
                for u in range(1, d["units"] + 1):
                    publish_event(d, u, "b", is_active=False)
                    time.sleep(0.05)
            log("Remarks Test Flow complete! Sab resolved with >5min delay.", "OK")
            log("Ab SNI login karo → Overview mein Remarks column check karo → logout try karo.", "WARN")
            print()

        elif choice == "0":
            log("Simulator band ho raha hai...", "WARN")
            stop_heartbeat()
            client.disconnect()
            sys.exit(0)

        else:
            print(f"  {C.RED}Invalid option! Dobara try karein.{C.RESET}\n")

# ---------------------------------------------
#  MAIN
# ---------------------------------------------

def main():
    enable_colors()

    parser = argparse.ArgumentParser(
        description="NCS MQTT Device Simulator - For Team Testing",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python device_simulator.py                          # Interactive menu
  python device_simulator.py --auto                   # Auto simulate (60s)
  python device_simulator.py --auto --duration 120    # Auto simulate (120s)
  python device_simulator.py --device D-TEST-99       # Custom device ID
  python device_simulator.py --broker 192.168.1.50    # Custom broker IP
  python device_simulator.py --status                 # Status publish karke exit
  python device_simulator.py --test-mode              # Test mode (m=0) - default for team testing
        """
    )
    parser.add_argument("--broker",   default=None, help=f"MQTT Broker IP/hostname (default: {DEFAULT_DEVICE_IP})")
    parser.add_argument("--port",     type=int, default=BROKER_PORT, help="MQTT Broker port")
    parser.add_argument("--prefix",   default=TOPIC_PREFIX, help="MQTT topic prefix")
    parser.add_argument("--device",   help="Custom Device ID add karo")
    parser.add_argument("--auto",     action="store_true", help="Auto simulation mode")
    parser.add_argument("--duration", type=int, default=60, help="Auto simulation duration (seconds)")
    parser.add_argument("--status",   action="store_true", help="Ek status bhejo phir exit")
    parser.add_argument("--test-mode", action="store_true", help="Test mode (m=0) for development - devices DO NOT sync with hardware")

    args = parser.parse_args()

    # Runtime config update karo - use DEFAULT_DEVICE_IP if not specified
    CFG["host"]   = args.broker or BROKER_HOST
    CFG["port"]   = args.port
    CFG["prefix"] = args.prefix

    # Devices list prepare karo
    devices = list(FAKE_DEVICES)

    # Custom device add karo (agar --device diya gaya)
    if args.device:
        custom = {
            "id":    args.device,
            "ip":    DEFAULT_DEVICE_IP,
            "ntp":   1,
            "m":     0 if (args.test_mode or TEST_MODE_ENABLED) else 1,
            "units": 6,
        }
        devices = [custom]
        log(f"Custom device set kiya: {args.device}", "INFO")

    # Test mode - enable by default if TEST_MODE_ENABLED or --test-mode flag
    if args.test_mode or TEST_MODE_ENABLED:
        for d in devices:
            d["m"] = 0
        log("TEST MODE ENABLED — m=0 (testing/development mode)", "WARN")
        log("Devices NOT syncing with actual hardware", "WARN")

    # ── MQTT Connect ──
    print_header()
    log(f"Broker se connect ho raha hai: {CFG['host']}:{CFG['port']}", "INFO")

    client.connect(CFG["host"], CFG["port"], keepalive=60)
    client.loop_start()

    # Connected hone ka wait karo
    timeout = 10
    waited = 0
    while not connected and waited < timeout:
        time.sleep(0.5)
        waited += 0.5

    if not connected:
        log(f"Broker se connect nahi hua! ({CFG['host']}:{CFG['port']})", "ERR")
        log("Check karo:", "ERR")
        log("  1. Mosquitto broker chal raha hai? (nssm status NCS_Mosquitto)", "ERR")
        log("  2. Broker host/port sahi hai?", "ERR")
        log(f"  3. Firewall port {CFG['port']} block to nahi kar raha?", "ERR")
        sys.exit(1)

    # ── Mode Select ──
    if args.status:
        # Sirf status bhejo phir exit
        for device in devices:
            publish_status(device)
        time.sleep(1)
        client.loop_stop()
        client.disconnect()
        log("Done!", "OK")

    elif args.auto:
        # Auto simulation
        start_heartbeat(devices)
        try:
            auto_simulate(devices, duration=args.duration)
        except KeyboardInterrupt:
            log("\nSimulation roka gaya.", "WARN")
        finally:
            stop_heartbeat()
            client.loop_stop()
            client.disconnect()

    else:
        # Interactive menu
        try:
            interactive_menu(devices)
        except KeyboardInterrupt:
            print()
            log("Simulator roka gaya.", "WARN")
            stop_heartbeat()
            client.loop_stop()
            client.disconnect()


if __name__ == "__main__":
    main()
