// The rules of a run: one World, one walker, twelve sunstones, three moonshards, three lives,
// and the gravity switch that makes the sky island's ceiling a floor. This module owns the
// state machine (title, play, won, over), mining and placing, flip pads, flip rings, the void
// and its lives, the milestone toasts, the remembered best time, and the events the
// presentation layer listens to.

import {
  AIR,
  PAD,
  HOTBAR,
  GRAVITY,
  REACH,
  EYE_HEIGHT,
  PLAYER_HEIGHT,
  FALL_LIMIT_LOW,
  FALL_LIMIT_HIGH,
  START_LIVES,
  TOTAL_SUNSTONES,
  TOTAL_MOONSHARDS,
  RING_COOLDOWN,
  FLIP_FLASH_TIME,
  MILESTONES,
  BEST_TIME_KEY,
  WORLD_X,
  WORLD_Y,
  WORLD_Z,
  CHUNK,
} from './config.js';
import { World } from './world.js';
import { createPlayer } from './player.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_WON = 'won';
export const MODE_OVER = 'over';

const SPAWN_YAW = Math.PI * 0.25;
const PICKUP_RADIUS = 1.5;
const MESSAGE_TIME = 2.8;
// A jump between frames larger than this is a respawn or a debug teleport, not a passage
// through a hoop, so rings ignore it.
const RING_MAX_STEP = 4;

/** The fastest win this browser remembers, in seconds, or null when storage is empty or refused. */
function readBestTime() {
  try {
    const stored = Number(window.localStorage.getItem(BEST_TIME_KEY));
    return Number.isFinite(stored) && stored > 0 ? stored : null;
  } catch {
    return null;
  }
}

function writeBestTime(seconds) {
  try {
    window.localStorage.setItem(BEST_TIME_KEY, String(seconds));
  } catch {
    // A browser that refuses storage still sees the time on this run's win card.
  }
}

