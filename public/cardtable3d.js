// 拱猪 / 梭哈牌局 3D 场景：与斗地主一致的圆桌、木框、金边、椅子与真实 3D 人物模型。
// 人物坐在椅子上，双手在胸前托住牌扇；轮到谁行动，脚下出现金色光圈。
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js?v=101';
import { clone as cloneSkeleton } from './vendor/SkeletonUtils.js?v=101';
import { AVATARS, DEFAULT_AVATAR, canonicalAvatarId } from './shared/avatars.js';

const AVATAR_IDS = new Set(AVATARS.map((a) => a.id));
const TABLE_R = 3.05;
const FELT_R = 2.72;
const TABLE_Y = 0.94;
const CHAIR_SCALE = 1.62;
const SEAT_TOP = 0.53;
const HIP_Y = 0.985;
const HIP_Z = -0.06;
const FAN_MAX = 8;

// 相对座位（0=你，1=下家……）在桌面四周的站位；都落在左/后/右可见弧线上，不挡镜头
const SLOT_SETS = {
  2: [
    { pos: [-4.15, 0, -0.95], scale: 2.0 },
    { pos: [4.15, 0, -0.95], scale: 2.0 }
  ],
  3: [
    { pos: [-4.2, 0, -0.95], scale: 2.0 },
    { pos: [-2.35, 0, -4.1], scale: 1.95 },
    { pos: [3.95, 0, -2.95], scale: 2.0 }
  ],
  4: [
    { pos: [-4.25, 0, -0.9], scale: 2.0 },
    { pos: [-2.45, 0, -4.15], scale: 1.95 },
    { pos: [2.45, 0, -4.15], scale: 1.95 },
    { pos: [4.25, 0, -0.9], scale: 2.0 }
  ]
};

