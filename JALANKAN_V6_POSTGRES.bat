@echo off
setlocal
cd /d "%~dp0"
if defined DATABASE_URL goto build
where docker >nul 2>&1
if errorlevel 1 (
 echo Instal Docker Desktop atau set DATABASE_URL untuk PostgreSQL yang sudah tersedia.
 goto failed
)
if not exist .env (
 py -3 -c "from pathlib import Path; import secrets; Path('.env').write_text('POSTGRES_PASSWORD='+secrets.token_hex(24)+'\n')"
 if errorlevel 1 goto failed
)
for /f "usebackq tokens=1,* delims==" %%A in (".env") do if "%%A"=="POSTGRES_PASSWORD" set "PG_SECRET=%%B"
if not defined PG_SECRET goto failed
if "%PG_SECRET%"=="CHANGE_TO_A_LONG_RANDOM_SECRET" goto failed
set "DATABASE_URL=postgresql+psycopg://monitor_ti:%PG_SECRET%@127.0.0.1:55432/monitor_ti"
docker compose up -d --wait
if errorlevel 1 goto failed
:build
if not exist "frontend\dist\index.html" (
 call BUILD_FRONTEND.bat
 if errorlevel 1 goto failed
)
call JALANKAN_WINDOWS.bat
endlocal
exit /b
:failed
echo PostgreSQL atau build React gagal. Periksa Docker Desktop, Node.js, Python, dan koneksi internet.
echo Tidak beralih diam-diam ke SQLite. Lihat README.md.
pause
exit /b 1