export function createGame(seed = 7) {
  const world = new World(seed).generate();
  const player = createPlayer(world);
  const state = {
    seed,
    mode: MODE_TITLE,
    sunstones: 0,
    moonshards: 0,
    lives: START_LIVES,
    selected: 0,
    time: 0,
    mined: 0,
    placed: 0,
    flips: 0,
    message: '',
    messageLeft: 0,
    target: null,
    gravityUp: false,
    lastRemeshMs: 0,
    flashLeft: 0,
    flashUp: false,
    bestTime: readBestTime(),
    newBest: false,
    helpOpen: false,
  };

  const listeners = new Map();
  function on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(fn);
    return game;
  }
  function emit(name, data) {
    const list = listeners.get(name);
    if (list) for (const fn of list) fn(data);
  }

  function message(text) {
    state.message = text;
    state.messageLeft = MESSAGE_TIME;
  }

  // The walker's centre this frame and last frame, for the ring-plane crossing test.
  const here = { x: 0, y: 0, z: 0 };
  const before = { x: 0, y: 0, z: 0 };
  let hasBefore = false;
  const forgetMotion = () => {
    hasBefore = false;
  };

  function placeAtSpawn() {
    player.setPosition(world.spawn.x, world.spawn.y, world.spawn.z);
    player.gravity = GRAVITY;
    player.yaw = SPAWN_YAW;
    player.pitch = -0.06;
    state.target = null;
    state.gravityUp = false;
    state.flashLeft = 0;
    forgetMotion();
  }

  /** Everything a new run forgets. The browser's best time survives it. */
  function clearRun() {
    state.sunstones = 0;
    state.moonshards = 0;
    state.lives = START_LIVES;
    state.selected = 0;
    state.time = 0;
    state.mined = 0;
    state.placed = 0;
    state.flips = 0;
    state.message = '';
    state.messageLeft = 0;
    state.newBest = false;
    state.helpOpen = false;
    placeAtSpawn();
  }

  /** A fresh run in the same seed: from the title, from R, or from a finished card. */
  function restart() {
    world.generate();
    clearRun();
    state.mode = MODE_PLAY;
    emit('reset');
  }

  function backToTitle() {
    world.generate();
    clearRun();
    state.mode = MODE_TITLE;
    emit('reset');
  }

  /** The sections an edit at this cell can change: its own, plus any neighbour across a border. */
  function sectionsFor(x, y, z) {
    const cx = x >> 4;
    const cy = y >> 4;
    const cz = z >> 4;
    const out = [{ cx, cy, cz }];
    if ((x & 15) === 0 && cx > 0) out.push({ cx: cx - 1, cy, cz });
    if ((x & 15) === 15 && cx + 1 < WORLD_X / CHUNK) out.push({ cx: cx + 1, cy, cz });
    if ((y & 15) === 0 && cy > 0) out.push({ cx, cy: cy - 1, cz });
    if ((y & 15) === 15 && cy + 1 < WORLD_Y / CHUNK) out.push({ cx, cy: cy + 1, cz });
    if ((z & 15) === 0 && cz > 0) out.push({ cx, cy, cz: cz - 1 });
    if ((z & 15) === 15 && cz + 1 < WORLD_Z / CHUNK) out.push({ cx, cy, cz: cz + 1 });
    return out;
  }

  /** What block the crosshair is on, if any. */
  function raycast() {
    const origin = player.eye({});
    const direction = player.lookDirection({});
    return world.raycast(origin, direction, REACH);
  }

  function breakBlock(x, y, z) {
    const id = world.getBlock(x, y, z);
    if (id === AIR) return false;
    world.setBlock(x, y, z, AIR);
    state.mined += 1;
    emit('edit', sectionsFor(x, y, z));
    emit('mine', { x, y, z, id });
    return true;
  }

  function putBlock(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return false;
    if (world.getBlock(x, y, z) !== AIR) return false;
    if (player.overlapsCell(x, y, z)) {
      message('No room to build there');
      return false;
    }
    world.setBlock(x, y, z, id);
    state.placed += 1;
    emit('edit', sectionsFor(x, y, z));
    emit('place', { x, y, z, id });
    return true;
  }

  function mine() {
    if (state.mode !== MODE_PLAY) return false;
    const hit = raycast();
    if (!hit) return false;
    if (hit.id === PAD) {
      message('A flip pad cannot be mined');
      return false;
    }
    return breakBlock(hit.x, hit.y, hit.z);
  }

  function place() {
    if (state.mode !== MODE_PLAY) return false;
    const hit = raycast();
    if (!hit) return false;
    return putBlock(hit.x + hit.normal.x, hit.y + hit.normal.y, hit.z + hit.normal.z, HOTBAR[state.selected]);
  }

  /**
   * Turn gravity over. Everything the walker knew about up and down is now reversed, so its
   * fall is cut to zero and it drops toward whatever surface is now beneath it. The screen
   * washes rose when the sky begins to pull up and mint when it lets the walker fall again.
   */
  function flipGravity(source = 'key') {
    if (state.mode !== MODE_PLAY) return;
    player.gravity *= -1;
    player.vy = 0;
    player.grounded = false;
    state.flips += 1;
    state.gravityUp = player.gravity < 0;
    state.flashLeft = FLIP_FLASH_TIME;
    state.flashUp = state.gravityUp;
    emit('flip', { direction: state.gravityUp ? 'up' : 'down', source });
    message(state.gravityUp ? 'Gravity pulls up: the ceiling is a floor' : 'Gravity pulls down again');
  }

  let padArmed = true;

  /** Standing on a flip pad, on either island's surface, turns gravity over. */
  function checkPads() {
    const pull = -Math.sign(player.gravity || 1);
    const probeY = Math.floor(player.y + PLAYER_HEIGHT * 0.5 + pull * (PLAYER_HEIGHT * 0.5 + 0.35));
    const probeX = Math.floor(player.x);
    const probeZ = Math.floor(player.z);
    if (world.getBlock(probeX, probeY, probeZ) !== PAD) {
      padArmed = true;
      return;
    }
    if (!padArmed) return;
    padArmed = false;
    flipGravity('pad');
  }

  /**
   * A ring is a hoop lying flat in the sky. When the walker's centre crosses the hoop's plane
   * inside its mouth, gravity turns over. The hoop then rests for RING_COOLDOWN seconds so one
   * crossing is one flip.
   */
  function checkRings(center, dt) {
    for (const ring of world.rings) {
      if (ring.cooldown > 0) {
        ring.cooldown = Math.max(0, ring.cooldown - dt);
        continue;
      }
      if (!hasBefore) continue;
      const step = Math.hypot(center.x - before.x, center.y - before.y, center.z - before.z);
      if (step > RING_MAX_STEP) continue;
      const from = before.y - ring.y;
      const to = center.y - ring.y;
      if (from === to || from * to > 0) continue;
      const t = from / (from - to);
      const px = before.x + (center.x - before.x) * t;
      const pz = before.z + (center.z - before.z) * t;
      if (Math.hypot(px - ring.x, pz - ring.z) > ring.radius) continue;
      ring.cooldown = RING_COOLDOWN;
      ring.flash = 1;
      flipGravity('ring');
      emit('ring', ring);
      message(`A flip ring catches you: gravity pulls ${state.gravityUp ? 'up' : 'down'}`);
      return;
    }
  }

  /** Bonus pickups, counted apart from the sunstones and never needed to win. */
  function checkShards() {
    for (const shard of world.shards) {
      if (shard.taken) continue;
      if (Math.hypot(shard.x - here.x, shard.y - here.y, shard.z - here.z) > PICKUP_RADIUS) continue;
      shard.taken = true;
      state.moonshards += 1;
      emit('shard', { shard, count: state.moonshards });
      message(`Moonshard ${state.moonshards} of ${TOTAL_MOONSHARDS}: ${shard.name}`);
    }
  }

  /** Remember a finished run when it is the fastest this browser has seen. */
  function recordBest() {
    state.newBest = state.bestTime === null || state.time < state.bestTime;
    if (!state.newBest) return;
    state.bestTime = state.time;
    writeBestTime(state.time);
  }

  function checkStones() {
    for (const stone of world.stones) {
      if (stone.taken) continue;
      if (Math.hypot(stone.x - here.x, stone.y - here.y, stone.z - here.z) > PICKUP_RADIUS) continue;
      stone.taken = true;
      state.sunstones += 1;
      emit('collect', { stone, count: state.sunstones });
      const milestone = MILESTONES[state.sunstones];
      if (milestone) {
        message(milestone);
        emit('milestone', { count: state.sunstones, text: milestone });
      } else {
        message(`Sunstone ${state.sunstones} of ${TOTAL_SUNSTONES}`);
      }
      if (state.sunstones >= TOTAL_SUNSTONES) {
        recordBest();
        state.mode = MODE_WON;
        state.target = null;
        emit('win', { best: state.bestTime, newBest: state.newBest });
        return;
      }
    }
  }

  function loseLife() {
    state.lives -= 1;
    if (state.lives <= 0) {
      state.lives = 0;
      state.mode = MODE_OVER;
      state.target = null;
      emit('over');
      return;
    }
    // respawnAt restores normal gravity; the HUD follows on the next update.
    player.respawnAt(world.spawn);
    state.gravityUp = false;
    state.flashLeft = 0;
    forgetMotion();
    emit('life', { lives: state.lives });
    message(`You fell into the void: ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left`);
  }

  function checkVoid() {
    if (player.y < FALL_LIMIT_LOW || player.y > FALL_LIMIT_HIGH) loseLife();
  }

  /** One frame of play: walk, pads, rings, pickups, the aimed block, the void. */
  function update(dt, controls) {
    if (state.messageLeft > 0) state.messageLeft = Math.max(0, state.messageLeft - dt);
    if (state.flashLeft > 0) state.flashLeft = Math.max(0, state.flashLeft - dt);
    // Ring pulses fade even while the help card has the run paused.
    for (const ring of world.rings) {
      if (ring.flash > 0) ring.flash = Math.max(0, ring.flash - dt * 2.6);
    }
    if (state.mode !== MODE_PLAY || state.helpOpen) return;
    state.time += dt;
    player.update(dt, controls);
    player.center(here);

    checkPads();
    if (state.mode !== MODE_PLAY) return;
    checkRings(here, dt);
    if (state.mode !== MODE_PLAY) return;
    checkShards();
    checkStones();
    if (state.mode !== MODE_PLAY) return;
    checkVoid();
    if (state.mode !== MODE_PLAY) return;
    state.target = raycast();

    before.x = here.x;
    before.y = here.y;
    before.z = here.z;
    hasBefore = true;
  }

  function setSelected(index) {
    if (index < 0 || index >= HOTBAR.length) return;
    state.selected = index;
    emit('select', index);
  }

  /** H pauses the run behind a card of every control; H or Esc closes it. */
  function toggleHelp() {
    if (state.mode !== MODE_PLAY) return;
    state.helpOpen = !state.helpOpen;
    if (state.helpOpen) forgetMotion();
    emit('help', state.helpOpen);
  }

  const game = {
    world,
    player,
    state,
    on,
    restart,
    backToTitle,
    update,
    mine,
    place,
    breakBlock,
    putBlock,
    flipGravity,
    setSelected,
    toggleHelp,
    raycast,
    placeAtSpawn,
    sectionsFor,
    eyeHeight: EYE_HEIGHT,
  };

  placeAtSpawn();
  return game;
}
