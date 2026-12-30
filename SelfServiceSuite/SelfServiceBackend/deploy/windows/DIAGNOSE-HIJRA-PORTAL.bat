@echo off
setlocal EnableExtensions
title Diagnose Hijra Portal

set "SCRIPT_DIR=%~dp0"
set "ROOT="
if exist "%SCRIPT_DIR%SelfServiceSuite\SelfServiceBackend\dist\server.js" set "ROOT=%SCRIPT_DIR%"
if not defined ROOT if exist "%SCRIPT_DIR%..\..\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  pushd "%SCRIPT_DIR%..\.."
  set "ROOT=%CD%\"
  popd
)
if not defined ROOT if exist "%SCRIPT_DIR%..\..\dist\server.js" (
  pushd "%SCRIPT_DIR%..\..\..\.."
  set "ROOT=%CD%\"
  popd
)

echo.
echo === Hijra portal diagnose ===
echo Script: %SCRIPT_DIR%
echo Root:   %ROOT%
echo.

if not defined ROOT (
  echo [FAIL] Suite root not found.
  pause
  exit /b 1
)

set "BACKEND=%ROOT%SelfServiceSuite\SelfServiceBackend"
echo Backend: %BACKEND%
if exist "%BACKEND%\dist\server.js" (echo [OK] dist\server.js) else (echo [FAIL] dist\server.js)
if exist "%BACKEND%\public\index.html" (echo [OK] public\index.html) else (echo [FAIL] public\index.html)
if exist "%BACKEND%\.env" (echo [OK] .env) else (echo [FAIL] .env MISSING)
where node >nul 2>&1 && (echo [OK] node on PATH & node -v) || echo [FAIL] node not on PATH

set "PORT=4000"
if exist "%BACKEND%\.env" (
  for /f "usebackq eol=# tokens=1,* delims==" %%A in (`findstr /b /i "PORT=" "%BACKEND%\.env"`) do set "PORT=%%B"
)
set "PORT=%PORT:'=%"
set "PORT=%PORT:"=%"
echo .env PORT=%PORT%
echo.
echo Listening on .env port:
netstat -ano | findstr ":%PORT%" | findstr LISTENING
echo.
echo Health check http://127.0.0.1:%PORT%/api/health
curl -s -m 3 http://127.0.0.1:%PORT%/api/health
echo.

echo Scheduled task:
schtasks /Query /TN "Hijra Self Service Portal" 2>nul || echo (task not installed)
echo.
pause
