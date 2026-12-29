@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ============================================================
echo   Hikarizaka 本地 Blender 桥接检测与配置工具
echo ============================================================
echo.

set "BLENDER_EXE="

:: 1. 检查 PATH
for /f "delims=" %%i in ('where blender 2^>nul') do (
    if not defined BLENDER_EXE set "BLENDER_EXE=%%i"
)

:: 2. 检查常见安装目录 (C / D / E 盘 + Steam)
if not defined BLENDER_EXE (
    for %%D in (C D E) do (
        for /d %%P in ("%%D:\Program Files\Blender Foundation\Blender*") do (
            if exist "%%~P\blender.exe" set "BLENDER_EXE=%%~P\blender.exe"
        )
        for /d %%P in ("%%D:\Blender*") do (
            if exist "%%~P\blender.exe" set "BLENDER_EXE=%%~P\blender.exe"
        )
    )
)
if not defined BLENDER_EXE (
    if exist "C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe" set "BLENDER_EXE=C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe"
    if exist "D:\SteamLibrary\steamapps\common\Blender\blender.exe" set "BLENDER_EXE=D:\SteamLibrary\steamapps\common\Blender\blender.exe"
)

:: 3. 检查 Windows 注册表
if not defined BLENDER_EXE (
    for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "$p = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' -EA 0 | Where-Object { $_.DisplayName -like '*Blender*' -and $_.InstallLocation } | Select-Object -First 1 -ExpandProperty InstallLocation; if ($p) { Join-Path $p 'blender.exe' }"`) do (
        if exist "%%i" set "BLENDER_EXE=%%i"
    )
)

if not defined BLENDER_EXE (
    echo [未自动找到 blender.exe]
    set /p "BLENDER_EXE=请直接把 blender.exe 拖进此窗口后按回车: "
    set "BLENDER_EXE=!BLENDER_EXE:"=!"
)

if not exist "!BLENDER_EXE!" (
    echo [错误] 找不到文件: !BLENDER_EXE!
    pause
    exit /b 1
)

echo [已定位 Blender]: !BLENDER_EXE!
echo !BLENDER_EXE!> "%~dp0blender_path.txt"
echo 已将路径保存到 tools\blender_path.txt
echo.

echo [正在运行无头 glTF 能力自检...]
"!BLENDER_EXE!" --background --python "%~dp0blender_bridge_check.py"
if errorlevel 1 (
    echo [警告] Blender 自检返回错误，请检查上方输出。
) else (
    echo.
    echo [成功] 本地无头 Blender + glTF 导入/导出已就绪！
)

echo.
echo ------------------------------------------------------------
echo 如果要开启实时交互 MCP (mcp-for-blender)，在客户端 MCP 配置中加入:
echo   "blender": { "command": "uvx", "args": ["blender-mcp"] }
echo 并在 Blender 插件中启用 addon.py 后点击 Connect to MCP server。
echo ------------------------------------------------------------
pause
