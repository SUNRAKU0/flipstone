// The walking body: a box that falls whichever way gravity points, steps over one-block lips and
// stops against blocks on all six sides. Reversing gravity reverses every one of those rules.

import { BODY, PHYSICS } from './config.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Player {
  constructor(world) {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.gravity = 1; // +1 falls down, -1 falls up
    this.onGround = false;
    this.respawn(world.spawn, 1, 0);
  }

  respawn(spawn, gravity = 1, yaw = 0) {
    this.pos.x = spawn.x;
    this.pos.y = spawn.y;
    this.pos.z = spawn.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.gravity = gravity;
    this.yaw = yaw;
    this.pitch = gravity > 0 ? -0.1 : 0.1;
    this.onGround = false;
    this.walked = 0;
  }

  eyePosition() {
    return { x: this.pos.x, y: this.pos.y + BODY.eye, z: this.pos.z };
  }

  /** The body's axis-aligned box, a hair inside its cells so touching blocks count as contact. */
  collides(world) {
    const half = BODY.width / 2;
    const pad = 1e-3;
    return world.solidInBox(
      this.pos.x - half + pad,
      this.pos.y + pad,
      this.pos.z - half + pad,
      this.pos.x + half - pad,
      this.pos.y + BODY.height - pad,
      this.pos.z + half - pad,
    );
  }

  /** Whether a block at (bx, by, bz) would intersect the body (used before placing). */
  overlapsBlock(bx, by, bz) {
    const half = BODY.width / 2;
    return (
      this.pos.x + half > bx &&
      this.pos.x - half < bx + 1 &&
      this.pos.y + BODY.height > by &&
      this.pos.y < by + 1 &&
      this.pos.z + half > bz &&
      this.pos.z - half < bz + 1
    );
  }

  update(dt, world, move, jump) {
    const step = clamp(dt, 0, 0.05);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);

    // Camera-relative wish direction on the horizontal plane.
    let wishX = -sin * move.forward + cos * move.right;
    let wishZ = -cos * move.forward - sin * move.right;
    const length = Math.hypot(wishX, wishZ);
    if (length > 1e-4) {
      wishX /= length;
      wishZ /= length;
    } else {
      wishX = wishZ = 0;
    }

    const speed = move.sprint ? PHYSICS.sprint : PHYSICS.walk;
    const accel = this.onGround ? PHYSICS.accel : PHYSICS.airAccel;
    const blend = 1 - Math.exp(-accel * step);
    this.vel.x += (wishX * speed - this.vel.x) * blend;
    this.vel.z += (wishZ * speed - this.vel.z) * blend;

    if (jump && this.onGround) {
      this.vel.y = -this.gravity * PHYSICS.jump;
      this.onGround = false;
    }

    this.vel.y -= this.gravity * PHYSICS.gravity * step;
    this.vel.y = clamp(this.vel.y, -PHYSICS.maxFall, PHYSICS.maxFall);

    const movedX = this.moveAxis(world, 'x', this.vel.x * step);
    if (!movedX) this.vel.x = 0;
    const movedZ = this.moveAxis(world, 'z', this.vel.z * step);
    if (!movedZ) this.vel.z = 0;

    this.onGround = false;
    const beforeY = this.pos.y;
    this.pos.y += this.vel.y * step;
    if (this.collides(world)) {
      this.pos.y = beforeY;
      // Pressed into a surface: falling down under normal gravity, or up under reversed gravity.
      if (this.vel.y * this.gravity < 0) this.onGround = true;
      this.vel.y = 0;
    }

    this.walked += Math.hypot(this.vel.x, this.vel.z) * step;
    this.pitch = clamp(this.pitch, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
  }

  moveAxis(world, axis, delta) {
    if (delta === 0) return true;
    this.pos[axis] += delta;
    if (!this.collides(world)) return true;

    // A one-block lip is stepped over rather than stopped by, but only while grounded.
    if (this.onGround) {
      const startY = this.pos.y;
      this.pos.y += PHYSICS.stepUp;
      if (!this.collides(world)) return true;
      this.pos.y = startY;
    }

    this.pos[axis] -= delta;
    return false;
  }

  /** Whether the body is standing on a block (or ceiling) at this moment. */
  isGrounded(world) {
    const half = BODY.width / 2;
    const probeY = this.gravity > 0 ? this.pos.y - 0.06 : this.pos.y + BODY.height + 0.06;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = this.pos.x + dx * (half - 0.05);
        const z = this.pos.z + dz * (half - 0.05);
        if (world.solid(Math.floor(x), Math.floor(probeY), Math.floor(z))) return true;
      }
    }
    return false;
  }
}
