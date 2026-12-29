@echo off
cd /d "%~dp0"
if exist .venv\Scripts\python.exe goto setup
where py >nul 2>&1
if errorlevel 1 (python -m venv .venv) else (py -3 -m venv .venv)
:setup
if not exist .venv\Scripts\python.exe goto fail
if not exist .venv\ready (
 .venv\Scripts\python.exe -m pip install -r requirements.txt
 if errorlevel 1 goto fail
 echo ready>.venv\ready
)
.venv\Scripts\python.exe studio.py
pause
exit /b
:fail
echo Check your internet connection and Python 3.12 installation. See README.txt.
pause
