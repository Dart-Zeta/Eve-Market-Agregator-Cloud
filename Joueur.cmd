@echo off
setlocal
cd /d "%~dp0"
call scripts\player-env.cmd player.py
if errorlevel 1 (
 echo Verifiez Python 3.10+ et les messages ci-dessus.
 pause
 exit /b 1
)
exit /b 0
