import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, beats, generateCombos, suggestPlay, smartSelection, hintOptions, inferComboSelection } from '../public/shared/rules.js';

// 取某 rank 的 n 张牌
function ids(rank, n = 1) {
  if (rank === 16) return [52].slice(0, n);
  if (rank === 17) return [53].slice(0, n);
  const base = (rank - 3) * 4;
  return Array.from({ length: n }, (_, i) => base + i);
}

const hand = (...pairs) => pairs.flatMap(([rank, n]) => ids(rank, n));

test('基础牌型', () => {
  assert.equal(analyze(ids(3)).type, 'single');
  assert.equal(analyze(ids(5, 2)).type, 'pair');
  assert.equal(analyze(ids(7, 3)).type, 'trio');
  assert.equal(analyze(hand([3, 3], [4, 1])).type, 'trio_single');
  assert.equal(analyze(hand([3, 3], [4, 2])).type, 'trio_pair');
  assert.equal(analyze(hand([3, 4])).type, 'bomb');
  assert.equal(analyze(hand([16, 1], [17, 1])).type, 'rocket');
});

test('顺子与连对', () => {
  const straight = hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1]);
  assert.equal(analyze(straight).type, 'straight');
  assert.equal(analyze(straight).mainRank, 7);

  const bigStraight = hand([10, 1], [11, 1], [12, 1], [13, 1], [14, 1]);
  assert.equal(analyze(bigStraight).mainRank, 14);

  // 顺子不能带 2
  assert.equal(analyze(hand([11, 1], [12, 1], [13, 1], [14, 1], [15, 1])), null);
  // 少于 5 张不是顺子
  assert.equal(analyze(hand([3, 1], [4, 1], [5, 1], [6, 1])), null);

  assert.equal(analyze(hand([3, 2], [4, 2], [5, 2])).type, 'straight_pair');
  assert.equal(analyze(hand([3, 2], [4, 2])), null);
});

test('飞机与带牌', () => {
  assert.equal(analyze(hand([3, 3], [4, 3])).type, 'plane');
  assert.equal(analyze(hand([3, 3], [4, 3], [5, 1], [6, 1])).type, 'plane_single');
  assert.equal(analyze(hand([3, 3], [4, 3], [5, 2], [6, 2])).type, 'plane_pair');

  // 带单不能是同一个对子
  assert.equal(analyze(hand([3, 3], [4, 3], [5, 2])), null);
  // 不连续的三张不是飞机
  assert.equal(analyze(hand([3, 3], [5, 3])), null);
  // 2 不能进飞机
  assert.equal(analyze(hand([13, 3], [14, 3], [15, 3])), null);
});

test('四带二', () => {
  assert.equal(analyze(hand([3, 4], [4, 1], [5, 1])).type, 'four_two_single');
  assert.equal(analyze(hand([3, 4], [4, 2])).type, 'four_two_single');
  assert.equal(analyze(hand([3, 4], [4, 2], [5, 2])).type, 'four_two_pair');
  // 两个炸弹不能当四带两对
  assert.equal(analyze(hand([3, 4], [4, 4])), null);
});

test('牌型比较', () => {
  const pair5 = analyze(ids(5, 2));
  const pair6 = analyze(ids(6, 2));
  assert.equal(beats(pair6, pair5), true);
  assert.equal(beats(pair5, pair6), false);

  const straight = analyze(hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1]));
  const longer = analyze(hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1]));
  assert.equal(beats(longer, straight), false, '长度不同的顺子不能互压');

  const bomb = analyze(ids(3, 4));
  const bigBomb = analyze(ids(4, 4));
  const rocket = analyze(hand([16, 1], [17, 1]));
  assert.equal(beats(bomb, straight), true);
  assert.equal(beats(bigBomb, bomb), true);
  assert.equal(beats(bomb, bigBomb), false);
  assert.equal(beats(rocket, bigBomb), true);
  assert.equal(beats(bigBomb, rocket), false);
});

test('生成组合与提示出牌', () => {
  const testHand = hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 2], [16, 1], [17, 1]);
  const combos = generateCombos(testHand);
  assert.ok(combos.length > 10);
  for (const item of combos) {
    assert.ok(item.cards.every((id) => testHand.includes(id)));
    assert.ok(item.combo);
  }

  const last = analyze(hand([3, 2], [4, 2], [5, 2]));
  const choice = suggestPlay(hand([8, 2], [9, 2], [10, 2], [3, 1]), last);
  assert.ok(choice);
  assert.equal(beats(choice.combo, last), true);

  const lead = suggestPlay(hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [9, 2]), null);
  assert.ok(lead);
  assert.equal(analyze(lead.cards).type, lead.combo.type);

  assert.equal(suggestPlay(hand([3, 1]), analyze(hand([16, 1], [17, 1]))), null);
});

