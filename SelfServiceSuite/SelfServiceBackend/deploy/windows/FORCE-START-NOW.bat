@echo off
setlocal EnableExtensions
title Hijra Portal FORCE START NOW

rem Run from extracted suite root (the folder that contains SelfServiceSuite).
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

if not defined ROOT (
  echo [ERROR] Put this bat in the extracted COMPLETE SUITE folder and run again.
  echo Expected: ...\SelfServiceSuite\SelfServiceBackend\dist\server.js
  pause
  exit /b 1
)

set "BACKEND=%ROOT%SelfServiceSuite\SelfServiceBackend"
set "LOG=%ROOT%portal-autostart.log"
set "KILL=%ROOT%deploy\windows\kill-port.bat"
if not exist "%KILL%" set "KILL=%BACKEND%\deploy\windows\kill-port.bat"

set "PORT="
if exist "%BACKEND%\.env" (
  for /f "usebackq eol=# tokens=1,* delims==" %%A in (`findstr /b /i "PORT=" "%BACKEND%\.env"`) do set "PORT=%%B"
)
set "PORT=%PORT:'=%"
set "PORT=%PORT:"=%"
if "%PORT%"=="" (
  echo [ERROR] PORT= missing in %BACKEND%\.env
  pause
  exit /b 1
)

echo.
echo === FORCE START Hijra Portal ===
echo ROOT=%ROOT%
echo BACKEND=%BACKEND%
echo PORT=%PORT%
echo.

if not exist "%BACKEND%\dist\server.js" (echo [FAIL] dist\server.js & pause & exit /b 1)
if not exist "%BACKEND%\.env" (echo [FAIL] .env & pause & exit /b 1)
where node >nul 2>&1 || (echo [FAIL] node.exe not on PATH & pause & exit /b 1)

if not exist "%BACKEND%\node_modules\express\package.json" (
  echo Installing npm packages...
  pushd "%BACKEND%"
  call npm install --omit=dev --no-audit --no-fund
  popd
)

if exist "%KILL%" call "%KILL%" %PORT%

echo Starting node in a new window...
start "Hijra Portal Server" /D "%BACKEND%" cmd /k "set PORT=& set NODE_ENV=production& node dist\server.js"

echo Waiting for http://127.0.0.1:%PORT%/api/health ...
set /a TRIES=0
:WAIT
set /a TRIES+=1
curl -s -m 2 http://127.0.0.1:%PORT%/api/health 2>nul | findstr /I "ok" >nul
if %ERRORLEVEL%==0 goto OK
if %TRIES% GEQ 40 goto FAIL
timeout /t 1 /nobreak >nul
goto WAIT

:OK
echo.
echo READY on port %PORT%
start "" "http://127.0.0.1:%PORT%/login"
echo Keep "Hijra Portal Server" window open.
echo.
pause
exit /b 0

:FAIL
echo.
echo [ERROR] Still not listening on %PORT%.
echo Last lines of %LOG% :
echo --------------------------------
if exist "%LOG%" (powershell -NoProfile -Command "Get-Content -LiteralPath '%LOG%' -Tail 40") else echo (no log yet)
echo --------------------------------
echo Look at the "Hijra Portal Server" window for the real Node error.
echo.
pause
exit /b 1
