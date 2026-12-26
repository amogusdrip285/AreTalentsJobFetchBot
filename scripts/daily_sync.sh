#!/usr/bin/env bash
set -e

DIR="/home/daica/projects/AreTalentsJobFetchBot"
cd "$DIR"
mkdir -p data

LOCK_FILE="/tmp/are_talents_daily_sync.lock"

(
  if ! flock -n 200; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Another daily_sync instance is already running. Exiting." >> data/sync.log
    exit 0
  fi

  # Ensure Node, ADB, Windows PowerShell and system binaries are in PATH
  export PATH="/home/daica/.nvm/versions/node/v22.23.3/bin:/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0:/mnt/c/WINDOWS/system32:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"

  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting daily job sync from AniDay to AreTalents..." >> data/sync.log

  # 1. Fetch new jobs from AniDay
  node src/cli.js 200>&- >> data/sync.log 2>&1

  # 2. Push & Publish to AreTalents (bump 2 oldest jobs when none are new)
  node src/pushCli.js --publish --bump-when-empty 2 200>&- >> data/sync.log 2>&1

  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Finished daily job sync." >> data/sync.log

) 200>"$LOCK_FILE"
