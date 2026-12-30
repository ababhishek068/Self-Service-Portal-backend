@echo off
setlocal EnableExtensions
title Copy working BC .env settings into this suite

rem Problem: new suite on :4000 has wrong BC company URL ("HIJRA BANK" not found),
rem while the old working portal on :5000 has the correct company in its .env.
rem This copies BC_* / auth lines from the working .env and keeps PORT=4000 here.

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
  echo [ERROR] Run this from the extracted COMPLETE SUITE folder.
  pause
  exit /b 1
)

set "DEST=%ROOT%SelfServiceSuite\SelfServiceBackend\.env"
set "SRC="

echo Searching for a working .env that uses PORT=5000 ...
for %%D in (
  "C:\TA"
  "C:\TA\SelfServiceSuite"
  "D:\TA"
  "C:\Users\erp\Desktop"
  "C:\Users\erpuser\Desktop"
) do (
  if exist "%%~D" (
    for /f "delims=" %%F in ('dir /s /b "%%~D\.env" 2^>nul') do (
      findstr /b /i /c:"PORT=5000" "%%F" >nul 2>&1
      if not errorlevel 1 (
        findstr /i /c:"ODataV4/Company" "%%F" >nul 2>&1
        if not errorlevel 1 (
          if /I not "%%F"=="%DEST%" (
            set "SRC=%%F"
            goto found
          )
        )
      )
    )
  )
)

echo.
echo [ERROR] Could not auto-find a PORT=5000 .env.
echo.
echo Manual fix:
echo   1. Open the WORKING portal folder .env ^(the one that serves :5000^)
echo   2. Copy these lines into:
echo      %DEST%
echo        BC_ODATA_BASE_URL=...
echo        BC_SOAP_CODEUNIT_URL=...
echo        BC_SOAP_PAGE_BASE_URL=...
echo        BC_USERNAME=...
echo        BC_PASSWORD=...
echo   3. Keep PORT=4000 in the 302 .env
echo   4. Run STOP then START / FORCE-START-NOW
echo.
pause
exit /b 1

:found
echo Found working .env:
echo   %SRC%
echo Destination:
echo   %DEST%
echo.

if not exist "%DEST%" (
  copy /Y "%SRC%" "%DEST%" >nul
  echo Created .env from working copy.
) else (
  copy /Y "%DEST%" "%DEST%.bak-before-bc-copy" >nul
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$src = Get-Content -LiteralPath '%SRC%';" ^
  "$destPath = '%DEST%';" ^
  "$dest = @(); if (Test-Path -LiteralPath $destPath) { $dest = Get-Content -LiteralPath $destPath }" ^
  "$keys = @('BC_ODATA_BASE_URL','BC_SOAP_CODEUNIT_URL','BC_SOAP_PAGE_BASE_URL','BC_SOAP_LETTERS_CODEUNIT_URL','BC_SOAP_LETTERS_NAMESPACE','BC_USERNAME','BC_PASSWORD','BC_DOMAIN','BC_BASIC_AUTH','SESSION_SECRET');" ^
  "$map = @{}; foreach ($line in $src) { if ($line -match '^\s*([A-Za-z0-9_]+)\s*=') { $map[$matches[1]] = $line } }" ^
  "$out = New-Object System.Collections.Generic.List[string];" ^
  "$seen = @{};" ^
  "foreach ($line in $dest) {" ^
  "  if ($line -match '^\s*PORT\s*=') { $out.Add('PORT=4000'); $seen['PORT']=$true; continue }" ^
  "  if ($line -match '^\s*([A-Za-z0-9_]+)\s*=') {" ^
  "    $k=$matches[1]; if ($keys -contains $k -and $map.ContainsKey($k)) { $out.Add($map[$k]); $seen[$k]=$true; continue }" ^
  "  }" ^
  "  $out.Add($line)" ^
  "}" ^
  "if (-not $seen.ContainsKey('PORT')) { $out.Insert(0,'PORT=4000') }" ^
  "foreach ($k in $keys) { if ($map.ContainsKey($k) -and -not $seen.ContainsKey($k)) { $out.Add($map[$k]) } }" ^
  "Set-Content -LiteralPath $destPath -Value $out -Encoding ASCII"

echo.
echo Updated BC settings from working :5000 .env, kept PORT=4000.
echo Showing Company URL now in destination:
findstr /i "BC_ODATA_BASE_URL BC_SOAP_CODEUNIT_URL PORT=" "%DEST%"
echo.
echo Next: run STOP-HIJRA-PORTAL.bat then FORCE-START-NOW.bat / START.bat
echo.
pause
