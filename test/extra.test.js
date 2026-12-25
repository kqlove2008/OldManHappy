import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  XQ_COLS, xqInitialBoard, xqLegalMovesForSeat, xqMovesFrom, xqApplyMove, xqInCheck, xqPickMove,
  xqIndex, GM_SIZE, gmNewBoard, gmIndex, gmFindWin, gmPickMove, gmPickVcf, gmWinPoints,
  goNewBoard, goIndex, goTryMove, goScore, goLegalMoves, goPickMove,
  shNewDeck, shEvaluate, shEvaluatePartial, shCompare, shActions, shPickAction, shCardRank, shCardSuit,
  shFirstSeat, shHandName
} from '../public/shared/extra-rules.js';

/* ================= 规则单测 ================= */
test('象棋：初始局面每方 16 子、车马炮有合法走法、机器人走法合法', () => {
  const b = xqInitialBoard();
  assert.equal(b.length, 90);
  const red = xqLegalMovesForSeat(b, 0);
  const black = xqLegalMovesForSeat(b, 1);
  // 标准初始局面红方共 38 步合法着法（马被己方炮蹩住一角）
  assert.equal(red.length, 38);
  assert.equal(black.length, 38);
  assert.equal(xqInCheck(b, 0), false);
  assert.equal(xqInCheck(b, 1), false);
  // 红兵(0,6) 只能向前到 (0,5)
  const pawn = xqIndex(0, 6);
  assert.deepEqual(xqMovesFrom(b, 0, pawn).map((m) => m.to), [xqIndex(0, 5)]);
  // 红马(1,9) 只能走 (0,7)，因为 (2,7) 被己方炮占住
  const horse = xqMovesFrom(b, 0, xqIndex(1, 9)).map((m) => m.to).sort((a, c) => a - c);
  assert.deepEqual(horse, [xqIndex(0, 7)]);
  // 机器人随机若干步都必须是合法着法
  for (let i = 0; i < 20; i++) {
    const mv = xqPickMove(b, 0, 10);
    assert.ok(red.some((m) => m.from === mv.from && m.to === mv.to));
  }
});

test('象棋：将帅照面非法、蹩马腿/炮翻山/将军判定', () => {
  // 空盘 + 帅(4,9) + 将(4,0) 直接照面：红方任何不挡/不离开的走法非法
  const b = new Array(90).fill('.');
  b[xqIndex(4, 9)] = 'K';
  b[xqIndex(4, 0)] = 'k';
  b[xqIndex(0, 9)] = 'R';
  const mv = xqLegalMovesForSeat(b, 0);
  assert.ok(mv.some((m) => m.from === xqIndex(4, 9)), '帅可以横走离开同列');
  assert.ok(!mv.some((m) => m.from === xqIndex(0, 9) && m.to === xqIndex(0, 0)), '车不能离开4列让将帅照面');
  // 蹩马腿：红马(4,4)，马腿(4,3)有子，则不能跳(3,2)/(5,2)
  const b2 = new Array(90).fill('.');
  b2[xqIndex(4, 9)] = 'K'; b2[xqIndex(3, 0)] = 'k';
  b2[xqIndex(4, 4)] = 'N';
  assert.ok(xqMovesFrom(b2, 0, xqIndex(4, 4)).some((m) => m.to === xqIndex(3, 2)));
  b2[xqIndex(4, 3)] = 'P';
  assert.ok(!xqMovesFrom(b2, 0, xqIndex(4, 4)).some((m) => m.to === xqIndex(3, 2)));
  // 炮翻山吃子：红炮(0,4)，中间(0,2)有子，黑车(0,0)可被吃；无中间子则不能吃
  const b3 = new Array(90).fill('.');
  b3[xqIndex(4, 9)] = 'K'; b3[xqIndex(3, 0)] = 'k';
  b3[xqIndex(0, 4)] = 'C'; b3[xqIndex(0, 0)] = 'r';
  assert.ok(!xqMovesFrom(b3, 0, xqIndex(0, 4)).some((m) => m.to === xqIndex(0, 0)));
  b3[xqIndex(0, 2)] = 'P';
  assert.ok(xqMovesFrom(b3, 0, xqIndex(0, 4)).some((m) => m.to === xqIndex(0, 0)));
  // 将军判定：黑将(4,0)被红车(4,2)直线将军
  const b4 = new Array(90).fill('.');
  b4[xqIndex(4, 9)] = 'K'; b4[xqIndex(4, 0)] = 'k'; b4[xqIndex(4, 2)] = 'R';
  assert.equal(xqInCheck(b4, 1), true);
  assert.equal(xqInCheck(b4, 0), false);
});

