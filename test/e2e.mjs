import { WebSocket } from 'ws';
import { start } from '../server/index.js';
import { analyze, suggestPlay } from '../public/shared/rules.js';

const TIMEOUT_MS = 20000;

const { server, close } = await start(0, { allowGuest: true });
const port = server.address().port;
console.log('测试服务器端口:', port);

const clients = [];
let settled = false;
let errors = [];

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function onState(client, s) {
  if (s.phase === 'ended') {
    if (!settled) {
      settled = true;
      // 等三名客户端都收到结算状态，避免结算广播的竞态
      setTimeout(finish, 400);
    }
    return;
  }

  if (s.turn !== s.you) return;

  const key = [
    s.phase,
    s.players.map((p) => p.bid).join(','),
    s.myHand.length,
    s.lastPlay ? s.lastPlay.cards.join(',') : 'lead',
    s.turn
  ].join('|');
  if (client.key === key) return;
  client.key = key;

  if (s.phase === 'bid') {
    const max = s.highestBid.value;
    const value = max < 3 ? 3 : 0;
    send(client.ws, { t: 'bid', value });
    return;
  }

  if (s.phase === 'play') {
    const last = s.lastPlay ? analyze(s.lastPlay.cards) : null;
    const choice = suggestPlay(s.myHand, last);
    if (choice) send(client.ws, { t: 'play', cards: choice.cards });
    else send(client.ws, { t: 'pass' });
  }
}

function finish() {
  const states = clients.map((c) => c.lastState).filter(Boolean);
  const ended = states.filter((s) => s.phase === 'ended' && s.result);
  const first = ended[0];

  const roomIds = new Set(states.map((r) => r.roomId));
  if (roomIds.size !== 1) errors.push('三名玩家不在同一房间');
  if (!first) errors.push('没有结算结果');

  const r = first && first.result;
  if (r) {
    const sum = r.deltas.reduce((a, b) => a + b, 0);
    if (sum !== 0) errors.push(`分数不守恒: ${r.deltas.join(',')}`);
    if (r.deltas.filter((d) => d !== 0).length !== 3) errors.push('结算分数异常');
    if (!states.some((x) => x.you === r.landlordSeat)) errors.push('没有地主座位');
  }

  console.log('结算:', JSON.stringify(r));
  console.log('各玩家最终总分:', states.map((x) => x.players.find((p) => p.seat === x.you).score));

  close().then(() => {
    if (errors.length) {
      console.error('FAIL:', errors.join('; '));
      process.exit(1);
    }
    console.log('PASS: 随机匹配 + 完整对局 + 结算');
    process.exit(0);
  });
}

const timer = setTimeout(() => {
  console.error('TIMEOUT: 对局未在限定时间内结束');
  errors.push('timeout');
  close().then(() => process.exit(1));
}, TIMEOUT_MS);

for (let i = 0; i < 3; i++) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const client = { ws, name: `测试玩家${i + 1}`, key: null, lastState: null };
  clients.push(client);

  ws.on('open', () => {
    send(ws, { t: 'join', name: client.name, mode: 'random' });
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.t === 'state') {
      client.lastState = msg;
      onState(client, msg);
    } else if (msg.t === 'error') {
      errors.push(`服务端错误: ${msg.message}`);
    } else if (msg.t === 'roomClosed') {
      errors.push(`房间被关闭: ${msg.reason}`);
    }
  });

  ws.on('error', (err) => {
    errors.push('连接错误: ' + err.message);
  });
}

process.on('exit', () => clearTimeout(timer));
