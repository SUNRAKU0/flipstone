// Staged scenes for the entry's screenshots: ?shot=start|play|twist|win builds a world state, parks
// the camera on it and flips window.__shotReady when the frame is up.

import { BLOCK, BODY, ISLANDS, SUNSTONE_TOTAL } from './config.js';

/** Point the body at a world position from where it stands. */
function pose(game, x, y, z, target) {
  const player = game.player;
  player.pos.x = x;
  player.pos.y = y;
  player.pos.z = z;
  player.vel.x = player.vel.y = player.vel.z = 0;
  const eyeY = y + BODY.eye;
  const dx = target[0] - x;
  const dy = target[1] - eyeY;
  const dz = target[2] - z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function settle(game, delay = 500) {
  game.frozen = true;
  game.updateCamera();
  game.view.update(0.016, game.view.camera);
  game.view.render();
  setTimeout(() => {
    window.__shotReady = true;
  }, delay);
}

/** A low wall and a glass step or two, so the shots show blocks placed as well as broken. */
function raiseStones(world, ground) {
  for (let x = 33; x <= 36; x++) {
    world.set(x, ground + 1, 47, BLOCK.CINDER);
    world.set(x, ground + 2, 47, x === 36 ? BLOCK.PRISM : BLOCK.CINDER);
  }
  world.set(37, ground + 1, 46, BLOCK.PRISM);
  world.set(37, ground + 1, 45, BLOCK.PRISM);
  world.set(37, ground + 1, 44, BLOCK.CHALK);
  world.set(32, ground + 1, 45, BLOCK.VOIDWOOD);
  world.set(32, ground + 2, 45, BLOCK.VOIDWOOD);
  world.set(32, ground + 3, 45, BLOCK.SOD);
  // A dug-out pit with a slate lip, showing mining.
  for (let x = 28; x <= 30; x++) {
    for (let z = 36; z <= 38; z++) {
      world.set(x, ground, z, BLOCK.AIR);
      world.set(x, ground - 1, z, x === 29 && z === 37 ? BLOCK.CINDER : BLOCK.AIR);
    }
  }
}

export function applyShot(game, name) {
  const world = game.world;
  const hud = game.hud;

  hud.toast('', 0);
  game.state = 'playing';
  game.hud.showScreen(null);
  game.hud.showHud(true);
  game.frozen = true;

  if (name === 'start') {
    game.state = 'title';
    hud.showHud(false);
    hud.showScreen('title');
    game.view.setGravity(1);
    pose(game, 14, 33, 79, [44, 34, 32]);
    settle(game, 700);
    return;
  }

  if (name === 'play') {
    const ground = world.findLowlandTop(40, 40);
    raiseStones(world, ground);
    game.view.setWorld(world);
    game.player.gravity = 1;
    game.view.setGravity(1);
    hud.setGravity(false);
    game.collected = 3;
    hud.setSunstones(3, SUNSTONE_TOTAL);
    hud.setLives(3, 3);
    const px = 27, pz = 55;
    const gy = world.findLowlandTop(px, pz);
    pose(game, px + 0.5, gy + 1.05, pz + 0.5, [44, 32, 34]);
    settle(game, 600);
    return;
  }

  if (name === 'twist') {
    // A glass walkway built along the sky island's underside, with a cinderbrick stair hanging off it.
    let bottom = world.findSkyBottom(50, 34);
    if (bottom < 0) bottom = ISLANDS.sky.underside;
    const deck = bottom - 1;
    for (let x = 40; x <= 58; x++) {
      world.set(x, deck, 34, x % 7 === 0 ? BLOCK.CHALK : BLOCK.PRISM);
      if (x >= 48) world.set(x, deck, 35, BLOCK.PRISM);
    }
    // A stair of cinderbrick and voidwood hanging off the walkway's far end.
    for (let i = 1; i <= 4; i++) {
      world.set(41, deck - i, 34, BLOCK.CINDER);
      world.set(42, deck - i, 34, i < 4 ? BLOCK.CINDER : BLOCK.VOIDWOOD);
    }
    world.set(40, deck - 1, 35, BLOCK.SOD);
    world.set(40, deck - 2, 35, BLOCK.SOD);
    world.set(58, deck - 1, 34, BLOCK.CHALK);
    game.view.setWorld(world);
    game.view.syncSunstones(world);

    game.player.gravity = -1;
    game.view.setGravity(-1);
    hud.setGravity(true);
    game.collected = 7;
    hud.setSunstones(7, SUNSTONE_TOTAL);
    hud.setLives(2, 3);
    pose(game, 78, deck - 12, 49, [44, deck - 3, 33]);
    settle(game, 900);
    return;
  }

  if (name === 'win') {
    game.state = 'won';
    game.collected = SUNSTONE_TOTAL;
    hud.setSunstones(SUNSTONE_TOTAL, SUNSTONE_TOTAL);
    hud.showHud(false);
    hud.showScreen('win');
    document.getElementById('win-line').textContent =
      'Twelve sunstones, both islands turned inside out, in 3:47. The sky island hums.';
    game.view.setGravity(1);
    pose(game, 24, 31, 65, [45, 34, 33]);
    settle(game, 700);
    return;
  }

  settle(game, 400);
}
