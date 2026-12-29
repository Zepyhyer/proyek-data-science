@echo off
setlocal
cd /d "%~dp0"
title Portal TI UHO - Topik 2
set "PYTHONPATH="
set "PYTHONNOUSERSITE=1"
set "PYTHONUTF8=1"
set "PYTHONDONTWRITEBYTECODE=1"
set "PY=py -3.12"
py -3.12 -V >nul 2>nul
if errorlevel 1 set "PY=python"
if exist "%USERPROFILE%\AppData\Local\Programs\Python\Python312\python.exe" set PY="%USERPROFILE%\AppData\Local\Programs\Python\Python312\python.exe"
%PY% -c "import sys; assert sys.version_info[:2]==(3,12) and sys.maxsize>2**32" >nul 2>nul
if errorlevel 1 (
  echo Instal Python 3.12 64-bit, lalu coba kembali.
  pause
  exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Instal Node.js 22 dengan npm, lalu buka kembali terminal.
  pause
  exit /b 1
)
if not exist "frontend\node_modules\vite\bin\vite.js" (
  call npm.cmd --prefix frontend ci
  if errorlevel 1 goto gagal
)
call npm.cmd --prefix frontend run build -- --outDir dist-topik2
if errorlevel 1 goto gagal
if exist runtime312.zip goto siap
if not exist .venv\Scripts\python.exe %PY% -m venv .venv
if errorlevel 1 goto gagal
set "PY=.venv\Scripts\python.exe"
%PY% -m pip install -r requirements.txt httpx pypdf
if errorlevel 1 goto gagal
:siap
%PY% start_topik2.py %*
if errorlevel 1 goto gagal
exit /b 0
:gagal
echo Gagal. Baca pesan di atas dan lihat PANDUAN-TOPIK-2.md.
pause
exit /b 1
