import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./render/jobCard.ps1", import.meta.url));
const RENDER_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Renders a PNG card per spec with Windows' built-in System.Drawing, so there is nothing
 * to install. Specs come from buildCardSpec.
 * @param {ReturnType<typeof import("./threadsPost.js").buildCardSpec>[]} specs
 * @param {string} outDir
 * @param {string} [handle] Threads username printed at the bottom of the card
 * @returns {Promise<Record<string, string>>} PNG path by job id
 */
export async function renderCards(specs, outDir, handle = "") {
  await mkdir(outDir, { recursive: true });
  const specPath = join(outDir, "cards.json");
  await writeFile(specPath, JSON.stringify(specs));

  let scriptWin = SCRIPT;
  let specWin = specPath;
  let outDirWin = outDir;

  let powershellBin = "powershell.exe";
  if (process.platform !== "win32") {
    try {
      scriptWin = (await run("wslpath", ["-w", SCRIPT])).stdout.trim();
      specWin = (await run("wslpath", ["-w", specPath])).stdout.trim();
      outDirWin = (await run("wslpath", ["-w", outDir])).stdout.trim();
    } catch {
      throw new Error("Image cards are rendered with Windows PowerShell; use --no-image on other systems");
    }

    const candidates = [
      "/mnt/c/WINDOWS/System32/WindowsPowerShell/v1.0/powershell.exe",
      "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe",
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        powershellBin = candidate;
        break;
      }
    }
  }

  const { stdout } = await run(
    powershellBin,
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptWin, "-SpecPath", specWin, "-OutDir", outDirWin, "-Handle", handle],
    { timeout: RENDER_TIMEOUT_MS, windowsHide: true },
  );
  return Object.fromEntries(specs.map((spec) => {
    const localPath = join(outDir, `job-${spec.id}.png`);
    return [String(spec.id), localPath];
  }));
}
