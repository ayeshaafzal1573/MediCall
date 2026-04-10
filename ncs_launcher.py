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
    """Get installation directory (where .exe is located or script runs)"""
    if getattr(sys, 'frozen', False):
        return Path(sys.executable).parent.absolute()
    return Path(__file__).parent.absolute()

class NCSServiceManager:
    def __init__(self, install_path: Path):
        self.install_path = install_path
        self.backend_dist = install_path / "backend" / "dist"
        self.frontend_dist = install_path / "frontend" / "dist"
        self.ingestion_script = install_path / "ingestion-script" / "ingestion.py"
        
        # Service names
        self.backend_service = "NCS_Backend"
        self.frontend_service = "NCS_Frontend"
        self.ingestion_service = "NCS_Ingestion"
        
        # Paths for service executables
        self.nssm_path = install_path / "nssm.exe"
        self.node_exe = self.find_node_exe()
        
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
    
    def download_nssm(self):
        """Download NSSM (Non-Sucking Service Manager) if not present"""
        if self.nssm_path.exists():
            print(f"✅ NSSM already present at {self.nssm_path}")
            return True
        
        print("📥 Downloading NSSM (Windows Service Manager)...")
        
        print("⚠️  NSSM not found!")
        print("   Please download NSSM from https://nssm.cc/download")
        print("   Extract nssm.exe (from win64 folder) to:")
        print(f"   {self.install_path}")
        return False
    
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
        """Remove a Windows service"""
        if not self.service_exists(service_name):
            return True
        
        self.stop_service(service_name)
        
        print(f"🗑️  Removing {service_name}...")
        try:
            subprocess.run(["sc", "delete", service_name], check=True, capture_output=True)
            time.sleep(2)
            return True
        except Exception as e:
            print(f"⚠️  Failed to remove {service_name}: {e}")
            return False
    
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
        
        # Remove existing service if present
        self.remove_service(self.backend_service)
        
        print(f"📦 Installing {self.backend_service} service...")
        
        try:
            # Install service with NSSM
            subprocess.run([
                str(self.nssm_path), "install", self.backend_service,
                str(self.node_exe),
                str(server_js)
            ], check=True, capture_output=True)
            
            # Set working directory
            subprocess.run([
                str(self.nssm_path), "set", self.backend_service,
                "AppDirectory", str(self.backend_dist.parent)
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
            
            print(f"✅ {self.backend_service} service installed")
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
    
        # Remove existing service
        self.remove_service(self.frontend_service)
    
        print(f"📦 Installing {self.frontend_service} service...")
    
        try:
            # Use CMD to run the batch file
            subprocess.run([
            str(self.nssm_path), "install", self.frontend_service,
            "cmd.exe",
            "/c",
            http_server_cmd,
            str(self.frontend_dist),
            "-p", "5173",
            "-c-1",
            "--proxy", "http://localhost:5173?"  # SPA fallback
            ], check=True, capture_output=True)
        
            # Set working directory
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
        
            print(f"✅ {self.frontend_service} service installed")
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
        
        # Remove existing service
        self.remove_service(self.ingestion_service)
        
        print(f"📦 Installing {self.ingestion_service} service...")
        
        try:
            # Install service
            subprocess.run([
                str(self.nssm_path), "install", self.ingestion_service,
                sys.executable,
                str(self.ingestion_script)
            ], check=True, capture_output=True)
            
            # Set working directory
            subprocess.run([
                str(self.nssm_path), "set", self.ingestion_service,
                "AppDirectory", str(self.ingestion_script.parent)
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
            
            print(f"✅ {self.ingestion_service} service installed")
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
        if not self.run_prisma_migrations():
            print("⚠️  Database migrations failed")
            print("   Backend may not work properly")
        else:
            # Only seed if migrations succeeded
            self.run_database_seed()
    
        # Install backend
        if not self.install_backend_service():
            success = False
    
        # Install frontend
        if not self.install_frontend_service():
            success = False
    
        # Install ingestion (optional)
        self.install_ingestion_service()
    
        return success
    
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
        "ingestion-script": ["ingestion.py", "requirements.txt"]
    }
    
    for folder_name, items in folders.items():
        for item in items:
            src_item = base_path / folder_name / item
            dst_item = install_path / folder_name / item
            
            if src_item.exists():
                dst_item.parent.mkdir(parents=True, exist_ok=True)
                
                if src_item.is_dir():
                    if not dst_item.exists():
                        print(f"  📁 {folder_name}/{item}/")
                        shutil.copytree(src_item, dst_item, dirs_exist_ok=True)
                    else:
                        print(f"  ✓ {folder_name}/{item}/ (already exists)")
                else:
                    if not dst_item.exists():
                        print(f"  📄 {folder_name}/{item}")
                        shutil.copy2(src_item, dst_item)
                    else:
                        print(f"  ✓ {folder_name}/{item} (already exists)")
    
    print("✅ Files extracted")
    return True

def install_prerequisites(install_path: Path):
    """Install Node.js, PostgreSQL, and Mosquitto"""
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
    print("\n1. Install Prerequisites (Node.js, PostgreSQL, Mosquitto)")
    print("2. Install NCS Services")
    print("3. Start Services")
    print("4. Stop Services")
    print("5. Remove Services")
    print("6. Show Service Status")
    print("7. Open Dashboard")
    print("8. Run Database Migrations & Seed")
    print("9. Exit")
    print("\n" + "="*60)
    
    choice = input("Enter choice (1-9): ").strip()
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
    
    # Interactive menu
    while True:
        try:
            choice = show_menu()
            
            if choice == "1":
                install_prerequisites(install_path)
            
            elif choice == "2":
                service_mgr.install_all_services()
            
            elif choice == "3":
                service_mgr.start_all_services()
                print("\n🌐 Dashboard: http://localhost:5173")
                print("🔌 Backend API: http://localhost:3000")
            
            elif choice == "4":
                service_mgr.stop_all_services()
            
            elif choice == "5":
                confirm = input("\n⚠️  Remove all services? (yes/no): ")
                if confirm.lower() == "yes":
                    service_mgr.remove_all_services()
            
            elif choice == "6":
                service_mgr.show_service_status()
            
            elif choice == "7":
                print("\n🌐 Opening dashboard...")
                webbrowser.open("http://localhost:5173")
            
            elif choice == "8":
                service_mgr = NCSServiceManager(install_path)
                if service_mgr.run_prisma_migrations():
                    service_mgr.run_database_seed()

            elif choice == "9":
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