@echo off
setlocal enabledelayedexpansion

:: ============================================
::   Body App - First Time Setup / Rebuild
::   Installs dependencies and builds web version
:: ============================================

cd /d "%~dp0"

echo ============================================
echo   Body App - Setup
echo ============================================
echo.

:: Check node_modules
if not exist "node_modules" (
    echo [1/2] Installing dependencies...
    call npm install --prefer-offline
    if !errorlevel! neq 0 (
        echo [ERROR] npm install failed!
        pause
        exit /b 1
    )
    echo Dependencies installed.
    echo.
) else (
    echo [1/2] node_modules exists, skipping install.
    echo.
)

:: Build web
echo [2/2] Building web version...
call npx expo export --platform web --output-dir web-build
if !errorlevel! neq 0 (
    echo [WARN] Build had some issues, but check web-build anyway...
)

:: Fix JS path in index.html (absolute to relative)
if exist "web-build\index.html" (
    powershell -Command "(Get-Content 'web-build\index.html') -replace 'src=\"/_expo/', 'src=\"./_expo/' | Set-Content 'web-build\index.html'"
    echo Path fix applied.
)

echo.
echo ============================================
echo   Build complete!
echo   Now double-click start.bat to launch.
echo ============================================
echo.
pause
