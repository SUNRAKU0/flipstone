// The heads-up display and the three cards over the world: sunstone tally, lives, which way
// gravity pulls, the six-block hotbar drawn from the painted atlas, the toast line, and the
// title, win and game-over screens.

import { BLOCKS, HOTBAR, TOTAL_SUNSTONES, START_LIVES } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON, MODE_OVER } from './game.js';

const TILE_PX = 16;
const TILES = 4;

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Paint one atlas tile into a hotbar icon canvas. */
function paintIcon(canvas, atlas, tile) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const col = tile % TILES;
  const row = Math.floor(tile / TILES);
  ctx.drawImage(atlas, col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX, 0, 0, canvas.width, canvas.height);
}

export function createHud(atlas) {
  const dom = {
    stoneCount: document.getElementById('stone-count'),
    stonePips: document.getElementById('stone-pips'),
    lifePips: document.getElementById('life-pips'),
    gravity: document.getElementById('gravity-pill'),
    gravityArrow: document.getElementById('gravity-arrow'),
    gravityLabel: document.getElementById('gravity-label'),
    hotbar: document.getElementById('hotbar'),
    hotbarName: document.getElementById('hotbar-name'),
    toast: document.getElementById('toast'),
    overlay: document.getElementById('overlay'),
  };

  const stonePips = [];
  for (let i = 0; i < TOTAL_SUNSTONES; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'stone-pip';
    dom.stonePips.appendChild(pip);
    stonePips.push(pip);
  }

  const lifePips = [];
  for (let i = 0; i < START_LIVES; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'life-pip';
    dom.lifePips.appendChild(pip);
    lifePips.push(pip);
  }

  const slots = [];
  HOTBAR.forEach((id, index) => {
    const block = BLOCKS[id];
    const slot = document.createElement('button');
    slot.className = 'slot';
    slot.type = 'button';
    slot.title = `${block.name} (${index + 1})`;
    slot.dataset.slot = String(index);
    const key = document.createElement('span');
    key.className = 'slot-key';
    key.textContent = String(index + 1);
    const icon = document.createElement('canvas');
    icon.width = 48;
    icon.height = 48;
    icon.className = 'slot-icon';
    paintIcon(icon, atlas, block.tiles[2]);
    const name = document.createElement('span');
    name.className = 'slot-name';
    name.textContent = block.name;
    slot.appendChild(key);
    slot.appendChild(icon);
    slot.appendChild(name);
    dom.hotbar.appendChild(slot);
    slots.push(slot);
  });

  let selectHandler = () => {};
  dom.hotbar.addEventListener('click', (event) => {
    const slot = event.target.closest('.slot');
    if (!slot) return;
    selectHandler(Number(slot.dataset.slot));
  });

  let startHandler = () => {};
  dom.overlay.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    startHandler(button.dataset.action);
  });

  const shown = { mode: null, sunstones: -1, lives: -1, gravity: 0, selected: -1, message: null };

  function screenFor(mode, state) {
    if (mode === MODE_TITLE) {
      return `
        <div class="card title-card">
          <p class="eyebrow">two islands · one sky · one rule turned over</p>
          <h1 class="logo">FLIPSTONE</h1>
          <p class="tagline">A green lowland hangs in the blue. Far above it, the same island, upside down.</p>
          <p class="lead">Mine it, build on it, and gather all <b>${TOTAL_SUNSTONES} sunstones</b>.
          Press <b>G</b> and gravity lets go: you fall <em>up</em> onto the sky island's underside,
          where its ceiling is your floor. Flip pads do the same underfoot.</p>
          <ul class="keys">
            <li><b>WASD</b><span>walk</span></li>
            <li><b>Mouse</b><span>look</span></li>
            <li><b>Space</b><span>jump</span></li>
            <li><b>Left click</b><span>mine</span></li>
            <li><b>Right click</b><span>place</span></li>
            <li><b>1–6</b><span>choose block</span></li>
            <li><b>G</b><span>flip gravity</span></li>
            <li><b>R</b><span>restart</span></li>
          </ul>
          <button class="play" type="button" data-action="start">Click to play</button>
          <p class="fine">Three lives: the void below and the void above each cost one.</p>
        </div>`;
    }
    if (mode === MODE_WON) {
      return `
        <div class="card win-card">
          <p class="eyebrow">${TOTAL_SUNSTONES} of ${TOTAL_SUNSTONES} sunstones</p>
          <h1 class="logo">DAYLIGHT</h1>
          <p class="tagline">Both islands, both gravities, every stone.</p>
          <dl class="stats">
            <div><dt>Time</dt><dd>${formatTime(state.time)}</dd></div>
            <div><dt>Gravity flips</dt><dd>${state.flips}</dd></div>
            <div><dt>Blocks mined</dt><dd>${state.mined}</dd></div>
            <div><dt>Blocks placed</dt><dd>${state.placed}</dd></div>
          </dl>
          <button class="play" type="button" data-action="restart">Play again (R)</button>
        </div>`;
    }
    if (mode === MODE_OVER) {
      return `
        <div class="card over-card">
          <p class="eyebrow">the void kept you</p>
          <h1 class="logo small">GAME OVER</h1>
          <p class="tagline">Three falls, and the sky closed over.</p>
          <dl class="stats">
            <div><dt>Sunstones</dt><dd>${state.sunstones} / ${TOTAL_SUNSTONES}</dd></div>
            <div><dt>Time</dt><dd>${formatTime(state.time)}</dd></div>
            <div><dt>Blocks mined</dt><dd>${state.mined}</dd></div>
          </dl>
          <button class="play" type="button" data-action="restart">Press R to start again</button>
        </div>`;
    }
    return '';
  }

  function update(state) {
    if (state.mode !== shown.mode) {
      shown.mode = state.mode;
      if (state.mode === MODE_PLAY) {
        dom.overlay.innerHTML = '';
        dom.overlay.classList.remove('show');
        dom.overlay.setAttribute('aria-hidden', 'true');
        document.body.classList.add('playing');
      } else {
        dom.overlay.innerHTML = screenFor(state.mode, state);
        dom.overlay.classList.add('show');
        dom.overlay.setAttribute('aria-hidden', 'false');
        document.body.classList.remove('playing');
      }
    }

    if (state.sunstones !== shown.sunstones) {
      dom.stoneCount.textContent = String(state.sunstones);
      stonePips.forEach((pip, index) => pip.classList.toggle('lit', index < state.sunstones));
      shown.sunstones = state.sunstones;
    }

    if (state.lives !== shown.lives) {
      lifePips.forEach((pip, index) => pip.classList.toggle('lost', index >= state.lives));
      shown.lives = state.lives;
    }

    const up = state.mode === MODE_PLAY && state.gravityUp === true;
    if (up !== shown.gravity) {
      dom.gravity.classList.toggle('up', up);
      dom.gravityArrow.textContent = up ? '↑' : '↓';
      dom.gravityLabel.textContent = up ? 'gravity up' : 'gravity down';
      shown.gravity = up;
    }

    if (state.selected !== shown.selected) {
      slots.forEach((slot, index) => slot.classList.toggle('active', index === state.selected));
      dom.hotbarName.textContent = BLOCKS[HOTBAR[state.selected]].name;
      shown.selected = state.selected;
    }

    const text = state.messageLeft > 0 ? state.message : '';
    if (text !== shown.message) {
      shown.message = text;
      dom.toast.textContent = text;
      dom.toast.classList.toggle('show', text !== '');
    }
  }

  return {
    update,
    onSelect(fn) {
      selectHandler = fn;
    },
    onStart(fn) {
      startHandler = fn;
    },
  };
}
