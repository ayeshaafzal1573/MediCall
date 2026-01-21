#!/usr/bin/env python3
"""
Nurse Calling System - Complete Launcher
Handles installation of prerequisites, setup, and running all services.
This script can be packaged as a single .exe file using PyInstaller.
"""

import subprocess
import os
import sys
import time
import webbrowser
import shutil
from pathlib import Path
import atexit
import threading
import signal

# Force unbuffered output (critical for PyInstaller exe)
os.environ['PYTHONUNBUFFERED'] = '1'

def print_flush(msg=""):
    """Print with immediate flush for real-time output"""
    print(msg)
    sys.stdout.flush()

# Override print for this module
_original_print = print
def print(*args, **kwargs):
    """Custom print that always flushes"""
    kwargs.setdefault('flush', True)
    _original_print(*args, **kwargs)
    sys.stdout.flush()

# Fix encoding issues on Windows
if sys.platform == 'win32':
    import io
    # Reconfigure stdout/stderr with line buffering
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace', line_buffering=True)
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace', line_buffering=True)

# Global process tracking
backend_process = None
frontend_process = None
ingestion_process = None
browser_opened = False
cleanup_done = False

def cleanup_processes():
    """Cleanup function to ensure all processes are terminated"""
    global backend_process, frontend_process, ingestion_process, cleanup_done
    
    if cleanup_done:
        return
    cleanup_done = True
    
    processes = [
        ("Backend", backend_process),
        ("Frontend", frontend_process),
        ("Ingestion", ingestion_process)
    ]
    
    for name, proc in processes:
        if proc:
            try:
                print(f"\n🛑 Stopping {name}...")
                proc.terminate()
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                try:
                    proc.kill()
                except:
                    pass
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

def extract_bundled_files(base_path: Path, project_root: Path):
    """Extract bundled files and folders from .exe to project root"""
    if not getattr(sys, 'frozen', False):
        # Not running as .exe, files should already be in project_root
        return True
    
    files_to_extract = [
        "node-v22.18.0-x64.msi",
        "postgresql-18.1-2-windows-x64.exe",
        "mosquitto-2.0.18-install-windows-x64.exe",
        "install_ncs.py",
    ]
    
    folders_to_extract = [
        "backend",
        "frontend",
        "ingestion-script",
    ]
    
    extracted = False
    
    # Extract files
    for file_name in files_to_extract:
        source_file = base_path / file_name
        dest_file = project_root / file_name
        
        if source_file.exists() and not dest_file.exists():
            try:
                print(f"📦 Extracting {file_name}...")
                shutil.copy2(source_file, dest_file)
                extracted = True
            except Exception as e:
                print(f"❌ Error extracting {file_name}: {e}")
                return False
    
    # Extract folders
    for folder_name in folders_to_extract:
        source_folder = base_path / folder_name
        dest_folder = project_root / folder_name
        
        if source_folder.exists() and source_folder.is_dir():
            if not dest_folder.exists():
                try:
                    print(f"📦 Extracting {folder_name}/ folder...")
                    shutil.copytree(source_folder, dest_folder, dirs_exist_ok=True)
                    extracted = True
                except Exception as e:
                    print(f"❌ Error extracting {folder_name}/: {e}")
                    return False
    
    if extracted:
        print("✅ Files extracted successfully")
    
    return True

def check_python_installed():
    """Check if Python is installed (only needed if running as script, not .exe)"""
    try:
        result = subprocess.run([sys.executable, "--version"], capture_output=True, text=True, check=True)
        return True, result.stdout.strip()
    except:
        return False, None

def is_nodejs_installed():
    """Check if Node.js is installed"""
    try:
        result = subprocess.run(["node", "--version"], capture_output=True, text=True, check=True, shell=True)
        return True, result.stdout.strip()
    except (FileNotFoundError, subprocess.CalledProcessError):
        return False, None

