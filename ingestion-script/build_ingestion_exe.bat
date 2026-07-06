@echo off
echo ===================================================
echo NCS Ingestion Service EXE Builder
echo ===================================================

REM Check for PyInstaller
python -m pip show pyinstaller >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Installing PyInstaller...
    python -m pip install pyinstaller
)

echo [INFO] Building Ingestion Service EXE...
python -m PyInstaller --onefile --console --name NCS_Ingestion_Service --icon=NONE ingestion.py

echo [OK] EXE build complete. Check the 'dist' folder.
pause
