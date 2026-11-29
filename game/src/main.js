// Boot and the one loop: read input, walk the player, draw the world, refresh the HUD. Also the
// screenshot hook: ?shot=title|play|flip|win&seed=N stages that scene, paints it a few times, then
// sets window.__shotReady so a headless browser knows the frame is ready.

import { MOUSE_SENSITIVITY, BLOCKS } from './config.js';
import { createGame, MODE_PLAY } from './game.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('view');
const game = createGame(seed);
const renderer = createRenderer(canvas, game.world);
renderer.buildAll();
const hud = createHud(renderer.atlas);
const audio = createAudio();
const input = createInput(canvas);

const PITCH_LIMIT = 1.52;
const MINE_REPEAT = 0.2;
const PLACE_REPEAT = 0.24;

let mineTimer = 0;
let placeTimer = 0;

// --- the rules' events turned into sound, dust and light --------------------------------------
game.on('edit', (sections) => {
  game.state.lastRemeshMs = renderer.remeshSections(sections);
});
game.on('reset', () => renderer.buildAll());

game.on('mine', ({ x, y, z, id }) => {
  audio.mine();
  const block = BLOCKS[id];
  renderer.burst(x + 0.5, y + 0.5, z + 0.5, block ? block.color : '#d8d2f2', 13, 3.4);
});
game.on('place', ({ x, y, z, id }) => {
  audio.place();
  const block = BLOCKS[id];
  renderer.burst(x + 0.5, y + 0.5, z + 0.5, block ? block.color : '#d8d2f2', 9, 2.3);
});
game.on('collect', ({ stone }) => {
  audio.collect();
  renderer.burst(stone.x, stone.y, stone.z, '#ffd166', 18, 4.2);
});
game.on('shard', ({ shard }) => {
  audio.shard();
  renderer.burst(shard.x, shard.y, shard.z, '#7ef4ff', 26, 4.8);
});
game.on('milestone', () => audio.milestone());
game.on('flip', () => audio.flip());
game.on('life', () => audio.life());
game.on('win', () => audio.win());
game.on('over', () => audio.over());

hud.onSelect((index) => game.setSelected(index));
hud.onStart(() => startRun());

/** Start a fresh run: a new island pair, three lives, gravity down. */
function startRun() {
  audio.unlock();
  audio.start();
  game.restart();
  input.requestLock();
}

function handleActions(actions) {
  for (const action of actions) {
    if (action.type === 'restart') {
      startRun();
      continue;
    }
    if (game.state.mode !== MODE_PLAY) {
      if (action.type === 'mine' || action.type === 'place') startRun();
      continue;
    }
    switch (action.type) {
      case 'flip':
        game.flipGravity('key');
        break;
      case 'help':
        game.toggleHelp();
        break;
      case 'closeHelp':
        if (game.state.helpOpen) game.toggleHelp();
        break;
      case 'slot':
        game.setSelected(action.index);
        break;
      case 'slotStep':
        game.setSelected((game.state.selected + action.direction + 6) % 6);
        break;
      case 'mine':
        if (game.mine()) mineTimer = MINE_REPEAT;
        break;
      case 'place':
        if (game.place()) placeTimer = PLACE_REPEAT;
        break;
      default:
        break;
    }
  }
}

let last = performance.now();
let clock = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  clock += dt;

  handleActions(input.takeActions());

  // The help card pauses the run: the world keeps painting behind it, but time and physics stop.
  if (game.state.mode === MODE_PLAY && game.state.helpOpen) {
    renderer.draw(game, clock);
    hud.update(game.state);
    return;
  }

  const look = input.takeLook();
  if (game.state.mode === MODE_PLAY) {
    const player = game.player;
    player.yaw -= look.x * MOUSE_SENSITIVITY;
    player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, player.pitch - look.y * MOUSE_SENSITIVITY));
  }

  const move = input.movement();
  game.update(dt, { forward: move.forward, right: move.right, jump: move.jump });

  mineTimer -= dt;
  placeTimer -= dt;
  if (game.state.mode === MODE_PLAY) {
    if (input.buttons.left && mineTimer <= 0) {
      if (game.mine()) mineTimer = MINE_REPEAT;
      else mineTimer = 0.08;
    }
    if (input.buttons.right && placeTimer <= 0) {
      if (game.place()) placeTimer = PLACE_REPEAT;
      else placeTimer = 0.08;
    }
  }

  renderer.draw(game, clock);
  hud.update(game.state);
}

if (shot) {
  stageShot(shot, game);
  let painted = 0;
  const paint = (now) => {
    renderer.draw(game, now / 1000);
    hud.update(game.state);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  hud.update(game.state);
  requestAnimationFrame(frame);
}

// A small handle for the console and the automated play-through: the state the player sees,
// with no way to skip the rules.
window.__flipstone = { game, renderer, input, hud, audio };
