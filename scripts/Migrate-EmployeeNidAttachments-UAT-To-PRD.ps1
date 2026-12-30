<#
.SYNOPSIS
  Copies Employee Card Document Attachments (NID project: Table 5200 / 50746)
  directly from UAT Business Central to Production Business Central via BC Web Services
  (QyDocumentAttachments ODataV4 + GetDocumentAttachment / UploadDocumentAttachment SOAP).
  Zero 835 MB browser upload limits, safe for live Production, and automatically resumes.

.EXAMPLE
  # 1. Dry-run first (lists counts only, writes nothing to PRD):
  powershell -ExecutionPolicy Bypass -File .\Migrate-EmployeeNidAttachments-UAT-To-PRD.ps1 `
    -UatODataBase "http://UAT-SERVER:7048/BC240/ODataV4/Company('ABH-Partner')/" `
    -UatSoapUrl   "http://UAT-SERVER:7047/BC240/WS/ABH-Partner/Codeunit/CuStaffPortal" `
    -PrdODataBase "http://146.161.102.8:7048/BC240/ODataV4/Company('ABH-Partner')/" `
    -PrdSoapUrl   "http://146.161.102.8:7047/BC240/WS/ABH-Partner/Codeunit/CuStaffPortal" `
    -Username "DOMAIN\Administrator" -Password "YOUR_PASS" -DryRun

  # 2. Live transfer (remove -DryRun):
  # Same command without -DryRun
#>
param(
  [Parameter(Mandatory = $true)][string]$UatODataBase,
  [Parameter(Mandatory = $true)][string]$UatSoapUrl,
  [Parameter(Mandatory = $true)][string]$PrdODataBase,
  [Parameter(Mandatory = $true)][string]$PrdSoapUrl,
  [string]$Username = "",
  [string]$Password = "",
  [int[]]$TableIds = @(5200, 50746),
  [string]$Namespace = "urn:microsoft-dynamics-schemas/codeunit/CuStaffPortal",
  [int]$TimeoutSeconds = 180,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

function Ensure-TrailingSlash([string]$u) {
  if ($u.EndsWith("/")) { return $u }
  return "$u/"
}

$UatODataBase = Ensure-TrailingSlash $UatODataBase.Trim()
$PrdODataBase = Ensure-TrailingSlash $PrdODataBase.Trim()

function Get-Cred {
  if ([string]::IsNullOrWhiteSpace($Username)) {
    return [System.Net.CredentialCache]::DefaultNetworkCredentials
  }
  if ($Username -match "^([^\\]+)\\(.+)$") {
    return New-Object System.Net.NetworkCredential($Matches[2], $Password, $Matches[1])
  }
  return New-Object System.Net.NetworkCredential($Username, $Password)
}

$Cred = Get-Cred

function Invoke-BcGetJson([string]$Url) {
  $req = [System.Net.HttpWebRequest]::Create($Url)
  $req.Method = "GET"
  $req.Accept = "application/json"
  $req.Credentials = $Cred
  $req.Timeout = $TimeoutSeconds * 1000
  $req.ReadWriteTimeout = $TimeoutSeconds * 1000
  try {
    $resp = $req.GetResponse()
    $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
    $txt = $sr.ReadToEnd()
    $sr.Close()
    $resp.Close()
    return ($txt | ConvertFrom-Json)
  } catch [System.Net.WebException] {
    $errTxt = ""
    if ($_.Exception.Response) {
      $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream(), [System.Text.Encoding]::UTF8)
      $errTxt = $sr.ReadToEnd()
      $sr.Close()
    }
    throw "GET $Url failed: $($_.Exception.Message) $errTxt"
  }
}

function Get-AllAttachments([string]$ODataBase, [int[]]$Tables) {
  foreach ($col in @("TableID", "Table_ID")) {
    try {
      $filterParts = $Tables | ForEach-Object { "$col eq $_" }
      $filter = [System.Uri]::EscapeDataString("(" + ($filterParts -join " or ") + ")")
      $nextUrl = "${ODataBase}QyDocumentAttachments?`$filter=$filter"
      $all = New-Object System.Collections.Generic.List[object]
      while (-not [string]::IsNullOrWhiteSpace($nextUrl)) {
        $data = Invoke-BcGetJson $nextUrl
        if ($data.value) {
          foreach ($row in $data.value) { $all.Add($row) }
        }
        $nextUrl = $data.'@odata.nextLink'
      }
      return $all
    } catch {
      if ($col -eq "Table_ID") { throw }
    }
  }
}

