@echo off
setlocal
cd /d "%~dp0.."
set "CHECK=import sys,sqlite3;sys.exit(int(sys.version_info[:2].__lt__((3,10))))"
py -3 -I -c "%CHECK%" >nul 2>&1
if not errorlevel 1 goto launcher
for %%V in (314 313 312 311 310) do (
 if exist "%LocalAppData%\Programs\Python\Python%%V\python.exe" (
  "%LocalAppData%\Programs\Python\Python%%V\python.exe" -I -c "%CHECK%" >nul 2>&1
  if not errorlevel 1 (
   set "EXE=%LocalAppData%\Programs\Python\Python%%V\python.exe"
   goto direct
  )
 )
)
for /f "delims=" %%P in ('where python.exe 2^>nul ^| findstr /i /v "WindowsApps"') do (
 "%%P" -I -c "%CHECK%" >nul 2>&1
 if not errorlevel 1 (
  set "EXE=%%P"
  goto direct
 )
)
exit /b 42
:launcher
py -3 -E %*
exit /b %errorlevel%
:direct
"%EXE%" -E %*
exit /b %errorlevel%
