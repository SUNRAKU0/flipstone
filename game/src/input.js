// Keyboard, mouse and pointer lock: held keys for walking, one-shot callbacks for everything else.

import { VIEW } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.handlers = { mine: [], place: [], flip: [], restart: [], slot: [], pause: [], resume: [] };
    this.locked = false;
    this.frameMine = false;
    this.framePlace = false;

    window.addEventListener('keydown', (event) => this.onKeyDown(event));
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousedown', (event) => this.onMouseDown(event));
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.emit('pause');
    });
    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX * VIEW.sensitivity;
      this.lookY += event.movementY * VIEW.sensitivity;
    });
  }

  on(name, handler) {
    this.handlers[name].push(handler);
  }

  emit(name, value) {
    for (const handler of this.handlers[name]) handler(value);
  }

  onKeyDown(event) {
    const code = event.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) event.preventDefault();
    if (!this.held.has(code)) {
      if (code === 'KeyG') this.emit('flip');
      if (code === 'KeyR') this.emit('restart');
      if (code.startsWith('Digit')) {
        const slot = Number(code.slice(5));
        if (slot >= 1 && slot <= 6) this.emit('slot', slot - 1);
      }
      if (code === 'Space') this.jumpPressed = true;
    }
    this.held.add(code);
  }

  onMouseDown(event) {
    if (!this.locked) {
      this.lock();
      this.emit('resume');
      return;
    }
    if (event.button === 0) this.frameMine = true;
    if (event.button === 2) this.framePlace = true;
  }

  lock() {
    if (this.canvas.requestPointerLock) this.canvas.requestPointerLock();
  }

  move() {
    const forward = (this.held.has('KeyW') ? 1 : 0) - (this.held.has('KeyS') ? 1 : 0);
    const right = (this.held.has('KeyD') ? 1 : 0) - (this.held.has('KeyA') ? 1 : 0);
    return {
      forward,
      right,
      sprint: this.held.has('ShiftLeft') || this.held.has('ShiftRight'),
      jump: this.held.has('Space'),
    };
  }

  /** Mouse movement since the last frame, consumed once. */
  takeLook() {
    const dx = this.lookX;
    const dy = this.lookY;
    this.lookX = 0;
    this.lookY = 0;
    return { dx, dy };
  }

  takeClicks() {
    const mine = this.frameMine;
    const place = this.framePlace;
    this.frameMine = false;
    this.framePlace = false;
    return { mine, place };
  }
}
