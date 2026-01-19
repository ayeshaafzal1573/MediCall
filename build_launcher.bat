@echo off
REM Build script for creating NCS Launcher .exe file
REM This uses PyInstaller to bundle everything into a single executable

echo ========================================
echo NCS Launcher - Build Script
echo ========================================
echo.

REM Check if PyInstaller is installed
python -m pip show pyinstaller >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo Installing PyInstaller...
    python -m pip install pyinstaller
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Failed to install PyInstaller
        pause
        exit /b 1
    )
)

echo.
echo Building launcher.exe...
echo This may take a few minutes...
echo.

REM Build with PyInstaller using spec file
REM The spec file bundles all required files and folders
echo.
echo Building with spec file (includes all files and folders)...
pyinstaller --clean --noconfirm NCS_Launcher.spec
set BUILD_RESULT=%ERRORLEVEL%

REM Alternative: Build without spec file (manual data bundling)
REM pyinstaller --onefile ^
REM     --name "NCS_Launcher" ^
REM     --console ^
REM     --clean ^
REM     --noconfirm ^
REM     --add-data "node-v22.18.0-x64.msi;." ^
REM     --add-data "postgresql-18.1-2-windows-x64.exe;." ^
REM     --add-data "mosquitto-2.0.18-install-windows-x64.exe;." ^
REM     --add-data "install_ncs.py;." ^
REM     --add-data "backend;backend" ^
REM     --add-data "frontend;frontend" ^
REM     --add-data "ingestion-script;ingestion-script" ^
REM     ncs_launcher.py

echo.

if %BUILD_RESULT% EQU 0 (
    echo ========================================
    echo Build Successful!
    echo ========================================
    echo.
    echo The launcher executable is at: dist\NCS_Launcher.exe
    echo.
    echo NOTE: The .exe includes ALL files and folders bundled inside.
    echo Just give users the single NCS_Launcher.exe file - that's all they need!
    echo.
) else (
    echo ========================================
    echo Build Failed!
    echo ========================================
    echo.
    echo Check the error messages above for details.
    echo.
)

pause