// 手机竖屏（画布偏窄）：收拢左右站位，让 3D 牌桌在屏幕里占得更大，同时 4 个角色仍尽量完整入镜
const SLOT_SETS_NARROW = {
  2: [
    { pos: [-3.55, 0, -0.92], scale: 1.95 },
    { pos: [3.55, 0, -0.92], scale: 1.95 }
  ],
  3: [
    { pos: [-3.65, 0, -0.9], scale: 1.92 },
    { pos: [-2.0, 0, -3.95], scale: 1.86 },
    { pos: [3.45, 0, -2.75], scale: 1.92 }
  ],
  4: [
    { pos: [-3.68, 0, -0.85], scale: 1.92 },
    { pos: [-2.02, 0, -3.98], scale: 1.84 },
    { pos: [2.02, 0, -3.98], scale: 1.84 },
    { pos: [3.68, 0, -0.85], scale: 1.92 }
  ]
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  g.addColorStop(0, 'rgba(6, 22, 48, 0.62)');
  g.addColorStop(0.55, 'rgba(6, 22, 48, 0.32)');
  g.addColorStop(1, 'rgba(6, 22, 48, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFeltTexture(title) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(512, 380, 40, 512, 520, 620);
  g.addColorStop(0, '#69b8f0');
  g.addColorStop(0.34, '#4592d6');
  g.addColorStop(0.66, '#2a70b4');
  g.addColorStop(0.88, '#1d5594');
  g.addColorStop(1, '#153f75');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(512, 512, 512, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 246, 214, 0.2)';
  for (const [r, w] of [[478, 5], [462, 2], [360, 2], [348, 1.5], [250, 1.5]]) {
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(512, 512, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.save();
  ctx.translate(512, 512);
  ctx.fillStyle = 'rgba(255, 250, 230, 0.12)';
  ctx.font = '700 88px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('♠', -170, -128); ctx.fillText('♥', 170, -128);
  ctx.fillText('♣', -170, 132); ctx.fillText('♦', 170, 132);
  ctx.font = '900 78px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillStyle = 'rgba(255, 252, 238, 0.17)';
  ctx.fillText(title || '老头乐牌桌', 0, 0);
  ctx.restore();
  const hl = ctx.createRadialGradient(512, 250, 10, 512, 250, 520);
  hl.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
  hl.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = hl;
  ctx.beginPath(); ctx.arc(512, 512, 512, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFallbackBackTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 180;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 180);
  g.addColorStop(0, '#4a9df0'); g.addColorStop(0.55, '#226bc6'); g.addColorStop(1, '#154993');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(3, 3, 122, 174, 14); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#ffe6a6';
  ctx.beginPath(); ctx.roundRect(9, 9, 110, 162, 10); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 241, 200, 0.95)';
  ctx.font = '900 64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('牌', 64, 93);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBackFromImage(img) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 268;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(4, 4, 184, 260, 20); ctx.clip();
  const iw = img.naturalWidth || img.width || 320;
  const ih = img.naturalHeight || img.height || 448;
  const scale = Math.max(c.width / iw, c.height / ih);
  const dw = iw * scale, dh = ih * scale;
  ctx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class CardTable3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.game = opts.game || 'gongzhu';
    this.title = opts.title || (opts.game === 'showhand' ? '五张梭哈' : '欢乐拱猪');
    this.active = false;
    this.running = false;
    this.raf = 0;
    this.lastTs = 0;
    this.time = 0;
    this.reducedMotion = false;
    this.state = null;
    this.seatCount = 0;
    this.narrow = false;
    this.chars = new Map();
    this.slotDefs = SLOT_SETS[4];
    this.cardBackTex = makeFallbackBackTex();
    this.cardBackId = '';
    this.cardBackRequest = 0;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    this.camTarget = new THREE.Vector3(0, 1.95, -0.95);
    this.camDir = new THREE.Vector3(0, 5.3, 10.4);
    this.camera.position.copy(this.camTarget).add(this.camDir);
    this.camera.lookAt(this.camTarget);

    this.scene.add(new THREE.HemisphereLight(0xfff7ea, 0x7fa8d6, 1.75));
    const key = new THREE.DirectionalLight(0xfff1d8, 2.75);
    key.position.set(4.5, 8, 7); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xb9e1ff, 1.15);
    fill.position.set(-6, 3.5, 5); this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd7a0, 1.35);
    rim.position.set(-2, 5, -6); this.scene.add(rim);

    this.shadowTex = makeShadowTexture();
    this.gltfLoader = new GLTFLoader();
    this.gltfCache = new Map();
    this.gltfPromises = new Map();
    this.cardFanGeo = new THREE.PlaneGeometry(0.21, 0.3);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.chairRoot = new THREE.Group();
    this.root.add(this.chairRoot);
    this._buildTable();
    this._buildChairs(0);

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
    }
    this.resize();
    this._render();
  }

  _buildTable() {
    const g = new THREE.Group();
    this.root.add(g);
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a5a26, roughness: 0.42, metalness: 0.22 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x6b3a16, roughness: 0.5, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd784, roughness: 0.25, metalness: 0.85, emissive: 0x5a3408, emissiveIntensity: 0.35 });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(TABLE_R * 3.15, TABLE_R * 2.35),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.9 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.012, 0.25);
    g.add(shadow);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R * 0.93, 0.26, 72), wood);
    rim.position.y = TABLE_Y - 0.16; g.add(rim);
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R - 0.02, 0.075, 10, 96), new THREE.MeshStandardMaterial({ color: 0xc48842, roughness: 0.36, metalness: 0.3 }));
    rimTop.rotation.x = Math.PI / 2; rimTop.position.y = TABLE_Y - 0.03; g.add(rimTop);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.36, 0.6, 36), woodDark);
    ped.position.y = 0.29; g.add(ped);
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.12, 36), wood);
    pedBase.position.y = 0.06; g.add(pedBase);

    this.feltTex = makeFeltTexture(this.title);
    const felt = new THREE.Mesh(
      new THREE.CircleGeometry(FELT_R, 72),
      new THREE.MeshStandardMaterial({ map: this.feltTex, color: 0xffffff, roughness: 0.62, metalness: 0.04 })
    );
    felt.rotation.x = -Math.PI / 2; felt.position.y = TABLE_Y; g.add(felt);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(FELT_R + 0.045, 0.055, 10, 96), gold);
    trim.rotation.x = Math.PI / 2; trim.position.y = TABLE_Y + 0.005; g.add(trim);
  }

  _makeChair(def) {
    const g = new THREE.Group();
    g.position.set(def.pos[0], 0, def.pos[2]);
    g.rotation.y = Math.atan2(-def.pos[0], -def.pos[2]);
    g.scale.setScalar(CHAIR_SCALE);
    const wood = new THREE.MeshStandardMaterial({ color: 0x7b3f1b, roughness: 0.38, metalness: 0.26 });
    const cushion = new THREE.MeshStandardMaterial({ color: 0x1f8f7c, roughness: 0.68, metalness: 0.05 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcf72, roughness: 0.26, metalness: 0.82, emissive: 0x4f2c06, emissiveIntensity: 0.35 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.1), wood);
    back.position.set(0, 0.86, -0.36); g.add(back);
    const backTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.13), gold);
    backTop.position.set(0, 1.21, -0.36); g.add(backTop);
    const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.05), cushion);
    backPad.position.set(0, 0.89, -0.3); g.add(backPad);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.76), wood);
    frame.position.set(0, SEAT_TOP - 0.09, 0); g.add(frame);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.66), cushion);
    pad.position.set(0, SEAT_TOP - 0.05, 0); g.add(pad);
    for (const sx of [-0.3, 0.3]) for (const sz of [-0.3, 0.3]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.46, 10), wood);
      leg.position.set(sx, 0.23, sz); g.add(leg);
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.75 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.018; g.add(sh);
    return g;
  }

  _defsFor(n) {
    const table = this.narrow ? SLOT_SETS_NARROW : SLOT_SETS;
    return table[n] || table[4];
  }

  _buildChairs(n) {
    while (this.chairRoot.children.length) {
      const c = this.chairRoot.children.pop();
      this.chairRoot.remove(c);
    }
    const defs = this._defsFor(n);
    for (const def of defs) this.chairRoot.add(this._makeChair(def));
  }

  _aimBone(root, boneName, childName, targetWorld) {
    const bone = root.getObjectByName(boneName);
    const child = root.getObjectByName(childName);
    if (!bone || !child || !bone.parent) return;
    root.updateMatrixWorld(true);
    const bp = bone.getWorldPosition(new THREE.Vector3());
    const cp = child.getWorldPosition(new THREE.Vector3());
    const curDir = cp.clone().sub(bp).normalize();
    const want = targetWorld.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(curDir, want);
    const parentQ = new THREE.Quaternion();
    bone.parent.getWorldQuaternion(parentQ);
    const worldQ = parentQ.clone().multiply(bone.quaternion);
    const newWorldQ = q.multiply(worldQ);
    bone.quaternion.copy(parentQ.invert().multiply(newWorldQ));
    bone.updateMatrixWorld(true);
  }

  _sitPose(root) {
    const aim = (boneName, childName, dir) => this._aimBone(root, boneName, childName, new THREE.Vector3(dir[0], dir[1], dir[2]));
    aim('LeftUpLeg', 'LeftLeg', [0.15, -0.2, 1]);
    aim('RightUpLeg', 'RightLeg', [-0.15, -0.2, 1]);
    aim('LeftLeg', 'LeftFoot', [0.02, -1, -0.08]);
    aim('RightLeg', 'RightFoot', [-0.02, -1, -0.08]);
    aim('LeftFoot', 'LeftToeBase', [0.04, -0.12, 1]);
    aim('RightFoot', 'RightToeBase', [-0.04, -0.12, 1]);
    aim('RightArm', 'RightForeArm', [-0.2, -0.78, 0.58]);
    aim('RightForeArm', 'RightHand', [0.42, 0.36, 0.83]);
    aim('LeftArm', 'LeftForeArm', [0.2, -0.78, 0.58]);
    aim('LeftForeArm', 'LeftHand', [-0.42, 0.3, 0.86]);
    root.updateMatrixWorld(true);
  }

  _loadModel(id) {
    if (this.gltfCache.has(id)) return Promise.resolve(this.gltfCache.get(id));
    if (this.gltfPromises.has(id)) return this.gltfPromises.get(id);
    const pr = new Promise((resolve, reject) => {
      this.gltfLoader.load(`models/avatars/${id}.glb`, (gltf) => {
        gltf.scene.traverse((o) => {
          if (o.isMesh || o.isSkinnedMesh) {
            o.frustumCulled = false;
            if (o.material) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) {
                if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
                m.envMapIntensity = 0.55;
                m.roughness = Math.min(1, (m.roughness ?? 0.7) * 1.02 + 0.06);
                if (m.metalness != null) m.metalness = Math.min(0.4, m.metalness);
                m.needsUpdate = true;
              }
            }
          }
        });
        this.gltfCache.set(id, gltf);
        this.gltfPromises.delete(id);
        resolve(gltf);
      }, undefined, (err) => {
        this.gltfPromises.delete(id);
        reject(err || new Error('model load failed'));
      });
    });
    this.gltfPromises.set(id, pr);
    return pr;
  }

  _buildFan() {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const cards = [];
    for (let i = 0; i < FAN_MAX; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.cardBackTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(this.cardFanGeo, mat);
      const a = (i - (FAN_MAX - 1) / 2) * 0.215;
      const lift = 0.165;
      mesh.position.set(Math.sin(a) * lift, Math.cos(a) * lift, i * 0.0026);
      mesh.rotation.z = -a;
      mesh.renderOrder = 5 + i;
      mesh.visible = false;
      g.add(mesh);
      cards.push(mesh);
    }
    return { group: g, cards };
  }

  _ensureChar(seat, info, def) {
    const key = `${info.avatarId}`;
    let ch = this.chars.get(seat);
    if (ch && (ch.key !== key || ch.slotIndex !== info.rel)) {
      this._removeChar(seat);
      ch = null;
    }
    this._applyCharSlot(ch, info, def);
    if (ch) {
      ch.active = !!info.active;
      ch.won = !!info.won;
      ch.cardCount = clamp(Number(info.cardCount) || 5, 2, FAN_MAX);
      return;
    }
    const modelId = AVATAR_IDS.has(info.avatarId) ? info.avatarId : DEFAULT_AVATAR;
    const placeholder = { seat, key, slotIndex: info.rel, loading: true, info: { ...info }, def, active: !!info.active, won: !!info.won, cardCount: clamp(Number(info.cardCount) || 5, 2, FAN_MAX), phase: Math.random() * 6.28 };
    this.chars.set(seat, placeholder);
    this._loadModel(modelId)
      .catch(() => this._loadModel(DEFAULT_AVATAR))
      .then((gltf) => {
        if (this.chars.get(seat) !== placeholder || !this.active) return;
        this._createChar(placeholder, gltf);
      })
      .catch(() => { if (this.chars.get(seat) === placeholder) this.chars.delete(seat); });
  }

  _applyCharSlot(ch, info, def) {
    if (!ch || !ch.holder) return;
    ch.slotIndex = info.rel;
    ch.def = def;
    ch.holder.position.set(def.pos[0], 0, def.pos[2]);
    ch.holder.rotation.y = Math.atan2(-def.pos[0], -def.pos[2]);
    ch.holder.scale.setScalar(1);
  }

  _removeChar(seat) {
    const ch = this.chars.get(seat);
    if (!ch) return;
    if (ch.loading) { this.chars.delete(seat); return; }
    if (ch.holder?.parent) ch.holder.parent.remove(ch.holder);
    try { ch.ring?.geometry.dispose(); ch.ring?.material.dispose(); } catch {}
    this.chars.delete(seat);
  }

  _createChar(ph, gltf) {
    const def = ph.def;
    const info = ph.info;
    const model = cloneSkeleton(gltf.scene);
    model.scale.setScalar(def.scale);
    model.updateMatrixWorld(true);
    this._sitPose(model);
    const hips = model.getObjectByName('Hips');
    const hp = hips ? hips.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.62, 0);

    const holder = new THREE.Group();
    holder.position.set(def.pos[0], 0, def.pos[2]);
    holder.rotation.y = Math.atan2(-def.pos[0], -def.pos[2]);
    const pivot = new THREE.Group();
    pivot.position.set(-hp.x, HIP_Y - hp.y, HIP_Z - hp.z);
    pivot.add(model);
    holder.add(pivot);
    model.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) o.frustumCulled = false; });

    const bones = {
      head: model.getObjectByName('Head'),
      spine: model.getObjectByName('Spine2') || model.getObjectByName('Spine1') || model.getObjectByName('Spine'),
      lHand: model.getObjectByName('LeftHand'),
      rHand: model.getObjectByName('RightHand')
    };
    const base = {};
    for (const [k, b] of Object.entries(bones)) base[k] = b ? b.quaternion.clone() : null;
    const fan = this._buildFan();
    this.root.add(holder);
    holder.updateMatrixWorld(true);
    let fanBase;
    if (bones.rHand && bones.lHand) {
      const rp = bones.rHand.getWorldPosition(new THREE.Vector3());
      const lp = bones.lHand.getWorldPosition(new THREE.Vector3());
      const mid = rp.clone().lerp(lp, 0.5);
      const local = holder.worldToLocal(mid.clone());
      fanBase = new THREE.Vector3(local.x * 0.72, local.y + 0.02 * def.scale, local.z + 0.06 * def.scale);
    } else {
      fanBase = new THREE.Vector3(0.04, 1.15, 0.32);
    }
    fan.group.position.copy(fanBase);
    fan.group.quaternion.setFromEuler(new THREE.Euler(-0.28, 0, 0.03, 'YXZ'));
    fan.group.scale.setScalar(def.scale * 0.56);
    holder.add(fan.group);
    fan.baseScale = fan.group.scale.clone();

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 48),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.035, 0.06);
    holder.add(ring);

    const ch = {
      ...ph,
      loading: false,
      holder, pivot, model, bones, base, fan, ring,
      slotIndex: ph.slotIndex,
      active: ph.active,
      cardCount: ph.cardCount
    };
    this.chars.set(ph.seat, ch);
    this._applyCharLook(ch, 0);
  }

  _applyCharLook(ch, dt) {
    if (!ch || ch.loading || !ch.holder) return;
    const def = ch.def;
    const rm = this.reducedMotion ? 0.35 : 1;
    const tt = this.time + ch.phase;
    const bo = ch.bones, base = ch.base;
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const addQ = (bone, bq, x, y, z) => {
      if (!bone || !bq) return;
      e.set(x, y, z);
      bone.quaternion.copy(bq).multiply(q.setFromEuler(e));
    };
    addQ(bo.head, base.head, Math.sin(tt * 0.9) * 0.025 * rm, Math.sin(tt * 0.45 + (ch.active ? 0.8 : 0)) * 0.09 * rm, 0);
    addQ(bo.spine, base.spine, Math.sin(tt * 1.4) * 0.016 * rm, Math.sin(tt * 0.5) * 0.035 * rm, 0);
    ch.fan.cards.forEach((m, i) => { m.visible = i < ch.cardCount; });
    if (ch.fan.baseScale) ch.fan.group.scale.copy(ch.fan.baseScale);
    const targetOp = ch.active ? 0.72 + Math.sin(this.time * 3.4) * 0.16 : ch.won ? 0.42 : 0;
    ch.ring.material.opacity += (targetOp - ch.ring.material.opacity) * Math.min(1, dt * 6 || 1);
    ch.ring.scale.setScalar(ch.active ? 1 + Math.sin(this.time * 3.2) * 0.03 : 1);
    // 轮到行动的人身体略微前倾，更有“在牌桌上”的感觉
    if (ch.holder) {
      const lift = ch.active ? 0.015 + Math.sin(tt * 2.2) * 0.008 : 0;
      if (ch.holder.userData) ch.holder.userData.targetY = lift;
      else ch.holder.userData = { targetY: lift };
      ch.holder.position.y += (ch.holder.userData.targetY - ch.holder.position.y) * Math.min(1, dt * 5 || 1);
    }
  }

  _clearAllChars() {
    for (const seat of [...this.chars.keys()]) this._removeChar(seat);
  }

  setState(s) {
    if (!s) return;
    const players = Array.isArray(s.players) ? s.players : [];
    const n = players.length;
    if (!n) return;
    this.state = s;
    if (n !== this.seatCount) {
      this.seatCount = n;
      this.slotDefs = this._defsFor(n);
      this._buildChairs(n);
      for (const seat of [...this.chars.keys()]) this._removeChar(seat);
    }
    const you = Number.isFinite(s.you) ? s.you : 0;
    const activeSeat = s.activeSeat != null ? s.activeSeat : s.turn;
    for (const p of players) {
      const rel = ((p.seat - you) % n + n) % n;
      const def = this.slotDefs[rel] || this.slotDefs[0];
      const info = {
        rel,
        avatarId: canonicalAvatarId(p.avatar || DEFAULT_AVATAR),
        active: p.seat === activeSeat,
        won: !!p.won,
        cardCount: Math.max(2, Math.min(FAN_MAX, Number(p.cardCount) || 5))
      };
      const existing = this.chars.get(p.seat);
      if (existing && !existing.loading) {
        if (existing.slotIndex !== rel) {
          this._removeChar(p.seat);
        } else {
          existing.slotIndex = rel;
          existing.def = def;
          existing.active = info.active;
          existing.won = info.won;
          existing.cardCount = info.cardCount;
          continue;
        }
      }
      this._ensureChar(p.seat, info, def);
    }
    for (const seat of [...this.chars.keys()]) {
      if (!players.some((p) => p.seat === seat)) this._removeChar(seat);
    }
    this._render();
  }

  setCardBack(id) {
    const next = String(id || 'wasteland');
    if (this.cardBackId === next) return;
    this.cardBackId = next;
    const req = ++this.cardBackRequest;
    const img = new Image();
    img.onload = () => {
      if (req !== this.cardBackRequest || this.cardBackId !== next) return;
      const tex = makeBackFromImage(img);
      this.cardBackTex = tex;
      for (const ch of this.chars.values()) {
        if (ch.fan) for (const mesh of ch.fan.cards) {
          if (mesh.material) { mesh.material.map = tex; mesh.material.needsUpdate = true; }
        }
      }
    };
    img.onerror = () => {};
    img.src = new URL(`cardbacks/${next}.svg`, document.baseURI).href;
  }

  setActive(on) {
    this.active = !!on;
    if (this.active) {
      this.resize();
      for (const [seat, ch] of this.chars) {
        if (ch.loading && this.state) {
          const p = (this.state.players || []).find((x) => x.seat === seat);
          if (p) { this.chars.delete(seat); this.setState(this.state); break; }
        }
      }
      if (!this.running) {
        this.running = true;
        this.lastTs = 0;
        this.raf = requestAnimationFrame((ts) => this._loop(ts));
      }
    } else if (this.running) {
      cancelAnimationFrame(this.raf);
      this.running = false;
    }
  }

  setReducedMotion(on) { this.reducedMotion = !!on; }

  _relayout() {
    const n = this.seatCount;
    if (!n) { this._buildChairs(0); return; }
    this.slotDefs = this._defsFor(n);
    this._buildChairs(n);
    for (const [seat, ch] of [...this.chars]) {
      if (ch.loading) { this.chars.delete(seat); continue; }
      const def = this.slotDefs[ch.slotIndex] || this.slotDefs[0];
      this._applyCharSlot(ch, { rel: ch.slotIndex }, def);
      ch.model?.scale.setScalar(def.scale);
      if (ch.fan?.baseScale) {
        ch.fan.group.scale.setScalar(def.scale * 0.56);
        ch.fan.baseScale = ch.fan.group.scale.clone();
      }
    }
    if (this.state) {
      const st = this.state;
      this.state = null;
      this.setState(st);
    }
  }

  resize() {
    const cvs = this.canvas;
    const w = Math.max(1, cvs.clientWidth);
    const h = Math.max(1, cvs.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 竖屏/矮屏时稍微拉远镜头，保证人物和桌子都在画面内
    const k = w / h;
    const narrow = k < 1.32;
    if (narrow !== this.narrow) {
      this.narrow = narrow;
      this._relayout();
    }
    const dist = k < 1.05 ? 1.2 : k < 1.5 ? 1.06 : 1;
    this.camera.position.copy(this.camTarget).add(this.camDir.clone().multiplyScalar(dist));
    this.camera.lookAt(this.camTarget);
    this.camera.updateProjectionMatrix();
    this._render();
  }

  _loop(ts) {
    if (!this.running) return;
    const dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
    this.lastTs = ts;
    this.time += dt;
    for (const ch of this.chars.values()) this._applyCharLook(ch, dt);
    this._render();
    this.raf = requestAnimationFrame((t) => this._loop(t));
  }

  _render() {
    try { this.renderer.render(this.scene, this.camera); } catch {}
  }

  dispose() {
    this.setActive(false);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    try { this.renderer.dispose(); } catch {}
  }
}
