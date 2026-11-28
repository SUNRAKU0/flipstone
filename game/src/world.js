// The two islands of Flipstone: a green lowland floating in the sky and, far above it,
// a second island hanging upside down. This module owns the voxel data (16^3 sections),
// the island generator, the flip pads and the twelve sunstone spots. It holds plain
// numbers, so the player, the mesher and the renderer can all share it.

import {
  AIR,
  TOTAL_SUNSTONES,
  SOD,
  SLATE,
  CINDER,
  PRISM,
  VOIDWOOD,
  CHALK,
  PAD,
  CHUNK,
  WORLD_X,
  WORLD_Y,
  WORLD_Z,
} from './config.js';
import { mulberry32, fbm2 } from './random.js';

// Sections are looked up once per block face while meshing, so their key is a number: cx and cz
// take two bits, cy three, which covers this world's 4 x 6 x 4 sections with room to spare. A
// string key would allocate on every lookup and hand the collector megabytes of garbage.
const sectionKey = (cx, cy, cz) => (cx & 3) | ((cz & 3) << 2) | ((cy & 7) << 4);
const voxelIndex = (x, y, z) => (x & 15) | ((z & 15) << 4) | ((y & 15) << 8);

// The lowland is the lower body of blocks and the sky island the upper one; the two never meet.
// Naming the split lets a column scan start at the right end and stop short of the other island
// instead of walking all 96 rows of the world every time.
const LOWLAND_CEILING = 46;
const SKY_SCAN_FROM = 40;

export class World {
  constructor(seed = 7) {
    this.seed = seed | 0;
    this.sections = new Map();
    this.pads = [];
    this.stones = [];
    this.spawn = { x: 32.5, y: 30, z: 32.5 };
  }

  getBlock(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return AIR;
    const section = this.sections.get(sectionKey(x >> 4, y >> 4, z >> 4));
    if (!section) return AIR;
    return section[voxelIndex(x, y, z)];
  }

  // Sets a block and returns the sections whose faces may have changed.
  setBlock(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return [];
    const cx = x >> 4;
    const cy = y >> 4;
    const cz = z >> 4;
    const key = sectionKey(cx, cy, cz);
    let section = this.sections.get(key);
    if (!section) {
      if (id === AIR) return [];
      section = new Uint8Array(CHUNK * CHUNK * CHUNK);
      this.sections.set(key, section);
    }
    section[voxelIndex(x, y, z)] = id;
    return [{ cx, cy, cz }];
  }

  isSolid(x, y, z) {
    return this.getBlock(x, y, z) !== AIR;
  }

