// The rules of a run. One World, one walker, twelve sunstones, three lives and the gravity
// switch that makes the sky island's ceiling a floor. This module owns the state machine
// (title, play, won, over), mining and placing, the flip pads, lives lost to the void, and the
// events the presentation layer listens to.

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

export function createGame(seed = 7) {
  const world = new World(seed).generate();
  const player = createPlayer(world);
  const state = {
    seed,
    mode: MODE_TITLE,
    sunstones: 0,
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
  };

  const listeners = new Map();
  const on = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, []);
    listeners.get(name).push(fn);
    return game;
  };
  const emit = (name, data) => {
    const list = listeners.get(name);
    if (list) for (const fn of list) fn(data);
  };

  function message(text) {
    state.message = text;
    state.messageLeft = MESSAGE_TIME;
  }

  function placeAtSpawn() {
    player.setPosition(world.spawn.x, world.spawn.y, world.spawn.z);
    player.gravity = GRAVITY;
    player.yaw = SPAWN_YAW;
    player.pitch = -0.06;
    state.target = null;
    state.gravityUp = false;
  }

  /** A fresh run in the same world, from the title screen or a restart. */
  function restart() {
    world.generate();
    state.sunstones = 0;
    state.lives = START_LIVES;
    state.selected = 0;
    state.time = 0;
    state.mined = 0;
    state.placed = 0;
    state.flips = 0;
    state.message = '';
    state.messageLeft = 0;
    state.mode = MODE_PLAY;
    placeAtSpawn();
    emit('reset');
  }

  function backToTitle() {
    world.generate();
    state.sunstones = 0;
    state.lives = START_LIVES;
    state.time = 0;
    state.mined = 0;
    state.placed = 0;
    state.flips = 0;
    state.mode = MODE_TITLE;
    state.message = '';
    state.messageLeft = 0;
    placeAtSpawn();
    emit('reset');
  }

  /** The sections a change at this cell can alter: its own, plus neighbours across a border. */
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
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    return putBlock(x, y, z, HOTBAR[state.selected]);
  }

  /** Turn gravity over: everything the walker knew about up and down is now reversed. */
  function flipGravity() {
    if (state.mode !== MODE_PLAY) return;
    player.gravity *= -1;
    player.vy = 0;
    player.grounded = false;
    state.flips += 1;
    state.gravityUp = player.gravity < 0;
    emit('flip', player.gravity > 0 ? 'down' : 'up');
    message(player.gravity > 0 ? 'Gravity pulls down again' : 'Gravity pulls up: the ceiling is a floor');
  }

  let padArmed = true;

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
    flipGravity();
  }

  function checkStones() {
    const center = player.center({});
    for (const stone of world.stones) {
      if (stone.taken) continue;
      const dx = stone.x - center.x;
      const dy = stone.y - center.y;
      const dz = stone.z - center.z;
      if (Math.hypot(dx, dy, dz) > PICKUP_RADIUS) continue;
      stone.taken = true;
      state.sunstones += 1;
      emit('collect', { stone, count: state.sunstones });
      if (state.sunstones >= TOTAL_SUNSTONES) {
        state.mode = MODE_WON;
        state.target = null;
        emit('win');
        return;
      }
      message(`Sunstone ${state.sunstones} of ${TOTAL_SUNSTONES}`);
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
    player.respawnAt(world.spawn);
    emit('life', { lives: state.lives });
    message(`You fell into the void: ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left`);
  }

  function checkVoid() {
    if (player.y < FALL_LIMIT_LOW || player.y > FALL_LIMIT_HIGH) loseLife();
  }

  /** One frame of play: walk, flip pads, pickups, the aimed block, the void. */
  function update(dt, controls) {
    if (state.messageLeft > 0) state.messageLeft = Math.max(0, state.messageLeft - dt);
    if (state.mode !== MODE_PLAY) return;
    state.time += dt;
    player.update(dt, controls);
    checkPads();
    if (state.mode !== MODE_PLAY) return;
    checkStones();
    if (state.mode !== MODE_PLAY) return;
    checkVoid();
    if (state.mode !== MODE_PLAY) return;
    state.target = raycast();
  }

  function setSelected(index) {
    if (index < 0 || index >= HOTBAR.length) return;
    state.selected = index;
    emit('select', index);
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
    raycast,
    placeAtSpawn,
    sectionsFor,
    eyeHeight: EYE_HEIGHT,
  };

  placeAtSpawn();
  return game;
}
