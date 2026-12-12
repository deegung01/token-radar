import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { boardIssue, buildRadar, dataScript, parseSnapshot } from "./lib/model.ts";
import { buildDossier } from "./vendor/makefun-board.ts";

// The dashboard and screenshots we ship live next to this entry point, not next to the snapshot.
const REPO_ROOT = fileURLToPath(new URL(".", import.meta.url));

// Dossier caps from the contract: generous enough to refuse only truly oversized inputs.
const DOSSIER_CAPS = {
  text_max_bytes: 65536,
  screenshots: { max: 4, max_bytes: 524288 },
  dashboard: { max_files: 400, max_bytes: 4194304 },
} as const;

// A screenshot file name a dossier will accept.
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const USAGE = "usage: node main.ts [--input <snapshot.json|dir>] [--output <dir>]";

/** Stop with a message on stderr and a non-zero status. */
function die(message: string, code: number): never {
  process.stderr.write(`error: ${message}\n`);
  process.exit(code);
}

/**
 * Read the value of a `--flag value` pair. Returns null when the flag is absent, and fails when the
 * flag is present but has no usable value (a missing value or another flag directly after it).
 */
function parseArg(argv: string[], flag: string): string | null {
  const at = argv.indexOf(flag);
  if (at === -1) return null;
  const value = argv[at + 1];
  if (value === undefined || value.startsWith("--")) {
    die(`${flag} expects a value\n${USAGE}`, 2);
  }
  return value;
}

/**
 * Turn the `--input` argument into a snapshot file path and read it. A directory (or the default
 * `/input`) is resolved to its `snapshot.json`; a path that does not exist is treated as a directory
 * unless it already names a `.json` file. A missing or unreadable snapshot exits with status 2.
 */
function readSnapshot(inputArg: string | null): string {
  const target = inputArg ?? "/input";
  const isDirectory = (() => {
    if (existsSync(target)) return statSync(target).isDirectory();
    return !target.toLowerCase().endsWith(".json");
  })();
  const file = isDirectory ? join(target, "snapshot.json") : target;
  if (!existsSync(file) || !statSync(file).isFile()) {
    die(`no snapshot file at ${file}`, 2);
  }
  try {
    return readFileSync(file, "utf8");
  } catch (err) {
    die(`cannot read ${file}: ${(err as Error).message}`, 2);
  }
}

/** Write the two artifacts the dashboard loads: the ranked board and the embedded radar data. */
function writeBoardAndData(
  outputDir: string,
  board: ReturnType<typeof buildRadar>["board"],
  radar: Parameters<typeof dataScript>[0],
): void {
  writeFileSync(join(outputDir, "board.json"), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(outputDir, "data.js"), dataScript(radar));
}

/**
 * Copy every regular file from `from` into `to`, recursing through subdirectories. Dotfiles and
 * dot-directories are skipped, matching the dossier's own rules. Returns each copied path relative to
 * `to`, using `/` separators so callers can reason about it independently of the host.
 */
function copyDirectory(from: string, to: string): string[] {
  if (!existsSync(from) || !statSync(from).isDirectory()) {
    die(`no directory at ${from}`, 1);
  }
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  const walk = (src: string, dest: string, prefix: string): void => {
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const source = join(src, entry.name);
      const rel = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      const target = join(dest, entry.name);
      const stats = statSync(source);
      if (stats.isDirectory()) {
        mkdirSync(target, { recursive: true });
        walk(source, target, rel);
      } else if (stats.isFile()) {
        copyFileSync(source, target);
        copied.push(rel);
      } else {
        die(`${source} is neither a regular file nor a directory`, 1);
      }
    }
  };
  walk(from, to, "");
  return copied;
}

/**
 * Ensure the screenshots we copied are a dossier's images: at least three top-level files, each with
 * a plain, portable name. Anything else would be refused by buildDossier, so check it up front.
 */
function validateScreenshotNames(names: string[]): void {
  const topLevel = names.filter((name) => !name.includes("/"));
  if (topLevel.length < 3) {
    die(`need at least 3 screenshots, found ${topLevel.length}`, 1);
  }
  for (const name of topLevel) {
    if (!SCREENSHOT_NAME.test(name)) {
      die(`invalid screenshot name: ${name}`, 1);
    }
  }
}

function main(argv: string[]): void {
  const inputArg = parseArg(argv, "--input");
  const outputDir = parseArg(argv, "--output") ?? process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  const snapshot = parseSnapshot(readSnapshot(inputArg));
  const { board, radar } = buildRadar(snapshot);

  const issue = boardIssue(board, snapshot);
  if (issue !== null) {
    die(`invalid board: ${issue}`, 1);
  }

  mkdirSync(outputDir, { recursive: true });
  writeBoardAndData(outputDir, board, radar);

  const dashFiles = copyDirectory(join(REPO_ROOT, "dashboard"), join(outputDir, "dashboard"));
  const shotFiles = copyDirectory(join(REPO_ROOT, "screenshots"), join(outputDir, "screenshots"));
  validateScreenshotNames(shotFiles);

  // The dossier is written last: it reads both copied trees, so it must see their final contents.
  const dossier = buildDossier(outputDir, DOSSIER_CAPS);
  writeFileSync(join(outputDir, "dossier.json"), dossier);

  process.stdout.write(
    `wrote ${board.length} board rows, ${radar.live.length} live rows, ` +
      `${dashFiles.length} dashboard files and ${shotFiles.length} screenshots to ${outputDir}\n`,
  );
}

try {
  main(process.argv.slice(2));
} catch (err) {
  die(err instanceof Error ? err.message : String(err), 1);
}
