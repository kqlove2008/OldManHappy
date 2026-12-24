import { WebSocket } from 'ws';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-lobby-'));
process.env.DDZ_DATA_DIR = dir;
const { start } = await import('../server/index.js');
const { server, close } = await start(0, { allowGuest: true });
const port = server.address().port;
const url = `ws://127.0.0.1:${port}/ws`;
const errors = [];

function connect(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const c = { ws, name, states: [], tables: [], gifts: [], actions: [], notices: [], auth: null, left: false, current: null };
    ws.on('open', () => resolve(c));
    ws.on('error', reject);
    ws.on('message', (raw) => {
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.t === 'state') { c.states.push(m); c.current = m; }
      else if (m.t === 'tables') c.tables = m.tables;
      else if (m.t === 'gift') c.gifts.push(m);
      else if (m.t === 'action') c.actions.push(m);
      else if (m.t === 'notice') c.notices.push(m);
      else if (m.t === 'auth') c.auth = m;
      else if (m.t === 'authError') errors.push('authError ' + m.message);
      else if (m.t === 'error') errors.push('error ' + m.message);
      else if (m.t === 'left') c.left = true;
    });
  });
}
const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 5000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return;
    await sleep(40);
  }
  throw new Error('waitFor timeout ' + label + ' errors=' + JSON.stringify(errors));
}

// 注册两个带虚拟形象的账号
const a = await connect('甲');
const b = await connect('乙');
send(a, { t: 'register', username: '甲甲', password: '1234', nickname: '甲哥', character: 'tianjin_male', avatar: 'boy_sunny' });
send(b, { t: 'register', username: '乙乙', password: '1234', nickname: '乙妹', character: 'tianjin_female', avatar: 'girl_elegant' });
await waitFor(() => a.auth && b.auth, 3000, 'auth');
await waitFor(() => a.tables.length === 8, 3000, 'tables');
if (a.auth.user.avatar !== 'boy_sunny') errors.push('avatar not saved');

// 入座第二张桌子的 0、1 号位
const table2 = a.tables.find((t) => t.tableNo === 2);
send(a, { t: 'sit', tableId: table2.id, seat: 0 });
await waitFor(() => a.current && a.current.phase === 'lobby', 2000, 'a sit');
send(b, { t: 'sit', tableId: table2.id, seat: 1 });
await waitFor(() => b.current && b.current.phase === 'lobby' && b.current.players.length === 2, 2000, 'b sit');
if (a.current.you !== 0 || b.current.you !== 1) errors.push('seat wrong');

// 准备就绪 / 取消
send(a, { t: 'setReady', on: true });
await waitFor(() => a.current.players.some((p) => p.seat === 0 && p.ready), 2000, 'ready');
send(a, { t: 'setReady', on: false });
await waitFor(() => a.current.players.some((p) => p.seat === 0 && !p.ready), 2000, 'unready');

// 动作与赠送撒币
send(a, { t: 'action', seat: 1, action: 'naogua' });
await waitFor(() => b.actions.length === 1, 2000, 'action');
if (b.actions[0].label !== '脑瓜崩' || b.actions[0].fromSeat !== 0 || b.actions[0].toSeat !== 1) errors.push('action payload');

// 已入座时点击同牌桌其他空位可直接换座（无需退出牌桌）
send(a, { t: 'sit', tableId: table2.id, seat: 2 });
await waitFor(() => a.current && a.current.you === 2 && a.current.players.some((p) => p.seat === 2), 2000, 'switch seat');
if (a.current.players.some((p) => p.seat === 0)) errors.push('old seat not freed after switch');
// 换回 0 号位，后续赠送/补人机测试仍按原座位
send(a, { t: 'sit', tableId: table2.id, seat: 0 });
await waitFor(() => a.current && a.current.you === 0 && !a.current.players.some((p) => p.seat === 2), 2000, 'switch seat back');
send(a, { t: 'gift', seat: 1, amount: 500 });
await waitFor(() => a.gifts.length === 1 && b.gifts.length === 1, 2000, 'gift');
if (a.gifts[0].fromCoins !== 9500 || a.gifts[0].toCoins !== 10500) errors.push('gift coins wrong ' + JSON.stringify(a.gifts[0]));
if (b.auth.user.coins !== 10000) { /* auth object is initial snapshot; profile message updates user */ }

