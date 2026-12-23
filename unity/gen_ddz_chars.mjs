// 用 headless Chrome + Three.js GLTFLoader 从 3D 人物模型渲染斗地主牌局半身立绘（透明 PNG）。
// 用法：node unity/gen_ddz_chars.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');

const PUB = path.resolve('public');
const OUT = path.join(PUB, 'chars');
fs.mkdirSync(OUT, { recursive: true });

// key: 输出文件名；model: public/models/avatars/<id>.glb；yaw: 3/4 侧身角度（弧度）
const CHARS = [
  { key: 'ddz-boy', model: 'boy_sunny', yaw: 0.26, tilt: 0.02, zoom: 1.0 },
  { key: 'ddz-girl-right', model: 'girl_elegant', yaw: -0.3, tilt: -0.03, zoom: 0.98 },
  { key: 'ddz-girl-left', model: 'girl_pink', yaw: 0.34, tilt: 0.03, zoom: 1.02 }
];

const W = 760, H = 920;
const RENDER_HTML = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block}</style></head><body>
<canvas id="c" width="${W}" height="${H}"></canvas>
<script type="module">
import * as THREE from '/vendor/three.module.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
const CHARS = ${JSON.stringify(CHARS)};
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(${W}, ${H}, false); renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xfff6ea, 0x6f8fb8, 1.9));
const key = new THREE.DirectionalLight(0xfff0d6, 3.1); key.position.set(2.6, 4.2, 5.5); scene.add(key);
const fill = new THREE.DirectionalLight(0xbfe4ff, 1.35); fill.position.set(-3.2, 1.6, 3.4); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffd39a, 1.9); rim.position.set(-1.2, 3.0, -3.4); scene.add(rim);
const camera = new THREE.PerspectiveCamera(24, ${W} / ${H}, 0.05, 30);
const loader = new GLTFLoader();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function aimBone(root, boneName, childName, target) {
  const bone = root.getObjectByName(boneName), child = root.getObjectByName(childName);
  if (!bone || !child || !bone.parent) return;
  root.updateMatrixWorld(true);
  const bp = bone.getWorldPosition(new THREE.Vector3()), cp = child.getWorldPosition(new THREE.Vector3());
  const cur = cp.sub(bp).normalize();
  const tgt = new THREE.Vector3(target[0], target[1], target[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(cur, tgt);
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const local = bone.quaternion.clone();
  bone.quaternion.copy(pq.clone().invert()).multiply(q).multiply(pq).multiply(local);
  root.updateMatrixWorld(true);
}
function relaxArms(root) {
  root.updateMatrixWorld(true);
  aimBone(root, 'LeftArm', 'LeftForeArm', [0.22, -1, 0.18]);
  aimBone(root, 'RightArm', 'RightForeArm', [-0.22, -1, 0.18]);
  root.updateMatrixWorld(true);
}

window.__renderChars = async () => {
  const out = {};
  for (const c of CHARS) {
    const gltf = await new Promise((resolve, reject) => loader.load('/models/avatars/' + c.model + '.glb', resolve, undefined, reject));
    const root = gltf.scene;
    scene.add(root);
    root.scale.setScalar(1);
    root.rotation.y = 0;
    root.updateMatrixWorld(true);
    relaxArms(root);
    // 双臂自然下垂后再整体侧身
    root.rotation.y = c.yaw;
    root.rotation.z = c.tilt;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.frustumCulled = false;
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.envMapIntensity = 0.7; m.needsUpdate = true; }
        }
      }
    });
    // 取景：头顶留白，向下到腰胯处（立绘底部被桌面/手牌遮挡）
    const visH = size.y * 0.64 / c.zoom;
    const target = new THREE.Vector3(center.x, box.max.y - visH * 0.5, center.z);
    const dist = (visH * 0.5) / Math.tan(THREE.MathUtils.degToRad(24) / 2);
    camera.position.set(target.x + 0.18, target.y + 0.05, target.z + dist);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    await sleep(50);
    renderer.render(scene, camera);
    out[c.key] = canvas.toDataURL('image/png');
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
    if (u.pathname === '/__chars_render.html') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(RENDER_HTML); return; }
    const file = path.resolve(PUB, '.' + decodeURIComponent(u.pathname));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-char-chrome-'));
const dbgPort = 18350 + Math.floor(Math.random() * 300);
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
await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/__chars_render.html` });
let ready = false;
for (let i = 0; i < 120; i++) { await sleep(150); try { if (await evalJs('!!window.__ready')) { ready = true; break; } } catch {} if (logs.some((l) => /Error|SyntaxError/.test(l))) break; }
if (!ready) { console.error('char render page failed:', logs.slice(0, 8)); try { proc.kill(); } catch {} server.close(); process.exit(1); }
let files;
try { files = await evalJs('window.__renderChars()'); }
catch (e) { console.error('render failed:', e.message, logs.slice(0, 6)); try { proc.kill(); } catch {} server.close(); process.exit(1); }
let total = 0;
for (const [key, dataUrl] of Object.entries(files || {})) {
  const buf = Buffer.from(String(dataUrl).split(',')[1], 'base64');
  fs.writeFileSync(path.join(OUT, key + '.png'), buf);
  total += buf.length;
  console.log('saved', key + '.png', (buf.length / 1024).toFixed(0) + 'KB');
}
console.log('generated', Object.keys(files || {}).length, 'DDZ characters,', (total / 1024).toFixed(0), 'KB ->', OUT);
try { proc.kill(); } catch {}
server.close();
process.exit(0);
