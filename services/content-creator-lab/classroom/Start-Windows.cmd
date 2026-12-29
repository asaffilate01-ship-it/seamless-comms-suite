@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 and start again. & pause & exit /b 1)
start "" /b cmd /c "timeout /t 3 >nul & start http://localhost:4180"
node server.mjs
pause
