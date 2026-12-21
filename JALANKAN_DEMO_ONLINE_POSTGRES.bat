@echo off
setlocal
cd /d "%~dp0"
echo MODE DEMO ONLINE - hanya data simulasi. Bagikan kepada peserta tepercaya saja.
set "MONITOR_DEMO_ONLINE=1"
set "MONITOR_HTTPS=1"
call JALANKAN_V6_POSTGRES.bat
endlocal
