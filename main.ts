// Hand-in program for the Flipstone entry (make.fun, make-minecraft-01).
//
// `node main.ts` (Node 22, standard library only) stages the entry in an output directory:
//   <out>/game/         a straight copy of this repository's game/
//   <out>/screenshots/  a straight copy of this repository's screenshots/
//   <out>/dossier.json  what the kit's buildDossier writes from the two above
//
// The destination is MAKEFUN_OUTPUT_DIR when set, /output when it is not. Copies replace any
// earlier staging, so an old dossier can never mix with a newer game.
//
// The caps below are the bounty gate's own numbers. They only refuse bad input; they do not
// shape the dossier, except text_max_bytes, which bounds the source text inside it.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

/** Where the game and its screenshots live in this repository. */
const HERE = import.meta.dirname;

/** What the dossier must fit in, straight from the gate. */
const CAPS: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

/** The output directory: MAKEFUN_OUTPUT_DIR, or /output. */
function outputDirectory(): string {
  const configured = process.env.MAKEFUN_OUTPUT_DIR;
  return resolve(configured !== undefined && configured !== '' ? configured : '/output');
}

/**
 * Copies one directory of the entry into the output directory, replacing whatever was there.
 * Refuses to copy a directory onto itself: `out` inside the repository must never be the source.
 */
function stage(sourceName: string, destination: string): void {
  const source = join(HERE, sourceName);
  const target = join(destination, sourceName);
  if (resolve(source) === resolve(target)) {
    throw new Error(`refusing to copy ${sourceName}/ onto itself (MAKEFUN_OUTPUT_DIR is the repository root)`);
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}

const destination = outputDirectory();
mkdirSync(destination, { recursive: true });
stage('game', destination);
stage('screenshots', destination);

// buildDossier reads the staged copies, not the repository: what the scorer sees is what it read.
const dossierPath = join(destination, 'dossier.json');
const dossier = buildDossier(destination, CAPS);
writeFileSync(dossierPath, dossier);

// dossier.length is its byte count: buildDossier has already encoded it as UTF-8.
console.log(`${dossierPath} (${dossier.length} bytes)`);
