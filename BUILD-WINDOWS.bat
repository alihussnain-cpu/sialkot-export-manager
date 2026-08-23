@echo off
setlocal
cd /d "%~dp0"

echo ===============================================
echo   Sialkot Export Manager - Windows EXE Builder
echo ===============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed.
  echo Install Node.js 20 LTS from https://nodejs.org/ then run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found.
  pause
  exit /b 1
)

call npm config set registry https://registry.npmjs.org/
if errorlevel 1 goto :fail

call npm install
if errorlevel 1 goto :fail

call npm run dist:win
if errorlevel 1 goto :fail

echo.
echo SUCCESS. The Windows installer is in the release folder.
explorer "%CD%\release"
pause
exit /b 0

:fail
echo.
echo BUILD FAILED. Copy the error text and send it for fixing.
pause
exit /b 1