  /** The walkable lowland surface at a column, ignoring the island overhead. */
  lowlandTopAt(x, z, ceiling = LOWLAND_CEILING) {
    for (let y = ceiling; y >= 0; y -= 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  highestAt(x, z) {
    for (let y = WORLD_Y - 1; y >= 0; y -= 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  lowestAt(x, z, from = SKY_SCAN_FROM) {
    for (let y = from; y < WORLD_Y; y += 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  // ---------------------------------------------------------------------------
  // Generation
  // ---------------------------------------------------------------------------

  generate() {
    this.sections.clear();
    this.pads = [];
    this.stones = [];
    const rand = mulberry32(this.seed);
    const seed = this.seed;

    // --- The lowland: a soft green plate with a tapering rock underside. ---
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const nx = (x - 31.5) / 19.5;
        const nz = (z - 31.5) / 17.5;
        const wobble = (fbm2(x * 0.13 + 11, z * 0.13 + 4, seed) - 0.5) * 0.26;
        const edge = nx * nx + nz * nz + wobble;
        if (edge > 1) continue;
        const rise = fbm2(x * 0.075 + 3, z * 0.075 + 9, seed + 17) * 3.4;
        const top = 21 + Math.round(rise);
        const depth = 4 + Math.round(8 * (1 - edge)) + Math.round(fbm2(x * 0.2, z * 0.2, seed + 5) * 2);
        for (let y = top - depth; y <= top; y += 1) {
          let id = SLATE;
          if (y === top) id = SOD;
          else if (y < top - depth + 2) id = CHALK;
          const vein = fbm2(x * 0.24 + y * 0.55, z * 0.24 + y * 0.2, seed + 41);
          if (id === SLATE && vein > 0.74) id = CINDER;
          const pocket = fbm2(x * 0.11 + 30, z * 0.11 + y * 0.7, seed + 66);
          if (id === SLATE && pocket > 0.865) id = PRISM;
          this.setBlock(x, y, z, id);
        }
        // A thin grass lip over the edge so the island reads as a shelf in the air.
        if (edge > 0.9 && this.isSolid(x, top - 1, z)) this.setBlock(x, top, z, SOD);
      }
    }

    // --- The sky island: the same idea mirrored, grass on its underside. ---
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const nx = (x - 31.5) / 15.5;
        const nz = (z - 31.5) / 13.5;
        const wobble = (fbm2(x * 0.16 + 21, z * 0.16 + 14, seed + 3) - 0.5) * 0.24;
        const edge = nx * nx + nz * nz + wobble;
        if (edge > 1) continue;
        const base = 58 - Math.round(fbm2(x * 0.1 + 8, z * 0.1 + 2, seed + 23) * 2.4);
        const thickness = 5 + Math.round(6 * (1 - edge)) + Math.round(fbm2(x * 0.19, z * 0.19, seed + 31) * 2);
        for (let y = base; y <= base + thickness; y += 1) {
          let id = SLATE;
          if (y === base) id = SOD;
          else if (y > base + thickness - 2) id = CHALK;
          const vein = fbm2(x * 0.2 + y * 0.4, z * 0.2, seed + 71);
          if (id === SLATE && vein > 0.78) id = CINDER;
          this.setBlock(x, y, z, id);
        }
      }
    }

    this.decorateLowland(rand);
    this.decorateSky(rand);

    // Pads sit flush in the walking surface of both islands.
    this.addPad(32, 24, false);
    this.addPad(24, 40, false);
    this.addPad(32, 27, true);
    this.addPad(39, 37, true);

    this.spawn = { x: 32.5, y: this.lowlandTopAt(32, 33) + 1.01, z: 33.5 };
    this.placeSunstones();
    return this;
  }

  decorateLowland(rand) {
    // A cinderbrick ruin: two pillars and a lintel near the west shore.
    const bx = 23;
    const bz = 28;
    const by = this.lowlandTopAt(bx, bz) + 1;
    for (let i = 0; i < 4; i += 1) {
      this.setBlock(bx, by + i, bz, CINDER);
      this.setBlock(bx + 5, by + i, bz, CINDER);
      if (i === 2) {
        for (let k = 1; k < 5; k += 1) this.setBlock(bx + k, by + i, bz, CINDER);
      }
    }
    this.setBlock(bx + 2, by + 3, bz, PRISM);
    this.setBlock(bx + 3, by + 3, bz, PRISM);

    // A voidwood grove with prismglass crowns.
    const grove = [
      [26, 38],
      [30, 43],
      [38, 26],
    ];
    for (const [gx, gz] of grove) {
      const gy = this.lowlandTopAt(gx, gz);
      const height = 3 + Math.floor(rand() * 2);
      for (let i = 1; i <= height; i += 1) this.setBlock(gx, gy + i, gz, VOIDWOOD);
      const crown = gy + height + 1;
      this.setBlock(gx, crown, gz, PRISM);
      this.setBlock(gx + 1, crown, gz, PRISM);
      this.setBlock(gx - 1, crown, gz, PRISM);
      this.setBlock(gx, crown, gz + 1, PRISM);
      this.setBlock(gx, crown, gz - 1, PRISM);
      this.setBlock(gx, crown + 1, gz, PRISM);
    }

    // Chalk boulders and a small cinderbrick pedestal under one sunstone.
    for (let i = 0; i < 7; i += 1) {
      const x = 18 + Math.floor(rand() * 28);
      const z = 18 + Math.floor(rand() * 28);
      const y = this.lowlandTopAt(x, z);
      if (y < 0) continue;
      this.setBlock(x, y + 1, z, CHALK);
      if (rand() > 0.5) this.setBlock(x + 1, y + 1, z, CHALK);
    }
    const px = 34;
    const pz = 30;
    const py = this.lowlandTopAt(px, pz);
    this.setBlock(px, py + 1, pz, CINDER);
    this.setBlock(px, py + 2, pz, CINDER);
    this.setBlock(px, py + 3, pz, CHALK);
  }

  decorateSky(rand) {
    // Trees grow downward here, crowns hanging toward the lowland.
    const grove = [
      [25, 30],
      [36, 25],
      [28, 37],
    ];
    for (const [gx, gz] of grove) {
      const base = this.lowestAt(gx, gz);
      if (base < 0) continue;
      const height = 3 + Math.floor(rand() * 2);
      for (let i = 1; i <= height; i += 1) this.setBlock(gx, base - i, gz, VOIDWOOD);
      const crown = base - height - 1;
      this.setBlock(gx, crown, gz, PRISM);
      this.setBlock(gx + 1, crown, gz, PRISM);
      this.setBlock(gx - 1, crown, gz, PRISM);
      this.setBlock(gx, crown, gz + 1, PRISM);
      this.setBlock(gx, crown, gz - 1, PRISM);
      this.setBlock(gx, crown - 1, gz, PRISM);
    }
    // Hanging chalk stalactites around the rim.
    for (let i = 0; i < 12; i += 1) {
      const x = 19 + Math.floor(rand() * 27);
      const z = 21 + Math.floor(rand() * 23);
      const base = this.lowestAt(x, z);
      if (base < 0) continue;
      this.setBlock(x, base - 1, z, CHALK);
      if (rand() > 0.6) this.setBlock(x, base - 2, z, CHALK);
    }
  }

  addPad(x, z, onCeiling) {
    if (onCeiling) {
      const base = this.lowestAt(x, z);
      if (base < 0) return;
      this.setBlock(x, base, z, PAD);
      this.setBlock(x, base - 1, z, AIR);
      this.pads.push({ x, y: base, z, normal: { x: 0, y: -1, z: 0 } });
    } else {
      const top = this.lowlandTopAt(x, z);
      if (top < 0) return;
      this.setBlock(x, top, z, PAD);
      for (let y = top + 1; y < top + 4; y += 1) this.setBlock(x, y, z, AIR);
      this.pads.push({ x, y: top, z, normal: { x: 0, y: 1, z: 0 } });
    }
  }

  placeSunstones() {
    // Twelve stones: six on the lowland (one on the cinderbrick pedestal by the spawn) and
    // six hanging under the sky island. Extra candidates make sure all twelve find ground.
    const add = (x, z, sky) => {
      if (this.stones.length >= TOTAL_SUNSTONES) return false;
      const edge = sky ? this.lowestAt(x, z) : this.lowlandTopAt(x, z);
      if (edge < 0) return false;
      this.stones.push({
        x: x + 0.5,
        y: sky ? edge - 1.55 : edge + 1.55,
        z: z + 0.5,
        taken: false,
        phase: sky ? x * 0.5 + z * 0.9 : x * 0.7 + z * 0.3,
        sky,
      });
      return true;
    };
    const lowland = [
      [20, 24],
      [44, 20],
      [47, 40],
      [38, 46],
      [24, 38],
      [28, 15],
      [36, 42],
      [22, 30],
      [42, 34],
    ];
    const sky = [
      [20, 30],
      [43, 31],
      [37, 23],
      [27, 42],
      [39, 41],
      [31, 36],
      [45, 36],
      [24, 25],
    ];
    add(34, 30, false);
    for (const [x, z] of lowland) {
      if (this.stones.length >= 6) break;
      add(x, z, false);
    }
    for (const [x, z] of sky) add(x, z, true);
  }

  // ---------------------------------------------------------------------------
  // Voxel raycast for mining and placing
  // ---------------------------------------------------------------------------

  raycast(origin, direction, maxDistance) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = Math.sign(direction.x);
    const stepY = Math.sign(direction.y);
    const stepZ = Math.sign(direction.z);
    const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / direction.x);
    const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / direction.y);
    const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction.z);
    let tMaxX =
      stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(direction.x);
    let tMaxY =
      stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(direction.y);
    let tMaxZ =
      stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(direction.z);
    let normal = { x: 0, y: 0, z: 0 };
    let t = 0;

    if (this.isSolid(x, y, z)) {
      return { x, y, z, id: this.getBlock(x, y, z), normal };
    }
    while (t <= maxDistance) {
      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        normal = { x: -stepX, y: 0, z: 0 };
      } else if (tMaxY <= tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        normal = { x: 0, y: -stepY, z: 0 };
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = { x: 0, y: 0, z: -stepZ };
      }
      if (t > maxDistance) break;
      const id = this.getBlock(x, y, z);
      if (id !== AIR) return { x, y, z, id, normal };
    }
    return null;
  }
}
