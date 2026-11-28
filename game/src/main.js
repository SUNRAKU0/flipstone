// Entry point: build the game, then either play it or stage a screenshot scene from the query.

import { Game } from './game.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('stage');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;

const game = new Game(canvas, seed);
window.__flipstone = game;

const shot = params.get('shot');
if (shot) {
  // Give the first frames a chance to compile shaders before the scene is staged.
  requestAnimationFrame(() => requestAnimationFrame(() => applyShot(game, shot)));
} else {
  window.__shotReady = false;
}
