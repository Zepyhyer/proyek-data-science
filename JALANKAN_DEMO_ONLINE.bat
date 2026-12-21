@echo off
setlocal
cd /d "%~dp0"
echo MODE DEMO ONLINE - hanya data simulasi.
echo Sandi awal mudah ditebak. Jangan gunakan data akademik asli.
set "MONITOR_DEMO_ONLINE=1"
set "MONITOR_HTTPS=1"
call JALANKAN_WINDOWS.bat
endlocal
