import subprocess
import os
import time
from pathlib import Path

class NCSInstaller:
    def __init__(self):
        self.base_dir = Path.cwd()
        self.postgres_exe = self.base_dir / "postgresql-18.1-2-windows-x64.exe"
        self.mosquitto_exe = self.base_dir / "mosquitto-2.0.18-install-windows-x64.exe"
        self.node_exe = self.base_dir / "node-v22.18.0-x64.msi" 
        self.db_password = "yCxMRZcM5kUWkFGQRGno"
        self.db_name = "ncs_db"
        self.db_user = "postgres"
        self.db_host = "localhost"
        self.db_port = "5432"
        
    def is_postgresql_installed(self):
        """Check if PostgreSQL is already installed"""
        psql_paths = [
            r"C:\Program Files\PostgreSQL\18\bin\psql.exe",
            r"C:\Program Files\PostgreSQL\17\bin\psql.exe",
            r"C:\Program Files\PostgreSQL\16\bin\psql.exe",
        ]
        return any(Path(p).exists() for p in psql_paths)
    
    def find_psql_path(self):
        """Find psql.exe path"""
        for version in [18, 17, 16, 15, 14]:
            psql = Path(fr"C:\Program Files\PostgreSQL\{version}\bin\psql.exe")
            if psql.exists():
                return str(psql)
        return None
    
    def install_postgresql(self):
        print("[1/5] Installing PostgreSQL...")
        
        if self.is_postgresql_installed():
            print("✓ PostgreSQL already installed, skipping...")
            return
        
        if not self.postgres_exe.exists():
            raise FileNotFoundError(f"PostgreSQL installer not found: {self.postgres_exe}")
        
        # Silent install with timeout
        print("  This may take several minutes, please wait...")
        try:
            subprocess.run([
                str(self.postgres_exe),
                "--mode", "unattended",
                "--unattendedmodeui", "minimal",
                "--superpassword", self.db_password,
                "--serverport", self.db_port,
                "--enable-components", "server,commandlinetools"
            ], check=True, timeout=600)  # 10 minute timeout
        except subprocess.TimeoutExpired:
            print("⚠️  PostgreSQL installation is taking longer than expected.")
            print("   The installer may still be running in the background.")
            print("   Please wait for any PostgreSQL installer windows to complete.")
            raise Exception("PostgreSQL installation timed out. Please check if PostgreSQL is installed and try again.")
        
        print("✓ PostgreSQL installed")
        print("  Waiting for PostgreSQL service to start...")
        time.sleep(10)  # Wait for service to start
    
    def is_mosquitto_installed(self):
        """Check if Mosquitto is already installed"""
        mosquitto_path = Path(r"C:\Program Files\mosquitto\mosquitto.exe")
        return mosquitto_path.exists()
    
    def install_mosquitto(self):
        print("[2/5] Installing Mosquitto...")
        
        if self.is_mosquitto_installed():
            print("✓ Mosquitto already installed, skipping...")
            return
        
        if not self.mosquitto_exe.exists():
            raise FileNotFoundError(f"Mosquitto installer not found: {self.mosquitto_exe}")
        
        # Silent install with timeout
        print("  Installing Mosquitto MQTT broker...")
        try:
            subprocess.run([
                str(self.mosquitto_exe),
                "/S"
            ], check=True, timeout=180)  # 3 minute timeout
        except subprocess.TimeoutExpired:
            print("⚠️  Mosquitto installation is taking longer than expected.")
            raise Exception("Mosquitto installation timed out. Please check if Mosquitto is installed and try again.")
        
        print("✓ Mosquitto installed")
        time.sleep(5)  # Wait for service to be ready
    
    def setup_database(self):
        print("[3/5] Creating database...")
        
        psql = self.find_psql_path()
        if not psql:
            raise FileNotFoundError("PostgreSQL psql.exe not found. Please install PostgreSQL first.")
        
        # Set password environment variable
        env = os.environ.copy()
        env['PGPASSWORD'] = self.db_password
        
        # Check if database already exists (with timeout)
        try:
            result = subprocess.run([
                psql, "-U", self.db_user, "-h", self.db_host, "-p", self.db_port,
                "-lqt"
            ], env=env, capture_output=True, text=True, timeout=60)
        except subprocess.TimeoutExpired:
            raise Exception("Database connection timed out. Please ensure PostgreSQL service is running.")
        
        if self.db_name in result.stdout:
            print(f"✓ Database '{self.db_name}' already exists, skipping...")
            return
        
        # Create database (with timeout)
        try:
            result = subprocess.run([
                psql, "-U", self.db_user, "-h", self.db_host, "-p", self.db_port,
                "-c", f"CREATE DATABASE {self.db_name};"
            ], env=env, capture_output=True, text=True, timeout=120)
        except subprocess.TimeoutExpired:
            raise Exception("Database creation timed out. Please check PostgreSQL service.")
        
        if result.returncode != 0 and "already exists" not in result.stderr:
            raise Exception(f"Failed to create database: {result.stderr}")
        
        print(f"✓ Database '{self.db_name}' created")
    
    def is_nodejs_installed(self):
        """Check if Node.js is already installed"""
        try:
            result = subprocess.run(["node", "--version"], capture_output=True, text=True, check=True, shell=True)
            return True, result.stdout.strip()
        except (FileNotFoundError, subprocess.CalledProcessError):
            return False, None
    
    def check_node_npm(self):
        """Check if Node.js and npm are installed, install if missing"""
        # Check Node.js
        node_installed, node_version = self.is_nodejs_installed()
        
        if not node_installed:
            print("  ⚠️  Node.js not found")
            print("  ℹ️  Node.js installation is required but not automated in this script.")
            print("  ℹ️  Please install Node.js manually from: https://nodejs.org/")
            print("  ℹ️  Or place a Node.js installer (MSI) in the project root and update the script.")
            raise FileNotFoundError("Node.js is not installed. Please install Node.js from https://nodejs.org/")
        else:
            print(f"  Node.js version: {node_version}")
        
        # Check npm (comes with Node.js)
        try:
            # Try npm command (use shell=True on Windows to find npm in PATH)
            result = subprocess.run(["npm", "--version"], capture_output=True, text=True, check=True, shell=True)
            npm_version = result.stdout.strip()
            print(f"  npm version: {npm_version}")
        except (FileNotFoundError, subprocess.CalledProcessError):
            # Try alternative: npm.cmd on Windows
            try:
                result = subprocess.run(["npm.cmd", "--version"], capture_output=True, text=True, check=True, shell=True)
                npm_version = result.stdout.strip()
                print(f"  npm version: {npm_version}")
            except (FileNotFoundError, subprocess.CalledProcessError):
                raise FileNotFoundError("npm is not installed. npm should come with Node.js. Please reinstall Node.js.")
    
    def run_migrations(self):
        print("[4/5] Running Prisma migrations...")
        
        # Check Node.js and npm
        print("  Checking Node.js and npm...")
        self.check_node_npm()
        
        backend_dir = self.base_dir / "backend"
        if not backend_dir.exists():
            raise FileNotFoundError("Backend directory not found")
        
        os.chdir(backend_dir)
        
        # Check if node_modules exists, if not install dependencies
        node_modules = backend_dir / "node_modules"
        if not node_modules.exists():
            print("  Installing backend dependencies (this may take a few minutes)...")
            # Use shell=True on Windows to ensure npm is found
            try:
                subprocess.run(["npm", "install"], check=True, shell=True, timeout=600)  # 10 minute timeout
            except subprocess.TimeoutExpired:
                raise Exception("npm install timed out. Please check your internet connection and try again.")
            print("  ✓ Dependencies installed")
        else:
            print("  ✓ Dependencies already installed")
        
        # Generate Prisma client
        print("  Generating Prisma client...")
        try:
            subprocess.run(["npx", "prisma", "generate"], check=True, shell=True, timeout=120)  # 2 minute timeout
        except subprocess.TimeoutExpired:
            raise Exception("Prisma client generation timed out.")
        
        # Run migrations
        # migrate dev: Creates migration files and applies them (for development)
        # migrate deploy: Only applies existing migrations (for production/installation)
        # Since this is an installation script, we use migrate deploy
        # If migrations don't exist, we'll create them first with migrate dev
        print("  Running database migrations...")
        
        # Check if migrations directory exists
        migrations_dir = backend_dir / "prisma" / "migrations"
        try:
            if not migrations_dir.exists() or not any(migrations_dir.iterdir()):
                # No migrations exist, create initial migration
                print("  Creating initial migration...")
                subprocess.run(["npx", "prisma", "migrate", "dev", "--name", "init"], check=True, shell=True, timeout=300)  # 5 minute timeout
            else:
                # Migrations exist, just apply them
                subprocess.run(["npx", "prisma", "migrate", "deploy"], check=True, shell=True, timeout=300)  # 5 minute timeout
        except subprocess.TimeoutExpired:
            raise Exception("Database migration timed out. Please try again.")
        
        os.chdir(self.base_dir)
        print("✓ Migrations complete")
    
    def configure_mosquitto(self):
        print("[5/5] Configuring Mosquitto...")
        
        config_path = Path(r"C:\Program Files\mosquitto\mosquitto.conf")
        data_dir = Path(r"C:\Program Files\mosquitto\data")
        log_file = Path(r"C:\Program Files\mosquitto\mosquitto.log")
        
        # Create data directory if it doesn't exist
        data_dir.mkdir(parents=True, exist_ok=True)
        
        # Write configuration
        config_content = """listener 1883
allow_anonymous true
persistence true
persistence_location C:/Program Files/mosquitto/data/
log_dest file C:/Program Files/mosquitto/mosquitto.log
log_type error
log_type warning
log_type notice
log_type information
"""
        
        with open(config_path, 'w') as f:
            f.write(config_content)
        
        # Try to start service (may already be running)
        result = subprocess.run(
            ["net", "start", "mosquitto"],
            shell=True,
            capture_output=True,
            text=True
        )
        
        if "already been started" in result.stdout or result.returncode == 0:
            print("✓ Mosquitto service is running")
        else:
            print(f"⚠️  Mosquitto service start result: {result.stdout}")
        
        print("✓ Mosquitto configured")
    
    def run(self):
        print("=" * 60)
        print("  NCS Automated Installation")
        print("=" * 60)
        
        try:
            self.install_postgresql()
            self.install_mosquitto()
            self.setup_database()
            self.run_migrations()
            self.configure_mosquitto()
            
            print("\n" + "=" * 60)
            print("  ✓ Installation Complete!")
            print("=" * 60)
            print(f"\n📊 PostgreSQL Configuration:")
            print(f"   Host: {self.db_host}:{self.db_port}")
            print(f"   Database: {self.db_name}")
            print(f"   User: {self.db_user}")
            print(f"   Password: {self.db_password}")
            print(f"\n📡 MQTT Broker Configuration:")
            print(f"   URL: localhost:1883")
            print(f"\n📝 Next Steps:")
            print(f"   1. Start backend: cd backend && npm run dev")
            print(f"   2. Start frontend: cd frontend && npm run dev")
            print(f"   3. Start ingestion: cd ingestion-script && python ingestion.py")
            print("\n" + "=" * 60)
            
        except subprocess.CalledProcessError as e:
            print(f"\n✗ Installation failed during subprocess execution:")
            print(f"  Command: {e.cmd}")
            print(f"  Return code: {e.returncode}")
            if e.stdout:
                print(f"  Output: {e.stdout}")
            if e.stderr:
                print(f"  Error: {e.stderr}")
        except FileNotFoundError as e:
            print(f"\n✗ File not found: {e}")
            print(f"  Please ensure all required installer files are in the project root.")
        except Exception as e:
            print(f"\n✗ Error: {e}")
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    installer = NCSInstaller()
    installer.run()