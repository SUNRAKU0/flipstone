// Turns voxel sections into three.js geometry, and paints the 16px block atlas those
// faces sample. One job: block art and the faces that show it. Solid and Prismglass faces
// go into separate geometries so glass can stay see-through.
//
// The builder keeps its vertex buffers between builds, so remeshing after a block is
// mined or placed refills memory that already exists instead of allocating a new mesh:
// that keeps an edit well under a frame.

import { CHUNK, AIR, BLOCKS, isGlassId, isSolidId } from './config.js';
import { hash2 } from './random.js';

const TILES = 4; // atlas is 4 x 4 tiles of 16 x 16 pixels
const TILE_PX = 16;
const ATLAS_PX = TILES * TILE_PX;
const CELL = 1 / TILES;
const INSET = CELL / TILE_PX / 4;

// Face order: +x, -x, +y, -y, +z, -z. Corner order is the winding used by the
// classic voxel example: two triangles 0-1-2 and 0-2-3, counter-clockwise outside.
const FACES = [
  { dir: [1, 0, 0], shade: 0.92, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.78, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.58, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.86, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], shade: 0.74, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const AO = [0.55, 0.72, 0.87, 1.0];
const UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

// For every face corner, the three neighbours that darken it: two along the face's edges and
// the diagonal between them. Worked out once at load so a rebuild allocates nothing.
for (const face of FACES) {
  const dx = face.dir[0];
  const dy = face.dir[1];
  const dz = face.dir[2];
  const axis = dx !== 0 ? 0 : dy !== 0 ? 1 : 2;
  const a = axis === 0 ? 1 : 0;
  const b = axis === 2 ? 1 : 2;
  face.ao = face.corners.map((corner) => {
    const sa = corner[a] ? 1 : -1;
    const sb = corner[b] ? 1 : -1;
    const sideA = [0, 0, 0];
    const sideB = [0, 0, 0];
    const both = [0, 0, 0];
    sideA[a] = sa;
    sideB[b] = sb;
    both[a] = sa;
    both[b] = sb;
    return [sideA, sideB, both];
  });
}

/**
 * One face bucket's vertex memory: position, normal, uv, colour and index arrays that are
 * reused from build to build. `version` rises whenever the arrays are replaced because more
 * room was needed, which is the renderer's cue to hand the new arrays to the GPU.
 */
class FaceBucket {
  constructor() {
    this.capacity = 0;
    this.vertices = 0;
    this.indexCount = 0;
    this.version = 0;
    this.pos = new Float32Array(0);
    this.norm = new Float32Array(0);
    this.uv = new Float32Array(0);
    this.col = new Float32Array(0);
    this.index = new Uint32Array(0);
  }

  reset() {
    this.vertices = 0;
    this.indexCount = 0;
  }

  reserve(extraVertices) {
    const needed = this.vertices + extraVertices;
    if (needed <= this.capacity) return;
    // The first build keeps a couple of thousand vertices of room, because mining a surface
    // exposes faces: that headroom is what keeps later edits from growing (and copying) the
    // arrays and handing the collector a megabyte of garbage.
    let capacity = this.capacity === 0 ? Math.max(1024, needed + 2048) : Math.max(1024, Math.ceil(this.capacity * 1.5));
    while (capacity < needed) capacity *= 2;
    const pos = new Float32Array(capacity * 3);
    const norm = new Float32Array(capacity * 3);
    const uv = new Float32Array(capacity * 2);
    const col = new Float32Array(capacity * 3);
    const index = new Uint32Array(capacity * 1.5);
    pos.set(this.pos.subarray(0, this.vertices * 3));
    norm.set(this.norm.subarray(0, this.vertices * 3));
    uv.set(this.uv.subarray(0, this.vertices * 2));
    col.set(this.col.subarray(0, this.vertices * 3));
    index.set(this.index.subarray(0, this.indexCount));
    this.pos = pos;
    this.norm = norm;
    this.uv = uv;
    this.col = col;
    this.index = index;
    this.capacity = capacity;
    this.version += 1;
  }

  vertex(x, y, z, nx, ny, nz, u, v, r, g, b) {
    const i = this.vertices * 3;
    this.pos[i] = x;
    this.pos[i + 1] = y;
    this.pos[i + 2] = z;
    this.norm[i] = nx;
    this.norm[i + 1] = ny;
    this.norm[i + 2] = nz;
    this.col[i] = r;
    this.col[i + 1] = g;
    this.col[i + 2] = b;
    const j = this.vertices * 2;
    this.uv[j] = u;
    this.uv[j + 1] = v;
    this.vertices += 1;
  }

  triangle(a, b, c) {
    const k = this.indexCount;
    this.index[k] = a;
    this.index[k + 1] = b;
    this.index[k + 2] = c;
    this.indexCount += 3;
  }
}

/**
 * The mesh builder for one 16-block section. Call build() as often as the section changes;
 * the same vertex memory is refilled each time, so only the first build allocates much.
 */
export class SectionMeshBuilder {
  constructor() {
    this.solid = new FaceBucket();
    this.glass = new FaceBucket();
  }

  build(world, cx, cy, cz) {
    const solid = this.solid;
    const glass = this.glass;
    solid.reset();
    glass.reset();
    const originX = cx * CHUNK;
    const originY = cy * CHUNK;
    const originZ = cz * CHUNK;

    for (let ly = 0; ly < CHUNK; ly += 1) {
      for (let lz = 0; lz < CHUNK; lz += 1) {
        for (let lx = 0; lx < CHUNK; lx += 1) {
          const x = originX + lx;
          const y = originY + ly;
          const z = originZ + lz;
          const id = world.getBlock(x, y, z);
          if (id === AIR) continue;
          const def = BLOCKS[id];
          if (!def) continue;
          const isGlass = isGlassId(id);
          const bucket = isGlass ? glass : solid;
          const jitter = 0.95 + hash2(x * 31 + y, z * 17 + id, 99) * 0.09;

          // Claim room for every face this block could show in one check: reserving per visible
          // face would re-test the bucket's capacity six times for a block that is mostly hidden.
          bucket.reserve(24);
          const tileCol = def.tiles;
          for (let f = 0; f < 6; f += 1) {
            const face = FACES[f];
            const dx = face.dir[0];
            const dy = face.dir[1];
            const dz = face.dir[2];
            const nx = x + dx;
            const ny = y + dy;
            const nz = z + dz;
            const neighbor = world.getBlock(nx, ny, nz);
            if (neighbor !== AIR) {
              if (isGlass) continue;
              if (!isGlassId(neighbor)) continue;
            }
            const tile = tileCol[f];
            const u0 = (tile % TILES) * CELL + INSET;
            const v0 = 1 - (((tile / TILES) | 0) + 1) * CELL + INSET;
            const span = CELL - INSET * 2;
            const ao = face.ao;
            const base = bucket.vertices;
            for (let c = 0; c < 4; c += 1) {
              const corner = face.corners[c];
              const uvc = UV[c];
              let light = face.shade * jitter;
              if (!isGlass) {
                const around = ao[c];
                const s1 = isSolidId(world.getBlock(nx + around[0][0], ny + around[0][1], nz + around[0][2])) ? 1 : 0;
                const s2 = isSolidId(world.getBlock(nx + around[1][0], ny + around[1][1], nz + around[1][2])) ? 1 : 0;
                const cc = isSolidId(world.getBlock(nx + around[2][0], ny + around[2][1], nz + around[2][2])) ? 1 : 0;
                const shade = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
                light *= AO[shade];
              }
              bucket.vertex(
                x + corner[0],
                y + corner[1],
                z + corner[2],
                dx,
                dy,
                dz,
                u0 + uvc[0] * span,
                v0 + uvc[1] * span,
                light,
                light,
                light,
              );
            }
            bucket.triangle(base, base + 1, base + 2);
            bucket.triangle(base, base + 2, base + 3);
          }
        }
      }
    }
    return this;
  }
}

// ---------------------------------------------------------------------------
// Atlas art: every tile is painted from a seed, so it is identical on each visit.
// ---------------------------------------------------------------------------

function px(ctx, ox, oy, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(ox + x, oy + y, 1, 1);
}

function fillTile(ctx, ox, oy, color) {
  ctx.fillStyle = color;
  ctx.fillRect(ox, oy, TILE_PX, TILE_PX);
}

function speckle(ctx, ox, oy, seed, colors, chance) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const r = hash2(x, y, seed);
      if (r < chance) px(ctx, ox, oy, x, y, colors[Math.floor(r * 7919) % colors.length]);
    }
  }
}

