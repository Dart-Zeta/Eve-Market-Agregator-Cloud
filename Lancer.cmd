@echo off
setlocal
title EMA Cloud - Administration
cd /d "%~dp0"
echo Demarrage du serveur administrateur...
call scripts\python.cmd -u admin.py 2>"%TEMP%\EMA-admin-erreur.txt"
if errorlevel 1 (
 type "%TEMP%\EMA-admin-erreur.txt"
 echo Verifiez Python 3.10+ et le journal ci-dessus.
 pause
 exit /b 1
)
exit /b 0
