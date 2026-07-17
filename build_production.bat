@echo off
REM NCS Production Build Script
REM Builds frontend, backend, and creates single .exe

REM Add Python to PATH
set PATH=C:\Users\hc\AppData\Local\Programs\Python\Python314;C:\Users\hc\AppData\Local\Programs\Python\Python314\Scripts;%PATH%

REM Parse optional flags
set "SKIP_MIGRATE=0"
set "MODE_14=0"
set "FRONTEND_ONLY=0"
if "%1"=="skip-migrate" set "SKIP_MIGRATE=1"
if "%1"=="14" set "MODE_14=1"
if "%1"=="frontend-only" set "FRONTEND_ONLY=1"


REM Set default local broker IP
set "LOCAL_BROKER_URL=192.168.17.14"

echo ========================================
echo NCS Production Builder
echo ========================================
echo.

REM Step 1: Check Prerequisites
echo [1/4] Checking prerequisites...
echo.

REM Check Python
python --version >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Python not found!
    echo Please install Python 3.x from https://www.python.org/
    pause
    exit /b 1
)
echo   - Python: OK

REM Check Node.js
call node --version >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js not found!
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)
echo   - Node.js: OK

REM Check npm
call npm --version >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: npm not found!
    pause
    exit /b 1
)
echo   - npm: OK

REM Check PyInstaller
python -m pip show pyinstaller >nul 2>&1
if errorlevel 1 (
    echo   - PyInstaller: Not installed, installing...
    python -m pip install pyinstaller
    if errorlevel 1 (
        echo ERROR: Failed to install PyInstaller
        pause
        exit /b 1
    )
)
echo   - PyInstaller: OK

echo.
echo [✓] All prerequisites satisfied
echo.

REM ============================================================
REM FRONTEND-ONLY MODE: Build frontend and exit
REM ============================================================
if "%FRONTEND_ONLY%"=="1" (
    echo.
    echo ========================================
    echo  Frontend-Only Build Mode
    echo ========================================
    echo.

    cd frontend
    if not exist "package.json" (
        echo ERROR: frontend/package.json not found!
        cd ..
        pause
        exit /b 1
    )

    REM Install dependencies if needed
    if not exist "node_modules" (
        echo   Installing frontend dependencies...
        call npm install
        if %ERRORLEVEL% NEQ 0 (
            echo ERROR: Frontend npm install failed
            cd ..
            pause
            exit /b 1
        )
    )

    echo   Building Vite project...
    call npm run build
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Frontend build failed
        cd ..
        pause
        exit /b 1
    )

    if not exist "dist" (
        echo ERROR: frontend/dist not created!
        cd ..
        pause
        exit /b 1
    )

    REM SPA fallback fix - duplicate index.html as 404.html so http-server
    REM serves it on unmatched routes, letting React Router take over
    echo   Adding SPA fallback for client-side routing...
    copy /Y "dist\index.html" "dist\404.html" >nul

    cd ..
    echo.
    echo ========================================
    echo  Frontend Build Successful!
    echo ========================================
    echo.
    echo   frontend/dist/ is ready.
    echo   Run option 17 in NCS_Software.exe to deploy it.
    echo.
    pause
    exit /b 0
)

REM Step 2: Build Backend
echo [2/4] Building backend...
echo.

cd backend
if not exist "package.json" (
    echo ERROR: backend/package.json not found!
    cd ..
    pause
    exit /b 1
)

REM Install dependencies if needed
if not exist "node_modules" (
    echo   Installing backend dependencies...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Backend npm install failed
        cd ..
        pause
        exit /b 1
    )
)

REM Conditional Prisma migration
set "PRISMA_DONE=0"
if "%MODE_14%"=="1" (
    echo   [14 Mode] Running prisma generate + migrate deploy...
    call npm run prisma:generate
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Prisma generate failed
        cd ..
        pause
        exit /b 1
    )
    call npm run prisma:migrate:deploy
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Prisma migrate deploy failed
        cd ..
        pause
        exit /b 1
    )
    echo   [OK] 14 Mode done
    set "PRISMA_DONE=1"
)
if "%PRISMA_DONE%"=="0" if "%SKIP_MIGRATE%"=="0" (
    echo   Running Prisma migration...
    call npm run prisma:migrate
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Prisma migration failed
        cd ..
        pause
        exit /b 1
    )
)
if "%PRISMA_DONE%"=="0" if "%SKIP_MIGRATE%"=="1" (
    echo   Skipping Prisma migration as per flag
)

