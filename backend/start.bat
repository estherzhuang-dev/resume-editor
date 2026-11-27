@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   ResumeUp backend starting...
echo   Then open:  http://localhost:8000
echo   (Keep this window open. Press Ctrl+C to stop.)
echo ============================================
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
pause
