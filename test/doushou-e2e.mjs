// 斗兽棋协议回归：多厅、入座、准备限制、补人机开局、AI 完整对局、结算重置、RTC 语音中继。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-ds-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import(pathToFileURL(path.resolve('server/index.js')).href);
const { server, close } = await start(0, {
  allowGuest: true,
  dsBotDelayMs: 3,
  dsTurnMs: 8,
  dsEndResetMs: 80,
  checkersBotDelayMs: 10,
  checkersTurnMs: 60,
  checkersEndResetMs: 50
});
const port = server.address().port;
const url = `ws://127.0.0.1:${port}/ws`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const c = { name, ws, raw: [], tables: [], me: null, bins: [], hall: 1, left: false };
    ws.on('message', (raw, isBin) => {
      if (isBin) { c.bins.push(Buffer.from(raw)); return; }
      const m = JSON.parse(raw.toString());
      c.raw.push(m);
      if (m.t === 'dsTables') c.tables = m.tables;
      else if (m.t === 'dsState') { c.me = m; c.states = c.states || []; c.states.push(m); }
      else if (m.t === 'dsLeft') c.left = true;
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

// --- 多厅 + 入座 ---
const a = await client('A');
send(a, { t: 'register', username: 'ds_a', password: '1234', nickname: '斗兽甲', avatar: 'tiger' });
await waitFor(() => a.raw.some((m) => m.t === 'auth') && a.tables.length === 4, 3000, 'auth');
if (!a.tables.every((t) => t.hallId === 1)) errors.push('default hall should be 1');
send(a, { t: 'setHall', hall: 3 });
await waitFor(() => a.hall === 3 && a.tables.length === 4 && a.tables.every((t) => t.hallId === 3), 2000, 'hall3');
const tableId = a.tables[0].id;
// 跨厅入座被拒绝
send(a, { t: 'dsSit', tableId: 1, seat: 0 });
await sleep(40);
if (!errors.some((e) => e.includes('不在当前大厅'))) errors.push('sit in other hall should fail');
errors.length = 0;
send(a, { t: 'dsSit', tableId, seat: 0 });
await waitFor(() => a.me && a.me.you === 0 && a.me.tableId === tableId && a.me.phase === 'lobby', 2000, 'sit');
// 未准备时禁止直接补人机
send(a, { t: 'dsFillBots' });
await sleep(40);
if (!errors.some((e) => e.includes('准备后才能'))) errors.push('fill bots should require ready');
errors.length = 0;
send(a, { t: 'dsReady', on: true });
await waitFor(() => a.me.players.some((p) => p.seat === 0 && p.ready), 1500, 'ready');
send(a, { t: 'dsFillBots' });
await waitFor(() => a.me.phase === 'playing' && a.me.players.length === 2 && a.me.board.filter(Boolean).length === 16 && a.me.turnSeat === 0, 2000, 'start');
if (a.me.players.filter((p) => p.isBot).length !== 1) errors.push('should add exactly 1 bot');

// 红方先走一步合法棋：选一个合法走法提交
const firstLegal = a.me.legal[0];
if (!firstLegal) errors.push('no legal move for red');
send(a, { t: 'dsMove', from: firstLegal.from, to: firstLegal.to });
await waitFor(() => a.me.turnSeat === 1 && a.me.board[firstLegal.from] === 0 && a.me.board[firstLegal.to] !== 0, 2000, 'human move');
// 非法走棋被拒绝（不是自己的棋）
send(a, { t: 'dsMove', from: a.me.board.findIndex((v) => v && v <= 8), to: firstLegal.from });
await sleep(30);
// 之后交给 AI 完成整局
await waitFor(() => a.me.phase === 'ended' && a.me.winnerSeat != null, 40000, 'ended');
const winner = a.me.winnerSeat;
const winnerIsBot = a.me.players.find((p) => p.seat === winner)?.isBot;
// 结算后自动重置，人机退出、真人保留且取消准备
await waitFor(() => a.me.phase === 'lobby' && a.me.players.length === 1 && !a.me.players[0].isBot && a.me.players[0].ready === false, 3000, 'reset');

// --- 双人真人对战 + RTC 语音中继 ---
const b = await client('B');
send(b, { t: 'register', username: 'ds_b', password: '1234', nickname: '斗兽乙', avatar: 'panda' });
await waitFor(() => b.raw.some((m) => m.t === 'auth') && b.tables.length === 4, 3000, 'authB');
send(b, { t: 'setHall', hall: 3 });
await waitFor(() => b.hall === 3 && b.tables.length === 4, 2000, 'hallB');
send(a, { t: 'dsLeave' });
await waitFor(() => a.left && a.tables.some((t) => t.id === tableId && t.players.length === 0), 2000, 'leaveA');
await sleep(30);
send(a, { t: 'dsSit', tableId, seat: 0 });
send(b, { t: 'dsSit', tableId, seat: 1 });
await waitFor(() => a.me?.you === 0 && b.me?.you === 1 && a.me.players.length === 2 && b.me.players.length === 2, 2500, 'two humans');
send(a, { t: 'dsReady', on: true });
await sleep(40);
if (a.me.phase !== 'lobby') errors.push('should not start with one ready');
send(b, { t: 'dsReady', on: true });
await waitFor(() => a.me.phase === 'playing' && b.me.phase === 'playing' && a.me.turnSeat === 0, 2000, 'start 2 humans');
// 红方走一步后轮到蓝方
const mvA = a.me.legal[0];
send(a, { t: 'dsMove', from: mvA.from, to: mvA.to });
await waitFor(() => b.me?.turnSeat === 1 && b.me.legal.length > 0, 2000, 'blue turn');
// 蓝方吃掉或走一步
const mvB = b.me.legal[0];
send(b, { t: 'dsMove', from: mvB.from, to: mvB.to });
await waitFor(() => a.me?.turnSeat === 0, 2000, 'red turn again');
// 语音状态与二进制音频中继
send(a, { t: 'rtcState', on: true });
a.ws.send(Buffer.from([9, 8, 7, 6]));
await sleep(120);
const rtcOk = b.raw.some((m) => m.t === 'rtcState' && m.seat === 0 && m.on === true);
const audioOk = b.bins.some((buf) => buf.length === 5 && buf[0] === 0 && buf[1] === 9 && buf[4] === 6);
if (!rtcOk) errors.push('rtcState not relayed');
if (!audioOk) errors.push('rtc audio not relayed');
// 蓝方中途离开：对局继续自动托管，大厅摘要中不再显示已离开真人
send(b, { t: 'dsLeave' });
await waitFor(() => b.left && a.me.players.some((p) => p.seat === 1 && p.auto && !p.online), 2000, 'blue auto');
await waitFor(() => a.tables.some((t) => t.id === tableId && t.players.length === 1 && t.players[0].seat === 0), 2500, 'summary hides left player');

console.log('斗兽棋 e2e:', JSON.stringify({ winner, winnerIsBot, rtcOk, audioOk, errors }));
for (const c of [a, b]) { try { c.ws.close(); } catch {} }
await close();
if (errors.length || !rtcOk || !audioOk) { console.error('FAIL', errors); process.exit(1); }
console.log('斗兽棋 e2e 通过');
