// Flipstone's constants: the block palette, the world size, the body's physics and the goal.
// Every block is original to this game (named and coloured here, never borrowed).

export const WORLD = { X: 80, Y: 72, Z: 80 };

/** Block ids; 0 is empty air. */
export const BLOCK = {
  AIR: 0,
  SOD: 1,
  SLATE: 2,
  CINDER: 3,
  PRISM: 4,
  VOIDWOOD: 5,
  CHALK: 6,
  SKYSOD: 7,
  FLIP: 8,
};

/**
 * The palette, indexed by block id. `faces` is [top, side, bottom] so a cube reads as lit from above,
 * and `name` is what the HUD calls it.
 */
export const BLOCKS = [
  { id: 0, name: 'Air', faces: [0x000000, 0x000000, 0x000000] },
  { id: 1, name: 'Verdant Sod', faces: [0x74b04a, 0x5d9440, 0x8a6642] },
  { id: 2, name: 'Hush Slate', faces: [0x8a94a0, 0x79838f, 0x6b7480] },
  { id: 3, name: 'Cinderbrick', faces: [0xc25a3c, 0xb04f35, 0x9a4530] },
  { id: 4, name: 'Prismglass', faces: [0xafeef5, 0x93dbe6, 0x82ccd8] },
  { id: 5, name: 'Voidwood', faces: [0x8a63b8, 0x6e4d96, 0x5d3f80] },
  { id: 6, name: 'Chalkrock', faces: [0xefe8d4, 0xded6c1, 0xccc4b0] },
  { id: 7, name: 'Skymoss', faces: [0x54d2bb, 0x3fae9a, 0x3fae9a] },
  { id: 8, name: 'Flip Pad', faces: [0xff74dc, 0xd63fb0, 0xb62f96] },
];

/** The six blocks the player can place, in hotbar order (keys 1-6). */
export const HOTBAR = [BLOCK.SOD, BLOCK.SLATE, BLOCK.CINDER, BLOCK.PRISM, BLOCK.VOIDWOOD, BLOCK.CHALK];

/** How many sunstones end the run. */
export const SUNSTONE_TOTAL = 12;
/** Falls allowed before the run ends. */
export const START_LIVES = 3;

/** The body: a 0.6-wide, 1.75-tall box with its feet at `pos`. */
export const BODY = { width: 0.6, height: 1.75, eye: 1.58 };

export const PHYSICS = {
  walk: 5.6,
  sprint: 8.4,
  accel: 14,
  airAccel: 6,
  gravity: 27,
  jump: 8.8,
  maxFall: 34,
  reach: 6.2,
  stepUp: 1.02,
};

/** Camera and view. */
export const VIEW = { fov: 78, near: 0.08, far: 300, sensitivity: 0.0022 };

/** Where the islands sit. */
export const ISLANDS = {
  lowland: { x: 40, z: 40, radius: 26, top: 18 },
  sky: { x: 42, z: 38, radius: 21, underside: 48 },
};

export const COLORS = {
  skyLow: 0xbfe6da,
  skyHigh: 0x1d5470,
  skyUpLow: 0xd79dc4,
  skyUpHigh: 0x2a1038,
  glow: 0xffd9a0,
  glowUp: 0x9be8ff,
  fog: 0xb2ded4,
  fogUp: 0xcf9bc0,
  sunstone: 0xffd45c,
  sunstoneGlow: 0xffb347,
};
