@echo off
setlocal EnableExtensions
set "ROOT=%~dp0"
if not exist "%ROOT%SelfServiceSuite\SelfServiceBackend\dist\server.js" (
  if exist "%ROOT%..\..\SelfServiceSuite\SelfServiceBackend\dist\server.js" (
    pushd "%ROOT%..\.."
    set "ROOT=%CD%\"
    popd
  )
)
set "BACKEND=%ROOT%SelfServiceSuite\SelfServiceBackend"
set "FAIL=0"

echo.
echo ==========================================================
echo   HIJRA PORTAL SUITE VERIFICATION  v1.0.3.314
echo ==========================================================
echo   ROOT:    %ROOT%
echo   BACKEND: %BACKEND%
echo ==========================================================
echo.

call :check "%BACKEND%\dist\server.js" "Backend server (dist\server.js)"
call :check "%BACKEND%\dist\portalModules.js" "Module administration (dist\portalModules.js)"
call :check "%BACKEND%\public\index.html" "Frontend (public\index.html)"
call :check "%BACKEND%\package.json" "package.json"
call :check "%BACKEND%\node_modules\express\package.json" "node_modules\express"
call :check "%BACKEND%\dist\BUILD_ID.txt" "BUILD_ID.txt"

if exist "%BACKEND%\dist\BUILD_ID.txt" (
  findstr /C:"1.0.3.314" "%BACKEND%\dist\BUILD_ID.txt" >nul 2>&1 && echo [OK]   build 1.0.3.314 || (
    findstr /C:"1.0.3.313" "%BACKEND%\dist\BUILD_ID.txt" >nul 2>&1 && echo [OK]   build 1.0.3.313 || (
      findstr /C:"1.0.3.312" "%BACKEND%\dist\BUILD_ID.txt" >nul 2>&1 && echo [OK]   build 1.0.3.312 || (
        findstr /C:"1.0.3.311" "%BACKEND%\dist\BUILD_ID.txt" >nul 2>&1 && echo [OK]   build 1.0.3.311 || (
          echo [FAIL] BUILD_ID.txt is not 1.0.3.314
          set "FAIL=1"
        )
      )
    )
  )
)

if exist "%BACKEND%\.env" (
  echo [OK]   .env present
) else (
  echo [FAIL] .env missing — copy your working Hijra .env before START
  set "FAIL=1"
)

echo.
if "%FAIL%"=="0" (
  echo ALL CHECKS PASSED — run START-HIJRA-PORTAL.bat
) else (
  echo SUITE INCOMPLETE — re-extract HIJRA-Portal-COMPLETE-1.0.3.314.zip
  echo Do NOT copy only the .bat files; the SelfServiceSuite folder is required.
)
echo.
pause
exit /b %FAIL%

:check
if exist "%~1" (
  echo [OK]   %~2
) else (
  echo [FAIL] %~2 — missing: %~1
  set "FAIL=1"
)
exit /b 0
