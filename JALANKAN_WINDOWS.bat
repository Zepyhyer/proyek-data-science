@echo off
setlocal
cd /d "%~dp0"
title Sistem Cerdas Akademik TI UHO - 5 Topik
if exist .venv\Scripts\python.exe goto install
where py >nul 2>nul
if not errorlevel 1 (
  py -3.12 --version >nul 2>nul
  if not errorlevel 1 (
    py -3.12 -m venv .venv
    if errorlevel 1 goto gagal
    goto install
  )
)
python -c "import sys; assert sys.version_info[:2] == (3, 12)" >nul 2>nul
if errorlevel 1 (
  echo Python 3.12 belum tersedia. Instal Python 3.12 64-bit terlebih dahulu.
  pause
  exit /b 1
)
python -m venv .venv
if errorlevel 1 goto gagal
:install
.venv\Scripts\python.exe -c "import sys; assert sys.version_info[:2] == (3, 12)" >nul 2>nul
if errorlevel 1 (
  echo Virtual environment tidak memakai Python 3.12. Buat ulang folder .venv.
  goto gagal
)
echo Memeriksa dependensi. Unduhan pertama dapat memerlukan waktu.
.venv\Scripts\python.exe -m pip install --timeout 300 --retries 10 -r requirements.txt
if errorlevel 1 goto gagal
echo.
echo Portal umum: http://127.0.0.1:8000
echo Portal Ketua Jurusan: http://127.0.0.1:8000/kajur/login
echo Buka AKUN_UJI_LOKAL.txt untuk akun seluruh angkatan 2024. Kajur lokal: kajur / kajur. Jangan unggah daftar sandi ke internet.
echo Tekan Ctrl+C untuk menghentikan aplikasi.
.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
if errorlevel 1 goto gagal
exit /b 0
:gagal
echo Instalasi atau startup gagal. Baca pesan error di atas.
echo Jika unduhan timeout, jalankan kembali file ini dengan koneksi stabil.
pause
exit /b 1
