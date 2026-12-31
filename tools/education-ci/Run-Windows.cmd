@echo off
setlocal
where py.exe >nul 2>nul
if errorlevel 1 goto fallback
py -3 "%~dp0runner.py" %*
exit /b %errorlevel%
:fallback
python "%~dp0runner.py" %*
exit /b %errorlevel%
