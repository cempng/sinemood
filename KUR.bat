@echo off
cd /d "%~dp0"
if exist IzlemeRehberi.exe goto install
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js bulunamadi. Acilan sayfadan LTS surumunu kurup bu dosyayi tekrar calistir.
  echo  Node.js not found. Install the LTS version from the opened page, then run this again.
  start "" https://nodejs.org/
  pause
  exit /b 1
)
:install
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\kur.ps1"
if errorlevel 1 pause
