@echo off
setlocal
cd /d "%~dp0.."
if not exist ".venv\Scripts\python.exe" (
  call scripts\python.cmd -m venv .venv
  if errorlevel 1 exit /b 1
)
set "PY=.venv\Scripts\python.exe"
"%PY%" -I -c "import jwt,cryptography; assert jwt.__version__=='2.15.1' and cryptography.__version__=='51.0.1'" >nul 2>&1
if errorlevel 1 (
  "%PY%" -I -m pip install --only-binary=:all: -r requirements.txt
  if errorlevel 1 exit /b 1
)
"%PY%" -E %*
exit /b %errorlevel%
