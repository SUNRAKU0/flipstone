// The voxel world: a green lowland with a mirrored sky island hanging above it, plus the sunstone
// and flip-pad spots the rest of the game reads. All generation is seeded, so a seed is a place.

import { BLOCK, ISLANDS, WORLD } from './config.js';
import { fbm2, mulberry32, noise2 } from './random.js';

const { X: WX, Y: WY, Z: WZ } = WORLD;

export class World {
  constructor(seed = 1) {
    this.seed = seed | 0;
    this.data = new Uint8Array(WX * WY * WZ);
    this.pads = [];
    this.sunstones = [];
    this.spawn = { x: 40.5, y: 30, z: 40.5 };
    this.generate();
  }

  // ---------------------------------------------------------------- storage
  index(x, y, z) {
    return (y * WZ + z) * WX + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < WX && y < WY && z < WZ;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return BLOCK.AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  solid(x, y, z) {
    return this.get(x, y, z) !== BLOCK.AIR;
  }

  /** Any solid block inside an axis-aligned box of block space. */
  solidInBox(minX, minY, minZ, maxX, maxY, maxZ) {
    const x0 = Math.floor(minX), x1 = Math.floor(maxX);
    const y0 = Math.floor(minY), y1 = Math.floor(maxY);
    const z0 = Math.floor(minZ), z1 = Math.floor(maxZ);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- the islands
  generate() {
    this.carveLowland();
    this.carveSkyIsland();
    this.carveSkyRocks();
    this.plantGroves();
    this.raiseWatchtower();
    this.placePads();
    this.scatterSunstones();
    this.spawn = this.spawnOnLowland();
  }

  /** A domed, wobbling island of sod over slate, floating with nothing beneath it. */
  carveLowland() {
    const { x: cx, z: cz, radius, top: baseTop } = ISLANDS.lowland;
    for (let z = 1; z < WZ - 1; z++) {
      for (let x = 1; x < WX - 1; x++) {
        const dx = x - cx;
        const dz = z - cz;
        const r = Math.sqrt(dx * dx + dz * dz) / radius;
        const wobble = (fbm2(x * 0.11, z * 0.11, this.seed) - 0.5) * 0.26;
        const edge = r + wobble;
        if (edge >= 1) continue;
        const dome = (1 - edge * edge) * 5.2;
        const bumps = (noise2(x * 0.17 + 40, z * 0.17 + 12, this.seed + 5) - 0.45) * 3.4;
        const surface = Math.floor(baseTop + dome + bumps);
        const thickness = 2 + Math.floor((1 - edge) * 7 + noise2(x * 0.3, z * 0.3, this.seed + 21) * 2);
        for (let y = surface; y > surface - thickness && y > 0; y--) {
          const id = y === surface ? BLOCK.SOD : y > surface - 2 ? BLOCK.SOD : BLOCK.SLATE;
          this.data[this.index(x, y, z)] = id;
        }
        // A rare seam of cinderbrick through the slate, so mining is a small gamble.
        if (noise2(x * 0.42 + 3, z * 0.42 + 9, this.seed + 44) > 0.86) {
          this.data[this.index(x, surface - 3, z)] = BLOCK.CINDER;
        }
      }
    }
  }

  /** The inverted island: a flat mossy underside to walk on, thickening upward into a lens. */
  carveSkyIsland() {
    const { x: cx, z: cz, radius, underside } = ISLANDS.sky;
    for (let z = 1; z < WZ - 1; z++) {
      for (let x = 1; x < WX - 1; x++) {
        const dx = x - cx;
        const dz = z - cz;
        const r = Math.sqrt(dx * dx + dz * dz) / radius;
        const wobble = (fbm2(x * 0.13 + 8, z * 0.13 + 3, this.seed + 77) - 0.5) * 0.2;
        const edge = r + wobble;
        if (edge >= 1) continue;
        const bottom = Math.floor(underside + (noise2(x * 0.2, z * 0.2, this.seed + 9) - 0.5) * 1.6);
        const thickness = 2 + Math.floor((1 - edge * edge) * 8);
        for (let y = bottom; y < bottom + thickness; y++) {
          let id = y === bottom ? BLOCK.SKYSOD : BLOCK.CHALK;
          if (y > bottom + 1 && noise2(x * 0.36 + 11, z * 0.36 + 31, this.seed + 61) > 0.82) id = BLOCK.PRISM;
          this.set(x, y, z, id);
        }
      }
    }
  }

  /** Two small rocks adrift between the islands, each holding a sunstone. */
  carveSkyRocks() {
    const rocks = [
      { x: 24, z: 54, y: 33, r: 3.2 },
      { x: 58, z: 22, y: 36, r: 2.8 },
    ];
    for (const rock of rocks) {
      for (let z = -5; z <= 5; z++) {
        for (let x = -5; x <= 5; x++) {
          for (let y = -3; y <= 3; y++) {
            const d = Math.sqrt(x * x + z * z + y * y * 2.4);
            if (d > rock.r) continue;
            const id = y >= 0 ? BLOCK.CHALK : BLOCK.PRISM;
            this.set(rock.x + x, rock.y + y, rock.z + z, id);
          }
        }
      }
    }
    this.rocks = rocks;
  }

  /** A few voidwood trees with sod canopies: original, blocky, and climbable. */
  plantGroves() {
    const groves = [
      { x: 31, z: 34, h: 4 },
      { x: 49, z: 46, h: 5 },
      { x: 34, z: 48, h: 3 },
      { x: 47, z: 30, h: 4 },
      { x: 26, z: 44, h: 3 },
    ];
    for (const tree of groves) {
      const ground = this.findLowlandTop(tree.x, tree.z);
      if (ground < 0) continue;
      for (let i = 1; i <= tree.h; i++) this.set(tree.x, ground + i, tree.z, BLOCK.VOIDWOOD);
      const crown = ground + tree.h;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const ring = Math.abs(dx) + Math.abs(dz);
          if (ring > 2 || (ring === 2 && (dx === 0 || dz === 0))) continue;
          this.set(tree.x + dx, crown, tree.z + dz, BLOCK.SOD);
          if (ring <= 1) this.set(tree.x + dx, crown + 1, tree.z + dz, BLOCK.SOD);
        }
      }
      this.set(tree.x, crown + 2, tree.z, BLOCK.SOD);
    }
  }