test('象棋：吃将/困毙后无子可动方判负', () => {
  const b = new Array(90).fill('.');
  // 黑将(4,0) 被红车(0,0) 与 红车(1,1)? 简化：双车错杀
  b[xqIndex(4, 0)] = 'k';
  b[xqIndex(4, 9)] = 'K';
  b[xqIndex(4, 1)] = 'R'; // 将军；将若吃此车会被 (3,1) 车吃
  b[xqIndex(3, 1)] = 'R';
  b[xqIndex(8, 0)] = 'R'; // 封锁第0行右侧
  const moves = xqLegalMovesForSeat(b, 1);
  assert.equal(moves.length, 0);
});

test('五子棋：横竖斜五连检测、机器人优先连五/堵四', () => {
  const b = gmNewBoard();
  for (let i = 0; i < 5; i++) b[gmIndex(3 + i, 6)] = 1;
  const line = gmFindWin(b, 5, 6, 0);
  assert.ok(line && line.length === 5);
  assert.equal(gmFindWin(b, 5, 6, 1), null);
  // 斜线
  const d = gmNewBoard();
  for (let i = 0; i < 5; i++) d[gmIndex(2 + i, 9 - i)] = 2;
  assert.ok(gmFindWin(d, 4, 7, 1));
  // 空盘从中间附近开局
  const first = gmPickMove(gmNewBoard(), 0, 10);
  assert.ok(first && Math.abs(first.x - 7) <= 1 && Math.abs(first.y - 7) <= 1);
  // 黑棋四连 (3..6,7) 两端空，白棋应堵其中一端；黑棋下一步走另一端
  const e = gmNewBoard();
  for (let i = 0; i < 4; i++) e[gmIndex(3 + i, 7)] = 1;
  const block = gmPickMove(e, 1, 16);
  assert.ok((block.x === 2 || block.x === 7) && block.y === 7);
  // 黑棋自己四连时优先直接成五
  const f = gmNewBoard();
  for (let i = 0; i < 4; i++) f[gmIndex(3 + i, 7)] = 1;
  const win = gmPickMove(f, 0, 16);
  assert.ok((win.x === 2 || win.x === 7) && win.y === 7);
  assert.equal(gmFindWin(f, win.x, win.y, 0)?.length, 5);
});

test('五子棋：竖向/长连/满盘和棋、跳形威胁、等级梯度与冲四做杀（VCF）', () => {
  // 竖向五连与长连（6 子）均判胜
  const v = gmNewBoard();
  for (let i = 0; i < 5; i++) v[gmIndex(9, 2 + i)] = 1;
  assert.equal(gmFindWin(v, 9, 4, 0)?.length, 5);
  const over = gmNewBoard();
  for (let i = 0; i < 6; i++) over[gmIndex(2, 1 + i)] = 2;
  assert.equal(gmFindWin(over, 2, 3, 1)?.length, 6);

  // 跳形识别：白 (4,5)(5,5)(7,5) 下 (8,5) 后形成 4,5,_7,5,8,5，下一手威胁 (6,5)
  const jump = gmNewBoard();
  for (const [x, y] of [[4, 5], [5, 5], [7, 5], [8, 5]]) jump[gmIndex(x, y)] = 2;
  assert.ok(gmWinPoints(jump, 1).some((p) => p.x === 6 && p.y === 5));

  // 满盘且无五连：无点可下（和棋）
  const full = gmNewBoard();
  for (let y = 0; y < GM_SIZE; y++) for (let x = 0; x < GM_SIZE; x++) full[gmIndex(x, y)] = (x + 2 * y) % 4 < 2 ? 1 : 2;
  assert.equal(gmPickMove(full, 0, 16), null);

  // 两步连续冲四杀：白 (7,5) 冲四 → 黑被迫堵 (8,5) → 白 (7,4) 活四
  const vcf = gmNewBoard();
  for (const [x, y] of [[4, 5], [5, 5], [6, 5], [7, 6], [7, 7]]) vcf[gmIndex(x, y)] = 2;
  vcf[gmIndex(3, 5)] = 1;
  assert.equal(gmPickVcf(vcf, 1, 1), null, '深度 1 看不到两步杀');
  assert.deepEqual(gmPickVcf(vcf, 1, 2), { x: 7, y: 5 });
  assert.deepEqual(gmPickMove(vcf, 1, 16), { x: 7, y: 5 });
  // 搜索过程回滚临时落子，不污染棋盘
  assert.equal(vcf[gmIndex(7, 5)], 0);
  assert.equal(vcf[gmIndex(8, 5)], 0);

  // 等级梯度 + 做杀优先于盲堵：白有四三 (7,7) 机会，黑另有活三
  const race = gmNewBoard();
  for (const [x, y] of [[4, 7], [5, 7], [6, 7], [7, 8], [7, 9]]) race[gmIndex(x, y)] = 2;
  race[gmIndex(3, 7)] = 1; // 黑堵白横三左端
  for (const [x, y] of [[4, 10], [5, 10], [6, 10]]) race[gmIndex(x, y)] = 1;
  assert.deepEqual(gmPickMove(race, 1, 3), { x: 7, y: 10 }, '低等级无 VCF，只能先堵黑活三');
  assert.deepEqual(gmPickMove(race, 1, 8), { x: 7, y: 7 }, '中等等级开启 VCF，直接四三做杀');
  assert.deepEqual(gmPickMove(race, 1, 16), { x: 7, y: 7 }, '高等级 VCF 做杀');
});

