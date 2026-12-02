#!/usr/bin/env node
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { connectDevice, createAdb, discoverDevices, sleep } from "./adbDevice.js";
import { assertFlagsArrived, intAtLeast, loadEnv, print, runMain, writeJsonFile } from "./cliSupport.js";
import { renderCards } from "./jobCard.js";
import { postToThreads } from "./threadsBot.js";
import { buildCardSpec, buildPostText } from "./threadsPost.js";

const accountFile = (dir, kind, username) => `${dir}/${kind}-${username.toLowerCase().replace(/[^a-z0-9._]/g, "_")}.json`;

const dataPath = (name) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));
const JOBS_PATH = dataPath("jobs.json");
const PUBLISHED_PATH = dataPath("published.json");
const ADB_LEDGER_PATH = dataPath("threadsPosted.json");
const OUT_DIR = dataPath("threads");
const COMPOSE_DIR = `${OUT_DIR}/compose`;
// One ledger per account in browser mode, so a new account posts every job again.
const webLedgerPath = (username) => accountFile(OUT_DIR, "posted", username);
const MINUTE_MS = 60_000;
const BROWSERS = ["chrome", "msedge"];

const FLAGS = [
  "dry-run", "compose-only", "id", "limit", "device", "account",
  "headed", "browser", "min-gap", "max-gap", "no-image", "cycle-days",
];

const USAGE = `Usage: node src/threadsCli.js [options]

Posts every job that is live on AreTalents to Threads, one post per job.
Supports both Chrome browser mode (THREADS_USERNAME + THREADS_PASSWORD in .env) and
Android ADB mode (--device / --account, or THREADS_ACCOUNT + THREADS_ADB_DEVICE in .env).

  --dry-run          Write the posts and images to data/threads/ only; doesn't open Threads
  --compose-only     Fill in each post, but don't post it (saves screenshots in browser mode)
  --id <aniday id>   Only this job (repeatable)
  --limit <n>        Post at most n jobs this run
  --device <ip:port> Use Android ADB mode with this phone (default: THREADS_ADB_DEVICE or scan)
  --account <handle> Use Android ADB mode with this Threads account (default: THREADS_ACCOUNT)
  --headed           Show the browser window, to finish a login check by hand (browser mode)
  --browser <name>   ${BROWSERS.join(" or ")}, as installed on this computer (default: chrome)
  --min-gap <min>    Shortest pause between posts in minutes (default: 4)
  --max-gap <min>    Longest pause between posts in minutes (default: 9)
  --no-image         Post text only, without the image card
  --cycle-days <n>   Recycle posted jobs older than n days when none are new (default: 5)
  --help             Show this message
`;

const readOptions = () => {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      "compose-only": { type: "boolean", default: false },
      id: { type: "string", multiple: true, default: [] },
      limit: { type: "string" },
      device: { type: "string" },
      account: { type: "string" },
      headed: { type: "boolean", default: false },
      browser: { type: "string", default: "chrome" },
      "min-gap": { type: "string", default: "4" },
      "max-gap": { type: "string", default: "9" },
      "no-image": { type: "boolean", default: false },
      "cycle-days": { type: "string", default: "5" },
      help: { type: "boolean", default: false },
    },
  });
  if (!BROWSERS.includes(values.browser)) throw new Error(`--browser must be one of ${BROWSERS.join(", ")}`);
  const minGap = intAtLeast(values["min-gap"], "min-gap", 1);
  const maxGap = intAtLeast(values["max-gap"], "max-gap", minGap);
  const cycleDays = values["cycle-days"] ? intAtLeast(values["cycle-days"], "cycle-days", 1) : 5;
  const device = values.device ?? (process.env.THREADS_ADB_DEVICE?.trim() || undefined);
  const account = values.account ?? (process.env.THREADS_ACCOUNT?.trim().replace(/^@/, "") || undefined);
  const username = process.env.THREADS_USERNAME?.trim().replace(/^@/, "") || undefined;
  const useAdb = Boolean(values.device || values.account || (!username && (account || device)));
  return {
    help: values.help,
    dryRun: values["dry-run"],
    composeOnly: values["compose-only"],
    ids: values.id,
    limit: values.limit === undefined ? Infinity : intAtLeast(values.limit, "limit", 1),
    useAdb,
    device,
    account,
    headed: values.headed,
    browser: values.browser,
    username,
    password: process.env.THREADS_PASSWORD || undefined,
    gapMs: [minGap * MINUTE_MS, maxGap * MINUTE_MS],
    withImage: !values["no-image"],
    cycleDays,
  };
};

const readJson = async (path, fallback) => (existsSync(path) ? JSON.parse(await readFile(path, "utf8")) : fallback);

/** Jobs that are live on AreTalents and not yet on Threads, newest AniDay id first.
 * If all published jobs have already been posted, recycles active jobs posted more than cycleDays ago. */
const selectJobs = (jobs, published, ledger, { ids, limit, cycleDays = 5 }) => {
  const unposted = jobs
    .filter((job) => published[job.id]?.url && !ledger[job.id])
    .filter((job) => !ids.length || ids.includes(String(job.id)))
    .sort((a, b) => b.id - a.id);

  if (unposted.length > 0) return unposted.slice(0, limit);

  if (cycleDays && cycleDays > 0) {
    const cutoff = Date.now() - cycleDays * 24 * 60 * 60 * 1000;
    const cyclable = jobs
      .filter((job) => published[job.id]?.url && ledger[job.id]?.postedAt)
      .filter((job) => new Date(ledger[job.id].postedAt).getTime() < cutoff)
      .filter((job) => !ids.length || ids.includes(String(job.id)))
      .sort((a, b) => new Date(ledger[a.id].postedAt).getTime() - new Date(ledger[b.id].postedAt).getTime());
    return cyclable.slice(0, limit);
  }

  return [];
};

