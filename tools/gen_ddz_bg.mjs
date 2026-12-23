// 生成斗地主明亮城市江景背景（日间蓝天 + 城市天际线 + 跨江大桥 + 江面 + 樱花枝），输出 public/bg/ddz-riverside.svg
// 用法：node tools/gen_ddz_bg.mjs
import fs from 'node:fs';
import path from 'node:path';

const W = 1920, H = 1080;
let seed = 20261223;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const f = (n) => Math.round(n * 10) / 10;

const out = [];
out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">`);
out.push(`<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0.25" y2="1">
    <stop offset="0" stop-color="#5fb4ef"/><stop offset="0.3" stop-color="#8ed0f8"/>
    <stop offset="0.52" stop-color="#c6e9fb"/><stop offset="0.68" stop-color="#fbe8d2"/>
    <stop offset="1" stop-color="#f4c9a4"/>
  </linearGradient>
  <radialGradient id="sun" cx="0.72" cy="0.34" r="0.55">
    <stop offset="0" stop-color="#fff8e2" stop-opacity="0.96"/>
    <stop offset="0.25" stop-color="#ffe7b4" stop-opacity="0.68"/>
    <stop offset="0.6" stop-color="#ffd09a" stop-opacity="0.2"/>
    <stop offset="1" stop-color="#ffd09a" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff1dd" stop-opacity="0"/>
    <stop offset="0.55" stop-color="#ffe9d2" stop-opacity="0.72"/>
    <stop offset="1" stop-color="#ffe3c8" stop-opacity="0.12"/>
  </linearGradient>
  <linearGradient id="river" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#d9eefb"/><stop offset="0.12" stop-color="#b8dcf4"/>
    <stop offset="0.36" stop-color="#7fb5df"/><stop offset="0.7" stop-color="#4d8cbe"/>
    <stop offset="1" stop-color="#2f6c9e"/>
  </linearGradient>
  <linearGradient id="riverWarm" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffd9a8" stop-opacity="0.42"/>
    <stop offset="0.5" stop-color="#ffe9c8" stop-opacity="0.16"/>
    <stop offset="1" stop-color="#ffe9c8" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0b2d52" stop-opacity="0.34"/>
    <stop offset="0.18" stop-color="#0b2d52" stop-opacity="0"/>
    <stop offset="0.72" stop-color="#0a2542" stop-opacity="0"/>
    <stop offset="1" stop-color="#061a31" stop-opacity="0.62"/>
  </linearGradient>
  <linearGradient id="bldgCool" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#9fc3e4"/><stop offset="1" stop-color="#7fa6cd"/>
  </linearGradient>
  <linearGradient id="bldgWarm" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f3d5b6"/><stop offset="1" stop-color="#d8b193"/>
  </linearGradient>
  <linearGradient id="bldgBlue" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7fa5d0"/><stop offset="1" stop-color="#5f88b8"/>
  </linearGradient>
  <linearGradient id="bldgGlass" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#bfe0f7"/><stop offset="0.55" stop-color="#8db9de"/><stop offset="1" stop-color="#6f9cc8"/>
  </linearGradient>
  <radialGradient id="blossom" cx="0.4" cy="0.35" r="0.7">
    <stop offset="0" stop-color="#fff0f5"/><stop offset="0.55" stop-color="#ffc1d8"/><stop offset="1" stop-color="#f78fb5"/>
  </radialGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="18"/>
  </filter>
  <filter id="soft6" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="6"/>
  </filter>
  <filter id="soft2" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="2"/>
  </filter>
  <clipPath id="riverClip"><rect x="0" y="648" width="${W}" height="${H - 648}"/></clipPath>
  <clipPath id="skyClip"><rect x="0" y="0" width="${W}" height="660"/></clipPath>
</defs>`);

// 天空
out.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
out.push(`<rect width="${W}" height="${H}" fill="url(#sun)"/>`);

// 云
out.push(`<g opacity="0.82" filter="url(#soft)">`);
for (let i = 0; i < 11; i++) {
  const cx = rr(0, W), cy = rr(70, 380), rx = rr(110, 260), ry = rr(22, 46);
  out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="#ffffff" opacity="${f(rr(0.35, 0.8))}"/>`);
}
out.push(`</g>`);
out.push(`<g opacity="0.5">`);
for (let i = 0; i < 16; i++) {
  const cx = rr(0, W), cy = rr(60, 420), rx = rr(50, 150);
  out.push(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(rr(10, 24))}" fill="#fff7ec" filter="url(#soft6)"/>`);
}
out.push(`</g>`);

