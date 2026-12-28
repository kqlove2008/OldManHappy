// 生成卡背 SVG（原创装饰风卡背，无外部图片依赖）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'cardbacks');
fs.mkdirSync(outDir, { recursive: true });

const W = 320, H = 448, CX = 160, CY = 224;

function spiral(cx, cy, r0, r1, turns, rot = 0) {
  const pts = [];
  const steps = turns * 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2 + rot;
    const r = r0 + (r1 - r0) * t;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function rays(cx, cy, r1, r2, n, width, cls) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const a1 = a - width, a2 = a + width;
    s += `<path class="${cls}" d="M${cx + Math.cos(a1) * r1} ${cy + Math.sin(a1) * r1} L${cx + Math.cos(a) * r2} ${cy + Math.sin(a) * r2} L${cx + Math.cos(a2) * r1} ${cy + Math.sin(a2) * r1} Z"/>`;
  }
  return s;
}

function sparkles(points, color, r = 2.2) {
  return points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity=".75"/>`).join('');
}

function leaf(cx, cy, len, ang, color, stroke = 'none', sw = 0) {
  const a = (ang * Math.PI) / 180;
  const dx = Math.cos(a), dy = Math.sin(a);
  const nx = -dy, ny = dx;
  const tipX = cx + dx * len, tipY = cy + dy * len;
  const w = len * 0.42;
  const c1x = cx + dx * len * 0.45 + nx * w, c1y = cy + dy * len * 0.45 + ny * w;
  const c2x = cx + dx * len * 0.45 - nx * w, c2y = cy + dy * len * 0.45 - ny * w;
  return `<path d="M${cx} ${cy} Q${c1x} ${c1y} ${tipX} ${tipY} Q${c2x} ${c2y} ${cx} ${cy} Z" fill="${color}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

const themes = {
  wasteland: {
    bg: ['#d8aa67', '#9a5d2e', '#4d2a19'], frame: ['#f4d28c', '#a3662f', '#5b3018'], inner: '#3b2111',
    accent: '#ff8a3d', glow: '#ffd27a', line: '#ffe4a8', panel: '#7f4a26',
    pattern: `<pattern id="pat" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M13 1 25 13 13 25 1 13Z" fill="none" stroke="#ffdca0" stroke-width="1" opacity=".28"/><circle cx="13" cy="13" r="2.4" fill="#3c1d0c" opacity=".35"/></pattern>`,
    ornaments: () => `
      <path d="M28 96 Q70 66 94 34 M292 96 Q250 66 226 34 M28 352 Q70 382 94 414 M292 352 Q250 382 226 414" fill="none" stroke="#ffe1a0" stroke-width="6" opacity=".75" stroke-linecap="round"/>
      <path d="M34 100 Q72 72 96 40 M286 100 Q248 72 224 40" fill="none" stroke="#5d3218" stroke-width="2.2" opacity=".8"/>
      <path d="M48 56 l11 -12 11 12 -11 8Z M250 56 l11 -12 11 12 -11 8Z" fill="#ffcf82" opacity=".85"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="86" fill="#4b2413" opacity=".78"/>
      ${rays(CX, CY, 76, 100, 16, 0.07, 'frame-light')}
      <circle cx="${CX}" cy="${CY}" r="66" fill="none" stroke="#ffd68a" stroke-width="5"/>
      <circle cx="${CX}" cy="${CY}" r="56" fill="url(#glow)"/>
      ${leaf(CX - 80, CY + 28, 46, -112, '#f7e3ba', '#6a3c1c', 2)}
      ${leaf(CX + 80, CY + 28, 46, -68, '#f7e3ba', '#6a3c1c', 2)}
      <polyline points="${spiral(CX, CY, 4, 44, 2.4)}" fill="none" stroke="#ff9a47" stroke-width="7" stroke-linecap="round"/>`,
    extraPattern: 'url(#pat)'
  },
  zuldazar: {
    bg: ['#197f85', '#0d4a5c', '#06242f'], frame: ['#ffe27c', '#d39a2e', '#6e4111'], inner: '#062c34',
    accent: '#43e0a4', glow: '#59ffd0', line: '#ffe699', panel: '#0f5960',
    pattern: `<pattern id="pat" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22 Q11 0 22 22 M0 0 Q11 22 22 0" fill="none" stroke="#8ff7e0" stroke-width="1" opacity=".22"/></pattern>`,
    ornaments: () => `
      <path d="M26 42 h28 v28 h-28z M266 42 h28 v28 h-28z M26 378 h28 v28 h-28z M266 378 h28 v28 h-28z" fill="#0b3f47" stroke="#ffda72" stroke-width="4"/>
      <circle cx="40" cy="56" r="6" fill="#31d9a2"/><circle cx="280" cy="56" r="6" fill="#31d9a2"/><circle cx="40" cy="392" r="6" fill="#31d9a2"/><circle cx="280" cy="392" r="6" fill="#31d9a2"/>
      <path d="M160 26 l13 13 -13 13 -13 -13z M160 396 l13 13 -13 13 -13 -13z" fill="#ffd86e"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="92" fill="#06333d" opacity=".8"/>
      ${rays(CX, CY, 72, 112, 12, 0.13, 'frame-gold')}
      <circle cx="${CX}" cy="${CY}" r="78" fill="none" stroke="#ffd86e" stroke-width="8"/>
      <circle cx="${CX}" cy="${CY}" r="66" fill="none" stroke="#35e0b0" stroke-width="3" stroke-dasharray="5 7"/>
      <circle cx="${CX}" cy="${CY}" r="58" fill="url(#glow)"/>
      ${sparkles([[70,110],[250,112],[76,334],[248,332],[160,86],[160,360],[58,224],[262,224]], '#7cffe1', 3)}
      <polyline points="${spiral(CX, CY, 3, 46, 2.6)}" fill="none" stroke="#2ff0b5" stroke-width="8" stroke-linecap="round"/>`,
    extraPattern: 'url(#pat)'
  },
  phoenix: {
    bg: ['#7c1424', '#4a0c20', '#1e0714'], frame: ['#ffe480', '#d89b36', '#733a12'], inner: '#2c0816',
    accent: '#4ee29a', glow: '#ffb04d', line: '#ffe599', panel: '#5c1024',
    pattern: `<pattern id="pat" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M0 28 Q14 0 28 28" fill="none" stroke="#ffd475" stroke-width="1.2" opacity=".25"/></pattern>`,
    ornaments: () => `
      <g opacity=".95">
        ${leaf(34, 70, 72, 58, '#e7a13d', '#ffe188', 2)}
        ${leaf(286, 70, 72, 122, '#e7a13d', '#ffe188', 2)}
        ${leaf(34, 378, 72, -58, '#e7a13d', '#ffe188', 2)}
        ${leaf(286, 378, 72, -122, '#e7a13d', '#ffe188', 2)}
      </g>
      <circle cx="44" cy="62" r="10" fill="#27c48c" stroke="#ffeb9c" stroke-width="3"/>
      <circle cx="276" cy="62" r="10" fill="#27c48c" stroke="#ffeb9c" stroke-width="3"/>
      <circle cx="44" cy="386" r="10" fill="#27c48c" stroke="#ffeb9c" stroke-width="3"/>
      <circle cx="276" cy="386" r="10" fill="#27c48c" stroke="#ffeb9c" stroke-width="3"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="90" fill="#300815" opacity=".82"/>
      ${[-1, 1].map((s) => {
        let w = '';
        for (let i = 0; i < 6; i++) {
          const a = (s === -1 ? 205 : -25) + s * (i * 17 - 25);
          w += leaf(CX + s * (58 + i * 4), CY - 10 + i * 26, 92 - i * 8, a, i % 2 ? '#ffb347' : '#b91f3d', '#ffe08a', 1.6);
        }
        return w;
      }).join('')}
      <circle cx="${CX}" cy="${CY}" r="62" fill="url(#glow)"/>
      <circle cx="${CX}" cy="${CY}" r="66" fill="none" stroke="#ffe082" stroke-width="5"/>
      <polyline points="${spiral(CX, CY, 3, 45, 2.5)}" fill="none" stroke="#31e39b" stroke-width="8" stroke-linecap="round"/>
      <circle cx="${CX}" cy="${CY}" r="19" fill="#31e39b" opacity=".25"/>`,
    extraPattern: 'url(#pat)'
  },
  golden_sky: {
    bg: ['#1d6ec2', '#10418a', '#071f4c'], frame: ['#fff2a6', '#f0ba3e', '#8d5216'], inner: '#0a2c64',
    accent: '#fff0a0', glow: '#ffe36d', line: '#fff4b8', panel: '#174f9c',
    pattern: `<pattern id="pat" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M17 0 34 17 17 34 0 17Z" fill="none" stroke="#bfe8ff" stroke-width="1" opacity=".25"/><circle cx="17" cy="17" r="3" fill="#ffe58a" opacity=".4"/></pattern>`,
    ornaments: () => `
      <path d="M26 40 H64 V64 H40 V100 H26Z M294 40 H256 V64 H280 V100 H294Z M26 408 H64 V384 H40 V348 H26Z M294 408 H256 V384 H280 V348 H294Z" fill="#f6c957" stroke="#fff3b0" stroke-width="2"/>
      ${sparkles([[60,100],[260,100],[60,348],[260,348],[160,42],[160,406]], '#fff6c4', 3)}`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="94" fill="#082965" opacity=".72"/>
      ${rays(CX, CY, 66, 126, 24, 0.055, 'frame-gold')}
      ${rays(CX, CY, 52, 96, 12, 0.1, 'frame-light')}
      <circle cx="${CX}" cy="${CY}" r="78" fill="none" stroke="#ffe36d" stroke-width="5"/>
      <circle cx="${CX}" cy="${CY}" r="62" fill="url(#glow)"/>
      <polyline points="${spiral(CX, CY, 3, 48, 3)}" fill="none" stroke="#fff4ae" stroke-width="7" stroke-linecap="round"/>
      <polyline points="${spiral(CX, CY, 2, 30, 2.2, 1.2)}" fill="none" stroke="#b87916" stroke-width="3.5" stroke-linecap="round"/>`,
    extraPattern: 'url(#pat)'
  },
  dragon: {
    bg: ['#1f5fa8', '#102f6c', '#071530'], frame: ['#ffe17b', '#c88d26', '#6c3a0e'], inner: '#081d43',
    accent: '#5fd2ff', glow: '#ffb13d', line: '#ffe598', panel: '#143c7e',
    pattern: `<pattern id="pat" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 24 Q12 6 24 24 M0 0 Q12 18 24 0" fill="none" stroke="#a9d9ff" stroke-width="1.2" opacity=".2"/></pattern>`,
    ornaments: () => `
      <path d="M30 38 Q160 8 290 38" fill="none" stroke="#e7b445" stroke-width="5" stroke-linecap="round"/>
      <path d="M30 410 Q160 440 290 410" fill="none" stroke="#e7b445" stroke-width="5" stroke-linecap="round"/>
      ${leaf(38, 150, 50, 150, '#f1c25a', '#fff0ba', 1.5)}${leaf(282, 150, 50, 30, '#f1c25a', '#fff0ba', 1.5)}
      ${leaf(38, 298, 50, 210, '#f1c25a', '#fff0ba', 1.5)}${leaf(282, 298, 50, 330, '#f1c25a', '#fff0ba', 1.5)}
      <path d="M160 30 l11 11 -11 11 -11 -11z" fill="#ffde7c"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="90" fill="#081a3f" opacity=".82"/>
      <path d="M160 306 C48 274 74 196 138 184 C210 170 244 118 198 94 M160 306 C272 274 246 196 182 184 C110 170 76 118 122 94" fill="none" stroke="#48b9f2" stroke-width="14" stroke-linecap="round" opacity=".9"/>
      <path d="M160 306 C48 274 74 196 138 184 C210 170 244 118 198 94 M160 306 C272 274 246 196 182 184 C110 170 76 118 122 94" fill="none" stroke="#bfeaff" stroke-width="3" stroke-dasharray="3 10" stroke-linecap="round"/>
      <path d="M88 132 Q104 106 132 114 Q118 130 88 132 Z M232 132 Q216 106 188 114 Q202 130 232 132 Z" fill="#f4c54f" stroke="#fff1b8" stroke-width="2"/>
      <rect x="132" y="150" width="56" height="56" transform="rotate(45 160 178)" fill="#0e316a" stroke="#ffe079" stroke-width="7"/>
      <rect x="132" y="218" width="56" height="56" transform="rotate(45 160 246)" fill="#0e316a" stroke="#ffe079" stroke-width="7"/>
      <circle cx="${CX}" cy="${CY}" r="56" fill="url(#glow)"/>
      <polyline points="${spiral(CX, CY, 3, 40, 2.4)}" fill="none" stroke="#ffe26e" stroke-width="8" stroke-linecap="round"/>
      <circle cx="${CX}" cy="${CY}" r="66" fill="none" stroke="#ffe079" stroke-width="4"/>
      ${sparkles([[86,200],[234,200],[100,300],[220,300]], '#8fe7ff', 3)}`,
    extraPattern: 'url(#pat)'
  },
  clover: {
    bg: ['#3d6e2e', '#24461f', '#102410'], frame: ['#e9d69a', '#9d7c42', '#513716'], inner: '#1a3317',
    accent: '#9be564', glow: '#c8ff8e', line: '#f2e6bd', panel: '#315826',
    pattern: `<pattern id="pat" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="2" fill="#bde88a" opacity=".22"/><circle cx="23" cy="22" r="2" fill="#bde88a" opacity=".22"/></pattern>`,
    ornaments: () => `
      <path d="M30 60 Q60 40 86 70 Q60 100 34 86Z M290 60 Q260 40 234 70 Q260 100 286 86Z M30 386 Q60 406 86 376 Q60 346 34 360Z M290 386 Q260 406 234 376 Q260 346 286 360Z" fill="#4f8b3a" stroke="#e7d49a" stroke-width="2"/>
      <path d="M160 32 q8 18 0 34 q-8 -16 0 -34Z" fill="#d9e8b4"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="94" fill="#193116" opacity=".78"/>
      <circle cx="${CX}" cy="${CY}" r="84" fill="#5d4630" stroke="#d6b275" stroke-width="5"/>
      ${leaf(CX, CY - 8, 76, -90, '#5fce4e', '#b8f293', 2.5)}
      ${leaf(CX + 6, CY + 6, 72, 30, '#4cbb3f', '#b8f293', 2.5)}
      ${leaf(CX - 6, CY + 6, 72, 150, '#4cbb3f', '#b8f293', 2.5)}
      <path d="M160 250 Q164 292 150 330" fill="none" stroke="#7ddc5f" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${CX}" cy="${CY}" r="44" fill="url(#glow)"/>
      <circle cx="${CX}" cy="${CY}" r="48" fill="none" stroke="#f7e8ae" stroke-width="4"/>
      <polyline points="${spiral(CX, CY, 3, 34, 2.3)}" fill="none" stroke="#ffb54a" stroke-width="8" stroke-linecap="round"/>
      ${sparkles([[72,140],[250,152],[78,320],[248,312],[104,92],[222,98]], '#f7fff0', 3.5)}`,
    extraPattern: 'url(#pat)'
  },
  flame: {
    bg: ['#6b1d0c', '#34100b', '#120707'], frame: ['#ffb347', '#b64a13', '#4a1c0b'], inner: '#1e0907',
    accent: '#ffcb5e', glow: '#ffd14f', line: '#ffe1a0', panel: '#4a160c',
    pattern: `<pattern id="pat" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M14 1 L21 18 L14 13 L7 18Z" fill="#ff9d3b" opacity=".24"/></pattern>`,
    ornaments: () => `
      <path d="M24 50 Q58 34 72 76 Q86 40 110 64 M296 50 Q262 34 248 76 Q234 40 210 64 M24 398 Q58 414 72 372 Q86 408 110 384 M296 398 Q262 414 248 372 Q234 408 210 384" fill="none" stroke="#ff8a2b" stroke-width="7" stroke-linecap="round" opacity=".8"/>
      <circle cx="42" cy="42" r="7" fill="#ffd36a"/><circle cx="278" cy="42" r="7" fill="#ffd36a"/><circle cx="42" cy="406" r="7" fill="#ffd36a"/><circle cx="278" cy="406" r="7" fill="#ffd36a"/>`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="96" fill="#180706" opacity=".85"/>
      ${Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const bx = CX + Math.cos(a) * 72, by = CY + Math.sin(a) * 72;
        const tx = CX + Math.cos(a) * 118, ty = CY + Math.sin(a) * 118;
        const px = CX + Math.cos(a + 0.16) * 84, py = CY + Math.sin(a + 0.16) * 84;
        return `<path d="M${bx} ${by} Q${px} ${py} ${tx} ${ty} Q${CX + Math.cos(a - 0.2) * 72} ${CY + Math.sin(a - 0.2) * 72} ${bx} ${by}Z" fill="${i % 2 ? '#ff7a1a' : '#ffb43a'}" opacity=".9"/>`;
      }).join('')}
      <circle cx="${CX}" cy="${CY}" r="64" fill="#3a1008" stroke="#ffbe4d" stroke-width="5"/>
      <circle cx="${CX}" cy="${CY}" r="54" fill="url(#glow)"/>
      <polyline points="${spiral(CX, CY, 3, 42, 2.5)}" fill="none" stroke="#ff7b1a" stroke-width="9" stroke-linecap="round"/>
      <polyline points="${spiral(CX, CY, 2, 28, 2.0, 1.1)}" fill="none" stroke="#fff0a0" stroke-width="3.5" stroke-linecap="round"/>`,
    extraPattern: 'url(#pat)'
  },
  shadow: {
    bg: ['#35205f', '#1b1038', '#080414'], frame: ['#d9d3f7', '#7a62c4', '#342369'], inner: '#120a2e',
    accent: '#b58cff', glow: '#b073ff', line: '#e9ddff', panel: '#271650',
    pattern: `<pattern id="pat" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M15 2 27 15 15 28 3 15Z" fill="none" stroke="#bda7ff" stroke-width="1" opacity=".25"/><path d="M15 9 v12 M9 15 h12" stroke="#bda7ff" stroke-width="1" opacity=".22"/></pattern>`,
    ornaments: () => `
      <path d="M30 46 L58 30 L86 46 L86 76 L70 92 L58 78 L46 92 L30 76Z M290 46 L262 30 L234 46 L234 76 L250 92 L262 78 L274 92 L290 76Z M30 402 L58 418 L86 402 L86 372 L70 356 L58 370 L46 356 L30 372Z M290 402 L262 418 L234 402 L234 372 L250 356 L262 370 L274 356 L290 372Z" fill="#2a1a5a" stroke="#cfc2ff" stroke-width="2.5"/>
      ${sparkles([[60,60],[260,60],[60,388],[260,388]], '#d9c8ff', 2.8)}`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="96" fill="#0d0724" opacity=".86"/>
      <circle cx="${CX}" cy="${CY}" r="88" fill="none" stroke="#b9a2ff" stroke-width="2" stroke-dasharray="3 8"/>
      ${rays(CX, CY, 78, 106, 8, 0.07, 'frame-silver')}
      <circle cx="${CX}" cy="${CY}" r="76" fill="none" stroke="#d6ccff" stroke-width="5"/>
      <circle cx="${CX}" cy="${CY}" r="63" fill="url(#glow)"/>
      <polyline points="${spiral(CX, CY, 3, 46, 2.8)}" fill="none" stroke="#b483ff" stroke-width="8" stroke-linecap="round"/>
      <polyline points="${spiral(CX, CY, 2, 30, 2.3, 1.4)}" fill="none" stroke="#1a0b3f" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${CX}" cy="${CY}" r="14" fill="#f0e6ff" opacity=".7"/>`,
    extraPattern: 'url(#pat)'
  },
  jade: {
    bg: ['#1f7b6b', '#0e4a52', '#061f2a'], frame: ['#e8ffea', '#8bd4bd', '#2e6f68'], inner: '#082c34',
    accent: '#7bffe0', glow: '#7dffd6', line: '#effff1', panel: '#155a5c',
    pattern: `<pattern id="pat" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M13 2 Q22 13 13 24 Q4 13 13 2Z" fill="none" stroke="#a8ffe7" stroke-width="1" opacity=".22"/></pattern>`,
    ornaments: () => `
      ${[[42, 54, 35], [278, 54, 145], [42, 394, -35], [278, 394, 215]].map(([x, y, a]) => leaf(x, y, 58, a, '#a9e7c8', '#f0fff4', 1.6)).join('')}
      ${[[70, 92], [250, 92], [70, 356], [250, 356]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="8" fill="#f5fff7"/><circle cx="8" r="6" fill="#f5fff7"/><circle cx="-8" r="6" fill="#f5fff7"/><circle cx="0" cy="8" r="6" fill="#f5fff7"/><circle r="4" fill="#ffd86b"/></g>`).join('')}`,
    emblem: () => `
      <circle cx="${CX}" cy="${CY}" r="96" fill="#062832" opacity=".82"/>
      <circle cx="${CX}" cy="${CY}" r="88" fill="none" stroke="#c9ffec" stroke-width="4"/>
      <circle cx="${CX}" cy="${CY}" r="78" fill="none" stroke="#7bffe0" stroke-width="2" stroke-dasharray="2 7"/>
      ${Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        return leaf(CX + Math.cos(a) * 78, CY + Math.sin(a) * 78, 36, (a * 180) / Math.PI + 22, '#86e0bf', '#f0fff4', 1.3);
      }).join('')}
      <circle cx="${CX}" cy="${CY}" r="62" fill="url(#glow)"/>
      <polyline points="${spiral(CX, CY, 3, 46, 2.4)}" fill="none" stroke="#2dffd1" stroke-width="8" stroke-linecap="round"/>
      <circle cx="${CX}" cy="${CY}" r="16" fill="#ffffff" opacity=".55"/>`,
    extraPattern: 'url(#pat)'
  }
};

for (const [id, t] of Object.entries(themes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset=".55" stop-color="${t.bg[1]}"/><stop offset="1" stop-color="${t.bg[2]}"/></linearGradient>
    <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.frame[0]}"/><stop offset=".5" stop-color="${t.frame[1]}"/><stop offset="1" stop-color="${t.frame[2]}"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="62%"><stop offset="0" stop-color="${t.glow}"/><stop offset=".55" stop-color="${t.accent}"/><stop offset="1" stop-color="${t.bg[1]}"/></radialGradient>
    <radialGradient id="vignette" cx="50%" cy="45%" r="75%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
    ${t.pattern}
    <clipPath id="clip"><rect x="15" y="15" width="290" height="418" rx="24"/></clipPath>
  </defs>
  <rect width="${W}" height="${H}" rx="28" fill="url(#bg)"/>
  <g clip-path="url(#clip)">
    <rect x="15" y="15" width="290" height="418" fill="${t.extraPattern}"/>
    <ellipse cx="160" cy="120" rx="190" ry="150" fill="#fff" opacity=".08"/>
    <g class="frame-gold" fill="${t.frame[1]}" opacity=".8">${rays(160, 224, 120, 180, 20, 0.045, 'frame-gold')}</g>
    ${t.ornaments()}
    ${t.emblem()}
    <rect x="15" y="15" width="290" height="418" fill="url(#vignette)"/>
  </g>
  <rect x="9" y="9" width="302" height="430" rx="30" fill="none" stroke="url(#frame)" stroke-width="14"/>
  <rect x="18" y="18" width="284" height="412" rx="23" fill="none" stroke="${t.line}" stroke-width="2.2" opacity=".85"/>
  <rect x="24" y="24" width="272" height="400" rx="19" fill="none" stroke="${t.inner}" stroke-width="3" opacity=".55"/>
  <rect x="3" y="3" width="314" height="442" rx="34" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="3"/>
</svg>`;
  fs.writeFileSync(path.join(outDir, `${id}.svg`), svg, 'utf8');
  console.log('wrote', id);
}
