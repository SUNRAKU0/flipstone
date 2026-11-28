// The walker: a box that falls along whichever way gravity currently pulls, collides with the
// voxel grid on each axis, steps over a one-block lip, and jumps away from the surface it
// stands on. `gravity` is signed: positive pulls toward -y (the lowland), negative toward +y
// (the sky island's underside), so "grounded" is exactly `velocity.y * gravity < 0`.

import {
  GRAVITY,
  PLAYER_HALF,
  PLAYER_HEIGHT,
  STEP_HEIGHT,
  JUMP_SPEED,
  WALK_SPEED,
  GROUND_ACCEL,
  AIR_ACCEL,
  EYE_HEIGHT,
} from './config.js';

const EPS = 1e-4;
const MAX_SUBSTEP = 0.2;
const MAX_SPEED = 44;

const approach = (value, target, maxDelta) => {
  const delta = target - value;
  if (Math.abs(delta) <= maxDelta) return target;
  return value + Math.sign(delta) * maxDelta;
};

export function createPlayer(world) {
  const p = {
    x: 32.5,
    y: 40,
    z: 32.5,
    vx: 0,
    vy: 0,
    vz: 0,
    gravity: GRAVITY,
    grounded: false,
    yaw: 0,
    pitch: 0,
  };

  /** Whether the player's box at (x, y, z) overlaps any solid block. */
  function blocked(x, y, z) {
    const minX = Math.floor(x - PLAYER_HALF + EPS);
    const maxX = Math.floor(x + PLAYER_HALF - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + PLAYER_HEIGHT - EPS);
    const minZ = Math.floor(z - PLAYER_HALF + EPS);
    const maxZ = Math.floor(z + PLAYER_HALF - EPS);
    for (let cy = minY; cy <= maxY; cy += 1) {
      for (let cz = minZ; cz <= maxZ; cz += 1) {
        for (let cx = minX; cx <= maxX; cx += 1) {
          if (world.isSolid(cx, cy, cz)) return true;
        }
      }
    }
    return false;
  }

  /** Whether the box is pressed against a surface in the direction gravity pulls. */
  function supported() {
    const pull = -Math.sign(p.gravity || 1);
    return blocked(p.x, p.y + pull * 0.02, p.z);
  }

  function setPosition(x, y, z) {
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.grounded = false;
  }

  /** Put the walker back at a spawn point with gravity pulling down again. */
  function respawnAt(spawn) {
    setPosition(spawn.x, spawn.y, spawn.z);
    p.gravity = GRAVITY;
  }

  /** Slide along one horizontal axis, lifting over a lip when the ground allows it. */
  function moveHorizontal(dt) {
    const away = Math.sign(p.gravity || 1); // +1 with normal gravity: a step lifts the box
    const dx = p.vx * dt;
    if (dx !== 0) {
      if (!blocked(p.x + dx, p.y, p.z)) p.x += dx;
      else {
        const lift = p.y + away * STEP_HEIGHT;
        if (p.grounded && !blocked(p.x, lift, p.z) && !blocked(p.x + dx, lift, p.z)) {
          p.y = lift;
          p.x += dx;
        } else {
          p.vx = 0;
        }
      }
    }
    const dz = p.vz * dt;
    if (dz !== 0) {
      if (!blocked(p.x, p.y, p.z + dz)) p.z += dz;
      else {
        const lift = p.y + away * STEP_HEIGHT;
        if (p.grounded && !blocked(p.x, lift, p.z) && !blocked(p.x, lift, p.z + dz)) {
          p.y = lift;
          p.z += dz;
        } else {
          p.vz = 0;
        }
      }
    }
  }

  function moveVertical(dt) {
    const dy = p.vy * dt;
    if (dy === 0) {
      if (p.grounded) p.grounded = supported();
      return;
    }
    const nextY = p.y + dy;
    if (!blocked(p.x, nextY, p.z)) {
      p.y = nextY;
      p.grounded = false;
      return;
    }
    const landing = p.vy * p.gravity < 0; // moving the way gravity pulls: this is a surface
    if (landing) {
      p.y = p.vy > 0
        ? Math.floor(nextY + PLAYER_HEIGHT) - PLAYER_HEIGHT - 1e-3
        : Math.floor(nextY) + 1;
      p.grounded = true;
    } else {
      p.grounded = false; // struck the far side of a block: no ground here
    }
    p.vy = 0;
    if (blocked(p.x, p.y, p.z)) p.y = nextY - dy;
  }

  /**
   * Advance one frame. `controls` carries a walk direction (forward/right in -1..1) and whether
   * jump is held. Gravity's sign decides which way the walker falls, steps and jumps.
   */
  function update(dt, controls) {
    if (controls.flipped) {
      p.vy = 0;
      p.grounded = false;
    }
    const sin = Math.sin(p.yaw);
    const cos = Math.cos(p.yaw);
    let ix = -sin * controls.forward + cos * controls.right;
    let iz = -cos * controls.forward - sin * controls.right;
    const length = Math.hypot(ix, iz);
    if (length > 1) {
      ix /= length;
      iz /= length;
    }
    const accel = (p.grounded ? GROUND_ACCEL : AIR_ACCEL) * dt;
    p.vx = approach(p.vx, ix * WALK_SPEED, accel);
    p.vz = approach(p.vz, iz * WALK_SPEED, accel);

    if (controls.jump && p.grounded) {
      p.vy = Math.sign(p.gravity || 1) * JUMP_SPEED; // away from the standing surface
      p.grounded = false;
    }
    p.vy -= p.gravity * dt;
    if (p.vy > MAX_SPEED) p.vy = MAX_SPEED;
    if (p.vy < -MAX_SPEED) p.vy = -MAX_SPEED;

    const distance = Math.max(Math.abs(p.vx), Math.abs(p.vy), Math.abs(p.vz)) * dt;
    const steps = Math.min(10, Math.max(1, Math.ceil(distance / MAX_SUBSTEP)));
    const slice = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      moveHorizontal(slice);
      moveVertical(slice);
    }
    if (blocked(p.x, p.y, p.z)) {
      // Never leave the walker wedged inside a block: ease it back out along gravity.
      p.y -= Math.sign(p.gravity || 1) * 0.05;
    }
  }

  /** Whether a whole cell overlaps the player's box (no placing a block inside yourself). */
  function overlapsCell(cx, cy, cz) {
    return (
      cx + 1 > p.x - PLAYER_HALF &&
      cx < p.x + PLAYER_HALF &&
      cy + 1 > p.y &&
      cy < p.y + PLAYER_HEIGHT &&
      cz + 1 > p.z - PLAYER_HALF &&
      cz < p.z + PLAYER_HALF
    );
  }

  /** The point the camera looks from. */
  function eye(out) {
    out.x = p.x;
    out.y = p.y + EYE_HEIGHT;
    out.z = p.z;
    return out;
  }

  /** The unit vector the camera looks along, from yaw and pitch. */
  function lookDirection(out) {
    const cosPitch = Math.cos(p.pitch);
    out.x = -Math.sin(p.yaw) * cosPitch;
    out.y = Math.sin(p.pitch);
    out.z = -Math.cos(p.yaw) * cosPitch;
    return out;
  }

  /** The middle of the body, where sunstones are picked up. */
  function center(out) {
    out.x = p.x;
    out.y = p.y + PLAYER_HEIGHT * 0.5;
    out.z = p.z;
    return out;
  }

  p.blocked = blocked;
  p.supported = supported;
  p.setPosition = setPosition;
  p.respawnAt = respawnAt;
  p.update = update;
  p.overlapsCell = overlapsCell;
  p.eye = eye;
  p.lookDirection = lookDirection;
  p.center = center;
  return p;
}