// 远处天际线（雾化淡蓝）
out.push(`<g id="far-skyline" opacity="0.72">`);
let x = -20;
while (x < W + 20) {
  const bw = rr(26, 74), bh = rr(70, 220) * (0.65 + 0.35 * Math.sin((x / W) * Math.PI));
  const top = 640 - bh;
  const col = pick(['#b9d4ec', '#a9c6e2', '#c4dcf1', '#9fbddc', '#cfdcE8']);
  out.push(`<rect x="${f(x)}" y="${f(top)}" width="${f(bw)}" height="${f(bh)}" fill="${col}" rx="2"/>`);
  if (rnd() > 0.55) out.push(`<rect x="${f(x + bw * 0.3)}" y="${f(top - rr(12, 34))}" width="${f(bw * 0.35)}" height="${f(rr(12, 34))}" fill="${col}"/>`);
  if (rnd() > 0.72) out.push(`<rect x="${f(x + bw * 0.48)}" y="${f(top - rr(34, 70))}" width="2" height="${f(rr(34, 70))}" fill="${col}"/>`);
  x += bw + rr(-6, 8);
}
out.push(`</g>`);

// 地标：细腰高塔（仿电视塔剪影，远处）
out.push(`<g opacity="0.62" fill="#9dbcdc">
  <path d="M1112 640 L1126 402 L1134 352 L1142 402 L1156 640 Z"/>
  <ellipse cx="1134" cy="452" rx="30" ry="9" fill="#a9c7e4"/>
  <rect x="1130" y="250" width="8" height="112" rx="3"/>
</g>`);

// 大桥
out.push(`<g id="bridge" opacity="0.9">
  <path d="M0 628 C 260 600, 520 596, 760 610 S 1320 640, 1920 606" fill="none" stroke="#e8d9c8" stroke-width="12" stroke-linecap="round"/>
  <path d="M0 640 C 260 612, 520 608, 760 622 S 1320 652, 1920 618" fill="none" stroke="#c9b7a8" stroke-width="5" opacity="0.75"/>
  <g stroke="#e4d4c4" stroke-width="3" opacity="0.9">
    <path d="M360 612 L360 520 M360 540 L160 616 M360 540 L560 608 M360 560 L250 606 M360 560 L470 604"/>
    <path d="M1310 626 L1310 520 M1310 540 L1110 614 M1310 540 L1540 608 M1310 562 L1200 622 M1310 562 L1440 616"/>
  </g>
  <rect x="352" y="512" width="16" height="112" fill="#f0e3d6" rx="3"/>
  <rect x="1302" y="512" width="16" height="112" fill="#f0e3d6" rx="3"/>
</g>`);

// 中景城市：主天际线，左右低中间高，留出天空与两侧角色空间
out.push(`<g id="mid-skyline">`);
const midPalette = ['url(#bldgGlass)', 'url(#bldgCool)', 'url(#bldgWarm)', 'url(#bldgBlue)', '#93b8da', '#e7c3a4', '#88add4', '#d7b092'];
let bx = -30;
while (bx < W + 30) {
  const centerBias = 0.55 + 0.45 * Math.sin((bx / W) * Math.PI);
  const bw = rr(46, 118);
  const bh = rr(110, 300) * centerBias + rr(20, 70);
  const top = 652 - bh;
  const col = pick(midPalette);
  out.push(`<g>`);
  out.push(`<rect x="${f(bx)}" y="${f(top)}" width="${f(bw)}" height="${f(bh + 4)}" fill="${col}" rx="3"/>`);
  // 顶部造型
  const style = Math.floor(rnd() * 4);
  if (style === 1) out.push(`<rect x="${f(bx + bw * 0.24)}" y="${f(top - rr(12, 26))}" width="${f(bw * 0.52)}" height="${f(rr(12, 26))}" fill="${col}" rx="2"/>`);
  else if (style === 2) out.push(`<path d="M${f(bx)} ${f(top)} L${f(bx + bw / 2)} ${f(top - rr(18, 44))} L${f(bx + bw)} ${f(top)} Z" fill="${col}"/>`);
  else if (style === 3) out.push(`<rect x="${f(bx + bw * 0.46)}" y="${f(top - rr(26, 54))}" width="3" height="${f(rr(26, 54))}" fill="${col}"/>`);
  // 玻璃反光竖条
  out.push(`<rect x="${f(bx + bw * 0.08)}" y="${f(top + 8)}" width="${f(bw * 0.16)}" height="${f(bh - 12)}" fill="#ffffff" opacity="0.16" rx="2"/>`);
  out.push(`<rect x="${f(bx + bw * 0.7)}" y="${f(top + 8)}" width="${f(bw * 0.1)}" height="${f(bh - 12)}" fill="#ffffff" opacity="0.12" rx="2"/>`);
  // 窗格
  const cols = Math.max(2, Math.floor(bw / 17));
  const rows = Math.max(4, Math.floor(bh / 20));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rnd() < 0.34) continue;
      const wx = bx + 7 + c * ((bw - 14) / cols);
      const wy = top + 10 + r * ((bh - 18) / rows);
      out.push(`<rect x="${f(wx)}" y="${f(wy)}" width="${f((bw - 14) / cols - 3.5)}" height="7" fill="${rnd() > 0.5 ? '#ffffff' : '#2f5d8f'}" opacity="${f(rr(0.18, 0.42))}"/>`);
    }
  }
  out.push(`</g>`);
  bx += bw + rr(-8, 10);
}
out.push(`</g>`);

