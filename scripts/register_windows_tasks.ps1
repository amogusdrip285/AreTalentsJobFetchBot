# PowerShell script to register scheduled tasks in Windows Task Scheduler
# for AreTalents Job Fetch Bot (native Windows, no WSL2)

$ProjectDir = Split-Path -Parent $PSScriptRoot
$PowerShellExe = "powershell.exe"
$DailySyncScript = Join-Path $ProjectDir "scripts\daily_sync.ps1"
$AutoPostScript = Join-Path $ProjectDir "scripts\auto_post.ps1"

$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -WakeToRun `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 20) `
    -MultipleInstances IgnoreNew

# 1. Daily Sync Task (3 times daily with RandomDelay to keep AniDay API traffic very low and natural)
$SyncAction = New-ScheduledTaskAction `
    -Execute $PowerShellExe `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$DailySyncScript`"" `
    -WorkingDirectory $ProjectDir

$SyncDelay = New-TimeSpan -Minutes 15
$SyncTriggers = @(
    (New-ScheduledTaskTrigger -Daily -At "07:30" -RandomDelay $SyncDelay),
    (New-ScheduledTaskTrigger -Daily -At "12:30" -RandomDelay $SyncDelay),
    (New-ScheduledTaskTrigger -Daily -At "17:30" -RandomDelay $SyncDelay)
)

Register-ScheduledTask `
    -TaskName "AreTalents_DailySync" `
    -Action $SyncAction `
    -Trigger $SyncTriggers `
    -Settings $Settings `
    -Description "Fetches new jobs from AniDay incrementally and publishes to AreTalents 3 times daily" `
    -Force

Write-Host "Registered AreTalents_DailySync successfully."

# 2. Auto Post Task (4 natural windows daily, randomized by Windows Task Scheduler RandomDelay up to 45 mins):
#    Morning:   Base 08:00 + RandomDelay 45m -> fires randomly between 08:00 and 08:45
#    Noon:      Base 11:30 + RandomDelay 45m -> fires randomly between 11:30 and 12:15
#    Afternoon: Base 17:15 + RandomDelay 45m -> fires randomly between 17:15 and 18:00
#    Evening:   Base 20:30 + RandomDelay 45m -> fires randomly between 20:30 and 21:15
$PostAction = New-ScheduledTaskAction `
    -Execute $PowerShellExe `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$AutoPostScript`"" `
    -WorkingDirectory $ProjectDir

$Delay = New-TimeSpan -Minutes 45
$PostTriggers = @(
    (New-ScheduledTaskTrigger -Daily -At "08:00" -RandomDelay $Delay),
    (New-ScheduledTaskTrigger -Daily -At "11:30" -RandomDelay $Delay),
    (New-ScheduledTaskTrigger -Daily -At "17:15" -RandomDelay $Delay),
    (New-ScheduledTaskTrigger -Daily -At "20:30" -RandomDelay $Delay)
)

Register-ScheduledTask `
    -TaskName "AreTalents_AutoPost" `
    -Action $PostAction `
    -Trigger $PostTriggers `
    -Settings $Settings `
    -Description "Posts published jobs to Threads and Facebook 4 times daily with native natural random delay" `
    -Force

Write-Host "Registered AreTalents_AutoPost successfully."
