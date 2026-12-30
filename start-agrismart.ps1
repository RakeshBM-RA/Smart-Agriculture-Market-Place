#Requires -Version 5.1

<#
.SYNOPSIS
    AgriSmart Marketplace - single command startup.

.DESCRIPTION
    Starts (or reuses) the Whisper speech-to-text service, the Next.js application
    and the Caddy reverse proxy that publishes everything on http://localhost:3000.

      :3000  Caddy reverse proxy  - browser entry point (always bindable by us)
      :3001  Next.js application  - loopback only
      :8001  Whisper FastAPI      - loopback only, never exposed publicly

    A port that is already in use is never fought over: the running service is
    reused instead of duplicated, so re-running the script is safe.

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

.PARAMETER SttSource
    Whisper app folder, relative to the project root. Defaults to 'iot_service',
    which exposes /health, /transcribe and /ws/transcribe. Use 'stt_service' to
    run the HTTP-only variant (its WebSocket returns 403).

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
    [switch]$DryRun,

    [Parameter()]
    [string]$SttSource = 'iot_service'
)

$ErrorActionPreference = 'Stop'

$ScriptRoot   = Split-Path -Parent $MyInvocation.MyCommand.Path
$NextDir      = $ScriptRoot
$LogDir       = Join-Path $ScriptRoot 'logs'
$PidDir       = Join-Path $LogDir 'pids'
$StateFile    = Join-Path $PidDir 'state.json'
$RequestFile  = Join-Path $PidDir 'request.txt'
$ReplyFile    = Join-Path $PidDir 'reply.txt'
$ProxyDir     = Join-Path $ScriptRoot 'proxy'
$CaddyConfig  = Join-Path $ProxyDir 'Caddyfile'
$Supervisor   = Join-Path $ScriptRoot 'scripts\service-supervisor.ps1'

# The Whisper service directory. 'iot_service' is the complete app and exposes
# /health, /transcribe and the /ws/transcribe WebSocket the microphone uses.
# 'stt_service' only has the two HTTP endpoints, so its WebSocket is rejected
# with 403; use -SttSource stt_service only if you do not need live dictation.
$SttDir = Join-Path $ScriptRoot $SttSource

$NextPort   = 3001
$NextBind   = '127.0.0.1'
$PublicPort = 3000
$SttPort    = 8001
$SttBind    = '127.0.0.1'

