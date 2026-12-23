import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const { WebSocket } = require('ws');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-gz-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import(pathToFileURL(path.resolve('server/index.js')).href);
const { server, close } = await start(0, { allowGuest: true, gzBotDelayMs: 8, gzTurnMs: 25, gzRevealMs: 300, gzNextHandMs: 25, gzEndResetMs: 60 });
const port = server.address().port; const url = `ws://127.0.0.1:${port}/ws`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];
async function client(username) {
  const ws = new WebSocket(url);
  const c = { ws, raw: [], tables: [], states: [], me: null, hall: 1 };
  ws.on('message', raw => {
    const m = JSON.parse(raw.toString());
    c.raw.push(m);
    if (m.t === 'gzTables') c.tables = m.tables;
    else if (m.t === 'gzState') { c.states.push(m); c.me = m; }
    else if (m.t === 'error') errors.push(`${username} error: ${m.message}`);
    else if (m.t === 'authError') errors.push(`${username} authError: ${m.message}`);
    else if (m.t === 'hall') c.hall = m.hall;
  });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  send(c, { t: 'register', username, password: '1234', nickname: username, avatar: 'tiger' });
  await waitFor(() => c.raw.some(m => m.t === 'auth') && c.tables.length === 4, 3000, 'auth ' + username);
  return c;
}
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
async function waitFor(fn, ms = 8000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return true; await sleep(15); }
  throw new Error('timeout ' + label + ' errors=' + JSON.stringify(errors));
}
// 4-player standard
const u = [];
for (let i = 0; i < 4; i++) u.push(await client('gz4_' + i));
for (let i = 0; i < 4; i++) { send(u[i], { t: 'gzSit', tableId: 1, seat: i }); await waitFor(() => u[i].me && u[i].me.you === i && u[i].me.players.length >= i + 1, 2000, 'sit4 ' + i); }
// gating fill bots before ready
send(u[0], { t: 'gzFillBots' });
await sleep(30);
if (!errors.some(e => e.includes('准备后才能'))) errors.push('fill bots should require ready');
errors.length = 0;
for (let i = 0; i < 4; i++) send(u[i], { t: 'gzReady', on: true });
await waitFor(() => u[0].me && u[0].me.phase === 'reveal' && u[0].me.handCounts.length === 4 && u[0].me.handCounts.every(c => c === 13), 3000, '4p reveal');
if (u[0].me.handCounts.reduce((a,b)=>a+b,0) !== 52) errors.push('4p cards total');
// find holders of revealable cards
const special = [36, 35, 30, 45];
const holders = {};
for (let i = 0; i < 4; i++) {
  const st = u[i].me;
  for (const v of Object.keys(st.myHands)) for (const c of st.myHands[v]) if (special.includes(c)) holders[c] = { i, hand: Number(v) };
}
let revealedCount = 0;
const cardsToReveal = Object.keys(holders).map(Number).slice(0, 3);
for (const card of cardsToReveal) {
  const h = holders[card];
  send(u[h.i], { t: 'gzReveal', card });
  await sleep(20);
  revealedCount++;
}
await waitFor(() => u[0].me.revealed.length === 4, 1500, '3 reveals auto 4th');
for (let i = 0; i < 4; i++) send(u[i], { t: 'gzRevealDone' });
await waitFor(() => u[0].me.phase === 'play', 2000, '4p play');
// first leader must hold C2 and must play C2
const st4 = u[0].me;
let c2Owner = -1, c2Hand = -1;
for (let i = 0; i < 4; i++) for (const v of Object.keys(u[i].me.myHands)) if (u[i].me.myHands[v].includes(50)) { c2Owner = i; c2Hand = Number(v); }
if (st4.forcedCard !== 50) errors.push('forced card should be C2');
if (st4.turnHand !== c2Hand) errors.push('first leader should hold C2');
// invalid lead (not C2) should be rejected
const otherCard = u[c2Owner].me.myHands[c2Hand].find(c => c !== 50);
send(u[c2Owner], { t: 'gzPlay', card: otherCard });
await sleep(30);
if (u[0].me.trick.length !== 0) errors.push('must lead C2 first');
send(u[c2Owner], { t: 'gzPlay', card: 50 });
await waitFor(() => u[0].me.trick.length === 1 || u[0].me.phase !== 'play', 1000, 'C2 played');
// wait for hand finished -> next hand or match ended; check result
await waitFor(() => u[0].me.lastResult && (u[0].me.phase === 'handEnded' || u[0].me.phase === 'ended' || u[0].me.phase === 'reveal' || u[0].me.phase === 'play'), 8000, '4p hand result');
const r4 = u[0].me.lastResult;
if (!r4 || r4.handScores.length !== 4 || r4.basicScores.length !== 4) errors.push('4p result shape');
if (u[0].me.cumulative.length !== 4) errors.push('4p cumulative shape');
// wait for second hand to start or match ended
await waitFor(() => (u[0].me.handIndex >= 2) || u[0].me.phase === 'ended' || (u[0].me.lastResult && u[0].me.lastResult.matchEnded), 5000, '4p next hand');
// 3-player
const t3 = [await client('gz3_0'), await client('gz3_1'), await client('gz3_2')];
for (let i = 0; i < 3; i++) { send(t3[i], { t: 'gzSit', tableId: 2, seat: i }); await waitFor(() => t3[i].me && t3[i].me.tableId === 2 && t3[i].me.you === i && t3[i].me.players.length >= i + 1, 2000, 'sit3 ' + i); }
for (let i = 0; i < 3; i++) send(t3[i], { t: 'gzReady', on: true });
await waitFor(() => t3[0].me && t3[0].me.phase === 'play' && t3[0].me.n === 3, 3000, '3p play');
const st3 = t3[0].me;
if (st3.handCounts.length !== 3 || st3.handCounts.some(c => c !== 17)) errors.push('3p hand counts ' + JSON.stringify(st3.handCounts));
if (st3.handCounts.reduce((a,b)=>a+b,0) !== 51) errors.push('3p total 51');
if (st3.forcedCard !== 0) errors.push('3p forced S3');
let s3Owner = -1, s3Hand = -1;
for (let i = 0; i < 3; i++) for (const v of Object.keys(t3[i].me.myHands)) if (t3[i].me.myHands[v].includes(0)) { s3Owner = i; s3Hand = Number(v); }
if (st3.turnHand !== s3Hand) errors.push('3p leader should hold S3');
// play S3 then let auto finish?
send(t3[s3Owner], { t: 'gzPlay', card: 0 });
await sleep(50);
await waitFor(() => t3[0].me.lastResult || t3[0].me.phase === 'handEnded' || t3[0].me.handIndex > 1, 8000, '3p hand result');
if (!t3[0].me.lastResult || t3[0].me.lastResult.handScores.length !== 3) errors.push('3p result shape');
// 2-player variant
const p2 = [await client('gz2_0'), await client('gz2_1')];
send(p2[0], { t: 'gzSit', tableId: 3, seat: 0 });
await waitFor(() => p2[0].me && p2[0].me.tableId === 3 && p2[0].me.you === 0, 2000, '2p sit0');
send(p2[1], { t: 'gzSit', tableId: 3, seat: 3 });
await waitFor(() => p2[1].me && p2[1].me.tableId === 3 && p2[1].me.you === 1 && p2[1].me.players.length === 2, 2000, '2p sit1');
send(p2[0], { t: 'gzReady', on: true }); send(p2[1], { t: 'gzReady', on: true });
await waitFor(() => p2[0].me && p2[0].me.phase === 'play' && p2[0].me.n === 2, 3000, '2p play');
const st2 = p2[0].me;
if (st2.handCount !== 4 || st2.handCounts.length !== 4 || st2.handCounts.some(c => c !== 13)) errors.push('2p hands ' + JSON.stringify(st2.handCounts));
if (st2.handSeats.join(',') !== '0,1,0,1') errors.push('2p handSeats ' + st2.handSeats);
if (Object.keys(st2.myHands).sort().join(',') !== '0,2') errors.push('2p myHands keys p0 ' + Object.keys(st2.myHands));
if (Object.keys(p2[1].me.myHands).sort().join(',') !== '1,3') errors.push('2p myHands keys p1 ' + Object.keys(p2[1].me.myHands));
if (st2.forcedCard !== 50) errors.push('2p forced C2');
let c2Owner2 = -1, c2Hand2 = -1;
for (let i = 0; i < 2; i++) for (const v of Object.keys(p2[i].me.myHands)) if (p2[i].me.myHands[v].includes(50)) { c2Owner2 = i; c2Hand2 = Number(v); }
if (st2.turnHand !== c2Hand2) errors.push('2p leader should hold C2');
// non-controller wrong player cannot play
send(p2[1 - c2Owner2], { t: 'gzPlay', card: 50 });
await sleep(20);
send(p2[c2Owner2], { t: 'gzPlay', card: 50 });
await waitFor(() => p2[0].me.lastResult || p2[0].me.phase === 'handEnded' || p2[0].me.phase === 'ended' || p2[0].me.handIndex > 1, 10000, '2p hand result');
const r2 = p2[0].me.lastResult;
if (!r2 || r2.handScores.length !== 2 || r2.basicScores.length !== 4) errors.push('2p result shape');
else if (r2.handScores[0] + r2.handScores[1] !== 0) errors.push('2p zero-sum delta');
// 6-hall switch + bot fill gating
const b = await client('gzbot');
send(b, { t: 'setHall', hall: 2 });
await waitFor(() => b.hall === 2 && b.tables.length === 4 && b.tables[0].hallId === 2, 2000, 'setHall 2');
send(b, { t: 'gzSit', tableId: b.tables[0].id, seat: 1 });
await waitFor(() => b.me && b.me.tableId === b.tables[0].id && b.me.hallId === 2, 2000, 'sit hall2');
// 单人也要先准备，再直接补充人机并开局
send(b, { t: 'gzReady', on: true });
await waitFor(() => b.me && b.me.players.some((p) => p.seat === 1 && p.ready), 1500, 'gzbot ready');
send(b, { t: 'gzFillBots' });
await waitFor(() => b.me && b.me.players.length === 4 && b.me.n === 4 && (b.me.phase === 'reveal' || b.me.phase === 'play'), 3000, 'bot fill 4p');
await waitFor(() => b.me.phase === 'play', 2500, 'reveal timeout to play');
if (errors.length) { console.error('FAIL:', errors); } else { console.log('PASS: 拱猪厅 6厅×4桌×4座，2/3/4人规则、亮牌、对家差值、补人机与多厅切换'); }
for (const c of [...u, ...t3, ...p2, b]) { try { c.ws.close(); } catch {} }
await close();
process.exit(errors.length ? 1 : 0);