REM Build TypeScript
echo   Compiling TypeScript...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Backend build failed
    cd ..
    pause
    exit /b 1
)

REM Check if dist was created
if not exist "dist" (
    echo ERROR: backend/dist not created!
    cd ..
    pause
    exit /b 1
)

echo   [✓] Backend built successfully
cd ..
echo.

REM Step 3: Build Frontend
echo [3/4] Building frontend...
echo.

cd frontend
if not exist "package.json" (
    echo ERROR: frontend/package.json not found!
    cd ..
    pause
    exit /b 1
)

REM Install dependencies if needed
if not exist "node_modules" (
    echo   Installing frontend dependencies...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Frontend npm install failed
        cd ..
        pause
        exit /b 1
    )
)

REM Build Vite project
echo   Building Vite project...
REM Copy .env file to frontend before building
if exist "frontend\.env" (
    echo   Using existing .env file
) else (
    if exist "frontend\.env.example" (
        echo   Copying .env.example to .env
        copy "frontend\.env.example" "frontend\.env"
    ) else (
        echo   WARNING: No .env file found in frontend!
    )
)
call npm run build
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Frontend build failed
    cd ..
    pause
    exit /b 1
)

REM Check if dist was created
if not exist "dist" (
    echo ERROR: frontend/dist not created!
    cd ..
    pause
    exit /b 1
)

REM SPA fallback fix - duplicate index.html as 404.html so http-server
REM serves it on unmatched routes, letting React Router take over
echo   Adding SPA fallback for client-side routing...
copy /Y "dist\index.html" "dist\404.html" >nul

echo   [✓] Frontend built successfully
cd ..
echo.

REM Step 4: Download/Check NSSM
echo [4/4] Checking NSSM (Windows Service Manager)...
echo.

if not exist "nssm.exe" (
    echo WARNING: nssm.exe not found in project root!
    echo.
    echo NSSM is REQUIRED to create Windows services.
    echo.
    echo Please download NSSM:
    echo   1. Go to https://nssm.cc/download
    echo   2. Download nssm-2.24.zip
    echo   3. Extract win64/nssm.exe to this folder
    echo.
    echo After downloading, run this script again.
    echo.
    pause
    exit /b 1
)
echo   [✓] nssm.exe found
echo.

REM Step 5: Check other installers
echo [5/5] Checking installers...
echo.

set "MISSING_FILES="

if not exist "node-v22.18.0-x64.msi" (
    echo   ⚠️  node-v22.18.0-x64.msi not found
    set "MISSING_FILES=1"
)

if not exist "postgresql-18.1-2-windows-x64.exe" (
    echo   ⚠️  postgresql-18.1-2-windows-x64.exe not found
    set "MISSING_FILES=1"
)

if not exist "mosquitto-2.0.18-install-windows-x64.exe" (
    echo   ⚠️  mosquitto-2.0.18-install-windows-x64.exe not found
    set "MISSING_FILES=1"
)

if defined MISSING_FILES (
    echo.
    echo WARNING: Some installer files are missing.
    echo The .exe will build but won't be able to install prerequisites.
    echo.
    echo Place these files in the project root before building:
    echo   - node-v22.18.0-x64.msi
    echo   - postgresql-18.1-2-windows-x64.exe
    echo   - mosquitto-2.0.18-install-windows-x64.exe
    echo.
    set /p continue="Continue anyway? (Y/N): "
    if /i not "%continue%"=="Y" (
        exit /b 1
    )
)
echo.

REM Step 6: Build .exe with PyInstaller
echo [6/6] Building NCS_Software.exe...
echo.
echo This may take 5-10 minutes...
echo.

python -m PyInstaller --clean --noconfirm NCS_Software.spec

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo ========================================
    echo Build Failed!
    echo ========================================
    echo.
    echo Check the error messages above for details.
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo Build Successful!
echo ========================================
echo.
echo The production executable is ready:
echo   📦 dist\NCS_Software.exe
echo.
echo What's included:
echo   - backend/dist/ (compiled TypeScript)
echo   - frontend/dist/ (built Vite app)
echo   - ingestion-script/
echo   - nssm.exe (service manager)
echo   - All installers (Node.js, PostgreSQL, Mosquitto)
echo.
echo File size: 
dir /s dist\NCS_Software.exe | find "NCS_Software.exe"
echo.
echo To use:
echo   1. Copy NCS_Software.exe to target machine
echo   2. Run as Administrator
echo   3. Follow the menu to install and start services
echo.
echo ========================================
echo.

pause