# Run once as Administrator. Registers "Hijra Self Service Portal" to start at Windows boot.
$ErrorActionPreference = 'Stop'

function Resolve-SuiteRoot {
    param([string]$StartDir)

    $candidates = @(
        $StartDir,
        (Join-Path $StartDir '..\..'),
        (Join-Path $StartDir '..\..\..\..'),
        (Join-Path $StartDir 'deploy\windows\..\..')
    )

    foreach ($candidate in $candidates) {
        try {
            $resolved = (Resolve-Path -LiteralPath $candidate -ErrorAction Stop).Path
        } catch {
            continue
        }
        $serverJs = Join-Path $resolved 'SelfServiceSuite\SelfServiceBackend\dist\server.js'
        $onbootA = Join-Path $resolved 'deploy\windows\START-HIJRA-PORTAL-ONBOOT.bat'
        $onbootB = Join-Path $resolved 'SelfServiceSuite\SelfServiceBackend\deploy\windows\START-HIJRA-PORTAL-ONBOOT.bat'
        if ((Test-Path -LiteralPath $serverJs) -and ((Test-Path -LiteralPath $onbootA) -or (Test-Path -LiteralPath $onbootB))) {
            return $resolved
        }
    }

    throw @"
Portal suite was not found from $StartDir.

Expected:
  <suite>\SelfServiceSuite\SelfServiceBackend\dist\server.js
  <suite>\deploy\windows\START-HIJRA-PORTAL-ONBOOT.bat
    (or SelfServiceSuite\SelfServiceBackend\deploy\windows\START-HIJRA-PORTAL-ONBOOT.bat)

Run INSTALL-AUTOSTART.bat from the extracted HIJRA COMPLETE SUITE folder.
"@
}

