import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-chk-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import(pathToFileURL(path.resolve('server/index.js')).href);
const { server, close } = await start(0, { allowGuest: true, checkersBotDelayMs: 12, checkersTurnMs: 160, checkersEndResetMs: 150 });
const port = server.address().port; const url = `ws://127.0.0.1:${port}/ws`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const c = { ws, tables: [], states: [], me: null, left: false, raw: [] };
    ws.on('open', () => resolve(c));
    ws.on('error', reject);
    ws.on('message', raw => {
      const m = JSON.parse(raw.toString());
      c.raw.push(m);
      if (m.t === 'chkTables') c.tables = m.tables;
      else if (m.t === 'chkState') { c.states.push(m); c.me = m; }
      else if (m.t === 'chkLeft') c.left = true;
      else if (m.t === 'error') errors.push('error: ' + m.message);
      else if (m.t === 'authError') errors.push('authError: ' + m.message);
    });
  });
}
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
async function waitFor(fn, ms = 8000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await sleep(20); }
  throw new Error('timeout ' + label + ' errors=' + JSON.stringify(errors));
}
const a = await connect(), b = await connect();
send(a, { t: 'register', username: 'chka', password: '1234', nickname: '甲', avatar: 'tiger' });
send(b, { t: 'register', username: 'chkb', password: '1234', nickname: '乙', avatar: 'rabbit' });
await waitFor(() => a.tables.length === 4 && b.tables.length === 4, 3000, 'tables');
if (a.tables.some(t => t.players.length !== 0)) errors.push('tables should start empty');
// 4 tables x 6 seats check summary shape
const t1 = a.tables[0];
send(a, { t: 'chkSit', tableId: t1.id, seat: 0 });
await waitFor(() => a.me && a.me.you === 0 && a.me.phase === 'lobby', 2000, 'a sit');
send(b, { t: 'chkSit', tableId: t1.id, seat: 1 });
await waitFor(() => b.me && b.me.you === 1 && b.me.players.length === 2, 2000, 'b sit');
// seat switch in lobby
send(a, { t: 'chkSit', tableId: t1.id, seat: 5 });
await waitFor(() => a.me && a.me.you === 5 && a.me.players.length === 2 && !a.me.players.some(p => p.seat === 0), 2000, 'a switch seat');
send(a, { t: 'chkSit', tableId: t1.id, seat: 0 });
await waitFor(() => a.me && a.me.you === 0 && a.me.players.length === 2, 2000, 'a switch back');
send(a, { t: 'chkReady', on: true });
send(b, { t: 'chkReady', on: true });
await waitFor(() => a.me && a.me.phase === 'playing' && b.me && b.me.phase === 'playing', 3000, '2p start');
const p2 = a.me;
if (p2.active.join(',') !== '0,1') errors.push('2p active wrong ' + p2.active);
if (p2.board.filter(v => v === 1).length !== 10 || p2.board.filter(v => v === 2).length !== 10) errors.push('2p pieces wrong');
if (p2.turnSeat !== 0) errors.push('2p first turn wrong');
// manual move: bottom front piece 98 -> 91
send(a, { t: 'chkMove', from: 111, to: 102 });
await waitFor(() => a.me && a.me.board[102] === 1 && a.me.board[111] === 0, 1500, 'manual move');
if (a.me.turnSeat !== 1) errors.push('turn should pass to 1 after move');
// invalid move by b should be rejected without crashing
send(b, { t: 'chkMove', from: 0, to: 1 });
await sleep(40);
// a leaves mid-game -> auto continues, b gets state a auto
send(a, { t: 'chkLeave' });
await waitFor(() => a.left && b.me && b.me.players.find(p => p.seat === 0)?.auto === true, 2000, 'a leave auto');
// wait game end via auto moves
await waitFor(() => b.me && b.me.phase === 'ended' && b.me.winnerSeat != null, 20000, '2p ended');
const winner2 = b.me.winnerSeat;
if (winner2 !== 0 && winner2 !== 1) errors.push('2p winner wrong');
await waitFor(() => b.me && b.me.phase === 'lobby', 3000, '2p reset');
if (b.me.players.length !== 1 || b.me.players[0].seat !== 1) errors.push('2p reset players wrong ' + JSON.stringify(b.me.players));
// 6-player bot fill
const c = await connect();
send(c, { t: 'register', username: 'chkc', password: '1234', nickname: '丙', avatar: 'panda' });
await waitFor(() => c.raw.some(m => m.t === 'auth') && c.tables.length === 4, 3000, 'c auth');
send(c, { t: 'chkSit', tableId: 2, seat: 5 });
await waitFor(() => c.me && c.me.you === 5 && c.me.tableId === 2, 2000, 'c sit');
send(c, { t: 'chkReady', on: true });
await waitFor(() => c.me && c.me.players.some((p) => p.seat === 5 && p.ready), 1500, 'c ready');
send(c, { t: 'chkFillBots' });
await waitFor(() => c.me && c.me.phase === 'playing', 3000, 'c 6p start');
const p6 = c.me;
if (p6.players.length !== 6) errors.push('6p player count ' + p6.players.length);
if (p6.active.join(',') !== '0,1,2,3,4,5') errors.push('6p active wrong ' + p6.active);
if (p6.board.filter(Boolean).length !== 60) errors.push('6p board pieces ' + p6.board.filter(Boolean).length);
for (let seat = 0; seat < 6; seat++) {
  if (p6.board.filter(v => v === seat + 1).length !== 10) errors.push('6p pieces seat ' + seat);
}
await waitFor(() => c.me && c.me.phase === 'ended' && c.me.winnerSeat != null, 30000, '6p ended');
const w6 = c.me.winnerSeat;
if (w6 < 0 || w6 > 5) errors.push('6p winner wrong');
await waitFor(() => c.me && c.me.phase === 'lobby', 3000, '6p reset');
if (c.me.players.length !== 1 || c.me.players[0].isBot) errors.push('6p reset should keep only human');
// fake 6 humans on table 3
const humans = [c, a, b];
// a and b were left; reconnect fresh tabs for remaining seats via new clients
const more = [];
for (let i = 0; i < 5; i++) {
  const h = await connect();
  send(h, { t: 'register', username: 'chkh' + i, password: '1234', nickname: '玩家' + i, avatar: 'fox' });
  await waitFor(() => h.raw.some(m => m.t === 'auth') && h.tables.length === 4, 3000, 'h auth');
  more.push(h);
}
const all6 = [c, ...more];
for (let i = 0; i < 6; i++) {
  const h = all6[i];
  if (i > 0) send(h, { t: 'chkSit', tableId: 3, seat: i });
  else { send(h, { t: 'chkLeave' }); await sleep(50); send(h, { t: 'chkSit', tableId: 3, seat: 0 }); }
  await waitFor(() => h.me && h.me.tableId === 3 && h.me.you === i, 2000, 'all6 sit ' + i);
}
for (const h of all6) send(h, { t: 'chkReady', on: true });
await waitFor(() => c.me && c.me.phase === 'playing' && c.me.active.length === 6 && c.me.players.every(p => !p.isBot), 3000, '6 humans start');
if (c.me.board.filter(Boolean).length !== 60) errors.push('6h board pieces');
if (errors.length) { console.error('FAIL:', errors); } else { console.log('PASS: 跳棋大厅 4 桌×6 座，2-6 人开局、补人机、托管、结算重置'); }
for (const h of [a, b, c, ...more]) { try { h.ws.close(); } catch {} }
await close();
process.exit(errors.length ? 1 : 0);



