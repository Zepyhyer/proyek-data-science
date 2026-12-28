@echo off
setlocal
cd /d "%~dp0"
title TI UHO - Portal Akademik - Topik 2
set "MONITOR_LOCAL_ONLY=1"
set "MONITOR_PRODUCTION=0"
set "MONITOR_HTTPS=0"
set "MONITOR_DB=%CD%\instance\monitor_v72.db"
set "GROQ_DISABLED=1"
set "PYTHONUTF8=1"
set "PYTHONPATH=%CD%"
set "PIP_DISABLE_PIP_VERSION_CHECK=1"
if exist ".venv\Scripts\python.exe" goto packages
py -3.12 -c "import sys; assert sys.maxsize > 2**32" >nul 2>&1
if errorlevel 1 goto usepython
py -3.12 -m venv .venv
if errorlevel 1 goto fail
goto packages
:usepython
python -c "import sys; assert sys.version_info[:2] == (3, 12) and sys.maxsize > 2**32" >nul 2>&1
if errorlevel 1 goto needpython
python -m venv .venv
if errorlevel 1 goto fail
:packages
set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import sys; assert sys.version_info[:2] == (3,12) and sys.maxsize > 2**32" >nul 2>&1
if errorlevel 1 goto needpython
if not exist "wheels\*.whl" goto source
echo [1/2] Memeriksa paket lokal Windows x64...
"%PY%" -m pip install --no-index --find-links=wheels -r requirements-test.txt
if errorlevel 1 goto fail
if not exist "frontend\dist\index.html" goto build
goto ready
:source
echo [1/2] Menginstal dependensi versi Git...
"%PY%" -m pip install -r requirements-test.txt
if errorlevel 1 goto fail
:build
pushd frontend
call npm ci --no-audit --no-fund
if errorlevel 1 goto buildfail
call npm run check
if errorlevel 1 goto buildfail
popd
:ready
"%PY%" -m pip check
if errorlevel 1 goto fail
echo [2/2] Menyiapkan portal. Tunggu sampai server siap.
echo Portal umum http://127.0.0.1:8000/login
echo Portal Kajur http://127.0.0.1:8000/kajur/login
echo Tekan Ctrl+C untuk berhenti.
"%PY%" scripts\localhost_topik2.py
if errorlevel 1 goto fail
exit /b 0
:needpython
echo Pasang Python 3.12 x64. Gunakan folder baru jika .venv memakai versi lama.
goto fail
:buildfail
popd
echo Versi Git memerlukan Node.js 20 atau 22 serta npm.
:fail
echo Startup gagal. Periksa pesan di atas dan PANDUAN_TOPIK_2.md.
pause
exit /b 1
