# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec file for NCS Production Launcher
# Bundles only dist directories and essential files

import os
from pathlib import Path

block_cipher = None

# Get project root
project_root = Path.cwd()

# Collect data files
datas = []

# 1. Installer executables
installer_files = [
    'nssm.exe',  # Windows Service Manager - REQUIRED!
    'python-3.12.10-amd64.exe',
    'node-v22.18.0-x64.msi',
    'postgresql-18.1-2-windows-x64.exe',
    'mosquitto-2.0.18-install-windows-x64.exe',
]

for file_name in installer_files:
    file_path = project_root / file_name
    if file_path.exists():
        datas.append((str(file_path), '.'))
        print(f"OK Added: {file_name}")
    else:
        print(f"WARN  Missing: {file_name}")

# 2. Backend - only dist, prisma, and configs
backend_items = {
    'dist': 'backend/dist',
    'prisma': 'backend/prisma',
    'package.json': 'backend',
    '.env': 'backend',
}

for item, dest in backend_items.items():
    src_path = project_root / 'backend' / item
    if src_path.exists():
        if src_path.is_dir():
            # Recursively add directory
            for file in src_path.rglob('*'):
                if file.is_file():
                    rel_path = file.relative_to(project_root / 'backend')
                    dest_dir = str(Path('backend') / rel_path.parent)
                    datas.append((str(file), dest_dir))
            print(f"OK Added: backend/{item}/ ({len([f for f in src_path.rglob('*') if f.is_file()])} files)")
        else:
            datas.append((str(src_path), dest))
            print(f"OK Added: backend/{item}")
    else:
        print(f"WARN  Missing: backend/{item}")

# 3. Frontend - run build if needed
frontend_dir = project_root / 'frontend'
frontend_dist = frontend_dir / 'dist'

print("RUNNING Ensuring Frontend is built...")
import subprocess
try:
    if not (frontend_dir / 'node_modules').exists():
        subprocess.run(['npm', 'install'], cwd=str(frontend_dir), shell=True, check=True)
    subprocess.run(['npm', 'run', 'build'], cwd=str(frontend_dir), shell=True, check=True)
    # SPA fallback fix - this build step regenerates dist from scratch, which
    # wipes out any 404.html created earlier by build_production.bat. Recreate
    # it here so http-server can serve it on unmatched client-side routes.
    if frontend_dist.exists():
        import shutil as _shutil
        index_html = frontend_dist / 'index.html'
        if index_html.exists():
            _shutil.copy2(str(index_html), str(frontend_dist / '404.html'))
            print("OK Added: frontend/dist/404.html (SPA fallback)")
except Exception as e:
    print(f"WARN  Frontend build failed: {e}")

if frontend_dist.exists() and frontend_dist.is_dir():
    for file in frontend_dist.rglob('*'):
        if file.is_file():
            rel_path = file.relative_to(project_root / 'frontend')
            dest_dir = str(Path('frontend') / rel_path.parent)
            datas.append((str(file), dest_dir))
    print(f"OK Added: frontend/dist/ ({len([f for f in frontend_dist.rglob('*') if f.is_file()])} files)")
else:
    print(f"WARN  Missing: frontend/dist/ - Run 'npm run build' in frontend first!")

# 4. Ingestion script - CRITICAL: Include .env for environment variables
ingestion_items = ['ingestion.py', 'requirements.txt', '.env']
for item in ingestion_items:
    src_path = project_root / 'ingestion-script' / item
    if src_path.exists():
        datas.append((str(src_path), 'ingestion-script'))
        print(f"OK Added: ingestion-script/{item}")

# Include device simulator script
if (project_root / 'device_simulator.py').exists():
    datas.append((str(project_root / 'device_simulator.py'), '.'))
    print("OK Added: device_simulator.py")

print(f"\nPKG Total files to bundle: {len(datas)}")

a = Analysis(
    ['ncs_launcher.py'],  # Main script
    pathex=[],
    binaries=[],
    datas=datas,
    hiddenimports=[
        'paho',
        'paho.mqtt',
        'paho.mqtt.client',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'matplotlib',
        'numpy',
        'pandas',
        'scipy',
        'tkinter',
        'PyQt5',
        'PyQt6',
        'PIL',
        'cv2',
        'pytest',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='NCS_Software',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
# icon omitted – no icon will be embedded
)

print("\nDONE Spec file configuration complete!")
print(f"   Output: dist/NCS_Software.exe")
