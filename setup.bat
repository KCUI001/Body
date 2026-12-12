@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在安装 Body 依赖...
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run check
if errorlevel 1 goto failed
call npm run build:web
if errorlevel 1 goto failed
echo 构建完成。双击 start.bat 打开 Body
pause
exit /b 0
:failed
echo 未构建完成，请查看上面的错误。
pause
exit /b 1
