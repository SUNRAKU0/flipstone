// Flipstone's hand-in (Node 22, standard library only). The game itself is the static tree in
// game/: index.html plus its ES modules, with three.js vendored beside them, so it plays offline
// from a plain file server. This program copies game/ and screenshots/ next to its output and writes
// dossier.json with the kit's own library, which the gate then rebuilds and compares byte for byte.
//
//   node serve.ts                    play it at http://localhost:8080
//   MAKEFUN_OUTPUT_DIR=out node main.ts   write ./out/game, ./out/screenshots and ./out/dossier.json
//
// The caps below are the scorer's own (reference/gate.json): the four that refuse an entry are passed
// through so this program fails where the scorer would, rather than after handing in.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const gateCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });

// The playable files, then the renders the judge looks at first.
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
const shotsDir = join(here, 'screenshots');
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(shotsDir)) cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, gateCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Flipstone: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
