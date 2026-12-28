// 斗地主牌局 3D 场景（Three.js）：
// 真实 3D 人物模型坐在牌桌旁的椅子上、手里拿着一扇扑克牌，随牌局状态做出
// 叫分 / 出牌（抬牌→挥臂→飞牌）/ 不要（摆手）/ 赢（欢呼）/ 输（低头）等动作。
// 画布透明叠在城市江景背景之上、网页 HUD/大字手牌之下。
import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/GLTFLoader.js?v=101';
import { clone as cloneSkeleton } from './vendor/SkeletonUtils.js?v=101';
import { canonicalAvatarId, AVATARS } from './shared/avatars.js';
import { cardRank, cardSuit, RANK_LABEL } from './shared/rules.js?v=73';

const AVATAR_IDS = new Set(AVATARS.map((a) => a.id));
const DEFAULT_MODEL = 'boy_sunny';

// 三个座位在场景中的位置（世界坐标，y=0 为地面；+Z 朝向镜头）
// yaw：人物面向牌桌中心的水平转角（模型默认面向 +Z）
const SLOT_DEFS = {
  // 三人位置：自己坐左侧，左对手坐中后方、右对手坐右侧 —— 屏幕呈 左/中/右 分布
  // 出牌顺序：自己(左) → 右对手(右) → 左对手(中) → 自己，视觉上为逆时针
  // 椅子都放在牌桌外圈（半径 > 4.4），人物屈膝后的膝盖/小腿也不会插进桌沿
  left: { pos: [-2.15, 0, -4.25], yaw: 0.47, scale: 2.12, playTarget: [-0.8, 1.07, -0.5] },
  right: { pos: [4.15, 0, -3.0], yaw: -0.9, scale: 2.1, playTarget: [1.35, 1.07, -0.25] },
  self: { pos: [-4.5, 0, -0.92], yaw: 1.37, scale: 2.02, playTarget: [0.0, 1.07, 0.78] }
};

const TABLE_R = 3.55; // 桌沿外半径
const FELT_R = 3.16; // 蓝色桌面半径
const TABLE_Y = 0.96; // 桌面高度
const CHAIR_SCALE = 1.7;
const SEAT_TOP = 0.53; // 椅面高度（椅子局部坐标）
const HIP_Y = 0.99; // 骨盆中心离地高度（世界坐标）
const HIP_Z = -0.06;
const FAN_MAX = 8;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
const envelope = (t, inEnd, holdEnd, outEnd) => {
  if (t <= 0 || t >= 1) return 0;
  if (t < inEnd) return easeOut(t / inEnd);
  if (t < holdEnd) return 1;
  if (t < outEnd) return 1 - easeInOut((t - holdEnd) / (outEnd - holdEnd));
  return 0;
};

function makeFeltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  const cx = 512, cy = 512;
  const g = ctx.createRadialGradient(512, 380, 40, 512, 520, 620);
  g.addColorStop(0, '#69b8f0');
  g.addColorStop(0.34, '#4592d6');
  g.addColorStop(0.66, '#2a70b4');
  g.addColorStop(0.88, '#1d5594');
  g.addColorStop(1, '#153f75');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, 512, 0, Math.PI * 2); ctx.fill();
  // 同心装饰圈
  ctx.strokeStyle = 'rgba(255, 246, 214, 0.2)';
  for (const [r, w] of [[478, 5], [462, 2], [360, 2], [348, 1.5], [250, 1.5]]) {
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  }
  // 中心暗纹（四角花色）
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(255, 250, 230, 0.11)';
  ctx.font = '700 92px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('♠', -150, -120); ctx.fillText('♥', 150, -120);
  ctx.fillText('♣', -150, 128); ctx.fillText('♦', 150, 128);
  ctx.font = '900 78px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.fillStyle = 'rgba(255, 252, 238, 0.17)';
  ctx.fillText('欢乐斗地主', 0, 0);
  ctx.restore();
  // 顶部柔光
  const hl = ctx.createRadialGradient(512, 250, 10, 512, 250, 520);
  hl.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
  hl.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = hl;
  ctx.beginPath(); ctx.arc(cx, cy, 512, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCardBackTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 180;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 180);
  g.addColorStop(0, '#4a9df0');
  g.addColorStop(0.55, '#226bc6');
  g.addColorStop(1, '#154993');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(3, 3, 122, 174, 14); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#ffe6a6';
  ctx.beginPath(); ctx.roundRect(9, 9, 110, 162, 10); ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.42)';
  ctx.beginPath(); ctx.roundRect(17, 17, 94, 146, 7); ctx.stroke();
  ctx.fillStyle = 'rgba(255, 241, 200, 0.95)';
  ctx.font = '900 64px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('斗', 64, 93);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCardBackFromImage(img) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 268;
  const ctx = c.getContext('2d');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(4, 4, 184, 260, 20);
  ctx.clip();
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

