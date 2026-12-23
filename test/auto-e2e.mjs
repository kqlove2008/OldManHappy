import { WebSocket } from 'ws';
import { start } from '../server/index.js';

const { server, close } = await start(0, { allowGuest: true });
const port = server.address().port;
const url = `ws://127.0.0.1:${port}/ws`;
const clients = [];
let finished = false;
let autoSeen = false;

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function done(code, message) {
  if (finished) return;
  finished = true;
  clearTimeout(timer);
  console.log(message);
  close().then(() => process.exit(code));
}

const timer = setTimeout(() => done(1, 'FAIL: 托管对局超时'), 90000);

for (let i = 0; i < 3; i++) {
  const ws = new WebSocket(url);
  const client = { ws, me: null };
  clients.push(client);

  ws.on('open', () => send(ws, { t: 'join', name: `托管${i}`, mode: 'random' }));
  ws.on('error', (err) => done(1, `FAIL: 连接错误 ${err.message}`));

  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.t !== 'state') return;
    const me = msg.players.find((p) => p.seat === msg.you);
    client.me = me;
    if (me && !me.auto) send(ws, { t: 'auto', on: true });
    if (me && me.auto) autoSeen = true;

    if (msg.phase === 'ended' && msg.result && autoSeen) {
      clearTimeout(timer);
      done(0, `PASS: 三名玩家托管完成整局，赢家座位 ${msg.result.winnerSeat}`);
    }
  });
}
