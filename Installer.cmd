@echo off
setlocal
cd /d "%~dp0"
echo [3] Verification Python et SQLite
call scripts\python.cmd --version
if not errorlevel 1 goto ready
echo Python compatible introuvable. Tentative WinGet.
where winget
if errorlevel 1 goto missing
winget install --id Python.Python.3.13 --exact --source winget --scope user --disable-interactivity
echo Code WinGet %errorlevel%
call scripts\python.cmd --version
if errorlevel 1 goto missing
:ready
echo [4] Tests puis installation ou reprise
call scripts\player-env.cmd scripts\test.py
if errorlevel 1 exit /b 6
call scripts\python.cmd scripts\installer.py
exit /b %errorlevel%
:missing
echo Python 3.10+ avec SQLite requis. https://www.python.org/downloads/windows/
exit /b 7