// 2 人全部准备后才能申请直接补人机并开局，需对方同意
send(a, { t: 'setReady', on: true });
send(b, { t: 'setReady', on: true });
await waitFor(
  () =>
    a.current.players.some((p) => p.seat === 0 && p.ready) &&
    b.current.players.some((p) => p.seat === 1 && p.ready),
  2000,
  'both ready before bot request'
);
send(a, { t: 'requestBot' });
await waitFor(() => a.current.botRequest && a.current.botRequest.requesterSeat === 0, 2000, 'bot request');
send(b, { t: 'voteBot', approve: true });
await waitFor(() => a.current.phase === 'bid' && b.current.phase === 'bid', 3000, 'game start with bot');
if (a.current.players.length !== 3 || a.current.players.filter((p) => p.isBot).length !== 1) errors.push('bot not filled');

// 中途 A 退出：牌局不销毁，自动托管并继续结算
const beforeGames = 0;
send(a, { t: 'leave' });
await waitFor(() => a.left, 2000, 'a left');
await sleep(600);
if (!b.current || b.current.phase === 'lobby') errors.push('game ended/closed when one player left');

// B 也退出，让牌局在无人观看下自动完成并结算
send(b, { t: 'leave' });
await waitFor(() => b.left, 2000, 'b left');
let settled = false;
for (let i = 0; i < 120; i++) {
  await sleep(200);
  const disk = JSON.parse(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'));
  const ua = disk.users.find((u) => u.username === '甲甲');
  const ub = disk.users.find((u) => u.username === '乙乙');
  if (ua.games >= 1 && ub.games >= 1) { settled = true; break; }
}
if (!settled) errors.push('disconnect/exit game did not settle');
const disk = JSON.parse(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'));
const ua = disk.users.find((u) => u.username === '甲甲');
const ub = disk.users.find((u) => u.username === '乙乙');
console.log('settled users', { a: { coins: ua.coins, games: ua.games, level: ua.level }, b: { coins: ub.coins, games: ub.games, level: ub.level } });

// 单人大厅申请补人机直接开局
const c = await connect('丙');
send(c, { t: 'register', username: '丙丙', password: '1234', character: 'shandong_male', avatar: 'girl_pink' });
await waitFor(() => c.auth && c.tables.length === 8, 3000, 'c auth');
// 切换到 2 号厅后应拿到 2 号厅的 8 张牌桌
send(c, { t: 'setHall', hall: 2 });
await waitFor(() => c.tables.length === 8 && c.tables.every((t) => t.hallId === 2), 3000, 'switch hall 2');
const table3 = c.tables.find((t) => t.tableNo === 3);
send(c, { t: 'sit', tableId: table3.id, seat: 0 });
await waitFor(() => c.current && c.current.phase === 'lobby', 2000, 'c sit');
// 单人也要先准备，才能直接补充人机并开局
send(c, { t: 'setReady', on: true });
await waitFor(() => c.current.players.some((p) => p.seat === 0 && p.ready), 2000, 'c ready');
send(c, { t: 'requestBot' });
await waitFor(() => c.current.phase === 'bid' && c.current.players.length === 3, 3000, 'solo bot start');
if (c.current.players.filter((p) => p.isBot).length !== 2) errors.push('solo not 2 bots');

for (const x of [a, b, c]) x.ws.close();
await close();
fs.rmSync(dir, { recursive: true, force: true });
if (errors.length) {
  console.error('FAIL:', errors.join('; '));
  process.exit(1);
}
console.log('PASS: 大厅入座/准备/动作/赠送/补人机投票/掉线自动结算');


