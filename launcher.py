import subprocess
import os
import sys
import time
import webbrowser
import shutil
from pathlib import Path
import atexit
import threading
import runpy
import paho.mqtt.client as mqtt
from datetime import datetime
from typing import Set
import websockets

# Fix encoding issues on Windows
if sys.platform == 'win32':
    import io
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

# Global process tracking
backend_process = None
frontend_process = None
browser_opened = False
cleanup_done = False

def cleanup_processes():
    """Cleanup function to ensure processes are terminated"""
    global backend_process, frontend_process, cleanup_done
    
    if cleanup_done:
        return
    cleanup_done = True
    
    if backend_process:
        try:
            backend_process.terminate()
            backend_process.wait(timeout=3)
        except:
            try:
                backend_process.kill()
            except:
                pass
    
    if frontend_process:
        try:
            frontend_process.terminate()
            frontend_process.wait(timeout=3)
        except:
            try:
                frontend_process.kill()
            except:
                pass

# Register cleanup function
atexit.register(cleanup_processes)

def get_base_path():
    """Get the base path whether running as script or exe"""
    if getattr(sys, 'frozen', False):
        return Path(sys._MEIPASS)
    else:
        return Path(__file__).parent.absolute()

def get_project_root():
    """Get the project root directory (where exe is located)"""
    if getattr(sys, 'frozen', False):
        return Path(sys.executable).parent.absolute()
    else:
        return Path(__file__).parent.absolute()

def find_npm():
    """Find npm executable"""
    npm_path = shutil.which("npm")
    if npm_path:
        return npm_path
    
    common_paths = [
        r"C:\Program Files\nodejs\npm.cmd",
        r"C:\Program Files (x86)\nodejs\npm.cmd",
        os.path.expanduser(r"~\AppData\Roaming\npm\npm.cmd"),
    ]
    
    for path in common_paths:
        if os.path.exists(path):
            return path
    
    return None

def check_port_in_use(port=5173):
    """Check if port is already in use"""
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            return s.connect_ex(('localhost', port)) == 0
    except:
        return False

def stream_output(process, prefix):
    """Stream process output in real-time"""
    try:
        for line in iter(process.stdout.readline, ''):
            if line:
                print(f"[{prefix}] {line.rstrip()}")
    except:
        pass
def run_backend_script(backend_script_path):
    """Wrapper to run backend and catch/print exceptions"""
    try:
        sys.path.append(str(get_base_path()))  # Ensure base_path in sys.path
        runpy.run_path(backend_script_path, run_name='__main__')
    except Exception as e:
        print(f"❌ Backend script error: {e}")
        import traceback
        traceback.print_exc()