test('围棋：提子、禁入点、打劫、数子与机器人合法落子', () => {
  const b = goNewBoard();
  // 黑（0,0）仅剩 (0,1) 一气：白下 (0,1) 提掉黑 (0,0)
  b[goIndex(0, 0)] = 1; b[goIndex(1, 0)] = 2;
  const cap = goTryMove(b, goIndex(0, 1), 2);
  assert.equal(cap.ok, true);
  assert.deepEqual(cap.captured, [goIndex(0, 0)]);
  assert.equal(cap.board[goIndex(0, 0)], 0);
  // 禁入点：白子 (0,0)(1,0)? 让黑下(0,0)后无气且不能提子
  const b2 = goNewBoard();
  b2[goIndex(1, 0)] = 2; b2[goIndex(0, 1)] = 2; b2[goIndex(1, 1)] = 2;
  const suicide = goTryMove(b2, goIndex(0, 0), 1);
  assert.equal(suicide.ok, false);
  assert.equal(suicide.reason, 'suicide');
  // 打劫：黑提白一子后形成劫，白不能立即提回原位
  const b3 = goNewBoard();
  // 偏移 (3,3) 的经典劫形：
  //   . X O .
  //   X O . O
  //   . X O .
  for (const [x, y] of [[3, 4], [4, 3], [4, 5]]) b3[goIndex(x, y)] = 1;
  for (const [x, y] of [[4, 4], [5, 3], [5, 5], [6, 4]]) b3[goIndex(x, y)] = 2;
  const koMove = goTryMove(b3, goIndex(5, 4), 1);
  assert.equal(koMove.ok, true);
  assert.deepEqual(koMove.captured, [goIndex(4, 4)]);
  assert.equal(koMove.ko, goIndex(4, 4));
  // 白立即回提 (4,4) 被劫规则禁止；隔一手后可以
  assert.equal(goTryMove(koMove.board, goIndex(4, 4), 2, koMove.ko).reason, 'ko');
  const elsewhere = goTryMove(koMove.board, goIndex(8, 8), 2, koMove.ko);
  assert.equal(elsewhere.ok, true);
  assert.equal(elsewhere.ko, null);
  // 数子：空盘黑 0 + 黑空 0? 空盘全部无主；白贴 6.5 胜
  const emptyScore = goScore(goNewBoard());
  assert.equal(emptyScore.winnerSeat, 1);
  assert.ok(emptyScore.whiteScore > emptyScore.blackScore);
  // 机器人：空盘走天元，之后走法合法
  assert.deepEqual(goPickMove(goNewBoard(), 1, 10), { x: 4, y: 4 });
  const b4 = goNewBoard();
  b4[goIndex(4, 4)] = 1;
  const legal = goLegalMoves(b4, 2, null);
  const mv = goPickMove(b4, 2, 12);
  if (mv) assert.ok(legal.some((m) => m.x === mv.x && m.y === mv.y));
});

