@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Body
if not exist "web-build\index.html" (
    echo 请先双击 setup.bat 构建 Body
    pause
    exit /b 1
)
where python >nul 2>&1
if errorlevel 1 (
    echo 请安装 Python 3，或使用 npm run web
    pause
    exit /b 1
)
python desktop.py
if errorlevel 1 pause
