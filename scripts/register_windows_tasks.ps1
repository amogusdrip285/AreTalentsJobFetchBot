# PowerShell script to register scheduled tasks in Windows Task Scheduler
# for AreTalents Job Fetch Bot with native Windows RandomDelay

$WslDistro = "Ubuntu-22.04"
$WslUser = "daica"
$ProjectDir = "/home/daica/projects/AreTalentsJobFetchBot"

$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -WakeToRun `
    -ExecutionTimeLimit (New-TimeSpan -Minutes 20) `
    -MultipleInstances IgnoreNew

# 1. Daily Sync Task (at 07:30)
$SyncAction = New-ScheduledTaskAction `
    -Execute "wsl.exe" `
    -Argument "-d $WslDistro -u $WslUser -- bash -ic `"$ProjectDir/scripts/daily_sync.sh`""

$SyncTrigger = New-ScheduledTaskTrigger -Daily -At "07:30"

Register-ScheduledTask `
    -TaskName "AreTalents_DailySync" `
    -Action $SyncAction `
    -Trigger $SyncTrigger `
    -Settings $Settings `
    -Description "Fetches jobs from AniDay and publishes to AreTalents daily at 07:30" `
    -Force

Write-Host "Registered AreTalents_DailySync successfully."

# 2. Auto Post Task (4 natural windows daily, randomized by Windows Task Scheduler RandomDelay up to 45 mins):
#    Morning:   Base 08:00 + RandomDelay 45m -> fires randomly between 08:00 and 08:45
#    Noon:      Base 11:30 + RandomDelay 45m -> fires randomly between 11:30 and 12:15
#    Afternoon: Base 17:15 + RandomDelay 45m -> fires randomly between 17:15 and 18:00
#    Evening:   Base 20:30 + RandomDelay 45m -> fires randomly between 20:30 and 21:15
$PostAction = New-ScheduledTaskAction `
    -Execute "wsl.exe" `
    -Argument "-d $WslDistro -u $WslUser -- bash -ic `"$ProjectDir/scripts/auto_post.sh`""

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