function Xml-Esc([string]$v) {
  if ($null -eq $v) { return "" }
  return [System.Security.SecurityElement]::Escape($v)
}

function Invoke-BcSoap([string]$SoapUrl, [string]$Method, [hashtable]$Params) {
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append('<?xml version="1.0" encoding="utf-8"?>')
  [void]$sb.Append('<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>')
  [void]$sb.Append("<$Method xmlns=`"$Namespace`">")
  foreach ($k in $Params.Keys) {
    $val = Xml-Esc ([string]$Params[$k])
    [void]$sb.Append("<$k>$val</$k>")
  }
  [void]$sb.Append("</$Method></soap:Body></soap:Envelope>")

  $bytes = [System.Text.Encoding]::UTF8.GetBytes($sb.ToString())
  $req = [System.Net.HttpWebRequest]::Create($SoapUrl)
  $req.Method = "POST"
  $req.ContentType = "text/xml; charset=utf-8"
  $req.Headers["SOAPAction"] = "$Namespace`:$Method"
  $req.Credentials = $Cred
  $req.Timeout = $TimeoutSeconds * 1000
  $req.ReadWriteTimeout = $TimeoutSeconds * 1000
  $req.ContentLength = $bytes.Length

  $stream = $req.GetRequestStream()
  $stream.Write($bytes, 0, $bytes.Length)
  $stream.Close()

  try {
    $resp = $req.GetResponse()
    $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), [System.Text.Encoding]::UTF8)
    $xml = $sr.ReadToEnd()
    $sr.Close()
    $resp.Close()
    if ($xml -match "<return_value>([\s\S]*?)</return_value>") {
      return [System.Net.WebUtility]::HtmlDecode($Matches[1])
    }
    return ""
  } catch [System.Net.WebException] {
    $errTxt = ""
    if ($_.Exception.Response) {
      $sr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream(), [System.Text.Encoding]::UTF8)
      $errTxt = $sr.ReadToEnd()
      $sr.Close()
    }
    if ($errTxt -match "<faultstring[^>]*>([\s\S]*?)</faultstring>") {
      throw "SOAP $Method fault: $([System.Net.WebUtility]::HtmlDecode($Matches[1]))"
    }
    throw "SOAP $Method failed: $($_.Exception.Message) $errTxt"
  }
}

function Normalize-RowFileName($Row) {
  $name = [string]($Row.FileName)
  if ([string]::IsNullOrWhiteSpace($name)) { $name = [string]($Row.Name) }
  $ext = [string]($Row.FileExtension)
  if ([string]::IsNullOrWhiteSpace($ext)) { $ext = [string]($Row.Extension) }
  if (-not [string]::IsNullOrWhiteSpace($ext)) {
    $suffix = ".$($ext.TrimStart('.'))"
    if (-not $name.ToLowerInvariant().EndsWith($suffix.ToLowerInvariant())) {
      $name = "$name$suffix"
    }
  }
  return $name.Trim()
}

Write-Host "1/3 Reading Employee attachments from UAT (TableIDs: $($TableIds -join ', '))..." -ForegroundColor Cyan
$uatRows = Get-AllAttachments $UatODataBase $TableIds
Write-Host "    Found $($uatRows.Count) attachment(s) on UAT." -ForegroundColor Green

