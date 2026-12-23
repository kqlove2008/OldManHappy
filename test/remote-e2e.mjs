import { WebSocket } from 'ws';
import { analyze, suggestPlay } from '../public/shared/rules.js';

// 通过 nginx 代理验证公网部署：WS_URL=ws://101.200.170.194/doudizhu/ws npm run sim:remote
const WS_URL = process.env.WS_URL || 'ws://101.200.170.194/doudizhu/ws';
const TIMEOUT_MS = 30000;

const clients = [];
let settled = false;
const errors = [];

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function onState(client, s) {
  if (s.phase === 'ended') {
    if (!settled) {
      settled = true;
      // 等所有客户端都收到结算状态，避免公网延迟造成的竞态
      setTimeout(finish, 500);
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
    send(client.ws, { t: 'bid', value: s.highestBid.value < 3 ? 3 : 0 });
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

  if (!first) errors.push('没有结算结果');
  const roomIds = new Set(states.map((r) => r.roomId));
  if (roomIds.size !== 1) errors.push('三名玩家不在同一房间');
  const r = first && first.result;
  if (r && r.deltas.reduce((a, b) => a + b, 0) !== 0) errors.push('分数不守恒');

  console.log('公网对局结算:', JSON.stringify(r));
  for (const c of clients) c.ws.close();
  setTimeout(() => {
    if (errors.length) {
      console.error('FAIL:', errors.join('; '));
      process.exit(1);
    }
    console.log('PASS: 公网 nginx + WebSocket 完整对局');
    process.exit(0);
  }, 300);
}

const timer = setTimeout(() => {
  console.error('TIMEOUT: 公网对局未在限定时间内结束');
  for (const c of clients) c.ws.close();
  process.exit(1);
}, TIMEOUT_MS);

const RUN_ID = Date.now().toString(36).slice(-6);
for (let i = 0; i < 3; i++) {
  const ws = new WebSocket(WS_URL);
  const client = { ws, name: `rt_${RUN_ID}_${i + 1}`, key: null, lastState: null };
  clients.push(client);

  ws.on('open', () =>
    send(ws, {
      t: 'register',
      username: client.name,
      password: 'test1234',
      character: ['dongbei_male', 'dongbei_female', 'tianjin_male'][i]
    })
  );
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.t === 'auth') {
      send(ws, { t: 'join', name: client.name, mode: 'random' });
    } else if (msg.t === 'authError') {
      errors.push(`注册失败: ${msg.message}`);
    } else if (msg.t === 'state') {
      client.lastState = msg;
      onState(client, msg);
    } else if (msg.t === 'error') {
      errors.push(`服务端错误: ${msg.message}`);
    }
  });
  ws.on('error', (err) => errors.push('连接错误: ' + err.message));
}

process.on('exit', () => clearTimeout(timer));
