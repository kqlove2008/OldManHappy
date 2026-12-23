import test from 'node:test';
import assert from 'node:assert/strict';
import { __doushouTest as T } from '../server/doushou.js';

const { COLS, ROWS, RED_DEN, BLUE_DEN, RED_TRAPS, BLUE_TRAPS, WATER, initialBoard, legalMovesForPiece, legalMovesForSeat, canCapture, pieceVal, sideOf, rankOf, idx } = T;

// 约定：side/seat 0 = 红方（棋盘下方，先手），side/seat 1 = 蓝方（棋盘上方）
test('斗兽棋初始棋盘 16 子、红蓝各 8 子', () => {
  const b = initialBoard();
  assert.equal(b.filter(Boolean).length, 16);
  assert.equal(b.filter((v) => v && sideOf(v) === 0).length, 8);
  assert.equal(b.filter((v) => v && sideOf(v) === 1).length, 8);
  assert.equal(RED_DEN, idx(8, 3));
  assert.equal(BLUE_DEN, idx(0, 3));
  assert.equal(sideOf(b[idx(6, 0)]), 0); // 红鼠在下
  assert.equal(rankOf(b[idx(6, 0)]), 1);
  assert.equal(sideOf(b[idx(2, 0)]), 1); // 蓝鼠在上
});

test('斗兽棋吃子规则：等级、鼠吃象、陷阱、水域', () => {
  const b = new Array(ROWS * COLS).fill(0);
  const put = (r, c, side, rank) => { b[idx(r, c)] = pieceVal(side, rank); return idx(r, c); };
  // 同级可互吃，低级不能吃高级
  const redDog = put(6, 1, 0, 3);
  const blueDog = put(5, 1, 1, 3);
  const blueLion = put(5, 2, 1, 7);
  assert.equal(canCapture(b, redDog, blueDog), true);
  assert.equal(canCapture(b, blueDog, redDog), true);
  assert.equal(canCapture(b, redDog, blueLion), false);
  // 鼠吃象、象不能吃鼠
  const redRat = put(6, 3, 0, 1);
  const blueElephant = put(5, 3, 1, 8);
  assert.equal(canCapture(b, redRat, blueElephant), true);
  assert.equal(canCapture(b, blueElephant, redRat), false);
  // 对方棋子踩在本方陷阱里，任意己方棋子可吃：蓝象站在红方陷阱 (8,2)，红鼠在 (7,2) 可吃
  const trapCell = idx(8, 2);
  assert.ok(RED_TRAPS.has(trapCell));
  const trappedBlue = put(8, 2, 1, 8);
  const redRat2 = put(7, 2, 0, 1);
  assert.equal(canCapture(b, redRat2, trappedBlue), true);
  assert.equal(canCapture(b, trappedBlue, redRat2), false);
  // 蓝色陷阱同理：红象站在蓝方陷阱 (0,2)，蓝鼠可吃
  const trappedRed = put(0, 2, 0, 8);
  const blueRat2 = put(1, 2, 1, 1);
  assert.equal(canCapture(b, blueRat2, trappedRed), true);
  assert.ok(BLUE_TRAPS.has(idx(0, 2)));
  // 水域：水里的鼠不能吃岸上非鼠；岸上非鼠不能吃水里的鼠
  assert.ok(WATER.has(idx(3, 1)));
  b[idx(3, 1)] = pieceVal(0, 1); // 红鼠在水里
  b[idx(2, 1)] = pieceVal(1, 3); // 蓝狗在岸上
  assert.equal(canCapture(b, idx(3, 1), idx(2, 1)), false);
  assert.equal(canCapture(b, idx(2, 1), idx(3, 1)), false);
  // 水里的鼠可以吃水里的鼠/鱼以外的鼠；同在水里可互吃
  b[idx(3, 2)] = pieceVal(1, 1);
  assert.equal(canCapture(b, idx(3, 1), idx(3, 2)), true);
});

test('斗兽棋走法：狮虎跳河、鼠游水、不能进己方兽穴', () => {
  const b = new Array(ROWS * COLS).fill(0);
  // 红狮在 (2,1)，正下方 (3,1)(4,1)(5,1) 是水，对岸 (6,1)
  const lion = idx(2, 1);
  b[lion] = pieceVal(0, 7);
  const lionMoves = legalMovesForPiece(b, lion);
  assert.ok(lionMoves.includes(idx(6, 1)), '狮子应能跳过整片水域');
  assert.ok(!lionMoves.includes(idx(3, 1)), '狮子不能停在水里');
  // 河中有鼠阻挡时不能跳
  b[idx(4, 1)] = pieceVal(1, 1);
  assert.ok(!legalMovesForPiece(b, lion).includes(idx(6, 1)), '河中有鼠时狮子不能跳');
  b[idx(4, 1)] = 0;
  // 老虎同样可以跳河
  b[lion] = 0;
  b[idx(2, 4)] = pieceVal(0, 6);
  assert.ok(legalMovesForPiece(b, idx(2, 4)).includes(idx(6, 4)), '老虎应能跳过整片水域');
  b[idx(2, 4)] = 0;
  // 老鼠可下水且能从水里游出
  b[idx(2, 2)] = pieceVal(0, 1);
  assert.ok(legalMovesForPiece(b, idx(2, 2)).includes(idx(3, 2)), '老鼠可以进入水域');
  b[idx(2, 2)] = 0;
  b[idx(3, 2)] = pieceVal(0, 1);
  const waterMoves = legalMovesForPiece(b, idx(3, 2));
  assert.ok(waterMoves.includes(idx(2, 2)), '水里的老鼠可以游上岸');
  assert.ok(!waterMoves.includes(idx(6, 2)), '老鼠不能一口气穿过整片水域');
  b[idx(3, 2)] = 0;
  // 不能进入自己的兽穴；可以踏入对方兽穴（获胜）
  b[idx(7, 3)] = pieceVal(0, 7);
  const nearOwn = legalMovesForPiece(b, idx(7, 3));
  assert.ok(!nearOwn.includes(RED_DEN), '不能走进己方兽穴');
  b[idx(1, 3)] = pieceVal(0, 7);
  assert.ok(legalMovesForPiece(b, idx(1, 3)).includes(BLUE_DEN), '可以走进对方兽穴');
});

test('斗兽棋双方开局都有合法走法、陷阱数量正确', () => {
  const b = initialBoard();
  assert.ok(legalMovesForSeat(b, 0).length >= 16, '红方先手开局可走');
  assert.ok(legalMovesForSeat(b, 1).length >= 16, '蓝方开局可走');
  assert.equal(RED_TRAPS.size, 3);
  assert.equal(BLUE_TRAPS.size, 3);
  assert.equal(WATER.size, 12);
});
