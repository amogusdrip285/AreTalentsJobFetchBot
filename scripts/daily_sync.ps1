param()

$ErrorActionPreference = "Continue"
$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir
New-Item -ItemType Directory -Force -Path "data" | Out-Null

$LogFile = Join-Path $ProjectDir "data\sync.log"
$NodeExe = (Get-Command node -ErrorAction Stop).Source

$LockName = "Global\AreTalentsDailySyncLock"
$Mutex = New-Object System.Threading.Mutex($false, $LockName)
$Acquired = $false

function Write-Log([string]$Message) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $LogFile -Value "[$ts] $Message" -Encoding UTF8
}

try {
    $Acquired = $Mutex.WaitOne(0)
    if (-not $Acquired) {
        Write-Log "Another daily_sync instance is already running. Exiting."
        exit 0
    }

    Write-Log "Starting daily job sync from AniDay to AreTalents..."

    & $NodeExe "src\cli.js" *>> $LogFile
    & $NodeExe "src\pushCli.js" "--publish" "--bump-when-empty" "2" *>> $LogFile

    Write-Log "Finished daily job sync."
} finally {
    if ($Acquired) {
        $Mutex.ReleaseMutex() | Out-Null
    }
    $Mutex.Dispose()
}
