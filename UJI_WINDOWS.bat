@echo off
setlocal
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "PYTHONPATH=%CD%"
set "GROQ_DISABLED=1"
set "MONITOR_LOCAL_ONLY=1"
set "MONITOR_HTTPS=0"
set "TEST_PDF="
if not exist ".venv\Scripts\python.exe" (
 echo Jalankan JALANKAN_WINDOWS.bat terlebih dahulu.
 goto fail
)
.venv\Scripts\python.exe backend\tests\test_topik2.py
if errorlevel 1 goto fail
.venv\Scripts\python.exe backend\tests\test_integrasi_lima.py
if errorlevel 1 goto fail
echo Uji Topik 2 dan integrasi lima topik berhasil.
pause
exit /b 0
:fail
echo Pemeriksaan belum berhasil. Baca pesan sebelumnya.
pause
exit /b 1
