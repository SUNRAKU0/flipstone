// Every number Flipstone runs on, in one place: the world's size, the six blocks a player can
// carry, the walker's feel, the goal, the sky rings and the HUD's marks.
//
// The world builder, mesher, walker, rules and HUD all import from here, so moving a number
// here moves the whole game at once.

export const CHUNK = 16;
export const WORLD_X = 64;
export const WORLD_Y = 96;
export const WORLD_Z = 64;

// Block ids. 0 is air, 1..6 are the blocks in the hotbar, and 7 is the flip pad: scenery the
// world builder plants, never something the player can choose or mine.
export const AIR = 0;
export const SOD = 1;
export const SLATE = 2;
export const CINDER = 3;
export const PRISM = 4;
export const VOIDWOOD = 5;
export const CHALK = 6;
export const PAD = 7;

// Faces are ordered +x, -x, +y, -y, +z, -z everywhere in the game. `tiles` indexes the 4x4
// painted atlas that mesher.js draws, so grass can wear a different tile on its top than
// on its sides.
export const BLOCKS = [
  null,
  { id: SOD, name: 'Verdant Sod', color: '#67c14a', solid: true, glass: false, tiles: [1, 1, 0, 2, 1, 1] },
  { id: SLATE, name: 'Hush Slate', color: '#647488', solid: true, glass: false, tiles: [3, 3, 3, 3, 3, 3] },
  { id: CINDER, name: 'Cinderbrick', color: '#8d3b30', solid: true, glass: false, tiles: [4, 4, 4, 4, 4, 4] },
  { id: PRISM, name: 'Prismglass', color: '#8ff0e6', solid: true, glass: true, tiles: [5, 5, 5, 5, 5, 5] },
  { id: VOIDWOOD, name: 'Voidwood', color: '#5a3a70', solid: true, glass: false, tiles: [6, 6, 7, 7, 6, 6] },
  { id: CHALK, name: 'Chalkrock', color: '#e3dfcc', solid: true, glass: false, tiles: [8, 8, 8, 8, 8, 8] },
  { id: PAD, name: 'Flip Pad', color: '#ff7bd5', solid: true, glass: false, tiles: [9, 10, 9, 9, 9, 10] },
];

export const BLOCK_BY_ID = BLOCKS;
export const HOTBAR = [SOD, SLATE, CINDER, PRISM, VOIDWOOD, CHALK];

/** True for anything that stops the walker: every block, the flip pad included. */
export function isSolidId(id) {
  return id !== AIR && BLOCKS[id] !== undefined && BLOCKS[id] !== null;
}

/** Prismglass is drawn twice, faintly, so the world shows through it. */
export function isGlassId(id) {
  return id === PRISM;
}

// The walker. A little over five metres a second, a jump of about a block and a half, and a
// one-block step-up, so a block placed at your feet is a stair rather than a wall.
export const WALK_SPEED = 5.2;
export const GROUND_ACCEL = 46;
export const AIR_ACCEL = 16;
export const FRICTION = 12;
export const GRAVITY = 22;
export const JUMP_SPEED = 8.6;
export const STEP_HEIGHT = 1.0;
export const PLAYER_HALF = 0.3;
export const PLAYER_HEIGHT = 1.75;
export const EYE_HEIGHT = 1.6;
export const REACH = 6.5;
export const MOUSE_SENSITIVITY = 0.0022;
export const PAD_COOLDOWN = 0.9;

// The goal: twelve sunstones to win, three lives to spend, and three moonshards hidden where
// only turned-over gravity can carry you.
export const TOTAL_SUNSTONES = 12;
export const TOTAL_MOONSHARDS = 3;
export const START_LIVES = 3;
export const FALL_LIMIT_LOW = -12;
export const FALL_LIMIT_HIGH = 118;

// Flip rings: hoops hanging in the sky between the islands. Falling or flying through a hoop's
// mouth turns gravity over, then the hoop rests for a moment so one crossing is one flip.
export const RING_COUNT = 3;
export const RING_RADIUS = 1.55;
export const RING_COOLDOWN = 1.2;

// How long the soft screen wash after a flip lasts, in seconds.
export const FLIP_FLASH_TIME = 0.4;

// The HUD's toasts, keyed by the sunstone tally that raises them.
export const MILESTONES = {
  4: 'Four sunstones: the lowland is waking up',
  8: 'Eight sunstones: the sky island is within reach',
  12: 'Twelve sunstones: daylight over both islands',
};

// The localStorage key that remembers the fastest win in this browser.
export const BEST_TIME_KEY = 'flipstone.bestTime';