const resolveDevice = async (device) => {
  if (device) return device;
  print("Looking for a phone with ADB over Wi-Fi on the local network...");
  const found = await discoverDevices();
  if (found.length !== 1) {
    throw new Error(found.length
      ? `Found several phones (${found.join(", ")}). Choose one with --device or THREADS_ADB_DEVICE.`
      : "No phone with ADB over Wi-Fi found. Switch it on, or pass --device <ip:port>.");
  }
  return found[0];
};

const writePreview = async (posts) => {
  await mkdir(OUT_DIR, { recursive: true });
  const body = posts.map(({ job, text, imagePath }) => [
    `## ${job.id} · ${job.title}`, "", "```text", text, "```", "", imagePath ? `![card](${imagePath})` : "", "",
  ].join("\n"));
  const path = `${OUT_DIR}/posts.md`;
  await writeFile(path, `# Threads posts preview\n\n${body.join("\n")}`);
  return path;
};

const randomGap = ([min, max]) => min + Math.floor(Math.random() * (max - min + 1));

const runPosts = async (poster, posts, ledger, ledgerFile, options) => {
  let current = ledger;
  for (const [index, { job, text, imagePath, url }] of posts.entries()) {
    const label = `${job.id}  ${job.title}`;
    try {
      const outcome = await poster({
        job,
        text,
        imagePath,
        submit: !options.composeOnly,
        screenshotPath: `${COMPOSE_DIR}/job-${job.id}.png`,
      });
      print(`${outcome.padEnd(10)} ${label}`);
      if (outcome === "posted") {
        current = { ...current, [job.id]: { postedAt: new Date().toISOString(), url } };
        await writeJsonFile(ledgerFile, current);
      }
    } catch (error) {
      // If Post was clicked/tapped but the composer didn't close in time, the post may be live,
      // so the batch stops for a person to check rather than risk a duplicate.
      throw new Error(`failed     ${label}: ${error.message}\nStopped. Check the Threads profile, then run again to continue.`);
    }
    const isLast = index === posts.length - 1;
    if (!isLast && !options.composeOnly) {
      const gap = randomGap(options.gapMs);
      print(`           next post in ${(gap / MINUTE_MS).toFixed(1)} min`);
      await sleep(gap);
    }
  }
};

const main = async () => {
  assertFlagsArrived(FLAGS, "src/threadsCli.js");
  loadEnv();
  const options = readOptions();
  if (options.help) return print(USAGE);

  if (options.useAdb) {
    if (!options.dryRun && !options.account) {
      throw new Error("Set THREADS_ACCOUNT in .env or pass --account <handle> for ADB mode");
    }
  } else if (!options.dryRun && !options.username) {
    throw new Error("Set THREADS_USERNAME and THREADS_PASSWORD in .env (or THREADS_ACCOUNT for ADB mode)");
  }

  const { jobs } = await readJson(JOBS_PATH, { jobs: [] });
  const published = await readJson(PUBLISHED_PATH, {});
  const handle = options.useAdb ? (options.account ?? "") : (options.username ?? "");
  const ledgerFile = options.useAdb ? ADB_LEDGER_PATH : (options.username ? webLedgerPath(options.username) : null);
  const ledger = ledgerFile ? await readJson(ledgerFile, {}) : {};
  const selected = selectJobs(jobs, published, ledger, options);
  if (!selected.length) {
    return print(handle
      ? `Nothing to post: ${handle} has already posted every published job.`
      : "Nothing to post: every published job is already posted.");
  }

  const images = options.withImage
    ? await renderCards(selected.map(buildCardSpec), `${OUT_DIR}/cards`, handle)
    : {};
  const posts = selected.map((job) => ({
    job,
    url: published[job.id].url,
    text: buildPostText(job, published[job.id].url),
    imagePath: images[job.id],
  }));
  print(`${posts.length} job(s) to post.`);

  if (options.dryRun) return print(`Preview written to ${await writePreview(posts)}`);

  if (options.useAdb) {
    const serial = await resolveDevice(options.device);
    const adbBin = process.env.ADB_PATH || undefined;
    await connectDevice(serial, adbBin);
    const adb = createAdb({ serial, adbPath: adbBin });
    await runPosts(
      ({ text, imagePath, submit }) => postToThreads(adb, { text, imagePath, account: options.account, submit }),
      posts,
      ledger,
      ADB_LEDGER_PATH,
      options,
    );
    return print("Done.");
  }

  if (options.composeOnly) await mkdir(COMPOSE_DIR, { recursive: true });
  const { openThreads } = await import("./threadsWeb.js");
  print(`Opening Threads as ${options.username}...`);
  const threads = await openThreads({
    username: options.username,
    password: options.password,
    sessionFile: accountFile(OUT_DIR, "session", options.username),
    headed: options.headed,
    channel: options.browser,
  });
  try {
    await runPosts(
      ({ text, imagePath, submit, screenshotPath }) => threads.post({ text, imagePath, submit, screenshotPath }),
      posts,
      ledger,
      ledgerFile,
      options,
    );
  } finally {
    await threads.close();
  }
  return print("Done.");
};

runMain(main);
