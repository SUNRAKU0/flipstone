// The overlay: sunstone tally, lives, which way gravity pulls, the six-block palette and short
// messages for the things that just happened.

import { BLOCKS, HOTBAR } from './config.js';

const hex = (value) => `#${value.toString(16).padStart(6, '0')}`;

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.sunValue = document.getElementById('sun-value');
    this.sunFill = document.getElementById('sun-fill');
    this.lifeValue = document.getElementById('life-value');
    this.gravityValue = document.getElementById('gravity-value');
    this.gravityStat = document.getElementById('gravity-stat');
    this.hotbar = document.getElementById('hotbar');
    this.toastEl = document.getElementById('toast');
    this.flashEl = document.getElementById('flash');
    this.screens = {
      title: document.getElementById('title'),
      paused: document.getElementById('paused'),
      win: document.getElementById('win'),
      gameover: document.getElementById('gameover'),
    };
    this.toastTimer = 0;
    this.slots = [];
    this.buildHotbar();
  }

  buildHotbar() {
    HOTBAR.forEach((id, index) => {
      const block = BLOCKS[id];
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML = `
        <div class="swatch" style="background:${hex(block.faces[0])}"></div>
        <div class="label">${block.name}</div>
        <div class="num">${index + 1}</div>
      `;
      this.hotbar.appendChild(slot);
      this.slots.push(slot);
    });
    this.selectSlot(0);
  }

  selectSlot(index) {
    this.slots.forEach((slot, i) => slot.classList.toggle('active', i === index));
    this.selected = index;
  }

  setSunstones(count, total) {
    this.sunValue.textContent = `${count} / ${total}`;
    this.sunFill.style.width = `${(count / total) * 100}%`;
  }

  setLives(lives, max) {
    this.lifeValue.textContent = lives > 0 ? '◆'.repeat(lives) + '◇'.repeat(max - lives) : '—';
  }

  setGravity(flipped) {
    this.gravityValue.textContent = flipped ? '▲ skyward' : '▼ groundward';
    this.gravityStat.classList.toggle('upside', flipped);
  }

  showHud(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  showScreen(name) {
    for (const [key, element] of Object.entries(this.screens)) {
      element.classList.toggle('hidden', key !== name);
    }
  }

  toast(text, duration = 1800) {
    const el = this.toastEl;
    el.textContent = text;
    el.classList.remove('show');
    // Force a restyle so a repeated message re-animates.
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  flash() {
    const el = this.flashEl;
    el.style.transition = 'none';
    el.style.opacity = '0.55';
    void el.offsetWidth;
    el.style.transition = 'opacity 0.5s ease';
    el.style.opacity = '0';
  }
}