def install_nodejs(node_msi_path: Path):
    """Install Node.js silently using MSI installer"""
    if not node_msi_path.exists():
        return False, f"Node.js installer not found at {node_msi_path}"
    
    print(f"\n📦 Installing Node.js from {node_msi_path.name}...")
    print("   This may take 1-2 minutes...")
    
    try:
        # Silent install with /quiet and /norestart flags
        result = subprocess.run(
            ["msiexec", "/i", str(node_msi_path), "/quiet", "/norestart", "/L*v", "nodejs_install.log"],
            check=True,
            timeout=300
        )
        
        # Wait a bit for installation to complete and PATH to update
        time.sleep(5)
        
        # Refresh environment variables (Windows doesn't update PATH in same process)
        # We'll need to use the full path after installation
        return True, "Node.js installed successfully"
    except subprocess.TimeoutExpired:
        return False, "Node.js installation timed out"
    except subprocess.CalledProcessError as e:
        return False, f"Node.js installation failed: {e}"
    except Exception as e:
        return False, f"Error installing Node.js: {e}"

def find_node_npm():
    """Find Node.js and npm executables"""
    # First try direct commands (works if in PATH)
    try:
        result = subprocess.run(["node", "--version"], capture_output=True, text=True, check=True, shell=True)
        node_version = result.stdout.strip()
        
        result = subprocess.run(["npm", "--version"], capture_output=True, text=True, check=True, shell=True)
        npm_version = result.stdout.strip()
        
        return "node", "npm", node_version, npm_version
    except:
        pass
    
    # Try common installation paths
    common_paths = [
        r"C:\Program Files\nodejs",
        r"C:\Program Files (x86)\nodejs",
        os.path.expanduser(r"~\AppData\Roaming\npm")
    ]
    
    for base_path in common_paths:
        node_exe = Path(base_path) / "node.exe"
        npm_cmd = Path(base_path) / "npm.cmd"
        
        if node_exe.exists() and npm_cmd.exists():
            return str(node_exe), str(npm_cmd), None, None
    
    return None, None, None, None

def check_port_in_use(port):
    """Check if a port is already in use"""
    import socket
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            return s.connect_ex(('localhost', port)) == 0
    except:
        return False

def stream_output(process, prefix, color_code=""):
    """Stream process output in real-time with flushing and encoding handling"""
    try:
        while True:
            line = process.stdout.readline()
            if not line:
                break
            # Handle both bytes and string
            if isinstance(line, bytes):
                try:
                    line = line.decode('utf-8', errors='replace')
                except:
                    line = str(line)
            if line:
                msg = f"[{prefix}] {line.rstrip()}"
                _original_print(msg, flush=True)
                sys.stdout.flush()
    except Exception as e:
        _original_print(f"[{prefix}] Stream error: {e}", flush=True)
    except:
        pass

