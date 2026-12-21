@echo off
setlocal
cd /d "%~dp0frontend"
where npm >nul 2>&1
if errorlevel 1 (
 echo Instal Node.js LTS terlebih dahulu agar React dapat dibangun.
 exit /b 1
)
call npm install
if errorlevel 1 exit /b 1
call npm run build
if errorlevel 1 exit /b 1
endlocal
