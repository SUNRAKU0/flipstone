// Everything the player sees: the sky dome and its sun, the painted block atlas, one three.js
// mesh per 16-block section (rebuilt only where a block changed), the twelve sunstones, the
// three moonshards, the three flip rings, the dust thrown by mining and building and pickups,
// the title screen's slow orbit, and the outline on the aimed block.
//
// Every material this game creates has a fixed, unique name, and the names are checked at
// startup: the sun and the sunstones are different things and must never share one.

import { CHUNK, WORLD_X, WORLD_Y, WORLD_Z, EYE_HEIGHT, RING_RADIUS } from './config.js';
import { SectionMeshBuilder, createAtlasCanvas } from './mesher.js';
import { mulberry32 } from './random.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';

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
  moonshard: 'flipstone-moonshard-crystal',
  moonshardCore: 'flipstone-moonshard-core',
  moonshardHalo: 'flipstone-moonshard-halo',
  ring: 'flipstone-flip-ring',
  ringBead: 'flipstone-flip-ring-bead',
  ringHalo: 'flipstone-flip-ring-halo',
  dust: 'flipstone-dust-pool',
  aim: 'flipstone-aim-outline',
};

const SUN_DIRECTION = new THREE.Vector3(-0.36, 0.46, -0.81).normalize();
const SECTION_X = Math.ceil(WORLD_X / CHUNK);
const SECTION_Y = Math.ceil(WORLD_Y / CHUNK);
const SECTION_Z = Math.ceil(WORLD_Z / CHUNK);
const sectionKey = (cx, cy, cz) => `${cx},${cy},${cz}`;

// The title camera circles the island pair from just above the lowland's skyline, so the first
// screen is already the game's own world rather than a still picture.
const ORBIT = { x: 32, y: 40, z: 32, radius: 45, height: 31 };
const DUST_COUNT = 144;
const DUST_PULL = 12;

function assertUniqueMaterialNames() {
  const seen = new Set();
  for (const name of Object.values(MATERIAL_NAMES)) {
    if (seen.has(name)) throw new Error(`material name reused: ${name}`);
    seen.add(name);
  }
}

/** A soft round glow sprite, painted once and shared by the sun, the stones and the rings. */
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

/** The dome: a vertical gradient from star-lit violet overhead to a warm horizon to deep blue. */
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
    const t = Math.min(1, Math.max(0, (position.getY(i) / 300) * 0.5 + 0.5));
    let low = stops[0];
    let high = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (t >= stops[s].t && t <= stops[s + 1].t) {
        low = stops[s];
        high = stops[s + 1];
        break;
      }
    }
    const k = high.t === low.t ? 0 : (t - low.t) / (high.t - low.t);
    color.copy(low.color).lerp(high.color, k);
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

