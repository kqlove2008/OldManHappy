// 生成 voice-raw/README.md 与 VOICE-RECORDING-SCRIPT.md（录音台词清单）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, recordingScript } from '../public/shared/characters.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const script = recordingScript();

let md = '# 角色录音台词清单（每角色 29 条）\n\n';
md += '> 当前 `public/audio/voices/` 下是 AI 占位配音（不是本人录音）。\n';
md += '> 把真人录音按下面文件名放到 `voice-raw/<角色id>/<文件名>`，然后运行：\n\n';
md += '```bash\nnode tools/import-voices.mjs\n```\n\n';
md += '支持 mp3 / m4a / wav / ogg / aac / flac；有 ffmpeg 时会自动转成单声道 44.1k MP3 并统一响度。\n';
md += '每条录音建议 1-3 秒，语速自然，文件名必须与下表完全一致（扩展名可变）。\n';

for (const c of script) {
  md += `\n## ${c.name}（${c.id}）\n\n`;
  md += '目录：`voice-raw/' + c.id + '/`\n\n';
  md += '| 文件名 | 使用场景/台词 |\n| --- | --- |\n';
  const labels = getLabels();
  for (const f of c.files) {
    md += `| \`${f.file}\` | ${labels[f.id] || ''}${f.text} |\n`;
  }
}

fs.writeFileSync(path.join(ROOT, 'VOICE-RECORDING-SCRIPT.md'), md, 'utf8');
fs.mkdirSync(path.join(ROOT, 'public'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public', 'voice-script.md'), md, 'utf8');

fs.mkdirSync(path.join(ROOT, 'voice-raw'), { recursive: true });
let readme = '# 真人录音放置目录\n\n';
readme += '每个角色一个文件夹，把录音按 `VOICE-RECORDING-SCRIPT.md` 里的文件名放进来，例如：\n\n';
readme += '```text\nvoice-raw/dongbei_male/hurry.mp3\nvoice-raw/tianjin_female/bomb.mp3\n```\n\n';
readme += '然后运行 `node tools/import-voices.mjs`，脚本会把录音转换并替换到 `public/audio/voices/`。\n';
readme += '没有提供的文件会保留现有 AI 占位音，不会报错。\n';
fs.writeFileSync(path.join(ROOT, 'voice-raw', 'README.md'), readme, 'utf8');
for (const c of CHARACTERS) {
  fs.mkdirSync(path.join(ROOT, 'voice-raw', c.id), { recursive: true });
  const keep = path.join(ROOT, 'voice-raw', c.id, '.gitkeep');
  if (!fs.existsSync(keep)) fs.writeFileSync(keep, '');
}
console.log('written VOICE-RECORDING-SCRIPT.md and voice-raw/README.md');

function getLabels() {
  return {
    sample: '角色试听（选择角色时播放）：',
    hurry: '快捷语音·催快点：',
    fight: '快捷语音·别走继续：',
    praise: '快捷语音·夸对手：',
    grab: '快捷语音·抢地主：',
    pass: '快捷语音/不要：',
    cantbeat: '快捷语音/要不起：',
    bomb: '炸弹：',
    rocket: '王炸：',
    stable: '快捷语音·稳了：',
    thanks: '快捷语音·承让/胜利：',
    again: '快捷语音·再来一局/失败：',
    roast_praise: '快捷语音·夸赞（粗口）：',
    roast_pass: '快捷语音·不要/过（粗口）：',
    roast_cantbeat: '快捷语音·管不住（粗口）：',
    roast_bomb: '快捷语音·炸炸炸（粗口）：',
    start: '其他玩家成为地主时：',
    type_single: '出牌播报：',
    type_pair: '出牌播报：',
    type_trio: '出牌播报：',
    type_trio_single: '出牌播报：',
    type_trio_pair: '出牌播报：',
    type_straight: '出牌播报：',
    type_straight_pair: '出牌播报：',
    type_plane: '出牌播报：',
    type_plane_single: '出牌播报：',
    type_plane_pair: '出牌播报：',
    type_four_two_single: '出牌播报：',
    type_four_two_pair: '出牌播报：'
  };
}
