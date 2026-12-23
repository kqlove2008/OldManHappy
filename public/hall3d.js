// 大厅 3D 牌桌场景：8 张圆桌 + 每桌 3 把椅子，点击椅子入座
import * as THREE from './vendor/three.module.js';
import { avatarById, DEFAULT_AVATAR } from './shared/avatars.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function disposeSprites(root) {
  const mats = new Set();
  const maps = new Set();
  root.traverse((o) => {
    if (o.isSprite && o.material) {
      mats.add(o.material);
      if (o.material.map) maps.add(o.material.map);
    }
  });
  for (const m of mats) m.dispose?.();
  for (const t of maps) t.dispose?.();
}

function makeAvatarSprite(emoji, ready, isBot) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(80, 58, 10, 80, 80, 76);
  g.addColorStop(0, isBot ? '#2c4468' : '#3f4566');
  g.addColorStop(1, '#0a1224');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(80, 80, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = ready ? '#8ff5bc' : isBot ? '#a8c8ff' : '#ffda7a';
  ctx.stroke();
  ctx.font = '76px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 80, 86);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.78, 0.78, 1);
  return sp;
}

function makeEmptySprite() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(4, 11, 26, 0.88)';
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([8, 7]);
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 220, 122, 0.95)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '700 58px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe38f';
  ctx.fillText('＋', 64, 66);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false }));
  sp.scale.set(0.86, 0.86, 1);
  return sp;
}

function makeLabelSprite(text, { bg = 'rgba(4, 11, 26, 0.94)', color = '#fff3cf', border = 'rgba(255, 209, 102, 0.88)', fontSize = 38, scaleX = 1.0 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  const family = '"Microsoft YaHei","PingFang SC",sans-serif';
  let fs = fontSize;
  ctx.font = `700 ${fs}px ${family}`;
  let tw = ctx.measureText(text).width;
  const maxTextW = 420;
  if (tw > maxTextW) {
    fs = Math.max(20, Math.floor(fs * (maxTextW / tw)));
    ctx.font = `700 ${fs}px ${family}`;
    tw = ctx.measureText(text).width;
  }
  const w = Math.min(480, Math.max(120, tw + 64));
  const x = (512 - w) / 2;
  roundRect(ctx, x, 22, w, 116, 58);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 82);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleX * 0.3125, 1);
  return sp;
}

function makeReadySprite(scale = 1) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  const g = ctx.createLinearGradient(0, 22, 0, 170);
  g.addColorStop(0, 'rgba(228,255,247,0.40)');
  g.addColorStop(0.5, 'rgba(28,86,92,0.82)');
  g.addColorStop(1, 'rgba(6,32,46,0.92)');
  roundRect(ctx, 34, 22, 444, 148, 74);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(190,255,240,0.92)';
  ctx.stroke();
  roundRect(ctx, 46, 34, 420, 124, 62);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.stroke();
  ctx.font = '900 92px "Microsoft YaHei","PingFang SC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(3,28,34,0.7)';
  ctx.strokeText('已就绪', 256, 100);
  ctx.fillStyle = '#f4fffb';
  ctx.fillText('已就绪', 256, 100);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 8;
  sp.scale.set(1.78 * scale, 0.6675 * scale, 1);
  return sp;
}

