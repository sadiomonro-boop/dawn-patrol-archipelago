// Dawn Patrol Archipelago — hand-in program (Node 22, standard library only).
// Copies the static game and its screenshots to /output (or MAKEFUN_OUTPUT_DIR
// outside the grader) and writes dossier.json with the kit's buildDossier,
// so the judge's view is byte-for-byte what the gate rebuilds.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The competition's caps: 4 screenshots of at most 256 KiB, game/ within
// 993 entries and 48 MiB, paths within 1000 bytes, dossier within 1.5 MiB.
let dossier: Uint8Array;
try {
  dossier = buildDossier(out, {
  text_max_bytes: 1572864,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
    game_path_max_bytes: 1000
  });
} catch (err) {
  console.error(`dossier refused: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`dossier.json written (${dossier.length} bytes) to ${out}`);
