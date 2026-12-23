@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Jalankan JALANKAN_WINDOWS.bat terlebih dahulu.
  pause
  exit /b 1
)
.venv\Scripts\python.exe -m pip install --timeout 300 --retries 10 -r requirements-test.txt
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_integration.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_pa_superadmin.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_react_portal.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_revisi_v75.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_revisi_v76.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_student_accounts_v761.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_revisi_v77.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_legacy_login.py AKUN_UJI_LOKAL.txt
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_integrasi_lima.py
if errorlevel 1 exit /b 1
.venv\Scripts\python.exe backend\tests\test_portal_v8.py
if errorlevel 1 exit /b 1
pause
