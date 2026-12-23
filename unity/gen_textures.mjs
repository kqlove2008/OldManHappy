// 用无头 Chrome 的 Canvas 2D 生成 Unity 台球资源贴图（PNG）到 Unity Resources 与 public 目录。
// 用法: node unity/gen_textures.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');

const outUnity = path.resolve('unity/GameClient/Assets/Resources/Tex/billiards');
const outPublic = path.resolve('public/unity/Tex');
fs.mkdirSync(outUnity, { recursive: true });
fs.mkdirSync(outPublic, { recursive: true });

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-chrome-'));
const dbgPort = 17700 + Math.floor(Math.random() * 300);
const proc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank'
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 100; i++) {
  try { const r = await fetch(`http://127.0.0.1:${dbgPort}/json/list`); targets = await r.json(); if (targets.length) break; } catch {}
  await sleep(100);
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });

const cdpSend = (() => {
  let id = 1;
  const pending = new Map();
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
  });
  return (method, params = {}) => new Promise((resolve, reject) => { const i = id++; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
})();
await cdpSend('Page.enable');
await cdpSend('Runtime.enable');

const pageScript = String.raw`
(() => {
  // ====================== 通用工具 ======================
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rr = (ctx, x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  function hash2(x, y) { const n = Math.sin(x * 127.1 + y * 311.7 + 13.37) * 43758.5453; return n - Math.floor(n); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct = 4) { let s = 0, amp = 0.5, f = 1; for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f); f *= 2.02; amp *= 0.5; } return s; }

  // ====================== 球桌贴图 ======================
  const TW = 2048, TH = 1216;
  const tbl = mk(TW, TH);
  const ctx = tbl.getContext('2d');
  // 世界坐标 → 画布：outer half (±6.05, ±3.55) 映射到画布中心，像素/世界单位
  const S = 163; // px per world unit
  const CX = TW / 2, CY = TH / 2;
  const X = (wx) => CX + wx * S;
  const Y = (wz) => CY + wz * S;
  const FX = 5.9, FZ = 3.4, CUSH = 0.3, HW = 5, HH = 2.5;
  const POCKETS = [[-5, -2.5], [0, -2.5], [5, -2.5], [-5, 2.5], [0, 2.5], [5, 2.5]];
  const pocketR = 0.348;

  // 桌面投影
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.62)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  rr(ctx, X(-FX - 0.06), Y(-FZ - 0.06), (FX + 0.06) * 2 * S, (FZ + 0.06) * 2 * S, 0.5 * S);
  ctx.fillStyle = '#1b0d07';
  ctx.fill();
  ctx.restore();

  // 外圈深色包边
  rr(ctx, X(-FX - 0.06), Y(-FZ - 0.06), (FX + 0.06) * 2 * S, (FZ + 0.06) * 2 * S, 0.5 * S);
  const edgeG = ctx.createLinearGradient(0, Y(-FZ - 0.06), 0, Y(FZ + 0.06));
  edgeG.addColorStop(0, '#3a2012');
  edgeG.addColorStop(1, '#1d0f08');
  ctx.fillStyle = edgeG;
  ctx.fill();

  // 木质桌框（程序化红木纹理）
  const woodC = mk(1024, 512);
  const wctx = woodC.getContext('2d');
  {
    const img = wctx.createImageData(1024, 512);
    const d = img.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 1024; x++) {
        const u = x / 1024;
        const flow = fbm(u * 2.2 + 3.1, v * 3.4, 3) * 0.55 + fbm(u * 5.1 + 1.2, v * 6.3, 2) * 0.45;
        const g = fbm(u * 3.6 + flow * 1.8, v * 24 + flow * 3.6, 4);
        const rings = 0.5 + 0.5 * Math.sin((v * 8 + flow * 2.6 + g * 1.8) * Math.PI * 2);
        const streak = vnoise(u * 180, v * 6 + flow * 2);
        const t = Math.max(0, Math.min(1, 0.34 + (g - 0.5) * 0.78 + (rings - 0.5) * 0.26 + (streak - 0.5) * 0.14));
        let r, gg, b;
        if (t < 0.5) { const k = t * 2; r = 40 + (98 - 40) * k; gg = 14 + (38 - 14) * k; b = 8 + (20 - 8) * k; }
        else { const k = (t - 0.5) * 2; r = 98 + (158 - 98) * k; gg = 38 + (82 - 38) * k; b = 20 + (46 - 20) * k; }
        const i = (y * 1024 + x) * 4;
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
      }
    }
    wctx.putImageData(img, 0, 0);
  }
  const woodPat = ctx.createPattern(woodC, 'repeat');
  ctx.save();
  rr(ctx, X(-FX), Y(-FZ), FX * 2 * S, FZ * 2 * S, 0.44 * S);
  ctx.clip();
  ctx.fillStyle = woodPat;
  ctx.fillRect(X(-FX), Y(-FZ), FX * 2 * S, FZ * 2 * S);
  // 木框受光与边缘立体感
  const wg = ctx.createLinearGradient(X(-FX), Y(-FZ), X(FX), Y(FZ));
  wg.addColorStop(0, 'rgba(255,235,200,0.20)');
  wg.addColorStop(0.35, 'rgba(255,225,180,0.02)');
  wg.addColorStop(0.7, 'rgba(0,0,0,0.06)');
  wg.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = wg;
  ctx.fillRect(X(-FX), Y(-FZ), FX * 2 * S, FZ * 2 * S);
  // 内缘与外缘高光细线
  ctx.strokeStyle = 'rgba(255,226,170,0.35)';
  ctx.lineWidth = 2;
  rr(ctx, X(-FX) + 2, Y(-FZ) + 2, FX * 2 * S - 4, FZ * 2 * S - 4, 0.43 * S);
  ctx.stroke();
  ctx.restore();

  // 压条凸起层次
  rr(ctx, X(-FX + 0.07), Y(-FZ + 0.07), (FX - 0.07) * 2 * S, (FZ - 0.07) * 2 * S, 0.38 * S);
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,160,0.16)';
  ctx.lineWidth = 2;
  rr(ctx, X(-FX + 0.095), Y(-FZ + 0.095), (FX - 0.095) * 2 * S, (FZ - 0.095) * 2 * S, 0.36 * S);
  ctx.stroke();

  // 金色嵌条
  ctx.strokeStyle = 'rgba(236,196,110,0.9)';
  ctx.lineWidth = 3.5 * 1.4;
  rr(ctx, X(-FX + 0.15), Y(-FZ + 0.15), (FX - 0.15) * 2 * S, (FZ - 0.15) * 2 * S, 0.32 * S);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.5)';
  ctx.lineWidth = 1.4;
  rr(ctx, X(-FX + 0.15), Y(-FZ + 0.15), (FX - 0.15) * 2 * S, (FZ - 0.15) * 2 * S, 0.32 * S);
  ctx.stroke();

  // 18 颗珍珠菱标
  const railCz = HH + CUSH + 0.3, railCx = HW + CUSH + 0.3;
  const diamond = (wx, wz) => {
    const x = X(wx), y = Y(wz), a = 0.082 * S, b = 0.118 * S;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -b * 1.1); ctx.lineTo(a * 1.1, 0); ctx.lineTo(0, b * 1.1); ctx.lineTo(-a * 1.1, 0); ctx.closePath();
    ctx.fillStyle = 'rgba(20,10,5,0.72)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -b); ctx.lineTo(a, 0); ctx.lineTo(0, b); ctx.lineTo(-a, 0); ctx.closePath();
    const g = ctx.createLinearGradient(-a, -b, a, b);
    g.addColorStop(0, '#fffdf2'); g.addColorStop(0.5, '#f2e4c6'); g.addColorStop(1, '#b9a37e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  };
  for (const k of [1, 2, 3, 5, 6, 7]) {
    const wx = (k / 8) * 10 - 5;
    diamond(wx, -railCz + 0.01);
    diamond(wx, railCz - 0.01);
  }
  for (const wz of [-1.25, 0, 1.25]) { diamond(-railCx + 0.01, wz); diamond(railCx - 0.01, wz); }

  // 库边 + 台呢区域（圆角矩形内部）
  const innerPad = CUSH + 0.02; // 内孔半宽 5.32 × 2.82
  ctx.save();
  rr(ctx, X(-(HW + innerPad)), Y(-(HH + innerPad)), (HW + innerPad) * 2 * S, (HH + innerPad) * 2 * S, 0.1 * S);
  ctx.clip();

  // 袋口/库边下面先铺木质桌框：袋口缺口处露出木框，袋口圆孔真正半嵌进桌框与库边
  ctx.fillStyle = woodPat;
  ctx.fillRect(X(-6), Y(-4), 12 * S, 8 * S);

  // 台呢只铺击球区（±5 × ±2.5），库边与外圈由库边段与木框组成
  const feltC = mk(512, 512);
  const fctx = feltC.getContext('2d');
  {
    const img = fctx.createImageData(512, 512);
    const d = img.data;
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 512; x++) {
        const soft = fbm(x / 512 * 5, y / 512 * 5, 3);
        const fiber = hash2(x * 1.7, y * 2.3);
        const f2 = vnoise(x * 0.8, y * 2.1);
        const k = (soft - 0.5) * 0.45 + (fiber - 0.5) * 0.3 + (f2 - 0.5) * 0.25;
        const i = (y * 512 + x) * 4;
        d[i] = Math.max(0, Math.min(255, 14 + k * 12));
        d[i + 1] = Math.max(0, Math.min(255, 122 + k * 20));
        d[i + 2] = Math.max(0, Math.min(255, 83 + k * 16));
        d[i + 3] = 255;
      }
    }
    fctx.putImageData(img, 0, 0);
  }
  const feltPat = ctx.createPattern(feltC, 'repeat');
  ctx.save();
  rr(ctx, X(-HW), Y(-HH), HW * 2 * S, HH * 2 * S, 0.06 * S);
  ctx.clip();
  ctx.fillStyle = feltPat;
  ctx.fillRect(X(-HW), Y(-HH), HW * 2 * S, HH * 2 * S);
  // 台呢聚光效果：中心较亮、四角较暗
  const rg = ctx.createRadialGradient(X(0), Y(0), 10, X(0), Y(0), 5.8 * S);
  rg.addColorStop(0, 'rgba(120,255,205,0.14)');
  rg.addColorStop(0.55, 'rgba(80,230,180,0.03)');
  rg.addColorStop(1, 'rgba(0,20,14,0.05)');
  ctx.fillStyle = rg;
  ctx.fillRect(X(-HW), Y(-HH), HW * 2 * S, HH * 2 * S);
  ctx.restore();

  // 木框伸入袋口缺口处的内阴影，让袋口看起来是切进桌框的
  const notchShade = (wx, wz) => {
    const x = X(wx), y = Y(wz);
    const g = ctx.createRadialGradient(x, y, (pocketR + 0.21) * S, x, y, (pocketR + 0.85) * S);
    g.addColorStop(0, 'rgba(0,0,0,0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(-6), Y(-4), 12 * S, 8 * S);
    ctx.clip();
    // 只画在木框/库边区域（用 evenodd 挖掉击球区）
    ctx.beginPath();
    ctx.rect(X(-6), Y(-4), 12 * S, 8 * S);
    rr(ctx, X(-HW), Y(-HH), HW * 2 * S, HH * 2 * S, 0.06 * S);
    ctx.clip('evenodd');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, (pocketR + 0.64) * S, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  // 库边（6 段，袋口处断开；库边下面仍是木框，露出袋口缺口）
  const gap = pocketR + 0.205;
  const drawCushion = (x0, z0, x1, z1) => {
    const px = X(x0), py = Y(z0), pw = (x1 - x0) * S, ph = (z1 - z0) * S;
    const g = ctx.createLinearGradient(px, py, px, py + ph);
    g.addColorStop(0, '#1a855f');
    g.addColorStop(0.5, '#157a57');
    g.addColorStop(1, '#11704f');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);
    // 织物纹理叠加
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = feltPat;
    ctx.fillRect(px, py, pw, ph);
    ctx.restore();
  };
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const xa = sx === -1 ? -(HW - gap) : gap;
      const xb = sx === -1 ? -gap : (HW - gap);
      const za = sz === -1 ? -(HH + CUSH) : HH;
      const zb = sz === -1 ? -HH : (HH + CUSH);
      drawCushion(xa, za, xb, zb);
    }
  }
  for (const sx of [-1, 1]) {
    const xa = sx === -1 ? -(HW + CUSH) : HW;
    const xb = sx === -1 ? -HW : (HW + CUSH);
    drawCushion(xa, -(HH - gap), xb, HH - gap);
  }
  for (const [wx, wz] of POCKETS) notchShade(wx, wz);

  // 库边鼻线（内缘高光与阴影）
  const noseLine = (xa, za, xb, zb, horiz) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(150,240,200,0.62)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(X(xa), Y(za));
    ctx.lineTo(X(xb), Y(zb));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,30,20,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(X(xa), Y(za) - (horiz ? 4 : 0));
    ctx.lineTo(X(xb), Y(zb) - (horiz ? 4 : 0));
    ctx.stroke();
    ctx.restore();
  };
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const xa = sx === -1 ? -(HW - gap) : gap;
      const xb = sx === -1 ? -gap : (HW - gap);
      noseLine(xa, sz * HH, xb, sz * HH, true);
    }
  }
  for (const sx of [-1, 1]) {
    noseLine(sx * HW, -(HH - gap), sx * HW, HH - gap, false);
  }

  // 库边在台呢上的柔和阴影（AO）
  const aoBand = 0.2 * S;
  const mkEdgeGrad = (x0, y0, x1, y1, horiz) => {
    const g = horiz ? ctx.createLinearGradient(0, y0, 0, y1) : ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.22)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    return g;
  };
  // 上库边下缘
  ctx.fillStyle = mkEdgeGrad(0, Y(-HH), 0, Y(-HH) + aoBand, true);
  ctx.fillRect(X(-HW), Y(-HH), HW * 2 * S, aoBand);
  // 下库边上缘
  ctx.save(); ctx.translate(0, Y(HH)); ctx.scale(1, -1);
  ctx.fillStyle = mkEdgeGrad(0, 0, 0, aoBand, true);
  ctx.fillRect(X(-HW), 0, HW * 2 * S, aoBand);
  ctx.restore();
  // 左库边右缘
  ctx.fillStyle = mkEdgeGrad(X(-HW), 0, X(-HW) + aoBand, 0, false);
  ctx.fillRect(X(-HW), Y(-HH), aoBand, HH * 2 * S);
  // 右库边左缘
  ctx.save(); ctx.translate(X(HW), 0); ctx.scale(-1, 1);
  ctx.fillStyle = mkEdgeGrad(0, 0, aoBand, 0, false);
  ctx.fillRect(0, Y(-HH), aoBand, HH * 2 * S);
  ctx.restore();

  // 袋口：圆心落在库边/台呢边界线上，大皮革袋圈一半嵌进木质桌框（形成真实的半嵌入袋口）
  const RIM_OUT = pocketR + 0.22;
  for (const [wx, wz] of POCKETS) {
    const x = X(wx), y = Y(wz);
    const rHole = pocketR * S;
    const rIn = rHole + 2;
    const rLeather = RIM_OUT * S;
    // 关键：袋口只画在库边/桌框一侧，以库边鼻线（中袋为 z=±2.5 红线，角袋为两条鼻线外角）为边界。
    // 中袋是半圆切口；角袋是贴着台呢角的四分之三圆切口，不再把整圆压在台呢上。
    ctx.save();
    ctx.beginPath();
    if (Math.abs(wx) < 1) {
      if (wz < 0) ctx.rect(0, 0, TW, Y(-HH));
      else ctx.rect(0, Y(HH), TW, TH - Y(HH));
    } else {
      if (wx < 0) ctx.rect(0, 0, X(-HW), TH);
      else ctx.rect(X(HW), 0, TW - X(HW), TH);
      if (wz < 0) ctx.rect(0, 0, TW, Y(-HH));
      else ctx.rect(0, Y(HH), TW, TH - Y(HH));
    }
    ctx.clip();
    // 袋口周围的暗晕（落在台呢与木框上）
    const halo = ctx.createRadialGradient(x, y, rLeather * 0.95, x, y, rLeather * 1.42);
    halo.addColorStop(0, 'rgba(0,8,6,0.62)');
    halo.addColorStop(0.55, 'rgba(0,8,6,0.24)');
    halo.addColorStop(1, 'rgba(0,8,6,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, rLeather * 1.42, 0, Math.PI * 2); ctx.fill();
    // 袋口在木框/库边上切出来的凹陷投影
    ctx.beginPath();
    ctx.arc(x, y, rLeather + 4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 7;
    ctx.stroke();
    // 皮革袋圈
    ctx.beginPath();
    ctx.arc(x, y, rLeather, 0, Math.PI * 2);
    ctx.arc(x, y, rIn, 0, Math.PI * 2, true);
    ctx.fillStyle = '#22130c';
    ctx.fill('evenodd');
    // 皮革纹理斑点
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, rLeather, 0, Math.PI * 2); ctx.arc(x, y, rIn, 0, Math.PI * 2, true); ctx.clip('evenodd');
    for (let i = 0; i < 780; i++) {
      const a = Math.random() * Math.PI * 2, rr2 = rIn + Math.random() * (rLeather - rIn);
      const px = x + Math.cos(a) * rr2, py = y + Math.sin(a) * rr2;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(96,60,40,0.35)' : 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.arc(px, py, 1.2 + Math.random() * 2.4, 0, Math.PI * 2); ctx.fill();
    }
    // 皮革高光与阴影（左上受光）
    const rg = ctx.createLinearGradient(x - rLeather, y - rLeather, x + rLeather, y + rLeather);
    rg.addColorStop(0, 'rgba(255,225,180,0.28)');
    rg.addColorStop(0.42, 'rgba(255,225,180,0.03)');
    rg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - rLeather, y - rLeather, rLeather * 2, rLeather * 2);
    ctx.restore();
    // 皮革外缘高光细线
    ctx.beginPath();
    ctx.arc(x, y, rLeather - 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,214,160,0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 黑洞（带井壁渐变）
    const hole = ctx.createRadialGradient(x, y, rHole * 0.08, x, y, rHole);
    hole.addColorStop(0, '#000000');
    hole.addColorStop(0.7, '#020605');
    hole.addColorStop(0.92, '#081310');
    hole.addColorStop(1, '#15241f');
    ctx.beginPath();
    ctx.arc(x, y, rHole, 0, Math.PI * 2);
    ctx.fillStyle = hole;
    ctx.fill();
    // 黄铜细圈（贴着洞口）
    ctx.beginPath();
    ctx.arc(x, y, rHole + 3, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(210,164,82,0.9)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, rHole + 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,238,196,0.28)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // 洞内上方柔和阴影（模拟深井）
    const well = ctx.createRadialGradient(x + rHole * 0.2, y + rHole * 0.24, rHole * 0.1, x, y, rHole * 0.95);
    well.addColorStop(0, 'rgba(0,0,0,0)');
    well.addColorStop(0.65, 'rgba(0,0,0,0.38)');
    well.addColorStop(1, 'rgba(0,0,0,0.86)');
    ctx.fillStyle = well;
    ctx.beginPath(); ctx.arc(x, y, rHole * 0.99, 0, Math.PI * 2); ctx.fill();
    // 沿红线（袋口直径边）压一条细暗边，让半圆切口边界清晰
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1.6;
    if (Math.abs(wx) < 1) {
      const yy = wz < 0 ? Y(-HH) : Y(HH);
      ctx.beginPath(); ctx.moveTo(x - rLeather, yy); ctx.lineTo(x + rLeather, yy); ctx.stroke();
    } else {
      const xx = wx < 0 ? X(-HW) : X(HW);
      const yy = wz < 0 ? Y(-HH) : Y(HH);
      ctx.beginPath();
      ctx.moveTo(xx, y - rLeather); ctx.lineTo(xx, yy);
      ctx.lineTo(x + (wx < 0 ? -rLeather : rLeather), yy);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore(); // 内区 clip

  // 内区边缘高光/阴影（木框内缘倒角）
  ctx.save();
  rr(ctx, X(-(HW + innerPad)), Y(-(HH + innerPad)), (HW + innerPad) * 2 * S, (HH + innerPad) * 2 * S, 0.1 * S);
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,228,180,0.18)';
  ctx.lineWidth = 2;
  rr(ctx, X(-(HW + innerPad)) - 4, Y(-(HH + innerPad)) - 4, (HW + innerPad) * 2 * S + 8, (HH + innerPad) * 2 * S + 8, 0.11 * S);
  ctx.stroke();
  ctx.restore();

  // ====================== 球贴图（equirect） ======================
  const BALL_HEX = {
    1: '#f4be19', 2: '#1f57d6', 3: '#d92b2b', 4: '#7a2fc2', 5: '#ef6f16',
    6: '#128a4c', 7: '#7c1f24', 8: '#101215',
    9: '#f4be19', 10: '#1f57d6', 11: '#d92b2b', 12: '#7a2fc2', 13: '#ef6f16',
    14: '#128a4c', 15: '#7c1f24'
  };
  const makeBall = (id) => {
    const W = 512, H = 256;
    const c = mk(W, H), x = c.getContext('2d');
    const stripe = id >= 9 && id <= 15;
    const base = id === 0 ? '#f8f3e8' : BALL_HEX[id];
    if (id === 0) {
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fffdf7'); g.addColorStop(0.55, '#f6f0e2'); g.addColorStop(1, '#e8dfcb');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (const [u, v] of [[0.25, 0.42], [0.75, 0.58], [0.5, 0.5]]) {
        x.beginPath(); x.arc(u * W, v * H, W * 0.011, 0, Math.PI * 2);
        x.fillStyle = 'rgba(196,52,40,0.85)'; x.fill();
      }
    } else if (stripe) {
      x.fillStyle = '#f8f4e9'; x.fillRect(0, 0, W, H);
      x.fillStyle = base; x.fillRect(0, H * 0.3, W, H * 0.4);
      x.fillStyle = 'rgba(0,0,0,0.1)'; x.fillRect(0, H * 0.3, W, 3); x.fillRect(0, H * 0.7 - 3, W, 3);
    } else {
      x.fillStyle = base; x.fillRect(0, 0, W, H);
    }
    if (id > 0) {
      for (const u of [0.25, 0.75]) {
        const cx = u * W, cy = H * 0.5, nr = W * 0.062;
        x.beginPath(); x.arc(cx, cy, nr * 1.16, 0, Math.PI * 2); x.fillStyle = 'rgba(0,0,0,0.18)'; x.fill();
        x.beginPath(); x.arc(cx, cy, nr, 0, Math.PI * 2); x.fillStyle = '#fffdf7'; x.fill();
        x.fillStyle = '#121417';
        x.font = '900 ' + Math.round(nr * 1.36) + 'px "Arial Black", Arial, sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(String(id), cx, cy + nr * 0.08);
      }
    }
    return c.toDataURL('image/png');
  };

  // ====================== 通用小贴图 ======================
  const shadowC = mk(128, 128);
  {
    const x = shadowC.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.42)');
    g.addColorStop(0.8, 'rgba(0,0,0,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  const ringC = mk(256, 256);
  {
    const x = ringC.getContext('2d');
    x.strokeStyle = 'rgba(255,240,200,1)';
    x.lineWidth = 10;
    x.beginPath(); x.arc(128, 128, 108, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.5)';
    x.lineWidth = 3;
    x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.stroke();
  }
  const whiteC = mk(8, 8);
  { const x = whiteC.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 8, 8); }


  // ====================== 斗兽棋贴图 ======================
  const DSC = 125, DSL = 74.5, DST = 62.5, DSW = 1024, DSH = 1250;
  const dsC = mk(DSW, DSH);
  {
    const x = dsC.getContext('2d');
    // 背景/木框
    const bg = x.createLinearGradient(0, 0, DSW, DSH);
    bg.addColorStop(0, '#0d3040'); bg.addColorStop(0.5, '#081f2c'); bg.addColorStop(1, '#04121b');
    x.fillStyle = bg; x.fillRect(0, 0, DSW, DSH);
    // 外框木质
    x.save();
    rr(x, 14, 14, DSW - 28, DSH - 28, 44);
    x.clip();
    x.fillStyle = woodPat; x.fillRect(0, 0, DSW, DSH);
    const wshade = x.createLinearGradient(0, 0, DSW, DSH);
    wshade.addColorStop(0, 'rgba(255,235,200,0.16)'); wshade.addColorStop(0.5, 'rgba(0,0,0,0.08)'); wshade.addColorStop(1, 'rgba(0,0,0,0.42)');
    x.fillStyle = wshade; x.fillRect(0, 0, DSW, DSH);
    x.restore();
    x.strokeStyle = 'rgba(236,196,110,0.85)'; x.lineWidth = 4;
    rr(x, 14, 14, DSW - 28, DSH - 28, 44); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 3;
    rr(x, 36, 36, DSW - 72, DSH - 72, 30); x.stroke();
    // 内板
    const inX = DSL - 14, inY = DST - 14, inW = DSC * 7 + 28, inH = DSC * 9 + 28;
    x.save();
    rr(x, inX, inY, inW, inH, 26);
    x.fillStyle = '#0a2a33'; x.fill();
    x.clip();
    const landGrad = x.createLinearGradient(0, DST, 0, DST + DSC * 9);
    landGrad.addColorStop(0, '#1a5d58'); landGrad.addColorStop(0.5, '#154f4c'); landGrad.addColorStop(1, '#123f42');
    const isWater = (r, c) => r >= 3 && r <= 5 && (c === 1 || c === 2 || c === 4 || c === 5);
    const cellType = (r, c) => {
      if (r === 0 && c === 3) return 'bden';
      if (r === 8 && c === 3) return 'rden';
      if ((r === 0 && (c === 2 || c === 4)) || (r === 1 && c === 3)) return 'btrap';
      if ((r === 8 && (c === 2 || c === 4)) || (r === 7 && c === 3)) return 'rtrap';
      if (isWater(r, c)) return 'water';
      return 'land';
    };
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 7; c++) {
        const cx = DSL + c * DSC, cy = DST + r * DSC;
        const px = cx + 5, py = cy + 5, pw = DSC - 10;
        const type = cellType(r, c);
        let g = x.createLinearGradient(px, py, px + pw, py + pw);
        if (type === 'water') { g.addColorStop(0, '#4bb6ea'); g.addColorStop(0.55, '#237fc4'); g.addColorStop(1, '#12508f'); }
        else if (type === 'btrap') { g.addColorStop(0, '#3d63a8'); g.addColorStop(1, '#1e376c'); }
        else if (type === 'rtrap') { g.addColorStop(0, '#b24a42'); g.addColorStop(1, '#742121'); }
        else if (type === 'bden') { g.addColorStop(0, '#204a86'); g.addColorStop(1, '#0c2046'); }
        else if (type === 'rden') { g.addColorStop(0, '#a32626'); g.addColorStop(1, '#5c0e10'); }
        else { g.addColorStop(0, '#237263'); g.addColorStop(0.55, '#1a5d54'); g.addColorStop(1, '#144a46'); }
        rr(x, px, py, pw, pw, 16);
        x.fillStyle = g; x.fill();
        x.strokeStyle = 'rgba(255,225,160,0.35)'; x.lineWidth = 2.5; x.stroke();
        if (type === 'water') {
          x.save(); rr(x, px, py, pw, pw, 16); x.clip();
          x.strokeStyle = 'rgba(255,255,255,0.3)'; x.lineWidth = 3;
          for (let k = 0; k < 3; k++) {
            const yy = py + 28 + k * 34;
            x.beginPath(); x.moveTo(px + 8, yy);
            x.bezierCurveTo(px + 34, yy - 12, px + 58, yy + 12, px + pw - 8, yy);
            x.stroke();
          }
          x.restore();
        } else if (type === 'btrap' || type === 'rtrap') {
          x.save(); rr(x, px, py, pw, pw, 16); x.clip();
          x.strokeStyle = type === 'btrap' ? 'rgba(160,200,255,0.25)' : 'rgba(255,180,160,0.25)';
          x.lineWidth = 7;
          for (let k = -pw; k < pw; k += 26) { x.beginPath(); x.moveTo(px + k, py); x.lineTo(px + k + pw, py + pw); x.stroke(); }
          x.restore();
          x.fillStyle = type === 'btrap' ? 'rgba(215,235,255,0.92)' : 'rgba(255,228,214,0.92)';
          x.font = '900 38px "Microsoft YaHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText('陷', px + pw / 2, py + pw / 2 + 2);
        } else if (type === 'bden' || type === 'rden') {
          const ccx = px + pw / 2, ccy = py + pw / 2;
          x.beginPath(); x.arc(ccx, ccy, 46, 0, Math.PI * 2);
          x.fillStyle = 'rgba(0,0,0,0.35)'; x.fill();
          x.beginPath(); x.arc(ccx, ccy, 42, 0, Math.PI * 2);
          x.strokeStyle = 'rgba(255,214,120,0.92)'; x.lineWidth = 6; x.stroke();
          x.beginPath(); x.arc(ccx, ccy, 31, 0, Math.PI * 2);
          x.strokeStyle = 'rgba(255,238,190,0.45)'; x.lineWidth = 2; x.stroke();
          x.fillStyle = 'rgba(255,236,186,0.95)';
          x.font = '900 40px "Microsoft YaHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText('穴', ccx, ccy + 2);
        }
      }
    }
    // 棋盘中央“楚河汉界”暗纹分隔（在 r=3..5 水区中线）
    x.strokeStyle = 'rgba(255,225,160,0.16)'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(DSL, DST + 4 * DSC); x.lineTo(DSL + 7 * DSC, DST + 4 * DSC); x.stroke();
    x.restore();
  }

  // 斗兽棋棋子：红方 p0 / 蓝方 p1
  const DS_CHARS = ['鼠', '猫', '狗', '狼', '豹', '虎', '狮', '象'];
  const makeDsPiece = (side, rank) => {
    const c = mk(160, 160), x = c.getContext('2d');
    const cx = 80, cy = 80, r = 66;
    x.save();
    x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 12; x.shadowOffsetY = 5;
    x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2);
    const g = x.createRadialGradient(cx - 22, cy - 26, 8, cx, cy, r + 4);
    if (side === 0) { g.addColorStop(0, '#ff9d8a'); g.addColorStop(0.45, '#e8503c'); g.addColorStop(1, '#8e1c16'); }
    else { g.addColorStop(0, '#9cc6ff'); g.addColorStop(0.45, '#3c7df0'); g.addColorStop(1, '#143a94'); }
    x.fillStyle = g; x.fill();
    x.restore();
    x.beginPath(); x.arc(cx, cy, r - 4, 0, Math.PI * 2);
    x.strokeStyle = 'rgba(255,240,210,0.92)'; x.lineWidth = 5; x.stroke();
    x.beginPath(); x.arc(cx, cy, r - 12, 0, Math.PI * 2);
    x.strokeStyle = 'rgba(255,255,255,0.28)'; x.lineWidth = 2; x.stroke();
    // 高光
    x.beginPath(); x.ellipse(cx - 22, cy - 30, 24, 15, -0.55, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,0.34)'; x.fill();
    // 汉字
    x.font = '900 86px "Microsoft YaHei","PingFang SC",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 7; x.strokeStyle = 'rgba(20,12,10,0.55)'; x.strokeText(DS_CHARS[rank - 1], cx, cy + 4);
    x.fillStyle = '#fffaf0'; x.fillText(DS_CHARS[rank - 1], cx, cy + 4);
    return c.toDataURL('image/png');
  };

  // ====================== 跳棋贴图 ======================
  const CHK_ROW_COUNTS = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1];
  const CHK_SQRT3 = Math.sqrt(3);
  const chkArmOf = (row, xx) => {
    if (row <= 3) return 3;
    if (row >= 13) return 0;
    if (row === 4 && xx >= 6) return 2;
    if (row === 5 && xx >= 7) return 2;
    if (row === 6 && xx >= 8) return 2;
    if (row === 7 && xx >= 9) return 2;
    if (row === 12 && xx >= 6) return 1;
    if (row === 11 && xx >= 7) return 1;
    if (row === 10 && xx >= 8) return 1;
    if (row === 9 && xx >= 9) return 1;
    if (row === 4 && xx <= -6) return 4;
    if (row === 5 && xx <= -7) return 4;
    if (row === 6 && xx <= -8) return 4;
    if (row === 7 && xx <= -9) return 4;
    if (row === 12 && xx <= -6) return 5;
    if (row === 11 && xx <= -7) return 5;
    if (row === 10 && xx <= -8) return 5;
    if (row === 9 && xx <= -9) return 5;
    return -1;
  };
  const CHK_COLORS = ['#f05a4a', '#4c8df7', '#ffc340', '#a78bfa', '#ff8a3d', '#37d6c4'];
  const chkHoles = [];
  for (let row = 0; row < CHK_ROW_COUNTS.length; row++) {
    const n = CHK_ROW_COUNTS[row];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 2, y = row * CHK_SQRT3;
      chkHoles.push({ id: chkHoles.length, x, y, cx: 280 + x * 19.2, cy: 24 + y * 19.2, arm: chkArmOf(row, x) });
    }
  }
  const ckC = mk(1120, 1160);
  {
    const x = ckC.getContext('2d');
    x.scale(2, 2);
    const bg = x.createRadialGradient(280, 230, 30, 280, 290, 420);
    bg.addColorStop(0, '#14495a'); bg.addColorStop(0.55, '#0b2c3c'); bg.addColorStop(1, '#05141f');
    x.fillStyle = bg; x.fillRect(0, 0, 560, 580);
    rr(x, 8, 8, 544, 564, 30);
    x.strokeStyle = 'rgba(255,209,102,0.55)'; x.lineWidth = 2.4; x.stroke();
    rr(x, 18, 18, 524, 544, 22);
    x.strokeStyle = 'rgba(145,183,255,0.2)'; x.lineWidth = 1.5; x.stroke();
    // 星形连线
    x.lineWidth = 1.2; x.strokeStyle = 'rgba(160,220,255,0.13)';
    for (let i = 0; i < chkHoles.length; i++) {
      const a = chkHoles[i];
      for (let j = i + 1; j < chkHoles.length; j++) {
        const b = chkHoles[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (Math.abs(d - 2) < 0.04) { x.beginPath(); x.moveTo(a.cx, a.cy); x.lineTo(b.cx, b.cy); x.stroke(); }
      }
    }
    // 星角底色
    for (const h of chkHoles) {
      if (h.arm < 0) continue;
      const col = CHK_COLORS[h.arm];
      x.beginPath(); x.arc(h.cx, h.cy, 26, 0, Math.PI * 2);
      x.fillStyle = col + '24'; x.fill();
    }
    // 洞位
    for (const h of chkHoles) {
      const col = h.arm >= 0 ? CHK_COLORS[h.arm] : '#ffd166';
      x.beginPath(); x.arc(h.cx, h.cy, 18, 0, Math.PI * 2);
      x.fillStyle = 'rgba(2,14,22,0.42)'; x.fill();
      x.beginPath(); x.arc(h.cx, h.cy, 13.2, 0, Math.PI * 2);
      const hg = x.createRadialGradient(h.cx - 3, h.cy - 4, 1, h.cx, h.cy, 14);
      hg.addColorStop(0, '#062230'); hg.addColorStop(1, '#010a10');
      x.fillStyle = hg; x.fill();
      x.strokeStyle = col; x.globalAlpha = h.arm >= 0 ? 0.75 : 0.5; x.lineWidth = 2;
      x.stroke(); x.globalAlpha = 1;
    }
  }


  // ====================== 斗地主卡牌 / 牌桌贴图 ======================
  const DDZ_W = 256, DDZ_H = 358;
  const DDZ_SUITS = ['♠', '♥', '♣', '♦'];
  const DDZ_RANKS = { 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
  const makeDdzCard = (id) => {
    const c = mk(DDZ_W, DDZ_H), x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, DDZ_W, DDZ_H);
    bg.addColorStop(0, '#fffefa'); bg.addColorStop(0.55, '#fbf7ec'); bg.addColorStop(1, '#ece3cf');
    x.fillStyle = bg; x.fillRect(0, 0, DDZ_W, DDZ_H);
    rr(x, 5, 5, DDZ_W - 10, DDZ_H - 10, 18);
    x.strokeStyle = 'rgba(42,32,12,0.34)'; x.lineWidth = 3; x.stroke();
    for (let i = 0; i < 700; i++) {
      x.fillStyle = Math.random() > 0.5 ? 'rgba(120,100,60,0.04)' : 'rgba(255,255,255,0.05)';
      x.fillRect(Math.random() * DDZ_W, Math.random() * DDZ_H, 1, 1);
    }
    rr(x, 13, 13, DDZ_W - 26, DDZ_H - 26, 13);
    x.strokeStyle = 'rgba(190,158,88,0.25)'; x.lineWidth = 1.5; x.stroke();
    const rank = id < 52 ? 3 + Math.floor(id / 4) : (id === 52 ? 16 : 17);
    const suit = id < 52 ? DDZ_SUITS[id % 4] : '';
    const red = rank === 17 || suit === '♥' || suit === '♦';
    const color = red ? '#d23a30' : '#1c1c20';
    x.fillStyle = color;
    const fontStack = '"Segoe UI Symbol","Microsoft YaHei","PingFang SC",sans-serif';
    if (rank >= 16) {
      const label = rank === 17 ? '大王' : '小王';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '900 58px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(label[0], 44, 66);
      x.fillText(label[1], 44, 126);
      x.save();
      x.translate(DDZ_W / 2 + 12, DDZ_H / 2 + 10);
      x.rotate(-Math.PI / 2);
      x.globalAlpha = 0.18;
      x.font = '900 76px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText('JOKER', 0, 0);
      x.restore();
      x.save();
      x.translate(DDZ_W - 42, DDZ_H - 70);
      x.rotate(Math.PI);
      x.font = '900 54px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(label[0], 0, 0);
      x.fillText(label[1], 0, 58);
      x.restore();
      // 中央王冠
      x.save();
      x.translate(DDZ_W / 2, DDZ_H * 0.42);
      x.globalAlpha = 0.3;
      x.font = '900 96px "Microsoft YaHei","PingFang SC",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = color;
      x.fillText('王', 0, 0);
      x.restore();
    } else {
      const label = DDZ_RANKS[rank];
      x.textAlign = 'left'; x.textBaseline = 'top';
      x.font = '900 54px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(label, 20, 16);
      x.font = '54px ' + fontStack;
      x.fillText(suit, 22, 76);
      x.save();
      x.translate(DDZ_W - 18, DDZ_H - 16);
      x.rotate(Math.PI);
      x.font = '900 48px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(label, 0, 0);
      x.font = '48px ' + fontStack;
      x.fillText(suit, 2, 56);
      x.restore();
      // 中央大花色
      x.save();
      x.globalAlpha = 0.16;
      x.fillStyle = color;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '180px ' + fontStack;
      x.fillText(suit, DDZ_W / 2, DDZ_H * 0.55);
      x.restore();
      // 中央小角标（对子/大牌更好认）
      x.save();
      x.globalAlpha = 0.85;
      x.fillStyle = color;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '900 62px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(label, DDZ_W / 2, DDZ_H * 0.56);
      x.restore();
    }
    return c.toDataURL('image/png');
  };
  const makeDdzBack = () => {
    const c = mk(DDZ_W, DDZ_H), x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, DDZ_W, DDZ_H);
    bg.addColorStop(0, '#b7352c'); bg.addColorStop(0.55, '#8e241d'); bg.addColorStop(1, '#67110d');
    x.fillStyle = bg; x.fillRect(0, 0, DDZ_W, DDZ_H);
    rr(x, 8, 8, DDZ_W - 16, DDZ_H - 16, 16);
    x.strokeStyle = 'rgba(255,232,180,0.72)'; x.lineWidth = 5; x.stroke();
    rr(x, 18, 18, DDZ_W - 36, DDZ_H - 36, 12);
    x.strokeStyle = 'rgba(255,232,180,0.25)'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = 'rgba(255,232,180,0.12)'; x.lineWidth = 2;
    for (let i = -DDZ_H; i < DDZ_W + DDZ_H; i += 24) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i + DDZ_H, DDZ_H); x.stroke();
    }
    x.fillStyle = 'rgba(255,235,186,0.9)';
    x.font = '900 96px "Microsoft YaHei","PingFang SC",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('斗', DDZ_W / 2, DDZ_H / 2 + 4);
    return c.toDataURL('image/png');
  };
  const makeDdzGlow = () => {
    const w = 300, h = 420, c = mk(w, h), x = c.getContext('2d');
    x.shadowColor = 'rgba(255,214,110,0.95)'; x.shadowBlur = 26;
    rr(x, 24, 24, w - 48, h - 48, 26);
    x.fillStyle = 'rgba(255,220,120,0.20)'; x.fill();
    x.lineWidth = 12; x.strokeStyle = 'rgba(255,226,140,0.95)'; x.stroke();
    x.shadowBlur = 0;
    rr(x, 26, 26, w - 52, h - 52, 24);
    x.lineWidth = 4; x.strokeStyle = 'rgba(255,248,210,0.95)'; x.stroke();
    return c.toDataURL('image/png');
  };
  const DDZ_THEMES = [
    { hi: '#1fa882', mid: '#0d6a55', lo: '#07473a', floor: ['#0b4350', '#062638', '#020c16'], ring: '#f2cf7a', line: 'rgba(255,224,150,0.10)', glow: 'rgba(255,220,140,0.20)' },
    { hi: '#3b2178', mid: '#1a0f33', lo: '#0b051a', floor: ['#160b2b', '#0a0618', '#03020a'], ring: '#22d3ee', line: 'rgba(120,90,255,0.16)', glow: 'rgba(60,230,255,0.16)' },
    { hi: '#aa273d', mid: '#6b1320', lo: '#380810', floor: ['#3a0a12', '#1c0408', '#070102'], ring: '#f0c060', line: 'rgba(255,205,130,0.12)', glow: 'rgba(255,190,100,0.18)' }
  ];
  const makeDdzFelt = (th) => {
    const S = 768, c = mk(S, S), x = c.getContext('2d');
    const cc = S / 2, R = S / 2 * 0.948;
    x.save();
    x.beginPath(); x.arc(cc, cc, R, 0, Math.PI * 2); x.clip();
    const g = x.createRadialGradient(cc, cc * 0.86, 20, cc, cc, R);
    g.addColorStop(0, th.hi); g.addColorStop(0.55, th.mid); g.addColorStop(1, th.lo);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    // 中心柔光
    const gl = x.createRadialGradient(cc, cc, 10, cc, cc, R * 0.72);
    gl.addColorStop(0, th.glow); gl.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gl; x.fillRect(0, 0, S, S);
    // 绒面纤维噪点
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 9000; i++) {
      const px = rnd() * S, py = rnd() * S;
      x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.045)';
      x.fillRect(px, py, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // 暗纹圆环和花饰
    x.strokeStyle = th.line; x.lineWidth = 3;
    for (const r of [0.28, 0.46, 0.62, 0.74]) { x.beginPath(); x.arc(cc, cc, R * r, 0, Math.PI * 2); x.stroke(); }
    x.save();
    x.translate(cc, cc);
    x.strokeStyle = th.line; x.lineWidth = 2.5;
    for (let i = 0; i < 24; i++) {
      x.rotate(Math.PI / 12);
      x.beginPath(); x.moveTo(R * 0.62, 0); x.lineTo(R * 0.72, 0); x.stroke();
    }
    for (let i = 0; i < 4; i++) {
      x.rotate(Math.PI / 2);
      x.save(); x.translate(0, -R * 0.38);
      x.font = '900 66px "Segoe UI Symbol","Microsoft YaHei",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = th.line; x.fillText(DDZ_SUITS[i], 0, 0);
      x.restore();
    }
    x.restore();
    // 中间大“斗”字暗纹
    x.save();
    x.globalAlpha = 0.07; x.fillStyle = '#ffffff';
    x.font = '900 210px "Microsoft YaHei","PingFang SC",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('斗', cc, cc + 12);
    x.restore();
    // 金色内圈
    x.beginPath(); x.arc(cc, cc, R * 0.972, 0, Math.PI * 2);
    x.strokeStyle = th.ring; x.lineWidth = 5; x.globalAlpha = 0.65; x.stroke(); x.globalAlpha = 1;
    x.restore();
    return c.toDataURL('image/png');
  };
  const makeDdzArena = (th) => {
    const S = 512, c = mk(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(S * 0.5, S * 0.42, 20, S * 0.5, S * 0.5, S * 0.72);
    g.addColorStop(0, th.floor[0]); g.addColorStop(0.55, th.floor[1]); g.addColorStop(1, th.floor[2]);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    // 顶部暖色光晕
    const top = x.createRadialGradient(S * 0.5, 0, 10, S * 0.5, 0, S * 0.62);
    top.addColorStop(0, 'rgba(255,230,180,0.18)'); top.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = top; x.fillRect(0, 0, S, S);
    // 光斑
    let seed = 21;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 70; i++) {
      const px = rnd() * S, py = rnd() * S * 0.75, r = 2 + rnd() * 10;
      const q = x.createRadialGradient(px, py, 0, px, py, r);
      q.addColorStop(0, 'rgba(255,224,160,0.16)'); q.addColorStop(1, 'rgba(255,224,160,0)');
      x.fillStyle = q; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    return c.toDataURL('image/png');
  };
  const ddzCards = [];
  for (let i = 0; i < 54; i++) ddzCards.push(makeDdzCard(i));
  const ddzBack = makeDdzBack();
  const ddzGlow = makeDdzGlow();
  const ddzFelts = DDZ_THEMES.map(makeDdzFelt);
  const ddzArenas = DDZ_THEMES.map(makeDdzArena);


  // ====================== 拱猪牌桌 / 牌背 ======================
  const gzFeltC = mk(1024, 640);
  {
    const x = gzFeltC.getContext('2d');
    const cx = 512, cy = 320, rx = 486, ry = 294;
    x.save();
    x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.clip();
    const g = x.createRadialGradient(cx, cy * 0.86, 24, cx, cy, rx);
    g.addColorStop(0, '#31b392'); g.addColorStop(0.45, '#128064'); g.addColorStop(0.8, '#0a4b49'); g.addColorStop(1, '#052a33');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    const glow = x.createRadialGradient(cx, cy, 10, cx, cy, rx * 0.72);
    glow.addColorStop(0, 'rgba(255,236,180,0.18)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = glow; x.fillRect(0, 0, 1024, 640);
    let seed = 31; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 11000; i++) {
      x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.026)' : 'rgba(0,0,0,0.045)';
      x.fillRect(rnd() * 1024, rnd() * 640, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    // 桌布椭圆暗纹圈 + 金色内圈
    x.strokeStyle = 'rgba(255,224,150,0.11)'; x.lineWidth = 3;
    for (const k of [0.78, 0.62, 0.42, 0.25]) { x.beginPath(); x.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = 'rgba(255,222,150,0.58)'; x.lineWidth = 5;
    x.beginPath(); x.ellipse(cx, cy, rx - 14, ry - 14, 0, 0, Math.PI * 2); x.stroke();
    // 花色暗纹
    const suits = ['♠', '♥', '♣', '♦'];
    x.save(); x.translate(cx, cy);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const sx = Math.cos(a) * rx * 0.53, sy = Math.sin(a) * ry * 0.53;
      x.save(); x.translate(sx, sy); x.globalAlpha = 0.10;
      x.fillStyle = i % 2 ? '#ffd9d0' : '#fff6d8';
      x.font = '900 50px "Segoe UI Symbol","Microsoft YaHei",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(suits[i % 4], 0, 0);
      x.restore();
    }
    x.restore();
    // 中央“猪”字暗纹（被网页信息层部分遮挡也没关系）
    x.save(); x.globalAlpha = 0.085; x.fillStyle = '#ffffff';
    x.font = '900 210px "Microsoft YaHei","PingFang SC",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('猪', cx, cy + 10);
    x.restore();
    x.restore();
    // 外沿描边
    x.beginPath(); x.ellipse(cx, cy, rx - 2, ry - 2, 0, 0, Math.PI * 2);
    x.strokeStyle = 'rgba(255,230,170,0.55)'; x.lineWidth = 4; x.stroke();
  }
  const gzBackC = mk(256, 358);
  {
    const x = gzBackC.getContext('2d');
    const W = 256, H = 358;
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1d7a68'); g.addColorStop(0.55, '#0e4b4c'); g.addColorStop(1, '#062830');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    rr(x, 8, 8, W - 16, H - 16, 16);
    x.strokeStyle = 'rgba(255,224,150,0.78)'; x.lineWidth = 5; x.stroke();
    rr(x, 18, 18, W - 36, H - 36, 12);
    x.strokeStyle = 'rgba(255,224,150,0.26)'; x.lineWidth = 2; x.stroke();
    x.strokeStyle = 'rgba(255,224,150,0.12)'; x.lineWidth = 2;
    for (let i = -H; i < W + H; i += 24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); }
    x.fillStyle = 'rgba(255,232,170,0.92)';
    x.font = '900 112px "Microsoft YaHei","PingFang SC",sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('猪', W / 2, H / 2 + 4);
  }


  // ====================== 飞行棋棋盘贴图 ======================
  // ====================== 飞行棋棋盘贴图（经典十字跑道 / 四角机场） ======================
  const shadeHex = (hex, f) => { const h = hex.replace('#',''); const n = parseInt(h,16); const a = (c) => Math.max(0, Math.min(255, Math.round(c + (f < 0 ? c * f : (255 - c) * f)))); return '#' + ((1 << 24) | (a((n >> 16) & 255) << 16) | (a((n >> 8) & 255) << 8) | a(n & 255)).toString(16).slice(1); };
  const fxC = mk(1024, 1024);
  {
    const x = fxC.getContext('2d');
    const CS = 64; // 16x16 格
    const FXC = ['#e9564a', '#f4b93f', '#3f7fe6', '#25b9a8'];
    const fxStarts = [0, 13, 26, 39];
    const fxLoop = [[2,7],[3,7],[4,7],[5,7],[6,7],[7,6],[7,5],[7,4],[7,3],[7,2],[7,1],[8,1],[9,1],[9,2],[9,3],[9,4],[9,5],[9,6],[10,7],[11,7],[12,7],[13,7],[14,7],[15,7],[15,8],[15,9],[14,9],[13,9],[12,9],[11,9],[10,9],[9,10],[9,11],[9,12],[9,13],[9,14],[9,15],[8,15],[7,15],[7,14],[7,13],[7,12],[7,11],[7,10],[6,9],[5,9],[4,9],[3,9],[2,9],[1,9],[1,8],[1,7]];
    const fxHome = [
      [[2,8],[3,8],[4,8],[5,8],[6,8],[7,8]],
      [[8,2],[8,3],[8,4],[8,5],[8,6],[8,7]],
      [[14,8],[13,8],[12,8],[11,8],[10,8],[9,8]],
      [[8,14],[8,13],[8,12],[8,11],[8,10],[8,9]]
    ];
    const cxy = (gx, gy) => [(gx + 0.5) * CS, (gy + 0.5) * CS];
    const rounded = (rx, ry, rw, rh, rr) => { x.beginPath(); x.roundRect(rx, ry, rw, rh, rr); };
    let seed = 77; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    // 天空底色
    const bg = x.createLinearGradient(0, 0, 1024, 1024);
    bg.addColorStop(0, '#1b4a86'); bg.addColorStop(0.5, '#0f2d5c'); bg.addColorStop(1, '#07162f');
    x.fillStyle = bg; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 150; i++) {
      const px = rnd() * 1024, py = rnd() * 1024, r = 0.6 + rnd() * 2.2;
      x.fillStyle = rnd() > 0.8 ? 'rgba(255,225,155,0.5)' : 'rgba(170,220,255,0.22)';
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // 外框
    rounded(8, 8, 1008, 1008, 44);
    x.fillStyle = 'rgba(6,18,38,0.55)'; x.fill();
    x.strokeStyle = 'rgba(255,221,142,0.8)'; x.lineWidth = 8; x.stroke();
    rounded(22, 22, 980, 980, 34);
    x.strokeStyle = 'rgba(140,205,255,0.25)'; x.lineWidth = 3; x.stroke();
    // 十字跑道底衬
    rounded(6.2 * CS, 0.25 * CS, 3.6 * CS, 15.5 * CS, 36);
    x.fillStyle = 'rgba(4,17,37,0.5)'; x.fill();
    rounded(0.25 * CS, 6.2 * CS, 15.5 * CS, 3.6 * CS, 36);
    x.fillStyle = 'rgba(4,17,37,0.5)'; x.fill();
    // 四角机场
    const baseOrigins = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const slotPos = [[1.8, 1.8], [4.2, 1.8], [1.8, 4.2], [4.2, 4.2]];
    for (let seat = 0; seat < 4; seat++) {
      const [bx, by] = baseOrigins[seat];
      const px = bx * CS + 8, py = by * CS + 8, pw = 6 * CS - 16;
      const hg = x.createLinearGradient(px, py, px + pw, py + pw);
      hg.addColorStop(0, FXC[seat]); hg.addColorStop(0.55, shadeHex(FXC[seat], -0.16)); hg.addColorStop(1, 'rgba(4,16,34,0.92)');
      rounded(px, py, pw, pw, 34);
      x.save(); x.shadowColor = 'rgba(0,0,0,0.45)'; x.shadowBlur = 14; x.shadowOffsetY = 7; x.fillStyle = hg; x.fill(); x.restore();
      x.strokeStyle = 'rgba(255,255,255,0.65)'; x.lineWidth = 5; x.stroke();
      rounded(px + 16, py + 16, pw - 32, pw - 32, 22);
      x.strokeStyle = 'rgba(255,255,255,0.26)'; x.lineWidth = 2.5; x.stroke();
      for (const [sx, sy] of slotPos) {
        const cx = (bx + sx) * CS, cy = (by + sy) * CS;
        x.beginPath(); x.arc(cx, cy, CS * 0.62, 0, Math.PI * 2);
        x.fillStyle = 'rgba(3,13,28,0.5)'; x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 3; x.stroke();
        x.beginPath(); x.arc(cx, cy, CS * 0.46, 0, Math.PI * 2);
        x.strokeStyle = 'rgba(255,255,255,0.2)'; x.lineWidth = 2; x.stroke();
      }
      x.fillStyle = 'rgba(255,255,255,0.94)';
      x.font = '900 28px "Microsoft YaHei","PingFang SC",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(['红方机场', '黄方机场', '蓝方机场', '绿方机场'][seat], (bx + 3) * CS, (by + 3) * CS + 2);
      x.font = '700 15px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillStyle = 'rgba(255,255,255,0.65)';
      x.fillText('AIRPORT', (bx + 3) * CS, (by + 3) * CS + 24);
    }
    // 飞行航线虚线（相对进度 16 → 28）
    for (let seat = 0; seat < 4; seat++) {
      const a = fxLoop[(fxStarts[seat] + 16) % 52], b = fxLoop[(fxStarts[seat] + 28) % 52];
      const [ax, ay] = cxy(a[0], a[1]), [bx, by] = cxy(b[0], b[1]);
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const nx = -(by - ay), ny = bx - ax; const nl = Math.hypot(nx, ny) || 1;
      const bump = seat % 2 === 0 ? 54 : -54;
      const cx = mx + nx / nl * bump, cy = my + ny / nl * bump;
      x.save(); x.setLineDash([11, 11]); x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = FXC[seat] + '88';
      x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo(cx, cy, bx, by); x.stroke();
      x.setLineDash([]);
      const ang = Math.atan2(by - cy, bx - cx);
      x.fillStyle = FXC[seat] + 'dd';
      x.beginPath(); x.moveTo(bx, by); x.lineTo(bx - Math.cos(ang - 0.5) * 22, by - Math.sin(ang - 0.5) * 22); x.lineTo(bx - Math.cos(ang + 0.5) * 22, by - Math.sin(ang + 0.5) * 22); x.closePath(); x.fill();
      x.restore();
    }
    // 中央终点区（四色三角汇聚）
    x.save();
    rounded(6.05 * CS, 6.05 * CS, 3.9 * CS, 3.9 * CS, 26);
    x.fillStyle = '#081a36'; x.fill();
    x.strokeStyle = 'rgba(255,221,142,0.58)'; x.lineWidth = 4; x.stroke();
    x.beginPath(); rounded(6.05 * CS, 6.05 * CS, 3.9 * CS, 3.9 * CS, 26); x.clip();
    const cx0 = 6 * CS, cy0 = 6 * CS, cs = 4 * CS, cxm = 8 * CS, cym = 8 * CS;
    x.fillStyle = FXC[0]; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0, cy0 + cs); x.lineTo(cxm, cym); x.closePath(); x.fill();
    x.fillStyle = FXC[1]; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + cs, cy0); x.lineTo(cxm, cym); x.closePath(); x.fill();
    x.fillStyle = FXC[2]; x.beginPath(); x.moveTo(cx0 + cs, cy0); x.lineTo(cx0 + cs, cy0 + cs); x.lineTo(cxm, cym); x.closePath(); x.fill();
    x.fillStyle = FXC[3]; x.beginPath(); x.moveTo(cx0, cy0 + cs); x.lineTo(cx0 + cs, cy0 + cs); x.lineTo(cxm, cym); x.closePath(); x.fill();
    x.restore();
    // 终点跑道（前 5 格）
    for (let seat = 0; seat < 4; seat++) {
      for (let i = 0; i < 5; i++) {
        const [gx, gy] = fxHome[seat][i];
        const px = gx * CS + 6, py = gy * CS + 6, pw = CS - 12;
        rounded(px, py, pw, pw, 13);
        const hg = x.createLinearGradient(px, py, px + pw, py + pw);
        hg.addColorStop(0, '#fff'); hg.addColorStop(0.22, FXC[seat]); hg.addColorStop(1, shadeHex(FXC[seat], -0.32));
        x.fillStyle = hg; x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.72)'; x.lineWidth = 3; x.stroke();
        x.fillStyle = 'rgba(255,255,255,0.82)';
        x.beginPath(); x.arc((gx + 0.5) * CS, (gy + 0.5) * CS, CS * 0.165, 0, Math.PI * 2); x.fill();
      }
      // 最后一格（紧邻中心）加星标
      const [lx, ly] = fxHome[seat][5];
      const [px, py] = cxy(lx, ly);
      x.beginPath(); x.arc(px, py, CS * 0.42, 0, Math.PI * 2);
      x.fillStyle = 'rgba(7,22,46,0.85)'; x.fill();
      x.strokeStyle = '#ffe08a'; x.lineWidth = 4; x.stroke();
      x.fillStyle = '#ffe08a'; x.font = '900 30px "Segoe UI Symbol",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('★', px, py + 2);
    }
    // 中心终点徽章
    x.beginPath(); x.arc(cxm, cym, CS * 0.78, 0, Math.PI * 2);
    x.fillStyle = 'rgba(5,18,38,0.94)'; x.fill();
    x.strokeStyle = '#ffe08a'; x.lineWidth = 4.5; x.stroke();
    x.fillStyle = '#ffe08a'; x.font = '900 30px "Microsoft YaHei","PingFang SC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('终点', cxm, cym + 1);
    // 环线 52 格
    for (let i = 0; i < 52; i++) {
      const [gx, gy] = fxLoop[i];
      const px = gx * CS + 5, py = gy * CS + 5, pw = CS - 10;
      const col = FXC[i % 4];
      rounded(px, py, pw, pw, 14);
      x.save(); x.shadowColor = 'rgba(0,0,0,0.42)'; x.shadowBlur = 7; x.shadowOffsetY = 4;
      const cg = x.createLinearGradient(px, py, px + pw, py + pw);
      cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.18, col); cg.addColorStop(1, shadeHex(col, -0.3));
      x.fillStyle = cg; x.fill(); x.restore();
      rounded(px + 3, py + 3, pw - 6, pw - 6, 11);
      x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 2.5; x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.22)'; rounded(px + 8, py + 7, pw - 16, pw * 0.3, 8); x.fill();
      const isStart = fxStarts.includes(i);
      const isFly = [0, 1, 2, 3].some((seat) => (fxStarts[seat] + 16) % 52 === i || (fxStarts[seat] + 32) % 52 === i);
      if (isStart) {
        x.fillStyle = '#fffaf0'; x.font = '900 30px "Microsoft YaHei","PingFang SC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('起', (gx + 0.5) * CS, (gy + 0.5) * CS + 2);
      } else if (isFly) {
        x.fillStyle = '#fffaf0'; x.font = '900 30px "Segoe UI Symbol",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('✈', (gx + 0.5) * CS, (gy + 0.5) * CS + 1);
      } else {
        x.fillStyle = 'rgba(255,255,255,0.48)'; x.beginPath(); x.arc((gx + 0.5) * CS, (gy + 0.5) * CS, CS * 0.12, 0, Math.PI * 2); x.fill();
      }
    }
  }

  const out = {
    'fx/board': fxC.toDataURL('image/png'),
    'ds/board': dsC.toDataURL('image/png'),
    'chk/board': ckC.toDataURL('image/png'),
    'gz/felt': gzFeltC.toDataURL('image/png'),
    'gz/back': gzBackC.toDataURL('image/png'),
    'ddz/back': ddzBack,
    'ddz/glow': ddzGlow,

    'ds/board': dsC.toDataURL('image/png'),
    'chk/board': ckC.toDataURL('image/png'),
    'ddz/back': ddzBack,
    'ddz/glow': ddzGlow,

    'ds/board': dsC.toDataURL('image/png'),
    'chk/board': ckC.toDataURL('image/png'),
    table: tbl.toDataURL('image/png'),
    shadow: shadowC.toDataURL('image/png'),
    ring: ringC.toDataURL('image/png'),
    white: whiteC.toDataURL('image/png')
  };
  for (let i = 0; i <= 15; i++) out['ball_' + i] = makeBall(i);
  for (let s = 0; s < 2; s++) for (let r = 1; r <= 8; r++) out['ds/p' + s + '_' + r] = makeDsPiece(s, r);
  for (let i = 0; i < 54; i++) out['ddz/card_' + i] = ddzCards[i];
  for (let i = 0; i < 3; i++) { out['ddz/felt_' + i] = ddzFelts[i]; out['ddz/arena_' + i] = ddzArenas[i]; }
  return out;
})()
`;

const res = await cdpSend('Runtime.evaluate', { expression: pageScript, returnByValue: true, awaitPromise: true });
if (res.exceptionDetails) {
  console.error('generate failed:', res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  process.exit(1);
}
const files = res.result.value;
let total = 0;
for (const [name, dataUrl] of Object.entries(files)) {
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  let target;
  if (name.includes('/')) {
    const [sub, file] = name.split('/');
    const dir = path.join(path.dirname(outUnity), sub);
    fs.mkdirSync(dir, { recursive: true });
    target = path.join(dir, file + '.png');
  } else {
    target = path.join(outUnity, name + '.png');
  }
  fs.writeFileSync(target, buf);
  total += buf.length;
}
fs.copyFileSync(path.join(outUnity, 'table.png'), path.join(outPublic, 'table.png'));
console.log('generated', Object.keys(files).length, 'textures,', (total / 1024 / 1024).toFixed(2), 'MB ->', outUnity);
try { proc.kill(); } catch {}
process.exit(0);
