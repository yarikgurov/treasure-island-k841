@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if errorlevel 1 goto failed
set "PYTHON=%CD%\.venv\Scripts\python.exe"
if not exist ".venv\island-ready" (
  "%PYTHON%" -m pip install -r backend\requirements-dev.txt || goto failed
  echo ok>".venv\island-ready"
)
if not exist "node_modules\.bin\vite.cmd" call npm.cmd ci || goto failed
echo Open http://127.0.0.1:7100/ when both servers are ready.
call npm.cmd run dev
if errorlevel 1 goto failed
exit /b
:failed
echo Check Python 3.12 or 3.13, Node.js 22, internet and ports 7100 and 8000.
pause
exit /b 1
