// Ember Isle entry (Node 22, standard library only): the game is this directory's game/
// folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and this program hands it in. It copies
// game/ and screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library. Outside the grader's
// container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the others refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than
// 993 files in game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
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
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: every cap buildDossier would refuse, one line each ----

function walkTree(root: string): { path: string; bytes: number; isDir: boolean }[] {
  const found: { path: string; bytes: number; isDir: boolean }[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const entry of readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const full = join(root, path);
      const st = lstatSync(full);
      if (st.isDirectory()) {
        found.push({ path, bytes: 0, isDir: true });
        stack.push(path);
      } else if (st.isFile()) {
        found.push({ path, bytes: st.size, isDir: false });
      } else {
        found.push({ path, bytes: -1, isDir: false });
      }
    }
  }
  return found;
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const lines: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  try {
    const tree = walkTree(join(dir, 'game'));
    const badLinks = tree.filter((f) => f.bytes === -1);
    for (const f of badLinks) lines.push(`dossier: game/${f.path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    const longPaths = tree.filter((f) => Buffer.byteLength(f.path) > 1000);
    for (const f of longPaths.slice(0, 5)) lines.push(`dossier cap: game/${f.path} is a path of ${n(Buffer.byteLength(f.path))} bytes (max 1,000)`);
    if (tree.length > 993) lines.push(`dossier cap: game/ has ${n(tree.length)} files and directories (max 993)`);
    const total = tree.filter((f) => !f.isDir && f.bytes >= 0).reduce((sum, f) => sum + f.bytes, 0);
    if (total > 50331648) lines.push(`dossier cap: game/'s files come to ${n(total)} bytes (max 50,331,648)`);
    const index = tree.find((f) => f.path === 'index.html' && !f.isDir);
    if (!index) lines.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) lines.push(`dossier cap: game/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  } catch {
    lines.push('dossier: game/ cannot be read');
  }
  try {
    const shotsDir = join(dir, 'screenshots');
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
      lines.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const full = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) lines.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(full).size;
      if (bytes > DOSSIER_MAX_BYTES) lines.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(DOSSIER_MAX_BYTES)})`);
      const head = readFileSync(full).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        lines.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  } catch {
    lines.push('dossier: screenshots/ is missing or not a directory');
  }
  if (lines.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length === 1 ? '1 reason' : `${lines.length} reasons`}):`,
    ...lines.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