Write-Host "2/3 Checking existing Employee attachments on PRD (to avoid duplicates)..." -ForegroundColor Cyan
$prdRows = Get-AllAttachments $PrdODataBase $TableIds
$prdSet = New-Object System.Collections.Generic.HashSet[string]
foreach ($r in $prdRows) {
  $tbl = [string]($r.TableID)
  if ([string]::IsNullOrWhiteSpace($tbl)) { $tbl = [string]($r.Table_ID) }
  $no = ([string]$r.No).Trim().ToUpperInvariant()
  $fn = (Normalize-RowFileName $r).ToLowerInvariant()
  [void]$prdSet.Add("$tbl|$no|$fn")
}
Write-Host "    Found $($prdRows.Count) existing attachment(s) on PRD." -ForegroundColor Green

$pending = New-Object System.Collections.Generic.List[object]
$skipped = 0
foreach ($r in $uatRows) {
  $tbl = [string]($r.TableID)
  if ([string]::IsNullOrWhiteSpace($tbl)) { $tbl = [string]($r.Table_ID) }
  $no = ([string]$r.No).Trim().ToUpperInvariant()
  $fn = (Normalize-RowFileName $r).ToLowerInvariant()
  if ($prdSet.Contains("$tbl|$no|$fn")) {
    $skipped++
  } else {
    $pending.Add($r)
  }
}

Write-Host "    Already on PRD (skipped): $skipped | To transfer: $($pending.Count)" -ForegroundColor Yellow
if ($DryRun) {
  Write-Host "DRY RUN complete. Re-run without -DryRun to copy $($pending.Count) attachments to PRD." -ForegroundColor Cyan
  exit 0
}

Write-Host "3/3 Transferring attachments one-by-one from UAT -> PRD..." -ForegroundColor Cyan
$ok = 0
$fail = 0
$idx = 0
$logFile = Join-Path $PSScriptRoot ("nid-migration-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".log")

foreach ($r in $pending) {
  $idx++
  $tbl = [int]($r.TableID)
  if ($tbl -le 0) { $tbl = [int]($r.Table_ID) }
  $no = ([string]$r.No).Trim()
  $attId = [string]($r.ID)
  if ([string]::IsNullOrWhiteSpace($attId)) { $attId = [string]($r.Id) }
  if ([string]::IsNullOrWhiteSpace($attId)) { $attId = [string]($r.AttachmentID) }
  $fileName = Normalize-RowFileName $r
  $desc = [string]($r.DocumentDescription)
  if ([string]::IsNullOrWhiteSpace($desc)) { $desc = [string]($r.Description) }
  if ([string]::IsNullOrWhiteSpace($desc)) { $desc = $fileName }

  try {
    $b64 = Invoke-BcSoap $UatSoapUrl "GetDocumentAttachment" @{
      docNo        = $no
      attachmentID = $attId
      tableID      = $tbl
    }
    if ([string]::IsNullOrWhiteSpace($b64)) {
      throw "GetDocumentAttachment returned empty content"
    }

    $res = Invoke-BcSoap $PrdSoapUrl "UploadDocumentAttachment" @{
      docNo       = $no
      docNo2      = $no
      description = $desc.Substring(0, [Math]::Min(250, $desc.Length))
      tableID     = $tbl
      file        = $b64
      fileName    = $fileName
    }
    if ($res -and $res.Trim().ToLowerInvariant() -eq "false") {
      throw "UploadDocumentAttachment returned false"
    }

    $ok++
    $msg = "[$idx/$($pending.Count)] OK: Table=$tbl Emp=$no File=$fileName"
    Write-Host $msg -ForegroundColor Green
    Add-Content -Path $logFile -Value $msg
  } catch {
    $fail++
    $msg = "[$idx/$($pending.Count)] FAIL: Table=$tbl Emp=$no File=$fileName Error=$($_.Exception.Message)"
    Write-Host $msg -ForegroundColor Red
    Add-Content -Path $logFile -Value $msg
  }
}

Write-Host "`nMigration finished. Transferred: $ok | Skipped (already existed): $skipped | Failed: $fail" -ForegroundColor Cyan
Write-Host "Log saved to: $logFile"
