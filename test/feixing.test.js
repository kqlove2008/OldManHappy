import test from 'node:test';
import assert from 'node:assert/strict';
import { FX_RULES, loopCell, resolveMove, computeLegalMoves } from '../server/feixing.js';

const emptyPlanes = () => [[-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]];

test('feixing: launch only on 6 and lands on own start cell', () => {
  const planes = emptyPlanes();
  assert.equal(resolveMove(planes, 0, 0, 5), null);
  const mv = resolveMove(planes, 0, 0, 6);
  assert.ok(mv && mv.launch);
  assert.equal(mv.to, 0);
  assert.equal(mv.cell, loopCell(0, 0));
  assert.equal(loopCell(0, 0), 0);
  assert.equal(loopCell(1, 0), 13);
  assert.equal(loopCell(2, 0), 26);
  assert.equal(loopCell(3, 0), 39);
});

test('feixing: landing on own color jumps 4, flight cells fly 12, no jump into home', () => {
  const planes = emptyPlanes();
  planes[0][0] = 0;
  // 0 + 4 = 4（自己颜色，非飞行格）→ 跳到 8
  let mv = resolveMove(planes, 0, 0, 4);
  assert.equal(mv.landing, 4);
  assert.equal(mv.jumpTo, 8);
  assert.equal(mv.flyTo, null);
  assert.equal(mv.to, 8);
  // 12 + 4 = 16（飞行格）→ 直飞 28
  planes[0][0] = 12;
  mv = resolveMove(planes, 0, 0, 4);
  assert.equal(mv.landing, 16);
  assert.equal(mv.jumpTo, null);
  assert.equal(mv.flyTo, 28);
  assert.equal(mv.to, 28);
  // 32 相对起飞点也是飞行格 → 44
  planes[1][0] = 32;
  mv = resolveMove(planes, 1, 0, 3);
  assert.equal(mv.landing, 35);
  assert.equal(mv.jumpTo, null);
  assert.equal(mv.to, 35);
  planes[1][0] = 30;
  mv = resolveMove(planes, 1, 0, 2);
  assert.equal(mv.landing, 32);
  assert.equal(mv.flyTo, 44);
  // 48 + 4 = 52 已进入终点跑道，不再跳格
  planes[0][0] = 48;
  mv = resolveMove(planes, 0, 0, 4);
  assert.equal(mv.to, 52);
  assert.equal(mv.jumpTo, null);
});

test('feixing: exact roll to finish and overshoot rejected', () => {
  const planes = emptyPlanes();
  planes[0][0] = 57;
  assert.equal(resolveMove(planes, 0, 0, 1), null);
  planes[0][0] = 55;
  assert.equal(resolveMove(planes, 0, 0, 3), null);
  const mv = resolveMove(planes, 0, 0, 2);
  assert.equal(mv.to, 57);
  planes[1][0] = 51;
  const enterHome = resolveMove(planes, 1, 0, 5);
  assert.equal(enterHome.to, 56);
  // 进度 51 是环线最后一步，52 起进入终点跑道
  planes[1][0] = 50;
  const mv2 = resolveMove(planes, 1, 0, 2);
  assert.equal(mv2.to, 52);
});

test('feixing: bumping captures all opponent planes on the landing loop cell, not own stack', () => {
  const planes = emptyPlanes();
  planes[0][0] = 0; // 环线 0
  planes[1][0] = 26; // seat1: 13+26=39%52=39
  planes[2][0] = 0; // seat2: 26+? 0 => 26
  // 让 seat1 和 seat2 的飞机都落在 seat0 的目标格：seat0 走 4 → 落 4 jump→8 → cell 8
  // seat1 位于进度 21：13+21=34%52=34；26+21=47? 需要 cell 8：seat1 progress = (8-13+52)%52=47
  planes[1][0] = 47;
  planes[1][1] = 47; // 同格叠子
  // seat2: progress = (8-26+52)%52=34
  planes[2][0] = 34;
  const mv = resolveMove(planes, 0, 0, 4); // landing 4 jump 8, cell=8
  assert.equal(mv.to, 8);
  assert.equal(mv.cell, 8);
  assert.equal(mv.captures.length, 3);
  assert.ok(mv.captures.some((c) => c.seat === 1 && c.plane === 0));
  assert.ok(mv.captures.some((c) => c.seat === 1 && c.plane === 1));
  assert.ok(mv.captures.some((c) => c.seat === 2 && c.plane === 0));
  // 同色叠子不互相吃
  planes[0][1] = 0;
  const own = resolveMove(planes, 0, 0, 4);
  assert.ok(!own.captures.some((c) => c.seat === 0));
});

test('feixing: legal moves respect hangar, exact home and max 4 planes', () => {
  const planes = emptyPlanes();
  assert.equal(computeLegalMoves(planes, 0, 5).length, 0);
  assert.equal(computeLegalMoves(planes, 0, 6).length, 4);
  planes[0] = [0, 0, 57, 56];
  assert.equal(computeLegalMoves(planes, 0, 1).length, 3);
  assert.equal(computeLegalMoves(planes, 0, 2).length, 2); // 0->2(same? 2 not own) and 56->58 invalid => actually 0>2? jump? landing2 not own no jump; plane1 same; wait 0+2=2 not own, legal; second 0 plane; plane57 no; plane56+2 >57 no => 2
});
