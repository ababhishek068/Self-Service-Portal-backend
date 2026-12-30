@echo off
setlocal EnableExtensions
title Start Hijra Self Service Portal

rem Resolve suite root (handles nested extract folders and deploy\windows copies).
set "SCRIPT_DIR=%~dp0"
set "ROOT="
if exist "%SCRIPT_DIR%SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%"
) else if exist "%SCRIPT_DIR%HIJRA-1.0.3.300-COMPLETE-SUITE-FINAL\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-1.0.3.300-COMPLETE-SUITE-FINAL\"
) else if exist "%SCRIPT_DIR%HIJRA-1.0.3.301-COMPLETE-SUITE-FINAL\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-1.0.3.301-COMPLETE-SUITE-FINAL\"
) else if exist "%SCRIPT_DIR%HIJRA-1.0.3.302-COMPLETE-SUITE-FINAL\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-1.0.3.302-COMPLETE-SUITE-FINAL\"
) else if exist "%SCRIPT_DIR%HIJRA-1.0.3.303-COMPLETE-SUITE-FINAL\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-1.0.3.303-COMPLETE-SUITE-FINAL\"
) else if exist "%SCRIPT_DIR%HIJRA-1.0.3.304-COMPLETE-SUITE-FINAL\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-1.0.3.304-COMPLETE-SUITE-FINAL\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.304\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.304\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.305\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.305\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.306\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.306\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.307\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.307\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.308\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.308\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.314\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.314\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.313\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.313\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.312\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.312\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.311\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.311\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.310\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.310\"
) else if exist "%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.309\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%HIJRA-Portal-COMPLETE-1.0.3.309\"
) else if exist "%SCRIPT_DIR%..\..\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  pushd "%SCRIPT_DIR%..\.."
  set "ROOT=%CD%\"
  popd
) else if exist "%SCRIPT_DIR%..\..\dist\server.js" (
  pushd "%SCRIPT_DIR%..\..\..\.."
  set "ROOT=%CD%\"
  popd
)

if not defined ROOT (
  echo.
  echo [ERROR] Could not find SelfServiceSuite\SelfServiceBackend\dist\server.js
  echo Put this bat in the extracted COMPLETE SUITE folder and try again.
  echo.
  pause
  exit /b 1
)

set "BACKEND=%ROOT%SelfServiceSuite\SelfServiceBackend"
set "KILL=%ROOT%deploy\windows\kill-port.bat"
if not exist "%KILL%" set "KILL=%BACKEND%\deploy\windows\kill-port.bat"

rem Port comes ONLY from this folder's .env (UAT/prod each have their own folder + .env).
set "PORT="
if exist "%BACKEND%\.env" (
  for /f "usebackq eol=# tokens=1,* delims==" %%A in (`findstr /b /i "PORT=" "%BACKEND%\.env"`) do set "PORT=%%B"
)
set "PORT=%PORT:'=%"
set "PORT=%PORT:"=%"
if "%PORT%"=="" (
  echo [ERROR] PORT= is missing in %BACKEND%\.env
  pause
  exit /b 1
)

if not exist "%BACKEND%\dist\server.js" (
  echo [ERROR] Missing: %BACKEND%\dist\server.js
  pause
  exit /b 1
)
if not exist "%BACKEND%\public\index.html" (
  echo [ERROR] Missing: %BACKEND%\public\index.html
  pause
  exit /b 1
)
if not exist "%BACKEND%\.env" (
  echo [ERROR] Missing .env at:
  echo   %BACKEND%\.env
  echo Copy your working server .env there first.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] node.exe not found on PATH. Install Node.js LTS, open a NEW cmd, retry.
  pause
  exit /b 1
)

pushd "%BACKEND%"
if not exist "node_modules\express\package.json" (
  echo Installing backend dependencies ^(first run only^)...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    popd
    pause
    exit /b 1
  )
)
if not exist "logs" mkdir "logs"
popd

echo.
echo ================================================
echo   HIJRA SELF SERVICE PORTAL
echo ================================================
echo   Backend: %BACKEND%
echo   .env PORT=%PORT%
echo   Login:   http://127.0.0.1:%PORT%/login
echo ================================================
echo.

rem Free only the PORT from this folder's .env
if exist "%KILL%" (
  call "%KILL%" %PORT%
) else (
  for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%PORT%" ^| findstr LISTENING') do taskkill /F /PID %%P >nul 2>&1
)

echo Starting server in a new window...
rem Clear PORT in the child so dotenv reads SelfServiceBackend\.env (not a bat default).
start "Hijra Portal Server" /D "%BACKEND%" cmd /k "set PORT=& set NODE_ENV=production& node dist\server.js"

echo Waiting for portal health on port %PORT%...
set /a TRIES=0
:WAIT_HEALTH
set /a TRIES+=1
curl -s -m 2 http://127.0.0.1:%PORT%/api/health 2>nul | findstr /I "ok" >nul
if %ERRORLEVEL%==0 goto READY
if %TRIES% GEQ 45 (
  echo.
  echo [ERROR] Portal did not become ready on port %PORT% within 45 seconds.
  echo         Check the "Hijra Portal Server" window for errors.
  echo         Confirm .env PORT=%PORT% in this folder.
  echo         Run DIAGNOSE-HIJRA-PORTAL.bat
  echo.
  pause
  exit /b 1
)
timeout /t 1 /nobreak >nul
goto WAIT_HEALTH

:READY
echo.
echo Portal is ready on port %PORT%.
start "" "http://127.0.0.1:%PORT%/login"
echo Browser opened. Keep the "Hijra Portal Server" window open.
echo To stop: run STOP-HIJRA-PORTAL.bat
echo.
pause
exit /b 0
