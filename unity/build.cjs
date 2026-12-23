// 构建 Unity WebGL 并把产物复制到 public/unity/Build（文件名 ddz_unity.*）。
// 用法: node unity/build.cjs
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const proj = path.join(root, 'unity', 'GameClient');
const unity = process.env.UNITY_EDITOR || 'C:\\Program Files\\Unity\\Hub\\Editor\\2022.3.62f1\\Editor\\Unity.exe';
const log = path.join(process.env.TEMP || '.', 'unity-build.log');

const args = [
  '-batchmode', '-quit',
  '-projectPath', proj,
  '-buildTarget', 'WebGL',
  '-executeMethod', 'BuildWebGL.Build',
  '-logFile', log
];
console.log('Running Unity build...');
const res = spawnSync(unity, args, { stdio: 'ignore', timeout: 900000 });
if (res.status !== 0) {
  console.error('Unity build failed, exit', res.status);
  try {
    const lines = fs.readFileSync(log, 'utf8').split(/\r?\n/);
    console.error(lines.filter((l) => /error|Error|exception|Exception|failed/i.test(l)).slice(-25).join('\n'));
  } catch {}
  process.exit(1);
}
const src = path.join(proj, 'Build', 'WebGL', 'Build');
const dst = path.join(root, 'public', 'unity', 'Build');
fs.mkdirSync(dst, { recursive: true });
const map = {
  'WebGL.data': 'ddz_unity.data',
  'WebGL.framework.js': 'ddz_unity.framework.js',
  'WebGL.wasm': 'ddz_unity.wasm',
  'WebGL.loader.js': 'ddz_unity.loader.js'
};
for (const [from, to] of Object.entries(map)) {
  fs.copyFileSync(path.join(src, from), path.join(dst, to));
}
const stat = fs.readdirSync(dst).map((f) => `${f}:${(fs.statSync(path.join(dst, f)).size / 1024 / 1024).toFixed(2)}MB`);
console.log('WebGL build ok ->', stat.join(', '));
