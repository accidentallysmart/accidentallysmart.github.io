@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 18 or newer is required.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Created website\.env from .env.example.
  echo Edit website\.env and add your Discord OAuth application values.
  pause
  exit /b 1
)
node server.js
pause
