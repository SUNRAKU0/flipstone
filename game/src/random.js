// Seeded randomness and cheap value noise, so every island is the same island for a given seed.

/** A small, fast, seeded PRNG (mulberry32) returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hash of a lattice point to [0, 1), used by the noise below. */
function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const fade = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth 2D value noise in [0, 1). */
export function noise2(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const tx = fade(x - xi);
  const ty = fade(y - yi);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

/** Two octaves of noise, for shapes that need both a broad and a fine wobble. */
export function fbm2(x, y, seed) {
  return noise2(x, y, seed) * 0.65 + noise2(x * 2.3 + 7, y * 2.3 - 3, seed + 91) * 0.35;
}

/** A deterministic pick from a list, given a [0, 1) roll. */
export function pick(list, roll) {
  return list[Math.min(list.length - 1, Math.floor(roll * list.length))];
}
