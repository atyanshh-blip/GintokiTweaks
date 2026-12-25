@echo off
rem -------------------------------------------------------------
rem  Gintoki Tweaks - launcher (double-click)
rem  Hands off to GintokiTweaks.vbs so no console window stays open.
rem  gintoki.py asks for administrator rights (UAC) and opens the UI.
rem -------------------------------------------------------------
setlocal
cd /d "%~dp0"

where wscript.exe >nul 2>nul
if not errorlevel 1 (
  start "" wscript.exe "%~dp0GintokiTweaks.vbs"
  exit /b 0
)

rem Fallback when wscript is unavailable: start Python directly.
set "PYW="
for %%I in (pythonw.exe) do if not defined PYW set "PYW=%%~$PATH:I"
if not defined PYW if exist "%LOCALAPPDATA%\Programs\Python\Python312\pythonw.exe" set "PYW=%LOCALAPPDATA%\Programs\Python\Python312\pythonw.exe"
if not defined PYW if exist "%LOCALAPPDATA%\Programs\Python\Python311\pythonw.exe" set "PYW=%LOCALAPPDATA%\Programs\Python\Python311\pythonw.exe"
if not defined PYW (
  echo Gintoki Tweaks needs Python 3.10 or newer.
  echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
  pause
  exit /b 1
)
start "" "%PYW%" "%~dp0gintoki.py"
exit /b 0