test('智能选牌：优先三张/对子，单张时找顺子', () => {
  const triple = hand([3, 3], [4, 1], [9, 1]);
  const pickedTriple = smartSelection(triple, ids(3)[0]);
  assert.equal(pickedTriple.length, 3);
  assert.equal(analyze(pickedTriple).type, 'trio');

  const pair = hand([3, 2], [4, 1], [5, 1]);
  const pickedPair = smartSelection(pair, ids(3)[0]);
  assert.equal(analyze(pickedPair).type, 'pair');

  const straight = hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [9, 1]);
  const pickedStraight = smartSelection(straight, ids(5)[0]);
  assert.equal(analyze(pickedStraight).type, 'straight');
  assert.equal(pickedStraight.length, 5);

  const single = hand([3, 1], [9, 1]);
  assert.deepEqual(smartSelection(single, ids(9)[0]), [ids(9)[0]]);
});

test('提示选项可循环：给出所有能管上的牌，而不是只给最小的一张', () => {
  const last = analyze([ids(9)[0]]);
  const options = hintOptions(hand([10, 1], [11, 1], [12, 1], [3, 1]), last);
  assert.equal(options.length, 3);
  assert.deepEqual(
    options.map((o) => o.combo.mainRank),
    [10, 11, 12]
  );
  assert.ok(options.every((o) => beats(o.combo, last)));

  const pairLast = analyze(hand([9, 2]));
  const pairOptions = hintOptions(hand([10, 2], [11, 2], [12, 2], [3, 1]), pairLast);
  assert.equal(pairOptions.length, 3);
  assert.ok(pairOptions.every((o) => o.combo.type === 'pair'));

  const lead = hintOptions(hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1]), null);
  const best = suggestPlay(hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1]), null);
  assert.deepEqual(
    lead[0].cards.slice().sort((a, b) => a - b),
    best.cards.slice().sort((a, b) => a - b)
  );
});

test('压单张优先出天然单张，不先拆对子/三张', () => {
  const lastSix = analyze(ids(6, 1));
  const h1 = hand([7, 2], [10, 1]);
  const first = suggestPlay(h1, lastSix);
  assert.equal(first.cards.length, 1);
  assert.equal(first.combo.mainRank, 10, '有单张10时不应先拆对7');

  const opts1 = hintOptions(h1, lastSix);
  assert.equal(opts1[0].combo.mainRank, 10);
  assert.deepEqual(opts1.map((o) => o.combo.mainRank), [10, 7]);

  const h2 = hand([7, 3], [10, 1], [12, 1]);
  const opts2 = hintOptions(h2, lastSix);
  assert.deepEqual(
    opts2.map((o) => o.combo.mainRank).slice(0, 2),
    [10, 12],
    '先提示所有天然单张（从小到大）'
  );
  assert.equal(opts2[2].combo.mainRank, 7, '天然单张提示完才拆三张7');
});

test('拖选自动识别组合：33445678 识别为顺子 345678', () => {
  const sel = hand([3, 2], [4, 2], [5, 1], [6, 1], [7, 1], [8, 1]);
  const picked = inferComboSelection(sel);
  const combo = analyze(picked);
  assert.ok(combo);
  assert.equal(combo.type, 'straight');
  assert.equal(combo.mainRank, 8);
  assert.equal(picked.length, 6);
  assert.deepEqual(
    picked.map((id) => 3 + Math.floor(id / 4)),
    [8, 7, 6, 5, 4, 3]
  );

  // 已经合法的组合保持不变
  const straight = hand([3, 1], [4, 1], [5, 1], [6, 1], [7, 1]);
  assert.deepEqual(inferComboSelection(straight), analyze(straight).cards);

  // 8 9 10 10 J J Q Q 拖选：应识别成顺子 8 9 10 J Q，而不是 10 10 J J Q Q 连对
  const sel2 = hand([8, 1], [9, 1], [10, 2], [11, 2], [12, 2]);
  const picked2 = inferComboSelection(sel2);
  const combo2 = analyze(picked2);
  assert.ok(combo2);
  assert.equal(combo2.type, 'straight');
  assert.equal(combo2.mainRank, 12);
  assert.equal(picked2.length, 5);
  assert.deepEqual(
    picked2.map((id) => 3 + Math.floor(id / 4)),
    [12, 11, 10, 9, 8]
  );
});