def main():
    global backend_process, frontend_process, browser_opened
    
    # Check if already running
    if check_port_in_use(5173):
        print("⚠️  Port 5173 is already in use!")
        print("The application might already be running.")
        print("\nIf you want to restart, please close the other instance first.")
        input("\nPress Enter to exit...")
        return 0
    
    base_path = get_base_path()
    project_root = get_project_root()
    
    print("🏥 Starting Asani Health - Nurse Calling System...")
    print("=" * 50)
    print(f"Base path: {base_path}")
    print(f"Project root: {project_root}")
    
    # Check for npm
    print("\n🔍 Checking for Node.js and npm...")
    npm_cmd = find_npm()
    if not npm_cmd:
        print("❌ Error: npm not found!")
        print("\nPlease install Node.js from: https://nodejs.org")
        print("Make sure to restart your computer after installation.")
        input("\nPress Enter to exit...")
        return 1
    
    print(f"✅ Found npm at: {npm_cmd}")
    
    # Setup frontend directory
    if getattr(sys, 'frozen', False):
        frontend_dir = project_root / "frontend-dashboard"
        source_frontend = base_path / "frontend-dashboard"
        
        if not frontend_dir.exists() and source_frontend.exists():
            print(f"\n📦 Setting up frontend directory (first time only)...")
            try:
                shutil.copytree(source_frontend, frontend_dir)
                print("✅ Frontend directory created!")
            except Exception as e:
                print(f"❌ Error copying frontend: {e}")
                input("Press Enter to exit...")
                return 1
    else:
        frontend_dir = base_path / "frontend-dashboard"
    
    if not frontend_dir.exists():
        print(f"❌ Error: Frontend directory not found at {frontend_dir}")
        input("Press Enter to exit...")
        return 1
    
    # Start backend using runpy in a thread (FIX: Replaces subprocess)
    print("\n🔧 Starting Backend (MQTT Simulator)...")
    backend_script = base_path / "hospital_mqtt_simulator.py"
    
    if not backend_script.exists():
        print(f"❌ Error: Backend script not found at {backend_script}")
        input("Press Enter to exit...")
        return 1
    
    try:
        backend_thread = threading.Thread(
            target=run_backend_script,
            args=(str(backend_script),),
            daemon=True
        )
        backend_thread.start()
        
        # Wait a bit longer to let backend initialize and check if thread is alive
        time.sleep(5)  # Increased from 3s for more reliable check
        if not backend_thread.is_alive():
            print("❌ Backend failed to start!")
            input("Press Enter to exit...")
            return 1
        
        print("✅ Backend started successfully!")
    except Exception as e:
        print(f"❌ Error starting backend: {e}")
        import traceback
        traceback.print_exc()
        input("Press Enter to exit...")
        return 1
    
    # Check/install frontend dependencies
    print("\n🎨 Starting Frontend Dashboard...")
    print(f"Frontend directory: {frontend_dir}")
    
    node_modules = frontend_dir / "node_modules"
    if not node_modules.exists():
        print("📦 Installing frontend dependencies (first time only)...")
        print("This may take 1-2 minutes, please wait...")
        
        try:
            npm_install = subprocess.run(
                [npm_cmd, "install"],
                cwd=str(frontend_dir),
                capture_output=True,
                text=True,
                shell=True,
                timeout=300
            )
            
            if npm_install.returncode != 0:
                print(f"❌ Error installing dependencies:")
                print(npm_install.stderr)
                input("Press Enter to exit...")
                return 1
            print("✅ Dependencies installed!")
        except Exception as e:
            print(f"❌ Error during npm install: {e}")
            input("Press Enter to exit...")
            return 1
    
    # Start Vite dev server
    print("\n🚀 Starting Vite dev server...")
    print("📝 Vite output will be shown below:")
    print("-" * 50)
    
    try:
        # Don't use CREATE_NO_WINDOW so we can see what's happening
        frontend_process = subprocess.Popen(
            [npm_cmd, "run", "dev", "--", "--host"],
            cwd=str(frontend_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            shell=True
        )
        
        # Start frontend output streaming in background
        threading.Thread(target=stream_output, args=(frontend_process, "VITE"), daemon=True).start()
        
        # Wait a bit and check if it's still running
        time.sleep(5)
        
        if frontend_process.poll() is not None:
            print("\n❌ Vite server failed to start!")
            print(f"Exit code: {frontend_process.poll()}")
            print("\nCheck the Vite output above for errors.")
            input("\nPress Enter to exit...")
            return 1
        
        print("-" * 50)
        print("✅ Vite server is running!")
        
        # Wait a bit more for server to be fully ready
        print("⏳ Waiting for server to be ready...")
        time.sleep(5)
        
    except Exception as e:
        print(f"❌ Error starting frontend: {e}")
        input("Press Enter to exit...")
        return 1
    
    # Open browser only once
    if not browser_opened:
        print("\n🌐 Opening browser at http://localhost:5173...")
        try:
            webbrowser.open("http://localhost:5173")
            browser_opened = True
        except Exception as e:
            print(f"⚠️  Could not open browser: {e}")
            print("Please manually open: http://localhost:5173")
    
    print("\n" + "=" * 50)
    print("✅ Asani Health System is now running!")
    print("=" * 50)
    print("\n📊 Dashboard: http://localhost:5173")
    print("\n⚠️  KEEP THIS WINDOW OPEN!")
    print("    Press Ctrl+C to stop all services")
    print("=" * 50)
    print("\nMonitoring services... (output will appear below)")
    print("-" * 50)
    
    try:
        # Just wait indefinitely - the streaming threads will show output
        while True:
            time.sleep(1)
            
            # Check if processes crashed
            if backend_process and backend_process.poll() is not None:
                print(f"\n❌ Backend crashed! Exit code: {backend_process.poll()}")
                break
            
            if frontend_process and frontend_process.poll() is not None:
                print(f"\n❌ Frontend crashed! Exit code: {frontend_process.poll()}")
                break
                
    except KeyboardInterrupt:
        print("\n\n🛑 Shutting down services...")
    except Exception as e:
        print(f"\n❌ Error: {e}")
    
    return 0

if __name__ == "__main__":
    exit_code = 1
    try:
        exit_code = main()
    except KeyboardInterrupt:
        print("\n\n🛑 Interrupted by user")
    except Exception as e:
        print(f"\n❌ Fatal error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        cleanup_processes()
        if exit_code != 0:
            print("\n❌ Application exited with errors.")
            input("Press Enter to exit...")
        else:
            print("\n✅ Goodbye!")
            time.sleep(1)
        sys.exit(exit_code)