def run_install_ncs(project_root: Path):
    """Run the install_ncs.py script with real-time output"""
    install_script = project_root / "install_ncs.py"
    
    if not install_script.exists():
        return False, f"install_ncs.py not found at {install_script}"
    
    print("\n" + "=" * 60)
    print("🔧 Running NCS Installation Script...")
    print("=" * 60)
    print("   This process may take 10-20 minutes depending on your system.")
    print("   Please do not close this window.\n")
    
    try:
        # Set environment for UTF-8 output
        env = os.environ.copy()
        env['PYTHONIOENCODING'] = 'utf-8'
        env['PYTHONUNBUFFERED'] = '1'
        
        # Run install_ncs.py with real-time output streaming
        # Use binary mode and decode manually to handle encoding issues
        process = subprocess.Popen(
            [sys.executable, "-u", str(install_script)],  # -u for unbuffered
            cwd=str(project_root),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=0,  # Unbuffered
            env=env
        )
        
        # Stream output in real-time
        start_time = time.time()
        timeout_seconds = 2700  # 45 minutes timeout
        
        while True:
            # Check if process has finished
            return_code = process.poll()
            if return_code is not None:
                # Process finished, drain remaining output
                remaining = process.stdout.read()
                if remaining:
                    try:
                        text = remaining.decode('utf-8', errors='replace')
                        _original_print(text, end='', flush=True)
                    except:
                        pass
                break
            
            # Check for timeout
            elapsed = time.time() - start_time
            if elapsed > timeout_seconds:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except:
                    process.kill()
                return False, f"""Installation timed out after {int(elapsed/60)} minutes.

This usually happens when:
1. An installer dialog box is waiting for input in the background
2. PostgreSQL or Mosquitto installation is hung
3. Network issues during npm package download

Troubleshooting steps:
- Check for any installer windows that may be hidden
- Open Task Manager and check if postgresql or mosquitto installers are running
- If installers are running, wait for them to complete and run this again
- Try running the installation with a stable internet connection"""
            
            # Read and display output (read bytes and decode)
            line = process.stdout.readline()
            if line:
                try:
                    text = line.decode('utf-8', errors='replace')
                    _original_print(text, end='', flush=True)
                except:
                    pass
        
        if return_code == 0:
            return True, "Installation completed successfully"
        else:
            return False, f"Installation script exited with code {return_code}"
    except Exception as e:
        return False, f"Error running installation script: {e}"

def setup_ingestion_script(project_root: Path):
    """Setup ingestion script dependencies"""
    ingestion_dir = project_root / "ingestion-script"
    requirements_file = ingestion_dir / "requirements.txt"
    
    if not ingestion_dir.exists():
        return False, "ingestion-script directory not found"
    
    if not requirements_file.exists():
        print("⚠️  requirements.txt not found, skipping ingestion dependencies")
        return True, "Skipped (no requirements.txt)"
    
    print("\n📦 Installing ingestion script dependencies...")
    
    try:
        # Check if pip is available
        pip_cmd = [sys.executable, "-m", "pip"]
        
        result = subprocess.run(
            pip_cmd + ["install", "-r", str(requirements_file)],
            cwd=str(ingestion_dir),
            capture_output=True,
            text=True,
            timeout=600
        )
        
        if result.returncode == 0:
            print("✅ Ingestion dependencies installed")
            return True, "Dependencies installed"
        else:
            print(f"⚠️  Some dependencies may have failed to install: {result.stderr}")
            # Continue anyway - might be warnings
            return True, "Installation attempted"
    except Exception as e:
        print(f"⚠️  Warning: Could not install ingestion dependencies: {e}")
        # Continue anyway
        return True, "Installation skipped"