test('梭哈：牌型大小、比较、可选动作与机器人动作', () => {
  assert.equal(shNewDeck().length, 52);
  assert.equal(new Set(shNewDeck()).size, 52);
  const cards = (ranks, suit = null) => ranks.map((r, i) => (r - 2) * 4 + (suit == null ? i % 4 : suit));
  // 皇家同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 散牌
  const sf = shEvaluate(cards([10, 11, 12, 13, 14], 0));
  const quads = shEvaluate(cards([9, 9, 9, 9, 14]));
  const full = shEvaluate(cards([8, 8, 8, 3, 3]));
  const flush = shEvaluate(cards([2, 5, 8, 10, 13], 1));
  const straight = shEvaluate(cards([4, 5, 6, 7, 8]));
  const trips = shEvaluate(cards([7, 7, 7, 2, 5]));
  const twoPair = shEvaluate(cards([10, 10, 4, 4, 14]));
  const pair = shEvaluate(cards([12, 12, 3, 6, 9]));
  const high = shEvaluate(cards([2, 5, 8, 10, 14]));
  assert.equal(sf.cat, 8); assert.equal(quads.cat, 7); assert.equal(full.cat, 6);
  assert.equal(flush.cat, 5); assert.equal(straight.cat, 4); assert.equal(trips.cat, 3);
  assert.equal(twoPair.cat, 2); assert.equal(pair.cat, 1); assert.equal(high.cat, 0);
  const ladder = [high, pair, twoPair, trips, straight, flush, full, quads, sf];
  for (let i = 1; i < ladder.length; i++) assert.equal(shCompare(ladder[i], ladder[i - 1]), 1);
  // A2345 最小顺子
  assert.equal(shEvaluate(cards([14, 2, 3, 4, 5])).cat, 4);
  assert.equal(shCompare(shEvaluate(cards([14, 2, 3, 4, 5])), straight), -1);
  // 同牌型比踢脚
  assert.equal(shCompare(pair, shEvaluate(cards([12, 12, 3, 6, 10]))), -1);
  assert.equal(shCompare(shEvaluate(cards([12, 12, 3, 6, 10])), pair), 1);
  // 未满 5 张只判定已成手牌型；提前弃牌摊牌也不会出现“无效”
  assert.equal(shEvaluatePartial(cards([12, 12])).name, '一对');
  assert.equal(shEvaluatePartial(cards([9, 9, 9, 2])).name, '三条');
  assert.equal(shHandName(cards([14, 3])), '散牌');
  assert.equal(shHandName(cards([9, 9])), '一对');
  // 面对已全下的对手只能跟注或弃牌，不能再加注/梭哈
  const vsAllIn = shActions({ stacks: [0, 900], committed: [200, 0], currentBet: 200, raiseCount: 1, finished: false }, 1);
  assert.deepEqual(vsAllIn.actions, ['fold', 'call']);
  assert.equal(vsAllIn.raiseOptions.length, 0);
  // 第二张明牌大的先说话；同点比花色，黑桃大于方块
  const firstHigh = shFirstSeat({ cards: [[cards([3])[0], cards([9], 0)[0]], [cards([4])[0], cards([13], 3)[0]]] });
  assert.equal(firstHigh, 1);
  const firstSuit = shFirstSeat({ cards: [[cards([2])[0], (14 - 2) * 4 + 0], [cards([5])[0], (14 - 2) * 4 + 3]] });
  assert.equal(firstSuit, 0);
  // 动作：新一街从 0 注开始
  const base = { stacks: [950, 950], committed: [0, 0], currentBet: 0, raiseCount: 0, finished: false };
  const info = shActions(base, 0);
  assert.ok(info.actions.includes('check') && info.actions.includes('allin') && !info.actions.includes('fold'));
  assert.equal(info.toCall, 0);
  assert.ok(info.raiseOptions.includes(100));
  const info2 = shActions({ ...base, committed: [0, 100], currentBet: 100, stacks: [950, 850] }, 0);
  assert.ok(info2.actions.includes('fold') && info2.actions.includes('call') && info2.actions.includes('raise'));
  assert.equal(info2.toCall, 100);
  assert.ok(info2.raiseOptions.includes(100), '跟注后仍可再加注 100');
  // 任意合法牌局下机器人动作都必须在可选列表内
  for (let t = 0; t < 50; t++) {
    const deck = shNewDeck();
    const n = 2 + (t % 4);
    const g = {
      cards: [deck.slice(0, n), deck.slice(5, 5 + n)],
      stacks: [100 + Math.floor(Math.random() * 900), 100 + Math.floor(Math.random() * 900)],
      committed: [0, 0], currentBet: 0, raiseCount: 0, finished: false, street: n
    };
    for (const seat of [0, 1]) {
      const act = shPickAction(g, seat, 3 + t % 16);
      assert.ok(act && shActions(g, seat).actions.includes(act.action), JSON.stringify(act));
    }
  }
});

