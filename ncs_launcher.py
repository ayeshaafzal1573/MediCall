#!/usr/bin/env python3
"""
Nurse Calling System - Production Launcher
Creates Windows services and manages the complete NCS system.
Run as administrator to install services.
"""

import subprocess
import os
import sys
import time
import webbrowser
import shutil
import urllib.request
import zipfile
from pathlib import Path
import ctypes
import json

# Force unbuffered output
sys.stdout.reconfigure(line_buffering=True)
sys.stderr.reconfigure(line_buffering=True)

def is_admin():
    """Check if running with administrator privileges"""
    try:
        return ctypes.windll.shell32.IsUserAnAdmin()
    except:
        return False

def run_as_admin():
    """Restart the script with administrator privileges"""
    if sys.platform != 'win32':
        print("❌ This script only works on Windows")
        return False
    
    try:
        # Re-run the program with admin rights
        ctypes.windll.shell32.ShellExecuteW(
            None, "runas", sys.executable, " ".join(sys.argv), None, 1
        )
        return True
    except:
        return False

def get_base_path():
    """Get base path (inside .exe or script directory)"""
    if getattr(sys, 'frozen', False):
        return Path(sys._MEIPASS)
    return Path(__file__).parent.absolute()

def get_install_path():
    """Get installation directory"""
    if getattr(sys, 'frozen', False):
        return Path(os.environ.get("ProgramFiles", "C:\\Program Files")) / "NCS"
    return Path(__file__).parent.absolute()