def main():
    global backend_process, frontend_process, ingestion_process, browser_opened
    
    # Handle Ctrl+C gracefully
    def signal_handler(sig, frame):
        print("\n\n🛑 Shutting down...")
        cleanup_processes()
        sys.exit(0)
    
    signal.signal(signal.SIGINT, signal_handler)
    
    print("=" * 60)
    print("🏥 Nurse Calling System - Complete Launcher")
    print("=" * 60)
    
    project_root = get_project_root()
    base_path = get_base_path()
    
    print(f"📁 Project root: {project_root}")
    
    # Extract bundled files if running as .exe
    if getattr(sys, 'frozen', False):
        print("\n📦 Extracting bundled files...")
        if not extract_bundled_files(base_path, project_root):
            print("❌ Failed to extract bundled files!")
            input("\nPress Enter to exit...")
            return 1
    
    # Step 1: Check Python (not needed in .exe, but good for script mode)
    if not getattr(sys, 'frozen', False):
        python_installed, python_version = check_python_installed()
        if not python_installed:
            print("❌ Python is not properly installed!")
            print("   Please install Python 3.x from https://www.python.org/")
            input("\nPress Enter to exit...")
            return 1
        print(f"✅ Python: {python_version}")
    
    # Step 2: Check/Install Node.js
    print("\n🔍 Checking for Node.js...")
    node_installed, node_version = is_nodejs_installed()
    
    if not node_installed:
        print("⚠️  Node.js not found")
        # Try project root first (extracted from .exe), then base_path (if .exe)
        node_msi = project_root / "node-v22.18.0-x64.msi"
        if not node_msi.exists() and getattr(sys, 'frozen', False):
            node_msi = base_path / "node-v22.18.0-x64.msi"
        
        if node_msi.exists():
            success, message = install_nodejs(node_msi)
            if success:
                print(f"✅ {message}")
                print("   ⚠️  You may need to restart this launcher for Node.js to work properly.")
                print("   Please close and run this launcher again.")
                input("\nPress Enter to exit...")
                return 0
            else:
                print(f"❌ {message}")
                print("   Please install Node.js manually from https://nodejs.org/")
                input("\nPress Enter to exit...")
                return 1
        else:
            print("❌ Node.js installer not found!")
            print("   Please install Node.js from https://nodejs.org/")
            print(f"   Or place 'node-v22.18.0-x64.msi' in: {project_root}")
            input("\nPress Enter to exit...")
            return 1
    else:
        print(f"✅ Node.js: {node_version}")
    
    # Find node and npm
    node_cmd, npm_cmd, _, _ = find_node_npm()
    if not node_cmd or not npm_cmd:
        print("❌ Could not find Node.js or npm executable!")
        input("\nPress Enter to exit...")
        return 1
    
    print(f"   Node: {node_cmd}")
    print(f"   npm: {npm_cmd}")
    
    # Step 3: Check if already running
    if check_port_in_use(5173) or check_port_in_use(3000):
        print("\n⚠️  Port 5173 or 3000 is already in use!")
        print("   The application might already be running.")
        print("\n   If you want to restart, please close the other instance first.")
        input("\nPress Enter to exit...")
        return 1
    
    # Step 4: Run installation script (if not already done)
    # Check if backend node_modules exists as a quick check
    backend_dir = project_root / "backend"
    backend_node_modules = backend_dir / "node_modules"
    
    if not backend_node_modules.exists():
        success, message = run_install_ncs(project_root)
        if not success:
            print(f"❌ Installation failed: {message}")
            input("\nPress Enter to exit...")
            return 1
    else:
        print("\n✅ Installation already completed (backend node_modules exists)")
    
    # Step 5: Setup ingestion script
    setup_ingestion_script(project_root)
    
    # Step 6: Start Backend
    print("\n" + "=" * 60)
    print("🚀 Starting Services...")
    print("=" * 60)
    
    backend_dir = project_root / "backend"
    if not backend_dir.exists():
        print(f"❌ Backend directory not found: {backend_dir}")
        input("\nPress Enter to exit...")
        return 1
    
    print("\n⚙️  Starting Backend Server...")
    try:
        backend_process = subprocess.Popen(
            [npm_cmd, "run", "dev"],
            cwd=str(backend_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            shell=True
        )
        
        # Stream backend output
        threading.Thread(
            target=stream_output,
            args=(backend_process, "BACKEND"),
            daemon=True
        ).start()
        
        # Wait for backend to start
        time.sleep(8)
        
        if backend_process.poll() is not None:
            print("❌ Backend failed to start!")
            input("\nPress Enter to exit...")
            return 1
        
        print("✅ Backend started")
    except Exception as e:
        print(f"❌ Error starting backend: {e}")
        input("\nPress Enter to exit...")
        return 1
    
    # Step 7: Start Frontend
    frontend_dir = project_root / "frontend"
    if not frontend_dir.exists():
        print(f"❌ Frontend directory not found: {frontend_dir}")
        cleanup_processes()
        return 1
    
    # Check if frontend dependencies are installed
    frontend_node_modules = frontend_dir / "node_modules"
    if not frontend_node_modules.exists():
        print("\n📦 Installing frontend dependencies...")
        print("   This may take a few minutes...")
        try:
            result = subprocess.run(
                [npm_cmd, "install"],
                cwd=str(frontend_dir),
                capture_output=True,
                text=True,
                shell=True,
                timeout=600
            )
            if result.returncode != 0:
                print(f"❌ Frontend dependency installation failed: {result.stderr}")
                cleanup_processes()
                return 1
            print("✅ Frontend dependencies installed")
        except Exception as e:
            print(f"❌ Error installing frontend dependencies: {e}")
            cleanup_processes()
            return 1
    
    print("\n🎨 Starting Frontend Server...")
    try:
        frontend_process = subprocess.Popen(
            [npm_cmd, "run", "dev"],
            cwd=str(frontend_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            shell=True
        )
        
        # Stream frontend output
        threading.Thread(
            target=stream_output,
            args=(frontend_process, "FRONTEND"),
            daemon=True
        ).start()
        
        # Wait for frontend to start
        time.sleep(5)
        
        if frontend_process.poll() is not None:
            print("❌ Frontend failed to start!")
            cleanup_processes()
            return 1
        
        print("✅ Frontend started")
    except Exception as e:
        print(f"❌ Error starting frontend: {e}")
        cleanup_processes()
        return 1
    
    # Step 8: Start Ingestion Script
    ingestion_dir = project_root / "ingestion-script"
    ingestion_script = ingestion_dir / "ingestion.py"
    
    if ingestion_script.exists():
        print("\n📡 Starting Ingestion Script...")
        try:
            ingestion_process = subprocess.Popen(
                [sys.executable, str(ingestion_script)],
                cwd=str(ingestion_dir),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1
            )
            
            # Stream ingestion output
            threading.Thread(
                target=stream_output,
                args=(ingestion_process, "INGESTION"),
                daemon=True
            ).start()
            
            time.sleep(3)
            
            if ingestion_process.poll() is not None:
                print("⚠️  Ingestion script may have issues, but continuing...")
            else:
                print("✅ Ingestion script started")
        except Exception as e:
            print(f"⚠️  Warning: Could not start ingestion script: {e}")
            print("   Continuing without ingestion script...")
    
    # Step 9: Open browser
    if not browser_opened:
        print("\n🌐 Opening browser...")
        time.sleep(3)  # Wait a bit more for servers to be ready
        try:
            webbrowser.open("http://localhost:5173")
            browser_opened = True
        except:
            print("⚠️  Could not open browser automatically")
            print("   Please manually open: http://localhost:5173")
    
    # Step 10: Display status and wait
    print("\n" + "=" * 60)
    print("✅ Nurse Calling System is RUNNING!")
    print("=" * 60)
    print("\n📊 Dashboard: http://localhost:5173")
    print("🔌 Backend API: http://localhost:3000")
    print("\n⚠️  KEEP THIS WINDOW OPEN!")
    print("    Press Ctrl+C to stop all services")
    print("=" * 60)
    print("\nMonitoring services... (logs appear above)")
    print("-" * 60)
    
    # Monitor processes
    try:
        while True:
            time.sleep(2)
            
            if backend_process and backend_process.poll() is not None:
                print(f"\n❌ Backend crashed! Exit code: {backend_process.poll()}")
                break
            
            if frontend_process and frontend_process.poll() is not None:
                print(f"\n❌ Frontend crashed! Exit code: {frontend_process.poll()}")
                break
            
            if ingestion_process and ingestion_process.poll() is not None:
                print(f"\n⚠️  Ingestion script stopped")
                # Don't exit, continue with backend/frontend
                
    except KeyboardInterrupt:
        print("\n\n🛑 Shutting down...")
    except Exception as e:
        print(f"\n❌ Error: {e}")
    
    cleanup_processes()
    print("\n✅ All services stopped. Goodbye!")
    time.sleep(1)
    return 0

if __name__ == "__main__":
    try:
        exit_code = main()
        sys.exit(exit_code)
    except Exception as e:
        print(f"\n❌ Fatal error: {e}")
        import traceback
        traceback.print_exc()
        cleanup_processes()
        input("\nPress Enter to exit...")
        sys.exit(1)
