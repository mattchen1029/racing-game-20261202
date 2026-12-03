// Copperhead Circuit — a best-racing-game-20261202-2000 entry (Node 22,
// standard library only). The game is this directory's game/ folder: plain
// static files a desktop browser loads offline (game/index.html and its ES
// modules, no library, no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(dossierRefusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: every cap the entry breaks, one line each ----

function dossierRefusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const countEntries = (path: string): { files: number; bytes: number } => {
    let files = 0;
    let bytes = 0;
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      if (entry.isDirectory()) {
        const sub = countEntries(full);
        files += sub.files + 1;
        bytes += sub.bytes;
      } else if (entry.isFile()) {
        files += 1;
        bytes += lstatSync(full).size;
      } else {
        found.push(`dossier: game/${entry.name} is not a plain file or directory`);
      }
    }
    return { files, bytes };
  };
  try {
    const game = countEntries(gameDir);
    if (game.files > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${game.files} files and directories (max ${caps.game_max_files})`);
    }
    if (game.bytes > caps.game_max_bytes) {
      found.push(`dossier cap: game/'s files come to ${game.bytes} bytes (max ${caps.game_max_bytes})`);
    }
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${lstatSync(index).size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
    }
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
    }
  } catch {
    found.push('dossier: screenshots/ cannot be read');
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
