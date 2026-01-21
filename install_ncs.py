import subprocess
import os
import time
import sys
from pathlib import Path

# Force unbuffered output for real-time display
os.environ['PYTHONUNBUFFERED'] = '1'
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(line_buffering=True)
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(line_buffering=True)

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
    
    def print_progress(self, message):
        """Print progress with flush to ensure immediate display"""
        print(message)
        sys.stdout.flush()
    
    def run_command_with_output(self, cmd, cwd=None, timeout=600, shell=True):
        """Run command and display output in real-time"""
        self.print_progress(f"  Running: {' '.join(cmd) if isinstance(cmd, list) else cmd}")
        
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            cwd=cwd,
            shell=shell
        )
        
        output_lines = []
        start_time = time.time()
        
        while True:
            # Check timeout
            if time.time() - start_time > timeout:
                process.kill()
                raise Exception(f"Command timed out after {timeout} seconds")
            
            # Check if process finished
            return_code = process.poll()
            if return_code is not None:
                # Drain remaining output
                remaining = process.stdout.read()
                if remaining:
                    print(remaining, end='')
                    sys.stdout.flush()
                    output_lines.append(remaining)
                break
            
            # Read line
            line = process.stdout.readline()
            if line:
                print(line, end='')
                sys.stdout.flush()
                output_lines.append(line)
        
        if return_code != 0:
            raise subprocess.CalledProcessError(return_code, cmd, ''.join(output_lines))
        
        return ''.join(output_lines)
    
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
        self.print_progress("[1/5] Installing PostgreSQL...")
        
        if self.is_postgresql_installed():
            self.print_progress("✓ PostgreSQL already installed, skipping...")
            return
        
        if not self.postgres_exe.exists():
            raise FileNotFoundError(f"PostgreSQL installer not found: {self.postgres_exe}")
        
        self.print_progress("  Starting PostgreSQL installation...")
        self.print_progress("  This will take 5-10 minutes. Please wait...")
        self.print_progress("  (The installer runs silently in the background)")
        
        # Create a thread to show progress dots
        import threading
        stop_progress = threading.Event()
        
        def show_progress():
            dots = 0
            while not stop_progress.is_set():
                dots = (dots + 1) % 4
                print(f"\r  Installing{'.' * dots}   ", end='')
                sys.stdout.flush()
                time.sleep(1)
        
        progress_thread = threading.Thread(target=show_progress, daemon=True)
        progress_thread.start()
        
        try:
            result = subprocess.run([
                str(self.postgres_exe),
                "--mode", "unattended",
                "--unattendedmodeui", "minimal",
                "--superpassword", self.db_password,
                "--serverport", self.db_port,
                "--enable-components", "server,commandlinetools"
            ], timeout=600, capture_output=True, text=True)
            
            stop_progress.set()
            progress_thread.join(timeout=2)
            print("\r" + " " * 50 + "\r", end='')  # Clear progress line
            
            if result.returncode != 0:
                self.print_progress(f"  Warning: Installer returned code {result.returncode}")
                if result.stderr:
                    self.print_progress(f"  Stderr: {result.stderr}")
            
        except subprocess.TimeoutExpired:
            stop_progress.set()
            progress_thread.join(timeout=2)
            print("\r" + " " * 50 + "\r", end='')
            self.print_progress("⚠️  PostgreSQL installation timed out")
            self.print_progress("   Please check Task Manager for running PostgreSQL installer")
            raise
        
        self.print_progress("✓ PostgreSQL installation completed")
        self.print_progress("  Waiting for PostgreSQL service to start...")
        time.sleep(10)
    
    def is_mosquitto_installed(self):
        """Check if Mosquitto is already installed"""
        mosquitto_path = Path(r"C:\Program Files\mosquitto\mosquitto.exe")
        return mosquitto_path.exists()
    
    def install_mosquitto(self):
        self.print_progress("[2/5] Installing Mosquitto...")
        
        if self.is_mosquitto_installed():
            self.print_progress("✓ Mosquitto already installed, skipping...")
            return
        
        if not self.mosquitto_exe.exists():
            raise FileNotFoundError(f"Mosquitto installer not found: {self.mosquitto_exe}")
        
        self.print_progress("  Installing Mosquitto MQTT broker...")
        
        try:
            result = subprocess.run([
                str(self.mosquitto_exe),
                "/S"
            ], timeout=180, capture_output=True, text=True)
            
            if result.returncode != 0:
                self.print_progress(f"  Warning: Installer returned code {result.returncode}")
            
        except subprocess.TimeoutExpired:
            self.print_progress("⚠️  Mosquitto installation timed out")
            raise
        
        self.print_progress("✓ Mosquitto installed")
        time.sleep(5)
    
    def setup_database(self):
        self.print_progress("[3/5] Creating database...")
        
        psql = self.find_psql_path()
        if not psql:
            raise FileNotFoundError("PostgreSQL psql.exe not found")
        
        env = os.environ.copy()
        env['PGPASSWORD'] = self.db_password
        
        self.print_progress("  Checking if database exists...")
        try:
            result = subprocess.run([
                psql, "-U", self.db_user, "-h", self.db_host, "-p", self.db_port,
                "-lqt"
            ], env=env, capture_output=True, text=True, timeout=60)
        except subprocess.TimeoutExpired:
            raise Exception("Database connection timed out")
        
        if self.db_name in result.stdout:
            self.print_progress(f"✓ Database '{self.db_name}' already exists")
            return
        
        self.print_progress(f"  Creating database '{self.db_name}'...")
        try:
            result = subprocess.run([
                psql, "-U", self.db_user, "-h", self.db_host, "-p", self.db_port,
                "-c", f"CREATE DATABASE {self.db_name};"
            ], env=env, capture_output=True, text=True, timeout=120)
        except subprocess.TimeoutExpired:
            raise Exception("Database creation timed out")
        
        if result.returncode != 0 and "already exists" not in result.stderr:
            raise Exception(f"Failed to create database: {result.stderr}")
        
        self.print_progress(f"✓ Database '{self.db_name}' created")
    
    def is_nodejs_installed(self):
        """Check if Node.js is already installed"""
        try:
            result = subprocess.run(["node", "--version"], capture_output=True, text=True, check=True, shell=True)
            return True, result.stdout.strip()
        except (FileNotFoundError, subprocess.CalledProcessError):
            pass
        
        # Check common installation paths
        node_paths = [
            r"C:\Program Files\nodejs\node.exe",
            r"C:\Program Files (x86)\nodejs\node.exe",
        ]
        for path in node_paths:
            if Path(path).exists():
                try:
                    result = subprocess.run([path, "--version"], capture_output=True, text=True)
                    if result.returncode == 0:
                        return True, result.stdout.strip()
                except:
                    pass
        
        return False, None
    
    def is_python_installed(self):
        """Check if Python is already installed"""
        try:
            result = subprocess.run([sys.executable, "--version"], capture_output=True, text=True, check=True)
            return True, result.stdout.strip()
        except:
            return False, None
    
    def install_nodejs(self):
        """Install Node.js if not present"""
        self.print_progress("[0/5] Checking Node.js...")
        
        node_installed, node_version = self.is_nodejs_installed()
        
        if node_installed:
            self.print_progress(f"✓ Node.js already installed: {node_version}")
            return True
        
        if not self.node_exe.exists():
            self.print_progress("❌ Node.js not found and installer not available!")
            self.print_progress(f"   Please install Node.js from https://nodejs.org/")
            self.print_progress(f"   Or place node-v22.18.0-x64.msi in: {self.base_dir}")
            return False
        
        self.print_progress("  Installing Node.js...")
        self.print_progress("  This may take 1-2 minutes...")
        
        try:
            result = subprocess.run([
                "msiexec", "/i", str(self.node_exe), 
                "/quiet", "/norestart", 
                "/L*v", str(self.base_dir / "nodejs_install.log")
            ], timeout=300, capture_output=True, text=True)
            
            if result.returncode == 0:
                self.print_progress("✓ Node.js installed successfully")
                self.print_progress("  ⚠️  You may need to restart this installer for Node.js to work properly")
                time.sleep(5)
                return True
            else:
                self.print_progress(f"⚠️  Node.js installer returned code: {result.returncode}")
                return False
                
        except subprocess.TimeoutExpired:
            self.print_progress("⚠️  Node.js installation timed out")
            return False
        except Exception as e:
            self.print_progress(f"⚠️  Node.js installation error: {e}")
            return False
    
    def preflight_check(self):
        """Check all prerequisites and display status"""
        self.print_progress("\n📋 Pre-flight Check:")
        self.print_progress("-" * 40)
        
        checks = []
        
        # Python
        python_ok, python_ver = self.is_python_installed()
        status = f"✓ Python: {python_ver}" if python_ok else "❌ Python: Not found"
        self.print_progress(f"  {status}")
        checks.append(("Python", python_ok))
        
        # Node.js
        node_ok, node_ver = self.is_nodejs_installed()
        status = f"✓ Node.js: {node_ver}" if node_ok else "❌ Node.js: Not found"
        self.print_progress(f"  {status}")
        checks.append(("Node.js", node_ok))
        
        # PostgreSQL
        postgres_ok = self.is_postgresql_installed()
        status = "✓ PostgreSQL: Installed" if postgres_ok else "❌ PostgreSQL: Not found"
        self.print_progress(f"  {status}")
        checks.append(("PostgreSQL", postgres_ok))
        
        # Mosquitto
        mosquitto_ok = self.is_mosquitto_installed()
        status = "✓ Mosquitto: Installed" if mosquitto_ok else "❌ Mosquitto: Not found"
        self.print_progress(f"  {status}")
        checks.append(("Mosquitto", mosquitto_ok))
        
        # npm (only if Node.js is installed)
        if node_ok:
            try:
                result = subprocess.run(["npm", "--version"], capture_output=True, text=True, check=True, shell=True)
                npm_ver = result.stdout.strip()
                self.print_progress(f"  ✓ npm: {npm_ver}")
                checks.append(("npm", True))
            except:
                self.print_progress("  ❌ npm: Not found")
                checks.append(("npm", False))
        
        self.print_progress("-" * 40)
        
        missing = [name for name, ok in checks if not ok]
        if missing:
            self.print_progress(f"  Missing: {', '.join(missing)}")
            self.print_progress("  These will be installed automatically.\n")
        else:
            self.print_progress("  All prerequisites are installed!\n")
        
        return checks
    
    def check_node_npm(self):
        """Check if Node.js and npm are installed, install if missing"""
        node_installed, node_version = self.is_nodejs_installed()
        
        if not node_installed:
            self.print_progress("  ⚠️  Node.js not found, attempting to install...")
            if not self.install_nodejs():
                raise FileNotFoundError("Node.js is not installed and could not be installed automatically")
            # Re-check after installation
            node_installed, node_version = self.is_nodejs_installed()
            if not node_installed:
                raise FileNotFoundError("Node.js installation completed but node is still not accessible. Please restart the installer.")
        
        self.print_progress(f"  ✓ Node.js version: {node_version}")
        
        try:
            result = subprocess.run(["npm", "--version"], capture_output=True, text=True, check=True, shell=True)
            npm_version = result.stdout.strip()
            self.print_progress(f"  ✓ npm version: {npm_version}")
        except (FileNotFoundError, subprocess.CalledProcessError):
            raise FileNotFoundError("npm is not installed. It should come with Node.js. Please reinstall Node.js.")
    
    def run_migrations(self):
        self.print_progress("[4/5] Running Prisma migrations...")
        
        self.print_progress("  Checking Node.js and npm...")
        self.check_node_npm()
        
        backend_dir = self.base_dir / "backend"
        if not backend_dir.exists():
            raise FileNotFoundError("Backend directory not found")
        
        os.chdir(backend_dir)
        
        node_modules = backend_dir / "node_modules"
        if not node_modules.exists():
            self.print_progress("  Installing backend dependencies...")
            self.print_progress("  This may take 5-10 minutes depending on your internet speed...")
            self.run_command_with_output(
                ["npm", "install"],
                cwd=str(backend_dir),
                timeout=900,
                shell=True
            )
            self.print_progress("  ✓ Dependencies installed")
        else:
            self.print_progress("  ✓ Dependencies already installed")
        
        self.print_progress("  Generating Prisma client...")
        self.run_command_with_output(
            ["npx", "prisma", "generate"],
            cwd=str(backend_dir),
            timeout=120,
            shell=True
        )
        
        self.print_progress("  Running database migrations...")
        migrations_dir = backend_dir / "prisma" / "migrations"
        
        if not migrations_dir.exists() or not any(migrations_dir.iterdir()):
            self.print_progress("  Creating initial migration...")
            self.run_command_with_output(
                ["npx", "prisma", "migrate", "dev", "--name", "init"],
                cwd=str(backend_dir),
                timeout=300,
                shell=True
            )
        else:
            self.run_command_with_output(
                ["npx", "prisma", "migrate", "deploy"],
                cwd=str(backend_dir),
                timeout=300,
                shell=True
            )
        
        os.chdir(self.base_dir)
        self.print_progress("✓ Migrations complete")
    
    def configure_mosquitto(self):
        self.print_progress("[5/5] Configuring Mosquitto...")
        
        config_path = Path(r"C:\Program Files\mosquitto\mosquitto.conf")
        data_dir = Path(r"C:\Program Files\mosquitto\data")
        
        data_dir.mkdir(parents=True, exist_ok=True)
        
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
        
        result = subprocess.run(
            ["net", "start", "mosquitto"],
            shell=True,
            capture_output=True,
            text=True
        )
        
        if "already been started" in result.stdout or result.returncode == 0:
            self.print_progress("✓ Mosquitto service is running")
        else:
            self.print_progress(f"⚠️  Mosquitto: {result.stdout.strip()}")
        
        self.print_progress("✓ Mosquitto configured")
    
    def run(self):
        self.print_progress("=" * 60)
        self.print_progress("  NCS Automated Installation")
        self.print_progress("=" * 60)
        self.print_progress("")
        
        try:
            # Run pre-flight check to show what's installed
            self.preflight_check()
            
            # Install Node.js first (required for npm/prisma)
            if not self.install_nodejs():
                self.print_progress("❌ Node.js is required. Please install it manually and try again.")
                raise FileNotFoundError("Node.js installation failed")
            
            self.install_postgresql()
            self.install_mosquitto()
            self.setup_database()
            self.run_migrations()
            self.configure_mosquitto()
            
            self.print_progress("\n" + "=" * 60)
            self.print_progress("  ✓ Installation Complete!")
            self.print_progress("=" * 60)
            self.print_progress(f"\n📊 PostgreSQL Configuration:")
            self.print_progress(f"   Host: {self.db_host}:{self.db_port}")
            self.print_progress(f"   Database: {self.db_name}")
            self.print_progress(f"   User: {self.db_user}")
            self.print_progress(f"   Password: {self.db_password}")
            self.print_progress(f"\n📡 MQTT Broker: localhost:1883")
            self.print_progress("\n" + "=" * 60)
            
        except subprocess.CalledProcessError as e:
            self.print_progress(f"\n✗ Installation failed:")
            self.print_progress(f"  Command: {e.cmd}")
            self.print_progress(f"  Return code: {e.returncode}")
            if e.output:
                self.print_progress(f"  Output: {e.output}")
            raise
        except FileNotFoundError as e:
            self.print_progress(f"\n✗ File not found: {e}")
            raise
        except Exception as e:
            self.print_progress(f"\n✗ Error: {e}")
            import traceback
            traceback.print_exc()
            raise

if __name__ == "__main__":
    installer = NCSInstaller()
    installer.run()