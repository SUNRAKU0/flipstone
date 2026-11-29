// The two islands of Flipstone, built block by block: a green lowland floating in a violet sky
// and, high above it, the same island turned upside down. This module owns the voxel storage
// (16-block sections), the generator, the flip pads, the sky rings, the twelve sunstones and
// the three moonshards. It is plain data and plain numbers, shared with the mesher, the walker
// and the renderer.

import {
  AIR,
  TOTAL_SUNSTONES,
  TOTAL_MOONSHARDS,
  RING_COUNT,
  RING_RADIUS,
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

// A section's key is a small integer rather than a string: meshing asks for one per block face
// and a fresh string per lookup would hand the collector a lot of garbage. Two bits hold cx,
// two hold cz and three hold cy, which covers this world's 4 x 6 x 4 sections.
const keyOf = (cx, cy, cz) => (cx & 3) | ((cz & 3) << 2) | ((cy & 7) << 4);
const cellOf = (x, y, z) => (x & 15) | ((z & 15) << 4) | ((y & 15) << 8);

// The lowland is the lower body of rock and the sky island the upper one. Naming the split lets
// a column probe stop as soon as it reaches the other island.
const LOWLAND_CEILING = 46;
const SKY_SCAN_FROM = 40;
// A column whose lowest sky-island block hangs below this is a stalactite, not the island, so
// nothing gets carved into it.
const SKY_BASE_MIN = 48;

// Three ring sites in open sky between the islands. They sit off the straight line above spawn
// so a ring is something to steer for. A sweep after them finds stand-ins if trees or a build
// ever crowd one out.
const RING_SITES = [
  [39, 38, 39],
  [25, 40, 28],
  [33, 43, 45],
];

// Where the three moonshards would like to be: high over the lowland's west shelf, hanging
// under the sky island, and in a pocket carved into its underside.
const HIGH_SITES = [[25, 24], [24, 25], [26, 23], [23, 26], [28, 22]];
const UNDER_SITES = [[42, 28], [41, 27], [43, 29], [40, 29], [44, 26]];
const HOLLOW_SITES = [[34, 35], [36, 33], [33, 37], [30, 34], [29, 32]];

export class World {
  constructor(seed = 7) {
    this.seed = seed | 0;
    this.sections = new Map();
    this.pads = [];
    this.stones = [];
    this.rings = [];
    this.shards = [];
    this.spawn = { x: 32.5, y: 30, z: 32.5 };
  }

  // -------------------------------------------------------------------------
  // Voxel access
  // -------------------------------------------------------------------------

  getBlock(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return AIR;
    const section = this.sections.get(keyOf(x >> 4, y >> 4, z >> 4));
    if (!section) return AIR;
    return section[cellOf(x, y, z)];
  }

  /** Writes one cell and returns the section that now needs meshing. */
  setBlock(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WORLD_X || y >= WORLD_Y || z >= WORLD_Z) return [];
    const cx = x >> 4;
    const cy = y >> 4;
    const cz = z >> 4;
    const key = keyOf(cx, cy, cz);
    let section = this.sections.get(key);
    if (!section) {
      if (id === AIR) return [];
      section = new Uint8Array(CHUNK * CHUNK * CHUNK);
      this.sections.set(key, section);
    }
    section[cellOf(x, y, z)] = id;
    return [{ cx, cy, cz }];
  }

  isSolid(x, y, z) {
    return this.getBlock(x, y, z) !== AIR;
  }

  /** The lowland's walking surface in a column, ignoring the island overhead. */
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

  /** The lowest block at or above a column's start: the sky island's underside. */
  lowestAt(x, z, from = SKY_SCAN_FROM) {
    for (let y = from; y < WORLD_Y; y += 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  // -------------------------------------------------------------------------
  // Generation
  // -------------------------------------------------------------------------

  generate() {
    this.sections.clear();
    this.pads = [];
    this.stones = [];
    this.rings = [];
    this.shards = [];
    const rand = mulberry32(this.seed);
    this.carveLowland();
    this.carveSkyIsland();
    this.dressLowland(rand);
    this.dressSky(rand);

    // Flip pads sit flush in each island's walking surface: two on the lowland floor and two
    // on the sky island's ceiling.
    this.addPad(32, 24, false);
    this.addPad(24, 40, false);
    this.addPad(32, 27, true);
    this.addPad(39, 37, true);

    this.spawn = { x: 32.5, y: this.lowlandTopAt(32, 33) + 1.01, z: 33.5 };
    this.buildFlipRings();
    this.placeSunstones();
    this.placeMoonshards();
    return this;
  }

  /** A soft green plate with a tapering rock underside, its rim lipped with sod. */
  carveLowland() {
    const seed = this.seed;
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const nx = (x - 31.5) / 19.5;
        const nz = (z - 31.5) / 17.5;
        const wobble = (fbm2(x * 0.13 + 11, z * 0.13 + 4, seed) - 0.5) * 0.26;
        const edge = nx * nx + nz * nz + wobble;
        if (edge > 1) continue;
        const rise = fbm2(x * 0.075 + 3, z * 0.075 + 9, seed + 17) * 3.4;
        const top = 21 + Math.round(rise);
        const depth =
          4 + Math.round(8 * (1 - edge)) + Math.round(fbm2(x * 0.2, z * 0.2, seed + 5) * 2);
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
        // A thin sod lip over the edge, so the island reads as a shelf in the air.
        if (edge > 0.9 && this.isSolid(x, top - 1, z)) this.setBlock(x, top, z, SOD);
      }
    }
  }

  /** The same idea mirrored, its sod on the underside and its chalk at the top. */
  carveSkyIsland() {
    const seed = this.seed;
    for (let x = 0; x < WORLD_X; x += 1) {
      for (let z = 0; z < WORLD_Z; z += 1) {
        const nx = (x - 31.5) / 15.5;
        const nz = (z - 31.5) / 13.5;
        const wobble = (fbm2(x * 0.16 + 21, z * 0.16 + 14, seed + 3) - 0.5) * 0.24;
        const edge = nx * nx + nz * nz + wobble;
        if (edge > 1) continue;
        const base = 58 - Math.round(fbm2(x * 0.1 + 8, z * 0.1 + 2, seed + 23) * 2.4);
        const thickness =
          5 + Math.round(6 * (1 - edge)) + Math.round(fbm2(x * 0.19, z * 0.19, seed + 31) * 2);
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
  }

  // -------------------------------------------------------------------------
  // Flip rings
  // -------------------------------------------------------------------------

  /** True when a cube of `pad` blocks around a point is all air. */
  airAround(x, y, z, pad = 1) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    const cz = Math.floor(z);
    for (let dy = -pad; dy <= pad; dy += 1) {
      for (let dz = -pad; dz <= pad; dz += 1) {
        for (let dx = -pad; dx <= pad; dx += 1) {
          if (this.isSolid(cx + dx, cy + dy, cz + dz)) return false;
        }
      }
    }
    return true;
  }

  /** True when every cell of a column between two heights is air. */
  columnClear(x, z, fromY, toY, pad = 0) {
    for (let y = fromY; y <= toY; y += 1) {
      for (let dz = -pad; dz <= pad; dz += 1) {
        for (let dx = -pad; dx <= pad; dx += 1) {
          if (this.isSolid(x + dx, y, z + dz)) return false;
        }
      }
    }
    return true;
  }

  /**
   * Three hoops in the open air between the islands. A hoop is a real place: the walker's body
   * has to cross its mouth, so the mouth must be clear of trees, pads and the spawn column.
   */
  buildFlipRings() {
    this.rings = [];
    const put = (x, y, z) => {
      if (this.rings.length >= RING_COUNT) return;
      const cx = x + 0.5;
      const cy = y + 0.5;
      const cz = z + 0.5;
      if (cy < 33 || cy > 47) return;
      if (!this.airAround(cx, cy, cz, 2)) return;
      if (Math.hypot(cx - this.spawn.x, cz - this.spawn.z) < 6) return;
      for (const ring of this.rings) {
        if (Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z) < 7) return;
      }
      this.rings.push({
        x: cx,
        y: cy,
        z: cz,
        radius: RING_RADIUS,
        phase: this.rings.length * 2.2,
        cooldown: 0,
        flash: 0,
      });
    };
    for (const [x, y, z] of RING_SITES) put(x, y, z);
    // A deterministic sweep for stand-ins, so every seed still ends up with three rings.
    for (let y = 34; y <= 46 && this.rings.length < RING_COUNT; y += 2) {
      for (let z = 14; z <= 50 && this.rings.length < RING_COUNT; z += 3) {
        for (let x = 14; x <= 50 && this.rings.length < RING_COUNT; x += 3) put(x, y, z);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Moonshards
  // -------------------------------------------------------------------------

  /**
   * A shard floating above every jump arc, in open sky between the islands: from the lowland
   * only a gravity flip can bring you up to it.
   */
  highShardAt(x, z) {
    const top = this.lowlandTopAt(x, z);
    if (top < 0) return null;
    const y = top + 19.5;
    if (y > 47 || y < 34) return null;
    if (!this.columnClear(x, z, top + 2, Math.ceil(y) + 2)) return null;
    if (!this.airAround(x + 0.5, y, z + 0.5, 1)) return null;
    return { x: x + 0.5, y, z: z + 0.5 };
  }

  /**
   * A shard just below the sky island's underside: standing on that ceiling, the walker has to
   * jump away from it, downward in flipped gravity, to touch the shard.
   */
  underShardAt(x, z) {
    const base = this.lowestAt(x, z);
    if (base < SKY_BASE_MIN) return null;
    const y = base - 3.25;
    if (y < 34) return null;
    if (!this.columnClear(x, z, Math.floor(y) - 1, base - 1)) return null;
    if (!this.airAround(x + 0.5, y, z + 0.5, 1)) return null;
    return { x: x + 0.5, y, z: z + 0.5 };
  }

  /**
   * Digs a three-block pocket up into the sky island's underside, open only at its mouth. With
   * gravity pulling up the walker is carried in and can stand on the chamber's inner ceiling,
   * where a shard waits. Returns the shard's spot, or null if the column is a thin stalactite.
   */
  carveSkyHollow(x, z) {
    const base = this.lowestAt(x, z);
    if (base < SKY_BASE_MIN) return null;
    if (!this.columnClear(x, z, base - 3, base - 1)) return null;
    // The pocket needs real island above its roof, not one loose block.
    if (!this.isSolid(x, base + 3, z) || !this.isSolid(x, base + 4, z)) return null;
    for (let dy = 0; dy <= 2; dy += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) this.setBlock(x + dx, base + dy, z + dz, AIR);
      }
    }
    // A mouth a little wider than the pocket roof, so the hole reads from below.
    this.setBlock(x, base - 1, z, AIR);
    return { x: x + 0.5, y: base + 1.45, z: z + 0.5 };
  }

  /** Try the named candidates first, then sweep the world on a grid for a spot of that kind. */
  findShardSpot(candidates, tester) {
    for (const [x, z] of candidates) {
      const spot = tester.call(this, x, z);
      if (spot) return spot;
    }
    for (let z = 18; z <= 46; z += 2) {
      for (let x = 18; x <= 46; x += 2) {
        const spot = tester.call(this, x, z);
        if (spot) return spot;
      }
    }
    return null;
  }

  /**
   * The three moonshards: high over the lowland, under the sky island, and inside a hollow
   * carved into its underside. Each one needs gravity turned over to reach.
   */
  placeMoonshards() {
    this.shards = [];
    const add = (spot, name) => {
      if (!spot) return;
      this.shards.push({
        x: spot.x,
        y: spot.y,
        z: spot.z,
        name,
        taken: false,
        phase: this.shards.length * 1.9,
      });
    };

    add(this.findShardSpot(HIGH_SITES, this.highShardAt), 'High over the lowland');
    add(this.findShardSpot(UNDER_SITES, this.underShardAt), 'Under the sky island');
    add(this.findShardSpot(HOLLOW_SITES, this.carveSkyHollow), 'Inside the hidden hollow');

    // Last resort: open air between the islands, never inside rock, so the count of three
    // always holds even on a seed whose islands dodge every probe above.
    for (let y = 44; y >= 34 && this.shards.length < TOTAL_MOONSHARDS; y -= 2) {
      for (let z = 20; z <= 44 && this.shards.length < TOTAL_MOONSHARDS; z += 3) {
        for (let x = 20; x <= 44 && this.shards.length < TOTAL_MOONSHARDS; x += 3) {
          if (this.airAround(x + 0.5, y, z + 0.5, 1)) {
            add({ x: x + 0.5, y, z: z + 0.5 }, 'Adrift between the islands');
          }
        }
      }
    }
    this.shards.length = Math.min(this.shards.length, TOTAL_MOONSHARDS);
  }

  // -------------------------------------------------------------------------
  // Decoration, pads and sunstones
  // -------------------------------------------------------------------------

  /** A cinderbrick ruin, a voidwood grove with glass crowns, chalk boulders and a pedestal. */
  dressLowland(rand) {
    // Two pillars and a lintel near the west shore.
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

    for (const [gx, gz] of [[26, 38], [30, 43], [38, 26]]) {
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

  /** Trees grow downward here, crowns hanging toward the lowland, with stalactites at the rim. */
  dressSky(rand) {
    for (const [gx, gz] of [[25, 30], [36, 25], [28, 37]]) {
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
    for (let i = 0; i < 12; i += 1) {
      const x = 19 + Math.floor(rand() * 27);
      const z = 21 + Math.floor(rand() * 23);
      const base = this.lowestAt(x, z);
      if (base < 0) continue;
      this.setBlock(x, base - 1, z, CHALK);
      if (rand() > 0.6) this.setBlock(x, base - 2, z, CHALK);
    }
  }

  /** Plants a flip pad into a floor (normal +y) or into a ceiling (normal -y). */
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

  /**
   * Twelve sunstones: six on the lowland (the first on the cinderbrick pedestal by spawn) and
   * six hanging under the sky island. Extra candidates guarantee all twelve find ground.
   */
  placeSunstones() {
    this.stones = [];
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

  // -------------------------------------------------------------------------
  // Voxel raycast for mining and placing
  // -------------------------------------------------------------------------

  /** The first solid block along a ray, with the face it was entered through. */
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
