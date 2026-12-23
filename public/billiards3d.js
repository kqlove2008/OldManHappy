// 台球 3D 场景：俯视固定机位 + 真实 PBR 材质（木纹/台呢/皮革 反照率+法线+粗糙度贴图）、
// 真实挖孔袋口与深井、珍珠菱标、环境反射、接触阴影、带号码的 PBR 台球、木纹球杆与瞄准辅助。
import * as THREE from './vendor/three.module.js';
import { BL, simulateShot, cloneBalls } from './shared/billiards-physics.js?v=101';

const SCALE = 0.1; // 物理单位(100×50) → 场景单位(10×5)
const W = BL.W * SCALE;
const H = BL.H * SCALE;
const R = BL.R * SCALE;
const POCKET_R = BL.POCKET_R * SCALE;
const HALF_W = W / 2;
const HALF_H = H / 2;
const CUSHION_T = 0.3;
const RAIL_W = 0.6;
const FX = HALF_W + CUSHION_T + RAIL_W; // 5.9
const FZ = HALF_H + CUSHION_T + RAIL_W; // 3.4

const BALL_HEX = {
  1: '#f4be19', 2: '#1f57d6', 3: '#d92b2b', 4: '#7a2fc2', 5: '#ef6f16',
  6: '#128a4c', 7: '#7c1f24', 8: '#101215',
  9: '#f4be19', 10: '#1f57d6', 11: '#d92b2b', 12: '#7a2fc2', 13: '#ef6f16',
  14: '#128a4c', 15: '#7c1f24'
};

const w2x = (px) => (px - BL.W / 2) * SCALE;
const w2z = (py) => (py - BL.H / 2) * SCALE;

const LOW_POWER =
  (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) ||
  (typeof window !== 'undefined' && window.innerWidth < 720);

/* ---------------- 噪声工具（程序化 PBR 贴图用） ---------------- */
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7 + 13.37) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 4) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, y * f);
    f *= 2.02;
    amp *= 0.5;
  }
  return s;
}

