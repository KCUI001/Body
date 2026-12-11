@echo off
chcp 65001 >nul
title Body App

cd /d "%~dp0"

REM 检查 Python
where python >nul 2>&1
if errorlevel 1 (
    echo ❌ 找不到 Python！
    echo 请先安装 Python 3.8+: https://www.python.org/downloads/
    echo 安装时勾选 "Add Python to PATH"
    pause
    exit /b 1
)

REM 检查 web-build
if not exist "web-build\index.html" (
    echo ❌ 找不到 web-build\index.html
    echo 请先在项目根目录运行:
    echo   npx expo export --platform web --output-dir web-build
    pause
    exit /b 1
)

REM 杀掉旧进程（可选，不强制）
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":18080.*LISTENING" 2^>nul') do (
    taskkill /PID %%a /F >nul 2>&1
)

REM 启动
python desktop.py

pause
