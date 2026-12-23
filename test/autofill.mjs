import { WebSocket } from 'ws';
import { start } from '../server/index.js';

// 用较短的等待时间验证「超时自动补机器人」
const { server, close } = await start(0, { matchWaitMs: 600, allowGuest: true });
const port = server.address().port;
console.log('测试服务器端口:', port);

const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
let done = false;

const timer = setTimeout(() => {
  console.error('FAIL: 等待超时，没有自动匹配到机器人');
  close().then(() => process.exit(1));
}, 5000);

ws.on('open', () => {
  ws.send(JSON.stringify({ t: 'join', name: '独行玩家', mode: 'random' }));
});

ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString());
  if (msg.t === 'state' && !done) {
    done = true;
    const bots = msg.players.filter((p) => p.isBot).length;
    const humans = msg.players.filter((p) => !p.isBot).length;
    console.log('收到开局状态:', {
      phase: msg.phase,
      players: msg.players.map((p) => `${p.name}${p.isBot ? '(bot)' : ''}`)
    });
    const ok = msg.players.length === 3 && humans === 1 && bots === 2;
    clearTimeout(timer);
    close().then(() => {
      if (!ok) {
        console.error('FAIL: 超时后没有补足 2 个机器人');
        process.exit(1);
      }
      console.log('PASS: 20 秒（测试 600ms）未匹配到真人，自动补充机器人开局');
      process.exit(0);
    });
  }
});

ws.on('error', (err) => {
  console.error('FAIL: 连接错误', err.message);
  clearTimeout(timer);
  close().then(() => process.exit(1));
});
