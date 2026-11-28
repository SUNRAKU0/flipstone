// Flipstone's shared numbers and its block catalog. Everything that shapes how the
// islands look, how heavy the player feels and what the hotbar offers lives here, so
// the world builder, the mesher and the physics all read from one place.

export const CHUNK = 16;
export const WORLD_X = 64;
export const WORLD_Y = 96;
export const WORLD_Z = 64;

// Block ids. 0 is empty air; 1..6 are the six blocks a player can carry, and the flip
// pad is scenery the world builder plants (never in the hotbar).
export const AIR = 0;
export const SOD = 1;
export const SLATE = 2;
export const CINDER = 3;
export const PRISM = 4;
export const VOIDWOOD = 5;
export const CHALK = 6;
export const PAD = 7;

// Face order throughout the game: +x, -x, +y, -y, +z, -z.
// Tile numbers index the generated 16px atlas laid out in mesher.js.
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

export function isSolidId(id) {
  return id !== AIR && BLOCKS[id] !== undefined && BLOCKS[id] !== null;
}

export function isGlassId(id) {
  return id === PRISM;
}

// Movement and camera tuning.
export const WALK_SPEED = 5.2;
export const GROUND_ACCEL = 46;
export const AIR_ACCEL = 16;
export const FRICTION = 12;
export const GRAVITY = 22;
export const JUMP_SPEED = 8.6;
// The blocks are a full metre, so the walker steps over one whole block's lip; a taller wall
// still stops it, which keeps stairs worth building.
export const STEP_HEIGHT = 1.0;
export const PLAYER_HALF = 0.3;
export const PLAYER_HEIGHT = 1.75;
export const EYE_HEIGHT = 1.6;
export const REACH = 6.5;
export const MOUSE_SENSITIVITY = 0.0022;
export const PAD_COOLDOWN = 0.9;

// The world's two floating islands and the twelve sunstones.
export const TOTAL_SUNSTONES = 12;
export const START_LIVES = 3;
export const FALL_LIMIT_LOW = -12;
export const FALL_LIMIT_HIGH = 118;