  /** A chalk plinth with cinderbrick pillars: a landmark you can see from either island. */
  raiseWatchtower() {
    const cx = 46, cz = 33;
    const ground = this.findLowlandTop(cx, cz);
    if (ground < 0) return;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        this.set(cx + dx, ground + 1, cz + dz, BLOCK.CHALK);
      }
    }
    for (const [px, pz] of [[-2, -2], [2, -2]]) {
      for (let i = 2; i <= 5; i++) this.set(cx + px, ground + i, cz + pz, BLOCK.CINDER);
      this.set(cx + px, ground + 6, cz + pz, BLOCK.PRISM);
    }
    for (let dx = -2; dx <= 2; dx++) this.set(cx + dx, ground + 6, cz - 2, BLOCK.CINDER);
    this.tower = { x: cx, z: cz, y: ground + 1 };
  }

  findTop(x, z) {
    for (let y = WY - 1; y >= 0; y--) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  /** The lowland's surface: the highest solid block below the sky island's airspace. */
  findLowlandTop(x, z) {
    const ceiling = ISLANDS.sky.underside - 8;
    for (let y = ceiling; y >= 0; y--) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  /** Lowest solid block of the sky island's column, or -1. */
  findSkyBottom(x, z) {
    const top = this.findTop(x, z);
    if (top < ISLANDS.sky.underside - 4) return -1;
    for (let y = ISLANDS.sky.underside - 3; y <= top; y++) {
      if (this.solid(x, y, z)) return y;
    }
    return -1;
  }

  // ---------------------------------------------------------------- play furniture
  /** Flip pads sit on the lowland's grass and on the sky island's mossy ceiling. */
  placePads() {
    const lowlandSpots = [];
    for (let z = 8; z < WZ - 8; z++) {
      for (let x = 8; x < WX - 8; x++) {
        const y = this.findLowlandTop(x, z);
        if (y > 0 && y < ISLANDS.sky.underside - 10 && this.get(x, y, z) === BLOCK.SOD) {
          lowlandSpots.push({ x, y: y + 1, z });
        }
      }
    }
    const skySpots = [];
    for (let z = 8; z < WZ - 8; z++) {
      for (let x = 8; x < WX - 8; x++) {
        const bottom = this.findSkyBottom(x, z);
        if (bottom > 0 && this.get(x, bottom, z) === BLOCK.SKYSOD) {
          skySpots.push({ x, y: bottom - 1, z });
        }
      }
    }
    const rng = mulberry32(this.seed + 404);
    const chosenLow = spread(lowlandSpots, 3, 12, rng);
    const chosenSky = spread(skySpots, 3, 10, rng);
    for (const spot of [...chosenLow, ...chosenSky]) {
      this.set(spot.x, spot.y, spot.z, BLOCK.FLIP);
      this.pads.push(spot);
    }
  }

  /** Twelve sunstones: six across the lowland, six hanging under the sky island. */
  scatterSunstones() {
    const lowCandidates = [];
    const skyCandidates = [];
    const { x: scx, z: scz, radius: srad } = ISLANDS.sky;
    for (let z = 4; z < WZ - 4; z++) {
      for (let x = 4; x < WX - 4; x++) {
        const y = this.findLowlandTop(x, z);
        if (y > 0 && y < ISLANDS.sky.underside - 8 && this.get(x, y, z) === BLOCK.SOD) {
          lowCandidates.push({ x: x + 0.5, y: y + 1.35, z: z + 0.5 });
        }
        const bottom = this.findSkyBottom(x, z);
        if (bottom > 0) {
          const r = Math.hypot(x - scx, z - scz) / srad;
          if (r > 0.55 && this.get(x, bottom, z) === BLOCK.SKYSOD) {
            skyCandidates.push({ x: x + 0.5, y: bottom - 1.0, z: z + 0.5 });
          }
        }
      }
    }
    const rng = mulberry32(this.seed + 909);
    const low = spread(lowCandidates, 6, 9, rng);
    const sky = spread(skyCandidates, 6, 8, rng);
    this.sunstones = [...low, ...sky].map((spot, i) => ({ ...spot, index: i, taken: false }));
  }

  spawnOnLowland() {
    const x = 40, z = 40;
    const top = Math.max(this.findLowlandTop(x, z), ISLANDS.lowland.top);
    return { x: x + 0.5, y: top + 1.05, z: z + 0.5 };
  }
}

/** Greedy, spread-out pick: shuffle candidates, take ones far enough from those already taken. */
function spread(candidates, count, minDistance, rng) {
  const pool = candidates.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const chosen = [];
  for (let pass = 0; pass < 3 && chosen.length < count; pass++) {
    const radius = minDistance / (1 + pass);
    for (const spot of pool) {
      if (chosen.length >= count) break;
      let tooClose = false;
      for (const other of chosen) {
        if (Math.hypot(spot.x - other.x, spot.z - other.z) < radius) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) chosen.push(spot);
    }
  }
  return chosen;
}
