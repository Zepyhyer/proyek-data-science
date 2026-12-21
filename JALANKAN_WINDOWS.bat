@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
 py -3 -m venv .venv
 if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -c "import fastapi,uvicorn,jinja2,multipart,itsdangerous" >nul 2>&1
if errorlevel 1 (
 ".venv\Scripts\python.exe" -m pip install -r requirements.txt
 if errorlevel 1 goto failed
)
if defined DATABASE_URL (
 ".venv\Scripts\python.exe" -c "import sqlalchemy,psycopg" >nul 2>&1
 if errorlevel 1 (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto failed
 )
 echo Database PostgreSQL aktif melalui DATABASE_URL.
) else (
 echo Database SQLite lokal V6. Untuk PostgreSQL gunakan panduan README.
)
if not exist "frontend\dist\index.html" (
 call BUILD_FRONTEND.bat
 if errorlevel 1 echo React belum berhasil dibangun. Portal klasik tetap tersedia; lihat README.
)
echo Website: http://127.0.0.1:8000
if "%MONITOR_DEMO_ONLINE%"=="1" echo MODE DEMO ONLINE - hanya data simulasi, password awal mudah ditebak.
".venv\Scripts\python.exe" app.py
pause
exit /b
:failed
echo Gagal menyiapkan aplikasi. Lihat README.md.
pause
exit /b 1
