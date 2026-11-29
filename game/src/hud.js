// The heads-up display and the cards laid over the world: sunstone and moonshard tallies, lives,
// which way gravity pulls, the six-block hotbar drawn from the painted atlas, the toast line,
// the flip flash, the H help card, and the title, win and game-over screens.

import {
  BLOCKS,
  HOTBAR,
  TOTAL_SUNSTONES,
  TOTAL_MOONSHARDS,
  START_LIVES,
  FLIP_FLASH_TIME,
} from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON, MODE_OVER } from './game.js';

const TILE_PX = 16;
const TILES = 4;

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Copy one atlas tile into a hotbar icon. */
function paintIcon(canvas, atlas, tile) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const col = tile % TILES;
  const row = Math.floor(tile / TILES);
  ctx.drawImage(atlas, col * TILE_PX, row * TILE_PX, TILE_PX, TILE_PX, 0, 0, canvas.width, canvas.height);
}

function bestTimeLine(state) {
  if (state.bestTime === null) return 'no best time yet';
  return `${formatTime(state.bestTime)}${state.newBest ? ' · new best' : ''}`;
}

function titleBestLine(state) {
  if (state.bestTime === null) return '';
  return `<p class="fine">Your best daylight: <b>${formatTime(state.bestTime)}</b></p>`;
}

