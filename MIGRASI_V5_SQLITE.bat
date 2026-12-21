@echo off
setlocal
cd /d "%~dp0"
set "DATABASE_URL="
set "MONITOR_DB="
set /p "SOURCE=Path lengkap monitor.db V5.4 (tanpa kutip): "
if not defined SOURCE exit /b 1
if not exist ".venv\Scripts\python.exe" (
 echo Jalankan V6 terlebih dahulu untuk instalasi dependency.
 pause
 exit /b 1
)
".venv\Scripts\python.exe" migrate_v5.py "%SOURCE%"
pause
endlocal
