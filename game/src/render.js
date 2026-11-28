// Everything the player sees: the sky dome and the sun hanging in it, the painted block atlas,
// one three.js mesh per 16-block section (rebuilt only where a block changed), the twelve
// sunstone crystals, and the outline around the block under the crosshair.
//
// Every material this game creates is named, and the names are checked to be unique: the sun
// and the sunstones are different things and never share one.

import { CHUNK, WORLD_X, WORLD_Y, WORLD_Z, EYE_HEIGHT } from './config.js';
import { SectionMeshBuilder, createAtlasCanvas } from './mesher.js';
import { mulberry32 } from './random.js';
import { MODE_PLAY } from './game.js';

export const MATERIAL_NAMES = {
  sky: 'flipstone-sky-dome',
  sun: 'flipstone-solar-disc',
  sunHalo: 'flipstone-solar-halo',
  stars: 'flipstone-void-stars',
  blocks: 'flipstone-block-atlas',
  glass: 'flipstone-prismglass-atlas',
  sunstone: 'flipstone-sunstone-crystal',
  sunstoneCore: 'flipstone-sunstone-core',
  sunstoneHalo: 'flipstone-sunstone-halo',
  aim: 'flipstone-aim-outline',
};

const SUN_DIRECTION = new THREE.Vector3(-0.36, 0.46, -0.81).normalize();
const SECTION_X = Math.ceil(WORLD_X / CHUNK);
const SECTION_Y = Math.ceil(WORLD_Y / CHUNK);
const SECTION_Z = Math.ceil(WORLD_Z / CHUNK);
const sectionKey = (cx, cy, cz) => `${cx},${cy},${cz}`;

function assertUniqueMaterialNames() {
  const seen = new Set();
  for (const name of Object.values(MATERIAL_NAMES)) {
    if (seen.has(name)) throw new Error(`material name reused: ${name}`);
    seen.add(name);
  }
}

/** A soft round glow sprite texture, painted once and shared by the sun and the sunstones. */
function glowTexture() {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.25, 'rgba(255, 255, 255, 0.55)');
  gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.14)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function buildSkyDome() {
  const geometry = new THREE.SphereGeometry(300, 32, 22);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const stops = [
    { t: 0.0, color: new THREE.Color('#0c0a1e') },
    { t: 0.34, color: new THREE.Color('#221c46') },
    { t: 0.5, color: new THREE.Color('#5c5590') },
    { t: 0.6, color: new THREE.Color('#e8b48f') },
    { t: 0.7, color: new THREE.Color('#8cc0e8') },
    { t: 1.0, color: new THREE.Color('#2c5f9c') },
  ];
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const t = Math.min(1, Math.max(0, position.getY(i) / 300 * 0.5 + 0.5));
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (t >= stops[s].t && t <= stops[s + 1].t) {
        a = stops[s];
        b = stops[s + 1];
        break;
      }
    }
    const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    color.copy(a.color).lerp(b.color, k);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  material.name = MATERIAL_NAMES.sky;
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  return dome;
}

function buildStars() {
  const count = 260;
  const positions = new Float32Array(count * 3);
  // The same seeded generator the islands use, so the star field is identical on every load
  // without render.js carrying a second random number generator of its own.
  const rand = mulberry32(20261128);
  for (let i = 0; i < count; i += 1) {
    const angle = rand() * Math.PI * 2;
    const height = -0.15 - rand() * 0.85;
    const radius = 270;
    const r = Math.sqrt(1 - height * height);
    positions[i * 3] = Math.cos(angle) * r * radius;
    positions[i * 3 + 1] = height * radius;
    positions[i * 3 + 2] = Math.sin(angle) * r * radius;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xd9e6ff,
    size: 1.7,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.75,
    fog: false,
    depthWrite: false,
  });
  material.name = MATERIAL_NAMES.stars;
  return new THREE.Points(geometry, material);
}

