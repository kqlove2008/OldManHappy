// 大厅 3D 牌桌场景：8 张圆桌 + 每桌 3 把椅子，点击椅子入座
import * as THREE from './vendor/three.module.js';
import { AVATARS, avatarById, DEFAULT_AVATAR, canonicalAvatarId } from './shared/avatars.js';
import { GLTFLoader } from './vendor/GLTFLoader.js?v=101';
import { clone as cloneSkeleton } from './vendor/SkeletonUtils.js?v=101';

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

function makeLabelSprite(text, { bg = 'rgba(4, 11, 26, 0.94)', color = '#fff3cf', border = 'rgba(255, 209, 102, 0.88)', fontSize = 38, scaleX = 1.0, sub = '' } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  const tall = !!sub;
  c.height = tall ? 252 : 160;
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
  if (tall) {
    roundRect(ctx, x, 12, w, 108, 54);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 68);
    // 已就绪副标签（并入同一精灵，避免与昵称/人物重叠）
    ctx.font = `700 46px ${family}`;
    const sw = ctx.measureText(sub).width + 70;
    roundRect(ctx, (512 - sw) / 2, 136, sw, 84, 42);
    ctx.fillStyle = 'rgba(6, 40, 46, 0.94)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(127, 243, 214, 0.82)';
    ctx.stroke();
    ctx.fillStyle = '#b9fff1';
    ctx.fillText(sub, 256, 180);
  } else {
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
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleX * (tall ? 0.492 : 0.3125), 1);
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
  } else if (game === 'xq') {
    // 象棋桌贴图：木纹棋盘 + 楚河汉界 + 红黑将帅
    roundRect(ctx, 24, 24, 208, 208, 24);
    ctx.fillStyle = 'rgba(244,222,170,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(104,62,20,0.92)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96,56,18,0.62)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const p = 46 + i * 23;
      ctx.beginPath(); ctx.moveTo(p, 46); ctx.lineTo(p, 210); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(46, p); ctx.lineTo(210, p); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,74,24,0.24)';
    ctx.fillRect(46, 114, 164, 28);
    ctx.strokeStyle = 'rgba(96,56,18,0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(46, 46, 164, 164);
    for (const [cx, cy, col, txt] of [[82, 80, '#b3261b', '帅'], [172, 176, '#1f2a33', '将'], [174, 80, '#1f2a33', '马'], [82, 176, '#b3261b', '炮']]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 23, 0, Math.PI * 2);
      ctx.fillStyle = '#f8e4bb';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = col;
      ctx.stroke();
      ctx.font = '900 27px "KaiTi","STKaiti","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(txt, cx, cy + 2);
    }
  } else if (game === 'gm') {
    // 五子棋桌贴图：木纹 15 路棋盘 + 黑白棋子
    roundRect(ctx, 22, 22, 212, 212, 24);
    ctx.fillStyle = 'rgba(244,222,170,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(104,62,20,0.92)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96,56,18,0.62)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const p = 42 + i * 25.14;
      ctx.beginPath(); ctx.moveTo(p, 42); ctx.lineTo(p, 218); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(42, p); ctx.lineTo(218, p); ctx.stroke();
    }
    for (const [cx, cy, col] of [[118, 118, 1], [143, 143, 2], [93, 143, 1], [143, 93, 2], [168, 168, 1], [118, 168, 2], [168, 118, 1]]) {
      const g = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 15);
      if (col === 1) { g.addColorStop(0, '#6c7682'); g.addColorStop(0.45, '#242c35'); g.addColorStop(1, '#05080b'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f1ece0'); g.addColorStop(1, '#bdb39f'); }
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = col === 1 ? 'rgba(0,0,0,0.6)' : 'rgba(120,108,86,0.6)';
      ctx.stroke();
    }
  } else if (game === 'go') {
    // 围棋桌贴图：9 路棋盘 + 黑白棋子
    roundRect(ctx, 22, 22, 212, 212, 24);
    ctx.fillStyle = 'rgba(243,216,160,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(104,62,20,0.92)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96,56,18,0.62)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const p = 46 + i * 27.34;
      ctx.beginPath(); ctx.moveTo(p, 46); ctx.lineTo(p, 210); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(46, p); ctx.lineTo(210, p); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(56,30,6,0.85)';
    for (const p of [[73.3, 73.3], [182.7, 73.3], [128, 128], [73.3, 182.7], [182.7, 182.7]]) {
      ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, Math.PI * 2); ctx.fill();
    }
    for (const [cx, cy, col] of [[128, 128, 1], [155, 155, 2], [101, 155, 1], [155, 101, 2], [182, 182, 1], [101, 101, 2], [182, 101, 1], [73, 128, 2]]) {
      const g = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 17);
      if (col === 1) { g.addColorStop(0, '#6c7682'); g.addColorStop(0.45, '#242c35'); g.addColorStop(1, '#05080b'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#f1ece0'); g.addColorStop(1, '#bdb39f'); }
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = col === 1 ? 'rgba(0,0,0,0.6)' : 'rgba(120,108,86,0.6)';
      ctx.stroke();
    }
  } else if (game === 'sh') {
    // 梭哈桌贴图：红绒台面 + 三张扑克 + 筹码
    roundRect(ctx, 20, 42, 216, 172, 28);
    const g = ctx.createRadialGradient(128, 120, 10, 128, 128, 130);
    g.addColorStop(0, 'rgba(190,58,62,0.96)');
    g.addColorStop(0.7, 'rgba(122,26,36,0.96)');
    g.addColorStop(1, 'rgba(66,12,20,0.98)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,130,0.9)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,224,150,0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.stroke();
    const drawCard = (cx, cy, rot, rank, suit, red) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      roundRect(ctx, -27, -39, 54, 78, 7);
      ctx.fillStyle = '#fffaf0';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#f0c96b';
      ctx.stroke();
      ctx.fillStyle = red ? '#c22f2c' : '#1b2b3c';
      ctx.font = '900 26px Georgia,serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rank, 0, -16);
      ctx.font = '26px "Segoe UI Symbol","Microsoft YaHei",sans-serif';
      ctx.fillText(suit, 0, 12);
      ctx.restore();
    };
    drawCard(96, 128, -0.22, 'A', '♠', false);
    drawCard(128, 124, 0, 'K', '♥', true);
    drawCard(160, 128, 0.22, 'Q', '♦', true);
    for (const [cx, cy] of [[66, 170], [190, 170]]) {
      const cg = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 18);
      cg.addColorStop(0, '#ffe89a');
      cg.addColorStop(0.55, '#f3b73c');
      cg.addColorStop(1, '#9a5a0c');
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff2c4';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(96,52,6,0.6)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else {
    return null;
  }
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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
      ring: new THREE.RingGeometry(1.34, 1.42, 48)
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
    this.characters = [];
    this.avatarGlbs = new Map();
    this.avatarGlbPromises = new Map();
    this.gltfLoader = new GLTFLoader();
    this._avatarRefreshTimer = 0;
    for (const a of AVATARS) this.loadAvatarGlb(a.id);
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
      this.characters = [];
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

  // 切换大厅所属游戏（象棋/五子棋/围棋/梭哈共用同一个 3D 大厅，仅更换桌面贴图）
  setGame(game) {
    if (!game || game === this.game) return;
    this.game = game;
    const oldMat = this.decalMat;
    const oldTex = this.decalTex;
    this.decalTex = makeTableDecal(game);
    this.decalMat = this.decalTex
      ? new THREE.MeshBasicMaterial({ map: this.decalTex, transparent: true, opacity: 0.92, depthWrite: false })
      : null;
    try { oldMat?.dispose?.(); } catch {}
    try { oldTex?.dispose?.(); } catch {}
    if (Array.isArray(this.tables)) this.update(this.tables, this.tableState);
  }

  update(tables, tableState) {
    this.tables = Array.isArray(tables) ? tables : [];
    this.tableState = tableState || null;
    this.applyLayout();
    disposeSprites(this.tableRoot);
    this.tableRoot.clear();
    this.clickables = [];
    this.characters = [];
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

  // 加载真实 3D 人物 GLB（Ready Player Me 示例人物模型）
  loadAvatarGlb(id) {
    if (this.avatarGlbs.has(id)) return Promise.resolve(this.avatarGlbs.get(id));
    if (this.avatarGlbPromises.has(id)) return this.avatarGlbPromises.get(id);
    const pr = new Promise((resolve) => {
      this.gltfLoader.load(`models/avatars/${id}.glb`, (gltf) => {
        gltf.scene.traverse((o) => {
          if (o.isMesh || o.isSkinnedMesh) {
            o.frustumCulled = false;
            o.castShadow = false;
            o.receiveShadow = false;
            if (o.material) {
              o.material.envMapIntensity = 0.7;
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true; }
            }
          }
        });
        this.avatarGlbs.set(id, gltf);
        this.avatarGlbPromises.delete(id);
        if (this.tables && this.tables.length) {
          clearTimeout(this._avatarRefreshTimer);
          this._avatarRefreshTimer = setTimeout(() => {
            if (this.active && this.tables && this.tables.length) this.update(this.tables, this.tableState);
          }, 40);
        }
        resolve(gltf);
      }, undefined, () => {
        this.avatarGlbPromises.delete(id);
        resolve(null);
      });
    });
    this.avatarGlbPromises.set(id, pr);
    return pr;
  }

  // 用世界（模型局部）目标方向旋转骨骼，兼容不同骨骼局部轴
  _aimBone(root, boneName, childName, target) {
    const bone = root.getObjectByName(boneName);
    const child = root.getObjectByName(childName);
    if (!bone || !child || !bone.parent) return;
    root.updateMatrixWorld(true);
    const bp = bone.getWorldPosition(new THREE.Vector3());
    const cp = child.getWorldPosition(new THREE.Vector3());
    const cur = cp.sub(bp).normalize();
    const tgt = new THREE.Vector3(target[0], target[1], target[2]).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, tgt);
    const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const local = bone.quaternion.clone();
    bone.quaternion.copy(pq.clone().invert()).multiply(q).multiply(pq).multiply(local);
    root.updateMatrixWorld(true);
  }

  // 把 Mixamo/RPM 人物 A 字站姿的双臂自然放下
  relaxArms(root) {
    root.updateMatrixWorld(true);
    this._aimBone(root, 'LeftArm', 'LeftForeArm', [0.16, -1, 0.05]);
    this._aimBone(root, 'RightArm', 'RightForeArm', [-0.16, -1, 0.05]);
    root.updateMatrixWorld(true);
  }

  // 坐在椅子上的姿势：大腿向前平放、小腿自然下垂、双手搭在腿上
  // 必须在 model 未挂到任何带旋转的父节点前调用（此时模型局部坐标轴 = 世界轴，+Z 为人物正前方）
  sitPose(root) {
    this.relaxArms(root);
    this._aimBone(root, 'LeftUpLeg', 'LeftLeg', [0.16, -0.22, 1]);
    this._aimBone(root, 'RightUpLeg', 'RightLeg', [-0.16, -0.22, 1]);
    this._aimBone(root, 'LeftLeg', 'LeftFoot', [0.02, -1, -0.08]);
    this._aimBone(root, 'RightLeg', 'RightFoot', [-0.02, -1, -0.08]);
    this._aimBone(root, 'LeftFoot', 'LeftToeBase', [0.04, -0.12, 1]);
    this._aimBone(root, 'RightFoot', 'RightToeBase', [-0.04, -0.12, 1]);
    // 上臂略向前垂，前臂向腿面收拢
    this._aimBone(root, 'LeftArm', 'LeftForeArm', [0.2, -0.9, 0.3]);
    this._aimBone(root, 'RightArm', 'RightForeArm', [-0.2, -0.9, 0.3]);
    this._aimBone(root, 'LeftForeArm', 'LeftHand', [-0.22, -0.42, 1]);
    this._aimBone(root, 'RightForeArm', 'RightHand', [0.22, -0.42, 1]);
    root.updateMatrixWorld(true);
  }

  buildCharacter(player, chair, info, dimmed = false) {
    const av = avatarById(player.avatar || (player.isBot ? 'boy_sunny' : DEFAULT_AVATAR));
    const id = canonicalAvatarId(av.id);
    const ready = !!player.ready;
    const holder = new THREE.Group();
    holder.position.set(0, 0.64, -0.03);
    chair.add(holder);
    const build = (gltf) => {
      if (!gltf || !gltf.scene) return;
      if (!holder.parent) return;
      const model = cloneSkeleton(gltf.scene);
      model.scale.setScalar(0.99);
      model.updateMatrixWorld(true);
      this.sitPose(model);
      // 把骨盆对准椅面高度，并让臀部落在椅面前缘内侧
      const hips = model.getObjectByName('Hips');
      const hp = hips ? hips.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.64, 0);
      const basePos = { x: -hp.x, y: 0.64 - hp.y, z: -0.03 - hp.z };
      holder.position.set(basePos.x, basePos.y, basePos.z);
      model.traverse((o) => {
        if (o.isMesh || o.isSkinnedMesh) {
          o.userData = info;
          this.clickables.push(o);
          o.frustumCulled = false;
        }
      });
      holder.add(model);
      const head = model.getObjectByName('Head');
      const spine = model.getObjectByName('Spine2') || model.getObjectByName('Spine1') || model.getObjectByName('Spine');
      const arms = [model.getObjectByName('LeftArm'), model.getObjectByName('RightArm')];
      const base = {
        headQ: head ? head.quaternion.clone() : null,
        spineQ: spine ? spine.quaternion.clone() : null,
        armQs: arms.map((a) => (a ? a.quaternion.clone() : null)),
        phase: ((Number(info.tableId) || 0) * 0.73 + (Number(info.seat) || 0) * 1.61) % 6.28
      };
      const qTmp = new THREE.Quaternion();
      const eTmp = new THREE.Euler();
      this.characters.push({
        update: (t) => {
          const tt = t + base.phase;
          // 呼吸 / 轻微重心晃动
          holder.position.y = basePos.y + Math.sin(tt * 1.6) * 0.006;
          holder.rotation.z = Math.sin(tt * 0.7) * 0.01;
          if (head && base.headQ) {
            eTmp.set(Math.sin(tt * 0.85 + 0.4) * 0.035, Math.sin(tt * 0.55) * 0.16, Math.sin(tt * 0.4) * 0.025);
            head.quaternion.copy(base.headQ).multiply(qTmp.setFromEuler(eTmp));
          }
          if (spine && base.spineQ) {
            eTmp.set(Math.sin(tt * 1.6) * 0.018, Math.sin(tt * 0.5) * 0.06, Math.sin(tt * 0.7) * 0.015);
            spine.quaternion.copy(base.spineQ).multiply(qTmp.setFromEuler(eTmp));
          }
          arms.forEach((arm, i) => {
            if (!arm || !base.armQs[i]) return;
            eTmp.set(Math.sin(tt * 1.3 + i * 1.7) * 0.05, 0, Math.sin(tt * 0.9 + i) * 0.025);
            arm.quaternion.copy(base.armQs[i]).multiply(qTmp.setFromEuler(eTmp));
          });
        }
      });
    };
    if (this.avatarGlbs.has(id)) build(this.avatarGlbs.get(id));
    else {
      // 模型还在加载：临时显示一个简洁的占位剪影，加载完成后重建大厅
      const mat = this.colorMat(av.id === 'girl_pink' ? '#f05a8c' : av.id === 'girl_blue' ? '#4c8df7' : av.id === 'girl_elegant' ? '#b78cff' : '#3f7fe6', { rough: 0.55 });
      const ph = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.62, 4, 10), mat);
      ph.position.set(0, 0.86, 0.03);
      ph.userData = info;
      holder.add(ph);
      this.clickables.push(ph);
      this.loadAvatarGlb(id).then(() => {});
    }
    return holder;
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
        scaleX: this.seatCount >= 4 ? 1.95 : 2.25
      }
    );
    label.position.set(0, 1.16, -0.3);
    g.add(label);

    for (let s = 0; s < this.seatCount; s++) {
      const ang = this.seatAngles[s];
      const r = this.seatRadius;
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const player = t.players.find((p) => p.seat === s);
      const chair = new THREE.Group();
      chair.position.set(cx, 0, cz);
      // 面向本桌中心（不能 lookAt 世界原点，否则偏移桌位的椅子会歪向场景中央）
      chair.rotation.y = Math.atan2(-cx, -cz);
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
        // 入座玩家：保留座椅，真实 3D 人物坐在椅子上
        const ready = !!player.ready;
        this.buildCharacter(player, chair, info, ready);
        const nm = makeLabelSprite(player.name, {
          color: ready ? '#d8fff6' : '#f5efe0',
          border: ready ? 'rgba(127,243,214,0.75)' : 'rgba(255,209,102,0.52)',
          bg: 'rgba(3, 18, 24, 0.9)',
          fontSize: 76,
          scaleX: this.seatCount >= 4 ? 1.72 : 2.08,
          sub: ready ? '✓ 已就绪' : ''
        });
        nm.position.set(0, ready ? 1.9 : 1.8, 0.06);
        nm.userData = info;
        chair.add(nm);
        this.clickables.push(nm);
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
    for (let i = 0; i < this.characters.length; i++) this.characters[i].update(this.time);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
}
