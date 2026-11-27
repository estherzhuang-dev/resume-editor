@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   natapp 内网穿透启动器
echo   前提：backend 目录下有 natapp.exe（从 https://natapp.cn 下载）
echo   且已先启动 uvicorn（start.bat）
echo ============================================
echo.
set /p TOKEN=粘贴你的 natapp authtoken 后回车:
natapp -authtoken=%TOKEN%
pause
