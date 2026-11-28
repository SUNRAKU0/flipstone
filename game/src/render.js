// Everything the player sees: the world mesh, a two-sided sky, the hanging sunstones, the block the
// crosshair targets, and the dust knocked loose by mining and building.

import { COLORS, VIEW } from './config.js';
import { buildWorldGeometry } from './mesher.js';

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(COLORS.fog, 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(COLORS.fog, 52, 190);

    this.camera = new THREE.PerspectiveCamera(VIEW.fov, 1, VIEW.near, VIEW.far);
    this.camera.rotation.order = 'YXZ';

    this.gravity = 1;
    this.gravityTarget = 1;
    this.skyColors = {
      low: new THREE.Color(COLORS.skyLow),
      high: new THREE.Color(COLORS.skyHigh),
      lowUp: new THREE.Color(COLORS.skyUpLow),
      highUp: new THREE.Color(COLORS.skyUpHigh),
      glow: new THREE.Color(COLORS.glow),
      glowUp: new THREE.Color(COLORS.glowUp),
      fog: new THREE.Color(COLORS.fog),
      fogUp: new THREE.Color(COLORS.fogUp),
    };

    this.buildSky();
    this.buildSun();
    this.buildStars();
    this.buildSunstones();
    this.buildHighlight();
    this.buildParticles();
    this.worldMesh = null;
    this.worldMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    this.resize();
  }

  // ---------------------------------------------------------------- sky
  buildSky() {
    const geometry = new THREE.SphereGeometry(240, 24, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: this.skyColors.high.clone() },
        bottomColor: { value: this.skyColors.low.clone() },
        glowColor: { value: this.skyColors.glow.clone() },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 glowColor;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y * 0.5 + 0.5;
          vec3 sky = mix(bottomColor, topColor, pow(clamp(h, 0.0, 1.0), 2.1));
          float band = exp(-abs(h - 0.5) * 6.0);
          sky += glowColor * band * 0.22;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(geometry, this.skyMaterial);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  /** A soft luminous disc: warm sun below, cold moon above once gravity is reversed. */
  buildSun() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 252, 235, 1)');
    grad.addColorStop(0.24, 'rgba(255, 236, 186, 0.95)');
    grad.addColorStop(0.55, 'rgba(255, 205, 130, 0.22)');
    grad.addColorStop(1, 'rgba(255, 190, 120, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    this.sunMaterial = new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.sun = new THREE.Sprite(this.sunMaterial);
    this.sun.scale.set(46, 46, 1);
    this.sun.renderOrder = -8;
    this.scene.add(this.sun);
  }

  buildStars() {
    const count = 700;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 200;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: 0xd8fff4,
      size: 1.9,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(geometry, this.starMaterial);
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);
  }

  // ---------------------------------------------------------------- world mesh
  setWorld(world) {
    if (this.worldMesh) {
      this.scene.remove(this.worldMesh);
      this.worldMesh.geometry.dispose();
    }
    const geometry = buildWorldGeometry(world);
    this.worldMesh = new THREE.Mesh(geometry, this.worldMaterial);
    this.scene.add(this.worldMesh);
  }

  // ---------------------------------------------------------------- sunstones
  buildSunstones() {
    this.sunGroup = new THREE.Group();
    this.scene.add(this.sunGroup);
    this.sunMeshes = [];

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 64;
    const ctx = glowCanvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 246, 205, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 199, 92, 0.55)');
    grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const glowTexture = new THREE.CanvasTexture(glowCanvas);
    this.glowMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffc65c,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    const coreGeometry = new THREE.OctahedronGeometry(0.34, 0);
    this.sunstoneMaterial = new THREE.MeshBasicMaterial({ color: COLORS.sunstone, fog: false });
    this.sunRingMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3c4, wireframe: true, fog: false, transparent: true, opacity: 0.5 });
  }

  /** Rebuild the hanging crystals from the world's remaining sunstone spots. */
  syncSunstones(world) {
    for (const mesh of this.sunMeshes) {
      this.sunGroup.remove(mesh.core);
      this.sunGroup.remove(mesh.halo);
      mesh.core.geometry.dispose();
    }
    this.sunMeshes = [];
    for (const stone of world.sunstones) {
      if (stone.taken) continue;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.33, 0), this.sunstoneMaterial);
      core.position.set(stone.x, stone.y, stone.z);
      const halo = new THREE.Sprite(this.glowMaterial);
      halo.position.copy(core.position);
      halo.scale.set(2.6, 2.6, 1);
      this.sunGroup.add(core);
      this.sunGroup.add(halo);
      this.sunMeshes.push({ core, halo, base: stone.y, phase: Math.random() * Math.PI * 2, stone });
    }
  }

  // ---------------------------------------------------------------- targeting box
  buildHighlight() {
    const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    const material = new THREE.LineBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.85, fog: false });
    this.highlight = new THREE.LineSegments(geometry, material);
    this.highlight.visible = false;
    this.scene.add(this.highlight);
  }

  showTarget(hit) {
    if (!hit) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.visible = true;
    this.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }

  // ---------------------------------------------------------------- particles
  buildParticles() {
    const capacity = 140;
    const geometry = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    const material = new THREE.MeshBasicMaterial({ vertexColors: false, fog: true });
    this.particles = new THREE.InstancedMesh(geometry, material, capacity);
    this.particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particles.count = capacity;
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);

    this.particleState = [];
    for (let i = 0; i < capacity; i++) {
      this.particleState.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1 });
      this.particles.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleCursor = 0;
    this.transform = new THREE.Object3D();
  }

  burst(x, y, z, color, count = 14, spread = 3.4, lift = 2.2) {
    const base = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const slot = this.particleCursor;
      const p = this.particleState[slot];
      this.particleCursor = (this.particleCursor + 1) % this.particleState.length;
      p.x = x + (Math.random() - 0.5) * 0.7;
      p.y = y + (Math.random() - 0.5) * 0.7;
      p.z = z + (Math.random() - 0.5) * 0.7;
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = Math.random() * lift * (this.gravityTarget > 0 ? 1 : -1) + (this.gravityTarget > 0 ? 0.6 : -0.6);
      p.vz = (Math.random() - 0.5) * spread;
      p.life = p.max = 0.5 + Math.random() * 0.5;
      p.size = 0.6 + Math.random() * 0.8;
      const tint = base.clone();
      tint.offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.18);
      this.particles.setColorAt(slot, tint);
    }
    if (this.particles.instanceColor) this.particles.instanceColor.needsUpdate = true;
  }

  updateParticles(dt) {
    const gravity = 13 * this.gravity;
    for (let i = 0; i < this.particleState.length; i++) {
      const p = this.particleState[i];
      if (p.life <= 0) {
        this.transform.position.set(0, -1000, 0);
        this.transform.scale.setScalar(0.001);
      } else {
        p.life -= dt;
        p.vy -= gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const k = Math.max(0, p.life / p.max);
        this.transform.position.set(p.x, p.y, p.z);
        this.transform.scale.setScalar(p.size * (0.35 + k * 0.65));
        this.transform.rotation.set(p.life * 6, p.life * 4, 0);
      }
      this.transform.updateMatrix();
      this.particles.setMatrixAt(i, this.transform.matrix);
    }
    this.particles.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- frame
  setGravity(gravity) {
    this.gravityTarget = gravity;
  }

  update(dt, camera) {
    this.gravity += (this.gravityTarget - this.gravity) * Math.min(1, dt * 4.5);

    const upside = (1 - this.gravity) / 2;
    const blend = Math.min(1, dt * 3);
    this.skyMaterial.uniforms.bottomColor.value.lerp(this.skyColors.low.clone().lerp(this.skyColors.lowUp, upside), blend);
    this.skyMaterial.uniforms.topColor.value.lerp(this.skyColors.high.clone().lerp(this.skyColors.highUp, upside), blend);
    this.skyMaterial.uniforms.glowColor.value.lerp(this.skyColors.glow.clone().lerp(this.skyColors.glowUp, upside), blend);
    this.scene.fog.color.lerp(this.skyColors.fog.clone().lerp(this.skyColors.fogUp, upside), blend);
    this.starMaterial.opacity += (Math.max(0, upside) * 0.9 - this.starMaterial.opacity) * blend;
    this.sunMaterial.color.lerp(new THREE.Color(upside > 0.5 ? 0xbfe6ff : 0xffffff), blend);
    // Sunstones warm toward gold again as they near the camera's sky.
    this.sunstoneMaterial.color.lerp(
      new THREE.Color(upside > 0.5 ? 0xbfe6ff : COLORS.sunstone),
      Math.min(1, dt * 2.5),
    );

    const time = performance.now() / 1000;
    for (const mesh of this.sunMeshes) {
      const bob = Math.sin(time * 1.7 + mesh.phase) * 0.16;
      mesh.core.position.y = mesh.base + bob;
      mesh.core.rotation.y = time * 1.1 + mesh.phase;
      mesh.core.rotation.x = time * 0.6;
      mesh.halo.position.y = mesh.core.position.y;
      const pulse = 2.3 + Math.sin(time * 2.4 + mesh.phase) * 0.3;
      mesh.halo.scale.set(pulse, pulse, 1);
    }

    if (this.sky) this.sky.position.set(camera.position.x, 0, camera.position.z);
    if (this.stars) this.stars.position.set(camera.position.x, 0, camera.position.z);
    if (this.sun) {
      const dirY = 0.62 * this.gravity;
      this.sun.position.set(
        camera.position.x + 96,
        camera.position.y + dirY * 128,
        camera.position.z - 104,
      );
      this.sunMaterial.opacity = 0.85;
    }
    this.updateParticles(dt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }
}

