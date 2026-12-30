@echo off
setlocal EnableExtensions

rem Works from suite root OR from deploy\windows OR SelfServiceBackend\deploy\windows.
set "SCRIPT_DIR=%~dp0"
if exist "%SCRIPT_DIR%SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  set "ROOT=%SCRIPT_DIR%"
) else if exist "%SCRIPT_DIR%..\..\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  pushd "%SCRIPT_DIR%..\.."
  set "ROOT=%CD%\"
  popd
) else if exist "%SCRIPT_DIR%..\..\dist\server.js" (
  pushd "%SCRIPT_DIR%..\..\..\.."
  set "ROOT=%CD%\"
  popd
) else (
  set "ROOT=%SCRIPT_DIR%"
)

set "BACKEND=%ROOT%SelfServiceSuite\SelfServiceBackend"
set "KILL=%ROOT%deploy\windows\kill-port.bat"
if not exist "%KILL%" set "KILL=%SCRIPT_DIR%kill-port.bat"

rem Port comes ONLY from this folder's .env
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

echo Stopping Hijra portal on port %PORT% ...
if exist "%KILL%" (
  call "%KILL%" %PORT%
) else (
  for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%PORT%" ^| findstr LISTENING') do taskkill /F /PID %%P >nul 2>&1
)

schtasks /End /TN "Hijra Self Service Portal" >nul 2>&1

echo.
echo Hijra Portal stopped (port %PORT% from .env).
echo.
pause
