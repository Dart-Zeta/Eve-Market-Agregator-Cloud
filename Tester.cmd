@echo off
cd /d "%~dp0"
call scripts\player-env.cmd scripts\test.py
pause
