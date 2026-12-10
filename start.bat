@echo off
setlocal enabledelayedexpansion

:: ============================================
::   Body App - Quick Launch
::   Double-click this file to open the app
:: ============================================

cd /d "%~dp0"

:: Check if web-build exists
if not exist "web-build\index.html" (
    echo [ERROR] web-build not found!
    echo Please run setup.bat first, or run: npm run build-web
    echo.
    pause
    exit /b 1
)

:: Check if port 8080 is already in use
netstat -ano | findstr ":8080.*LISTENING" >nul 2>&1
if !errorlevel!==0 (
    echo Port 8080 already in use, trying to free it...
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8080.*LISTENING"') do (
        taskkill /PID %%a /F >nul 2>&1
    )
    timeout /t 2 /nobreak >nul
)

:: Start HTTP server in background, redirect output to log
start "BodyServer" /MIN cmd /c "python -m http.server 8080 > server.log 2>&1"

:: Wait for server to start
echo Starting Body app...
timeout /t 3 /nobreak >nul

:: Open browser
start "" "http://localhost:8080"

echo.
echo ============================================
echo   Body App is running!
echo   Browser should open automatically.
echo   If not, visit: http://localhost:8080
echo ============================================
echo.
echo Close the server window when done.
echo.
timeout /t 5 /nobreak >nul
