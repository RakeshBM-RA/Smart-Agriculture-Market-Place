#Requires -Version 5.1

<#
.SYNOPSIS
    AgriSmart Marketplace - single command startup.

.DESCRIPTION
    Starts (or reuses) the Whisper speech-to-text API, the Next.js application and
    the Caddy reverse proxy that publishes everything on http://localhost:3000.

      :3000  Caddy reverse proxy  - browser entry point (always bindable by us)
      :3001  Next.js application  - loopback only
      :8001  Whisper FastAPI      - loopback only, never exposed publicly

    Each service runs as a managed background process of this script, with its
    output captured to the logs\ folder. A port that is already in use is never
    fought over: the existing process is reused instead of duplicated, so running
    the script again while the stack is up is harmless.

.PARAMETER Status
    Show the state of the three managed services.

.PARAMETER Stop
    Stop every service this script started (identical to stop-agrismart.ps1).

.PARAMETER SkipNext
    Start only the Whisper service and the proxy, not the Next.js dev server.

.PARAMETER SkipProxy
    Do not start Caddy. Next.js and Whisper still run on their own ports.

.PARAMETER DryRun
    Validate prerequisites and print the startup plan without launching anything.

.EXAMPLE
    .\start-agrismart.ps1
    .\start-agrismart.ps1 -Status
    .\start-agrismart.ps1 -Stop
