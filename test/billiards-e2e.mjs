// 台球协议回归：多厅、入座、准备限制、补人机、开球、规则结算、自由球摆位、AI 整局、结算重置、语音中继。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-bl-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import(pathToFileURL(path.resolve('server/index.js')).href);
const { server, close } = await start(0, {
  allowGuest: true,
  blBotDelayMs: 4,
  blTurnMs: 120,
  blEndResetMs: 70
});
const port = server.address().port;
const url = `ws://127.0.0.1:${port}/ws`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const c = { name, ws, raw: [], tables: [], me: null, bins: [], hall: 1, left: false, seqs: [] };
    ws.on('message', (raw, isBin) => {
      if (isBin) { c.bins.push(Buffer.from(raw)); return; }
      const m = JSON.parse(raw.toString());
      c.raw.push(m);
      if (m.t === 'blTables') c.tables = m.tables;
      else if (m.t === 'blState') { c.me = m; if (m.lastShot) c.seqs.push({ seq: m.lastShot.seq, msg: m.lastShot.message, turn: m.turn, phase: m.phase, inHand: m.ballInHand }); }
      else if (m.t === 'blLeft') c.left = true;
      else if (m.t === 'error') errors.push(`${name}: ${m.message}`);
      else if (m.t === 'authError') errors.push(`${name} authError: ${m.message}`);
      else if (m.t === 'hall') c.hall = m.hall;
    });
    ws.on('open', () => resolve(c));
    ws.on('error', reject);
  });
}
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
async function waitFor(fn, ms = 8000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(12); }
  throw new Error('timeout ' + label + ' errors=' + JSON.stringify(errors));
}

const a = await client('A');
send(a, { t: 'register', username: 'bl_a', password: '1234', nickname: '台球甲', avatar: 'tiger' });
await waitFor(() => a.raw.some((m) => m.t === 'auth') && a.tables.length === 4, 3000, 'auth');
if (!a.tables.every((t) => t.hallId === 1)) errors.push('default hall should be 1');
send(a, { t: 'setHall', hall: 2 });
await waitFor(() => a.hall === 2 && a.tables.length === 4 && a.tables.every((t) => t.hallId === 2), 2000, 'hall2');
const tableId = a.tables[0].id; // (2-1)*4+1 = 5
send(a, { t: 'blSit', tableId: 1, seat: 0 });
await sleep(40);
if (!errors.some((e) => e.includes('不在当前大厅'))) errors.push('sit in other hall should fail');
errors.length = 0;
send(a, { t: 'blSit', tableId, seat: 0 });
await waitFor(() => a.me && a.me.you === 0 && a.me.tableId === tableId && a.me.phase === 'lobby', 2000, 'sit');
send(a, { t: 'blFillBots' });
await sleep(40);
if (!errors.some((e) => e.includes('准备后才能'))) errors.push('fill bots should require ready');
errors.length = 0;
send(a, { t: 'blReady', on: true });
await waitFor(() => a.me.players.some((p) => p.seat === 0 && p.ready), 1500, 'ready');
send(a, { t: 'blFillBots' });
await waitFor(() => a.me.phase === 'playing' && a.me.players.length === 2 && a.me.balls?.length === 16 && a.me.turn === 0, 2000, 'start');
if (a.me.balls.filter((b) => b.active).length !== 16) errors.push('should rack 16 balls');
send(a, { t: 'blShot', angle: 0, power: 1 });
await waitFor(() => a.me.lastShot && a.me.lastShot.seq >= 1, 2000, 'break shot');
if (a.me.lastShot.firstContact !== 1) errors.push('break should hit apex ball 1, got ' + a.me.lastShot.firstContact);
// 之后超时由 AI 代打，双方推进整局直到分出胜负
await waitFor(() => a.me.phase === 'ended' && a.me.winnerSeat != null, 60000, 'ended');
const summary = { shots: a.me.shotSeq, winner: a.me.winnerSeat, lastMsg: a.me.lastShot && a.me.lastShot.message };
if (!a.me.balls.every((b) => b.x >= -1 && b.x <= 101 && b.y >= -1 && b.y <= 51)) errors.push('balls out of table bounds');
await waitFor(() => a.me.phase === 'lobby' && a.me.players.length === 1 && !a.me.players[0].isBot && a.me.players[0].ready === false, 3000, 'reset');

