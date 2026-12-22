@echo off
title BEAMX - Smart RCC Beam Designer
cd /d "%~dp0"

echo ==============================================
echo   BEAMX - Smart RCC Beam Designer (IS 456:2000)
echo ==============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Please install Node.js 22 LTS or newer from https://nodejs.org
  echo Then close and re-open this launcher.
  echo.
  pause
  exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODEVER=%%v
echo Detected Node.js: %NODEVER%
echo.

if not exist "node_modules" (
  echo Installing dependencies (first time only)...
  call npm.cmd install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
  echo.
)

echo Starting BEAMX server on http://localhost:3000 ...
echo Keep this window open while using BEAMX. Press Ctrl+C to stop.
echo.
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm.cmd run dev
pause
