# Antigravity Auto-Deploy Runbook — AreTalentsJobFetchBot

> **Instructions for Antigravity on the new machine:**
> Read this entire file and execute every phase in order to set up **AreTalentsJobFetchBot** for full unattended automation on this machine.
> - Work inside **WSL2 Bash** (Ubuntu / Linux) when running project commands, Node.js, and `adb`.
> - **Do not skip verification steps.** Confirm each phase succeeds before moving to the next.
> - **Stop and ask the user** ONLY when you need:
>   1. Missing credentials for `.env` (or whether they copied `.env` & `data/` from the old machine),
>   2. Physical confirmation on the Android phone (ADB RSA prompt / logging into Threads or Facebook if needed),
>   3. Elevation (Administrator PowerShell) if Task Scheduler registration requires UAC approval.

---

## Target Architecture

- **Repo:** `https://github.com/amogusdrip285/AreTalentsJobFetchBot.git` (branch `main`)
- **Runtime:** Windows 10/11 + **WSL2** + **Node.js >= 22** + **ADB** (`android-tools-adb`)
  - Image job cards (`src/jobCard.js`) are rendered via Windows PowerShell (`System.Drawing`) called from WSL2 through `wslpath`.
- **Automation flows:**
  1. **Daily Sync (`scripts/daily_sync.sh`):** Fetches new jobs from AniDay (`src/cli.js`) and pushes + publishes them to AreTalents (`src/pushCli.js --publish`) at `07:30` daily.
  2. **Auto Post (`scripts/auto_post.sh`):** Connects to the Android phone over Wi-Fi ADB and posts 1 job to **Threads** (`src/threadsCli.js`) and 1 job to **Facebook** (`src/facebookCli.js`) 4 times daily (`08:00`, `11:30`, `17:15`, `20:30` with random jitter/delay). Recycles older active jobs after `--cycle-days` (default `5`) when all jobs have been posted.

---

## Phase 1 — Inspect New Machine & Install Prerequisites

Run in WSL2 (first detect which WSL distro is available via `wsl -l -q` on Windows if needed):

1. Record the new machine's exact values:
   - `WSL_DISTRO` (e.g., `Ubuntu-22.04` or `Ubuntu`)
   - `WSL_USER` (`whoami`)
   - `NODE_BIN_DIR` (`dirname "$(which node)"`) — verify `node -v` is **`>= v22.0.0`**.
   - Check Windows PowerShell is reachable from WSL2:
     ```bash
     ls /mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe
     which wslpath
     ```
2. Install missing tools inside WSL2:
   - If **Node.js >= 22** is missing, install via `nvm` (v22 LTS) or NodeSource.
   - If **`adb`** is missing (`which adb`), install it:
     ```bash
     sudo apt update && sudo apt install -y adb
     ```
   - Ensure `flock` (`util-linux`) and `git` are installed.
3. Clone the repository (if not already present) and install dependencies:
   ```bash
   mkdir -p ~/projects && cd ~/projects
   git clone https://github.com/amogusdrip285/AreTalentsJobFetchBot.git
   cd AreTalentsJobFetchBot
   npm ci
   chmod +x scripts/auto_post.sh scripts/daily_sync.sh
   ```
   Record `PROJECT_DIR="$(pwd)"`.

---

## Phase 2 — Configure `.env` & Migrate `data/`