#>
[CmdletBinding()]
param(
    [switch]$Status,
    [switch]$Stop,
    [switch]$SkipNext,
    [switch]$SkipProxy,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$ScriptRoot  = Split-Path -Parent $MyInvocation.MyCommand.Path
$NextDir     = $ScriptRoot
$SttDir      = Join-Path $ScriptRoot 'iot_service\stt_service'
$LogDir      = Join-Path $ScriptRoot 'logs'
$PidDir      = Join-Path $LogDir 'pids'
$StateFile   = Join-Path $PidDir 'state.json'
$ProxyDir    = Join-Path $ScriptRoot 'proxy'
$CaddyConfig = Join-Path $ProxyDir 'Caddyfile'

$NextPort   = 3001
$NextBind   = '127.0.0.1'
$PublicPort = 3000
$SttPort    = 8001
$SttBind    = '127.0.0.1'

# Populated by Start-Managed; drained by Invoke-LogPump.
$script:pumps = @()

function Write-Step   ($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Write-Ok     ($m) { Write-Host "    [ok]   $m" -ForegroundColor Green }
function Write-Info   ($m) { Write-Host "    $m" }
function Write-Warn2  ($m) { Write-Host "    [warn] $m" -ForegroundColor Yellow }
function Write-ErrMsg ($m) { Write-Host "    [fail] $m" -ForegroundColor Red }

function Ensure-Dirs {
    foreach ($d in @($LogDir, $PidDir, $ProxyDir)) {
        if (-not (Test-Path -LiteralPath $d)) {
            New-Item -ItemType Directory -Path $d -Force | Out-Null
        }
    }
}

function Clear-Lock {
    param([string]$Path)
    if (Test-Path -LiteralPath $Path) {
        try {
            $fs = [System.IO.File]::Open($Path, 'Open', 'ReadWrite', 'None')
            $fs.Close()
            Remove-Item -LiteralPath $Path -Force -ErrorAction Stop
        } catch { }
    }
}

function New-Lock {
    param([string]$Path)
    try {
        $fs = [System.IO.File]::Open($Path, 'OpenOrCreate', 'ReadWrite', 'None')
        $fs.Close()
        return $true
    } catch {
        return $false
    }
}

function Get-PortOwner {
    param([int]$Port)
    try {
        $conn = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop |
                Select-Object -First 1
        if ($conn) {
            $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
            if ($proc) { return $proc }
        }
    } catch { }
    return $null
}

function Test-HttpOk {
    param([string]$Url)
    try {
        $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
        return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
    } catch {
        if ($_.Exception.Response) { return $true }
        return $false
    }
}

function Read-PidFile {
    param([string]$Name)
    $f = Join-Path $PidDir "$Name.pid"
    if (Test-Path -LiteralPath $f) {
        $v = (Get-Content -LiteralPath $f -Raw).Trim()
        if ($v -match '^\d+$') { return [int]$v }
    }
    return $null
}

function Stop-Managed {
    param([string]$Name, [string]$Label)

    $procId = Read-PidFile $Name
    if (-not $procId) {
        Write-Info "$Label was not started by this script."
        return $false
    }

    $pidFile = Join-Path $PidDir "$Name.pid"
    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue

    if (-not $proc) {
        Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
        Write-Info "$Label is not running."
        return $false
    }

    try {
        # /T closes the whole tree, so uvicorn workers and Next.js children go too.
        & taskkill.exe /PID $procId /T /F 2>$null | Out-Null
    } catch { }

    Start-Sleep -Milliseconds 600

    if (Get-Process -Id $procId -ErrorAction SilentlyContinue) {
        try { Stop-Process -Id $procId -Force -ErrorAction Stop } catch { }
    }

    Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue
    Write-Ok "$Label stopped (was PID $procId)"
    return $true
}

function Get-LastLog {
    param([string]$Name, [int]$Lines = 15)
    $f = Join-Path $LogDir "$Name.log"
    if (Test-Path -LiteralPath $f) {
        Get-Content -LiteralPath $f -Tail $Lines
    }
}

function Resolve-Tool {
    param([string]$Name, [string[]]$Command, [string]$InstallHint)
    foreach ($c in $Command) {
        $cmd = Get-Command $c -ErrorAction SilentlyContinue
        if ($cmd -and $cmd.Source -notlike '*WindowsApps*') { return $cmd.Source }
    }
    Write-ErrMsg "$Name was not found on PATH. $InstallHint"
    return $null
}

function Save-State {
    param($ProxyPid, $NextPid, $SttPid)
    [ordered]@{
        startedAt = (Get-Date).ToString('o')
        proxy     = $ProxyPid
        next      = $NextPid
        stt       = $SttPid
        publicUrl = "http://localhost:$PublicPort"
    } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $StateFile -Encoding utf8
}

# ---------------------------------------------------------------------------
# Managed service process.
#
# Log capture runs in a dedicated runspace: PowerShell 5.1 object events fire in a
# private runspace where captured script variables cannot be resolved reliably, and
# a synchronous read in this runspace would block startup. The runspace drains
# both redirected pipes through ReadLineAsync and appends every line to disk, so
# no child can ever block on a full pipe.
# ---------------------------------------------------------------------------
function Start-Managed {
    param(
        [string]$Name,
        [string]$Exe,
        [string[]]$Arguments,
        [string]$WorkingDirectory,
        [string]$OutLog,
        [string]$ErrLog,
        [hashtable]$Environment
    )

    foreach ($f in @($OutLog, $ErrLog)) {
        Clear-Lock -Path $f
        if (-not (New-Lock -Path $f)) {
            Write-ErrMsg "Cannot write log file: $f"
            return $false
        }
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
        Write-ErrMsg "$Name could not be started: $($_.Exception.Message)"
        return $false
    }

    if (-not $proc) {
        Write-ErrMsg "$Name could not be started (no process handle)."
        return $false
    }

    $proc.Id | Set-Content -LiteralPath (Join-Path $PidDir "$Name.pid") -Encoding ascii

    $drain = {
        $outTask = $proc.StandardOutput.ReadLineAsync()
        $errTask = $proc.StandardError.ReadLineAsync()
        $outDone = $false
        $errDone = $false

        while (-not ($outDone -and $errDone)) {
            if (-not $errDone -and $errTask.IsCompleted) {
                $line = $null
                try { $line = $errTask.Result } catch { }
                if ($null -eq $line) {
                    $errDone = $true
                } else {
                    Add-Content -LiteralPath $errLog -Value $line -Encoding utf8
                    $errTask = $proc.StandardError.ReadLineAsync()
                }
            }

            if (-not $outDone -and $outTask.IsCompleted) {
                $line = $null
                try { $line = $outTask.Result } catch { }
                if ($null -eq $line) {
                    $outDone = $true
                } else {
                    Add-Content -LiteralPath $outLog -Value $line -Encoding utf8
                    $outTask = $proc.StandardOutput.ReadLineAsync()
                }
            }

            if (-not $outDone -or -not $errDone) {
                Start-Sleep -Milliseconds 25
            }
        }
    }

    $runspace = [runspacefactory]::CreateRunspace()
    $runspace.Open()
    $runspace.SessionStateProxy.SetVariable('proc', $proc)
    $runspace.SessionStateProxy.SetVariable('outLog', $OutLog)
    $runspace.SessionStateProxy.SetVariable('errLog', $ErrLog)

    $ps = [powershell]::Create()
    $ps.Runspace = $runspace
    $null = $ps.AddScript($drain)
    $handle = $ps.BeginInvoke()

    $script:pumps += [pscustomobject]@{
        Name     = $Name
        Process  = $proc
        OutLog   = $OutLog
        ErrLog   = $ErrLog
        PowerShell = $ps
        Runspace = $runspace
        Handle   = $handle
    }

    Write-Ok "$Name started (PID $($proc.Id))"
    return $true
}

# ---------------------------------------------------------------------------
# Wait for all managed children to exit, then clean up their drain runspaces.
# ---------------------------------------------------------------------------
function Wait-ForAll {
    $deadline = [datetime]::MaxValue

    while ($true) {
        $alive = $false

        foreach ($pump in $script:pumps) {
            if (-not $pump.Process.HasExited) { $alive = $true; break }
        }

        if (-not $alive) { break }

        Start-Sleep -Milliseconds 400
    }

    foreach ($pump in $script:pumps) {
        try { $pump.Handle.AsyncWaitHandle.WaitOne(5000) | Out-Null } catch { }
        try { $pump.PowerShell.Dispose() } catch { }
        try { $pump.Runspace.Dispose() } catch { }
    }
}

function Wait-For {
    param(
        [string]$Label,
        [hashtable]$Processes,
        [scriptblock]$Probe,
        [int]$TimeoutSeconds = 180
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ((Get-Date) -lt $deadline) {
        foreach ($key in @($Processes.Keys)) {
            $procId = $Processes[$key]
            if ($procId -and -not (Get-Process -Id $procId -ErrorAction SilentlyContinue)) {
                Write-ErrMsg "$Label exited before becoming ready (PID $procId)."
                return $false
            }
        }

        try {
            if (& $Probe) { return $true }
        } catch { }

        Start-Sleep -Milliseconds 700
    }

    Write-ErrMsg "$Label did not become ready within $TimeoutSeconds seconds."
    return $false
}

# ---------------------------------------------------------------- Stop mode
if ($Stop) {
    Ensure-Dirs
    Write-Step 'Stopping AgriSmart Marketplace services'
    Stop-Managed -Name 'proxy' -Label 'Reverse proxy (port 3000)' | Out-Null
    Stop-Managed -Name 'next'  -Label 'Next.js (port 3001)'        | Out-Null
    Stop-Managed -Name 'stt'   -Label 'Whisper STT (port 8001)'    | Out-Null
    Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
    Write-Ok 'All managed services stopped.'
    Write-Info ''
    exit 0
}

# -------------------------------------------------------------- Status mode
if ($Status) {
    Ensure-Dirs
    Write-Step 'AgriSmart Marketplace service status'
    foreach ($svc in @(
        @{ Name = 'proxy'; Label = 'Reverse proxy'; Port = $PublicPort },
        @{ Name = 'next';  Label = 'Next.js';       Port = $NextPort },
        @{ Name = 'stt';   Label = 'Whisper STT';   Port = $SttPort }
    )) {
        $procId = Read-PidFile $svc.Name
        $proc = if ($procId) { Get-Process -Id $procId -ErrorAction SilentlyContinue } else { $null }

        if ($proc) {
            Write-Ok "$($svc.Label) :$($svc.Port) running (PID $($proc.Id))"
        } else {
            $owner = Get-PortOwner -Port $svc.Port
            if ($owner) {
                Write-Warn2 "$($svc.Label) :$($svc.Port) not managed, in use by PID $($owner.Id) ($($owner.ProcessName))"
            } else {
                Write-Info "$($svc.Label) :$($svc.Port) not running"
            }
        }
    }
    Write-Info ''
    Write-Info "Application : http://localhost:$PublicPort"
    Write-Info "Whisper WS  : ws://localhost:$PublicPort/ws/transcribe"
    Write-Info "Logs        : $LogDir"
    Write-Info ''
    exit 0
}

Ensure-Dirs

# ------------------------------------------------------------------ Prereqs
Write-Step 'AgriSmart Marketplace startup'
Write-Info "Project  : $ScriptRoot"
Write-Info "Browser  : http://localhost:$PublicPort"
Write-Info "Internal : Next.js $NextBind`:$NextPort | Whisper $SttBind`:$SttPort"
Write-Info ''

$nodeExe   = (Get-Command node -ErrorAction SilentlyContinue).Source
$npmCmd    = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
$pythonExe = (Get-Command python -ErrorAction SilentlyContinue).Source

if (-not $nodeExe) {
    Write-ErrMsg 'Node.js was not found on PATH. Install Node.js 20+ and retry.'
    exit 1
}
if (-not $npmCmd) {
    Write-ErrMsg 'npm was not found on PATH. Install Node.js 20+ and retry.'
    exit 1
}
if (-not $pythonExe) {
    Write-ErrMsg 'Python was not found on PATH. Install Python 3.11+ and retry.'
    exit 1
}

$caddyExe = $null
if (-not $SkipProxy) {
    $caddyExe = Resolve-Tool -Name 'Caddy' -Command @('caddy') `
        -InstallHint 'Install with: winget install CaddyServer.Caddy'
    if (-not $caddyExe) { exit 1 }
}

& $pythonExe -c "import fastapi, uvicorn, faster_whisper" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-ErrMsg 'Whisper Python dependencies are missing (fastapi, uvicorn, faster_whisper).'
    Write-Info 'Install them with:'
    Write-Info '  python -m pip install uvicorn fastapi python-multipart faster-whisper'
    exit 1
}

if (-not (Test-Path -LiteralPath $SttDir)) {
    Write-ErrMsg "Whisper service directory not found: $SttDir"
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $SttDir 'main.py'))) {
    Write-ErrMsg "Whisper app module not found: $(Join-Path $SttDir 'main.py')"
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $NextDir 'node_modules'))) {
    Write-ErrMsg 'node_modules is missing. Run "npm install" in the project root first.'
    exit 1
}

# --------------------------------------------------------------- Port check
Write-Step 'Checking ports'

$failures    = @()
$managed     = @{}
$publicReady = $false
$nextReady   = $false
$sttReady    = $false
$nextPid     = $null
$sttPid      = $null

$publicOwner = Get-PortOwner -Port $PublicPort
$nextOwner   = Get-PortOwner -Port $NextPort
$sttOwner    = Get-PortOwner -Port $SttPort

if ($publicOwner) {
    if (Test-HttpOk -Url "http://localhost:$PublicPort/") {
        Write-Ok "Port $PublicPort already serving (PID $($publicOwner.Id)) - reusing it."
        $publicReady = $true
    } else {
        $failures += "Port $PublicPort is occupied by PID $($publicOwner.Id) ($($publicOwner.ProcessName)) and does not answer HTTP. Close that process and retry."
    }
}

if ($nextOwner) {
    Write-Ok "Port $NextPort already in use (PID $($nextOwner.Id)) - reusing existing Next.js instance."
    $nextReady = $true
    $nextPid   = $nextOwner.Id
}

if ($sttOwner) {
    if (Test-HttpOk -Url "http://127.0.0.1:$SttPort/health") {
        Write-Ok "Port $SttPort already in use (PID $($sttOwner.Id)) - reusing existing Whisper service."
        $sttReady = $true
        $sttPid   = $sttOwner.Id
    } else {
        $failures += "Port $SttPort is occupied by PID $($sttOwner.Id) ($($sttOwner.ProcessName)) and /health does not answer. Close that process and retry."
    }
}

if ($failures.Count -gt 0) {
    Write-Step 'Startup aborted'
    foreach ($f in $failures) { Write-ErrMsg $f }
    exit 1
}

if ($DryRun) {
    Write-Step 'Dry run - nothing will be launched'
    Write-Info "Next.js   : $npmCmd run dev -- -p $NextPort -H $NextBind   (cwd $NextDir)"
    Write-Info "Whisper   : $pythonExe -m uvicorn main:app --host $SttBind --port $SttPort   (cwd $SttDir)"
    if (-not $SkipProxy) {
        Write-Info "Proxy     : $caddyExe run --config $CaddyConfig --adapter caddyfile"
    }
    Write-Info ''
    Write-Info 'All prerequisites satisfied.'
    exit 0
}

# -------------------------------------------------------------- Whisper STT
if (-not $sttReady) {
    Write-Step "Starting Whisper STT on $SttBind`:$SttPort"
    $sttArgs = @('-m', 'uvicorn', 'main:app', '--host', $SttBind, '--port', "$SttPort", '--log-level', 'info')

    if (Start-Managed -Name 'stt' -Exe $pythonExe -Arguments $sttArgs `
            -WorkingDirectory $SttDir `
            -OutLog (Join-Path $LogDir 'stt.out.log') `
            -ErrLog (Join-Path $LogDir 'stt.err.log') `
            -Environment @{ PYTHONUNBUFFERED = '1' }) {
        $managed['stt'] = (Read-PidFile 'stt')
        $sttPid = $managed['stt']
    } else {
        $failures += 'Whisper STT service failed to launch.'
    }
}

# ---------------------------------------------------------------- Next.js
if (-not $nextReady -and -not $SkipNext) {
    Write-Step "Starting Next.js on $NextBind`:$NextPort"
    $nextArgs = @('run', 'dev', '--', '-p', "$NextPort", '-H', $NextBind)

    if (Start-Managed -Name 'next' -Exe $npmCmd -Arguments $nextArgs `
            -WorkingDirectory $NextDir `
            -OutLog (Join-Path $LogDir 'next.out.log') `
            -ErrLog (Join-Path $LogDir 'next.err.log') `
            -Environment @{
                FORCE_COLOR = '0'
                NEXT_TELEMETRY_DISABLED = '1'
            }) {
        $managed['next'] = (Read-PidFile 'next')
        $nextPid = $managed['next']
    } else {
        $failures += 'Next.js failed to launch.'
    }
}

if ($failures.Count -gt 0) {
    Write-Step 'Startup failed'
    foreach ($f in $failures) { Write-ErrMsg $f }
    foreach ($n in @($managed.Keys)) { Stop-Managed -Name $n -Label $n | Out-Null }
    exit 1
}

# ---------------------------------------------------------------- Readiness
Write-Step 'Waiting for services to become ready'

if (-not $sttReady) {
    $ok = Wait-For -Label 'Whisper STT' -Processes $managed -TimeoutSeconds 300 -Probe {
        Test-HttpOk -Url "http://127.0.0.1:$SttPort/health"
    }
    if (-not $ok) {
        Write-ErrMsg 'Whisper service did not answer /health. Last log lines:'
        Get-LastLog 'stt.out' | ForEach-Object { Write-Info $_ }
        Get-LastLog 'stt.err' | ForEach-Object { Write-Info $_ }
        foreach ($n in @($managed.Keys)) { Stop-Managed -Name $n -Label $n | Out-Null }
        exit 1
    }
    Write-Ok "Whisper /health OK (http://127.0.0.1:$SttPort/health)"
}

if (-not $nextReady -and -not $SkipNext) {
    $ok = Wait-For -Label 'Next.js' -Processes $managed -TimeoutSeconds 300 -Probe {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$NextPort/" -UseBasicParsing -TimeoutSec 15
            return ($r.StatusCode -lt 500)
        } catch {
            if ($_.Exception.Response) { return $true }
            return $false
        }
    }
    if (-not $ok) {
        Write-ErrMsg 'Next.js did not answer. Last log lines:'
        Get-LastLog 'next.out' | ForEach-Object { Write-Info $_ }
        Get-LastLog 'next.err' | ForEach-Object { Write-Info $_ }
        foreach ($n in @($managed.Keys)) { Stop-Managed -Name $n -Label $n | Out-Null }
        exit 1
    }
    Write-Ok "Next.js OK (http://127.0.0.1:$NextPort/)"
}

# ----------------------------------------------------------- Reverse proxy
if (-not $SkipProxy -and -not $publicReady) {
    Write-Step "Starting reverse proxy on port $PublicPort"

    $logPath = ($LogDir -replace '\\', '/')
    $caddyfileContent = @"
{
	admin off
	auto_https off
	log {
		output file $logPath/caddy.log
		level WARN
	}
}

# Public entry point. Port $PublicPort must stay unchanged.
:$PublicPort {
	# Live microphone transcription: WebSocket carrying raw 16 kHz PCM.
	@whisper path /ws/transcribe
	handle @whisper {
		reverse_proxy $SttBind`:$SttPort
	}

	# Whisper REST endpoint, proxied through the same origin.
	handle /transcribe {
		reverse_proxy $SttBind`:$SttPort
	}

	# Whisper health endpoint.
	handle /health {
		reverse_proxy $SttBind`:$SttPort
	}

	# Namespaced health alias, handy when something else wants /health.
	handle /whisper/* {
		uri strip_prefix /whisper
		reverse_proxy $SttBind`:$SttPort
	}

	# Everything else belongs to the Next.js application.
	handle {
		reverse_proxy $NextBind`:$NextPort
	}
}
"@

    Set-Content -LiteralPath $CaddyConfig -Value $caddyfileContent -Encoding utf8

    $adapt = & $caddyExe adapt --config $CaddyConfig 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-ErrMsg 'Caddy rejected the generated configuration:'
        $adapt | ForEach-Object { Write-Info $_ }
        exit 1
    }
    $adapt | Set-Content -LiteralPath (Join-Path $ProxyDir 'Caddyfile.json') -Encoding utf8

    if (Start-Managed -Name 'proxy' -Exe $caddyExe `
            -Arguments @('run', '--config', $CaddyConfig, '--adapter', 'caddyfile') `
            -WorkingDirectory $ProxyDir `
            -OutLog (Join-Path $LogDir 'proxy.out.log') `
            -ErrLog (Join-Path $LogDir 'proxy.err.log') `
            -Environment @{ }) {
        $managed['proxy'] = (Read-PidFile 'proxy')
    } else {
        $failures += 'Reverse proxy failed to launch.'
    }

    if ($failures.Count -eq 0) {
        $ok = Wait-For -Label 'Reverse proxy' -Processes $managed -TimeoutSeconds 60 -Probe {
            Test-HttpOk -Url "http://localhost:$PublicPort/"
        }
        if (-not $ok) {
            Write-ErrMsg 'Reverse proxy did not answer on port 3000. Last log lines:'
            Get-LastLog 'proxy.out' | ForEach-Object { Write-Info $_ }
            Get-LastLog 'proxy.err' | ForEach-Object { Write-Info $_ }
            $failures += 'Reverse proxy did not answer on port 3000.'
        } else {
            Write-Ok "Reverse proxy OK (http://localhost:$PublicPort/)"
        }
    }
}

if ($failures.Count -gt 0) {
    Write-Step 'Startup failed'
    foreach ($f in $failures) { Write-ErrMsg $f }
    foreach ($n in @($managed.Keys)) { Stop-Managed -Name $n -Label $n | Out-Null }
    exit 1
}

# ------------------------------------------------------------- Verification
Write-Step 'Verifying endpoints'

$checks = @(
    @{ Label = 'Application    /';               Url = "http://localhost:$PublicPort/" }
    @{ Label = 'Whisper health /health';         Url = "http://localhost:$PublicPort/health" }
    @{ Label = 'Whisper health /whisper/health'; Url = "http://localhost:$PublicPort/whisper/health" }
    @{ Label = 'Next.js API    /api/iot/live';   Url = "http://localhost:$PublicPort/api/iot/live" }
)

foreach ($c in $checks) {
    $code = 'no response'
    try {
        $r = Invoke-WebRequest -Uri $c.Url -UseBasicParsing -TimeoutSec 40
        $code = $r.StatusCode
    } catch {
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    }

    if ($code -is [int] -and $code -ge 200 -and $code -lt 500) {
        Write-Ok "$($c.Label) -> $code"
    } else {
        Write-Warn2 "$($c.Label) -> $code"
    }
}

# WebSocket handshake through the proxy. This proves the browser can reach
# /ws/transcribe on port 3000 and that Caddy tunnels it to Whisper.
$wsOk    = $false
$wsState = 'no response'
$client  = $null
try {
    $client  = [System.Net.WebSockets.ClientWebSocket]::new()
    $ct      = [System.Threading.CancellationToken]::None
    $wsUri   = [Uri]"ws://localhost:$PublicPort/ws/transcribe"
    $connect = $client.ConnectAsync($wsUri, $ct)

    if ($connect.Wait(20000)) {
        $wsState = $client.State.ToString()
        $wsOk = ($client.State -eq [System.Net.WebSockets.WebSocketState]::Open)
    } else {
        $wsState = 'handshake timed out'
    }
} catch {
    # PowerShell 5.1 wraps the aggregate exception; dig out the useful part.
    $inner = $_.Exception
    while ($inner.InnerException) { $inner = $inner.InnerException }
    $wsState = $inner.Message
} finally {
    if ($client) {
        try { $client.Abort() } catch { }
        try { $client.Dispose() } catch { }
    }
}

if ($wsOk) {
    Write-Ok "WebSocket      ws://localhost:$PublicPort/ws/transcribe -> open"
} else {
    Write-Warn2 "WebSocket handshake failed ($wsState)"
}

# ------------------------------------------------------------------ Summary
$proxyFinal = Get-Process -Id (Read-PidFile 'proxy') -ErrorAction SilentlyContinue
$nextFinal  = Get-Process -Id (Read-PidFile 'next')  -ErrorAction SilentlyContinue
$sttFinal   = Get-Process -Id (Read-PidFile 'stt')   -ErrorAction SilentlyContinue

Save-State -ProxyPid $proxyFinal.Id -NextPid $nextFinal.Id -SttPid $sttFinal.Id

Write-Host ''
Write-Host '    AgriSmart Marketplace is running' -ForegroundColor Green
Write-Host ''
Write-Host "      Application   http://localhost:$PublicPort"
Write-Host "      Whisper WS    ws://localhost:$PublicPort/ws/transcribe"
Write-Host "      Whisper REST  http://localhost:$PublicPort/transcribe"
Write-Host ''
Write-Host "      Logs          $LogDir"
Write-Host ''
Write-Host '      Stop all      .\stop-agrismart.ps1'
Write-Host '      Status        .\start-agrismart.ps1 -Status'
Write-Host ''

# Keep the services alive until the user presses Ctrl+C or closes the window.
Wait-ForAll

foreach ($pump in $script:pumps) {
    Stop-Managed -Name $pump.Name -Label $pump.Name | Out-Null
}

exit 0