function makeTableDecal(game) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  if (game === 'checkers') {
    // 六角跳棋星形桌面
    const cx = 128, cy = 128;
    const colors = ['#f05a4a', '#4c8df7', '#ffc340', '#a78bfa', '#ff8a3d', '#37d6c4'];
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * i);
      ctx.beginPath();
      ctx.moveTo(-20, -104);
      ctx.lineTo(20, -104);
      ctx.lineTo(0, -42);
      ctx.closePath();
      ctx.fillStyle = colors[i];
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5,36,48,0.72)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,222,140,0.9)';
    ctx.stroke();
    ctx.restore();
  } else if (game === 'gongzhu') {
    // 拱猪桌面纹样
    const g = ctx.createRadialGradient(128, 118, 12, 128, 128, 122);
    g.addColorStop(0, 'rgba(86,205,160,0.35)');
    g.addColorStop(1, 'rgba(5,44,40,0.12)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,218,130,0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '900 76px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,226,150,0.92)';
    ctx.fillText('拱猪', 128, 124);
    ctx.font = '700 34px Georgia,serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('♠ ♥ ♣ ♦', 128, 184);
  } else if (game === 'doushou') {
    ctx.fillStyle = 'rgba(244,224,170,0.22)';
    roundRect(ctx, 34, 50, 188, 156, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,218,130,0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,54,22,0.5)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 7; i++) {
      ctx.beginPath();
      ctx.moveTo(34 + (188 / 7) * i, 54);
      ctx.lineTo(34 + (188 / 7) * i, 202);
      ctx.stroke();
    }
    for (let j = 1; j < 9; j++) {
      ctx.beginPath();
      ctx.moveTo(38, 50 + (156 / 9) * j);
      ctx.lineTo(218, 50 + (156 / 9) * j);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(55,150,220,0.55)';
    ctx.fillRect(34 + (188 / 7) * 1, 50 + (156 / 9) * 3, (188 / 7) * 2, (156 / 9) * 3);
    ctx.fillRect(34 + (188 / 7) * 4, 50 + (156 / 9) * 3, (188 / 7) * 2, (156 / 9) * 3);
    ctx.font = '900 54px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,226,150,0.95)';
    ctx.fillText('兽', 128, 130);
  } else if (game === 'billiards') {
    ctx.fillStyle = 'rgba(244,224,170,0.2)';
    roundRect(ctx, 30, 44, 196, 160, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,218,130,0.85)';
    ctx.lineWidth = 6;
    ctx.stroke();
    // 8 号球
    ctx.beginPath();
    ctx.arc(168, 92, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#14181d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(168, 92, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8e8';
    ctx.fill();
    ctx.fillStyle = '#14181d';
    ctx.font = '900 16px Georgia,serif';
    ctx.fillText('8', 168, 94);
    ctx.font = '900 46px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.fillStyle = 'rgba(255,226,150,0.95)';
    ctx.fillText('台球', 96, 128);
  } else {
    return null;
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const X_GAP = 4.5;
const ROW_GAP = 4.4;
const TABLE_POS = [];
for (let i = 0; i < 8; i++) {
  const col = i % 4;
  const row = Math.floor(i / 4);
  TABLE_POS.push({ x: (col - 1.5) * X_GAP, z: row === 0 ? -ROW_GAP / 2 : ROW_GAP / 2 });
}
const SEAT_ANGLES = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6];

// 虚拟形象 → 3D 人物配色 / 头饰
const CHARACTER_STYLES = {
  tiger:   { skin: '#f2c9a0', hair: '#dd7a2c', shirt: '#d96a2b', pants: '#2b3340', accessory: 'ears', acc: '#8a4a1f' },
  panda:   { skin: '#f4e8dc', hair: '#1f2328', shirt: '#f0f0f0', pants: '#2a2d32', accessory: 'roundEars', acc: '#1f2328' },
  fox:     { skin: '#f6d3b0', hair: '#d9712a', shirt: '#e8953a', pants: '#3b2a20', accessory: 'ears', acc: '#f0a050' },
  rabbit:  { skin: '#f8dcc6', hair: '#ead6de', shirt: '#f49ab8', pants: '#5a3b4a', accessory: 'longEars', acc: '#f6c1d4' },
  frog:    { skin: '#cfe6a8', hair: '#5aa845', shirt: '#58a94d', pants: '#2d4d2b', accessory: 'frogEyes', acc: '#78c85a' },
  monkey:  { skin: '#c98b58', hair: '#7a4a2a', shirt: '#b67a3c', pants: '#4a2f22', accessory: 'sideEars', acc: '#7a4a2a' },
  lion:    { skin: '#f0c28f', hair: '#d98b2b', shirt: '#d9a441', pants: '#5a3a20', accessory: 'mane', acc: '#c97a22' },
  koala:   { skin: '#d9dde2', hair: '#8d949e', shirt: '#aeb7c2', pants: '#4b5360', accessory: 'roundEars', acc: '#9aa2ad' },
  penguin: { skin: '#f0e6da', hair: '#1f242b', shirt: '#22272f', pants: '#1b1f25', accessory: 'penguin', acc: '#f2f2f2' },
  unicorn: { skin: '#f6d9e8', hair: '#c99bf5', shirt: '#b78cff', pants: '#5a4b8a', accessory: 'horn', acc: '#ffd76a' },
  whale:   { skin: '#cfe2f5', hair: '#4f8fd9', shirt: '#4a8bd8', pants: '#2b3f63', accessory: 'spout', acc: '#a8d8ff' },
  dragon:  { skin: '#d8e6a8', hair: '#3d8a4a', shirt: '#3f8f4f', pants: '#2a4a30', accessory: 'horns', acc: '#e0c15a' },
  bot:     { skin: '#8e9bae', hair: '#5a6673', shirt: '#566273', pants: '#3c4654', accessory: 'robot', acc: '#9fb3c8' }
};

export class Hall3D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.game = opts.game || 'ddz';
    this.seatCount = Math.max(2, Math.min(6, Number(opts.seatCount) || 3));
    this.cols = Math.max(1, Number(opts.cols) || 4);
    this.rows = Math.max(1, Number(opts.rows) || 2);
    this.tableCount = Math.max(1, Number(opts.tableCount) || this.cols * this.rows);
    this.xGap = Number(opts.xGap) || 4.5;
    this.rowGap = Number(opts.rowGap) || 4.4;
    this.labelPrefix = opts.labelPrefix || '牌桌';
    this.zoom = Math.max(0.4, Math.min(2, Number(opts.zoom) || 1));
    this.camDir = new THREE.Vector3(0, Number(opts.camY) || 0.74, Number(opts.camZ) || 0.78).normalize();
    this.seatRadius = Number(opts.seatRadius) || (this.seatCount >= 6 ? 1.78 : this.seatCount >= 4 ? 1.72 : 1.66);
    this.readyScale = this.seatCount >= 6 ? 1.16 : this.seatCount >= 4 ? 1.26 : 1.36;
    this.baseCols = this.cols;
    this.baseRows = this.rows;
    this.baseXGap = this.xGap;
    this.baseRowGap = this.rowGap;
    this.adaptive = this.tableCount === 4 && opts.adaptive !== false;
    this.wideMode = null;
    this.tablePos = [];
    this.applyLayout(true);
    this.seatAngles = Array.from(
      { length: this.seatCount },
      (_, s) => Math.PI / 2 + (s * Math.PI * 2) / this.seatCount
    );
    this.decalTex = makeTableDecal(this.game);
    this.active = false;
    this.raf = 0;
    this.tables = [];
    this.tableState = null;
    this.tableRoot = new THREE.Group();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x031018);
    this.scene.fog = new THREE.FogExp2(0x031018, 0.02);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.baseCam = new THREE.Vector3(0, 6.5, 8.7);
    this.camera.position.copy(this.baseCam);
    this.target = new THREE.Vector3(0, 0.5, 0);
    this.camera.lookAt(this.target);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.36;

    this.scene.add(new THREE.HemisphereLight(0xfff2d8, 0x07201c, 1.3));
    const key = new THREE.DirectionalLight(0xfff0cc, 3.4);
    key.position.set(6, 12, 5);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x5fe8d4, 54, 32, 2);
    rim.position.set(-7, 6, -5);
    this.scene.add(rim);
    const warm = new THREE.PointLight(0xffc070, 48, 28, 2);
    warm.position.set(7, 5, 6);
    this.scene.add(warm);

    // 地面：深翡翠蓝底色 + 暖金青绿网格
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x062235, roughness: 0.88, metalness: 0.08 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 44), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(44, 22, 0x5aa6a0, 0x1b4354);
    grid.position.y = 0.005;
    grid.material.opacity = 0.52;
    grid.material.transparent = true;
    this.scene.add(grid);
    this.scene.add(this.tableRoot);

    this.geo = {
      top: new THREE.CylinderGeometry(1.0, 1.0, 0.13, 36),
      rim: new THREE.TorusGeometry(1.0, 0.105, 12, 48),
      trim: new THREE.TorusGeometry(0.84, 0.026, 8, 40),
      base: new THREE.CylinderGeometry(0.42, 0.56, 0.72, 20),
      chairSeat: new THREE.CylinderGeometry(0.3, 0.3, 0.13, 20),
      chairBack: new THREE.BoxGeometry(0.58, 0.58, 0.11),
      backTrim: new THREE.BoxGeometry(0.62, 0.07, 0.06),
      chairLeg: new THREE.CylinderGeometry(0.06, 0.08, 0.42, 10),
      ring: new THREE.RingGeometry(1.34, 1.42, 48),
      head: new THREE.SphereGeometry(0.2, 20, 16),
      hairCap: new THREE.SphereGeometry(0.212, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      torso: new THREE.CylinderGeometry(0.17, 0.23, 0.42, 16),
      arm: new THREE.CylinderGeometry(0.052, 0.058, 0.32, 8),
      leg: new THREE.CylinderGeometry(0.073, 0.078, 0.3, 8),
      hand: new THREE.SphereGeometry(0.068, 10, 8),
      eye: new THREE.SphereGeometry(0.024, 8, 8),
      mouth: new THREE.BoxGeometry(0.06, 0.016, 0.01),
      earCone: new THREE.ConeGeometry(0.085, 0.17, 10),
      earRound: new THREE.SphereGeometry(0.085, 12, 10),
      longEar: new THREE.CapsuleGeometry(0.045, 0.18, 5, 8),
      mane: new THREE.TorusGeometry(0.205, 0.068, 8, 20),
      horn: new THREE.ConeGeometry(0.052, 0.22, 8),
      robotHead: new THREE.BoxGeometry(0.32, 0.27, 0.26),
      antenna: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6),
      antennaBall: new THREE.SphereGeometry(0.04, 10, 8),
      halo: new THREE.TorusGeometry(0.35, 0.025, 8, 32)
    };
    this.matCache = new Map();
    this.dimMatCache = new Map();
    this.decalGeo = new THREE.CircleGeometry(0.8, 48);
    this.decalMat = this.decalTex
      ? new THREE.MeshBasicMaterial({ map: this.decalTex, transparent: true, opacity: 0.92, depthWrite: false })
      : null;
    this.mats = {
      felt: new THREE.MeshStandardMaterial({ color: 0x0f8a6c, roughness: 0.5, metalness: 0.08, emissive: 0x063b2e, emissiveIntensity: 0.45 }),
      feltBusy: new THREE.MeshStandardMaterial({ color: 0x8a344a, roughness: 0.6, metalness: 0.06, emissive: 0x32101c, emissiveIntensity: 0.35 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x7a4826, roughness: 0.4, metalness: 0.3 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.22, metalness: 0.76, emissive: 0x8a5a0e, emissiveIntensity: 0.8 }),
      chair: new THREE.MeshStandardMaterial({ color: 0x4e2f1c, roughness: 0.6, metalness: 0.1 }),
      cushion: new THREE.MeshStandardMaterial({ color: 0x167a6e, roughness: 0.7, emissive: 0x062a26, emissiveIntensity: 0.35 }),
      cushionBusy: new THREE.MeshStandardMaterial({ color: 0x84304f, roughness: 0.74 }),
      ring: new THREE.MeshBasicMaterial({ color: 0xffdc7a, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
    };

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clickables = [];
    this.mouseTarget = new THREE.Vector2(0, 0);
    this.mouseSmooth = new THREE.Vector2(0, 0);
    this.time = 0;
    this.lastTs = 0;
    this.loop = this.loop.bind(this);

    this.onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      this.mouseTarget.set(Math.max(-1, Math.min(1, (nx - 0.5) * 2)), Math.max(-1, Math.min(1, (ny - 0.5) * 2)));
      this._nx = nx;
      this._ny = ny;
    };
    this.onLeave = () => this.mouseTarget.set(0, 0);
    this.onClick = (e) => this.handleClick(e);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('click', this.onClick);
    this.resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.resize()) : null;
    this.resizeObserver?.observe(canvas);
    this.resize();
    this.update([], null);
  }

  // 4 张桌的大厅：宽屏自动排成一排（1×4），竖屏/窄屏保持 2×2，让牌桌尽量大
  applyLayout(force = false) {
    const cw = this.canvas.clientWidth || 0;
    const ch = this.canvas.clientHeight || 0;
    const wide = this.adaptive && cw > 0 && cw / Math.max(1, ch) > 1.55;
    if (!force && this.wideMode === wide) return false;
    this.wideMode = wide;
    if (wide) {
      this.cols = 4;
      this.rows = 1;
      this.xGap = 5.45;
      this.rowGap = 4.4;
    } else {
      this.cols = this.baseCols;
      this.rows = this.baseRows;
      this.xGap = this.baseXGap;
      this.rowGap = this.baseRowGap;
    }
    this.tablePos = [];
    for (let i = 0; i < this.tableCount; i++) {
      const col = i % this.cols;
      const row = Math.floor(i / this.cols);
      this.tablePos.push({
        x: (col - (this.cols - 1) / 2) * this.xGap,
        z: (row - (this.rows - 1) / 2) * this.rowGap
      });
    }
    return true;
  }

  resize() {
    const w = Math.max(320, this.canvas.clientWidth || 1);
    const h = Math.max(180, this.canvas.clientHeight || 1);
    const relayout = this.applyLayout();
    if (relayout && this.tables && this.tables.length) {
      disposeSprites(this.tableRoot);
      this.tableRoot.clear();
      this.clickables = [];
      for (let i = 0; i < this.tables.length && i < this.tablePos.length; i++) {
        this.buildTable(this.tables[i], i);
      }
    }
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCamera();
  }

  // 根据画布宽高比自动调整相机距离，让 8 张牌桌无论横屏/竖屏都完整居中且不拥挤
  fitCamera() {
    const halfW = ((this.cols - 1) / 2) * this.xGap + (this.seatCount >= 4 ? this.seatRadius + 0.42 : 1.82);
    const halfD = ((this.rows - 1) / 2) * this.rowGap + (this.seatCount >= 4 ? this.seatRadius + 0.48 : 1.86);
    const xs = [-halfW, halfW];
    const zs = [-halfD, halfD];
    const ys = [0.1, 2.1];
    const pts = [];
    for (const x of xs) for (const z of zs) for (const y of ys) pts.push(new THREE.Vector3(x, y, z));
    const dir = this.camDir;
    const target = this.target;
    const test = (dist) => {
      this.camera.position.copy(target).addScaledVector(dir, dist);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld(true);
      let mx = 0;
      let my = 0;
      for (const p of pts) {
        const v = p.clone().project(this.camera);
        mx = Math.max(mx, Math.abs(v.x));
        my = Math.max(my, Math.abs(v.y));
      }
      return { mx, my };
    };
    let lo = 4;
    let hi = 90;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      const { mx, my } = test(mid);
      if (mx <= 0.98 && my <= 0.93) hi = mid;
      else lo = mid;
    }
    const effZoom = this.zoom * (this.wideMode ? 1.14 : 1);
    this.baseCam.copy(target).addScaledVector(dir, hi / effZoom);
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld(true);
  }

  setActive(on) {
    const next = !!on;
    if (this.active === next) return;
    this.active = next;
    if (next) {
      this.resize();
      this.lastTs = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    } else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  update(tables, tableState) {
    this.tables = Array.isArray(tables) ? tables : [];
    this.tableState = tableState || null;
    this.applyLayout();
    disposeSprites(this.tableRoot);
    this.tableRoot.clear();
    this.clickables = [];
    for (let i = 0; i < this.tables.length && i < this.tablePos.length; i++) {
      this.buildTable(this.tables[i], i);
    }
  }

  dimMat(color, opts = {}) {
    const { rough = 0.68, metal = 0.08, emissive = null, ei = 0 } = opts;
    const key = `${color}|${rough}|${metal}|${emissive || ''}|${ei}`;
    if (this.dimMatCache.has(key)) return this.dimMatCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: metal,
      emissive: emissive ? new THREE.Color(emissive) : 0x000000,
      emissiveIntensity: ei,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    this.dimMatCache.set(key, m);
    return m;
  }

  colorMat(color, { rough = 0.68, metal = 0.08, emissive = null, ei = 0, transparent = false, opacity = 1 } = {}) {
    const key = `${color}|${rough}|${metal}|${emissive || ''}|${ei}|${transparent}|${opacity}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      metalness: metal,
      emissive: emissive ? new THREE.Color(emissive) : 0x000000,
      emissiveIntensity: ei,
      transparent,
      opacity
    });
    this.matCache.set(key, m);
    return m;
  }

  buildCharacter(player, chair, info, dimmed = false) {
    const av = avatarById(player.avatar || (player.isBot ? 'bot' : DEFAULT_AVATAR));
    const st = CHARACTER_STYLES[av.id] || CHARACTER_STYLES.tiger;
    const root = new THREE.Group();
    const add = (mesh, pos, rot) => {
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.userData = info;
      root.add(mesh);
      this.clickables.push(mesh);
      return mesh;
    };
    const g = this.geo;
    const M = (color, opts) => (dimmed ? this.dimMat(color, opts) : this.colorMat(color, opts));

    if (st.accessory === 'robot') {
      // 机器人：金属方头 + 天线 + 发光眼睛
      add(new THREE.Mesh(g.torso, M(st.shirt, { metal: 0.55, rough: 0.35 })), [0, 0.94, 0.02]);
      add(new THREE.Mesh(g.robotHead, M(st.skin, { metal: 0.65, rough: 0.3 })), [0, 1.4, 0.03]);
      add(new THREE.Mesh(g.eye, M('#7fe3ff', { emissive: '#3bc9ff', ei: 1.4, rough: 0.2 })), [-0.075, 1.43, 0.175]);
      add(new THREE.Mesh(g.eye, M('#7fe3ff', { emissive: '#3bc9ff', ei: 1.4, rough: 0.2 })), [0.075, 1.43, 0.175]);
      add(new THREE.Mesh(g.antenna, M('#b7c3d4', { metal: 0.7 })), [0, 1.64, 0]);
      add(new THREE.Mesh(g.antennaBall, M('#ff9c8f', { emissive: '#ff6b5a', ei: 1.2 })), [0, 1.74, 0]);
    } else {
      // 身体与头
      const torso = add(new THREE.Mesh(g.torso, M(st.shirt)), [0, 0.93, 0.02]);
      torso.scale.set(1, 1, 0.84);
      add(new THREE.Mesh(g.head, M(st.skin, { rough: 0.72 })), [0, 1.37, 0.04]);
      const hair = add(new THREE.Mesh(g.hairCap, M(st.hair, { rough: 0.8 })), [0, 1.385, 0.025]);
      hair.rotation.x = -0.16;
      // 眼睛 / 嘴
      add(new THREE.Mesh(g.eye, M('#1d2a26', { rough: 0.35 })), [-0.07, 1.405, 0.222]);
      add(new THREE.Mesh(g.eye, M('#1d2a26', { rough: 0.35 })), [0.07, 1.405, 0.222]);
      add(new THREE.Mesh(g.mouth, M('#b8564f')), [0, 1.315, 0.232]);

      // 手臂搭在桌边、腿坐在椅子上
      for (const s of [-1, 1]) {
        add(new THREE.Mesh(g.arm, M(st.shirt)), [s * 0.23, 1.02, 0.13], [1.1, 0, s * -0.12]);
        add(new THREE.Mesh(g.hand, M(st.skin)), [s * 0.24, 0.88, 0.31]);
        add(new THREE.Mesh(g.leg, M(st.pants)), [s * 0.105, 0.58, 0.18], [Math.PI / 2, 0, 0]);
        add(new THREE.Mesh(g.hand, M('#2a2320', { rough: 0.5 })), [s * 0.105, 0.56, 0.35]);
      }

      // 头饰：全部是有体积的 3D 部件
      const accMat = M(st.acc, { rough: 0.72 });
      const acc = st.accessory;
      if (acc === 'ears') {
        for (const s of [-1, 1]) add(new THREE.Mesh(g.earCone, accMat), [s * 0.13, 1.59, -0.01], [0, 0, s * -0.25]);
      } else if (acc === 'roundEars') {
        for (const s of [-1, 1]) add(new THREE.Mesh(g.earRound, accMat), [s * 0.165, 1.55, -0.01]);
      } else if (acc === 'longEars') {
        for (const s of [-1, 1]) add(new THREE.Mesh(g.longEar, accMat), [s * 0.085, 1.74, -0.04], [0.08, 0, s * -0.12]);
      } else if (acc === 'sideEars') {
        for (const s of [-1, 1]) add(new THREE.Mesh(g.earRound, accMat), [s * 0.205, 1.4, 0.01]);
      } else if (acc === 'frogEyes') {
        for (const s of [-1, 1]) {
          add(new THREE.Mesh(g.earRound, M(st.acc)), [s * 0.12, 1.58, 0.03]);
          add(new THREE.Mesh(g.eye, M('#102016')), [s * 0.12, 1.59, 0.115]);
        }
      } else if (acc === 'mane') {
        const mane = add(new THREE.Mesh(g.mane, accMat), [0, 1.39, 0.01]);
        mane.rotation.x = Math.PI / 2;
      } else if (acc === 'horn') {
        add(new THREE.Mesh(g.horn, M(st.acc, { metal: 0.5, emissive: '#7a5410', ei: 0.5 })), [0, 1.66, 0.04], [-0.12, 0, 0]);
      } else if (acc === 'horns') {
        for (const s of [-1, 1]) add(new THREE.Mesh(g.horn, accMat), [s * 0.11, 1.6, 0], [0, 0, s * -0.35]);
      } else if (acc === 'spout') {
        const sp = add(new THREE.Mesh(g.halo, M(st.acc, { transparent: true, opacity: 0.75, emissive: '#2b6fb8', ei: 0.6 })), [0, 1.73, 0.02]);
        sp.rotation.x = Math.PI / 2;
      }
    }
    chair.add(root);
    return root;
  }

  buildTable(t, index) {
    const pos = this.tablePos[index];
    const busy = t.phase !== 'lobby';
    const myTableId = this.tableState ? this.tableState.roomId ?? this.tableState.tableId : null;
    const isMine = !!this.tableState && this.tableState.phase === 'lobby' && myTableId === t.id;
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);
    this.tableRoot.add(g);

    const base = new THREE.Mesh(this.geo.base, this.mats.wood);
    base.position.y = 0.36;
    base.castShadow = true;
    g.add(base);
    const top = new THREE.Mesh(this.geo.top, busy ? this.mats.feltBusy : this.mats.felt);
    top.position.y = 0.79;
    top.receiveShadow = true;
    g.add(top);
    const rim = new THREE.Mesh(this.geo.rim, this.mats.wood);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.81;
    g.add(rim);
    const trim = new THREE.Mesh(this.geo.trim, this.mats.gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.865;
    g.add(trim);
    if (this.decalMat) {
      const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.y = 0.866;
      g.add(decal);
    }
    if (isMine) {
      const ring = new THREE.Mesh(this.geo.ring, this.mats.ring);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.035;
      g.add(ring);
      this.myRing = ring;
    }
    const label = makeLabelSprite(
      `${this.labelPrefix} #${t.tableNo}${busy ? (t.phase === 'ended' ? ' · 结算' : ' · 对局中') : ''}`,
      {
        color: busy ? '#ffb3a8' : isMine ? '#fff3cf' : '#ffe8b0',
        border: isMine ? 'rgba(255,224,140,0.95)' : 'rgba(255,209,102,0.55)',
        bg: 'rgba(4, 16, 28, 0.94)',
        fontSize: 84,
        scaleX: this.seatCount >= 4 ? 2.25 : 2.5
      }
    );
    label.position.set(0, 1.36, 0.02);
    g.add(label);

    for (let s = 0; s < this.seatCount; s++) {
      const ang = this.seatAngles[s];
      const r = this.seatRadius;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const player = t.players.find((p) => p.seat === s);
      const chair = new THREE.Group();
      chair.position.set(cx, 0, cz);
      chair.lookAt(0, 0, 0);
      g.add(chair);

      const leg = new THREE.Mesh(this.geo.chairLeg, this.mats.wood);
      leg.position.y = 0.21;
      chair.add(leg);
      const cushion = new THREE.Mesh(this.geo.chairSeat, player ? this.mats.cushion : busy ? this.mats.cushionBusy : this.mats.chair);
      cushion.position.y = 0.48;
      chair.add(cushion);
      const back = new THREE.Mesh(this.geo.chairBack, this.mats.chair);
      back.position.set(0, 0.8, -0.27);
      chair.add(back);
      const backTrim = new THREE.Mesh(this.geo.backTrim, this.mats.gold);
      backTrim.position.set(0, 1.11, -0.27);
      chair.add(backTrim);

      const info = { tableId: t.id, seat: s, player: player || null, phase: t.phase };
      cushion.userData = info;
      back.userData = info;
      this.clickables.push(cushion, back);

      if (player) {
        const ready = !!player.ready;
        this.buildCharacter(player, chair, info, ready);
        const nm = makeLabelSprite(player.name, {
          color: ready ? '#d8fff6' : '#f5efe0',
          border: ready ? 'rgba(127,243,214,0.75)' : 'rgba(255,209,102,0.52)',
          bg: 'rgba(3, 18, 24, 0.9)',
          fontSize: 76,
          scaleX: this.seatCount >= 4 ? 1.72 : 2.08
        });
        nm.position.set(0, 2.2, 0.03);
        nm.userData = info;
        chair.add(nm);
        this.clickables.push(nm);
        if (ready) {
          const readySp = makeReadySprite(this.readyScale);
          readySp.position.set(0, 1.32, 0.15);
          readySp.userData = info;
          chair.add(readySp);
          this.clickables.push(readySp);
        }
      } else {
        const sp = makeEmptySprite();
        sp.position.set(0, 1.06, 0.02);
        sp.userData = info;
        chair.add(sp);
        this.clickables.push(sp);
      }
    }
  }

  handleClick(e) {
    if (!this.clickables.length) return;
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const nx = (e.clientX - r.left) / r.width;
    const ny = (e.clientY - r.top) / r.height;
    this.pointer.set(nx * 2 - 1, -(ny * 2 - 1));
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, false);
    if (!hits.length) return;
    const data = hits[0].object.userData;
    if (data && this.opts.onSeatClick) this.opts.onSeatClick(data);
  }

  loop(ts) {
    if (!this.active) return;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    this.time += dt;
    this.mouseSmooth.x += (this.mouseTarget.x - this.mouseSmooth.x) * Math.min(1, dt * 4.5);
    this.mouseSmooth.y += (this.mouseTarget.y - this.mouseSmooth.y) * Math.min(1, dt * 4.5);
    this.camera.position.x = this.baseCam.x + this.mouseSmooth.x * 0.45;
    this.camera.position.y = this.baseCam.y + this.mouseSmooth.y * 0.22 + Math.sin(this.time * 0.5) * 0.05;
    this.camera.position.z = this.baseCam.z;
    this.camera.lookAt(this.target);
    if (this.myRing) {
      const k = 1 + Math.sin(this.time * 2.8) * 0.04;
      this.myRing.scale.set(k, k, 1);
      this.myRing.material.opacity = 0.45 + Math.sin(this.time * 2.8) * 0.15;
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
}