// 江岸绿化 + 堤线
out.push(`<g id="bank">
  <rect x="0" y="642" width="${W}" height="20" fill="#5c8a68" opacity="0.9"/>
  <rect x="0" y="650" width="${W}" height="10" fill="#e9dfd0"/>
  <g fill="#4a7d5c" opacity="0.92">`);
for (let i = 0; i < 44; i++) {
  const cx = rr(-10, W), cy = 640 + rr(-10, 6), r = rr(12, 30);
  out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>`);
}
out.push(`</g></g>`);

// 江面
out.push(`<rect x="0" y="650" width="${W}" height="${H - 650}" fill="url(#river)"/>`);
out.push(`<rect x="0" y="650" width="${W}" height="${H - 650}" fill="url(#riverWarm)"/>`);
out.push(`<g clip-path="url(#riverClip)">`);
// 倒影竖带
for (let i = 0; i < 46; i++) {
  const rx = rr(0, W), rw = rr(18, 60), rh = rr(80, 360);
  const col = pick(['#dff0fb', '#ffe4c4', '#9cc6e7', '#6fa3d0', '#f4d6b8']);
  out.push(`<rect x="${f(rx)}" y="654" width="${f(rw)}" height="${f(rh)}" fill="${col}" opacity="${f(rr(0.1, 0.28))}" filter="url(#soft)"/>`);
}
// 水波亮线
for (let i = 0; i < 130; i++) {
  const wy = rr(664, H - 10), ww = rr(40, 260) * (0.5 + (wy - 650) / 430);
  const wx = rr(-40, W);
  out.push(`<rect x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(rr(2, 6))}" rx="3" fill="${rnd() > 0.45 ? '#ffffff' : '#ffe9c9'}" opacity="${f(rr(0.08, 0.36) * (1 - (wy - 650) / 620))}"/>`);
}
// 金色阳光带
out.push(`<path d="M1180 652 L1340 652 L1580 1080 L760 1080 Z" fill="#ffe2b0" opacity="0.16" filter="url(#soft)"/>`);
out.push(`</g>`);

// 前景：左上古风樱花枝
out.push(`<g id="blossom-branch">`);
const branches = [
  ['M-30 40 C 120 90, 260 130, 390 210', 26],
  ['M40 -20 C 150 60, 240 90, 350 110', 18],
  ['M180 140 C 270 190, 330 250, 430 300', 14],
  ['M90 80 C 140 150, 180 220, 250 290', 12],
  ['M280 170 C 360 170, 430 150, 520 150', 10]
];
for (const [d, w] of branches) out.push(`<path d="${d}" fill="none" stroke="#4a2e27" stroke-width="${w}" stroke-linecap="round"/>`);
const blossomSpots = [];
for (let i = 0; i < 90; i++) {
  const t = rnd();
  const bx2 = rr(-20, 520) * (0.4 + t * 0.6), by = rr(-10, 320) * (0.3 + t * 0.6);
  if (by > 40 + bx2 * 0.42) continue;
  blossomSpots.push([bx2, by]);
}
for (const [bx2, by] of blossomSpots) {
  const r = rr(9, 22);
  out.push(`<circle cx="${f(bx2)}" cy="${f(by)}" r="${f(r)}" fill="url(#blossom)" opacity="${f(rr(0.72, 0.96))}"/>`);
  if (r > 14) out.push(`<circle cx="${f(bx2 - r * 0.3)}" cy="${f(by - r * 0.3)}" r="${f(r * 0.4)}" fill="#fff7fa" opacity="0.7"/>`);
}
// 飘落花瓣
for (let i = 0; i < 26; i++) {
  out.push(`<ellipse cx="${f(rr(0, W))}" cy="${f(rr(40, 520))}" rx="${f(rr(4, 8))}" ry="${f(rr(2, 4))}" fill="#ffd3e2" opacity="${f(rr(0.35, 0.8))}" transform="rotate(${f(rr(-40, 60))} ${f(rr(0, W))} ${f(rr(40, 520))})"/>`);
}
out.push(`</g>`);

// 右下角绿植剪影
out.push(`<g id="foliage-right" opacity="0.92">`);
for (let i = 0; i < 46; i++) {
  const cx = rr(1650, 1960), cy = rr(720, 1100), r = rr(22, 64);
  out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${pick(['#2f6f56', '#3a8164', '#245c49', '#4b9273'])}" opacity="0.88"/>`);
}
out.push(`</g>`);

// 地平线雾化、暗角
out.push(`<rect x="0" y="430" width="${W}" height="260" fill="url(#haze)"/>`);
out.push(`<rect width="${W}" height="${H}" fill="url(#vignette)"/>`);

// 光晕
out.push(`<circle cx="1380" cy="250" r="150" fill="#fff7dd" opacity="0.55" filter="url(#soft)"/>`);

out.push(`</svg>`);

const outPath = path.resolve('public/bg/ddz-riverside.svg');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, out.join('\n'));
console.log('wrote', outPath, (fs.statSync(outPath).size / 1024).toFixed(0) + 'KB');