export function createRenderer(canvas, world) {
  assertUniqueMaterialNames();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(1, 1, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x8fa8c8, 95, 265);

  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 700);
  camera.rotation.order = 'YXZ';

  scene.add(buildSkyDome());
  scene.add(buildStars());

  const glow = glowTexture();

  // --- the sun: a flat disc with a halo, fixed in the sky ---
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xfffbe6, fog: false, depthWrite: false });
  sunMaterial.name = MATERIAL_NAMES.sun;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(14, 40), sunMaterial);
  const sunDistance = 252;
  sun.position.copy(SUN_DIRECTION).multiplyScalar(sunDistance);
  sun.lookAt(0, 0, 0);
  scene.add(sun);

  const sunHaloMaterial = new THREE.SpriteMaterial({
    map: glow,
    color: 0xffd27a,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    fog: false,
  });
  sunHaloMaterial.name = MATERIAL_NAMES.sunHalo;
  const sunHalo = new THREE.Sprite(sunHaloMaterial);
  sunHalo.position.copy(sun.position);
  sunHalo.scale.setScalar(96);
  scene.add(sunHalo);

  // --- the block atlas, painted once, sampled by every face ---
  const atlas = createAtlasCanvas();
  const atlasTexture = new THREE.CanvasTexture(atlas);
  atlasTexture.magFilter = THREE.NearestFilter;
  atlasTexture.minFilter = THREE.NearestFilter;
  atlasTexture.generateMipmaps = false;
  atlasTexture.colorSpace = THREE.SRGBColorSpace;

  const blockMaterial = new THREE.MeshBasicMaterial({ map: atlasTexture, vertexColors: true });
  blockMaterial.name = MATERIAL_NAMES.blocks;

  const glassMaterial = new THREE.MeshBasicMaterial({
    map: atlasTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  glassMaterial.name = MATERIAL_NAMES.glass;

  // --- the twelve sunstones ---
  const stonesGroup = new THREE.Group();
  scene.add(stonesGroup);
  const stoneGeometry = new THREE.OctahedronGeometry(0.33, 0);
  const stoneCoreGeometry = new THREE.OctahedronGeometry(0.16, 0);
  const stoneMaterial = new THREE.MeshBasicMaterial({ color: 0xffc94a });
  stoneMaterial.name = MATERIAL_NAMES.sunstone;
  const stoneCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xfff8d8 });
  stoneCoreMaterial.name = MATERIAL_NAMES.sunstoneCore;
  const stoneHaloMaterial = new THREE.SpriteMaterial({
    map: glow,
    color: 0xffcf62,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    fog: false,
  });
  stoneHaloMaterial.name = MATERIAL_NAMES.sunstoneHalo;

  let boundStones = null;
  let stoneSprites = [];

  function bindStones() {
    if (boundStones === world.stones) return;
    boundStones = world.stones;
    for (const sprite of stoneSprites) stonesGroup.remove(sprite.root);
    stoneSprites = world.stones.map((stone) => {
      const root = new THREE.Group();
      root.position.set(stone.x, stone.y, stone.z);
      const core = new THREE.Mesh(stoneCoreGeometry, stoneCoreMaterial);
      root.add(new THREE.Mesh(stoneGeometry, stoneMaterial));
      root.add(core);
      const halo = new THREE.Sprite(stoneHaloMaterial);
      halo.scale.setScalar(1.9);
      root.add(halo);
      stonesGroup.add(root);
      return { stone, root, core };
    });
  }

  // --- the outline on the aimed block ---
  const aimMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  aimMaterial.name = MATERIAL_NAMES.aim;
  const aimGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
  const aim = new THREE.LineSegments(aimGeometry, aimMaterial);
  aim.visible = false;
  scene.add(aim);

  // --- sections ---
  // Each section owns one SectionMeshBuilder whose vertex arrays are refilled in place. The
  // BufferGeometry keeps pointing at those arrays and only uploads the span the rebuild wrote,
  // so an edit allocates no new mesh and no new vertex memory after the first build.
  const chunkGroup = new THREE.Group();
  scene.add(chunkGroup);
  const chunks = new Map();

  /** Tell three to re-upload just the elements this rebuild touched, not the whole buffer. */
  function touchAttribute(attribute, usedElements) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, usedElements);
    attribute.needsUpdate = true;
  }

  function makePart(bucket, material, renderOrder) {
    const geometry = new THREE.BufferGeometry();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.visible = false;
    chunkGroup.add(mesh);
    return { geometry, mesh, version: -1 };
  }

  function disposeChunk(key) {
    const entry = chunks.get(key);
    if (!entry) return;
    for (const part of [entry.solid, entry.glass]) {
      if (!part) continue;
      chunkGroup.remove(part.mesh);
      part.geometry.dispose();
    }
    chunks.delete(key);
  }

  /** Point a part's geometry at its builder's arrays, and upload what changed. */
  function syncPart(part, bucket) {
    if (bucket.vertices === 0 || bucket.indexCount === 0) {
      part.mesh.visible = false;
      return;
    }
    part.mesh.visible = true;
    const geometry = part.geometry;
    if (part.version !== bucket.version) {
      // The builder had to grow, so it made new arrays: hand the new memory to the GPU once.
      geometry.setAttribute('position', new THREE.BufferAttribute(bucket.pos, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(bucket.norm, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(bucket.uv, 2));
      geometry.setAttribute('color', new THREE.BufferAttribute(bucket.col, 3));
      geometry.setIndex(new THREE.BufferAttribute(bucket.index, 1));
      part.version = bucket.version;
    } else {
      touchAttribute(geometry.getAttribute('position'), bucket.vertices * 3);
      touchAttribute(geometry.getAttribute('normal'), bucket.vertices * 3);
      touchAttribute(geometry.getAttribute('uv'), bucket.vertices * 2);
      touchAttribute(geometry.getAttribute('color'), bucket.vertices * 3);
      touchAttribute(geometry.getIndex(), bucket.indexCount);
    }
    geometry.setDrawRange(0, bucket.indexCount);
  }

  /** How many sections actually have faces to draw (empty ones keep their builder, not a mesh). */
  function countVisibleSections() {
    let count = 0;
    for (const entry of chunks.values()) {
      if ((entry.solid && entry.solid.mesh.visible) || (entry.glass && entry.glass.mesh.visible)) count += 1;
    }
    return count;
  }

  /** Rebuild one 16-block section from the voxel data. */
  function rebuildSection(cx, cy, cz) {
    const key = sectionKey(cx, cy, cz);
    let entry = chunks.get(key);
    if (!entry) {
      entry = { builder: new SectionMeshBuilder(), solid: null, glass: null };
      chunks.set(key, entry);
    }
    const builder = entry.builder.build(world, cx, cy, cz);
    if (builder.solid.vertices === 0 && builder.glass.vertices === 0) {
      // Keep the builder (and its vertex memory) even when the section empties out: digging the
      // last block of a section should not make the next block there allocate a new one.
      if (entry.solid) entry.solid.mesh.visible = false;
      if (entry.glass) entry.glass.mesh.visible = false;
      return;
    }
    if (builder.solid.vertices > 0) {
      if (!entry.solid) entry.solid = makePart(builder.solid, blockMaterial, 0);
      syncPart(entry.solid, builder.solid);
    } else if (entry.solid) {
      chunkGroup.remove(entry.solid.mesh);
      entry.solid.geometry.dispose();
      entry.solid = null;
    }
    if (builder.glass.vertices > 0) {
      if (!entry.glass) entry.glass = makePart(builder.glass, glassMaterial, 1);
      syncPart(entry.glass, builder.glass);
    } else if (entry.glass) {
      chunkGroup.remove(entry.glass.mesh);
      entry.glass.geometry.dispose();
      entry.glass = null;
    }
  }

  /** Rebuild every section: the whole island pair, from scratch. */
  function buildAll() {
    for (const key of [...chunks.keys()]) disposeChunk(key);
    stonesGroup.clear();
    boundStones = null;
    stoneSprites = [];
    const started = performance.now();
    for (let cy = 0; cy < SECTION_Y; cy += 1) {
      for (let cz = 0; cz < SECTION_Z; cz += 1) {
        for (let cx = 0; cx < SECTION_X; cx += 1) rebuildSection(cx, cy, cz);
      }
    }
    stats.buildMs = performance.now() - started;
    stats.sections = countVisibleSections();
  }

  /**
   * Rebuild only the sections an edit touched (the world hands back the edited one, the game
   * adds the neighbours a face can reach across). This is the hot path after mining or
   * placing: a handful of sections, a few milliseconds.
   */
  function remeshSections(sections) {
    const started = performance.now();
    for (const section of sections) rebuildSection(section.cx, section.cy, section.cz);
    const elapsed = performance.now() - started;
    stats.lastRemeshMs = elapsed;
    stats.remeshCount += 1;
    stats.remeshTotalMs += elapsed;
    return elapsed;
  }

  const stats = { buildMs: 0, sections: 0, lastRemeshMs: 0, remeshCount: 0, remeshTotalMs: 0 };

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    if (canvas.width === Math.floor(width * renderer.getPixelRatio()) && canvas.height === Math.floor(height * renderer.getPixelRatio())) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  /** Paint one frame of `game` at wall-clock `time` (seconds), used to bob and spin stones. */
  function draw(game, time) {
    resize();
    bindStones();
    const player = game.player;
    camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);

    for (const sprite of stoneSprites) {
      const stone = sprite.stone;
      sprite.root.visible = !stone.taken;
      if (stone.taken) continue;
      const bob = Math.sin(time * 1.7 + stone.phase) * 0.11;
      sprite.root.position.set(stone.x, stone.y + bob, stone.z);
      sprite.root.rotation.y = time * 0.9 + stone.phase;
      sprite.core.rotation.y = -time * 1.4;
    }

    if (player.gravity < 0) sunHalo.material.opacity = 0.5;
    const target = game.state.mode === MODE_PLAY ? game.state.target : null;
    if (target && target.id) {
      aim.visible = true;
      aim.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    } else {
      aim.visible = false;
    }

    renderer.render(scene, camera);
  }

  return { renderer, scene, camera, atlas, draw, buildAll, remeshSections, stats, materialNames: MATERIAL_NAMES };
}
