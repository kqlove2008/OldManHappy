// 把真人录音导入为游戏角色语音。
// 用法：node tools/import-voices.mjs
// 将 mp3/m4a/wav/ogg 放进 voice-raw/<角色id>/<语音id>.<扩展名>，运行后自动转码为
// public/audio/voices/<角色id>/<语音id>.mp3（单声道 44.1k，响度统一）；没有提供的文件保留现有 AI 占位音。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, RECORDING_LINE_IDS } from '../public/shared/characters.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'voice-raw');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'voices');
const EXTS = ['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac'];

function findInput(characterId, lineId) {
  const dir = path.join(RAW_DIR, characterId);
  for (const ext of EXTS) {
    const file = path.join(dir, `${lineId}${ext}`);
    if (fs.existsSync(file) && fs.statSync(file).size > 500) return file;
  }
  return null;
}

function hasFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return r.status === 0;
}

const useFfmpeg = hasFfmpeg();
console.log(useFfmpeg ? '使用 ffmpeg 转码' : '未检测到 ffmpeg：仅支持直接复制 mp3 文件');

let converted = 0;
let copied = 0;
let missing = 0;

for (const c of CHARACTERS) {
  const outDir = path.join(OUT_DIR, c.id);
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(path.join(RAW_DIR, c.id), { recursive: true });
  for (const lineId of RECORDING_LINE_IDS) {
    const input = findInput(c.id, lineId);
    const out = path.join(outDir, `${lineId}.mp3`);
    if (!input) {
      missing += 1;
      continue;
    }
    if (useFfmpeg) {
      const r = spawnSync(
        'ffmpeg',
        [
          '-y',
          '-i',
          input,
          '-ac',
          '1',
          '-ar',
          '44100',
          '-b:a',
          '96k',
          '-af',
          'loudnorm=I=-16:TP=-1.5:LRA=11',
          out
        ],
        { stdio: 'ignore' }
      );
      if (r.status === 0) {
        converted += 1;
        console.log(`转换 ${c.id}/${lineId}.mp3 <- ${path.basename(input)}`);
      } else {
        console.warn(`转换失败：${input}`);
        missing += 1;
      }
    } else if (path.extname(input).toLowerCase() === '.mp3') {
      fs.copyFileSync(input, out);
      copied += 1;
      console.log(`复制 ${c.id}/${lineId}.mp3`);
    } else {
      console.warn(`需要 ffmpeg 才能转换：${input}`);
      missing += 1;
    }
  }
}

console.log(`\n完成：转换 ${converted}，复制 ${copied}，未提供（保留 AI 占位音）${missing}`);
if (missing > 0) {
  console.log('提示：VOICE-RECORDING-SCRIPT.md 里列出了全部 100 条文件名与台词。');
}
