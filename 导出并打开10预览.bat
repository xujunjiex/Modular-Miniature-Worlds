@echo off
setlocal
title Hikarizaka - Export 10_west_dam_river Preview (with 05, 06 & 09)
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

echo [1/2] Exporting dist\preview_10_west_dam_river.html (with 05, 06, 09)...
%PY_CMD% tools\split.py --target 10_west_dam_river --refs 05_west_shrine,06_north_river_east_wetland,09_west_satoyama --with-water --out dist\preview_10_west_dam_river.html
if errorlevel 1 (
  echo [ERROR] Export failed.
  pause
  exit /b 1
)

echo [OK] Opening dist\preview_10_west_dam_river.html ...
start "" "%~dp0dist\preview_10_west_dam_river.html"