1. **Check `.env`:**
   - If `.env` already exists in `$PROJECT_DIR`, verify all required keys are populated (never print secret values in chat!).
   - If `.env` does **not** exist, copy `.env.example` to `.env` and ask the user whether they copied `.env` from the old machine or want to provide the values now:
     - `ANIDAY_EMAIL`, `ANIDAY_PASSWORD`
     - `ARETALENTS_EMAIL`, `ARETALENTS_PASSWORD`
     - `ARETALENTS_BASE_URL=https://www.aretalents.com` *(keep `www`)*
     - `ARETALENTS_API_KEY`, `ARETALENTS_API_KEY_EXPIRES_AT` *(copy from old `.env`, OR leave empty and run `npm run setup` to create a fresh API key)*
     - **Threads (ADB mode — default for `auto_post.sh`):**
       - `THREADS_ACCOUNT` (e.g. `lttrbbt`)
       - `THREADS_PASSWORD`
       - `THREADS_ADB_DEVICE` (e.g. `<PHONE_IP>:5555`)
       - *(Keep `THREADS_USERNAME` empty if using Android ADB mode; only set `THREADS_USERNAME` if intentionally switching Threads to Chrome browser mode via `src/threadsWeb.js`.)*
     - **Facebook (ADB mode):**
       - `FACEBOOK_ACCOUNT` (default `facebook` — determines ledger filename `data/facebook/posted-<account>.json`)
       - `FACEBOOK_ADB_DEVICE` (same `<PHONE_IP>:5555`)
       - Optional: `FACEBOOK_EMAIL`, `FACEBOOK_PASSWORD` (for auto-relogin if Facebook signs out on the phone)
     - `ADB_PATH=` (leave blank if `adb` is on PATH)

2. **Check `data/` migration (CRITICAL to prevent duplicate posts!):**
   - Ask the user if they copied the `data/` folder from the old machine:
     - `data/jobs.json`, `data/pushed.json`, `data/published.json`
     - `data/threadsPosted.json`
     - `data/facebook/posted-facebook.json`
   - If starting fresh without old `data/`, run the initial sync once after `.env` is ready:
     ```bash
     node src/cli.js
     node src/pushCli.js --publish
     ```
   - Verify `data/jobs.json` and `data/published.json` exist and contain published jobs.

---

## Phase 3 — Update Machine-Specific Paths & IP in `scripts/`

Inspect and update the hardcoded values in these 3 files to match the new machine (`PROJECT_DIR`, `NODE_BIN_DIR`, `WSL_DISTRO`, `WSL_USER`, and phone `DEVICE` IP):

1. **`scripts/daily_sync.sh`:**
   - Update `DIR="..."` to `$PROJECT_DIR`.
   - Update `export PATH="..."` so `$NODE_BIN_DIR` and `/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0` are included.
2. **`scripts/auto_post.sh`:**
   - Update `DIR="..."` to `$PROJECT_DIR`.
   - Update `export PATH="..."` so `$NODE_BIN_DIR` and `/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0` are included.
   - Update `DEVICE="${ADB_DEVICE:-<PHONE_IP>:5555}"` (or load `THREADS_ADB_DEVICE` / `FACEBOOK_ADB_DEVICE` from `.env`).
3. **`scripts/register_windows_tasks.ps1`:**
   - Update `$WslDistro`, `$WslUser`, and `$ProjectDir`.

*(Verify line endings on `.sh` files remain LF, not CRLF: `file scripts/*.sh`.)*

---

## Phase 4 — Connect Android Phone Over Wi-Fi ADB

1. Ensure the Android phone is on the **same Wi-Fi network** as this PC (recommend reserving a static DHCP IP for the phone on the router).
2. Connect via ADB from WSL2:
   ```bash
   adb connect <PHONE_IP>:5555
   adb devices
   ```
   - Expected output: `<PHONE_IP>:5555   device`
   - If `unauthorized`: ask the user to unlock the phone and tap **Always allow from this computer** on the USB debugging RSA dialog, then re-check `adb devices`.
   - If connection refused: ask the user to plug in USB once and run `adb tcpip 5555`, or enable ADB over Wi-Fi / Wireless Debugging on the phone.
3. Verify phone requirements:
   - **Screen lock:** None or Swipe (no PIN/pattern, because `wakeAndUnlock` uses `wm dismiss-keyguard`).
   - **Chrome** installed (used by `src/facebookBot.js` to copy Vietnamese post text into clipboard).
   - **Threads (`com.instagram.barcelona`)** signed in to `THREADS_ACCOUNT`.
   - **Facebook (`com.facebook.katana`)** signed in.
   - *(Warning: if Threads is logged out and you attempt automated login, verify credentials carefully and attempt at most ONCE — repeated failed logins trigger Meta temporary lockouts.)*