function pnoiseX(x, y, perX) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const m = (k) => ((k % perX) + perX) % perX;
  const x0 = m(xi);
  const x1 = m(xi + 1);
  const a = hash2(x0, yi);
  const b = hash2(x1, yi);
  const c = hash2(x0, yi + 1);
  const d = hash2(x1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function pnoise2(x, y, per) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const m = (k) => ((k % per) + per) % per;
  const x0 = m(xi);
  const x1 = m(xi + 1);
  const y0 = m(yi);
  const y1 = m(yi + 1);
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 沿 x 方向无缝的木纹噪声：baseX 为基础周期，fy = 横向频率
function fbmX(u, v, baseX, fy, oct = 4, yOff = 0) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    const P = baseX * f;
    s += amp * pnoiseX(u * P, v * fy * f + yOff * f, P);
    f *= 2;
    amp *= 0.5;
  }
  return s;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTex(c, { srgb = false, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  if (srgb && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 由高度函数生成法线贴图
function normalFromHeight(hw, hh, heightFn, strength = 2) {
  const c = makeCanvas(hw, hh);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(hw, hh);
  const d = img.data;
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const hl = heightFn(x - 1, y);
      const hr = heightFn(x + 1, y);
      const hu = heightFn(x, y - 1);
      const hd = heightFn(x, y + 1);
      let nx = -(hr - hl) * strength;
      let ny = -(hd - hu) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * hw + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = canvasTex(c);
  return t;
}

/* ---------------- 环境贴图（球房灯光反射） ---------------- */
function makeEnvTexture(low) {
  const w = low ? 512 : 1024;
  const h = w / 2;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#16282e');
  g.addColorStop(0.3, '#0d1c21');
  g.addColorStop(0.52, '#071114');
  g.addColorStop(0.8, '#040a0b');
  g.addColorStop(1, '#020505');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const glow = (x, y, rx, ry, a) => {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, rx);
    rg.addColorStop(0, `rgba(255,248,232,${a})`);
    rg.addColorStop(0.45, `rgba(255,235,200,${a * 0.55})`);
    rg.addColorStop(1, 'rgba(255,230,190,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  // 三块顶部柔光灯箱
  for (const u of [0.2, 0.5, 0.8]) {
    glow(u * w, h * 0.2, w * 0.15, h * 0.11, 0.95);
    const lx = u * w;
    const ly = h * 0.15;
    const lw = w * 0.11;
    const lh = h * 0.055;
    ctx.fillStyle = 'rgba(255,250,238,0.92)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(lx - lw / 2, ly - lh / 2, lw, lh, lh * 0.45) : ctx.rect(lx - lw / 2, ly - lh / 2, lw, lh);
    ctx.fill();
  }
  // 两侧冷色氛围与暖色地板反光
  glow(w * 0.06, h * 0.5, w * 0.09, h * 0.3, 0.16);
  glow(w * 0.94, h * 0.5, w * 0.09, h * 0.3, 0.16);
  glow(w * 0.5, h * 0.86, w * 0.4, h * 0.2, 0.1);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  if ('colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------------- PBR 贴图：木纹 / 台呢 / 皮革 ---------------- */
function makeWoodMaps() {
  const w = 512;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const rc = makeCanvas(256, 128);
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(256, 128);
  const rd = rimg.data;
  const evalWood = (u, v) => {
    const flow = fbmX(u, v, 2, 2.2, 2);
    const g = fbmX(u, v, 4, 15, 4, flow * 1.8);
    const rings = 0.5 + 0.5 * Math.sin((v * 7.5 + flow * 2.2 + g * 1.4) * Math.PI * 2);
    const streak = pnoiseX(u * 24, v * 4 + flow * 2.4, 24);
    const t = Math.max(0, Math.min(1, 0.34 + (g - 0.5) * 0.72 + (rings - 0.5) * 0.24 + (streak - 0.5) * 0.1));
    return { t, g, streak };
  };
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const { t, g, streak } = evalWood(u, v);
      let r;
      let gg;
      let b;
      if (t < 0.5) {
        const k = t * 2;
        r = 40 + (102 - 40) * k;
        gg = 14 + (43 - 14) * k;
        b = 8 + (24 - 8) * k;
      } else {
        const k = (t - 0.5) * 2;
        r = 96 + (144 - 96) * k;
        gg = 38 + (72 - 38) * k;
        b = 20 + (40 - 20) * k;
      }
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = gg;
      d[i + 2] = b;
      d[i + 3] = 255;
      if ((x & 1) === 0 && (y & 1) === 0) {
        const j = ((y >> 1) * 256 + (x >> 1)) * 4;
        const rough = 0.38 + (1 - g) * 0.22 + (streak - 0.5) * 0.06;
        const rv = Math.max(36, Math.min(150, Math.round(rough * 255)));
        rd[j] = rv;
        rd[j + 1] = rv;
        rd[j + 2] = rv;
        rd[j + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const heightFn = (x, y) => {
    const u = x / 256;
    const v = y / 128;
    const flow = fbmX(u, v, 2, 2.2, 2);
    const g = fbmX(u, v, 4, 15, 4, flow * 1.8);
    const streak = pnoiseX(u * 24, v * 4 + flow * 2.4, 24);
    return g * 0.75 + streak * 0.25;
  };
  const rep = [0.17, 0.17];
  return {
    map: canvasTex(c, { srgb: true, repeat: rep }),
    roughnessMap: canvasTex(rc, { repeat: rep }),
    normalMap: normalFromHeight(256, 128, heightFn, 1.9)
  };
}

function makeFeltMaps() {
  const w = 512;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const rc = makeCanvas(256, 128);
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(256, 128);
  const rd = rimg.data;
  const pfbm = (u, v, base, oct = 4) => {
    let s = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      const P = base * f;
      s += amp * pnoise2(u * P, v * P, P);
      f *= 2;
      amp *= 0.5;
    }
    return s;
  };
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const soft = pfbm(u, v, 3, 4);
      const fiber = pnoise2(u * 128, v * 64, 128);
      const fiber2 = pnoise2(u * 56, v * 32, 56);
      const k = (soft - 0.5) * 0.55 + (fiber - 0.5) * 0.28 + (fiber2 - 0.5) * 0.24;
      const i = (y * w + x) * 4;
      d[i] = Math.max(0, Math.min(255, 11 + k * 11));
      d[i + 1] = Math.max(0, Math.min(255, 104 + k * 19));
      d[i + 2] = Math.max(0, Math.min(255, 74 + k * 15));
      d[i + 3] = 255;
      if ((x & 1) === 0 && (y & 1) === 0) {
        const j = ((y >> 1) * 256 + (x >> 1)) * 4;
        const rv = Math.max(224, Math.min(250, Math.round((0.91 + (soft - 0.5) * 0.09 + (fiber - 0.5) * 0.04) * 255)));
        rd[j] = rv;
        rd[j + 1] = rv;
        rd[j + 2] = rv;
        rd[j + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const heightFn = (x, y) => {
    const u = x / 256;
    const v = y / 128;
    return pnoise2(u * 96, v * 48, 96) * 0.55 + pnoise2(u * 180, v * 90, 180) * 0.45;
  };
  return {
    map: canvasTex(c, { srgb: true }),
    roughnessMap: canvasTex(rc),
    normalMap: normalFromHeight(256, 128, heightFn, 1.3)
  };
}

function makeLeatherMaps() {
  const w = 256;
  const h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const rc = makeCanvas(128, 128);
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(128, 128);
  const rd = rimg.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pebble = fbm(x * 0.085, y * 0.085, 4);
      const fine = vnoise(x * 0.55, y * 0.55);
      const k = Math.max(0, Math.min(1, (pebble - 0.38) * 1.5 + (fine - 0.5) * 0.25));
      const r = 13 + k * 18;
      const g = 8 + k * 11;
      const b = 6 + k * 8;
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
      if ((x & 1) === 0 && (y & 1) === 0) {
        const j = ((y >> 1) * 128 + (x >> 1)) * 4;
        const rv = Math.round((0.36 + (1 - k) * 0.26) * 255);
        rd[j] = rv;
        rd[j + 1] = rv;
        rd[j + 2] = rv;
        rd[j + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const heightFn = (x, y) => fbm((x * 128) / w * 0.085 * 2, (y * 128) / h * 0.085 * 2, 4);
  const lrep = [2.4, 2.4];
  return {
    map: canvasTex(c, { srgb: true, repeat: lrep }),
    roughnessMap: canvasTex(rc, { repeat: lrep }),
    normalMap: normalFromHeight(128, 128, heightFn, 2.4)
  };
}

/* ---------------- 台球贴图（高分辨率，号码/花色） ---------------- */
function makeBallTexture(id) {
  const w = LOW_POWER ? 512 : 1024;
  const h = w / 2;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const stripe = id >= 9 && id <= 15;
  const baseCol = id === 0 ? '#f8f3e8' : BALL_HEX[id] || '#cccccc';
  if (id === 0) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fffdf7');
    g.addColorStop(0.55, '#f6f0e2');
    g.addColorStop(1, '#e8dfcb');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (const [u, v] of [[0.25, 0.42], [0.75, 0.58], [0.5, 0.5]]) {
      ctx.beginPath();
      ctx.arc(u * w, v * h, w * 0.009, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196,52,40,0.85)';
      ctx.fill();
    }
  } else if (stripe) {
    ctx.fillStyle = '#f8f4e9';
    ctx.fillRect(0, 0, w, h);
    // 花色球：白色底 + 中间彩色宽带
    const g = ctx.createLinearGradient(0, h * 0.3, 0, h * 0.7);
    g.addColorStop(0, baseCol);
    g.addColorStop(0.5, baseCol);
    g.addColorStop(1, baseCol);
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.3, w, h * 0.4);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, h * 0.3, w, h * 0.012);
    ctx.fillRect(0, h * 0.688, w, h * 0.012);
  } else {
    ctx.fillStyle = baseCol;
    ctx.fillRect(0, 0, w, h);
    if (id === 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let i = 0; i < 160; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }
  if (id > 0) {
    for (const u of [0.25, 0.75]) {
      const cx = u * w;
      const cy = h * 0.5;
      const nr = w * 0.062;
      ctx.beginPath();
      ctx.arc(cx, cy, nr * 1.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, nr, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf7';
      ctx.fill();
      ctx.fillStyle = '#121417';
      ctx.font = `900 ${Math.round(nr * 1.34)}px "Arial Black", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(id), cx, cy + nr * 0.08);
    }
  }
  const tex = canvasTex(c, { srgb: true });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

/* ---------------- 接触阴影 / 台面 AO ---------------- */
function makeShadowTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.78)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.46)');
  g.addColorStop(0.78, 'rgba(0,0,0,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}

function makeTableAOTexture() {
  const cw = 1024;
  const ch = 512;
  const c = makeCanvas(cw, ch);
  const ctx = c.getContext('2d');
  const sx = cw / W;
  const sy = ch / H;
  // 库边内侧的柔和阴影
  const edge = (x0, y0, x1, y1, gx0, gy0, gx1, gy1) => {
    const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, 'rgba(0,0,0,0.46)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  const band = Math.min(W, H) * 0.075 * sx;
  edge(0, 0, cw, band, 0, 0, 0, band); // 上
  edge(0, ch - band, cw, ch, 0, ch, 0, ch - band); // 下
  edge(0, 0, band, ch, 0, 0, band, 0); // 左
  edge(cw - band, 0, cw, ch, cw, 0, cw - band, 0); // 右
  // 袋口周围的柔和暗晕（洞内不画）
  for (const [px, py] of BL.POCKETS) {
    const x = (w2x(px) + HALF_W) * sx;
    const y = (w2z(py) + HALF_H) * sy;
    const r0 = POCKET_R * sx * 1.02;
    const r1 = r0 + 46;
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r1, 0, Math.PI * 2);
    ctx.fill();
    // 把洞内清空
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, r0 * 0.99, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

function roundedRectContour(target, hw, hh, r) {
  const rr = Math.min(r, hw, hh);
  target.moveTo(-hw + rr, -hh);
  target.lineTo(hw - rr, -hh);
  target.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  target.lineTo(hw, hh - rr);
  target.quadraticCurveTo(hw, hh, hw - rr, hh);
  target.lineTo(-hw + rr, hh);
  target.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  target.lineTo(-hw, -hh + rr);
  target.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return target;
}

function ringShape(hwOut, hhOut, rOut, hwIn, hhIn, rIn) {
  const sh = new THREE.Shape();
  roundedRectContour(sh, hwOut, hhOut, rOut);
  const hole = new THREE.Path();
  roundedRectContour(hole, hwIn, hhIn, rIn);
  sh.holes.push(hole);
  return sh;
}

export class Billiards3D {
  constructor(canvas, { onEvent } = {}) {
    this.canvas = canvas;
    this.onEvent = onEvent || (() => {});
    this.low = LOW_POWER;
    this.active = false;
    this.raf = 0;
    this.lastTs = 0;
    this.time = 0;
    this.balls = null;
    this.aimState = null;
    this.anim = null;
    this.camSide = 0;
    this.camPos = new THREE.Vector3(0, 14.5, 0);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.camPosTarget = this.camPos.clone();
    this.camLookTarget = new THREE.Vector3(0, 0, 0);
    this.raycaster = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._v = new THREE.Vector3();

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 1.6 : 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.environment = makeEnvTexture(this.low);
    this.ballShadowTex = makeShadowTexture();
    this.ballTex = {};

    // 俯视机位：相机在球桌正上方，屏幕上方 = 球桌远端
    this.camera = new THREE.PerspectiveCamera(30, 1.9, 0.1, 120);
    this.camera.up.set(0, 0, -1);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camDir = new THREE.Vector3(0, 1, 0);
    this.camTargetBase = new THREE.Vector3(0, 0, 0);
    this.camDist = 14;
    this.fitPts = [];
    {
      const bx = FX + 0.06;
      const bz = FZ + 0.06;
      for (const x of [-bx, 0, bx]) {
        for (const z of [-bz, 0, bz]) {
          for (const y of [0, 0.36]) this.fitPts.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    this.fitCamera(true);

    this.buildLights();
    this.buildTable();
    this.buildBalls();
    this.buildCueAndGuide();
    this.loop = this.loop.bind(this);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        if (this.active) this.resize();
      });
      this._ro.observe(canvas);
    }
  }

  /* ---------------- 灯光 ---------------- */
  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xd6efff, 0x06140f, 0.5));
    const key = new THREE.DirectionalLight(0xfff2dc, 1.55);
    key.position.set(2.6, 10, 3.4);
    key.castShadow = true;
    const sm = this.low ? 1024 : 2048;
    key.shadow.mapSize.set(sm, sm);
    key.shadow.camera.left = -7.5;
    key.shadow.camera.right = 7.5;
    key.shadow.camera.top = 5.2;
    key.shadow.camera.bottom = -5.2;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 3.2;
    this.scene.add(key);
    for (const x of [-3.4, 0, 3.4]) {
      const spot = new THREE.SpotLight(0xfff1d6, 58, 24, 0.72, 0.84, 1.55);
      spot.position.set(x, 8.6, 0.3);
      spot.target.position.set(x, 0, 0);
      this.scene.add(spot);
      this.scene.add(spot.target);
    }
    const rim = new THREE.PointLight(0x64ead6, 7, 22, 2);
    rim.position.set(-6, 3.6, -4);
    this.scene.add(rim);
    const warm = new THREE.PointLight(0xffb46a, 6, 20, 2);
    warm.position.set(6, 3.6, 4);
    this.scene.add(warm);
  }

  /* ---------------- 球桌 ---------------- */
  buildTable() {
    const g = new THREE.Group();
    this.scene.add(g);
    const pocketR = POCKET_R * 1.04;

    // ---- PBR 材质 ----
    this.tex = {
      wood: makeWoodMaps(),
      felt: makeFeltMaps(),
      leather: makeLeatherMaps()
    };
    const felt = this.tex.felt;
    const wood = this.tex.wood;
    const leather = this.tex.leather;

    const fmap = (t) => { const c2 = t.clone(); c2.needsUpdate = true; c2.repeat.set(0.42, 0.42); return c2; };
    const feltMap = fmap(felt.map);
    const feltRough = fmap(felt.roughnessMap);
    const feltNormal = fmap(felt.normalMap);
    const feltMat = new THREE.MeshPhysicalMaterial({
      map: feltMap,
      roughnessMap: feltRough,
      normalMap: feltNormal,
      normalScale: new THREE.Vector2(0.34, 0.34),
      roughness: 1,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0x9fe3c6),
      envMapIntensity: 0.32
    });

    const cushionMap = felt.map.clone();
    cushionMap.needsUpdate = true;
    cushionMap.repeat.set(0.6, 0.6);
    const cushionMat = new THREE.MeshPhysicalMaterial({
      map: cushionMap,
      roughnessMap: feltRough,
      normalMap: feltNormal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      color: 0xc8f5dc,
      roughness: 1,
      metalness: 0,
      sheen: 0.3,
      sheenRoughness: 0.85,
      envMapIntensity: 0.25
    });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x63bb95, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.2 });

    const wmap = (t) => { const c2 = t.clone(); c2.needsUpdate = true; c2.repeat.set(0.17, 0.17); return c2; };
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: wmap(wood.map),
      roughnessMap: wmap(wood.roughnessMap),
      normalMap: wmap(wood.normalMap),
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 1,
      metalness: 0.04,
      clearcoat: 0.38,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.62
    });
    const woodCapMat = new THREE.MeshPhysicalMaterial({
      map: wmap(wood.map),
      roughnessMap: wmap(wood.roughnessMap),
      normalMap: wmap(wood.normalMap),
      normalScale: new THREE.Vector2(0.4, 0.4),
      color: 0xfff0de,
      roughness: 1,
      metalness: 0.05,
      clearcoat: 0.58,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.78
    });
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xdcb15c, roughness: 0.22, metalness: 0.95, clearcoat: 0.4, envMapIntensity: 1.25 });
    const leatherMat = new THREE.MeshStandardMaterial({
      map: leather.map,
      roughnessMap: leather.roughnessMap,
      normalMap: leather.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 1,
      metalness: 0.22,
      envMapIntensity: 0.7
    });
    const pearlMat = new THREE.MeshPhysicalMaterial({ color: 0xfff4e0, roughness: 0.16, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.4 });
    const socketMat = new THREE.MeshStandardMaterial({ color: 0x1c0f08, roughness: 0.5, metalness: 0.3 });
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x010302 });
    const wellMat = new THREE.MeshStandardMaterial({ color: 0x0a100e, roughness: 0.88, metalness: 0.12, side: THREE.DoubleSide });
    const edgeMat = new THREE.MeshPhysicalMaterial({ map: wmap(wood.map), roughnessMap: wmap(wood.roughnessMap), color: 0x9a8e84, roughness: 1, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.6 });

    const addMesh = (mesh, cast = true, receive = true) => {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      g.add(mesh);
      return mesh;
    };
    const addBox = (mat, sx, sy, sz, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z);
      return addMesh(m);
    };
    const addRingMesh = (shape, mat, depth, yTop, bevel = 0, seg = 30) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        curveSegments: seg
      });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = yTop - depth - bevel;
      return addMesh(m);
    };

    // ---- 台呢：带 6 个真实圆孔的挤出板 ----
    const bedShape = new THREE.Shape();
    const bedHW = HALF_W + CUSHION_T + 0.24;
    const bedHH = HALF_H + CUSHION_T + 0.24;
    roundedRectContour(bedShape, bedHW, bedHH, 0.06);
    for (const [px, py] of BL.POCKETS) {
      const hole = new THREE.Path();
      hole.absarc(w2x(px), -w2z(py), pocketR, 0, Math.PI * 2, true);
      bedShape.holes.push(hole);
    }
    const bed = new THREE.Mesh(new THREE.ExtrudeGeometry(bedShape, { depth: 0.11, bevelEnabled: false, curveSegments: 36 }), feltMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = -0.11;
    bed.receiveShadow = true;
    g.add(bed);

    // 台面环境光遮蔽贴花（库边内阴影 + 袋口暗晕）
    const aoMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: makeTableAOTexture(), transparent: true, depthWrite: false, opacity: 0.95 })
    );
    aoMesh.rotation.x = -Math.PI / 2;
    aoMesh.position.y = 0.006;
    aoMesh.renderOrder = 1;
    g.add(aoMesh);

    // ---- 库边（6 段，袋口留缺）+ 鼻线高光 ----
    const gap = pocketR + 0.06;
    const cH = 0.19;
    const cT = 0.32;
    const cY = cH / 2;
    const cz = HALF_H + cT / 2;
    const cx = HALF_W + cT / 2;
    const segLen = HALF_W - 2 * gap;
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        const xC = sx * (HALF_W / 2);
        addBox(cushionMat, segLen, cH, cT, xC, cY, sz * cz);
        // 库边鼻线（朝向台面中央的圆润高光条）
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, segLen, 10), noseMat);
        nose.rotation.z = Math.PI / 2;
        nose.position.set(xC, cH - 0.018, sz * (HALF_H + 0.02));
        g.add(nose);
      }
    }
    for (const sx of [-1, 1]) {
      addBox(cushionMat, cT, cH, 2 * (HALF_H - gap), sx * cx, cY, 0);
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2 * (HALF_H - gap), 10), noseMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(sx * (HALF_W + 0.02), cH - 0.018, 0);
      g.add(nose);
    }

    // ---- 木质桌框（圆角外框 + 圆角内孔 + 倒角） ----
    const frame = addRingMesh(ringShape(FX, FZ, 0.46, HALF_W + CUSHION_T + 0.02, HALF_H + CUSHION_T + 0.02, 0.1), woodMat, 0.28, 0.3, 0.03, 28);

    // 桌框顶面凸起的木质压条（层次感）
    addRingMesh(ringShape(FX - 0.06, FZ - 0.06, 0.4, HALF_W + CUSHION_T + 0.09, HALF_H + CUSHION_T + 0.09, 0.08), woodCapMat, 0.024, 0.327, 0.012, 28);

    // 金色细嵌条（压条外圈）
    addRingMesh(ringShape(FX - 0.115, FZ - 0.115, 0.35, FX - 0.165, FZ - 0.165, 0.31), goldMat, 0.007, 0.344, 0.004, 28);

    // 外侧深色收边
    addRingMesh(ringShape(FX + 0.06, FZ + 0.06, 0.52, FX + 0.005, FZ + 0.005, 0.46), edgeMat, 0.16, 0.09, 0.012, 28);

    // 珍珠菱标（长边 6 颗 ×2，短边 3 颗 ×2，共 18 颗）
    const diamondGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.016, 4);
    const socketGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.01, 4);
    const addDiamond = (x, z) => {
      const sock = new THREE.Mesh(socketGeo, socketMat);
      sock.position.set(x, 0.341, z);
      g.add(sock);
      const dm = new THREE.Mesh(diamondGeo, pearlMat);
      dm.position.set(x, 0.347, z);
      g.add(dm);
    };
    const railCz = HALF_H + CUSHION_T + RAIL_W / 2;
    const railCx = HALF_W + CUSHION_T + RAIL_W / 2;
    for (const k of [1, 2, 3, 5, 6, 7]) {
      const x = (k / 8) * W - HALF_W;
      addDiamond(x, -railCz + 0.01);
      addDiamond(x, railCz - 0.01);
    }
    for (const z of [-HALF_H / 2, 0, HALF_H / 2]) {
      addDiamond(-railCx + 0.01, z);
      addDiamond(railCx - 0.01, z);
    }

    // ---- 袋口：真实圆洞 + 深井 + 皮革袋圈 + 黄铜细边 ----
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb98d42, roughness: 0.26, metalness: 0.9, envMapIntensity: 1.1 });
    for (const [px, py] of BL.POCKETS) {
      const x = w2x(px);
      const z = w2z(py);
      const well = new THREE.Mesh(new THREE.CylinderGeometry(pocketR * 1.02, pocketR * 0.88, 0.55, 40, 1, true), wellMat);
      well.position.set(x, -0.255, z);
      g.add(well);
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(pocketR * 1.1, 40), holeMat);
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.set(x, -0.52, z);
      g.add(bottom);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(pocketR * 0.98, pocketR + 0.135, 48),
        new THREE.MeshBasicMaterial({ color: 0x03100c, transparent: true, opacity: 0.5, depthWrite: false })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(x, 0.303, z);
      g.add(halo);
      const rim = new THREE.Mesh(new THREE.RingGeometry(pocketR * 0.94, pocketR + 0.09, 48), leatherMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(x, 0.318, z);
      g.add(rim);
      const line = new THREE.Mesh(new THREE.RingGeometry(pocketR * 0.91, pocketR * 0.965, 48), brassMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.323, z);
      g.add(line);
    }
  }

  /* ---------------- 16 颗球 + 接触阴影 ---------------- */
  buildBalls() {
    const seg = this.low ? 36 : 48;
    const geo = new THREE.SphereGeometry(R, seg, Math.round(seg * 0.66));
    this.ballMeshes = [];
    this.ballShadows = [];
    const shadowGeo = new THREE.CircleGeometry(R * 1.95, 28);
    const shadowMat = new THREE.MeshBasicMaterial({ map: this.ballShadowTex, color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false });
    for (let id = 0; id <= 15; id++) {
      const tex = makeBallTexture(id);
      this.ballTex[id] = tex;
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: id === 0 ? 0.2 : 0.17,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: id === 0 ? 0.08 : 0.055,
        envMapIntensity: 1.22,
        specularIntensity: 1.0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.visible = false;
      mesh.position.set(0, R, 0);
      this.scene.add(mesh);
      this.ballMeshes.push(mesh);
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(0, 0.009, 0);
      sh.visible = false;
      sh.renderOrder = 2;
      this.scene.add(sh);
      this.ballShadows.push(sh);
    }
  }

  /* ---------------- 球杆 / 瞄准辅助 ---------------- */
  buildCueAndGuide() {
    const cue = new THREE.Group();
    const shaftMat = new THREE.MeshPhysicalMaterial({ map: this.tex.wood.map.clone(), color: 0xffdba6, roughness: 0.3, metalness: 0.04, clearcoat: 0.62, clearcoatRoughness: 0.2, envMapIntensity: 0.9 });
    shaftMat.map.repeat.set(0.55, 0.35);
    shaftMat.map.needsUpdate = true;
    const buttMat = new THREE.MeshPhysicalMaterial({ color: 0x191310, roughness: 0.3, metalness: 0.18, clearcoat: 0.85, clearcoatRoughness: 0.16, envMapIntensity: 1.0 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0x103029, roughness: 0.7, metalness: 0.06 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe0b054, roughness: 0.22, metalness: 0.94, envMapIntensity: 1.2 });
    const ferruleMat = new THREE.MeshStandardMaterial({ color: 0xf5eedf, roughness: 0.35, metalness: 0.05 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x3d79bd, roughness: 0.92 });
    const makeSeg = (rTip, rButt, len, xCenter, mat) => {
      const g = new THREE.CylinderGeometry(rButt, rTip, len, 20);
      g.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(g, mat);
      m.position.x = xCenter;
      m.castShadow = true;
      cue.add(m);
      return m;
    };
    makeSeg(0.073, 0.036, 3.9, -1.95, shaftMat);
    makeSeg(0.037, 0.037, 0.14, -0.07, ferruleMat);
    makeSeg(0.037, 0.034, 0.06, 0.025, tipMat);
    makeSeg(0.05, 0.05, 0.05, -3.92, goldMat);
    makeSeg(0.092, 0.074, 1.45, -4.67, buttMat);
    makeSeg(0.097, 0.095, 0.1, -5.43, goldMat);
    makeSeg(0.101, 0.098, 0.72, -5.83, wrapMat);
    makeSeg(0.098, 0.088, 0.06, -6.2, goldMat);
    cue.position.set(0, R + 0.01, 0);
    cue.visible = false;
    this.cue = cue;
    this.scene.add(cue);

    const guideMat = new THREE.MeshBasicMaterial({ color: 0xfff6d2, transparent: true, opacity: 0.92, depthWrite: false });
    const objMat = new THREE.MeshBasicMaterial({ color: 0x8ff5d0, transparent: true, opacity: 0.88, depthWrite: false });
    this.guideLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.006, 0.036), guideMat);
    this.guideLine.visible = false;
    this.guideLine.renderOrder = 3;
    this.scene.add(this.guideLine);
    this.objLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.006, 0.032), objMat);
    this.objLine.visible = false;
    this.objLine.renderOrder = 3;
    this.scene.add(this.objLine);

    this.ghostBall = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 28, 18),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, transparent: true, opacity: 0.34, depthWrite: false, envMapIntensity: 0.8 })
    );
    this.ghostBall.visible = false;
    this.ghostBall.renderOrder = 4;
    this.scene.add(this.ghostBall);
    this.ghostRing = new THREE.Mesh(
      new THREE.RingGeometry(R * 0.86, R, 44),
      new THREE.MeshBasicMaterial({ color: 0xfff4c6, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
    );
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.visible = false;
    this.ghostRing.renderOrder = 4;
    this.ghostRing.position.y = 0.014;
    this.scene.add(this.ghostRing);

    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(R * 1.12, R * 1.34, 44),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false })
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.016;
    this.targetRing.visible = false;
    this.targetRing.renderOrder = 4;
    this.scene.add(this.targetRing);

    this.cueRing = new THREE.Mesh(
      new THREE.RingGeometry(R * 1.22, R * 1.48, 48),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
    );
    this.cueRing.rotation.x = -Math.PI / 2;
    this.cueRing.position.y = 0.016;
    this.cueRing.visible = false;
    this.cueRing.renderOrder = 4;
    this.scene.add(this.cueRing);
  }

  /* ---------------- 相机适配（俯视，整桌完整可见） ---------------- */
  fitCamera(snap = false) {
    const aspect = Number.isFinite(this.camera.aspect) && this.camera.aspect > 0 ? this.camera.aspect : 1.9;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const target = this.camTargetBase;
    const dir = this.camDir;
    const probe = this._v;
    const test = (dist) => {
      this.camera.position.copy(target).addScaledVector(dir, dist);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld(true);
      let mx = 0;
      let my = 0;
      for (const p of this.fitPts) {
        probe.copy(p).project(this.camera);
        if (Math.abs(probe.x) > mx) mx = Math.abs(probe.x);
        if (Math.abs(probe.y) > my) my = Math.abs(probe.y);
      }
      return { mx, my };
    };
    let lo = 5;
    let hi = 70;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      const { mx, my } = test(mid);
      if (mx <= 0.972 && my <= 0.94) hi = mid;
      else lo = mid;
    }
    this.camDist = hi;
    this.camPosTarget.copy(target).addScaledVector(dir, hi);
    this.camLookTarget.copy(target);
    if (snap) {
      this.camPos.copy(this.camPosTarget);
      this.camLook.copy(this.camLookTarget);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld(true);
  }

  setActive(on) {
    const next = !!on;
    if (this.active === next) return;
    this.active = next;
    if (next) {
      this.resize();
      this.lastTs = 0;
      this.raf = requestAnimationFrame(this.loop);
    } else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  resize() {
    const w = Math.max(200, this.canvas.clientWidth || 640);
    const h = Math.max(120, this.canvas.clientHeight || 340);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCamera(false);
  }

  setBalls(balls) {
    this.balls = cloneBalls(balls || []);
    if (!this.anim) this.syncMeshes(this.balls);
  }

  syncMeshes(balls) {
    for (const b of balls || []) {
      const mesh = this.ballMeshes[b.id];
      const sh = this.ballShadows[b.id];
      if (!mesh) continue;
      mesh.visible = !!b.active;
      if (b.active) mesh.position.set(w2x(b.x), R, w2z(b.y));
      if (sh) {
        sh.visible = !!b.active;
        if (b.active) sh.position.set(w2x(b.x), 0.009, w2z(b.y));
      }
    }
  }

  moveCueBall(px, py) {
    if (!this.balls) return;
    const cue = this.balls.find((b) => b.id === 0);
    if (!cue) return;
    cue.x = px;
    cue.y = py;
    cue.active = true;
    if (!this.anim) this.syncMeshes(this.balls);
  }

  setAim(state) {
    this.aimState = state || null;
  }

  setCameraSide(side, instant = false) {
    this.camSide = 0;
    this.fitCamera(!!instant);
  }

  // 屏幕坐标 → 台面物理坐标
  pickPhysics(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    this.raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this._plane, this._v);
    if (!hit) return null;
    return { x: hit.x / SCALE + BL.W / 2, y: hit.z / SCALE + BL.H / 2 };
  }

  playShot(fromBalls, lastShot, { onEvent, onDone } = {}) {
    const sim = simulateShot(fromBalls, lastShot.shot, { recordFrames: true });
    this.balls = cloneBalls(fromBalls);
    this.syncMeshes(this.balls);
    const frames = sim.frames.length ? sim.frames : [fromBalls.flatMap((b) => [b.x, b.y])];
    const prev = fromBalls.map((b) => [b.x, b.y]);
    this.anim = {
      seq: lastShot.seq,
      frames,
      events: sim.events || [],
      result: sim,
      i: 0,
      elapsed: 0,
      eventIdx: 0,
      prev,
      hidden: new Set(),
      onEvent: onEvent || (() => {}),
      onDone: onDone || (() => {})
    };
  }

  /* ---------------- 瞄准辅助线 ---------------- */
  updateGuide(aim) {
    const show = !!aim && aim.showGuide !== false && !aim.placing;
    const cueBall = this.balls ? this.balls.find((b) => b.id === 0 && b.active) : null;
    if (!show || !cueBall) {
      this.guideLine.visible = false;
      this.objLine.visible = false;
      this.ghostBall.visible = false;
      this.ghostRing.visible = false;
      this.targetRing.visible = false;
      return;
    }
    const a = aim.angle;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const cx = cueBall.x;
    const cy = cueBall.y;
    let hitT = Infinity;
    let hitBall = null;
    for (const b of this.balls) {
      if (!b.active || b.id === 0) continue;
      const ox = b.x - cx;
      const oy = b.y - cy;
      const t = ox * dx + oy * dy;
      if (t <= 0.5) continue;
      const px = ox - t * dx;
      const py = oy - t * dy;
      const perp = Math.hypot(px, py);
      const sumR = BL.R * 2;
      if (perp > sumR) continue;
      const back = Math.sqrt(Math.max(0, sumR * sumR - perp * perp));
      const tt = t - back;
      if (tt > 0 && tt < hitT) {
        hitT = tt;
        hitBall = b;
      }
    }
    const edgeT = [];
    if (dx > 1e-4) edgeT.push((BL.W - BL.R - cx) / dx);
    if (dx < -1e-4) edgeT.push((BL.R - cx) / dx);
    if (dy > 1e-4) edgeT.push((BL.H - BL.R - cy) / dy);
    if (dy < -1e-4) edgeT.push((BL.R - cy) / dy);
    const wallT = Math.min(...edgeT.filter((v) => v > 0));
    const ruler = (mesh, x1, y1, x2, y2, minLen = 0.01) => {
      const ax = w2x(x1);
      const az = w2z(y1);
      const bx = w2x(x2);
      const bz = w2z(y2);
      const len = Math.hypot(bx - ax, bz - az);
      if (len < minLen) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mesh.position.set((ax + bx) / 2, 0.018, (az + bz) / 2);
      mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
      mesh.scale.set(len, 1, 1);
    };
    if (hitBall && hitT < wallT) {
      const gx = cx + dx * hitT;
      const gy = cy + dy * hitT;
      ruler(this.guideLine, cx + dx * (BL.R + 0.6), cy + dy * (BL.R + 0.6), gx, gy);
      this.ghostBall.visible = true;
      this.ghostBall.position.set(w2x(gx), R, w2z(gy));
      this.ghostRing.visible = true;
      this.ghostRing.position.x = w2x(gx);
      this.ghostRing.position.z = w2z(gy);
      const odx = hitBall.x - gx;
      const ody = hitBall.y - gy;
      const oLen = Math.hypot(odx, ody) || 1;
      const ux = odx / oLen;
      const uy = ody / oLen;
      const oe = [];
      if (ux > 1e-4) oe.push((BL.W - BL.R - hitBall.x) / ux);
      if (ux < -1e-4) oe.push((BL.R - hitBall.x) / ux);
      if (uy > 1e-4) oe.push((BL.H - BL.R - hitBall.y) / uy);
      if (uy < -1e-4) oe.push((BL.R - hitBall.y) / uy);
      const ow = Math.min(...oe.filter((v) => v > 0));
      const oT = Math.min(ow, 42);
      if (oT > 1.5) ruler(this.objLine, hitBall.x, hitBall.y, hitBall.x + ux * oT, hitBall.y + uy * oT);
      else this.objLine.visible = false;
      this.targetRing.visible = true;
      this.targetRing.position.x = w2x(hitBall.x);
      this.targetRing.position.z = w2z(hitBall.y);
    } else {
      const len = Math.max(0, wallT ?? 0);
      ruler(this.guideLine, cx + dx * (BL.R + 0.6), cy + dy * (BL.R + 0.6), cx + dx * len, cy + dy * len);
      this.objLine.visible = false;
      this.ghostBall.visible = false;
      this.ghostRing.visible = false;
      this.targetRing.visible = false;
    }
  }

  /* ---------------- 主循环 ---------------- */
  loop(ts) {
    if (!this.active) {
      this.raf = 0;
      return;
    }
    const dt = this.lastTs ? Math.min(0.05, (ts - this.lastTs) / 1000) : 0.016;
    this.lastTs = ts;
    this.time += dt;

    if (this.anim) {
      const an = this.anim;
      an.elapsed += dt;
      const lastIdx = an.frames.length - 1;
      let targetIdx = Math.min(lastIdx, Math.floor(an.elapsed / BL.FRAME_DT));
      if (targetIdx < an.i) targetIdx = an.i;
      const result = an.result;
      const inactiveFinal = new Set(result.balls.filter((b) => !b.active).map((b) => b.id));
      for (let fi = an.i + 1; fi <= targetIdx; fi++) {
        const fr = an.frames[fi];
        if (!fr) continue;
        for (let id = 0; id <= 15; id++) {
          const mesh = this.ballMeshes[id];
          const sh = this.ballShadows[id];
          if (!mesh || !mesh.visible) continue;
          const nx = fr[id * 2];
          const ny = fr[id * 2 + 1];
          const px = an.prev[id][0];
          const py = an.prev[id][1];
          if (inactiveFinal.has(id) && !an.hidden.has(id)) {
            for (const [qx, qy] of BL.POCKETS) {
              if (Math.hypot(nx - qx, ny - qy) < 2.15) {
                an.hidden.add(id);
                mesh.visible = false;
                if (sh) sh.visible = false;
                break;
              }
            }
          }
          if (!mesh.visible) {
            an.prev[id][0] = nx;
            an.prev[id][1] = ny;
            continue;
          }
          mesh.position.set(w2x(nx), R, w2z(ny));
          if (sh) sh.position.set(w2x(nx), 0.009, w2z(ny));
          const ddx = nx - px;
          const ddy = ny - py;
          const distW = Math.hypot(ddx, ddy) * SCALE;
          if (distW > 1e-5) {
            const vz = ddy * SCALE;
            const vx = ddx * SCALE;
            const axis = new THREE.Vector3(vz, 0, -vx).normalize();
            mesh.rotateOnWorldAxis(axis, distW / R);
          }
          an.prev[id][0] = nx;
          an.prev[id][1] = ny;
        }
        while (an.eventIdx < an.events.length && an.events[an.eventIdx].f <= fi) {
          const ev = an.events[an.eventIdx++];
          an.onEvent(ev);
        }
      }
      an.i = targetIdx;
      const totalDur = (lastIdx + 1) * BL.FRAME_DT + 0.06;
      if (an.elapsed >= totalDur) {
        this.syncMeshes(result.balls);
        this.balls = cloneBalls(result.balls);
        for (const id of inactiveFinal) {
          this.ballMeshes[id].visible = false;
          if (this.ballShadows[id]) this.ballShadows[id].visible = false;
        }
        this.anim = null;
        an.onDone(result);
      }
    }

    const aim = this.aimState;
    const cueBall = this.balls && !this.anim ? this.balls.find((b) => b.id === 0 && b.active) : null;
    if (cueBall) {
      const showRing = !!aim && aim.yourTurn !== false && !aim.placing;
      this.cueRing.visible = showRing;
      if (showRing) {
        const pulse = 1 + Math.sin(this.time * 3.4) * 0.05;
        this.cueRing.position.x = w2x(cueBall.x);
        this.cueRing.position.z = w2z(cueBall.y);
        this.cueRing.scale.set(pulse, pulse, 1);
        this.cueRing.material.opacity = 0.55 + 0.3 * (0.5 + 0.5 * Math.sin(this.time * 3.4));
      }
      if (aim && aim.showCue && !aim.placing) {
        const ang = aim.angle;
        const gap = aim.charging ? 0.26 + aim.power * 1.18 : 0.3;
        this.cue.visible = true;
        this.cue.position.set(w2x(cueBall.x) - Math.cos(ang) * gap, R + 0.01, w2z(cueBall.y) - Math.sin(ang) * gap);
        this.cue.rotation.y = -ang;
        this.updateGuide(aim);
      } else {
        this.cue.visible = false;
        this.updateGuide(null);
      }
    } else {
      this.cue.visible = false;
      this.cueRing.visible = false;
      this.updateGuide(null);
    }

    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
}
