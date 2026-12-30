#Requires -Version 5.1

<#
.SYNOPSIS
    Service supervisor for start-agrismart.ps1.

.DESCRIPTION
    Internal helper, started by start-agrismart.ps1. It owns the Whisper, Next.js
    and Caddy child processes and drains their stdout/stderr into logs\.

    It runs in its own process on purpose. PowerShell 5.1 keeps one STA event
    queue per process, so doing log pumping in the same process as the readiness
    probes starves both. Here, pumping is all this process does.

    The launcher talks to the supervisor through a request file:
    logs\pids\request.txt containing a command such as START-STT, PING or STOP.
    The supervisor replies by writing logs\pids\reply.txt.

    Commands:
      START-STT | START-NEXT | START-PROXY | PING | STOP | EXIT
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ProjectRoot,

    # Whisper app folder, relative to $ProjectRoot.
    [string]$SttSource = 'iot_service'
)

$ErrorActionPreference = 'Continue'

$ScriptRoot  = $ProjectRoot
$SttDir      = Join-Path $ScriptRoot $SttSource
$LogDir      = Join-Path $ScriptRoot 'logs'
$PidDir      = Join-Path $LogDir 'pids'
$ProxyDir    = Join-Path $ScriptRoot 'proxy'
$CaddyConfig = Join-Path $ProxyDir 'Caddyfile'

$RequestFile = Join-Path $PidDir 'request.txt'
$ReplyFile   = Join-Path $PidDir 'reply.txt'

$NextPort = 3001
$SttPort  = 8001
$NextBind = '127.0.0.1'
$SttBind  = '127.0.0.1'

$pythonExe = (Get-Command python -ErrorAction SilentlyContinue).Source
$npmCmd    = (Get-Command npm.cmd  -ErrorAction SilentlyContinue).Source
$caddyExe  = (Get-Command caddy    -ErrorAction SilentlyContinue).Source

$script:children = @()

function Write-Reply {
    param([string]$Message)
    $stamp = "$([DateTime]::UtcNow.ToString('o')) $Message"
    Set-Content -LiteralPath $ReplyFile -Value $stamp -Encoding utf8
}

function Start-Service {
    param(
        [string]$Name,
        [string]$Exe,
        [string[]]$Arguments,
        [string]$WorkingDirectory,
        [string]$OutLog,
        [string]$ErrLog,
        [hashtable]$Environment
    )

    if (-not $Exe) {
        Write-Reply "$Name ERROR executable not found on PATH"
        return
    }

    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName               = $Exe
    $psi.WorkingDirectory       = $WorkingDirectory
    $psi.UseShellExecute        = $false
    $psi.CreateNoWindow         = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError  = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding  = [System.Text.Encoding]::UTF8

    if ($Environment -and $Environment.Count -gt 0) {
        foreach ($k in $Environment.Keys) {
            $psi.Environment[$k] = [string]$Environment[$k]
        }
    }

    if ($Arguments -and $Arguments.Count -gt 0) {
        $quoted = foreach ($a in $Arguments) {
            if ($a -match '[\s"]') { '"' + ($a -replace '"', '\"') + '"' } else { $a }
        }
        $psi.Arguments = ($quoted -join ' ')
    }

    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
    } catch {
        Write-Reply "$Name ERROR $($_.Exception.Message)"
        return
    }

    if (-not $proc) {
        Write-Reply "$Name ERROR no process handle"
        return
    }

    $proc.Id | Set-Content -LiteralPath (Join-Path $PidDir "$Name.pid") -Encoding ascii

    $script:children = @($script:children) + [pscustomobject]@{
        Name    = $Name
        Proc    = $proc
        Out     = $proc.StandardOutput
        Err     = $proc.StandardError
        OutLog  = $OutLog
        ErrLog  = $ErrLog
        OutTask = $proc.StandardOutput.ReadLineAsync()
        ErrTask = $proc.StandardError.ReadLineAsync()
        OutDone = $false
        ErrDone = $false
    }

    Write-Reply "$Name started (PID $($proc.Id))"
}

function Invoke-Pump {
    foreach ($c in $script:children) {
        if (-not $c.ErrDone -and $c.ErrTask.IsCompleted) {
            $line = $null
            try { $line = $c.ErrTask.Result } catch { }
            if ($null -eq $line) {
                $c.ErrDone = $true
            } else {
                try { Add-Content -LiteralPath $c.ErrLog -Value $line -Encoding utf8 } catch { }
                $c.ErrTask = $c.Err.ReadLineAsync()
            }
        }

        if (-not $c.OutDone -and $c.OutTask.IsCompleted) {
            $line = $null
            try { $line = $c.OutTask.Result } catch { }
            if ($null -eq $line) {
                $c.OutDone = $true
            } else {
                try { Add-Content -LiteralPath $c.OutLog -Value $line -Encoding utf8 } catch { }
                $c.OutTask = $c.Out.ReadLineAsync()
            }
        }
    }
}

$lastRequest = $null

while ($true) {
    $request = $null

    if (Test-Path -LiteralPath $RequestFile) {
        try {
            $request = (Get-Content -LiteralPath $RequestFile -Raw -ErrorAction Stop).Trim()
        } catch {
            $request = $null
        }
    }

    if ($request -and $request -ne $lastRequest) {
        # Requests arrive as "<utc stamp> <COMMAND>". The stamp makes every
        # request unique so that repeating a command is still honoured.
        $command = $request
        $m = [regex]::Match($request, '^\S+\s(.*)$')
        if ($m.Success) { $command = $m.Groups[1].Value.Trim() }

        $lastRequest = $request

        switch ($command) {
            'START-STT' {
                Start-Service -Name 'stt' -Exe $pythonExe `
                    -Arguments @('-m', 'uvicorn', 'main:app', '--host', $SttBind, '--port', "$SttPort", '--log-level', 'info') `
                    -WorkingDirectory $SttDir `
                    -OutLog (Join-Path $LogDir 'stt.out.log') `
                    -ErrLog (Join-Path $LogDir 'stt.err.log') `
                    -Environment @{ PYTHONUNBUFFERED = '1' }
            }
            'START-NEXT' {
                Start-Service -Name 'next' -Exe $npmCmd `
                    -Arguments @('run', 'dev', '--', '-p', "$NextPort", '-H', $NextBind) `
                    -WorkingDirectory $ScriptRoot `
                    -OutLog (Join-Path $LogDir 'next.out.log') `
                    -ErrLog (Join-Path $LogDir 'next.err.log') `
                    -Environment @{
                        FORCE_COLOR             = '0'
                        NEXT_TELEMETRY_DISABLED = '1'
                    }
            }
            'START-PROXY' {
                Start-Service -Name 'proxy' -Exe $caddyExe `
                    -Arguments @('run', '--config', $CaddyConfig, '--adapter', 'caddyfile') `
                    -WorkingDirectory $ProxyDir `
                    -OutLog (Join-Path $LogDir 'proxy.out.log') `
                    -ErrLog (Join-Path $LogDir 'proxy.err.log') `
                    -Environment @{}
            }
            'PING' {
                Write-Reply 'PONG'
            }
            'STOP' {
                foreach ($c in $script:children) {
                    try { & taskkill.exe /PID $c.Proc.Id /T /F 2>$null | Out-Null } catch { }
                }
                Write-Reply 'STOPPED'
                exit 0
            }
            'EXIT' {
                Invoke-Pump
                Write-Reply 'BYE'
                exit 0
            }
            default {
                Write-Reply "ERROR unknown command: $command"
            }
        }
    }

    Invoke-Pump
    Start-Sleep -Milliseconds 150
}