---

## Phase 5 — Test Everything End-to-End

Run these checks in order inside `$PROJECT_DIR`:

1. **Unit tests:**
   ```bash
   npm test
   ```
   Expect **0 failures** (Chrome browser integration tests in `test/threadsWeb.browser.test.js` automatically skip on WSL if Linux Chrome is absent).
2. **Dry-run card rendering & job selection (no phone interaction):**
   ```bash
   node src/threadsCli.js --limit 1 --dry-run
   node src/facebookCli.js --limit 1 --dry-run
   ```
   Confirm PNG cards are generated in `data/threads/cards/` and `data/facebook/cards/` without PowerShell/wslpath errors.
3. **Live smoke test (1 post to Threads + 1 post to Facebook):**
   Run under `flock` to avoid collisions:
   ```bash
   ./scripts/auto_post.sh --no-jitter
   ```
   - Note: Threads `restoreLineBreaks` over Wi-Fi ADB takes ~2–3 minutes; wait patiently until it finishes.
   - Check `tail -n 30 data/threads_cron.log` and confirm BOTH Threads and Facebook report `posted` + `Done.`.

---

## Phase 6 — Register Automatic Schedule (Choose ONE Only!)

> **IMPORTANT:** Register **EITHER** Windows Task Scheduler **OR** WSL2 `cron` — **NEVER BOTH**, or jobs will double-trigger!

### Option A — Windows Task Scheduler (Recommended on Windows + WSL2)
Wakes the PC if sleeping and adds native Windows `RandomDelay` (up to 45 min) for natural posting times.

1. Run in PowerShell (as Administrator if required):
   ```powershell
   powershell -ExecutionPolicy Bypass -File \\wsl.localhost\<WSL_DISTRO>\<PROJECT_DIR_NO_LEADING_SLASH>\scripts\register_windows_tasks.ps1
   ```
2. Verify both tasks exist and are `Ready`:
   ```powershell
   Get-ScheduledTask -TaskName "AreTalents_*" | Format-Table TaskName, State
   ```
3. Verify WSL2 `crontab -l` does **not** also contain duplicate `daily_sync.sh` / `auto_post.sh` entries.

### Option B — WSL2 `cron` (Alternative)
Only use if Windows Task Scheduler cannot be used (note: WSL2 must remain running for cron to fire):
```bash
sudo service cron status || sudo service cron start
```
Add to `crontab -e`:
```cron
30 7 * * * <PROJECT_DIR>/scripts/daily_sync.sh >> <PROJECT_DIR>/data/sync.log 2>&1
0 8 * * * <PROJECT_DIR>/scripts/auto_post.sh >> <PROJECT_DIR>/data/threads_cron.log 2>&1
30 11 * * * <PROJECT_DIR>/scripts/auto_post.sh >> <PROJECT_DIR>/data/threads_cron.log 2>&1
15 17 * * * <PROJECT_DIR>/scripts/auto_post.sh >> <PROJECT_DIR>/data/threads_cron.log 2>&1
30 20 * * * <PROJECT_DIR>/scripts/auto_post.sh >> <PROJECT_DIR>/data/threads_cron.log 2>&1
```

---

## Phase 7 — Final Handover Report

Once all phases succeed, summarize for the user:
- WSL2 distro, user, Node.js version, ADB version, and project path.
- `.env` and `data/` status (migrated vs fresh bootstrap).
- ADB phone connection status (`<IP>:5555`).
- `npm test` result + live test post IDs/titles for both Threads and Facebook.
- Active scheduler (`AreTalents_DailySync` + `AreTalents_AutoPost` in Windows Task Scheduler, or WSL2 cron) and where to check logs (`data/sync.log` and `data/threads_cron.log`).
