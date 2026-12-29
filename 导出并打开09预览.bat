@echo off
setlocal
title Hikarizaka - Export 09_west_satoyama Preview (with 05 & 06)
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"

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

echo [1/2] Running terrain quality audit for 09_west_satoyama...
node tools\audit_terrain_quality.js --zone 09_west_satoyama
if errorlevel 1 (
  echo [WARN] Audit reported issues or node not found; continuing export...
)

echo [2/2] Exporting dist\preview_09_west_satoyama.html (with 05_west_shrine + 06_north_river_east_wetland)...
%PY_CMD% tools\split.py --target 09_west_satoyama --refs 05_west_shrine,06_north_river_east_wetland --with-water --out dist\preview_09_west_satoyama.html
if errorlevel 1 (
  echo [ERROR] Export failed.
  pause
  exit /b 1
)

echo [OK] Opening dist\preview_09_west_satoyama.html ...
start "" "%~dp0dist\preview_09_west_satoyama.html"
