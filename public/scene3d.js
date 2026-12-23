// Three.js 3D 牌桌：3D 桌面、3D 手牌、3D 出牌与底牌。
// 只负责渲染与手牌点击；叫分/出牌规则仍由原状态机处理。

import * as THREE from './vendor/three.module.js';
import { cardRank, cardSuit, RANK_LABEL, TYPE_NAMES } from './shared/rules.js';

const CARD_W = 1;
const CARD_H = 1.4;
const CARD_T = 0.035;

const TEX_W = 224;
const TEX_H = 314;

const FACE = 4;
const BACK = 5;

const SUIT_RED = new Set(['♥', '♦']);

const THEMES = {
  jiangnan: {
    id: 'jiangnan',
    name: '江南水乡',
    felt: '#0d6a55',
    feltHi: '#1aa17c',
    floor: ['#0b4350', '#062638', '#020c16'],
    wood: 0x6b3d22,
    gold: 0xffd166,
    fog: 0x03141c,
    fogDensity: 0.026,
    hemi: [0xfff2d6, 0x06221c, 0.9],
    key: [0xfff0cc, 3.2],
    fill: [0x6fe8c8, 0.55],
    rim: [0xffc56b, 0.72],
    exposure: 1.2,
    accent: 0xffd166,
    particle: 0xffe08a,
    deco: 'lantern'
  },
  cyber: {
    id: 'cyber',
    name: '赛博朋克',
    felt: '#1a0f33',
    feltHi: '#2a1552',
    floor: ['#160b2b', '#0a0618', '#03020a'],
    wood: 0x241640,
    gold: 0x22d3ee,
    fog: 0x0a0620,
    fogDensity: 0.036,
    hemi: [0x9a7bff, 0x05030c, 0.5],
    key: [0xd7c8ff, 1.95],
    fill: [0xff2bd6, 0.55],
    rim: [0x22d3ee, 0.9],
    exposure: 1.0,
    accent: 0x22d3ee,
    particle: 0x22d3ee,
    deco: 'neon'
  },
  casino: {
    id: 'casino',
    name: '皇家赌场',
    felt: '#6b1320',
    feltHi: '#8d1a2b',
    floor: ['#3a0a12', '#1c0408', '#070102'],
    wood: 0x3a1d10,
    gold: 0xf0c060,
    fog: 0x24050a,
    fogDensity: 0.03,
    hemi: [0xffd9a0, 0x1a0306, 0.55],
    key: [0xffd9a0, 2.5],
    fill: [0xff7a4a, 0.4],
    rim: [0xffcf7a, 0.65],
    exposure: 1.1,
    accent: 0xffd166,
    particle: 0xffc46b,
    deco: 'chandelier'
  }
};

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Scene3D {
  constructor(canvas, { onCardState, onCardDouble, onSwipeUp, onDragEnd, onFail }) {
    this.canvas = canvas;
    this.onCardState = onCardState;
    this.onCardDouble = onCardDouble;
    this.onSwipeUp = onSwipeUp;
    this.onDragEnd = onDragEnd;
    this.onFail = onFail;
    this.failed = false;
    this.state = null;
    this.selected = new Set();
    this.cards = new Map();
    this.handMeshes = [];
    this.backMeshes = [];
    this.labels = {};
    this.textures = new Map();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.handScale = 1;
    this.handBoost = 1;
    this.drag = null;
    this.dragging = false;
    this.lastTap = { id: null, t: 0 };
    this.colorblind = false;
    this.reducedMotion = false;
    this.night = false;
    this.themeId = 'jiangnan';
    this.theme = THEMES.jiangnan;
    this.time = 0;
    this.lastPlaySig = '';
    this.focusOffset = new THREE.Vector3();
    this.focusTarget = new THREE.Vector3();
    this.zeroOffset = new THREE.Vector3(0, 0, 0);
    this.focusUntil = 0;
    this.impactT = 0;
    this.pulseT = 0;
    this.pulseKind = '';
    this.deco = new THREE.Group();
    this.scene = new THREE.Scene();
    this.camHome = new THREE.Vector3(0, 7.8, 7.8);
    this.camLookHome = new THREE.Vector3(0, 0.05, 0.35);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    this.camLook = this.camLookHome.clone();

    this.edgeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0e6d0,
      roughness: 0.6,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.45
    });
    this.backMat = new THREE.MeshPhysicalMaterial({
      map: this.backTexture(),
      roughness: 0.5,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35
    });

    this.geometry = new THREE.BoxGeometry(CARD_W, CARD_H, CARD_T);
    this.cardEdges = new THREE.EdgesGeometry(this.geometry);
    this.buildRoom();
    this.buildTable();
    this.buildLights();
    this.buildBackCards();
    this.buildParticles();
    this.applyTheme(this.themeId);
    this.bindEvents();
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.failed) return;
      this.failed = true;
      if (this.onFail) this.onFail();
    });

    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement || canvas);
    this.animate();
  }

  /* ---------------- 场景 ---------------- */

  buildRoom() {
    const floorTex = this.floorTexture();
    this.floorMat = new THREE.MeshPhysicalMaterial({
      map: floorTex,
      roughness: 0.92,
      metalness: 0.02,
      clearcoat: 0.08
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.scene.add(this.deco);
    this.scene.fog = new THREE.FogExp2(this.theme.fog, this.theme.fogDensity);
  }

  buildTable() {
    this.woodMat = new THREE.MeshPhysicalMaterial({
      color: this.theme.wood,
      roughness: 0.46,
      metalness: 0.18,
      clearcoat: 0.4,
      clearcoatRoughness: 0.4
    });

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.75, 4.95, 0.55, 72), this.woodMat);
    rim.position.y = -0.27;
    rim.castShadow = true;
    rim.receiveShadow = true;
    this.scene.add(rim);

    this.feltMat = new THREE.MeshPhysicalMaterial({
      map: this.feltTexture(),
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.55
    });
    const felt = new THREE.Mesh(new THREE.CircleGeometry(4.55, 72), this.feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = 0.012;
    felt.receiveShadow = true;
    this.scene.add(felt);

    this.goldMat = new THREE.MeshPhysicalMaterial({
      color: this.theme.gold,
      metalness: 0.85,
      roughness: 0.28,
      clearcoat: 0.5
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.055, 12, 96), this.goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.03;
    ring.castShadow = true;
    this.scene.add(ring);
  }

  buildLights() {
    const t = this.theme;
    this.hemiLight = new THREE.HemisphereLight(t.hemi[0], t.hemi[1], t.hemi[2]);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(t.key[0], t.key[1]);
    this.keyLight.position.set(4.5, 10.5, 6.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -8;
    this.keyLight.shadow.camera.right = 8;
    this.keyLight.shadow.camera.top = 8;
    this.keyLight.shadow.camera.bottom = -8;
    this.keyLight.shadow.bias = -0.0006;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.PointLight(t.fill[0], t.fill[1], 24, 2);
    this.fillLight.position.set(-5, 4.5, 3.5);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(t.rim[0], t.rim[1]);
    this.rimLight.position.set(-5, 6, -6);
    this.scene.add(this.rimLight);

    this.flashLight = new THREE.PointLight(0xffffff, 0, 20, 2);
    this.flashLight.position.set(0, 3.2, 1.8);
    this.scene.add(this.flashLight);

    // 手牌专用暖白补光，避免赛博/赌场主题把牌面染色过重
    this.handLight = new THREE.PointLight(0xfff8ec, 16, 9, 2);
    this.handLight.position.set(0, 3.4, 6.4);
    this.scene.add(this.handLight);
  }

  buildBackCards() {
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(this.geometry, [
        this.edgeMat,
        this.edgeMat,
        this.edgeMat,
        this.edgeMat,
        this.backMat,
        this.backMat
      ]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.scale.setScalar(0.82);
      this.backMeshes.push(mesh);
      this.scene.add(mesh);
    }
  }

  buildParticles() {
    const count = 90;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3.2 + Math.random() * 3.4;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.1 + Math.random() * 4.4;
      pos[i * 3 + 2] = Math.sin(a) * r - 0.6;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: this.theme.particle,
      size: 0.075,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.particles = new THREE.Points(geo, mat);
    this.particles.renderOrder = 5;
    this.scene.add(this.particles);
  }

  clearDeco() {
    this.ripples = [];
    this.neonParts = [];
    this.flames = [];
    this.lanterns = [];
    this.candleLight = null;
    for (const child of [...this.deco.children]) {
      this.deco.remove(child);
      child.traverse?.((o) => {
        if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) if (m.map) m.map.dispose?.();
          for (const m of mats) m.dispose();
        }
      });
    }
  }

  buildDecorations() {
    this.clearDeco();
    const t = this.theme;

    if (t.deco === 'lantern') {
      const red = new THREE.MeshPhysicalMaterial({
        color: 0xc22d2d,
        emissive: 0x8a1414,
        emissiveIntensity: 0.65,
        roughness: 0.42,
        clearcoat: 0.5
      });
      const gold = new THREE.MeshPhysicalMaterial({
        color: t.gold,
        metalness: 0.9,
        roughness: 0.3
      });
      const spots = [
        [-2.6, 2.6, -2.6],
        [2.6, 2.6, -2.6],
        [-3.8, 2.3, -1.6],
        [3.8, 2.3, -1.6]
      ];
      for (const [x, y, z] of spots) {
        const g = new THREE.Group();
        g.position.set(x, y, z);
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), red);
        body.scale.set(1, 1.2, 1);
        g.add(body);
        const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.09, 16), gold);
        capTop.position.y = 0.42;
        g.add(capTop);
        const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.08, 16), gold);
        capBot.position.y = -0.42;
        g.add(capBot);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.012, 0.5, 8), gold);
        tassel.position.y = -0.7;
        g.add(tassel);
        const cord = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.012, 2.2, 6),
          new THREE.MeshBasicMaterial({ color: 0x1b1510 })
        );
        cord.position.y = 1.55;
        g.add(cord);
        this.lanterns.push({ group: g, body, red, phase: Math.random() * Math.PI * 2 });
        this.deco.add(g);
      }

      // 水面涟漪
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0x7fe6c0,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3 + i * 0.55, 0.018, 8, 72), mat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(i === 1 ? -1.6 : 1.2, -0.5, -1.4);
        this.ripples.push({ mesh: ring, phase: i * 1.9 });
        this.deco.add(ring);
      }
    } else if (t.deco === 'neon') {
      const cyan = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending
      });
      const magenta = new THREE.MeshBasicMaterial({
        color: 0xff2bd6,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
      });
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5 + i * 0.35, 0.018, 8, 110), i % 2 ? magenta : cyan);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, 2.35 + i * 0.8, -2.2);
        this.neonParts.push({ mesh: ring, phase: i * 1.4, base: 0.8 });
        this.deco.add(ring);
      }
      const bars = [
        [-5.2, 1.6, -2.2],
        [5.2, 1.6, -2.2],
        [-4.5, 2.0, -3.6],
        [4.5, 2.0, -3.6]
      ];
      bars.forEach(([x, y, z], i) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.4, 0.05), i % 2 ? magenta : cyan);
        bar.position.set(x, y, z);
        this.neonParts.push({ mesh: bar, phase: i * 1.1, base: 0.75 });
        this.deco.add(bar);
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.18, 0.18),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff2bd6 : 0x22d3ee, transparent: true, opacity: 0.7 })
        );
        cube.position.set(x * 0.8, y + 1.5 + (i % 2) * 0.35, z * 0.88);
        this.neonParts.push({ mesh: cube, phase: i * 2, base: 0.6 });
        this.deco.add(cube);
      });
    } else {
      const gold = new THREE.MeshPhysicalMaterial({
        color: t.gold,
        metalness: 0.9,
        roughness: 0.26,
        clearcoat: 0.6
      });
      const group = new THREE.Group();
      group.position.set(0, 4.75, -0.6);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 + i * 0.32, 0.035, 10, 48), gold);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -i * 0.28;
        group.add(ring);
      }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), gold);
      stem.position.y = 0.7;
      group.add(stem);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 10), new THREE.MeshPhysicalMaterial({ color: 0xf7e7c2, roughness: 0.55 }));
        candle.position.set(Math.cos(a) * 0.9, -0.22, Math.sin(a) * 0.9);
        group.add(candle);
        const flameMat = new THREE.MeshBasicMaterial({
          color: 0xffb347,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending
        });
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flameMat);
        flame.scale.set(1, 1.7, 1);
        flame.position.set(candle.position.x, 0.02, candle.position.z);
        group.add(flame);
        this.flames.push({ mesh: flame, phase: Math.random() * 6.28 });
      }
      this.candleLight = new THREE.PointLight(0xffb066, 0.5, 12, 2);
      this.candleLight.position.set(0, 4.2, -0.6);
      group.add(this.candleLight);
      this.deco.add(group);
    }
  }

  applyTheme(id) {
    const theme = THEMES[id] || THEMES.jiangnan;    this.themeId = theme.id;
    this.theme = theme;

    if (this.woodMat) this.woodMat.color.setHex(theme.wood);
    if (this.goldMat) this.goldMat.color.setHex(theme.gold);
    if (this.floorMat) {
      const old = this.floorMat.map;
      this.floorMat.map = this.floorTexture();
      this.floorMat.needsUpdate = true;
      if (old && old !== this.floorMat.map) old.dispose();
    }
    if (this.feltMat) {
      const old = this.feltMat.map;
      this.feltMat.map = this.feltTexture();
      this.feltMat.needsUpdate = true;
      if (old && old !== this.feltMat.map) old.dispose();
    }
    if (this.scene.fog) {
      this.scene.fog.color.setHex(theme.fog);
      this.scene.fog.density = theme.fogDensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(theme.hemi[0]);
      this.hemiLight.groundColor.setHex(theme.hemi[1]);
      this.hemiLight.intensity = theme.hemi[2] * 1.25;
    }
    if (this.keyLight) {
      this.keyLight.color.setHex(theme.key[0]);
      this.keyLight.intensity = theme.key[1] * 1.28;
    }
    if (this.fillLight) {
      this.fillLight.color.setHex(theme.fill[0]);
      this.fillLight.intensity = theme.fill[1] * 1.45;
    }
    if (this.rimLight) {
      this.rimLight.color.setHex(theme.rim[0]);
      this.rimLight.intensity = theme.rim[1] * 1.45;
    }
    if (this.particles) this.particles.material.color.setHex(theme.particle);
    this.renderer.toneMappingExposure = theme.exposure * 1.22 * (this.night ? 0.78 : 1);

    this.buildDecorations();
    this.layout();
  }

  setTheme(id) {
    if (id === this.themeId) return;
    this.applyTheme(id);
  }

  setNight(on) {
    this.night = !!on;
    this.renderer.toneMappingExposure =
      this.theme.exposure * 1.22 * (this.night ? 0.78 : 1);
    if (this.hemiLight) this.hemiLight.intensity = this.theme.hemi[2] * 1.25 * (this.night ? 0.72 : 1);
    if (this.keyLight) this.keyLight.intensity = this.theme.key[1] * 1.28 * (this.night ? 0.78 : 1);
  }

  setReducedMotion(on) {
    this.reducedMotion = !!on;
    this.impactT = 0;
    this.pulseT = 0;
  }

  setColorblind(on) {
    const next = !!on;
    if (next === this.colorblind && this.cards.size) return;
    this.colorblind = next;
    this.textures.clear();
    for (const [id, mesh] of this.cards) {
      const face = mesh.material[4];
      if (!face) continue;
      if (face.map) face.map.dispose();
      face.map = this.faceTexture(id);
      face.needsUpdate = true;
    }
    this.layout();
  }

  pulse(kind) {
    if (this.reducedMotion) return;
    this.pulseKind = kind;
    this.pulseT = 1;
    if (kind === 'bomb') {
      this.impactT = 1;
      if (this.flashLight) {
        this.flashLight.color.setHex(0xff7a3c);
        this.flashLight.intensity = 6;
      }
    } else if (kind === 'win') {
      if (this.flashLight) {
        this.flashLight.color.setHex(0xffd166);
        this.flashLight.intensity = 3;
      }
    } else {
      if (this.flashLight) {
        this.flashLight.color.setHex(0xfff0cf);
        this.flashLight.intensity = 1.2;
      }
    }
  }

  focusPlay(seat) {
    if (this.reducedMotion || !this.state) return;
    const diff = (seat - this.state.you + 3) % 3;
    // 机位只做轻微、平滑的侧移聚焦，避免出牌时镜头猛甩
    if (diff === 0) this.focusTarget.set(0, -0.04, 0.12);
    else if (diff === 1) this.focusTarget.set(-0.72, 0.03, -0.1);
    else this.focusTarget.set(0.72, 0.03, -0.1);
    this.focusUntil = performance.now() + 760;
  }

  /* ---------------- 贴图 ---------------- */

  faceTexture(id) {
    if (this.textures.has(id)) return this.textures.get(id);
    const rank = cardRank(id);
    const suit = cardSuit(id);
    const red = rank === 17 || SUIT_RED.has(suit);
    const label = RANK_LABEL[rank];

    const canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
    bg.addColorStop(0, '#fffefa');
    bg.addColorStop(0.55, '#fbf7ec');
    bg.addColorStop(1, '#ece3cf');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    roundedRect(ctx, 5, 5, TEX_W - 10, TEX_H - 10, 16);
    ctx.strokeStyle = 'rgba(42,32,12,.32)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // 纸张纤维与烫金内框，增加实体卡牌质感
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(120,100,60,.045)' : 'rgba(255,255,255,.05)';
      ctx.fillRect(Math.random() * TEX_W, Math.random() * TEX_H, 1, 1);
    }
    roundedRect(ctx, 12, 12, TEX_W - 24, TEX_H - 24, 12);
    ctx.strokeStyle = 'rgba(190,158,88,.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (this.colorblind) {
      ctx.fillStyle = red ? '#2166d6' : '#20242c';
      ctx.beginPath();
      if (red) ctx.arc(TEX_W - 26, 26, 5, 0, Math.PI * 2);
      else ctx.rect(TEX_W - 32, 21, 11, 11);
      ctx.fill();
    }

    const color = red
      ? this.colorblind
        ? '#2166d6'
        : '#cf3b31'
      : this.colorblind
        ? '#20242c'
        : '#1c1c20';
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    if (rank >= 16) {
      ctx.font = `700 ${TEX_W * 0.12}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.save();
      ctx.translate(TEX_W * 0.12, TEX_H * 0.08);
      ctx.textAlign = 'center';
      for (let i = 0; i < label.length; i++) {
        ctx.fillText(label[i], 0, i * TEX_W * 0.12);
      }
      ctx.restore();

      ctx.save();
      ctx.translate(TEX_W / 2, TEX_H * 0.62);
      ctx.rotate(Math.PI / 2);
      ctx.font = `700 ${TEX_W * 0.14}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.18;
      ctx.fillText(rank === 17 ? 'JOKER' : 'JOKER', 0, 0);
      ctx.restore();
    } else {
      ctx.font = `800 ${TEX_W * 0.18}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillText(label, 16, 14);
      ctx.font = `${TEX_W * 0.15}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillText(suit, 18, 14 + TEX_W * 0.19);

      ctx.save();
      ctx.translate(TEX_W - 16, TEX_H - 14);
      ctx.rotate(Math.PI);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `800 ${TEX_W * 0.18}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillText(label, 0, 0);
      ctx.font = `${TEX_W * 0.15}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.fillText(suit, 2, TEX_W * 0.19);
      ctx.restore();

      ctx.globalAlpha = 0.12;
      ctx.font = `700 ${TEX_W * 0.58}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(suit, TEX_W / 2, TEX_H / 2 + TEX_H * 0.04);
      ctx.globalAlpha = 1;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.set(id, tex);
    return tex;
  }

  backTexture() {
    if (this._backTexture) return this._backTexture;
    const canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
    bg.addColorStop(0, '#b7352c');
    bg.addColorStop(0.55, '#8e241d');
    bg.addColorStop(1, '#67110d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    ctx.strokeStyle = 'rgba(255,232,180,.7)';
    ctx.lineWidth = 5;
    roundedRect(ctx, 8, 8, TEX_W - 16, TEX_H - 16, 14);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,232,180,.12)';
    ctx.lineWidth = 2;
    for (let i = -TEX_H; i < TEX_W + TEX_H; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + TEX_H, TEX_H);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,235,186,.88)';
    ctx.font = `900 ${TEX_W * 0.34}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('斗', TEX_W / 2, TEX_H / 2 + 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this._backTexture = tex;
    return tex;
  }

  feltTexture() {
    this._feltTextures ||= new Map();
    const id = this.theme.id;
    if (this._feltTextures.has(id)) return this._feltTextures.get(id);
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 1.5);
    g.addColorStop(0, this.theme.feltHi);
    g.addColorStop(0.55, this.theme.felt);
    g.addColorStop(1, this.theme.felt);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = Math.random();
      ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.055)';
      ctx.fillRect(x, y, 1, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._feltTextures.set(id, tex);
    return tex;
  }

  floorTexture() {
    this._floorTextures ||= new Map();
    const id = this.theme.id;
    if (this._floorTextures.has(id)) return this._floorTextures.get(id);
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size / 2);
    g.addColorStop(0, this.theme.floor[0]);
    g.addColorStop(0.55, this.theme.floor[1]);
    g.addColorStop(1, this.theme.floor[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 8000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.02)' : 'rgba(0,0,0,.03)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._floorTextures.set(id, tex);
    return tex;
  }

  /* ---------------- 卡牌 ---------------- */

  getCard(id) {
    if (this.cards.has(id)) return this.cards.get(id);
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: this.faceTexture(id),
      roughness: 0.4,
      metalness: 0.035,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      emissive: 0x000000,
      emissiveIntensity: 0
    });
    const mesh = new THREE.Mesh(this.geometry, [
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      this.edgeMat,
      faceMat,
      this.backMat
    ]);
    const edge = new THREE.LineSegments(
      this.cardEdges,
      new THREE.LineBasicMaterial({
        color: this.theme.accent,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    edge.scale.setScalar(1.004);
    edge.renderOrder = 12;
    mesh.add(edge);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.userData.id = id;
    mesh.userData.zone = null;
    mesh.userData.target = null;
    mesh.userData.edge = edge;
    this.cards.set(id, mesh);
    this.scene.add(mesh);
    return mesh;
  }

  setZoneLabel(key, text, { x, y, z, muted = false }) {
    let item = this.labels[key];
    if (!item) {
      const canvas = document.createElement('canvas');
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(material);
      sprite.renderOrder = 30;
      sprite.visible = false;
      this.scene.add(sprite);
      item = { canvas, texture, sprite, text: '' };
      this.labels[key] = item;
    }

    if (!text) {
      item.sprite.visible = false;
      return;
    }

    if (item.text !== text + (muted ? 'm' : '')) {
      item.text = text + (muted ? 'm' : '');
      const ctx = item.canvas.getContext('2d');
      const font = '700 44px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.font = font;
      const w = Math.ceil(ctx.measureText(text).width);
      item.canvas.width = w + 56;
      item.canvas.height = 84;

      ctx.font = font;
      ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
      roundedRect(ctx, 4, 4, item.canvas.width - 8, item.canvas.height - 8, 18);
      ctx.fillStyle = 'rgba(3,18,12,.8)';
      ctx.fill();
      ctx.strokeStyle = muted ? 'rgba(255,150,135,.55)' : 'rgba(242,207,122,.55)';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = muted ? '#ffb3a8' : '#ffe8b0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, item.canvas.width / 2, item.canvas.height / 2 + 2);

      item.texture.dispose();
      item.texture = new THREE.CanvasTexture(item.canvas);
      item.texture.colorSpace = THREE.SRGBColorSpace;
      item.sprite.material.map = item.texture;
      item.sprite.material.needsUpdate = true;
      item.sprite.scale.set(item.canvas.width / 170, item.canvas.height / 170, 1);
    }

    item.sprite.position.set(x, y, z);
    item.sprite.visible = true;
  }

  place(mesh, { x, y, z, rx = 0, ry = 0, rz = 0, scale = 1 }) {
    mesh.userData.target = {
      pos: new THREE.Vector3(x, y, z),
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      scale,
      visible: true
    };
    if (!mesh.visible) {
      mesh.position.copy(mesh.userData.target.pos);
      mesh.quaternion.copy(mesh.userData.target.quat);
      mesh.scale.setScalar(scale);
      mesh.visible = true;
    }
  }

  hide(mesh) {
    if (mesh.userData.target) mesh.userData.target.visible = false;
    else mesh.visible = false;
  }

  /* ---------------- 状态 ---------------- */

  setState(state, selected) {
    this.state = state;
    this.selected = new Set(selected || []);

    const play = state && state.lastPlay;
    const sig = play ? `${play.seat}:${play.cards.join(',')}` : '';
    if (sig && sig !== this.lastPlaySig) {
      this.lastPlaySig = sig;
      this.focusPlay(play.seat);
    } else if (!sig) {
      this.lastPlaySig = '';
    }

    this.layout();
  }

  setSelected(selected) {
    this.selected = new Set(selected || []);
    this.layout();
  }

  layout() {
    const s = this.state;
    if (!s) return;

    for (const mesh of this.cards.values()) {
      if (mesh.userData.target) mesh.userData.target.visible = false;
      const face = mesh.material[4];
      if (face && face.emissive) {
        face.emissive.setHex(0x2a2418);
        face.emissiveIntensity = 0.3;
      }
      if (mesh.userData.edge) mesh.userData.edge.material.opacity = 0;
    }
    for (const mesh of this.backMeshes) mesh.visible = false;

    const hand = s.myHand || [];
    this.handMeshes = hand.map((id) => this.getCard(id));

    // 手牌：底部弧形，选中抬起
    const n = hand.length;
    const scale = this.handScale || 1;
    const step = n > 1 ? Math.min(0.56 * scale, (8.4 - scale) / (n - 1)) : 0;
    for (let i = 0; i < n; i++) {
      const id = hand[i];
      const mesh = this.getCard(id);
      const wasVisible = mesh.visible;
      const isSel = this.selected.has(id);
      const lift = this.dragging ? 0 : 1;
      const x = (i - (n - 1) / 2) * step;
      const z = 4.05 + i * 0.0006 + (isSel ? 0.3 * scale * lift : 0);
      const y = 0.7 * scale + (isSel ? 0.55 * scale * lift : 0);
      this.place(mesh, {
        x,
        y,
        z,
        rx: -0.42,
        rz: 0,
        scale: scale * (isSel && !this.dragging ? 1.04 : 1)
      });
      const face = mesh.material[4];
      if (face && face.emissive) {
        if (isSel) {
          face.emissive.setHex(this.dragging ? 0xc79a36 : 0x8a6318);
          face.emissiveIntensity = this.dragging ? 1.15 : 0.8;
        } else {
          face.emissive.setHex(0x6a5c48);
          face.emissiveIntensity = 0.3;
        }
      }
      const edge = mesh.userData.edge;
      if (edge) {
        edge.material.color.setHex(this.theme.accent);
        edge.material.opacity = isSel ? (this.dragging ? 1 : 0.65) : 0;
      }
      if (!wasVisible && !this.reducedMotion) {
        const from = new THREE.Vector3(
          (Math.random() - 0.5) * 1.8,
          3.1 + Math.random() * 0.6,
          1.2 + Math.random() * 0.6
        );
        mesh.position.copy(from);
        mesh.scale.setScalar(scale * 0.55);
        mesh.userData.deal = {
          from,
          t: performance.now(),
          dur: 520,
          startScale: scale * 0.55
        };
      }
      mesh.userData.zone = 'hand';
    }

    // 出牌区与底牌改由清晰的 2D DOM 卡面显示，3D 场景只保留牌桌与手牌。
    for (const mesh of this.backMeshes) mesh.visible = false;
    for (const key of ['left', 'right', 'mine', 'bottom']) {
      this.setZoneLabel(key, '', { x: 0, y: 0, z: 0 });
    }

    this.setZoneLabel('status', '', { x: 0, y: 0.95, z: 0.3 });
  }

  /* ---------------- 交互 ---------------- */

  hitCard(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (document.documentElement.classList.contains('force-landscape')) {
      // 竖屏时 body 旋转 90° 铺满屏幕，需要把视口坐标反变换到 canvas 本地坐标
      const lx = e.clientY - rect.top;
      const ly = rect.width - (e.clientX - rect.left);
      const cw = this.canvas.clientWidth || rect.height;
      const ch = this.canvas.clientHeight || rect.width;
      this.pointer.x = (lx / cw) * 2 - 1;
      this.pointer.y = -(ly / ch) * 2 + 1;
    } else {
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.handMeshes, false);
    const hit = hits.find((h) => h.object.visible && h.object.userData.zone === 'hand');
    return hit ? hit.object.userData.id : null;
  }

  bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const id = this.hitCard(e);
      if (id == null) return;

      const now = performance.now();
      const isDouble = this.lastTap.id === id && now - this.lastTap.t < 330;
      this.lastTap = { id, t: now };
      if (isDouble && this.onCardDouble) {
        e.preventDefault();
        this.onCardDouble(id);
        return;
      }

      const on = !this.selected.has(id);
      this.drag = {
        mode: on,
        startId: id,
        startOn: on,
        visited: new Set([id]),
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY
      };
      // 拖动过程中不抬牌，否则已选牌会挡住右侧待选的牌
      this.dragging = true;
      this.onCardState(id, on);
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {}
      e.preventDefault();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.drag.lastX = e.clientX;
      this.drag.lastY = e.clientY;
      e.preventDefault();
      // 快速滑动时浏览器会合并 pointermove，逐段检测避免漏选
      const samples = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const sample of samples.length ? samples : [e]) {
        const id = this.hitCard(sample);
        if (id == null || this.drag.visited.has(id)) continue;
        this.drag.visited.add(id);
        this.onCardState(id, this.drag.mode);
      }
    });

    const endDrag = (e) => {
      if (!this.drag) return;
      const { startX, startY, lastX, lastY, startId, startOn } = this.drag;
      try {
        this.canvas.releasePointerCapture(this.drag.pointerId);
      } catch {}
      this.drag = null;
      this.dragging = false;
      // 松手后再把已选牌抬起，保证选择过程不挡牌
      this.layout();

      const dx = lastX - startX;
      const dy = lastY - startY;
      if (dy < -72 && Math.abs(dx) < 110 && this.onSwipeUp) {
        // 上滑是出牌手势，不是选牌：还原按下瞬间的选中状态
        if (startId != null) this.onCardState(startId, !startOn);
        this.onSwipeUp();
      } else if (this.onDragEnd) {
        this.onDragEnd();
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  /* ---------------- 渲染 ---------------- */

  resize() {
    const parent = this.canvas.parentElement || document.body;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // 横屏手机牌桌高度小，放大手牌
    this.handScale = (h < 500 ? 1.35 : 1) * this.handBoost;

    let dist = 7.8;
    if (aspect > 1.9) dist = 7.4;
    if (aspect < 1.25) dist = 9.7;
    if (h < 480) dist += 0.1;
    this.camHome.set(0, dist * 0.98, dist);
    this.camLookHome.set(0, 0.05, 0.35);
    this.camera.position.copy(this.camHome);
    this.camera.lookAt(this.camLookHome);
    this.camera.updateProjectionMatrix();
    if (this.state) this.layout();
  }

  setHandBoost(value) {
    const next = Math.max(0.85, Math.min(1.35, Number(value) || 1));
    if (Math.abs(next - this.handBoost) < 0.001) return;
    this.handBoost = next;
    this.resize();
  }

  animate() {
    if (this.failed) return;
    requestAnimationFrame(() => this.animate());

    // 大厅/结算弹窗遮挡牌桌时不必持续渲染，降低手机发热
    if (this.canvas.offsetParent === null) {
      this.clock.getDelta();
      return;
    }

    const dt = Math.min(0.05, this.clock.getDelta());
    const now = performance.now();
    this.time += dt;

    const k = 0.2;
    for (const mesh of this.cards.values()) {
      const t = mesh.userData.target;
      if (!t) continue;
      if (t.visible) {
        mesh.visible = true;
        const deal = mesh.userData.deal;
        if (deal) {
          const p = Math.min(1, (now - deal.t) / deal.dur);
          const e = 1 - Math.pow(1 - p, 3);
          mesh.position.lerpVectors(deal.from, t.pos, e);
          if (!this.reducedMotion) mesh.position.y += Math.sin(p * Math.PI) * 1.15;
          mesh.quaternion.slerp(t.quat, Math.min(1, p * 2.2));
          mesh.scale.setScalar(THREE.MathUtils.lerp(deal.startScale, t.scale, e));
          if (p >= 1) delete mesh.userData.deal;
        } else {
          mesh.position.lerp(t.pos, k);
          mesh.quaternion.slerp(t.quat, k);
          const sc = THREE.MathUtils.lerp(mesh.scale.x, t.scale, k);
          mesh.scale.setScalar(sc);
        }
        const edge = mesh.userData.edge;
        if (edge && this.selected.has(mesh.userData.id)) {
          const pulse = this.reducedMotion
            ? 0
            : 0.22 * (0.5 + 0.5 * Math.sin(this.time * 7 + mesh.userData.id));
          edge.material.opacity = (this.dragging ? 0.92 : 0.55) + pulse;
        }
      } else if (mesh.visible) {
        mesh.visible = false;
      }
    }

    // 主题氛围动画
    if (this.ripples) {
      for (const r of this.ripples) {
        const s = 1 + 0.055 * Math.sin(this.time * 1.7 + r.phase);
        r.mesh.scale.set(s, s, s);
        r.mesh.material.opacity = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(this.time * 1.7 + r.phase));
      }
    }
    if (this.lanterns) {
      for (const l of this.lanterns) {
        l.group.rotation.z = Math.sin(this.time * 0.9 + l.phase) * 0.035;
        l.body.material.emissiveIntensity = 0.55 + 0.12 * Math.sin(this.time * 2.1 + l.phase);
      }
    }
    if (this.neonParts) {
      for (const n of this.neonParts) {
        const flicker = 0.72 + 0.28 * Math.abs(Math.sin(this.time * 2.2 + n.phase));
        n.mesh.material.opacity = n.base * flicker;
      }
    }
    if (this.flames) {
      for (const f of this.flames) {
        const s = 0.85 + 0.3 * Math.abs(Math.sin(this.time * 8 + f.phase));
        f.mesh.scale.set(1, 1.7 * s, 1);
      }
    }
    if (this.candleLight) {
      this.candleLight.intensity = 0.42 + 0.12 * Math.abs(Math.sin(this.time * 6.5));
    }
    if (this.particles) {
      const attr = this.particles.geometry.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * 0.09;
        let x = attr.getX(i) + Math.sin(this.time * 0.7 + i) * dt * 0.04;
        if (y > 4.8) {
          y = 0.08;
          x = (Math.random() - 0.5) * 9;
        }
        attr.setX(i, x);
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // 关键事件灯光脉冲
    if (this.pulseT > 0) {
      this.pulseT = Math.max(0, this.pulseT - dt * (this.pulseKind === 'bomb' ? 1.15 : 2.2));
      const boost = this.pulseKind === 'bomb' ? 3.2 : 1.1;
      if (this.keyLight) this.keyLight.intensity = this.theme.key[1] + this.pulseT * boost;
      if (this.fillLight) this.fillLight.intensity = this.theme.fill[1] + this.pulseT * boost * 1.4;
      if (this.hemiLight) this.hemiLight.intensity = this.theme.hemi[2] + this.pulseT * 0.5;
    } else {
      if (this.keyLight) this.keyLight.intensity = this.theme.key[1] * (this.night ? 0.78 : 1);
      if (this.fillLight) this.fillLight.intensity = this.theme.fill[1];
      if (this.hemiLight) this.hemiLight.intensity = this.theme.hemi[2] * (this.night ? 0.72 : 1);
    }
    if (this.flashLight && this.flashLight.intensity > 0) {
      this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 7);
    }

    // 镜头：轻微聚焦出牌者 + 炸弹冲击；用独立零向量平滑回正，避免到期瞬间跳变
    if (!this.reducedMotion) {
      const target = now < this.focusUntil ? this.focusTarget : this.zeroOffset;
      const k = 1 - Math.exp(-dt * 5.2);
      this.focusOffset.lerp(target, k);
    } else {
      this.focusOffset.set(0, 0, 0);
    }
    if (this.impactT > 0) this.impactT = Math.max(0, this.impactT - dt * 1.5);

    const pos = this.camHome.clone();
    pos.x += this.focusOffset.x * 0.28;
    pos.z -= this.impactT * 1.05;
    pos.y -= this.impactT * 0.12;
    if (this.impactT > 0 && !this.reducedMotion) {
      pos.x += (Math.random() - 0.5) * 0.13 * this.impactT;
      pos.y += (Math.random() - 0.5) * 0.1 * this.impactT;
    }
    const camK = 1 - Math.exp(-dt * 7.5);
    this.camera.position.lerp(pos, camK);
    this.camLook.copy(this.camLookHome).add(this.focusOffset);
    this.camera.lookAt(this.camLook);

    this.renderer.render(this.scene, this.camera);
  }
}