const PAINTERS = [
  // 0 Verdant Sod, top: sunlit turf with short blades.
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#5cbe49');
    speckle(ctx, ox, oy, 12, ['#4aa93a', '#78d45a', '#3d8f32'], 0.34);
    for (let i = 0; i < 5; i += 1) {
      const x = 1 + Math.floor(hash2(i, 3, 12) * 14);
      const y = 2 + Math.floor(hash2(i, 8, 12) * 11);
      px(ctx, ox, oy, x, y, '#8ee86a');
      px(ctx, ox, oy, x, y - 1, '#a4f57c');
    }
  },
  // 1 Verdant Sod, side: grass spilling over warm soil.
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#7d5b3d');
    speckle(ctx, ox, oy, 21, ['#6b4c32', '#8f6c4b', '#5c4129'], 0.4);
    ctx.fillStyle = '#5cbe49';
    ctx.fillRect(ox, oy, TILE_PX, 4);
    for (let x = 0; x < TILE_PX; x += 1) {
      const drop = 3 + Math.floor(hash2(x, 1, 33) * 3);
      ctx.fillStyle = '#5cbe49';
      ctx.fillRect(ox + x, oy + 3, 1, drop);
      px(ctx, ox, oy, x, 1, '#71cf59');
    }
  },
  // 2 soil underside
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#6a4b31');
    speckle(ctx, ox, oy, 44, ['#593e29', '#7d5a3c', '#4a3321'], 0.45);
  },
  // 3 Hush Slate
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#5f6d80');
    speckle(ctx, ox, oy, 55, ['#556274', '#6c7b90', '#4a5668'], 0.4);
    ctx.fillStyle = '#495568';
    ctx.fillRect(ox + 3, oy + 4, 7, 1);
    ctx.fillRect(ox + 6, oy + 5, 1, 5);
    ctx.fillRect(ox + 11, oy + 10, 3, 1);
    ctx.fillStyle = '#7b8ba2';
    ctx.fillRect(ox + 2, oy + 11, 4, 1);
  },
  // 4 Cinderbrick
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#6d2a22');
    ctx.fillStyle = '#8c3a2c';
    for (let row = 0; row < 4; row += 1) {
      const offset = row % 2 === 0 ? 0 : 4;
      for (let col = -1; col < 3; col += 1) {
        const x = offset + col * 8;
        ctx.fillRect(ox + Math.max(0, x), oy + row * 4, Math.min(7, 16 - Math.max(0, x)), 3);
      }
    }
    speckle(ctx, ox, oy, 66, ['#a04a36', '#772f25'], 0.16);
  },
  // 5 Prismglass: bright pane with a diagonal glint.
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, 'rgba(126, 226, 219, 0.55)');
    ctx.strokeStyle = '#bffcf4';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, TILE_PX - 1, TILE_PX - 1);
    ctx.fillStyle = '#eafffb';
    ctx.fillRect(ox + 2, oy + 2, 4, 1);
    ctx.fillRect(ox + 2, oy + 3, 1, 3);
    ctx.fillRect(ox + 11, oy + 10, 3, 1);
    ctx.fillStyle = 'rgba(196, 255, 250, 0.45)';
    ctx.fillRect(ox + 10, oy + 2, 2, 2);
  },
  // 6 Voidwood, bark
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#4b2f5f');
    for (let x = 0; x < TILE_PX; x += 1) {
      const v = hash2(x, 0, 70);
      ctx.fillStyle = v > 0.66 ? '#5c3b73' : v > 0.33 ? '#3d254d' : '#452b58';
      ctx.fillRect(ox + x, oy, 1, TILE_PX);
    }
    speckle(ctx, ox, oy, 72, ['#6d4a86', '#34203f'], 0.15);
  },
  // 7 Voidwood, cut end: rings
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#5a3a70');
    for (let y = 0; y < TILE_PX; y += 1) {
      for (let x = 0; x < TILE_PX; x += 1) {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const d = Math.sqrt(dx * dx + dy * dy);
        const ring = Math.floor(d / 2.2) % 2;
        px(ctx, ox, oy, x, y, ring ? '#43295a' : '#6b4784');
      }
    }
  },
  // 8 Chalkrock
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#e4e0d0');
    speckle(ctx, ox, oy, 88, ['#cfcab7', '#f5f2e6', '#d9d4c2'], 0.34);
    ctx.fillStyle = '#c3bdab';
    ctx.fillRect(ox + 4, oy + 9, 5, 1);
    ctx.fillRect(ox + 10, oy + 4, 1, 4);
  },
  // 9 Flip Pad, top: concentric fields pulling both ways.
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#241032');
    for (let y = 0; y < TILE_PX; y += 1) {
      for (let x = 0; x < TILE_PX; x += 1) {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 6.6) continue;
        const ring = Math.floor(d / 1.6) % 3;
        px(ctx, ox, oy, x, y, ring === 0 ? '#ff7bd5' : ring === 1 ? '#7ef4ff' : '#4a2158');
      }
    }
    ctx.fillStyle = '#ffe9ff';
    ctx.fillRect(ox + 7, oy + 3, 2, 5);
    ctx.fillRect(ox + 7, oy + 9, 2, 2);
  },
  // 10 Flip Pad, side: a lit rim.
  (ctx, ox, oy) => {
    fillTile(ctx, ox, oy, '#2c1638');
    ctx.fillStyle = '#7ef4ff';
    ctx.fillRect(ox, oy + 5, TILE_PX, 1);
    ctx.fillStyle = '#ff7bd5';
    ctx.fillRect(ox, oy + 9, TILE_PX, 2);
    speckle(ctx, ox, oy, 101, ['#3c2048', '#4b2a5a'], 0.25);
  },
];

export function createAtlasCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < PAINTERS.length; i += 1) {
    const ox = (i % TILES) * TILE_PX;
    const oy = Math.floor(i / TILES) * TILE_PX;
    PAINTERS[i](ctx, ox, oy);
  }
  return canvas;
}
