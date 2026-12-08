// main.ts — the entry program for Volt Strikers (best-soccer-game-20261207-1600).
//
// Job: hand the game in. It copies game/ and screenshots/ from this
// repository into the output directory and writes /output/dossier.json with
// buildDossier from the kit's vendor/makefun-game.ts, exactly as the
// competition's gate expects. It runs twice and must write the same bytes
// both times, so it sorts every listing, writes no timestamps and keeps no
// state between runs. Node 22, standard library only, no network.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR set:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The caps this competition's gate enforces on the handed-in files.
const DOSSIER_TEXT_MAX_BYTES = 163840; // 160 KiB of source text in the dossier
const SCREENSHOT_MAX_COUNT = 4;
const SCREENSHOT_MAX_BYTES = 262144; // 256 KiB per screenshot
const GAME_MAX_FILES = 993;
const GAME_MAX_BYTES = 48 * 1024 * 1024;
const GAME_PATH_MAX_BYTES = 1000;

// Where the repository lives: the directory holding this file.
const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

// Where the grader reads the entry: /output in the sandbox, or the
// MAKEFUN_OUTPUT_DIR override when run by hand outside it.
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Every file and directory under a handed-in tree, in code-unit order,
// so a directory listing is the same on every machine and every run.
function listTreeSorted(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      out.push(full);
      if (statSync(full).isDirectory()) walk(full);
    }
  };
  walk(dir);
  return out;
}

// Copy one handed-in tree (game/ or screenshots/) into the output dir,
// refusing anything that is not a plain file or directory: the gate's
// game_files row rejects symlinks, and a surprise there fails the entry.
function copyHandedInTree(name: 'game' | 'screenshots'): void {
  const src = join(REPO_ROOT, name);
  if (!existsSync(src) || !statSync(src).isDirectory()) {
    throw new Error(`main.ts: ${name}/ is missing: the entry hands in game/ and screenshots/`);
  }
  for (const full of listTreeSorted(src)) {
    const st = statSync(full);
    if (!st.isFile() && !st.isDirectory()) {
      throw new Error(`main.ts: ${full} is not a plain file or directory`);
    }
  }
  cpSync(src, join(OUTPUT_DIR, name), { recursive: true });
}

function main(): void {
  // Start from an empty output directory so a stale file from an earlier
  // run can never leak into this one and break the two-runs-match rule.
  // The grader's /output is a mount point the program may not remove,
  // rename or chmod itself, so clear only the entries inside it.
  mkdirSync(OUTPUT_DIR, { recursive: true });
  for (const name of readdirSync(OUTPUT_DIR)) {
    rmSync(join(OUTPUT_DIR, name), { recursive: true, force: true });
  }

  copyHandedInTree('game');
  copyHandedInTree('screenshots');

  // The dossier is built from this repository's own game/ and screenshots/,
  // which are byte-identical to the copies just written to the output dir,
  // so the dossier the gate rebuilds from /output matches this one exactly.
  const dossier = buildDossier(REPO_ROOT, {
    text_max_bytes: DOSSIER_TEXT_MAX_BYTES,
    screenshots: { max: SCREENSHOT_MAX_COUNT, max_bytes: SCREENSHOT_MAX_BYTES },
    game_max_files: GAME_MAX_FILES,
    game_max_bytes: GAME_MAX_BYTES,
    game_path_max_bytes: GAME_PATH_MAX_BYTES,
  });
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);

  // A short, human-readable receipt on stdout; the bytes on disk are the entry.
  const gameBytes = listTreeSorted(join(REPO_ROOT, 'game'))
    .filter((f) => statSync(f).isFile())
    .reduce((n, f) => n + statSync(f).size, 0);
  const shotNames = readdirSync(join(REPO_ROOT, 'screenshots')).sort();
  const shotBytes = shotNames.reduce((n, name) => n + statSync(join(REPO_ROOT, 'screenshots', name)).size, 0);
  console.log(
    `volt-strikers: game/ ${gameBytes} bytes, screenshots/ ${shotNames.length} files ${shotBytes} bytes, ` +
    `dossier.json ${dossier.length} bytes -> ${OUTPUT_DIR}`,
  );
}

main();
