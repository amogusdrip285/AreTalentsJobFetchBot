#!/usr/bin/env bash
set -e

DIR="/home/daica/projects/AreTalentsJobFetchBot"
cd "$DIR"
mkdir -p data

LOCK_FILE="/tmp/are_talents_auto_post.lock"

(
  if ! flock -n 200; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Another auto_post instance is already running. Exiting." >> data/threads_cron.log
    exit 0
  fi

  # Ensure Node, ADB, Windows PowerShell and system binaries are in PATH
  export PATH="/home/daica/.nvm/versions/node/v22.23.3/bin:/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0:/mnt/c/WINDOWS/system32:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"

  DEVICE="${ADB_DEVICE:-192.168.1.251:5555}"

  # Optional brief sub-minute jitter (5-30 seconds)
  if [ "$1" != "--no-jitter" ]; then
    QUICK_JITTER=$((RANDOM % 26 + 5))
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting post job (sub-minute jitter ${QUICK_JITTER}s)..." >> data/threads_cron.log
    sleep "${QUICK_JITTER}"
  else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting post job immediately (no jitter)..." >> data/threads_cron.log
  fi

  # Close fd 200 explicitly so adb server daemon never inherits the lock!
  adb connect "$DEVICE" 200>&- || true

  # 1. Post next available job to Threads with image card
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Posting next job to Threads..." >> data/threads_cron.log
  node src/threadsCli.js --limit 1 --device "$DEVICE" 200>&- >> data/threads_cron.log 2>&1 || true

  # Brief cooldown between apps
  sleep 15

  # 2. Post next available job to Facebook with image card
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Posting next job to Facebook..." >> data/threads_cron.log
  node src/facebookCli.js --limit 1 --device "$DEVICE" 200>&- >> data/threads_cron.log 2>&1 || true

  echo "[$(date '+%Y-%m-%d %H:%M:%S')] Finished auto_post run for Threads & Facebook." >> data/threads_cron.log

) 200>"$LOCK_FILE"
