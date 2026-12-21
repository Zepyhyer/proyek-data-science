@echo off
setlocal
cd /d "%~dp0"
if defined DATABASE_URL goto run
if not exist .env (
 echo Jalankan JALANKAN_V6_POSTGRES.bat terlebih dahulu.
 pause
 exit /b 1
)
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if "%%A"=="POSTGRES_PASSWORD" set "PG_SECRET=%%B"
if not defined PG_SECRET exit /b 1
set "DATABASE_URL=postgresql+psycopg://monitor_ti:%PG_SECRET%@127.0.0.1:55432/monitor_ti"
docker compose up -d --wait
if errorlevel 1 exit /b 1
:run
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