function makeCardFaceTexture(id) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 184;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fefdf8';
  ctx.beginPath(); ctx.roundRect(2, 2, 124, 180, 12); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(60, 50, 40, 0.28)';
  ctx.beginPath(); ctx.roundRect(2, 2, 124, 180, 12); ctx.stroke();
  const rank = cardRank(id);
  const suit = cardSuit(id);
  const red = suit === '♥' || suit === '♦';
  if (rank >= 16) {
    ctx.fillStyle = rank === 17 ? '#d6382c' : '#252a34';
    ctx.font = '900 40px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(rank === 17 ? '大王' : '小王', 64, 62);
    ctx.font = '900 54px Georgia,serif';
    ctx.fillText('★', 64, 124);
  } else {
    ctx.fillStyle = red ? '#d6382c' : '#1f242c';
    ctx.font = '900 62px "Arial Black",Arial,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(RANK_LABEL[rank], 64, 62);
    ctx.font = '700 62px Georgia,"Times New Roman",serif';
    ctx.fillText(suit, 64, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

export class DdzScene3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts || {};
    this.isDdz3D = true;
    this.reducedMotion = false;
    this.handBoost = 1;
    this.night = false;
    this.theme = 'jiangnan';
    this.state = null;
    this.selected = new Set();
    this.slotInfo = {};
    this.chars = {};
    this.charsBuilt = 0;
    this.seenTrick = [null, null, null];
    this.prevBids = {};
    this.lastPhase = '';
    this.lastTurn = null;
    this.time = 0;
    this.shake = 0;
    this.flights = [];
    this.actionFx = [];
    this.emojiTex = new Map();
    this.running = false;
    this.raf = 0;
    this.lastTs = 0;
    this._failed = false;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(31, 1, 0.1, 80);
    this.camTarget = new THREE.Vector3(0, 2.1, -0.5);
    this.camDir = new THREE.Vector3(0, 5.12, 9.62); // 从目标指向相机：俯角约 28°
    this.camera.position.copy(this.camTarget).add(this.camDir);
    this.camera.lookAt(this.camTarget);

    // 灯光：明亮日光 + 冷色补光 + 暖色轮廓光
    this.hemi = new THREE.HemisphereLight(0xfff7ea, 0x7fa8d6, 1.75);
    this.scene.add(this.hemi);
    this.keyLight = new THREE.DirectionalLight(0xfff1d8, 2.75);
    this.keyLight.position.set(4.5, 8, 7);
    this.scene.add(this.keyLight);
    this.fillLight = new THREE.DirectionalLight(0xb9e1ff, 1.15);
    this.fillLight.position.set(-6, 3.5, 5);
    this.scene.add(this.fillLight);
    this.rimLight = new THREE.DirectionalLight(0xffd7a0, 1.35);
    this.rimLight.position.set(-2, 5, -6);
    this.scene.add(this.rimLight);

    this.gltfLoader = new GLTFLoader();
    this.gltfCache = new Map();
    this.gltfPromises = new Map();
    this.cardBackTex = makeCardBackTexture();
    this.cardBackId = '';
    this.cardBackRequest = 0;
    this.shadowTex = makeShadowTexture();
    this.faceTexCache = new Map();
    this.cardFanGeo = new THREE.PlaneGeometry(0.21, 0.3);
    this.flyCardGeo = new THREE.PlaneGeometry(0.21, 0.3);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.fxGroup = new THREE.Group();
    this.root.add(this.fxGroup);

    this._buildTable();
    this._buildChairs();

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.raf = requestAnimationFrame((ts) => this._loop(ts));
    this.resize();
  }

  /* ================= 场景搭建 ================= */
  _buildTable() {
    const g = new THREE.Group();
    this.root.add(g);

    // 桌下柔和投影
    const shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.9 });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 8.2), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.012, 0.3);
    g.add(shadow);

    // 木质桌身
    const wood = new THREE.MeshStandardMaterial({ color: 0x9a5a26, roughness: 0.42, metalness: 0.22 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x6b3a16, roughness: 0.5, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd784, roughness: 0.25, metalness: 0.85, emissive: 0x5a3408, emissiveIntensity: 0.35 });

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R * 0.93, 0.26, 72), wood);
    rim.position.y = TABLE_Y - 0.16;
    g.add(rim);
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R - 0.02, 0.075, 10, 96), new THREE.MeshStandardMaterial({ color: 0xc48842, roughness: 0.36, metalness: 0.3 }));
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = TABLE_Y - 0.03;
    g.add(rimTop);

    // 底座
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 0.62, 36), woodDark);
    ped.position.y = 0.29;
    g.add(ped);
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.75, 0.12, 36), wood);
    pedBase.position.y = 0.06;
    g.add(pedBase);

    // 蓝色绒面（带纹理）
    this.feltTex = makeFeltTexture();
    const felt = new THREE.Mesh(
      new THREE.CircleGeometry(FELT_R, 72),
      new THREE.MeshStandardMaterial({ map: this.feltTex, color: 0xffffff, roughness: 0.62, metalness: 0.04 })
    );
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = TABLE_Y;
    g.add(felt);

    // 金色内圈
    const trim = new THREE.Mesh(new THREE.TorusGeometry(FELT_R + 0.045, 0.055, 10, 96), gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = TABLE_Y + 0.005;
    g.add(trim);

    this.tableGroup = g;
  }

  _buildChairs() {
    this.chairRoot = new THREE.Group();
    this.root.add(this.chairRoot);
    const wood = new THREE.MeshStandardMaterial({ color: 0x7b3f1b, roughness: 0.38, metalness: 0.26 });
    const cushion = new THREE.MeshStandardMaterial({ color: 0x1f8f7c, roughness: 0.68, metalness: 0.05 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcf72, roughness: 0.26, metalness: 0.82, emissive: 0x4f2c06, emissiveIntensity: 0.35 });
    for (const slot of Object.keys(SLOT_DEFS)) {
      const def = SLOT_DEFS[slot];
      const g = new THREE.Group();
      g.position.set(def.pos[0], 0, def.pos[2]);
      g.rotation.y = def.yaw;
      g.scale.setScalar(CHAIR_SCALE);
      // 椅背
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.1), wood);
      back.position.set(0, 0.86, -0.36);
      g.add(back);
      const backTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.13), gold);
      backTop.position.set(0, 1.21, -0.36);
      g.add(backTop);
      const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.05), cushion);
      backPad.position.set(0, 0.89, -0.3);
      g.add(backPad);
      // 椅面
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.76), wood);
      frame.position.set(0, SEAT_TOP - 0.09, 0);
      g.add(frame);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.66), cushion);
      pad.position.set(0, SEAT_TOP - 0.05, 0);
      g.add(pad);
      // 椅腿
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.46, 10), wood);
        leg.position.set(sx, 0.23, sz);
        g.add(leg);
      }
      // 影子
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.75 }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.018;
      g.add(sh);
      this.chairRoot.add(g);
    }
  }

  /* ================= 模型加载与坐姿 ================= */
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

  // 把骨骼指向世界方向（世界坐标；用于模型未挂载或需要绝对朝向时）
  _aimBone(root, boneName, childName, targetWorld) {
    const bone = root.getObjectByName(boneName);
    const child = root.getObjectByName(childName);
    if (!bone || !child || !bone.parent) return;
    root.updateMatrixWorld(true);
    const bp = bone.getWorldPosition(new THREE.Vector3());
    const cp = child.getWorldPosition(new THREE.Vector3());
    const cur = cp.sub(bp).normalize();
    const tgt = targetWorld.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, tgt);
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const local = bone.quaternion.clone();
    bone.quaternion.copy(pq.clone().invert()).multiply(q).multiply(pq).multiply(local);
    root.updateMatrixWorld(true);
  }

  // 坐姿（模型局部坐标，+Z 为人物正前方；未挂载父节点时调用）
  _sitPose(root) {
    const aim = (boneName, childName, dir) => this._aimBone(root, boneName, childName, new THREE.Vector3(dir[0], dir[1], dir[2]));
    // 腿：大腿前伸、小腿下垂、脚掌放平
    aim('LeftUpLeg', 'LeftLeg', [0.15, -0.2, 1]);
    aim('RightUpLeg', 'RightLeg', [-0.15, -0.2, 1]);
    aim('LeftLeg', 'LeftFoot', [0.02, -1, -0.08]);
    aim('RightLeg', 'RightFoot', [-0.02, -1, -0.08]);
    aim('LeftFoot', 'LeftToeBase', [0.04, -0.12, 1]);
    aim('RightFoot', 'RightToeBase', [-0.04, -0.12, 1]);
    // 双手持牌：上臂自然下垂并稍微内收，前臂向前上方抬起，左右手在胸前合拢托住牌扇底边
    aim('RightArm', 'RightForeArm', [-0.2, -0.78, 0.58]);
    aim('RightForeArm', 'RightHand', [0.42, 0.36, 0.83]);
    aim('LeftArm', 'LeftForeArm', [0.2, -0.78, 0.58]);
    aim('LeftForeArm', 'LeftHand', [-0.42, 0.3, 0.86]);
    root.updateMatrixWorld(true);
  }

  _getFaceTex(id) {
    if (!this.faceTexCache.has(id)) this.faceTexCache.set(id, makeCardFaceTexture(id));
    return this.faceTexCache.get(id);
  }

  _buildCardsFan() {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const cards = [];
    for (let i = 0; i < FAN_MAX; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.cardBackTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(this.cardFanGeo, mat);
      // 以牌底中心为扇轴：每张牌绕掌心向上展开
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

  _ensureChar(slot, info) {
    const key = `${info.seat}:${info.avatarId}`;
    const cur = this.chars[slot];
    if (cur && cur.key === key) { cur.seat = info.seat; return; }
    const prevInfo = this.slotInfo[slot];
    if (prevInfo && prevInfo.key === key && prevInfo.loading) return;
    const si = { ...info, key, loading: true };
    this.slotInfo[slot] = si;
    if (cur) this._removeChar(slot);
    const modelId = AVATAR_IDS.has(info.avatarId) ? info.avatarId : DEFAULT_MODEL;
    this._loadModel(modelId)
      .catch(() => this._loadModel(DEFAULT_MODEL))
      .then((gltf) => {
        if (!this.slotInfo[slot] || this.slotInfo[slot].key !== key || !gltf) return;
        this.slotInfo[slot].loading = false;
        this._createChar(slot, si, gltf);
        this.charsBuilt++;
      })
      .catch(() => {
        if (this.slotInfo[slot]) this.slotInfo[slot].loading = false;
        // 单个模型失败不阻塞：如果三个人物都失败则交给页面显示静态立绘回退
        if (!this.charsBuilt && this.opts.onFail) this.opts.onFail('model load failed');
      });
  }

  _removeChar(slot) {
    const ch = this.chars[slot];
    if (!ch) return;
    if (ch.holder.parent) ch.holder.parent.remove(ch.holder);
    try { ch.ring.geometry.dispose(); ch.ring.material.dispose(); } catch {}
    delete this.chars[slot];
  }

  _createChar(slot, info, gltf) {
    const def = SLOT_DEFS[slot];
    const model = cloneSkeleton(gltf.scene);
    model.scale.setScalar(def.scale);
    model.updateMatrixWorld(true);
    this._sitPose(model);
    const hips = model.getObjectByName('Hips');
    const hp = hips ? hips.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.62, 0);

    const holder = new THREE.Group();
    holder.position.set(def.pos[0], 0, def.pos[2]);
    holder.rotation.y = def.yaw;
    const pivot = new THREE.Group();
    pivot.position.set(-hp.x, HIP_Y - hp.y, HIP_Z - hp.z);
    pivot.add(model);
    holder.add(pivot);

    // 点击 / 气泡等不需要 3D 拾取：模型不可交互
    model.traverse((o) => { if (o.isMesh || o.isSkinnedMesh) o.frustumCulled = false; });

    const bones = {
      head: model.getObjectByName('Head'),
      neck: model.getObjectByName('Neck'),
      spine: model.getObjectByName('Spine2') || model.getObjectByName('Spine1') || model.getObjectByName('Spine'),
      lArm: model.getObjectByName('LeftArm'),
      rArm: model.getObjectByName('RightArm'),
      lFore: model.getObjectByName('LeftForeArm'),
      rFore: model.getObjectByName('RightForeArm'),
      lHand: model.getObjectByName('LeftHand'),
      rHand: model.getObjectByName('RightHand')
    };
    const base = {};
    for (const [k, b] of Object.entries(bones)) base[k] = b ? b.quaternion.clone() : null;

    const fan = this._buildCardsFan();

    // 牌扇：固定在胸前双手之间，不再死贴在右手掌心上；双手托住扇底，随身体自然微动
    this.root.add(holder);
    holder.updateMatrixWorld(true);
    const rHand = bones.rHand;
    const lHand = bones.lHand;
    let fanBase;
    if (rHand && lHand) {
      const rp = rHand.getWorldPosition(new THREE.Vector3());
      const lp = lHand.getWorldPosition(new THREE.Vector3());
      const mid = rp.clone().lerp(lp, 0.5);
      // 右手略微上移一点，形成一手托底、一手扶侧的握持姿势
      const local = holder.worldToLocal(mid.clone());
      const sp = bones.spine ? holder.worldToLocal(bones.spine.getWorldPosition(new THREE.Vector3())) : null;
      if (sp) local.y = local.y * 0.65 + sp.y * 0.35;
      fanBase = new THREE.Vector3(local.x * 0.72, local.y + 0.02 * def.scale, local.z + 0.06 * def.scale);
    } else if (rHand) {
      const local = holder.worldToLocal(rHand.getWorldPosition(new THREE.Vector3()));
      fanBase = new THREE.Vector3(local.x * 0.8, local.y + 0.03 * def.scale, local.z + 0.06 * def.scale);
    } else {
      fanBase = new THREE.Vector3(0.04, 1.18 * def.scale, 0.32 * def.scale);
    }
    fan.group.position.copy(fanBase);
    fan.group.quaternion.setFromEuler(new THREE.Euler(-0.28, 0.0, 0.03, 'YXZ'));
    fan.group.scale.setScalar(def.scale * 0.56);
    holder.add(fan.group);
    fan.baseScale = fan.group.scale.clone();
    fan.basePos = fanBase.clone();
    holder.updateMatrixWorld(true);

    // 当前回合金色光圈
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.66, 48),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.03, 0.08);
    holder.add(ring);

    const ch = {
      slot,
      seat: info.seat,
      key: info.key,
      avatarId: info.avatarId,
      def,
      holder,
      pivot,
      model,
      bones,
      base,
      fan,
      fanCount: 0,
      ring,
      active: false,
      anim: null, // { type, t, dur, ... }
      phaseOffset: (slot === 'left' ? 0.3 : slot === 'right' ? 1.7 : 3.1),
      playing: false,
      flying: []
    };
    this.chars[slot] = ch;
    if (this.state) this._applyStateToChar(ch, this.state);
    holder.updateMatrixWorld(true);
  }

  /* ================= 动画 ================= */
  _gesture(slot, type, payload = {}) {
    const ch = this.chars[slot];
    if (!ch) return;
    const dur = { play: 0.6, pass: 0.52, bid: 0.62, cheer: 1.7, slump: 1.5, action: 0.8 }[type] || 0.6;
    ch.anim = { ...payload, type, t: 0, dur };
  }

  _spawnFlyingCards(ch, cards) {
    const def = ch.def;
    ch.holder.updateMatrixWorld(true);
    const start = new THREE.Vector3();
    ch.fan.group.getWorldPosition(start);
    start.add(new THREE.Vector3(0, 0.12 * def.scale, 0));
    const list = cards.slice(0, Math.min(cards.length, 4));
    list.forEach((id, i) => {
      const mat = new THREE.MeshBasicMaterial({ map: this._getFaceTex(id), transparent: true, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(this.flyCardGeo, mat);
      mesh.position.copy(start).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.02, (Math.random() - 0.5) * 0.08));
      mesh.rotation.set(-0.2, ch.holder.rotation.y * 0.5, (Math.random() - 0.5) * 0.4);
      mesh.renderOrder = 20;
      this.fxGroup.add(mesh);
      const spread = (i - (list.length - 1) / 2) * 0.16;
      const target = new THREE.Vector3(def.playTarget[0] + spread, def.playTarget[1] + 0.02, def.playTarget[2] + 0.02 + i * 0.015);
      this.flights.push({ mesh, start: start.clone(), target, t: -i * 0.045, dur: 0.56, arc: 0.32 + i * 0.03, spin: (i % 2 ? 1 : -1) * 0.9 });
    });
  }

  _updateFlights(dt) {
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt;
      if (f.t < 0) { f.mesh.visible = false; continue; }
      f.mesh.visible = true;
      const u = clamp(f.t / f.dur, 0, 1);
      const e = easeOut(u);
      const p = f.mesh.position;
      p.lerpVectors(f.start, f.target, e);
      p.y += Math.sin(u * Math.PI) * f.arc;
      f.mesh.rotation.z = Math.sin(u * Math.PI) * f.spin;
      f.mesh.rotation.x = -0.2 + u * 1.15;
      const op = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28);
      f.mesh.material.opacity = op;
      if (u >= 1) {
        this.fxGroup.remove(f.mesh);
        f.mesh.material.dispose();
        this.flights.splice(i, 1);
      }
    }
  }

  // 设定手臂/前臂的世界方向（holder 局部方向 → 世界方向）
  _applyArmPose(ch, side, upperDir, foreDir, weight) {
    if (weight <= 0.001) return;
    const upper = side === 'left' ? ch.bones.lArm : ch.bones.rArm;
    const fore = side === 'left' ? ch.bones.lFore : ch.bones.rFore;
    const hand = side === 'left' ? ch.bones.lHand : ch.bones.rHand;
    const baseUpper = side === 'left' ? ch.base.lArm : ch.base.rArm;
    const baseFore = side === 'left' ? ch.base.lFore : ch.base.rFore;
    if (!upper || !fore || !hand || !baseUpper || !baseFore) return;
    const q = ch.holder.quaternion;
    const wUpper = new THREE.Vector3(...upperDir).applyQuaternion(q).normalize();
    const wFore = new THREE.Vector3(...foreDir).applyQuaternion(q).normalize();
    // 从基础姿态出发计算目标姿态
    ch.holder.updateMatrixWorld(true);
    upper.quaternion.copy(baseUpper);
    fore.quaternion.copy(baseFore);
    ch.holder.updateMatrixWorld(true);
    this._aimBone(ch.model, upper.name, fore.name, wUpper);
    const targetUpper = upper.quaternion.clone();
    this._aimBone(ch.model, fore.name, hand.name, wFore);
    const targetFore = fore.quaternion.clone();
    upper.quaternion.copy(baseUpper).slerp(targetUpper, weight);
    fore.quaternion.copy(baseFore).slerp(targetFore, weight);
  }

  _resetArms(ch) {
    const b = ch.base, bo = ch.bones;
    if (bo.lArm && b.lArm) bo.lArm.quaternion.copy(b.lArm);
    if (bo.rArm && b.rArm) bo.rArm.quaternion.copy(b.rArm);
    if (bo.lFore && b.lFore) bo.lFore.quaternion.copy(b.lFore);
    if (bo.rFore && b.rFore) bo.rFore.quaternion.copy(b.rFore);
  }

  /* ---------- 针对电脑/玩家的互动动作：双方 3D 人物动作 + 头顶 emoji 特效 ---------- */
  _emojiTexture(emoji) {
    const key = String(emoji || '✨');
    if (this.emojiTex.has(key)) return this.emojiTex.get(key);
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 160;
    const ctx = c.getContext('2d');
    ctx.font = '120px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, 80, 86);
    const tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
    this.emojiTex.set(key, tex);
    return tex;
  }

  playAction(fromSeat, toSeat, actionId, emoji) {
    const you = this.state?.you ?? 0;
    const slotOf = (seat) =>
      seat === you ? 'self' : seat === (you + 1) % 3 ? 'left' : seat === (you + 2) % 3 ? 'right' : null;
    const aSlot = slotOf(Number(fromSeat));
    const tSlot = slotOf(Number(toSeat));
    const act = String(actionId || 'pai');
    if (aSlot && this.chars[aSlot]) this._gesture(aSlot, 'action', { actionId: act, role: 'actor' });
    const target = tSlot ? this.chars[tSlot] : null;
    if (target) {
      this._gesture(tSlot, 'action', { actionId: act, role: 'target' });
      this._spawnActionSprite(target, emoji || '✨', act);
    }
  }

  _spawnActionSprite(ch, emoji, actionId) {
    try {
      const head = ch.bones.head;
      const p = new THREE.Vector3();
      if (head) head.getWorldPosition(p);
      else p.copy(ch.holder.position).add(new THREE.Vector3(0, 1.6, 0));
      ch.holder.updateMatrixWorld(true);
      const mat = new THREE.SpriteMaterial({
        map: this._emojiTexture(emoji),
        transparent: true,
        depthTest: false,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const scale = 0.52 * ((ch.def?.scale || 1.9) / 1.8);
      sp.scale.setScalar(scale);
      sp.position.copy(p).add(new THREE.Vector3(0, 0.62, 0.12));
      sp.renderOrder = 60;
      this.fxGroup.add(sp);
      this.actionFx.push({ sprite: sp, start: sp.position.clone(), t: -0.05, dur: 1.0, scale, actionId });
    } catch {}
  }

  _updateActionFx(dt) {
    for (let i = this.actionFx.length - 1; i >= 0; i--) {
      const f = this.actionFx[i];
      const sp = f.sprite;
      f.t += dt;
      if (f.t < 0) { sp.visible = false; continue; }
      sp.visible = true;
      const u = clamp(f.t / f.dur, 0, 1);
      const e = easeOut(u);
      sp.position.copy(f.start);
      sp.position.y += e * 0.62;
      const pop = 0.55 + 0.65 * easeOut(Math.min(1, u * 3.2));
      sp.scale.setScalar(f.scale * pop * (f.actionId === 'dabidao' || f.actionId === 'qiannian' ? 1.18 : 1));
      sp.material.rotation = Math.sin(u * Math.PI * 4) * 0.16;
      sp.material.opacity = u < 0.55 ? 1 : Math.max(0, 1 - (u - 0.55) / 0.45);
      if (u >= 1) {
        this.fxGroup.remove(sp);
        sp.material.dispose();
        this.actionFx.splice(i, 1);
      }
    }
  }

  _animateChar(ch, dt, t) {
    const rm = this.reducedMotion ? 0.45 : 1;
    const def = ch.def;
    const bo = ch.bones;
    const base = ch.base;
    const qTmp = new THREE.Quaternion();
    const eTmp = new THREE.Euler();
    const addQ = (bone, baseQ, x, y, z) => {
      if (!bone || !baseQ) return;
      eTmp.set(x, y, z);
      bone.quaternion.copy(baseQ).multiply(qTmp.setFromEuler(eTmp));
    };
    // 头部/躯干微动作
    const tt = t + ch.phaseOffset;
    const activeBoost = ch.active ? 1.35 : 1;
    addQ(bo.head, base.head, Math.sin(tt * 0.85) * 0.03 * rm, Math.sin(tt * 0.52) * 0.1 * rm + (ch.active ? Math.sin(tt * 1.8) * 0.035 : 0), 0);
    addQ(bo.spine, base.spine, Math.sin(tt * 1.5) * 0.018 * rm * activeBoost, Math.sin(tt * 0.5) * 0.04 * rm, Math.sin(tt * 0.7) * 0.014 * rm);
    if (ch.anim) {
      ch.anim.t += dt;
      if (ch.anim.t >= ch.anim.dur) ch.anim = null;
    }
    const anim = ch.anim;
    let armUsed = false;
    let fanScale = 1;
    let fanExtraZ = 0;
    let fanDrop = 0;
    let holderLift = 0;
    let actionTilt = 0;

    if (anim) {
      const u = clamp(anim.t / anim.dur, 0, 1);
      if (anim.type === 'play') {
        // 抬牌蓄力 → 向前挥臂出牌 → 收回
        let w = 0;
        let upper, fore;
        if (u < 0.22) {
          const k = easeOut(u / 0.22);
          const windUp = [[-0.46, -0.08, 0.55], [0.24, 0.82, 0.45]];
          upper = [(-0.22) + (windUp[0][0] + 0.22) * k, -0.96 + (windUp[0][1] + 0.96) * k, 0.2 + (windUp[0][2] - 0.2) * k];
          fore = [0.36 + (windUp[1][0] - 0.36) * k, 0.08 + (windUp[1][1] - 0.08) * k, 0.88 + (windUp[1][2] - 0.88) * k];
          w = k;
          fanScale = 1 - 0.1 * k;
        } else if (u < 0.42) {
          const k = easeOut((u - 0.22) / 0.2);
          upper = [-0.46 + (-0.08 + 0.46) * k, -0.08 + (-0.5 + 0.08) * k, 0.55 + (0.98 - 0.55) * k];
          fore = [0.24 + (0.02 - 0.24) * k, 0.82 + (-0.32 - 0.82) * k, 0.45 + (1.0 - 0.45) * k];
          w = 1;
          fanScale = 0.9 - 0.42 * k;
          fanDrop = k;
        } else {
          const k = 1 - easeInOut((u - 0.42) / 0.58);
          upper = [-0.08 - 0.14 * (1 - k), -0.5 - 0.46 * (1 - k), 0.98 - 0.78 * (1 - k)];
          fore = [0.02 + 0.34 * (1 - k), -0.32 + 0.4 * (1 - k), 1.0 - 0.12 * (1 - k)];
          w = k;
          fanScale = 0.48 + 0.52 * k;
          fanDrop = k;
        }
        // 上身前倾/回正
        if (bo.spine && base.spine) {
          const lean = Math.sin(u * Math.PI);
          addQ(bo.spine, base.spine, 0.05 * lean * rm, 0, Math.sin(tt * 0.5) * 0.04 * rm);
        }
        if (bo.head && base.head) addQ(bo.head, base.head, 0.04 * Math.sin(u * Math.PI), Math.sin(tt * 0.52) * 0.1 * rm, 0);
        this._applyArmPose(ch, 'right', upper, fore, w);
        armUsed = true;
      } else if (anim.type === 'pass') {
        // 摆手 + 摇头
        const env = envelope(u, 0.16, 0.72, 1);
        const wave = Math.sin(u * Math.PI * 4);
        const upper = [-0.55, -0.5 + wave * 0.08, 0.45];
        const fore = [0.28 + wave * 0.34, 0.18 + Math.abs(wave) * 0.1, 0.86];
        this._applyArmPose(ch, 'right', upper, fore, env * 0.95);
        armUsed = true;
        if (bo.head && base.head) addQ(bo.head, base.head, 0, Math.sin(u * Math.PI * 4) * 0.16 * env * rm, 0);
        fanScale = 1 - 0.15 * env;
      } else if (anim.type === 'bid') {
        // 举手叫分
        const env = envelope(u, 0.2, 0.66, 1);
        const upper = [-0.34, 0.15, 0.36];
        const fore = [0.22, 0.82, 0.3];
        this._applyArmPose(ch, 'right', upper, fore, env * 0.95);
        armUsed = true;
        holderLift = env * 0.045;
        fanScale = 1 + 0.08 * env;
        if (bo.head && base.head) addQ(bo.head, base.head, -0.05 * env, 0, 0);
      } else if (anim.type === 'cheer') {
        // 双手高举欢呼 + 上下弹跳
        const env = envelope(u, 0.18, 0.72, 0.96);
        const wave = Math.sin(u * Math.PI * 6);
        const up = 0.52 + wave * 0.08;
        this._applyArmPose(ch, 'left', [0.45, up, 0.22], [0.25 + wave * 0.18, 0.95, 0.18], env * 0.92);
        this._applyArmPose(ch, 'right', [-0.45, up, 0.22], [-0.25 + wave * 0.18, 0.95, 0.18], env * 0.92);
        armUsed = true;
        holderLift = Math.abs(Math.sin(u * Math.PI * 3)) * 0.06 * env;
        fanScale = 1 + 0.1 * env;
        if (bo.head && base.head) addQ(bo.head, base.head, -0.08 * env, 0, 0);
      } else if (anim.type === 'slump') {
        // 输牌：低头、肩膀下沉
        const env = envelope(u, 0.25, 0.75, 1);
        holderLift = -0.025 * env;
        if (bo.head && base.head) addQ(bo.head, base.head, 0.22 * env, 0, Math.sin(tt * 0.5) * 0.04);
        if (bo.spine && base.spine) addQ(bo.spine, base.spine, 0.08 * env, 0, 0);
        fanScale = 1 - 0.12 * env;
      } else if (anim.type === 'action') {
        const act = anim.actionId || 'pai';
        const role = anim.role || 'target';
        if (role === 'actor') {
          if (act === 'baiyan') {
            holderLift = Math.sin(u * Math.PI) * 0.025;
            if (bo.head && base.head) addQ(bo.head, base.head, 0, Math.sin(u * Math.PI * 2) * 0.24 * rm, 0);
            fanScale = 1 - 0.08 * Math.sin(u * Math.PI);
          } else {
            // 抬手蓄力 → 朝目标挥下/戳/拍 → 收回
            if (u < 0.26) {
              const k = easeOut(u / 0.26);
              this._applyArmPose(ch, 'right', [-0.34, 0.05 + 0.4 * k, 0.45 + 0.32 * k], [0.22, 0.62 + 0.12 * k, 0.5], k * 0.9);
              fanScale = 1 + 0.06 * k;
            } else {
              const k = envelope(u, 0.1, 0.55, 1);
              const reach = act === 'pai' ? 0.35 : 0.48;
              const upper = [-0.12, -0.55 - reach * 0.4, 0.9 + reach * 0.1];
              const fore = [0.08, -0.3 + (act === 'pai' ? 0.25 : 0.12), 1.0];
              this._applyArmPose(ch, 'right', upper, fore, k * 0.95);
              fanScale = 1 - 0.15 * k;
            }
            armUsed = true;
            holderLift = Math.sin(u * Math.PI) * 0.035;
            if (bo.spine && base.spine) addQ(bo.spine, base.spine, 0.1 * Math.sin(u * Math.PI) * rm, 0, 0);
            if (bo.head && base.head) addQ(bo.head, base.head, 0.05 * Math.sin(u * Math.PI), Math.sin(tt * 0.52) * 0.1 * rm, 0);
          }
        } else if (act === 'baiyan') {
          if (bo.head && base.head) addQ(bo.head, base.head, 0.02, Math.sin(u * Math.PI * 2) * 0.3, Math.sin(u * Math.PI) * 0.13);
          holderLift = Math.sin(u * Math.PI) * 0.02;
          fanScale = 1 + 0.07 * Math.sin(u * Math.PI);
        } else if (act === 'pai') {
          holderLift = Math.abs(Math.sin(u * Math.PI * 3)) * 0.035;
          if (bo.head && base.head) addQ(bo.head, base.head, Math.sin(u * Math.PI * 3) * 0.08, 0, Math.sin(u * Math.PI * 4) * 0.12);
          fanScale = 1 - 0.08 * Math.sin(u * Math.PI);
        } else {
          // 被脑瓜崩/千年杀/大比兜：猛地后仰抖动、头歪、牌扇下压
          const k = Math.max(0, Math.sin(Math.min(1, u * 1.5) * Math.PI));
          holderLift = -0.05 * k;
          actionTilt = 0.18 * k;
          if (bo.spine && base.spine) addQ(bo.spine, base.spine, 0.2 * k * (act === 'qiannian' ? 1.25 : 1), 0, -0.1 * k);
          if (bo.head && base.head) addQ(bo.head, base.head, 0.3 * k, Math.sin(u * Math.PI * 8) * 0.22 * k, 0.14 * k);
          fanScale = 1 - 0.1 * k;
        }
      }
    }
    if (!armUsed) this._resetArms(ch);

    // 呼吸 / 重心
    ch.holder.position.y = holderLift + Math.sin(tt * 1.5) * 0.006 * rm;
    ch.holder.rotation.z = Math.sin(tt * 0.7) * 0.008 * rm + actionTilt;

    // 牌扇：数量随剩余手牌变化；位置/朝向由右手骨骼带动，这里只做缩放反馈
    const n = clamp(ch.fanCount || 5, 2, FAN_MAX);
    ch.fan.cards.forEach((m, i) => { m.visible = i < n; });
    const fg = ch.fan.group;
    if (ch.fan.baseScale) {
      const fs = fanScale * (this.handBoost || 1) * (1 + Math.sin(tt * 1.5 + 0.6) * 0.012 * rm);
      fg.scale.copy(ch.fan.baseScale).multiplyScalar(fs);
    }

    // 当前回合金色光环
    const targetOp = ch.active ? 0.62 + Math.sin(t * 3.2) * 0.18 : 0;
    ch.ring.material.opacity += (targetOp - ch.ring.material.opacity) * Math.min(1, dt * 6);
    const rs = ch.active ? 1 + Math.sin(t * 3.2) * 0.035 : 1;
    ch.ring.scale.setScalar(rs);

    // 出牌时：人物动作 0.22 进度后再把虚拟牌飞向桌面（与 HTML 出牌区位置呼应）
    if (anim && anim.type === 'play' && !anim.flew && anim.t >= anim.dur * 0.22) {
      anim.flew = true;
      if (anim.cards && anim.cards.length) this._spawnFlyingCards(ch, anim.cards);
    }
  }

  /* ================= 状态同步 ================= */
  _applyStateToChar(ch, s) {
    const players = s.players || [];
    const p = players.find((x) => x.seat === ch.seat);
    if (!p) return;
    const cnt = Number.isFinite(p.handCount) ? p.handCount : (Array.isArray(p.hand) ? p.hand.length : 5);
    ch.fanCount = Math.max(2, Math.min(FAN_MAX, cnt || 2));
  }

  setTheme(id) {
    this.theme = id === 'cyber' || id === 'casino' ? id : 'jiangnan';
    const cy = this.theme === 'cyber';
    const ca = this.theme === 'casino';
    this.hemi.intensity = cy ? 1.35 : 1.75;
    this.keyLight.color.setHex(cy ? 0xbfe8ff : ca ? 0xffe3b4 : 0xfff1d8);
    this.keyLight.intensity = cy ? 2.5 : ca ? 2.7 : 2.75;
    this.rimLight.color.setHex(cy ? 0x8fd6ff : 0xffd7a0);
    this.renderer.toneMappingExposure = cy ? 1.0 : this.night ? 0.92 : 1.16;
  }
  setColorblind() {}
  setReducedMotion(on) { this.reducedMotion = !!on; }
  setHandBoost(v) { this.handBoost = clamp(Number(v) || 1, 0.85, 1.35); }
  setCardBack(id) {
    const next = String(id || 'wasteland');
    if (this.cardBackId === next) return;
    this.cardBackId = next;
    const req = ++this.cardBackRequest;
    const img = new Image();
    img.onload = () => {
      if (req !== this.cardBackRequest || this.cardBackId !== next) return;
      const tex = makeCardBackFromImage(img);
      this.cardBackTex = tex;
      for (const ch of Object.values(this.chars)) {
        for (const mesh of ch.fan.cards) {
          if (mesh.material) {
            mesh.material.map = tex;
            mesh.material.needsUpdate = true;
          }
        }
      }
    };
    img.onerror = () => {};
    img.src = new URL(`cardbacks/${next}.svg`, document.baseURI).href;
  }
  setNight(on) { this.night = !!on; this.renderer.toneMappingExposure = this.theme === 'cyber' ? 1.0 : this.night ? 0.92 : 1.16; }
  setSelected(sel) { this.selected = sel instanceof Set ? sel : new Set(sel || []); }

  pulse(kind) {
    const k = String(kind || '');
    if (k === 'bomb' || k === 'rocket') {
      this.shake = 0.55;
    }
  }

  setState(s, selected) {
    if (!s) return;
    this.state = s;
    this.selected = selected instanceof Set ? selected : new Set(selected || []);
    const you = s.you ?? 0;
    const players = s.players || [];
    const seatSlot = (seat) => (seat === you ? 'self' : seat === (you + 1) % 3 ? 'left' : seat === (you + 2) % 3 ? 'right' : null);

    // 新一局开始：清理上一局动作
    if (this.lastPhase === 'ended' && s.phase !== 'ended') {
      this.seenTrick = [null, null, null];
      this.prevBids = {};
      for (const ch of Object.values(this.chars)) { ch.anim = null; ch.playing = false; }
    }

    for (const p of players) {
      const slot = seatSlot(p.seat);
      if (!slot) continue;
      const avRaw = p.avatar || (p.isBot ? 'boy_sunny' : 'boy_sunny');
      let avatarId = 'boy_sunny';
      try { avatarId = canonicalAvatarId(avRaw); } catch {}
      if (!AVATAR_IDS.has(avatarId)) avatarId = DEFAULT_MODEL;
      const info = { seat: p.seat, avatarId };
      const si = this.slotInfo[slot];
      if (!si || si.seat !== info.seat || si.avatarId !== info.avatarId) {
        this._ensureChar(slot, info);
      }
      const ch = this.chars[slot];
      if (ch) this._applyStateToChar(ch, s);
    }

    // 叫分动作：bid 变化
    for (const p of players) {
      const slot = seatSlot(p.seat);
      if (!slot) continue;
      if (p.bid != null && this.prevBids[p.seat] !== p.bid) {
        this._gesture(slot, p.bid === 0 ? 'pass' : 'bid');
      }
      if (p.bid != null) this.prevBids[p.seat] = p.bid;
    }

    // 出牌 / 不要：对比每个座位在 trick 中的最新记录
    if (s.phase === 'play' || s.phase === 'ended') {
      const trick = s.trick || [];
      for (let seat = 0; seat < 3; seat++) {
        const cur = trick[seat] || null;
        const prev = this.seenTrick[seat];
        const curSlim = cur
          ? { pass: !!cur.pass, cards: !cur.pass && cur.cards ? [...cur.cards] : null }
          : null;
        let same = false;
        if (!curSlim && !prev) same = true;
        else if (curSlim && prev && curSlim.pass === prev.pass) {
          if (curSlim.pass) same = true;
          else if (curSlim.cards && prev.cards && curSlim.cards.join(',') === prev.cards.join(',')) same = true;
        }
        if (!same && curSlim) {
          const slot = seatSlot(seat);
          if (slot && curSlim.pass) this._gesture(slot, 'pass');
          else if (slot && curSlim.cards && this.chars[slot]) this._gesture(slot, 'play', { cards: curSlim.cards });
        }
        this.seenTrick[seat] = curSlim;
      }
    } else if (s.phase === 'bid') {
      this.seenTrick = [null, null, null];
    }

    // 当前回合
    const activeSeat = (s.phase === 'bid' || s.phase === 'play') ? s.turn : null;
    for (const ch of Object.values(this.chars)) {
      ch.active = activeSeat != null && ch.seat === activeSeat;
    }

    // 结算：赢家欢呼，输家低头
    if (s.phase === 'ended' && this.lastPhase !== 'ended' && s.result) {
      const res = s.result;
      let llSeat = res.landlordSeat;
      if (llSeat == null) {
        const lp = players.find((p) => p.role === 'landlord');
        if (lp) llSeat = lp.seat;
      }
      for (const p of players) {
        const slot = seatSlot(p.seat);
        if (!slot || llSeat == null) continue;
        const won = (p.seat === llSeat) === !!res.landlordWon;
        this._gesture(slot, won ? 'cheer' : 'slump');
      }
    }

    this.lastPhase = s.phase;
    this.lastTurn = activeSeat;
    if (!this.running) this.running = true;
  }

  /* ================= 渲染循环 ================= */
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(r.width || window.innerWidth || 1024));
    const h = Math.max(200, Math.round(r.height || window.innerHeight || 640));
    if (this._w !== w || this._h !== h) {
      this._w = w; this._h = h;
      this.renderer.setSize(w, h, false);
    }
    this.camera.aspect = w / h;
    // 竖屏/窄屏时镜头稍微拉远，保证整张牌桌和人物在画面内
    const aspect = w / h;
    const fit = clamp(1.72 / aspect, 0.84, 1.34);
    this.camera.position.copy(this.camTarget).addScaledVector(this.camDir, fit);
    this.camera.lookAt(this.camTarget);
    this.camera.updateProjectionMatrix();
  }

  _loop(ts) {
    this.raf = requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    if (!this.running) return;
    // 游戏界面不可见时跳过渲染
    const hidden = !this.canvas.isConnected || this.canvas.offsetParent === null || this.canvas.getBoundingClientRect().width === 0;
    if (hidden) return;
    this.time += dt;
    const t = this.time;

    for (const ch of Object.values(this.chars)) this._animateChar(ch, dt, t);
    this._updateFlights(dt);
    this._updateActionFx(dt);

    // 炸弹震屏
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const k = this.shake * 0.22;
      this.root.position.set(Math.sin(t * 62) * k, Math.sin(t * 48) * k * 0.5, 0);
    } else if (this.root.position.lengthSq() > 0) {
      this.root.position.set(0, 0, 0);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    try { this.renderer.dispose(); } catch {}
  }
}
