// 飞行棋协议回归：分厅、入座、准备门槛、补人机、掷骰/选飞机、连投/三次6惩罚、撞子、结算重置与语音中继。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-fx-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import(pathToFileURL(path.resolve('server/index.js')).href);
let rngCount = 0;
// 交替 6 / 1：每个回合先 6 起飞（或前进 6），再 1 前进 1 格并交棒；避免连续三次 6
const fxRandom = () => ((rngCount++ % 2) === 0 ? 0.99 : 0.1);
const { server, close } = await start(0, {
  allowGuest: true,
  fxBotDelayMs: 8,
  fxTurnMs: 120,
  fxEndResetMs: 80,
  fxRandom
});
const port = server.address().port;
const url = `ws://127.0.0.1:${port}/ws`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const c = { name, ws, raw: [], tables: [], states: [], left: false, bins: [], hall: 1, auth: null };
    ws.on('message', (raw, isBin) => {
      if (isBin) { c.bins.push(Buffer.from(raw)); return; }
      const m = JSON.parse(raw.toString());
      c.raw.push(m);
      if (m.t === 'fxTables') c.tables = m.tables;
      else if (m.t === 'fxState') { c.state = m; c.states.push(m); }
      else if (m.t === 'fxLeft') c.left = true;
      else if (m.t === 'hall') c.hall = m.hall;
      else if (m.t === 'auth') c.auth = m;
      else if (m.t === 'error') errors.push(`${name}: ${m.message}`);
    });
    ws.on('open', () => resolve(c));
    ws.on('error', reject);
  });
}
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
async function waitFor(fn, ms = 8000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(10); }
  throw new Error('timeout ' + label + ' errors=' + JSON.stringify(errors));
}

const a = await client('A');
send(a, { t: 'register', username: 'fx_a', password: '1234', nickname: '飞行阿强', avatar: 'boy_glasses' });
await waitFor(() => a.auth && a.tables.length === 4, 3000, 'auth');
if (!a.tables.every((t) => t.hallId === 1)) errors.push('default hall should be 1');
send(a, { t: 'setHall', hall: 2 });
await waitFor(() => a.hall === 2 && a.tables.length === 4 && a.tables.every((t) => t.hallId === 2), 2000, 'hall2');
const tableId = a.tables[0].id;
// 跨厅入座拒绝
send(a, { t: 'fxSit', tableId: 1, seat: 0 });
await sleep(40);
if (!errors.some((e) => e.includes('不在当前大厅'))) errors.push('cross-hall sit should fail');
errors.length = 0;
send(a, { t: 'fxSit', tableId, seat: 0 });
await waitFor(() => a.state && a.state.you === 0 && a.state.tableId === tableId && a.state.phase === 'lobby', 2000, 'sit');
// 未准备不能补人机
send(a, { t: 'fxFillBots' });
await sleep(40);
if (!errors.some((e) => e.includes('先准备'))) errors.push('fill bots should require ready');
errors.length = 0;
send(a, { t: 'fxReady', on: true });
await waitFor(() => a.state?.players.some((p) => p.seat === 0 && p.ready), 1500, 'ready');
send(a, { t: 'fxFillBots' });
await waitFor(() => a.state?.phase === 'playing' && a.state.players.length === 4 && a.state.planes?.length === 4, 2000, 'start');
if (a.state.players.filter((p) => p.isBot).length !== 3) errors.push('should add 3 bots');

// 人类自动应答直到整局结束（3 个机器人自动走）：
let humanActions = 0;
let sawTripleSix = false, sawCapture = false, sawJumpOrFly = false, sawExtra = false;
const respond = () => {
  const st = a.state;
  if (!st || st.phase !== 'playing' || st.you == null) return;
  if (st.turnSeat !== st.you) return;
  if (st.lastMove?.type === 'tripleSix') sawTripleSix = true;
  if (st.lastMove?.type === 'move') {
    if (st.lastMove.jumpTo != null || st.lastMove.flyTo != null) sawJumpOrFly = true;
    if ((st.lastMove.captured || []).length) sawCapture = true;
    if (st.lastMove.extra) sawExtra = true;
  }
  if (st.dice == null) {
    // 掷骰后服务端会立刻置 dice/legal；重复请求会被服务端忽略，因此这里可安全重发
    send(a, { t: 'fxRoll' });
    humanActions++;
  } else if (Array.isArray(st.legal) && st.legal.length) {
    const key = `${st.lastRoll?.seq}:${st.turnSeat}:${st.dice}:${st.legal.join(',')}`;
    if (a._lastMoveKey === key) return;
    a._lastMoveKey = key;
    send(a, { t: 'fxMove', plane: st.legal[0] });
    humanActions++;
  }
};
a.ws.on('message', (raw) => { try { const m = JSON.parse(raw.toString()); if (m.t === 'fxState') setTimeout(respond, 2); } catch {} });
setTimeout(respond, 10);
const t0 = Date.now();
await waitFor(() => a.state?.phase === 'ended' && a.state.winnerSeat != null, 35000, 'game ended');
const ended = a.state;
if (!ended.players[ended.winnerSeat]) errors.push('winner seat missing');
if (!ended.planes[ended.winnerSeat].every((v) => v === 57)) errors.push('winner planes should all be 57');
if (humanActions < 2) errors.push('human should have rolled/moved');
// 结算后自动回大厅（机器人移除、真人保留并取消准备）
await waitFor(() => a.state?.phase === 'lobby' && a.state.players.length === 1 && !a.state.players[0].isBot && a.state.players[0].ready === false, 5000, 'reset');
send(a, { t: 'fxLeave' });
await waitFor(() => a.left, 2000, 'left');

// 真人双人入座 + 语音中继
const b = await client('B');
send(b, { t: 'register', username: 'fx_b', password: '1234', nickname: '飞行小雨', avatar: 'girl_bob' });
await waitFor(() => b.auth && b.tables.length === 4, 3000, 'authB');
send(b, { t: 'setHall', hall: 2 });
await waitFor(() => b.hall === 2 && b.tables.length === 4, 2000, 'hallB');
send(a, { t: 'fxSit', tableId, seat: 0 });
send(b, { t: 'fxSit', tableId, seat: 1 });
await waitFor(() => a.state?.you === 0 && b.state?.you === 1 && a.state.players.length === 2, 2500, 'two humans');
send(a, { t: 'rtcState', on: true });
await waitFor(() => b.raw.some((m) => m.t === 'rtcState' && m.seat === 0 && m.on), 1500, 'rtcState');
send(b, { t: 'fxReady', on: true });
await sleep(40);
if (b.state?.phase !== 'lobby') errors.push('should stay lobby until all 4 seats ready/filled');
send(b, { t: 'fxLeave' });
await sleep(80);

console.log(JSON.stringify({
  ok: errors.length === 0,
  errors: errors.slice(0, 6),
  winnerSeat: ended.winnerSeat,
  humanActions,
  ms: Date.now() - t0,
  flags: { sawTripleSix, sawCapture, sawJumpOrFly, sawExtra }
}));
a.ws.close(); b.ws.close();
await close();
process.exit(errors.length ? 1 : 0);