function Write-Step   ($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Write-Ok     ($m) { Write-Host "    [ok]   $m" -ForegroundColor Green }
function Write-Info   ($m) { Write-Host "    $m" }
function Write-Warn2  ($m) { Write-Host "    [warn] $m" -ForegroundColor Yellow }
function Write-ErrMsg ($m) { Write-Host "    [fail] $m" -ForegroundColor Red }

function Ensure-Dirs {
    foreach ($d in @($LogDir, $PidDir, $ProxyDir, (Split-Path -Parent $Supervisor))) {
        if (-not (Test-Path -LiteralPath $d)) {
            New-Item -ItemType Directory -Path $d -Force | Out-Null
        }
    }
}

function Clear-File {
    param([string]$Path)
    if (Test-Path -LiteralPath $Path) {
        try {
            $fs = [System.IO.File]::Open($Path, 'Open', 'ReadWrite', 'None')
            $fs.Close()
            Remove-Item -LiteralPath $Path -Force -ErrorAction Stop
        } catch { }
    }
}

function Get-PortOwner {
    param([int]$Port)
    try {
        $conn = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop |
                Select-Object -First 1
        if ($conn) {
            # PID 0 means the entry belongs to the idle kernel (e.g. a lingering
            # TIME_WAIT socket), not to a real process.
            if ($conn.OwningProcess -le 0) { return $null }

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

function Wait-For {
    param(
        [string]$Label,
        [scriptblock]$Probe,
        [int]$TimeoutSeconds = 180
    )

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ((Get-Date) -lt $deadline) {
        try {
            if (& $Probe) { return $true }
        } catch { }

        Start-Sleep -Milliseconds 700
    }

    Write-ErrMsg "$Label did not become ready within $TimeoutSeconds seconds."
    return $false
}

# ---------------------------------------------------------------------------
# Supervisor control (file based: the supervisor polls, we never block on pipes)
# ---------------------------------------------------------------------------
function Send-Supervisor {
    param([string]$Command, [int]$TimeoutSeconds = 90)

    if (-not (Test-Path -LiteralPath $Supervisor)) {
        Write-ErrMsg "Supervisor script missing: $Supervisor"
        return $false
    }

    $supervisorId = Read-PidFile 'supervisor'
    if (-not $supervisorId -or -not (Get-Process -Id $supervisorId -ErrorAction SilentlyContinue)) {
        Write-ErrMsg 'Supervisor is not running.'
        return $false
    }

    Clear-File $ReplyFile

    # Every request carries a unique stamp. The supervisor ignores a command that
    # is byte-identical to the previous one, so a bare "START-PROXY" sent twice
    # (for example when the script is run a second time while the stack is up)
    # would be dropped and time out.
    $stamp = [DateTime]::UtcNow.ToString('o')
    Set-Content -LiteralPath $RequestFile -Value "$stamp $Command" -Encoding utf8

    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)

    while ((Get-Date) -lt $deadline) {
        if (Test-Path -LiteralPath $ReplyFile) {
            $reply = ''
            try { $reply = (Get-Content -LiteralPath $ReplyFile -Raw).Trim() } catch { }
            if ($reply) {
                # Replies look like "<utc timestamp> <body>", where the timestamp
                # carries seven fractional digits (e.g. 16:35:52.0881636Z).
                $body = $reply
                $match = [regex]::Match($reply, '^\S+\s(.*)$')
                if ($match.Success) { $body = $match.Groups[1].Value.Trim() }

                if ($body -match 'started \(PID (\d+)\)') {
                    return $true
                }

                if ($body -in @('PONG', 'STOPPED', 'BYE')) {
                    return $true
                }

                Write-ErrMsg "supervisor: $body"
                return $false
            }
        }

        if (-not (Get-Process -Id $supervisorId -ErrorAction SilentlyContinue)) {
            Write-ErrMsg 'Supervisor exited unexpectedly.'
            return $false
        }

        Start-Sleep -Milliseconds 250
    }

    Write-ErrMsg "Supervisor did not reply to $Command within $TimeoutSeconds seconds."
    return $false
}

function Get-OrphanSupervisors {
    # A supervisor whose logs\ folder was deleted still polls logs\pids\request.txt.
    # Two of them racing for that file means one answers with stale code, so any
    # supervisor not recorded in supervisor.pid has to go.
    $rootPattern = [regex]::Escape($ScriptRoot)
    $result = @()
    try {
        $procs = Get-CimInstance Win32_Process -ErrorAction Stop |
                 Where-Object { $_.Name -in @('powershell.exe', 'pwsh.exe') }
    } catch {
        return $result
    }
    foreach ($p in $procs) {
        if ($p.CommandLine -and
            $p.CommandLine -like '*service-supervisor.ps1*' -and
            $p.CommandLine -match $rootPattern) {
            $proc = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
            if ($proc) { $result += $proc }
        }
    }
    return $result
}

function Start-Supervisor {
    $supervisorId = Read-PidFile 'supervisor'
    if ($supervisorId -and (Get-Process -Id $supervisorId -ErrorAction SilentlyContinue)) {
        return $true
    }

    # Reap supervisors that lost their PID file before starting a new one.
    foreach ($orphan in (Get-OrphanSupervisors)) {
        try { & taskkill.exe /PID $orphan.Id /T /F 2>$null | Out-Null } catch { }
    }

    Clear-File $RequestFile
    Clear-File $ReplyFile

    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName         = (Get-Command powershell.exe).Source
    $psi.WorkingDirectory = $ScriptRoot
    $psi.UseShellExecute  = $false
    $psi.CreateNoWindow   = $true
    # The supervisor must outlive this launcher, so its output must not go to a
    # pipe owned by the launcher: that pipe dies with the launcher and takes the
    # whole service stack down with it. The supervisor writes its own log files,
    # so it needs no redirected streams at all.
    $psi.RedirectStandardOutput = $false
    $psi.RedirectStandardError  = $false
    $psi.Arguments = @(
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-File', "`"$Supervisor`"",
        '-ProjectRoot', "`"$ScriptRoot`"",
        '-SttSource', "`"$SttSource`""
    ) -join ' '

    try {
        $proc = [System.Diagnostics.Process]::Start($psi)
    } catch {
        Write-ErrMsg "Supervisor could not start: $($_.Exception.Message)"
        return $false
    }

    # Give the supervisor a moment to initialize, then confirm it responds.
    Start-Sleep -Milliseconds 900

    if (-not (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue)) {
        Write-ErrMsg 'Supervisor exited during startup.'
        Get-LastLog 'supervisor.err' | ForEach-Object { Write-Info $_ }
        return $false
    }

    $proc.Id | Set-Content -LiteralPath (Join-Path $PidDir 'supervisor.pid') -Encoding ascii

    return $true
}

# ---------------------------------------------------------------- Stop mode
if ($Stop) {
    Ensure-Dirs
    Write-Step 'Stopping AgriSmart Marketplace services'

    $supervisorId = Read-PidFile 'supervisor'
    if ($supervisorId -and (Get-Process -Id $supervisorId -ErrorAction SilentlyContinue)) {
        Send-Supervisor -Command 'STOP' -TimeoutSeconds 30 | Out-Null
        Start-Sleep -Milliseconds 500
    }

    Stop-Managed -Name 'proxy' -Label 'Reverse proxy (port 3000)' | Out-Null
    Stop-Managed -Name 'next'  -Label 'Next.js (port 3001)'        | Out-Null
    Stop-Managed -Name 'stt'   -Label 'Whisper STT (port 8001)'    | Out-Null
    Stop-Managed -Name 'supervisor' -Label 'Supervisor'            | Out-Null

    Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
    Clear-File $RequestFile
    Clear-File $ReplyFile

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
$publicReady = $false
$nextReady   = $false
$sttReady    = $false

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
    if (Test-HttpOk -Url "http://127.0.0.1:$NextPort/") {
        Write-Ok "Port $NextPort already in use (PID $($nextOwner.Id)) - reusing existing Next.js instance."
        $nextReady = $true
    } else {
        $failures += "Port $NextPort is occupied by PID $($nextOwner.Id) ($($nextOwner.ProcessName)) and does not answer HTTP. Close that process and retry."
    }
}

if ($sttOwner) {
    if (Test-HttpOk -Url "http://127.0.0.1:$SttPort/health") {
        Write-Ok "Port $SttPort already in use (PID $($sttOwner.Id)) - reusing existing Whisper service."
        $sttReady = $true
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

# ------------------------------------------------------ Launch the supervisor
if (-not (Start-Supervisor)) {
    exit 1
}

if (-not $sttReady) {
    Write-Step "Starting Whisper STT on $SttBind`:$SttPort"
    $null = Send-Supervisor -Command 'START-STT' -TimeoutSeconds 90
    $sttPid = Read-PidFile 'stt'
}

if (-not $nextReady -and -not $SkipNext) {
    Write-Step "Starting Next.js on $NextBind`:$NextPort"
    $null = Send-Supervisor -Command 'START-NEXT' -TimeoutSeconds 90
    $nextPid = Read-PidFile 'next'
}

# ---------------------------------------------------------------- Readiness
Write-Step 'Waiting for services to become ready'

if (-not $sttReady) {
    $ok = Wait-For -Label 'Whisper STT' -TimeoutSeconds 300 -Probe {
        Test-HttpOk -Url "http://127.0.0.1:$SttPort/health"
    }
    if (-not $ok) {
        Write-ErrMsg 'Whisper service did not answer /health. Last log lines:'
        Get-LastLog 'stt.out' | ForEach-Object { Write-Info $_ }
        Get-LastLog 'stt.err' | ForEach-Object { Write-Info $_ }
        Stop-Managed -Name 'supervisor' -Label 'Supervisor' | Out-Null
        exit 1
    }
    Write-Ok "Whisper /health OK (http://127.0.0.1:$SttPort/health)"
}

if (-not $nextReady -and -not $SkipNext) {
    $ok = Wait-For -Label 'Next.js' -TimeoutSeconds 300 -Probe {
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
        Stop-Managed -Name 'supervisor' -Label 'Supervisor' | Out-Null
        exit 1
    }
    Write-Ok "Next.js OK (http://127.0.0.1:$NextPort/)"
}

# ----------------------------------------------------------- Reverse proxy
if (-not $SkipProxy -and -not $publicReady) {
    Write-Step "Starting reverse proxy on port $PublicPort"

    # The project path contains a space, so the log path must be quoted or Caddy
    # reads "smart agricutural marketplace" as three separate tokens and rejects
    # the whole configuration.
    $caddyLogPath = (Join-Path $LogDir 'caddy.log') -replace '\\', '/'

    $caddyfileContent = @"
{
	admin off
	auto_https off
	log {
		output file ``$caddyLogPath``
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

    # Redirect stderr to stdout temporarily: caddy writes a formatting notice to
    # stderr, and with $ErrorActionPreference = 'Stop' a redirected native
    # command's stderr would become a terminating error and abort the script.
    $adaptOut = & { $ErrorActionPreference = 'Continue'; & $caddyExe adapt --config $CaddyConfig 2>&1 }
    if ($LASTEXITCODE -ne 0) {
        Write-ErrMsg 'Caddy rejected the generated configuration:'
        $adaptOut | ForEach-Object { Write-Info $_ }
        Stop-Managed -Name 'supervisor' -Label 'Supervisor' | Out-Null
        exit 1
    }
    # "caddy adapt" writes the JSON to stdout and any formatting notice to
    # stderr, so keep only the JSON line.
    ($adaptOut | Where-Object { $_.ToString().TrimStart().StartsWith('{') }) |
        Set-Content -LiteralPath (Join-Path $ProxyDir 'Caddyfile.json') -Encoding utf8

    $null = Send-Supervisor -Command 'START-PROXY' -TimeoutSeconds 90
    $proxyPid = Read-PidFile 'proxy'

    $ok = Wait-For -Label 'Reverse proxy' -TimeoutSeconds 90 -Probe {
        Test-HttpOk -Url "http://localhost:$PublicPort/"
    }
    if (-not $ok) {
        Write-ErrMsg 'Reverse proxy did not answer on port 3000. Last log lines:'
        Get-LastLog 'proxy.out' | ForEach-Object { Write-Info $_ }
        Get-LastLog 'proxy.err' | ForEach-Object { Write-Info $_ }
        Stop-Managed -Name 'supervisor' -Label 'Supervisor' | Out-Null
        exit 1
    }
    Write-Ok "Reverse proxy OK (http://localhost:$PublicPort/)"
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

# WebSocket handshake through the proxy: proves the browser can reach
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

# Keep running until the user presses Ctrl+C or closes the window. Closing the
# window kills this process, and the supervisor goes with it.
$supervisorId = Read-PidFile 'supervisor'

try {
    while ($true) {
        if (-not (Get-Process -Id $supervisorId -ErrorAction SilentlyContinue)) {
            Write-Warn2 'Supervisor stopped.'
            break
        }
        Start-Sleep -Milliseconds 500
    }
} finally {
    Stop-Managed -Name 'supervisor' -Label 'Supervisor' | Out-Null
}

exit 0