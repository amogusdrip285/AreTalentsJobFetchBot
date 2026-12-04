param(
    [switch]$NoJitter
)

$ErrorActionPreference = "Continue"
$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir
New-Item -ItemType Directory -Force -Path "data" | Out-Null

$LogFile = Join-Path $ProjectDir "data\threads_cron.log"
$NodeExe = (Get-Command node -ErrorAction Stop).Source

function Get-EnvValue([string]$Key, [string]$DefaultValue = "") {
    $envPath = Join-Path $ProjectDir ".env"
    if (Test-Path $envPath) {
        foreach ($line in Get-Content $envPath) {
            if ($line -match "^\s*${Key}\s*=\s*(.*)$") {
                return $Matches[1].Trim().Trim('"').Trim("'")
            }
        }
    }
    return $DefaultValue
}

$AdbExe = Get-EnvValue "ADB_PATH" ""
if ([string]::IsNullOrWhiteSpace($AdbExe)) {
    $cmd = Get-Command adb -ErrorAction SilentlyContinue
    if ($cmd) { $AdbExe = $cmd.Source } else { $AdbExe = "C:\platform-tools\adb.exe" }
}

$Device = $env:ADB_DEVICE
if ([string]::IsNullOrWhiteSpace($Device)) {
    $Device = Get-EnvValue "THREADS_ADB_DEVICE" "192.168.1.251:5555"
}

$LockName = "Global\AreTalentsAutoPostLock"
$Mutex = New-Object System.Threading.Mutex($false, $LockName)
$Acquired = $false

function Write-Log([string]$Message) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $LogFile -Value "[$ts] $Message" -Encoding UTF8
}

try {
    $Acquired = $Mutex.WaitOne(0)
    if (-not $Acquired) {
        Write-Log "Another auto_post instance is already running. Exiting."
        exit 0
    }

    if (-not $NoJitter) {
        $QuickJitter = Get-Random -Minimum 5 -Maximum 31
        Write-Log "Starting post job (sub-minute jitter ${QuickJitter}s)..."
        Start-Sleep -Seconds $QuickJitter
    } else {
        Write-Log "Starting post job immediately (no jitter)..."
    }

    if (Test-Path $AdbExe) {
        & $AdbExe connect $Device *>> $LogFile
    }

    Write-Log "Posting next job to Threads..."
    & $NodeExe "src\threadsCli.js" "--limit" "1" "--device" $Device *>> $LogFile

    Start-Sleep -Seconds 15

    Write-Log "Posting next job to Facebook..."
    & $NodeExe "src\facebookCli.js" "--limit" "1" "--device" $Device *>> $LogFile

    Write-Log "Finished auto_post run for Threads & Facebook."
} finally {
    if ($Acquired) {
        $Mutex.ReleaseMutex() | Out-Null
    }
    $Mutex.Dispose()
}
