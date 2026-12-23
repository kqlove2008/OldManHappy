// 用 headless Chrome + Three.js GLTFLoader 从真实 3D 人物 GLB 渲染游戏头像 PNG 到 public/avatars/。
// 用法：node unity/gen_avatars.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');

const PUB = path.resolve('public');
const OUT = path.join(PUB, 'avatars');
fs.mkdirSync(OUT, { recursive: true });

const RENDER_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style></head><body>
<canvas id="c" width="400" height="500"></canvas>
<script type="module">
import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
import { AVATARS } from '/shared/avatars.js';
const W = 400, H = 500;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2a3655, 1.55));
const key = new THREE.DirectionalLight(0xfff0d8, 2.7); key.position.set(2.2, 3.8, 5.0); scene.add(key);
const fill = new THREE.DirectionalLight(0x9fd8ff, 0.9); fill.position.set(-2.8, 1.8, 3.2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffc680, 1.3); rim.position.set(-1.6, 2.8, -3.2); scene.add(rim);
const camera = new THREE.PerspectiveCamera(26, W / H, 0.05, 20);
const loader = new GLTFLoader();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.__renderAvatars = async () => {
  const out = {};
  for (const a of AVATARS) {
    const gltf = await new Promise((resolve, reject) => loader.load('/models/avatars/' + a.id + '.glb', resolve, undefined, reject));
    const root = gltf.scene;
    scene.add(root);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    // 头像取景：头发顶部留一点边，向下取到胸口上方
    const target = new THREE.Vector3(center.x, box.max.y - size.y * 0.245, center.z);
    const visH = size.y * 0.54;
    const dist = (visH * 0.5) / Math.tan((26 * Math.PI / 180) / 2);
    camera.position.set(target.x + 0.085, target.y + 0.025, target.z + dist * 1.01);
    camera.lookAt(target.x, target.y - 0.005, target.z);
    camera.updateProjectionMatrix();
    root.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; if (o.material) { o.material.envMapIntensity = 0.6; } } });
    renderer.render(scene, camera);
    await sleep(30);
    renderer.render(scene, camera);
    out[a.id] = canvas.toDataURL('image/png');
    scene.remove(root);
  }
  return out;
};
window.__ready = true;
</script></body></html>`;

const MIME = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/__avatar_render.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(RENDER_HTML);
      return;
    }
    const file = path.resolve(PUB, '.' + decodeURIComponent(u.pathname));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-avatar-chrome-'));
const dbgPort = 17850 + Math.floor(Math.random() * 300);
const proc = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', `--remote-debugging-port=${dbgPort}`, `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars',
  '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', 'about:blank'
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 120; i++) {
  try { const r = await fetch(`http://127.0.0.1:${dbgPort}/json/list`); targets = await r.json(); if (targets.length) break; } catch {}
  await sleep(100);
}
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r, j) => { ws.once('open', r); ws.once('error', j); });
let nextId = 1; const pending = new Map(); const logs = [];
ws.on('message', (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); }
  else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || 'exception');
  else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.args.map((a) => a.value || a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evalJs = async (expression) => {
  const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
  return r.result?.value;
};
await cdp('Page.enable'); await cdp('Runtime.enable');
await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/__avatar_render.html` });
let ready = false;
for (let i = 0; i < 120; i++) { await sleep(150); try { if (await evalJs('!!window.__ready')) { ready = true; break; } } catch {} if (logs.some((l) => /Error|SyntaxError/.test(l))) break; }
if (!ready) { console.error('avatar render page failed:', logs.slice(0, 8)); try { proc.kill(); } catch {} server.close(); process.exit(1); }
let files;
try { files = await evalJs('window.__renderAvatars()'); }
catch (e) { console.error('render failed:', e.message, logs.slice(0, 6)); try { proc.kill(); } catch {} server.close(); process.exit(1); }
let total = 0;
for (const id of fs.readdirSync(OUT)) if (id.endsWith('.png')) fs.unlinkSync(path.join(OUT, id));
for (const [id, dataUrl] of Object.entries(files || {})) {
  const buf = Buffer.from(String(dataUrl).split(',')[1], 'base64');
  fs.writeFileSync(path.join(OUT, id + '.png'), buf);
  total += buf.length;
}
console.log('generated', Object.keys(files || {}).length, '3D avatar portraits,', (total / 1024).toFixed(0), 'KB ->', OUT);
try { proc.kill(); } catch {}
server.close();
process.exit(0);