function Read-EnvPort {
    param([string]$EnvPath, [int]$Default = 4000)
    if (-not (Test-Path -LiteralPath $EnvPath)) { return $Default }
    $line = Get-Content -LiteralPath $EnvPath | Where-Object { $_ -match '^\s*PORT\s*=' } | Select-Object -First 1
    if (-not $line) { return $Default }
    $value = ($line -split '=', 2)[1].Trim().Trim("'`"" )
    $parsed = 0
    if ([int]::TryParse($value, [ref]$parsed) -and $parsed -gt 0) { return $parsed }
    return $Default
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Resolve-SuiteRoot -StartDir $here
$backend = Join-Path $root 'SelfServiceSuite\SelfServiceBackend'
$serverJs = Join-Path $backend 'dist\server.js'
$deployWindowsRoot = Join-Path $root 'deploy\windows'
$deployWindowsBackend = Join-Path $backend 'deploy\windows'
$onboot = Join-Path $deployWindowsRoot 'START-HIJRA-PORTAL-ONBOOT.bat'
if (-not (Test-Path -LiteralPath $onboot)) {
    $onboot = Join-Path $deployWindowsBackend 'START-HIJRA-PORTAL-ONBOOT.bat'
}
$envFile = Join-Path $backend '.env'
$nodeFile = Join-Path $deployWindowsRoot 'HIJRA-PORTAL-NODE.txt'
if (-not (Test-Path -LiteralPath $deployWindowsRoot)) {
    New-Item -ItemType Directory -Force -Path $deployWindowsRoot | Out-Null
}
$runCmd = Join-Path $deployWindowsRoot 'HIJRA-PORTAL-RUN.cmd'
$logFile = Join-Path $root 'portal-autostart.log'

if (-not (Test-Path -LiteralPath $serverJs)) {
    throw "Portal files were not found at $serverJs"
}
if (-not (Test-Path -LiteralPath $onboot)) {
    throw "Missing START-HIJRA-PORTAL-ONBOOT.bat"
}
if (-not (Test-Path -LiteralPath $envFile)) {
    throw "Copy the working .env into $backend before turning on autostart."
}

# Ensure kill-port + onboot exist under suite deploy\windows for the onboot script.
foreach ($name in @('kill-port.bat', 'START-HIJRA-PORTAL-ONBOOT.bat')) {
    $src = Join-Path $deployWindowsBackend $name
    $dst = Join-Path $deployWindowsRoot $name
    if ((Test-Path -LiteralPath $src) -and -not (Test-Path -LiteralPath $dst)) {
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
}

$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw "node.exe was not found on PATH. Install Node.js LTS, open a new Admin cmd, then re-run INSTALL-AUTOSTART.bat."
}
$node = $nodeCmd.Source
Set-Content -LiteralPath $nodeFile -Value $node -Encoding ASCII

$port = Read-EnvPort -EnvPath $envFile -Default 4000

$runContents = @"
@echo off
setlocal EnableExtensions
cd /d "$backend"
call "$onboot"
exit /b %ERRORLEVEL%
"@
Set-Content -LiteralPath $runCmd -Value $runContents -Encoding ASCII

$taskName = 'Hijra Self Service Portal'
foreach ($oldName in @('Self Service Portal', 'Hijra Portal', 'ABH Smart ESSP', $taskName)) {
    Unregister-ScheduledTask -TaskName $oldName -Confirm:$false -ErrorAction SilentlyContinue
}

$action = New-ScheduledTaskAction `
    -Execute "$env:SystemRoot\System32\cmd.exe" `
    -Argument "/d /c `"$runCmd`"" `
    -WorkingDirectory $backend

# Delay so NIC can come up before BC calls.
$trigger = New-ScheduledTaskTrigger -AtStartup
$trigger.Delay = 'PT90S'

$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 5 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -MultipleInstances IgnoreNew

$principal = New-ScheduledTaskPrincipal `
    -UserId 'SYSTEM' `
    -LogonType ServiceAccount `
    -RunLevel Highest

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Force | Out-Null

Start-ScheduledTask -TaskName $taskName

# Also start immediately in this session (do not wait for reboot).
$forceStart = Join-Path $deployWindowsRoot 'FORCE-START-NOW.bat'
if (-not (Test-Path -LiteralPath $forceStart)) {
    $forceStart = Join-Path $root 'FORCE-START-NOW.bat'
}
if (-not (Test-Path -LiteralPath $forceStart)) {
    $forceStart = Join-Path $deployWindowsBackend 'FORCE-START-NOW.bat'
}

Write-Host ""
Write-Host "Autostart task registered. Starting portal NOW..."
if (Test-Path -LiteralPath $forceStart) {
    Start-Process -FilePath $forceStart -WorkingDirectory $root -Wait:$false
} else {
    Start-Process -FilePath "$env:SystemRoot\System32\cmd.exe" `
        -ArgumentList "/d /c `"$runCmd`"" `
        -WorkingDirectory $backend
}

$health = $null
for ($i = 1; $i -le 40; $i++) {
    Start-Sleep -Seconds 1
    try {
        $health = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 2
        if ($health.StatusCode -eq 200) { break }
    } catch {
        $health = $null
    }
}

Write-Host ""
Write-Host "Autostart installed."
Write-Host "Task:     $taskName"
Write-Host "Suite:    $root"
Write-Host "Backend:  $backend"
Write-Host "Node:     $node"
Write-Host "Port:     $port  (from .env)"
Write-Host "Runner:   $runCmd"
Write-Host "Log:      $logFile"
Write-Host "URL:      http://127.0.0.1:$port/login"
if ($health -and $health.StatusCode -eq 200) {
    Write-Host "Health:   OK (portal responding)"
} else {
    Write-Host "Health:   STILL DOWN"
    Write-Host "          Open FORCE-START-NOW.bat in the suite folder."
    Write-Host "          Or run: schtasks /Run /TN `"$taskName`""
    if (Test-Path -LiteralPath $logFile) {
        Write-Host ""
        Write-Host "----- last 30 lines of portal-autostart.log -----"
        Get-Content -LiteralPath $logFile -Tail 30
        Write-Host "------------------------------------------------"
    }
}
Write-Host ""
Write-Host ('Verify:   schtasks /Query /TN "{0}" /V /FO LIST' -f $taskName)
Write-Host ('Manual:   schtasks /Run /TN "{0}"' -f $taskName)
Write-Host ""
