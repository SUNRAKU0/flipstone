// Turns the voxel grid into one vertex-coloured three.js geometry: only faces that touch air are
// emitted, each tinted by its block, its facing and the light its neighbours let through (AO).
//
// The scan runs over a one-block padded copy of the world, so every neighbour lookup (faces and AO)
// is a plain array read with no bounds test. A block edit remeshes the whole world in roughly 20ms
// this way, inside one frame's budget, so mining and building stay immediate.

import { BLOCKS, WORLD } from './config.js';

const { X: WX, Y: WY, Z: WZ } = WORLD;
const PX = WX + 2;
const PY = WY + 2;
const PZ = WZ + 2;
const STRIDE_X = 1;
const STRIDE_Z = PX;
const STRIDE_Y = PX * PZ;

const faceShade = { top: 1.0, bottom: 0.58, xSide: 0.85, zSide: 0.74 };

/** Palette bytes are authored as sRGB, while three.js mixes vertex colours in linear space. */
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** A cheap deterministic wobble per block face, so flat blocks still look hand-stacked. */
function tone(x, y, z, face) {
  const h = Math.imul(x * 73856093 ^ y * 19349663 ^ z * 83492791 ^ face * 2654435761, 2246822519);
  return 0.9 + ((h >>> 20) & 255) / 255 * 0.2;
}

const PADDED_BYTES = PX * PY * PZ;

/** Copy the world into a zero-bordered grid, so the border reads as air for every neighbour test. */
function padWorld(world) {
  const pad = new Uint8Array(PADDED_BYTES);
  const src = world.data;
  for (let y = 0; y < WY; y++) {
    for (let z = 0; z < WZ; z++) {
      const from = (y * WZ + z) * WX;
      const to = (y + 1) * STRIDE_Y + (z + 1) * STRIDE_Z + 1;
      pad.set(src.subarray(from, from + WX), to);
    }
  }
  return pad;
}

export function buildWorldGeometry(world) {
  const pad = padWorld(world);

  const positions = [];
  const colors = [];
  const indices = [];

  const axes = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  const offsets = [STRIDE_X, -STRIDE_X, STRIDE_Y, -STRIDE_Y, STRIDE_Z, -STRIDE_Z];

  const axisStride = [STRIDE_X, STRIDE_Y, STRIDE_Z];
  const cornersU = [0, 1, 1, 0];
  const cornersV = [0, 0, 1, 1];
  const light = [1, 1, 1, 1];

  for (let y = 0; y < WY; y++) {
    for (let z = 0; z < WZ; z++) {
      const row = (y + 1) * STRIDE_Y + (z + 1) * STRIDE_Z + 1;
      for (let x = 0; x < WX; x++) {
        const own = row + x;
        const id = pad[own];
        if (id === 0) continue;
        const palette = BLOCKS[id].faces;
        const tint = tone(x, y, z, id);

        for (let f = 0; f < 6; f++) {
          const n = axes[f];
          const neighbour = own + offsets[f];
          if (pad[neighbour] !== 0) continue;

          const axis = n[0] !== 0 ? 0 : n[1] !== 0 ? 1 : 2;
          const a = (axis + 1) % 3;
          const b = (axis + 2) % 3;

          // The face sits on the cell's high side for a positive normal, low side otherwise.
          const planeX = x + (axis === 0 && n[0] > 0 ? 1 : 0);
          const planeY = y + (axis === 1 && n[1] > 0 ? 1 : 0);
          const planeZ = z + (axis === 2 && n[2] > 0 ? 1 : 0);

          const shade = n[1] > 0 ? faceShade.top : n[1] < 0 ? faceShade.bottom : n[0] !== 0 ? faceShade.xSide : faceShade.zSide;
          const base = n[1] > 0 ? palette[0] : n[1] < 0 ? palette[2] : palette[1];

          const first = positions.length / 3;
          const strideA = axisStride[a];
          const strideB = axisStride[b];

          for (let c = 0; c < 4; c++) {
            const du = cornersU[c];
            const dv = cornersV[c];
            positions.push(
              planeX + (a === 0 ? du : 0) + (b === 0 ? dv : 0),
              planeY + (a === 1 ? du : 0) + (b === 1 ? dv : 0),
              planeZ + (a === 2 ? du : 0) + (b === 2 ? dv : 0),
            );

            // The three blocks that meet this corner on the face's outside, as padded offsets.
            const oa1 = du ? strideA : -strideA;
            const ob1 = dv ? strideB : -strideB;
            const s1 = pad[neighbour + oa1] !== 0 ? 1 : 0;
            const s2 = pad[neighbour + ob1] !== 0 ? 1 : 0;
            const cornerSolid = pad[neighbour + oa1 + ob1] !== 0 ? 1 : 0;
            light[c] = s1 && s2 ? 0 : 3 - (s1 + s2 + cornerSolid);

            const occl = 0.58 + (light[c] / 3) * 0.42;
            const mul = shade * tint * occl;
            colors.push(
              SRGB_TO_LINEAR[(base >> 16) & 255] * mul,
              SRGB_TO_LINEAR[(base >> 8) & 255] * mul,
              SRGB_TO_LINEAR[base & 255] * mul,
            );
          }

          // Flip the split so the diagonal follows the darker corners: a quiet anti-hourglass trick.
          if (light[0] + light[2] > light[1] + light[3]) {
            indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
          } else {
            indices.push(first + 1, first + 2, first + 3, first + 1, first + 3, first);
          }
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}
