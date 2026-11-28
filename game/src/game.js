// Flipstone, assembled: the run's state (title, playing, won, lost), the per-frame loop, mining and
// placing, gravity flips, sunstone pickup, losing a life to the void and starting over.

import {
  BLOCK,
  BLOCKS,
  BODY,
  HOTBAR,
  PHYSICS,
  START_LIVES,
  SUNSTONE_TOTAL,
  WORLD,
} from './config.js';
import { Bleeps } from './audio.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { View } from './render.js';
import { World } from './world.js';
import { raycastVoxel } from './raycast.js';

const formatTime = (seconds) => {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export class Game {
  constructor(canvas, seed = 7) {
    this.seed = seed;
    this.canvas = canvas;
    this.world = new World(seed);
    this.view = new View(canvas);
    this.view.setWorld(this.world);
    this.view.syncSunstones(this.world);
    this.player = new Player(this.world);
    this.hud = new Hud();
    this.audio = new Bleeps();
    this.input = new Input(canvas);

    this.state = 'title';
    this.frozen = false;
    this.selected = 0;
    this.collected = 0;
    this.lives = START_LIVES;
    this.elapsed = 0;
    this.flipCooldown = 0;
    this.onPad = false;
    this.stepTimer = 0;
    this.ready = false;

    this.hud.setSunstones(0, SUNSTONE_TOTAL);
    this.hud.setLives(this.lives, START_LIVES);
    this.hud.setGravity(false);
    this.hud.showHud(false);

    this.wire();
    window.addEventListener('resize', () => this.view.resize());

    this.lastFrame = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- wiring
  wire() {
    this.input.on('flip', () => this.tryFlip());
    this.input.on('restart', () => {
      if (this.state === 'playing' || this.state === 'won' || this.state === 'lost') this.restart();
    });
    this.input.on('slot', (index) => {
      this.selected = index;
      this.hud.selectSlot(index);
    });
    this.input.on('pause', () => {
      if (this.state === 'playing' && !this.frozen) this.pause();
    });
    this.input.on('resume', () => this.resume());

    const unlock = () => this.audio.unlock();
    window.addEventListener('keydown', unlock, { once: false });
    window.addEventListener('mousedown', unlock, { once: false });

    document.getElementById('start-button').addEventListener('click', () => this.start());
    document.getElementById('win-button').addEventListener('click', () => this.restart());
    document.getElementById('lose-button').addEventListener('click', () => this.restart());
    this.canvas.addEventListener('click', () => {
      if (this.state === 'title') this.start();
      else if (this.state === 'paused') this.resume();
    });
  }

  // ---------------------------------------------------------------- states
  start() {
    this.audio.unlock();
    this.state = 'playing';
    this.hud.showHud(true);
    this.hud.showScreen(null);
    this.input.lock();
    if (!this.ready) {
      this.ready = true;
      this.hud.toast('Reach the twelve sunstones — G flips the world', 3200);
    }
  }

  pause() {
    this.state = 'paused';
    this.hud.showScreen('paused');
  }

  resume() {
    if (this.state === 'paused') {
      this.state = 'playing';
      this.hud.showScreen(null);
      this.input.lock();
    } else if (this.state === 'title') {
      this.start();
    }
  }

  restart() {
    this.world = new World(this.seed);
    this.view.setWorld(this.world);
    this.view.syncSunstones(this.world);
    this.player = new Player(this.world);
    this.collected = 0;
    this.lives = START_LIVES;
    this.elapsed = 0;
    this.flipCooldown = 0;
    this.onPad = false;
    this.ready = true;
    this.view.setGravity(1);
    this.hud.setSunstones(0, SUNSTONE_TOTAL);
    this.hud.setLives(this.lives, START_LIVES);
    this.hud.setGravity(false);
    this.hud.showHud(true);
    this.hud.showScreen(null);
    this.hud.toast('A fresh island. Twelve sunstones. Three lives.', 2400);
    this.state = 'playing';
    this.audio.unlock();
    this.audio.flip(false);
    this.input.lock();
  }

  win() {
    this.state = 'won';
    this.hud.showHud(false);
    this.hud.showScreen('win');
    document.getElementById('win-line').textContent =
      `Twelve sunstones, both islands turned inside out, in ${formatTime(this.elapsed)}. The sky island hums.`;
    this.audio.win();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  gameOver() {
    this.state = 'lost';
    this.hud.showHud(false);
    this.hud.showScreen('gameover');
    document.getElementById('lose-line').textContent =
      `You gathered ${this.collected} of ${SUNSTONE_TOTAL} sunstones before the void took you.`;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  loseLife() {
    this.lives -= 1;
    this.hud.setLives(this.lives, START_LIVES);
    this.hud.flash();
    this.audio.hurt();
    if (this.lives <= 0) {
      this.gameOver();
      return;
    }
    this.player.respawn(this.world.spawn, 1, this.player.yaw);
    this.view.setGravity(1);
    this.hud.setGravity(false);
    this.hud.toast(`The void took you — ${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left`, 2200);
  }

  // ---------------------------------------------------------------- gravity
  tryFlip() {
    if (this.state !== 'playing' || this.frozen || this.flipCooldown > 0) return;
    this.player.gravity *= -1;
    this.player.vel.y = 0;
    this.flipCooldown = 0.55;
    const upward = this.player.gravity < 0;
    this.view.setGravity(this.player.gravity);
    this.hud.setGravity(upward);
    this.hud.toast(upward ? 'GRAVITY REVERSED — falling up' : 'GRAVITY RESTORED — falling down', 1900);
    this.audio.flip(upward);
    const eye = this.player.eyePosition();
    this.view.burst(eye.x, eye.y, eye.z, upward ? 0xff6be0 : 0x6bffe0, 20, 5, -6);
  }

  // ---------------------------------------------------------------- per frame
  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000) || 0.016;
    this.lastFrame = now;

    if (!this.frozen) this.simulate(dt);
    this.updateCamera();
    this.view.update(dt, this.view.camera);
    this.view.render();
    requestAnimationFrame(this.loop);
  }

  simulate(dt) {
    if (this.state !== 'playing') return;
    this.elapsed += dt;
    this.flipCooldown = Math.max(0, this.flipCooldown - dt);

    const look = this.input.takeLook();
    this.player.yaw -= look.dx;
    this.player.pitch -= look.dy;

    const move = this.input.move();
    this.player.update(dt, this.world, move, move.jump);

    // Footsteps: quiet, and only when actually moving on the ground.
    if (this.player.onGround && Math.hypot(this.player.vel.x, this.player.vel.z) > 1.2) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.audio.step();
        this.stepTimer = 0.34;
      }
    }

    this.checkPads();
    this.checkSunstones();

    if (this.player.pos.y < -7 || this.player.pos.y > WORLD.Y + 7) {
      this.loseLife();
      return;
    }

    this.updateTarget();
    const clicks = this.input.takeClicks();
    if (clicks.mine) this.mine();
    if (clicks.place) this.place();
  }

  updateCamera() {
    const camera = this.view.camera;
    const eye = this.player.eyePosition();
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.set(this.player.pitch, this.player.yaw, 0);
  }

  aim() {
    const eye = this.player.eyePosition();
    const cosPitch = Math.cos(this.player.pitch);
    const direction = {
      x: -Math.sin(this.player.yaw) * cosPitch,
      y: Math.sin(this.player.pitch),
      z: -Math.cos(this.player.yaw) * cosPitch,
    };
    return { eye, direction };
  }

  updateTarget() {
    const { eye, direction } = this.aim();
    this.target = raycastVoxel(this.world, eye, direction, PHYSICS.reach);
    this.view.showTarget(this.target);
  }

  mine() {
    const hit = this.target;
    if (!hit) return;
    const id = this.world.get(hit.x, hit.y, hit.z);
    if (id === BLOCK.AIR) return;
    this.world.set(hit.x, hit.y, hit.z, BLOCK.AIR);
    this.view.setWorld(this.world);
    this.view.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, BLOCKS[id].faces[1], 12, 3.4, 2.6);
    this.audio.mine(id);
    this.target = null;
    this.view.showTarget(null);
  }

  place() {
    const hit = this.target;
    if (!hit) return;
    const x = hit.x + hit.normal.x;
    const y = hit.y + hit.normal.y;
    const z = hit.z + hit.normal.z;
    if (!this.world.inside(x, y, z)) return;
    if (this.world.solid(x, y, z)) return;
    if (this.player.overlapsBlock(x, y, z)) return;
    const id = HOTBAR[this.selected];
    this.world.set(x, y, z, id);
    this.view.setWorld(this.world);
    this.view.burst(x + 0.5, y + 0.5, z + 0.5, BLOCKS[id].faces[1], 8, 2.2, 1.8);
    this.audio.place(id);
  }

  /** Pads flip gravity when first stepped on, and re-arm once the player walks away. */
  checkPads() {
    let touching = false;
    for (const pad of this.world.pads) {
      if (this.world.get(pad.x, pad.y, pad.z) !== BLOCK.FLIP) continue;
      const dx = this.player.pos.x - (pad.x + 0.5);
      const dz = this.player.pos.z - (pad.z + 0.5);
      if (Math.hypot(dx, dz) > 0.78) continue;
      const feet = this.player.pos.y;
      const head = this.player.pos.y + BODY.height;
      const below = this.player.gravity > 0 && Math.abs(feet - (pad.y + 1)) < 0.4;
      const above = this.player.gravity < 0 && Math.abs(head - pad.y) < 0.4;
      if (below || above) touching = true;
    }
    if (touching && !this.onPad && this.flipCooldown <= 0) this.tryFlip();
    this.onPad = touching;
  }

  checkSunstones() {
    const half = BODY.width / 2;
    const bodyMinY = this.player.pos.y;
    const bodyMaxY = this.player.pos.y + BODY.height;
    for (const stone of this.world.sunstones) {
      if (stone.taken) continue;
      const nx = Math.max(this.player.pos.x - half, Math.min(stone.x, this.player.pos.x + half));
      const ny = Math.max(bodyMinY, Math.min(stone.y, bodyMaxY));
      const nz = Math.max(this.player.pos.z - half, Math.min(stone.z, this.player.pos.z + half));
      const distance = Math.hypot(stone.x - nx, stone.y - ny, stone.z - nz);
      if (distance > 1.25) continue;

      stone.taken = true;
      this.collected += 1;
      this.hud.setSunstones(this.collected, SUNSTONE_TOTAL);
      this.view.syncSunstones(this.world);
      this.view.burst(stone.x, stone.y, stone.z, 0xffd45c, 22, 4.2, 3.4);
      this.audio.pickup(this.collected);
      if (this.collected >= SUNSTONE_TOTAL) {
        this.win();
      } else {
        this.hud.toast(`Sunstone ${this.collected} of ${SUNSTONE_TOTAL}`, 1500);
      }
      return;
    }
  }
}