export function createHud(atlas) {
  const dom = {
    stoneCount: document.getElementById('stone-count'),
    stonePips: document.getElementById('stone-pips'),
    shardCount: document.getElementById('shard-count'),
    shardPips: document.getElementById('shard-pips'),
    lifePips: document.getElementById('life-pips'),
    gravity: document.getElementById('gravity-pill'),
    gravityArrow: document.getElementById('gravity-arrow'),
    gravityLabel: document.getElementById('gravity-label'),
    hotbar: document.getElementById('hotbar'),
    hotbarName: document.getElementById('hotbar-name'),
    toast: document.getElementById('toast'),
    overlay: document.getElementById('overlay'),
    flash: document.getElementById('flash'),
    help: document.getElementById('help'),
  };

  function makePips(host, count, className) {
    const pips = [];
    for (let i = 0; i < count; i += 1) {
      const pip = document.createElement('span');
      pip.className = className;
      host.appendChild(pip);
      pips.push(pip);
    }
    return pips;
  }

  const stonePips = makePips(dom.stonePips, TOTAL_SUNSTONES, 'stone-pip');
  const shardPips = makePips(dom.shardPips, TOTAL_MOONSHARDS, 'shard-pip');
  const lifePips = makePips(dom.lifePips, START_LIVES, 'life-pip');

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
    slot.append(key, icon, name);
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

  const shown = {
    mode: null,
    sunstones: -1,
    moonshards: -1,
    lives: -1,
    gravity: null,
    selected: -1,
    message: null,
    help: null,
    flashUp: null,
  };

  function titleCard(state) {
    return `
      <div class="card title-card">
        <p class="eyebrow">two islands · one sky · one rule turned over</p>
        <h1 class="logo">FLIPSTONE</h1>
        <p class="tagline">A green lowland hangs in the blue. Far above it, the same island, upside down.</p>
        <p class="lead">Mine it, build on it, and gather all <b>${TOTAL_SUNSTONES} sunstones</b>.
        Press <b>G</b> and gravity lets go: you fall <em>up</em> onto the sky island's underside,
        where its ceiling is your floor. Flip pads and the rings hanging in the sky turn you over too.</p>
        <p class="lead">For the bold: <b>${TOTAL_MOONSHARDS} moonshards</b> wait where normal gravity
        cannot carry you. Find them and watch for them in the HUD. Your fastest daylight is kept.</p>
        <ul class="keys">
          <li><b>WASD</b><span>walk</span></li>
          <li><b>Mouse</b><span>look</span></li>
          <li><b>Space</b><span>jump</span></li>
          <li><b>Left click</b><span>mine</span></li>
          <li><b>Right click</b><span>place</span></li>
          <li><b>1–6</b><span>choose block</span></li>
          <li><b>G</b><span>flip gravity</span></li>
          <li><b>H</b><span>all controls</span></li>
          <li><b>R</b><span>restart</span></li>
        </ul>
        <button class="play" type="button" data-action="start">Click to play</button>
        ${titleBestLine(state)}
        <p class="fine">Three lives: the void below and the void above each cost one.</p>
      </div>`;
  }

  function winCard(state) {
    const allShards = state.moonshards >= TOTAL_MOONSHARDS;
    return `
      <div class="card win-card">
        <p class="eyebrow">${TOTAL_SUNSTONES} of ${TOTAL_SUNSTONES} sunstones · ${state.moonshards} of ${TOTAL_MOONSHARDS} moonshards</p>
        <h1 class="logo">DAYLIGHT</h1>
        <p class="tagline">Both islands, both gravities, every stone.</p>
        <dl class="stats">
          <div><dt>Time</dt><dd>${formatTime(state.time)}</dd></div>
          <div><dt>Best time</dt><dd class="best-time">${bestTimeLine(state)}</dd></div>
          <div><dt>Moonshards</dt><dd>${state.moonshards} / ${TOTAL_MOONSHARDS}</dd></div>
          <div><dt>Gravity flips</dt><dd>${state.flips}</dd></div>
          <div><dt>Blocks mined</dt><dd>${state.mined}</dd></div>
          <div><dt>Blocks placed</dt><dd>${state.placed}</dd></div>
        </dl>
        <p class="fine">${allShards ? 'Every moonshard found: a perfect daylight.' : 'The three moonshards are still out there, if you can turn over enough sky.'}</p>
        <button class="play" type="button" data-action="restart">Play again (R)</button>
      </div>`;
  }

  function overCard(state) {
    return `
      <div class="card over-card">
        <p class="eyebrow">the void kept you</p>
        <h1 class="logo small">GAME OVER</h1>
        <p class="tagline">Three falls, and the sky closed over.</p>
        <dl class="stats">
          <div><dt>Sunstones</dt><dd>${state.sunstones} / ${TOTAL_SUNSTONES}</dd></div>
          <div><dt>Moonshards</dt><dd>${state.moonshards} / ${TOTAL_MOONSHARDS}</dd></div>
          <div><dt>Time</dt><dd>${formatTime(state.time)}</dd></div>
          <div><dt>Blocks mined</dt><dd>${state.mined}</dd></div>
        </dl>
        <button class="play" type="button" data-action="restart">Press R to start again</button>
      </div>`;
  }

  function cardFor(mode, state) {
    if (mode === MODE_TITLE) return titleCard(state);
    if (mode === MODE_WON) return winCard(state);
    if (mode === MODE_OVER) return overCard(state);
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
        dom.overlay.innerHTML = cardFor(state.mode, state);
        dom.overlay.classList.add('show');
        dom.overlay.setAttribute('aria-hidden', 'false');
        document.body.classList.remove('playing');
        dom.help.classList.remove('show');
        dom.help.setAttribute('aria-hidden', 'true');
        shown.help = false;
      }
    }

    if (state.sunstones !== shown.sunstones) {
      dom.stoneCount.textContent = String(state.sunstones);
      stonePips.forEach((pip, index) => pip.classList.toggle('lit', index < state.sunstones));
      shown.sunstones = state.sunstones;
    }

    if (state.moonshards !== shown.moonshards) {
      dom.shardCount.textContent = String(state.moonshards);
      shardPips.forEach((pip, index) => pip.classList.toggle('lit', index < state.moonshards));
      shown.moonshards = state.moonshards;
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

    const helpOpen = state.mode === MODE_PLAY && state.helpOpen === true;
    if (helpOpen !== shown.help) {
      dom.help.classList.toggle('show', helpOpen);
      dom.help.setAttribute('aria-hidden', helpOpen ? 'false' : 'true');
      shown.help = helpOpen;
    }

    // The flip flash: rose when the sky begins pulling up, mint when it lets you fall, fading
    // over FLIP_FLASH_TIME. The colour only changes when the direction does.
    if (state.flashUp !== shown.flashUp) {
      shown.flashUp = state.flashUp;
      dom.flash.classList.toggle('up', state.flashUp === true);
      dom.flash.classList.toggle('down', state.flashUp === false);
    }
    const flash = state.flashLeft > 0 ? Math.min(1, state.flashLeft / FLIP_FLASH_TIME) : 0;
    dom.flash.style.opacity = (flash * 0.8).toFixed(3);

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