class NCSServiceManager:
    def __init__(self, install_path: Path, skip_migration=False, update_mode=None):
        self.install_path = install_path
        self.backend_dist = install_path / "backend" / "dist"
        self.frontend_dist = install_path / "frontend" / "dist"
        self.ingestion_script = install_path / "ingestion-script" / "ingestion.py"
        
        # Update mode support: full_install, frontend_backend_update, full_update_no_migration, backend_only, etc.
        self.update_mode = update_mode or "full_install"
        self.skip_migration = skip_migration or (self.update_mode != "full_install")
        
        # Service names
        self.backend_service = "NCS_Backend"
        self.frontend_service = "NCS_Frontend"
        self.ingestion_service = "NCS_Ingestion"
        
        # Paths for service executables
        self.nssm_path = install_path / "nssm.exe"
        self.node_exe = self.find_node_exe()
        self.python_exe = self.find_python_exe()

    def get_current_machine_ip(self):
        """Get the current local IP of the machine with fallbacks to 192.168.17.14 and 127.0.0.1"""
        import socket
        # 1. Try to get active device network IP (non-loopback, non-link-local)
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            s.close()
            if ip and ip != "127.0.0.1" and not ip.startswith("169.254."):
                return ip
        except Exception:
            pass
        
        # 2. Try listing local interface IPs to find a non-loopback network IP
        try:
            host_name = socket.gethostname()
            ips = socket.gethostbyname_ex(host_name)[2]
            non_loopback = [ip for ip in ips if ip and not ip.startswith("127.") and not ip.startswith("169.254.")]
            if non_loopback:
                return non_loopback[0]
        except Exception:
            pass

        # 3. Fallback to 192.168.17.14 if there are other network interfaces (not loopback)
        try:
            host_name = socket.gethostname()
            ips = socket.gethostbyname_ex(host_name)[2]
            if any(not ip.startswith("127.") for ip in ips):
                return "192.168.17.14"
        except Exception:
            pass

        # 4. Final fallback to localhost
        return "127.0.0.1"

    def auto_update_configs(self):
        """Detect IP and update all .env and config files automatically"""
        ip = self.get_current_machine_ip()
        print(f"\n🔍 Auto-Detecting Network Configuration...")
        print(f"   Detected IP: {ip}")

        config_files = [
            self.install_path / "backend" / ".env",
            self.install_path / "frontend" / ".env",
            self.install_path / "ingestion-script" / ".env",
        ]

        # 1. Update .env files
        for env_file in config_files:
            if env_file.exists():
                print(f"   Updating {env_file.parent.name}/.env...")
                content = env_file.read_text(encoding='utf-8')
                # Replace any old 192.168.x.x IPs or localhost placeholders
                import re
                new_content = re.sub(r'192\.168\.\d+\.\d+', ip, content)
                new_content = re.sub(r'localhost(?=:3000)', ip, new_content)
                env_file.write_text(new_content, encoding='utf-8')

        # 2. Update env-config.js (for browser)
        for folder in ["public", "dist"]:
            cfg_js = self.install_path / "frontend" / folder / "env-config.js"
            if cfg_js.exists():
                print(f"   Updating frontend/{folder}/env-config.js...")
                js_content = f'window.NCS_CONFIG = {{\n  VITE_API_URL: "http://{ip}:3000",\n  VITE_WS_URL: "ws://{ip}:3000"\n}};'
                cfg_js.write_text(js_content, encoding='utf-8')

        print("✅ Network configuration synchronized successfully!\n")
        
    def find_node_exe(self):
        """Find Node.js executable"""
        common_paths = [
            r"C:\Program Files\nodejs\node.exe",
            r"C:\Program Files (x86)\nodejs\node.exe",
        ]
        
        for path in common_paths:
            if Path(path).exists():
                return Path(path)
        
        # Try to find via where command
        try:
            result = subprocess.run(
                ["where", "node"],
                capture_output=True,
                text=True,
                check=True
            )
            node_path = result.stdout.strip().split('\n')[0]
            if Path(node_path).exists():
                return Path(node_path)
        except:
            pass
        
        return None

    def find_python_exe(self):
        """Find a real Python interpreter for ingestion tasks."""
        current_executable = Path(sys.executable)
        if current_executable.name.lower().startswith("python") and current_executable.exists():
            return current_executable

        common_paths = [
            r"C:\Users\hc\AppData\Local\Python\bin\python.exe",
            r"C:\Program Files\Python312\python.exe",
            r"C:\Program Files\Python311\python.exe",
            r"C:\Program Files\Python310\python.exe",
            r"C:\Program Files\Python39\python.exe",
            r"C:\Program Files (x86)\Python312\python.exe",
            r"C:\Program Files (x86)\Python311\python.exe",
            r"C:\Program Files (x86)\Python310\python.exe",
            r"C:\Program Files (x86)\Python39\python.exe",
        ]

        for path in common_paths:
            if Path(path).exists():
                return Path(path)

        try:
            result = subprocess.run(
                ["where", "python"],
                capture_output=True,
                text=True,
                check=True
            )
            for line in result.stdout.splitlines():
                candidate = line.strip()
                if candidate and Path(candidate).exists():
                    return Path(candidate)
        except Exception:
            pass

        try:
            result = subprocess.run(
                ["py", "-3", "-c", "import sys; print(sys.executable)"],
                capture_output=True,
                text=True,
                check=True
            )
            candidate = result.stdout.strip().splitlines()[0].strip()
            if candidate and Path(candidate).exists():
                return Path(candidate)
        except Exception:
            pass

        return None
    
    def download_nssm(self):
        """Download NSSM (Non-Sucking Service Manager) if not present"""
        if self.nssm_path.exists():
            print(f"✅ NSSM already present at {self.nssm_path}")
            return True
        
        nssm_zip_path = self.install_path / "nssm-2.24.zip"
        nssm_download_url = "https://nssm.cc/release/nssm-2.24.zip"

        print("Downloading NSSM (Windows Service Manager)...")
        print(f"   Source: {nssm_download_url}")

        try:
            import ssl
            context = ssl._create_unverified_context()
            with urllib.request.urlopen(nssm_download_url, timeout=300, context=context) as response, open(nssm_zip_path, "wb") as archive:
                shutil.copyfileobj(response, archive)

            with zipfile.ZipFile(nssm_zip_path, "r") as zip_file:
                for member in ("nssm-2.24/win64/nssm.exe", "nssm-2.24/win32/nssm.exe"):
                    if member in zip_file.namelist():
                        with zip_file.open(member) as src, open(self.nssm_path, "wb") as dst:
                            shutil.copyfileobj(src, dst)
                        break

            if self.nssm_path.exists():
                print(f"NSSM downloaded to {self.nssm_path}")
                return True

            print("ERROR: NSSM archive downloaded but nssm.exe was not found inside it")
            return False
        except Exception as e:
            print(f"ERROR: Failed to download NSSM: {e}")
            return False
        finally:
            if nssm_zip_path.exists():
                try:
                    nssm_zip_path.unlink()
                except OSError:
                    pass
    
    def service_exists(self, service_name):
        """Check if a Windows service exists"""
        try:
            result = subprocess.run(
                ["sc", "query", service_name],
                capture_output=True,
                text=True
            )
            return result.returncode == 0
        except:
            return False
    
    def service_running(self, service_name):
        """Check if service is running"""
        try:
            result = subprocess.run(
                ["sc", "query", service_name],
                capture_output=True,
                text=True
            )
            # Check for both RUNNING and START_PENDING states
            return "RUNNING" in result.stdout or "START_PENDING" in result.stdout
        except:
            return False
    
    def stop_service(self, service_name):
        """Stop a Windows service"""
        if not self.service_exists(service_name):
            return True
        
        if not self.service_running(service_name):
            return True
        
        print(f"⏸️  Stopping {service_name}...")
        try:
            subprocess.run(["sc", "stop", service_name], check=True, capture_output=True)
            time.sleep(3)
            return True
        except:
            return False
    
    def remove_service(self, service_name):
        """Remove a Windows service with retry logic and full cleanup"""
        if not self.service_exists(service_name):
            return True
        
        print(f"⏸️  Stopping {service_name}...")
        subprocess.run(["sc", "stop", service_name], capture_output=True)
        
        # Poll until service is stopped or timeout
        import time
        for _ in range(10):  # wait up to 10 seconds
            if not self.service_running(service_name):
                break
            time.sleep(1)
            
        print(f"🗑️  Removing {service_name}...")
        
        try:
            # Attempt deletion
            result = subprocess.run(["sc", "delete", service_name], capture_output=True, text=True)
            
            # Wait for it to be actually gone
            retries = 10
            while self.service_exists(service_name) and retries > 0:
                print(f"   Waiting for {service_name} to be fully removed... ({retries})")
                time.sleep(1)
                
                # If still exists, try delete again (handles 1072 ERROR_SERVICE_MARKED_FOR_DELETE)
                if self.service_exists(service_name):
                    subprocess.run(["sc", "delete", service_name], capture_output=True)
                
                retries -= 1
                
            if self.service_exists(service_name):
                print(f"❌ {service_name} is STILL locked. A reboot might be required.")
                return False
                
            print(f"✅ {service_name} removed successfully")
            return True
        except Exception as e:
            print(f"⚠️  Failed to remove {service_name}: {e}")
            return False

    def load_env(self, env_path: Path):
        """Parse .env file for NSSM AppEnvironmentExtra"""
        envs = []
        if env_path.exists():
            with open(env_path, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        # Keep KEY=VALUE exactly
                        envs.append(line)
        return envs

    def load_env_dict(self, env_path: Path):
        """Parse .env file into a dictionary"""
        env_dict = {}
        if env_path.exists():
            with open(env_path, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#') and '=' in line:
                        parts = line.split('=', 1)
                        if len(parts) == 2:
                            key, val = parts
                            # Remove quotes if present
                            if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
                                val = val[1:-1]
                            env_dict[key.strip()] = val.strip()
        return env_dict
    
    def install_backend_service(self):
        """Install backend as Windows service using NSSM"""
        if not self.node_exe:
            print("❌ Node.js not found! Please install Node.js first.")
            return False
        
        if not self.backend_dist.exists():
            print(f"❌ Backend dist not found at {self.backend_dist}")
            return False
        
        server_js = self.backend_dist / "src" / "server.js"
        if not server_js.exists():
            print(f"❌ Backend server.js not found at {server_js}")
            return False
        
        # Check if service exists first
        if self.service_exists(self.backend_service):
            print(f"✅ {self.backend_service} already registered. Skipping to preserve manual configurations.")
            return True
            
        print(f"📦 Installing {self.backend_service} service...")
        try:
            # Quote executable and script paths (Task 1)
            node_exe_str = str(self.node_exe)
            server_js_str = str(server_js)
            
            # Install service with NSSM
            subprocess.run([
                str(self.nssm_path), "install", self.backend_service,
                node_exe_str, f'"{server_js_str}"'
            ], check=True, capture_output=True)
            
            # Set AppDirectory (Task 1)
            subprocess.run([
                str(self.nssm_path), "set", self.backend_service,
                "AppDirectory", str(self.backend_dist.parent)
            ], check=True, capture_output=True)

            # Inject Environment Variables (Task 3)
            env_vars = self.load_env_dict(self.install_path / "backend" / ".env")
            db_url = env_vars.get('DATABASE_URL', '')
            broker_url = env_vars.get('Local_Broker_URL', '127.0.0.1')
            broker_port = env_vars.get('Local_Broker_PORT', '1883')
            mqtt_prefix = env_vars.get('MQTT_TOPIC_PREFIX', 'ah/2/NCS')

            subprocess.run([
                str(self.nssm_path), "set", self.backend_service, "AppEnvironmentExtra",
                "NODE_ENV=production",
                "HOST=0.0.0.0",
                "PORT=3000",
                f"DATABASE_URL={db_url}",
                f"Local_Broker_URL={broker_url}",
                f"Local_Broker_PORT={broker_port}",
                "Cloud_Broker_PORT=8883",
                "Cloud_Broker_URL=test.mosquitto.org",
                f"MQTT_TOPIC_PREFIX={mqtt_prefix}"
            ], check=True, capture_output=True)

            # Set service to auto-start
            subprocess.run([
                str(self.nssm_path), "set", self.backend_service,
                "Start", "SERVICE_AUTO_START"
            ], check=True, capture_output=True)
            
            # Set description
            subprocess.run([
                str(self.nssm_path), "set", self.backend_service,
                "Description", "Nurse Calling System Backend API Server"
            ], check=True, capture_output=True)
            
            print(f"✅ {self.backend_service} service installed and configured")
            return True
            
        except Exception as e:
            print(f"❌ Failed to install backend service: {e}")
            return False
    
    def install_frontend_service(self):
        """Install frontend as Windows service (using http-server or similar)"""
        if not self.node_exe:
            print("❌ Node.js not found!")
            return False
    
        if not self.frontend_dist.exists():
            print(f"❌ Frontend dist not found at {self.frontend_dist}")
            return False
    
        # Check if http-server is installed globally
        try:
            subprocess.run(
                ["npm", "list", "-g", "http-server"],
                capture_output=True,
                check=True,
                shell=True
            )
        except:
            print("📦 Installing http-server globally...")
            try:
                subprocess.run(
                    ["npm", "install", "-g", "http-server"],
                    check=True,
                    shell=True,
                    timeout=300
                )
            except Exception as e:
                print(f"❌ Failed to install http-server: {e}")
                return False
    
        # Find http-server.cmd (not .js!)
        http_server_cmd = None
        npm_global_paths = [
            Path(os.environ.get('APPDATA', '')) / "npm" / "http-server.cmd",
            Path(r"C:\Program Files\nodejs") / "http-server.cmd",
            Path(r"C:\Users") / os.environ.get('USERNAME', 'administrator') / "AppData" / "Roaming" / "npm" / "http-server.cmd"
        ]
    
        for path in npm_global_paths:
            if path.exists():
                http_server_cmd = str(path)
                print(f"✓ Found http-server at: {http_server_cmd}")
                break
    
        if not http_server_cmd:
            print("❌ Could not find http-server.cmd")
            print("   Checked locations:")
            for path in npm_global_paths:
                print(f"   - {path}")
            return False
    
        # Check if service exists first
        if self.service_exists(self.frontend_service):
            print(f"✅ {self.frontend_service} already registered. Skipping to preserve manual configurations.")
            return True
    
        print(f"📦 Installing {self.frontend_service} service...")
        try:
            # Fix AppParameters and remove proxy flag (Task 1 & Task 2)
            frontend_dist_str = str(self.frontend_dist)
            app_params = f'"{frontend_dist_str}" -p 5173 -c-1'
            
            # Install frontend service directly using the batch file
            subprocess.run([
                str(self.nssm_path), "install", self.frontend_service,
                str(http_server_cmd), app_params
            ], check=True, capture_output=True)
            
            # Set AppDirectory (Task 1)
            subprocess.run([
                str(self.nssm_path), "set", self.frontend_service,
                "AppDirectory", str(self.frontend_dist)
            ], check=True, capture_output=True)
        
            # Auto-start
            subprocess.run([
                str(self.nssm_path), "set", self.frontend_service,
                "Start", "SERVICE_AUTO_START"
            ], check=True, capture_output=True)
        
            # Description
            subprocess.run([
                str(self.nssm_path), "set", self.frontend_service,
                "Description", "Nurse Calling System Frontend Web Server"
            ], check=True, capture_output=True)
        
            print(f"✅ {self.frontend_service} service installed and configured")
            return True
        
        except Exception as e:
            print(f"❌ Failed to install frontend service: {e}")
            return False
    
    def install_ingestion_service(self):
        """Install ingestion script as Windows service"""
        if not self.ingestion_script.exists():
            print(f"⚠️  Ingestion script not found at {self.ingestion_script}")
            print("   Skipping ingestion service installation")
            return True  # Not critical
        
        if not self.python_exe:
            print("ERROR: Python interpreter not found for ingestion service")
            print("   Install Python 3 and re-run service installation")
            return False

        # Check if service exists first
        if self.service_exists(self.ingestion_service):
            print(f"✅ {self.ingestion_service} already registered. Skipping to preserve manual configurations.")
            return True
        
        print(f"📦 Installing {self.ingestion_service} service...")
        try:
            # Quote executable and script paths (Task 1)
            python_exe_str = str(self.python_exe)
            ingestion_script_str = str(self.ingestion_script)
            
            # Install service
            subprocess.run([
                str(self.nssm_path), "install", self.ingestion_service,
                python_exe_str, f'"{ingestion_script_str}"'
            ], check=True, capture_output=True)
            
            # Set AppDirectory (Task 1)
            subprocess.run([
                str(self.nssm_path), "set", self.ingestion_service,
                "AppDirectory", str(self.ingestion_script.parent)
            ], check=True, capture_output=True)

            # Inject Environment Variables with PYTHONUTF8=1 (Task 3 & Task 5)
            env_vars = self.load_env_dict(self.install_path / "ingestion-script" / ".env")
            db_url = env_vars.get('DATABASE_URL', '')
            broker_url = env_vars.get('Local_Broker_URL', '127.0.0.1')
            broker_port = env_vars.get('Local_Broker_PORT', '1883')
            mqtt_prefix = env_vars.get('MQTT_TOPIC_PREFIX', 'ah/2/NCS')

            subprocess.run([
                str(self.nssm_path), "set", self.ingestion_service, "AppEnvironmentExtra",
                f"DATABASE_URL={db_url}",
                f"Local_Broker_URL={broker_url}",
                f"Local_Broker_PORT={broker_port}",
                "Cloud_Broker_PORT=8883",
                "Cloud_Broker_URL=test.mosquitto.org",
                f"MQTT_TOPIC_PREFIX={mqtt_prefix}",
                "PYTHONUTF8=1"
            ], check=True, capture_output=True)
            
            # Auto-start
            subprocess.run([
                str(self.nssm_path), "set", self.ingestion_service,
                "Start", "SERVICE_AUTO_START"
            ], check=True, capture_output=True)
            
            # Description
            subprocess.run([
                str(self.nssm_path), "set", self.ingestion_service,
                "Description", "Nurse Calling System Data Ingestion Service"
            ], check=True, capture_output=True)
            
            print(f"✅ {self.ingestion_service} service installed and configured")
            return True
            
        except Exception as e:
            print(f"❌ Failed to install ingestion service: {e}")
            return False
        
    def install_backend_dependencies(self):
        """Install backend npm dependencies"""
        backend_dir = self.install_path / "backend"
        node_modules = backend_dir / "node_modules"
    
        if node_modules.exists():
            print("✅ Backend dependencies already installed")
            return True
    
        print("📦 Installing backend dependencies...")
        print("   This may take 5-10 minutes...")
    
        try:
            subprocess.run(
                ["npm", "install"],
                cwd=str(backend_dir),
                check=True,
                shell=True,
                timeout=900
            )
            print("✅ Backend dependencies installed")
            return True
        except Exception as e:
            print(f"❌ Failed to install backend dependencies: {e}")
            return False

    def run_prisma_migrations(self):
        """Run Prisma migrations to create database tables"""
        if self.skip_migration:
            print("⏭️  Skipping database migrations (update mode enabled)")
            return True
        
        backend_dir = self.install_path / "backend"

        print("📊 Running database migrations...")
        print("   Creating database tables...")
        try:
            # Generate Prisma client
            print("   Generating Prisma client...")
            subprocess.run(
                ["npx", "prisma", "generate"],
                cwd=str(backend_dir),
                check=True,
                shell=True,
                timeout=120
            )
        
            # Run migrations
            print("   Applying migrations...")
            subprocess.run(
                ["npx", "prisma", "migrate", "deploy"],
                cwd=str(backend_dir),
                check=True,
                shell=True,
                timeout=300
            )
        
            print("✅ Database migrations complete")
            return True
        except Exception as e:
            print(f"❌ Migration failed: {e}")
            print("   Trying to push schema instead...")
        try:
            subprocess.run(
                ["npx", "prisma", "db", "push"],
                cwd=str(backend_dir),
                check=True,
                shell=True,
                timeout=300
            )
            print("✅ Database schema pushed successfully")
            return True
        except Exception as e2:
            print(f"❌ Schema push also failed: {e2}")
            return False    
        
    def run_database_seed(self):
        """Run database seeding to populate initial data"""
        backend_dir = self.install_path / "backend"
    
        print("🌱 Seeding database...")
        print("   Populating initial data...")
    
        try:
            subprocess.run(
                ["npm", "run", "seed"],
                cwd=str(backend_dir),
                check=True,
                shell=True,
                timeout=300
            )
        
            print("✅ Database seeded successfully")
            return True
        except subprocess.CalledProcessError as e:
            print(f"⚠️  Seeding failed (exit code {e.returncode})")
            print("   This is okay if data already exists")
            return False
        except Exception as e:
            print(f"⚠️  Seeding error: {e}")
            print("   Continuing anyway...")
            return False
    
    def start_service(self, service_name):
        """Start a Windows service"""
        if not self.service_exists(service_name):
            print(f"❌ Service {service_name} does not exist")
            return False
    
        if self.service_running(service_name):
            print(f"✅ {service_name} already running")
            return True
    
        print(f"▶️  Starting {service_name}...")
        try:
            result = subprocess.run(
                ["sc", "start", service_name], 
                capture_output=True, 
                text=True
            )
        
            # Error 1056 means already running
            if result.returncode == 1056:
                print(f"✅ {service_name} already running")
                return True
            elif result.returncode != 0:
                print(f"⚠️  {service_name} failed to start")
                print(f"   Error code: {result.returncode}")
                if result.stderr:
                    print(f"   {result.stderr.strip()}")
                return False
        
            time.sleep(3)
        
            if self.service_running(service_name):
                print(f"✅ {service_name} started successfully")
                return True
            else:
                print(f"⚠️  {service_name} failed to start")
                return False
        except Exception as e:
            print(f"❌ Error starting {service_name}: {e}")
            return False
        
    def restart_service(self, service_name):
        """Restart a Windows service"""
        print(f"🔄 Restarting {service_name}...")
        self.stop_service(service_name)
        time.sleep(2)
        return self.start_service(service_name)
    
    def install_all_services(self):
        """Install all NCS services"""
        if not self.download_nssm():
            return False
    
        print("\n" + "="*60)
        print("📦 Installing NCS Services")
        print("="*60)
    
        success = True
    
        # Install backend dependencies first
        if not self.install_backend_dependencies():
            print("⚠️  Backend dependencies installation failed")
            print("   Services may not start properly")

        # Run database migrations
        if self.skip_migration:
            print("⏭️  Skipping database migrations and seeding (update mode enabled)")
        else:
            if not self.run_prisma_migrations():
                print("⚠️  Database migrations failed")
                print("   Backend may not work properly")
                success = False
            else:
                self.run_database_seed()

        # Install backend service
        if not self.install_backend_service():
            success = False

        # Install frontend service
        if not self.install_frontend_service():
            success = False

        # Install ingestion script Python dependencies
        if not self.install_ingestion_dependencies():
            print("⚠️  Ingestion script dependencies installation failed")
            print("   Ingestion service may not start properly")
            success = False
    
        # Install ingestion (optional)
        if not self.install_ingestion_service():
            success = False
    
        return success
    
    def install_ingestion_dependencies(self):
        """Install Python dependencies for ingestion script"""
        requirements_file = self.install_path / "ingestion-script" / "requirements.txt"
        
        if not self.python_exe:
            print("ERROR: Python interpreter not found for ingestion dependencies")
            print("   Install Python 3 and re-run service installation")
            return False
        
        if not requirements_file.exists():
            print(f"⚠️  Requirements file not found at {requirements_file}")
            return False
        
        print("📦 Installing Python dependencies for ingestion script...")
        
        try:
            subprocess.run(
                [
                    str(self.python_exe),
                    "-m",
                    "pip",
                    "install",
                    "--disable-pip-version-check",
                    "-r",
                    str(requirements_file),
                ],
                check=True,
                timeout=900,
                capture_output=True
            )
            print("✅ Python dependencies installed")
            return True
        except Exception as e:
            print(f"❌ Failed to install Python dependencies: {e}")
            return False
    
    def start_ingestion_direct(self):
        """Start ingestion script directly (backup if service fails)"""
        if not self.ingestion_script.exists():
            print(f"❌ Ingestion script not found at {self.ingestion_script}")
            return False
        
        if not self.python_exe:
            print("ERROR: Python interpreter not found for ingestion script")
            return False

        print(f"▶️  Starting ingestion script directly...")
        print(f"   Script: {self.ingestion_script}")
        
        try:
            # Start ingestion script in background
            subprocess.Popen(
                [str(self.python_exe), str(self.ingestion_script)],
                cwd=str(self.ingestion_script.parent),
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=subprocess.CREATE_NEW_CONSOLE if sys.platform == 'win32' else 0
            )
            print(f"✅ Ingestion script started in background")
            return True
        except Exception as e:
            print(f"❌ Failed to start ingestion script: {e}")
            return False
    
    def start_all_services(self):
        """Start all NCS services"""
        print("\n" + "="*60)
        print("▶️  Starting NCS Services")
        print("="*60)
        
        services = [
            self.backend_service,
            self.frontend_service,
            self.ingestion_service
        ]
        
        for service in services:
            if self.service_exists(service):
                self.start_service(service)
        
        print("\n✅ Services started!")
    
    def stop_all_services(self):
        """Stop all NCS services"""
        print("\n⏸️  Stopping NCS Services...")
        
        services = [
            self.ingestion_service,
            self.frontend_service,
            self.backend_service
        ]
        
        for service in services:
            self.stop_service(service)
    
    def remove_all_services(self):
        """Remove all NCS services"""
        print("\n🗑️  Removing NCS Services...")
        
        services = [
            self.ingestion_service,
            self.frontend_service,
            self.backend_service
        ]
        
        for service in services:
            self.remove_service(service)
    
    def show_service_status(self):
        """Display status of all services"""
        print("\n" + "="*60)
        print("📊 NCS Service Status")
        print("="*60)
        
        services = [
            self.backend_service,
            self.frontend_service,
            self.ingestion_service
        ]
        
        for service in services:
            if self.service_exists(service):
                status = "🟢 RUNNING" if self.service_running(service) else "🔴 STOPPED"
                print(f"  {service}: {status}")
            else:
                print(f"  {service}: ⚪ NOT INSTALLED")
        
        print("="*60)

def extract_bundled_files(base_path: Path, install_path: Path):
    """Extract bundled files from .exe"""
    if not getattr(sys, 'frozen', False):
        print("ℹ️  Running in development mode - no extraction needed")
        return True
    
    print("📦 Extracting bundled files...")
    print(f"   From: {base_path}")
    print(f"   To: {install_path}")
    
    # Files to extract
    files = [
        "nssm.exe",
        "python-3.12.10-amd64.exe",
        "node-v22.18.0-x64.msi",
        "postgresql-18.1-2-windows-x64.exe",
        "mosquitto-2.0.18-install-windows-x64.exe",
    ]
    
    for file_name in files:
        src = base_path / file_name
        dst = install_path / file_name
        
        if src.exists() and not dst.exists():
            try:
                print(f"  📄 {file_name}")
                shutil.copy2(src, dst)
            except Exception as e:
                print(f"  ❌ Failed to extract {file_name}: {e}")
        elif dst.exists():
            print(f"  ✓ {file_name} (already exists)")
    
    # Folders to extract (only dist directories)
    folders = {
        "backend": ["dist", "prisma", "package.json", ".env"],
        "frontend": ["dist", "package.json"],
        "ingestion-script": ["ingestion.py", "requirements.txt", ".env"]
    }
    
    for folder_name, items in folders.items():
        for item in items:
            src_item = base_path / folder_name / item
            dst_item = install_path / folder_name / item
            
            if src_item.exists():
                dst_item.parent.mkdir(parents=True, exist_ok=True)
                
                if src_item.is_dir():
                    print(f"  📁 {folder_name}/{item}/")
                    shutil.copytree(src_item, dst_item, dirs_exist_ok=True)
                else:
                    print(f"  📄 {folder_name}/{item}")
                    shutil.copy2(src_item, dst_item)
    
    # Ensure backend/dist/public exists (required by backend server)
    public_dir = install_path / "backend" / "dist" / "public"
    if not public_dir.exists():
        print(f"  📁 Creating backend/dist/public...")
        public_dir.mkdir(parents=True, exist_ok=True)
        
    print("✅ Files extracted")
    return True

def install_prerequisites(install_path: Path):
    """Install Python, Node.js, PostgreSQL, and Mosquitto"""
    # Check if install_ncs module exists
    try:
        from install_ncs import NCSInstaller
    except ImportError:
        print("⚠️  install_ncs.py not found - skipping prerequisites installation")
        print("   Please install Node.js, PostgreSQL, and Mosquitto manually")
        return False
    
    installer = NCSInstaller()
    installer.base_dir = install_path
    installer.postgres_exe = install_path / "postgresql-18.1-2-windows-x64.exe"
    installer.mosquitto_exe = install_path / "mosquitto-2.0.18-install-windows-x64.exe"
    installer.node_exe = install_path / "node-v22.18.0-x64.msi"
    installer.python_exe = install_path / "python-3.12.10-amd64.exe"
    
    print("\n" + "="*60)
    print("🔧 Installing Prerequisites")
    print("="*60)
    
    try:
        # Check what's already installed
        checks = installer.preflight_check()

        # Install only what's missing
        node_ok = any(name == "Node.js" and ok for name, ok in checks)
        postgres_ok = any(name == "PostgreSQL" and ok for name, ok in checks)
        mosquitto_ok = any(name == "Mosquitto" and ok for name, ok in checks)

        if not installer.ensure_python_available():
            print("ERROR: Python could not be installed automatically")
            return False

        if not installer.ensure_node_available():
            print("ERROR: Node.js could not be downloaded automatically")
            return False

        if not installer.ensure_postgresql_available():
            print("ERROR: PostgreSQL could not be prepared automatically")
            return False

        if not installer.ensure_mosquitto_available():
            print("ERROR: Mosquitto could not be downloaded automatically")
            return False

        if not node_ok:
            if not installer.install_nodejs():
                print("⚠️  Please install Node.js manually and restart")
                return False
        
        if not postgres_ok:
            installer.install_postgresql()
        
        if not mosquitto_ok:
            installer.install_mosquitto()
        
        # Setup database
        installer.setup_database()
        
        # Configure Mosquitto
        installer.configure_mosquitto()
        
        return True
        
    except Exception as e:
        print(f"❌ Installation failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def show_menu():
    """Show interactive menu"""
    print("\n" + "="*60)
    print("🏥 Nurse Calling System - Service Manager")
    print("="*60)
    print("\n--- INSTALLATION ---")
    print("1. Install Prerequisites (Python, Node.js, PostgreSQL, Mosquitto)")
    print("2. Install NCS Services (Full Installation)")
    print("\n--- UPDATES ---")
    print("3. Update Frontend & Backend (Skip DB Migrations)")
    print("4. Update Frontend, Backend & Ingestion (Skip DB Migrations)")
    print("5. Update Backend Only (Skip DB Migrations)")
    print("6. Update Frontend Only (Skip DB Migrations)")
    print("\n--- SERVICE MANAGEMENT ---")
    print("7. Start Services")
    print("8. Stop Services")
    print("9. Remove Services")
    print("10. Show Service Status")
    print("\n--- MAINTENANCE ---")
    print("11. Run Database Migrations & Seed")
    print("12. Open Dashboard")
    print("13. Launch Device Simulator (Test Mode)")
    print("14. Run Migrations + Update All (No Seed)")
    print("15. Launch Device Simulator (Dummy Run)")
    print("\n--- QUICK UPDATES ---")
    print("17. Update Frontend Only (Copy dist + Restart Service)")
    print("18. Exit")
    print("\n" + "="*60)
    
    choice = input("Enter choice (1-18): ").strip()
    return choice

def main():
    """Main entry point"""
    print("="*60)
    print("Nurse Calling System - Production Launcher")
    print("="*60)
    print(f"Python: {sys.version}")
    print(f"Frozen: {getattr(sys, 'frozen', False)}")
    
    # Check admin rights
    if not is_admin():
        print("\nWARNING: Administrator privileges required!")
        print("   Attempting to restart with admin rights...")
        if run_as_admin():
            sys.exit(0)
        else:
            print("ERROR: Failed to get admin rights")
            print("   Please right-click and 'Run as Administrator'")
            input("\nPress Enter to exit...")
            return 1
    
    print("SUCCESS: Running with administrator privileges")
    
    base_path = get_base_path()
    install_path = get_install_path()
    
    print(f"📁 Base path: {base_path}")
    print(f"📁 Installation directory: {install_path}")
    
    # Extract files if running from .exe
    try:
        if not extract_bundled_files(base_path, install_path):
            print("❌ Failed to extract files")
            input("\nPress Enter to exit...")
            return 1
    except Exception as e:
        print(f"Extraction error: {e}")
        import traceback
        traceback.print_exc()
        input("\nPress Enter to exit...")
        return 1
    
    # Create service manager
    service_mgr = NCSServiceManager(install_path)
    
    # AUTO-DETECT NETWORK CONFIGURATION
    service_mgr.auto_update_configs()
    
    # Show current service status as a quick info line before the menu
    if getattr(sys, 'frozen', False):
        backend_running = service_mgr.service_running(service_mgr.backend_service)
        status_str = "✅ Services Running" if backend_running else "⚠️  Services Not Running"
        print(f"\n{status_str} — Use the menu below to manage the system.")
    
    # Interactive menu
    while True:
        try:
            choice = show_menu()
            
            if choice == "1":
                install_prerequisites(install_path)
            
            elif choice == "2":
                if install_prerequisites(install_path):
                    service_mgr = NCSServiceManager(install_path, skip_migration=False, update_mode="full_install")
                    service_mgr.install_all_services()
            
            elif choice == "3":
                print("\n🔄 Updating Frontend & Backend (Skipping Database Migrations)...")
                service_mgr = NCSServiceManager(install_path, skip_migration=True, update_mode="frontend_backend_update")
                service_mgr.install_all_services()
                service_mgr.start_all_services()
            
            elif choice == "4":
                print("\n🔄 Updating Frontend, Backend & Ingestion (Skipping Database Migrations)...")
                service_mgr = NCSServiceManager(install_path, skip_migration=True, update_mode="full_update_no_migration")
                
                # Stop existing services first
                print("⏸️  Stopping services to perform update...")
                service_mgr.stop_service(service_mgr.ingestion_service)
                service_mgr.stop_service(service_mgr.backend_service)
                service_mgr.stop_service(service_mgr.frontend_service)
                time.sleep(2)
                
                # Install/Update dependencies
                service_mgr.install_backend_dependencies()
                service_mgr.install_ingestion_dependencies()
                
                # Run installation steps
                service_mgr.install_all_services()
                
                # Restart services
                service_mgr.start_all_services()
                print("✅ Frontend, Backend, and Ingestion services updated and started")
            
            elif choice == "5":
                print("\n🔄 Updating Backend Only (Skipping Database Migrations)...")
                service_mgr = NCSServiceManager(install_path, skip_migration=True, update_mode="backend_only")
                service_mgr.install_backend_dependencies()
                if service_mgr.backend_dist.exists():
                    service_mgr.stop_service(service_mgr.backend_service)
                    time.sleep(2)
                    service_mgr.start_service(service_mgr.backend_service)
                    print("✅ Backend service restarted")
                else:
                    print("❌ Backend dist not found")
            
            elif choice == "6":
                print("\n🔄 Updating Frontend Only (Skipping Database Migrations)...")
                service_mgr = NCSServiceManager(install_path, skip_migration=True, update_mode="frontend_only")
                service_mgr.install_frontend_service()
                service_mgr.start_service(service_mgr.frontend_service)
                print("✅ Frontend service restarted")
            
            elif choice == "7":
                service_mgr.start_all_services()
                print("\n🌐 Dashboard: http://localhost:5173")
                print("🔌 Backend API: http://localhost:3000")
            
            elif choice == "8":
                service_mgr.stop_all_services()
            
            elif choice == "9":
                confirm = input("\n⚠️  Remove all services? (yes/no): ")
                if confirm.lower() == "yes":
                    service_mgr.remove_all_services()
            
            elif choice == "10":
                service_mgr.show_service_status()
            
            elif choice == "11":
                service_mgr = NCSServiceManager(install_path)
                if service_mgr.run_prisma_migrations():
                    service_mgr.run_database_seed()
            
            elif choice == "12":
                print("\n🌐 Opening dashboard...")
                webbrowser.open("http://localhost:5173")
            
            elif choice == "13":
                print("\n🤖 Launching Device Simulator in Test Mode...")
                base_path = Path(sys._MEIPASS) if getattr(sys, 'frozen', False) else install_path
                device_simulator_path = base_path / "device_simulator.py"
                if device_simulator_path.exists():
                    try:
                        # Run device simulator with Python
                        python_exe = service_mgr.python_exe or "python"
                        subprocess.Popen(
                            [str(python_exe), str(device_simulator_path)],
                            cwd=str(install_path),
                            creationflags=subprocess.CREATE_NEW_CONSOLE if sys.platform == 'win32' else 0
                        )
                        print("✅ Device simulator started in new window")
                        print("   - Publishing test devices D-TEST-001 to D-TEST-006")
                        print("   - Test mode: m=0 (testing/development mode)")
                        print("   - Default IP: 192.168.17.14")
                    except Exception as e:
                        print(f"❌ Failed to start device simulator: {e}")
                else:
                    print(f"❌ Device simulator not found at {device_simulator_path}")
            
            elif choice == "14":
                print("\n🔄 Applying Pending Migrations + Updating All Services (No Seed)...")
                service_mgr = NCSServiceManager(install_path)
                
                # Stop services first
                service_mgr.stop_all_services()
                time.sleep(2)
                
                # Install/update dependencies
                service_mgr.install_backend_dependencies()
                service_mgr.install_ingestion_dependencies()
                
                # Run prisma generate + migrate deploy (no seed)
                service_mgr.run_prisma_migrations()
                
                # Install/update services (skip seed)
                service_mgr.skip_migration = True
                service_mgr.install_all_services()
                
                # Start all services
                service_mgr.start_all_services()
                print("✅ Migrations applied, services updated and started (seed not run)")
            
            elif choice == "15":
                print("\n🤖 Launching Device Simulator (Dummy Run — publish status once)...")
                base_path = Path(sys._MEIPASS) if getattr(sys, 'frozen', False) else install_path
                device_simulator_path = base_path / "device_simulator.py"
                if device_simulator_path.exists():
                    try:
                        python_exe = service_mgr.python_exe or "python"
                        subprocess.Popen(
                            [str(python_exe), str(device_simulator_path), "--status"],
                            cwd=str(install_path),
                            creationflags=subprocess.CREATE_NEW_CONSOLE if sys.platform == 'win32' else 0
                        )
                        print("✅ Device simulator started in new window (dummy mode)")
                        print("   Publishing one-time status for all devices, then exiting")
                    except Exception as e:
                        print(f"❌ Failed to start device simulator: {e}")
                else:
                    print(f"❌ Device simulator not found at {device_simulator_path}")
            
            elif choice == "17":
                print("\n🔄 Updating Frontend Only (Copy dist + Restart Service)...")
                service_mgr = NCSServiceManager(install_path, skip_migration=True, update_mode="frontend_only")
                if service_mgr.frontend_dist.exists():
                    service_mgr.stop_service(service_mgr.frontend_service)
                    time.sleep(2)
                    service_mgr.install_frontend_service()
                    service_mgr.start_service(service_mgr.frontend_service)
                    print("✅ Frontend dist copied and service restarted successfully")
                else:
                    print("❌ Frontend dist not found — make sure frontend/dist exists")

            elif choice == "18":
                print("\n👋 Goodbye!")
                break
            
            else:
                print("❌ Invalid choice")
            
            input("\nPress Enter to continue...")
            
        except Exception as e:
            print(f"\n❌ Error: {e}")
            import traceback
            traceback.print_exc()
            input("\nPress Enter to continue...")
    
    return 0

if __name__ == "__main__":
    try:
        exit_code = main()
        sys.exit(exit_code)
    except KeyboardInterrupt:
        print("\n\nInterrupted by user")
        sys.exit(0)
    except Exception as e:
        print(f"\nFatal error: {e}")
        import traceback
        traceback.print_exc()
        input("\nPress Enter to exit...")
        sys.exit(1)