// ---- 两个真人：开球、犯规自由球摆位、语音中继 ----
const b = await client('B');
send(b, { t: 'register', username: 'bl_b', password: '1234', nickname: '台球乙', avatar: 'panda' });
await waitFor(() => b.raw.some((m) => m.t === 'auth') && b.tables.length === 4, 3000, 'authB');
send(b, { t: 'setHall', hall: 2 });
await waitFor(() => b.hall === 2 && b.tables.length === 4, 2000, 'hallB');
send(a, { t: 'blLeave' });
await waitFor(() => a.left && a.tables.some((t) => t.id === tableId && t.players.length === 0), 2000, 'leaveA');
await sleep(30);
send(a, { t: 'blSit', tableId, seat: 0 });
send(b, { t: 'blSit', tableId, seat: 1 });
await waitFor(() => a.me?.you === 0 && b.me?.you === 1 && a.me.players.length === 2 && b.me.players.length === 2, 2500, 'two humans');
send(a, { t: 'blReady', on: true });
await sleep(40);
if (a.me.phase !== 'lobby') errors.push('should not start with one ready');
send(b, { t: 'blReady', on: true });
await waitFor(() => a.me.phase === 'playing' && b.me.phase === 'playing' && a.me.turn === 0, 2000, 'start 2 humans');
// 不是自己回合的击球无效
const seqBefore = a.me.shotSeq;
await sleep(20);
send(b, { t: 'blShot', angle: 0.2, power: 0.8 });
await sleep(25);
if (a.me.shotSeq !== seqBefore) errors.push('out-of-turn shot should be ignored');
// A 故意把白球打进左下角袋：空杆+白球落袋 → 犯规，B 获得自由球
send(a, { t: 'blShot', angle: Math.atan2(50 - 25, 0 - 25), power: 0.8 });
await waitFor(() => a.me.shotSeq === seqBefore + 1 && b.me.shotSeq === seqBefore + 1, 2000, 'scratch shot');
if (!a.me.lastShot.potted.includes(0)) errors.push('scratch shot should pot cue ball, potted=' + JSON.stringify(a.me.lastShot.potted));
if (!a.me.lastShot.foul) errors.push('scratch should be foul');
if (a.me.turn !== 1) errors.push('turn should pass to seat 1 after scratch, got ' + a.me.turn);
if (!b.me.ballInHand) errors.push('opponent should get ball in hand after scratch');
if (a.me.players.find((p) => p.seat === 0).auto) errors.push('unexpected auto');
const beforeInHandSeq = b.me.shotSeq;
// B 把白球放到球堆旁边的空位 (66,25)，轻推一下应能碰到 1 号球
send(b, { t: 'blShot', angle: 0, power: 0.22, cueX: 66, cueY: 25 });
await waitFor(() => b.me.shotSeq === beforeInHandSeq + 1, 2000, 'ball-in-hand shot');
if (b.me.lastShot.firstContact !== 1) errors.push('placing cue ball at (66,25) should hit ball 1, got ' + b.me.lastShot.firstContact);
if (b.me.ballInHand) errors.push('ball in hand should be cleared after shooting');
// 语音状态 + 二进制音频中继
send(b, { t: 'rtcState', on: true });
b.ws.send(Buffer.from([9, 8, 7, 6]));
await sleep(120);
const rtcOk = a.raw.some((m) => m.t === 'rtcState' && m.seat === 1 && m.on === true);
const audioOk = a.bins.some((buf) => buf.length === 5 && buf[0] === 1 && buf[1] === 9 && buf[4] === 6);
if (!rtcOk) errors.push('rtcState not relayed');
if (!audioOk) errors.push('rtc audio not relayed');
// 座位1 离开：对局继续托管，大厅摘要隐藏已离开真人
send(b, { t: 'blLeave' });
await waitFor(() => b.left && a.me.players.some((p) => p.seat === 1 && p.auto && !p.online), 2000, 'blue auto');
await waitFor(() => a.tables.some((t) => t.id === tableId && t.players.length === 1 && t.players[0].seat === 0), 2500, 'summary hides left player');

console.log('台球 e2e:', JSON.stringify({ summary, seqs: a.seqs.slice(0, 4), rtcOk, audioOk, errors }));
for (const c of [a, b]) { try { c.ws.close(); } catch {} }
await close();
if (errors.length || !rtcOk || !audioOk) { console.error('FAIL', errors); process.exit(1); }
console.log('台球 e2e 通过');