/** A fixed scatter of stars low in the sky, seeded so the field never changes between loads. */
function buildStars() {
  const count = 260;
  const positions = new Float32Array(count * 3);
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

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(1, 1, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x8fa8c8, 95, 265);

  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 700);
  camera.rotation.order = 'YXZ';

  scene.add(buildSkyDome());
  scene.add(buildStars());
  const glow = glowTexture();

  // --- the sun: a flat disc with a halo, fixed far out from the world ---
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xfffbe6, fog: false, depthWrite: false });
  sunMaterial.name = MATERIAL_NAMES.sun;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(14, 40), sunMaterial);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(252);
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

  // --- the atlas, painted once and sampled by every block face ---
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

  // --- the twelve sunstones: gold crystals that bob and turn over their ground ---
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
  let stoneViews = [];

  function bindStones() {
    if (boundStones === world.stones) return;
    boundStones = world.stones;
    for (const view of stoneViews) stonesGroup.remove(view.root);
    stoneViews = world.stones.map((stone) => {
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

  // --- the three moonshards: larger and colder than a sunstone, and only reachable after a
  // flip turns the sky underfoot ---
  const shardsGroup = new THREE.Group();
  scene.add(shardsGroup);
  const shardGeometry = new THREE.OctahedronGeometry(0.42, 0);
  const shardCoreGeometry = new THREE.OctahedronGeometry(0.18, 0);
  const shardMaterial = new THREE.MeshBasicMaterial({ color: 0x7ef4ff });
  shardMaterial.name = MATERIAL_NAMES.moonshard;
  const shardCoreMaterial = new THREE.MeshBasicMaterial({ color: 0xf2ffff });
  shardCoreMaterial.name = MATERIAL_NAMES.moonshardCore;
  const shardHaloMaterial = new THREE.SpriteMaterial({
    map: glow,
    color: 0x9df7ff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
  });
  shardHaloMaterial.name = MATERIAL_NAMES.moonshardHalo;

  let boundShards = null;
  let shardViews = [];

  function bindShards() {
    if (boundShards === world.shards) return;
    boundShards = world.shards;
    for (const view of shardViews) shardsGroup.remove(view.root);
    shardViews = world.shards.map((shard) => {
      const root = new THREE.Group();
      root.position.set(shard.x, shard.y, shard.z);
      const core = new THREE.Mesh(shardCoreGeometry, shardCoreMaterial);
      root.add(new THREE.Mesh(shardGeometry, shardMaterial));
      root.add(core);
      const halo = new THREE.Sprite(shardHaloMaterial);
      halo.scale.setScalar(2.6);
      root.add(halo);
      shardsGroup.add(root);
      return { shard, root, core };
    });
  }

  // --- the three flip rings: wide pink hoops lying flat in the sky, their rims beaded with
  // little mint lights so a hoop reads from a distance ---
  const ringsGroup = new THREE.Group();
  scene.add(ringsGroup);
  const ringGeometry = new THREE.TorusGeometry(RING_RADIUS, 0.14, 8, 44);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xff7bd5 });
  ringMaterial.name = MATERIAL_NAMES.ring;
  const beadGeometry = new THREE.SphereGeometry(0.13, 8, 6);
  const beadMaterial = new THREE.MeshBasicMaterial({ color: 0x7ef4ff });
  beadMaterial.name = MATERIAL_NAMES.ringBead;
  const ringHaloMaterial = new THREE.SpriteMaterial({
    map: glow,
    color: 0xff9ae0,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    fog: false,
  });
  ringHaloMaterial.name = MATERIAL_NAMES.ringHalo;

  let boundRings = null;
  let ringViews = [];

  function bindRings() {
    if (boundRings === world.rings) return;
    boundRings = world.rings;
    for (const view of ringViews) ringsGroup.remove(view.root);
    ringViews = world.rings.map((ring) => {
      const root = new THREE.Group();
      root.position.set(ring.x, ring.y, ring.z);
      // A torus is born in the xy plane; laid on its back it becomes a hoop to fall through.
      const hoop = new THREE.Mesh(ringGeometry, ringMaterial);
      hoop.rotation.x = Math.PI / 2;
      root.add(hoop);
      const beads = [];
      for (let i = 0; i < 6; i += 1) {
        const bead = new THREE.Mesh(beadGeometry, beadMaterial);
        root.add(bead);
        beads.push(bead);
      }
      const halo = new THREE.Sprite(ringHaloMaterial);
      halo.scale.setScalar(5.6);
      root.add(halo);
      ringsGroup.add(root);
      return { ring, root, halo, beads };
    });
  }

  // --- dust: a pooled spray of little cubes thrown by mining, placing and every pickup. The
  // cubes fall the way gravity currently pulls, so a flip turns the dust over too. ---
  const dustGeometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const dustPoolMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  dustPoolMaterial.name = MATERIAL_NAMES.dust;
  const dustMaterials = new Map();
  const dust = [];
  for (let i = 0; i < DUST_COUNT; i += 1) {
    const mesh = new THREE.Mesh(dustGeometry, dustPoolMaterial);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    dust.push({ mesh, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, scale: 1 });
  }
  let dustCursor = 0;

  /** One material per dust colour, created on first use and reused for the whole run. */
  function dustMaterialFor(color) {
    let material = dustMaterials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color });
      material.name = `flipstone-dust-${String(color).replace('#', '').toLowerCase()}`;
      dustMaterials.set(color, material);
    }
    return material;
  }

  /** Throw a handful of little cubes out of a point: the dust of a broken or placed block. */
  function burst(x, y, z, color, count = 12, power = 3.2) {
    const material = dustMaterialFor(color);
    for (let i = 0; i < count; i += 1) {
      const mote = dust[dustCursor];
      dustCursor = (dustCursor + 1) % DUST_COUNT;
      const angle = Math.random() * Math.PI * 2;
      const speed = power * (0.45 + Math.random() * 0.75);
      mote.vx = Math.cos(angle) * speed * 0.8;
      mote.vz = Math.sin(angle) * speed * 0.8;
      mote.vy = (0.25 + Math.random() * 0.9) * speed;
      mote.scale = 0.55 + Math.random() * 0.85;
      mote.maxLife = 0.38 + Math.random() * 0.34;
      mote.life = mote.maxLife;
      mote.mesh.material = material;
      mote.mesh.position.set(
        x + (Math.random() - 0.5) * 0.7,
        y + (Math.random() - 0.5) * 0.7,
        z + (Math.random() - 0.5) * 0.7,
      );
      mote.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      mote.mesh.scale.setScalar(mote.scale);
      mote.mesh.visible = true;
    }
  }

  function updateDust(dt, gravity) {
    if (dt <= 0) return;
    const pull = gravity > 0 ? -1 : 1; // positive gravity falls toward -y
    const damping = Math.max(0, 1 - dt * 1.6);
    for (const mote of dust) {
      if (mote.life <= 0) continue;
      mote.life -= dt;
      if (mote.life <= 0) {
        mote.mesh.visible = false;
        continue;
      }
      mote.vy += pull * DUST_PULL * dt;
      mote.vx *= damping;
      mote.vz *= damping;
      mote.mesh.position.x += mote.vx * dt;
      mote.mesh.position.y += mote.vy * dt;
      mote.mesh.position.z += mote.vz * dt;
      mote.mesh.rotation.x += dt * 5;
      mote.mesh.rotation.y += dt * 7;
      mote.mesh.scale.setScalar(mote.scale * (mote.life / mote.maxLife));
    }
  }

  // --- the outline on the aimed block ---
  const aimMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  aimMaterial.name = MATERIAL_NAMES.aim;
  const aim = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
    aimMaterial,
  );
  aim.visible = false;
  scene.add(aim);

  // --- sections -----------------------------------------------------------------------
  // Each section owns one SectionMeshBuilder whose vertex arrays are refilled in place. The
  // BufferGeometry keeps pointing at those arrays and uploads only the span a rebuild wrote,
  // so an edit allocates no new mesh and no new vertex memory after the first build.
  const chunkGroup = new THREE.Group();
  scene.add(chunkGroup);
  const chunks = new Map();
  const stats = { buildMs: 0, sections: 0, lastRemeshMs: 0, remeshCount: 0, remeshTotalMs: 0 };

  /** Tell three to re-upload only the elements this rebuild touched. */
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

  function dropChunk(key) {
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

  function visibleSectionCount() {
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
      // Keep the builder and its memory even when the section empties out: digging a section
      // bare should not make the next block placed there allocate a new one.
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
    for (const key of [...chunks.keys()]) dropChunk(key);
    stonesGroup.clear();
    shardsGroup.clear();
    ringsGroup.clear();
    boundStones = null;
    boundShards = null;
    boundRings = null;
    stoneViews = [];
    shardViews = [];
    ringViews = [];
    const started = performance.now();
    for (let cy = 0; cy < SECTION_Y; cy += 1) {
      for (let cz = 0; cz < SECTION_Z; cz += 1) {
        for (let cx = 0; cx < SECTION_X; cx += 1) rebuildSection(cx, cy, cz);
      }
    }
    stats.buildMs = performance.now() - started;
    stats.sections = visibleSectionCount();
  }

  /**
   * Rebuild only the sections an edit touched (the world names the edited one, the rules add
   * the neighbours a face can reach across). This is the hot path after mining or placing: a
   * handful of sections, a few milliseconds.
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

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const pixelRatio = renderer.getPixelRatio();
    if (canvas.width === Math.floor(width * pixelRatio) && canvas.height === Math.floor(height * pixelRatio)) {
      return;
    }
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  let lastTime = 0;

  /** Paint one frame of `game` at `time` seconds, used to bob and spin the pickups. */
  function draw(game, time) {
    resize();
    bindStones();
    bindShards();
    bindRings();

    const player = game.player;
    const dt = Math.min(0.05, Math.max(0, time - lastTime));
    lastTime = time;
    updateDust(dt, player.gravity);

    if (game.state.mode === MODE_TITLE) {
      // A slow orbit around the island pair: the title is a live view of the world.
      const angle = time * 0.16 + 0.85;
      camera.position.set(
        ORBIT.x + Math.cos(angle) * ORBIT.radius,
        ORBIT.height + Math.sin(time * 0.21) * 2.6,
        ORBIT.z + Math.sin(angle) * ORBIT.radius,
      );
      camera.lookAt(ORBIT.x, ORBIT.y, ORBIT.z);
    } else {
      camera.position.set(player.x, player.y + EYE_HEIGHT, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
    }

    for (const view of stoneViews) {
      const stone = view.stone;
      view.root.visible = !stone.taken;
      if (stone.taken) continue;
      const bob = Math.sin(time * 1.7 + stone.phase) * 0.11;
      view.root.position.set(stone.x, stone.y + bob, stone.z);
      view.root.rotation.y = time * 0.9 + stone.phase;
      view.core.rotation.y = -time * 1.4;
    }

    for (const view of shardViews) {
      const shard = view.shard;
      view.root.visible = !shard.taken;
      if (shard.taken) continue;
      const bob = Math.sin(time * 1.25 + shard.phase) * 0.16;
      view.root.position.set(shard.x, shard.y + bob, shard.z);
      view.root.rotation.y = -time * 0.7 + shard.phase;
      view.root.rotation.x = 0.35;
      view.core.rotation.y = time * 1.8;
      view.root.scale.setScalar(1 + Math.sin(time * 2.3 + shard.phase) * 0.05);
    }

    for (const view of ringViews) {
      const ring = view.ring;
      view.halo.scale.setScalar(5.4 + Math.sin(time * 1.8 + ring.phase) * 0.5);
      view.root.rotation.y = time * 0.11 + ring.phase;
      for (let i = 0; i < view.beads.length; i += 1) {
        const turn = time * 1.45 + ring.phase + (i * Math.PI * 2) / view.beads.length;
        view.beads[i].position.set(
          Math.cos(turn) * ring.radius,
          Math.sin(turn * 2 + ring.phase) * 0.12,
          Math.sin(turn) * ring.radius,
        );
      }
    }

    // The sun's halo brightens while the sky is pulling the walker up.
    sunHalo.material.opacity = player.gravity < 0 ? 0.5 : 0.38;

    const target = game.state.mode === MODE_PLAY ? game.state.target : null;
    if (target && target.id) {
      aim.visible = true;
      aim.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    } else {
      aim.visible = false;
    }

    renderer.render(scene, camera);
  }

  return {
    renderer,
    scene,
    camera,
    atlas,
    draw,
    burst,
    buildAll,
    remeshSections,
    stats,
    materialNames: MATERIAL_NAMES,
  };
}
