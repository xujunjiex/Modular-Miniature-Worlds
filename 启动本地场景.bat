@echo off
setlocal
title Hikarizaka Local Modular Dev Server
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
echo [Hikarizaka] Starting local modular dev server...
set "PY_CMD="
python -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>nul && set "PY_CMD=python"
if not defined PY_CMD (
  py -3 -c "import sys; assert sys.version_info >= (3, 8)" >nul 2>nul && set "PY_CMD=py -3"
)
if not defined PY_CMD (
  echo [ERROR] Python 3.8+ not found in PATH.
  pause
  exit /b 1
)
%PY_CMD% -u tools\dev_server.py --port 8765 %*
echo.
echo [Hikarizaka] Server stopped (exit code %ERRORLEVEL%).
pause