/* ================= 实时大厅联调（WS） ================= */
const require = createRequire(import.meta.url);
const { WebSocket } = require('ws');

test('新增四游戏大厅：入座/补电脑/对弈/结算/离开', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddz-extra-'));
  process.env.DDZ_DATA_DIR = dir;
  const { start } = await import('../server/index.js');
  const hub = await start(0, {
    allowGuest: true,
    extraBotDelayMs: 6,
    extraTurnMs: 4000,
    extraEndResetMs: 70
  });
  const port = hub.server.address().port;
  const url = `ws://127.0.0.1:${port}/ws`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];

  function client(name) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const c = { name, ws, states: {}, tables: {}, left: {}, state: null };
      ws.on('message', (raw, isBin) => {
        if (isBin) return;
        const m = JSON.parse(raw.toString());
        if (m.t === 'error') errors.push(`${name}: ${m.message}`);
        const mm = /^(xq|gm|go|sh)(Tables|State|Left)$/.exec(m.t || '');
        if (!mm) return;
        if (mm[2] === 'Tables') c.tables[mm[1]] = m;
        else if (mm[2] === 'State') { c.states[mm[1]] = m; c.state = m; }
        else c.left[mm[1]] = true;
      });
      ws.on('open', () => resolve(c));
      ws.on('error', reject);
    });
  }
  const send = (c, o) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(o));
  async function waitFor(fn, ms = 3000, label = '') {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (fn()) return; await sleep(8); }
    throw new Error(`timeout ${label} errors=${JSON.stringify(errors)}`);
  }
  const a = await client('A');
  try {
    // 大厅列表：4 个游戏各 4 张桌
    send(a, { t: 'xqList', hall: 1 });
    await waitFor(() => a.tables.xq?.tables?.length === 4, 2000, 'xqList');
    assert.deepEqual(a.tables.xq.tables.map((t) => t.id), [1001, 1002, 1003, 1004]);
    send(a, { t: 'gmList', hall: 1 });
    await waitFor(() => a.tables.gm?.tables?.length === 4, 2000, 'gmList');
    assert.equal(a.tables.gm.tables[0].id, 2001);
    send(a, { t: 'goList', hall: 2 });
    await waitFor(() => a.tables.go?.tables?.length === 4 && a.tables.go.hall === 2, 2000, 'goList');
    assert.equal(a.tables.go.tables[0].id, 3005);
    send(a, { t: 'shList', hall: 1 });
    await waitFor(() => a.tables.sh?.tables?.length === 4, 2000, 'shList');
    assert.equal(a.tables.sh.tables[0].id, 4001);

    // 象棋：入座 -> 准备但缺人不开 -> 补电脑开局 -> 走一步 -> 电脑应招
    send(a, { t: 'xqSit', tableId: 1001, seat: 0 });
    await waitFor(() => a.states.xq?.phase === 'lobby' && a.states.xq.you === 0, 2000, 'xqSit');
    send(a, { t: 'xqReady', on: true });
    await sleep(30);
    assert.equal(a.states.xq.phase, 'lobby');
    send(a, { t: 'xqFillBots' });
    await waitFor(() => a.states.xq.phase === 'playing' && a.states.xq.players.length === 2 && a.states.xq.players[1].isBot, 2000, 'xqStart');
    const board = a.states.xq.game.board;
    const beforeB = a.states.xq.game.board.slice();
    const mv = xqLegalMovesForSeat(beforeB, 0)[0];
    send(a, { t: 'xqMove', from: mv.from, to: mv.to });
    await waitFor(() => a.states.xq.game.lastMove?.seat === 0 && a.states.xq.game.lastMove.from === mv.from, 2000, 'xqMoved');
    // 电脑应招后必须有一个黑子合法落点（或已终局）
    await waitFor(() => a.states.xq.phase === 'ended' || (a.states.xq.game.lastMove?.seat === 1 && a.states.xq.turn === 0), 2500, 'xqBot');
    if (a.states.xq.phase === 'playing') {
      const after = a.states.xq.game.board;
      const changed = after.reduce((n, v, i) => n + (v !== beforeB[i] ? 1 : 0), 0);
      assert.ok(changed >= 2, '电脑应走了一步棋');
    }
    // 离开：回到大厅
    send(a, { t: 'xqLeave' });
    await waitFor(() => a.left.xq, 1500, 'xqLeft');

    // 五子棋
    send(a, { t: 'gmSit', tableId: 2001, seat: 0 });
    await waitFor(() => a.states.gm?.tableId === 2001 && a.states.gm.phase === 'lobby', 2000, 'gmSit');
    send(a, { t: 'gmReady', on: true });
    send(a, { t: 'gmFillBots' });
    await waitFor(() => a.states.gm.phase === 'playing', 2000, 'gmStart');
    assert.equal(a.states.gm.turn, 0);
    send(a, { t: 'gmMove', x: 7, y: 7 });
    await waitFor(() => a.states.gm.game.board[gmIndex(7, 7)] === 1, 1500, 'gmMove');
    await waitFor(() => a.states.gm.phase === 'ended' || (a.states.gm.turn === 0 && a.states.gm.game.board.filter((v) => v).length >= 2), 2500, 'gmBot');
    send(a, { t: 'gmLeave' });
    await waitFor(() => a.left.gm, 1500, 'gmLeft');

    // 围棋：落子、停一手
    send(a, { t: 'goSit', tableId: 3001, seat: 0 });
    await waitFor(() => a.states.go?.tableId === 3001 && a.states.go.phase === 'lobby', 2000, 'goSit');
    send(a, { t: 'goReady', on: true });
    send(a, { t: 'goFillBots' });
    await waitFor(() => a.states.go.phase === 'playing', 2000, 'goStart');
    send(a, { t: 'goMove', x: 4, y: 4 });
    await waitFor(() => a.states.go.game.board[goIndex(4, 4)] === 1, 1500, 'goMove');
    await waitFor(() => a.states.go.phase === 'ended' || (a.states.go.turn === 0 && a.states.go.game.board.filter((v) => v).length >= 2), 2500, 'goBot');
    const turnsBeforePass = a.states.go.game.passes;
    if (a.states.go.phase === 'playing' && a.states.go.turn === 0) {
      send(a, { t: 'goPass' });
      await waitFor(() => a.states.go.phase === 'ended' || a.states.go.game.passes !== turnsBeforePass || a.states.go.turn === 1, 1500, 'goPass');
    }
    send(a, { t: 'goLeave' });
    await waitFor(() => a.left.go, 1500, 'goLeft');

    // 梭哈：跟着/过牌，最终摊牌结算并自动回大厅
    send(a, { t: 'shSit', tableId: 4001, seat: 0 });
    await waitFor(() => a.states.sh?.tableId === 4001 && a.states.sh.phase === 'lobby', 2000, 'shSit');
    send(a, { t: 'shReady', on: true });
    send(a, { t: 'shFillBots' });
    await waitFor(() => a.states.sh.phase === 'playing' && a.states.sh.game && a.states.sh.game.street === 2, 2000, 'shStart');
    assert.equal(a.states.sh.game.cards[0].up.length, 1);
    assert.equal(a.states.sh.game.cards[1].up.length, 1);
    const started = Date.now();
    while (a.states.sh.phase === 'playing' && Date.now() - started < 12000) {
      if (a.states.sh.game.turn === 0) {
        const acts = a.states.sh.game.actions || [];
        const action = acts.includes('check') ? 'check' : acts.includes('call') ? 'call' : 'fold';
        const prev = `${a.states.sh.game.street}:${a.states.sh.game.lastAction}:${a.states.sh.game.turn}:${a.states.sh.phase}`;
        send(a, { t: 'shAction', action });
        await waitFor(
          () => a.states.sh.phase === 'ended' || `${a.states.sh.game.street}:${a.states.sh.game.lastAction}:${a.states.sh.game.turn}:${a.states.sh.phase}` !== prev,
          2500,
          'shAct'
        );
      } else {
        await waitFor(
          () => a.states.sh.phase === 'ended' || a.states.sh.game.turn === 0,
          2500,
          'shTurn'
        );
      }
    }
    const end = a.states.sh;
    assert.equal(end.phase, 'ended');
    assert.ok(end.game && end.game.revealed === true);
    assert.equal(end.game.cards[0].up.length, 4);
    assert.equal(end.game.cards[1].up.length, 4);
    // 自动回大厅后无真人则清空整桌
    send(a, { t: 'shLeave' });
    await waitFor(() => a.left.sh, 1500, 'shLeft');
  } finally {
    try { a.ws.close(); } catch {}
    await hub.close();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
