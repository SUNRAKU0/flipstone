// The four hand-in scenes, each staged from the real world through the real rules: the live
// title orbit, a lowland at work (a freshly dug pit and a small build), the twist at work
// (standing on the sky island's underside with gravity pulling up), and the win card.

import { GRAVITY, PRISM, CHALK, CINDER, TOTAL_SUNSTONES, TOTAL_MOONSHARDS } from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

function surfaceTop(world, x, z) {
  return world.lowlandTopAt(x, z) + 1;
}

/** Mark off sunstones without running the pickup rules, for a still scene. */
function takeStones(game, count, skip = 0) {
  for (const stone of game.world.stones) {
    if (count <= 0) break;
    if (stone.taken) continue;
    if (skip > 0) {
      skip -= 1;
      continue;
    }
    stone.taken = true;
    game.state.sunstones += 1;
    count -= 1;
  }
}

/** Set `game` to the named scene (title, play, flip or win) and leave it ready to paint. */
export function stageShot(name, game) {
  game.backToTitle();
  const { state, player, world } = game;

  if (name === 'play') {
    state.mode = MODE_PLAY;
    const top = surfaceTop(world, 34, 37);
    player.setPosition(34.5, top + 0.02, 37.5);
    player.yaw = -0.55;
    player.pitch = 0.18;

    // A pit the player has just dug open, its inner faces bare stone and chalk.
    for (const [x, z] of [[32, 34], [33, 34], [32, 35], [33, 35], [32, 33], [33, 33]]) {
      const y = world.lowlandTopAt(x, z);
      game.breakBlock(x, y, z);
      game.breakBlock(x, y - 1, z);
      game.breakBlock(x, y - 2, z);
    }
    // And a build: cinderbrick footing, a prismglass tower, a chalk cap.
    const bx = 31;
    const bz = 40;
    const base = surfaceTop(world, bx, bz);
    game.putBlock(bx, base, bz, CINDER);
    game.putBlock(bx + 1, base, bz, CINDER);
    game.putBlock(bx, base + 1, bz, PRISM);
    game.putBlock(bx, base + 2, bz, PRISM);
    game.putBlock(bx + 1, base + 1, bz, PRISM);
    game.putBlock(bx, base + 3, bz, CHALK);

    takeStones(game, 3, 1);
    state.selected = 3;
    state.time = 96;
    state.mined = 14;
    state.placed = 6;
    state.message = 'Sunstone 3 of 12';
    state.messageLeft = 3.5;
    state.target = game.raycast();
    return;
  }

  if (name === 'flip') {
    state.mode = MODE_PLAY;
    const base = world.lowestAt(31, 33, 40);
    const ceiling = base > 0 ? base : 58;
    player.gravity = -GRAVITY;
    state.gravityUp = true;
    player.setPosition(30.5, ceiling - 1.77, 33.5);
    // Look down over the rim: dirt overhead, the built shelf beside us, the lowland floating
    // far beneath, so the turned-over view reads as height rather than as a cave roof.
    player.yaw = -2.36;
    player.pitch = -0.62;

    for (const [x, z] of [[33, 34], [33, 35], [34, 34], [34, 35]]) game.breakBlock(x, ceiling, z);
    game.putBlock(32, ceiling - 1, 35, PRISM);
    game.putBlock(33, ceiling - 1, 35, PRISM);
    game.putBlock(31, ceiling - 1, 36, CHALK);
    game.putBlock(32, ceiling - 1, 36, CHALK);
    takeStones(game, 5);
    // One moonshard found, so the second tally is visibly doing its work.
    const firstShard = world.shards[0];
    if (firstShard) firstShard.taken = true;
    state.moonshards = firstShard ? 1 : 0;
    state.selected = 3;
    state.flips = 2;
    state.time = 151;
    state.mined = 22;
    state.placed = 4;
    state.message = 'Gravity pulls up: the ceiling is a floor';
    state.messageLeft = 3.5;
    state.target = game.raycast();
    return;
  }

  if (name === 'win') {
    for (const stone of world.stones) stone.taken = true;
    for (const shard of world.shards) shard.taken = true;
    state.sunstones = TOTAL_SUNSTONES;
    state.moonshards = TOTAL_MOONSHARDS;
    state.mode = MODE_WON;
    state.time = 402;
    state.bestTime = 377;
    state.newBest = false;
    state.flips = 7;
    state.mined = 96;
    state.placed = 74;
    state.target = null;
    const top = surfaceTop(world, 32, 38);
    player.setPosition(32.5, top + 0.02, 38.5);
    player.yaw = 0.18;
    player.pitch = 0.26;
    return;
  }

  // Title: the orbit camera in render.js is the scene; the walker waits on the lowland beneath.
  if (name !== 'title') console.warn(`stageShot: no scene named "${name}", showing the title instead`);
  state.mode = MODE_TITLE;
  const top = surfaceTop(world, 37, 42);
  player.setPosition(37.5, top + 0.02, 42.5);
  player.yaw = 0.84;
  player.pitch = 0.17;
}
