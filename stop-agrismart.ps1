#Requires -Version 5.1

<#
.SYNOPSIS
    Stops every service started by start-agrismart.ps1.

.DESCRIPTION
    Terminates the supervisor process tree, which owns the reverse proxy, Next.js
    and Whisper services. Falls back to the individual PID files when the
    supervisor is already gone.

    Services that were already running before start-agrismart.ps1 was invoked are
    never touched, because no PID file exists for them.

.EXAMPLE
    .\stop-agrismart.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$ScriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir     = Join-Path $ScriptRoot 'logs'
$PidDir     = Join-Path $LogDir 'pids'
$StateFile  = Join-Path $PidDir 'state.json'

function Write-Ok   ($m) { Write-Host "    [ok]   $m" -ForegroundColor Green }
function Write-Info ($m) { Write-Host "    $m" }
function Write-Err2 ($m) { Write-Host "    [fail] $m" -ForegroundColor Red }

function Read-Pid {
    param([string]$File)
    $p = Join-Path $PidDir $File
    if (-not (Test-Path -LiteralPath $p)) { return $null }
    $v = (Get-Content -LiteralPath $p -Raw).Trim()
    if ($v -match '^\d+$') { return [int]$v }
    return $null
}

function Stop-PidTree {
    param([int]$ProcId, [string]$Label)

    if (-not (Get-Process -Id $ProcId -ErrorAction SilentlyContinue)) {
        Write-Info "$Label is not running."
        return $false
    }

    try {
        # /T closes the whole tree, so child node/uvicorn processes go too.
        & taskkill.exe /PID $ProcId /T /F 2>$null | Out-Null
        Start-Sleep -Milliseconds 500

        if (Get-Process -Id $ProcId -ErrorAction SilentlyContinue) {
            Stop-Process -Id $ProcId -Force -ErrorAction SilentlyContinue
        }

        Write-Ok "$Label stopped (was PID $ProcId)."
        return $true
    } catch {
        Write-Err2 "Could not stop $Label (PID $ProcId): $($_.Exception.Message)"
        return $false
    }
}

Write-Host ''
Write-Host '==> Stopping AgriSmart Marketplace services' -ForegroundColor Cyan

if (-not (Test-Path -LiteralPath $PidDir)) {
    Write-Info 'No managed services found (nothing to stop).'
    exit 0
}

# The supervisor owns every service, so stopping it first is enough.
$supervisorId = Read-Pid -File 'supervisor.pid'

if ($supervisorId) {
    if (Stop-PidTree -ProcId $supervisorId -Label 'Supervisor') {
        Remove-Item -LiteralPath (Join-Path $PidDir 'supervisor.pid') -Force -ErrorAction SilentlyContinue
    }
} else {
    Write-Info 'Supervisor was not started by the script.'
}

# Reap supervisors that are running for this project but lost their PID file, for
# example after logs\ was deleted by hand. Two of them would race for request.txt.
$rootPattern = [regex]::Escape($ScriptRoot)
$orphans = @()
try {
    $orphans = Get-CimInstance Win32_Process -ErrorAction Stop |
               Where-Object {
                   $_.Name -in @('powershell.exe', 'pwsh.exe') -and
                   $_.CommandLine -and
                   $_.CommandLine -like '*service-supervisor.ps1*' -and
                   $_.CommandLine -match $rootPattern
               }
} catch { }

foreach ($o in $orphans) {
    if (Stop-PidTree -ProcId $o.ProcessId -Label 'Orphaned supervisor') {
        Write-Info "Cleared supervisor PID $($o.ProcessId) that had no PID file."
    }
}

# Then sweep the individual services, in case the supervisor died earlier.
$names = @(
    @{ File = 'proxy.pid'; Label = 'Reverse proxy (port 3000)' },
    @{ File = 'next.pid';  Label = 'Next.js (port 3001)' },
    @{ File = 'stt.pid';   Label = 'Whisper STT (port 8001)' }
)

foreach ($n in $names) {
    $procId = Read-Pid -File $n.File
    if ($null -eq $procId) { continue }

    $pidFile = Join-Path $PidDir $n.File
    Stop-PidTree -ProcId $procId -Label $n.Label | Out-Null
    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
}

Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $PidDir 'request.txt') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $PidDir 'reply.txt') -Force -ErrorAction SilentlyContinue

Write-Info ''
Write-Ok 'All managed services stopped.'
Write-Info 'Services that were already running before startup were left untouched.'
Write-Info ''
exit 0