@echo off
setlocal
cd /d "%~dp0"
echo Update UI V7.1 - Professional Academic Experience
echo Database, akun dan volume Docker tidak diubah.
if not exist "frontend\src\main.jsx" goto failed
if not exist "static\theme-v71.css" goto failed
call BUILD_FRONTEND.bat
if errorlevel 1 goto failed
echo.
echo Build selesai. Restart server dan gunakan JALANKAN_V6_POSTGRES.bat untuk PostgreSQL.
echo Jika menggunakan SQLite, gunakan JALANKAN_WINDOWS.bat seperti sebelumnya.
pause
exit /b 0
:failed
echo Build gagal. Periksa Node.js, npm, dan koneksi internet. Jangan hapus database atau volume Docker.
pause
exit /b 1
