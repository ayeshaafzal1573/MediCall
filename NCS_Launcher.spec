# -*- mode: python ; coding: utf-8 -*-
# PyInstaller spec file for NCS Launcher
# This bundles ALL files including installers and project folders

import os
from pathlib import Path

block_cipher = None

# Get the current directory (project root)
project_root = Path.cwd()

# Collect all files and folders to bundle
datas = []

# Installer files
installer_files = [
    'node-v22.18.0-x64.msi',
    'postgresql-18.1-2-windows-x64.exe',
    'mosquitto-2.0.18-install-windows-x64.exe',
    'install_ncs.py',
]

for file_name in installer_files:
    file_path = project_root / file_name
    if file_path.exists():
        datas.append((str(file_path), '.'))

# Project folders - collect files manually, excluding node_modules and build artifacts
def collect_folder_excluding(folder_path, dest_name, excludes=None):
    """Recursively collect files from a folder, excluding specified patterns"""
    if excludes is None:
        excludes = []
    
    collected = []
    folder = Path(folder_path)
    
    for item in folder.rglob('*'):
        if item.is_file():
            # Check if any parent directory matches an exclude pattern
            rel_path = item.relative_to(folder)
            skip = False
            for exclude in excludes:
                if exclude in str(rel_path):
                    skip = True
                    break
            
            if not skip:
                # Calculate destination path
                dest_path = str(Path(dest_name) / rel_path.parent)
                collected.append((str(item), dest_path))
    
    return collected

# Patterns to exclude from bundling
exclude_patterns = [
    'node_modules',
    '.cache',
    '__pycache__',
    '.git',
    'dist',
    '.next',
    '.turbo',
    'coverage',
    '.env',
    '.venv',
    'venv',
]

project_folders = [
    'backend',
    'frontend',
    'ingestion-script',
]

for folder_name in project_folders:
    folder_path = project_root / folder_name
    if folder_path.exists() and folder_path.is_dir():
        folder_files = collect_folder_excluding(folder_path, folder_name, exclude_patterns)
        datas.extend(folder_files)
        print(f"📂 {folder_name}: {len(folder_files)} files collected")

print(f"📦 Total data items: {len(datas)}")

a = Analysis(
    ['ncs_launcher.py'],
    pathex=[],
    binaries=[],
    datas=datas,
    hiddenimports=[],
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
    name='NCS_Launcher',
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
    # icon='icon.ico',  # Uncomment and add icon.ico file if you have one
)
