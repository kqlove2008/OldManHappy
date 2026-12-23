import test from 'node:test';
import assert from 'node:assert/strict';
import { BL, rackBalls, simulateShot, ballGroup, respotCue, respotEight } from '../public/shared/billiards-physics.js';

const noOverlap = (balls) => {
  const live = balls.filter((b) => b.active);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const d = Math.hypot(live[i].x - live[j].x, live[i].y - live[j].y);
      if (d < 2 * BL.R - 0.06) return false;
    }
  }
  return true;
};

test('台球摆球：16 颗球、全部在台面内、互不重叠、8 号在三角中心', () => {
  const balls = rackBalls();
  assert.equal(balls.length, 16);
  assert.equal(balls[0].id, 0);
  assert.ok(balls.every((b) => b.active && b.x > 0 && b.x < BL.W && b.y > 0 && b.y < BL.H));
  assert.ok(noOverlap(balls));
  const eight = balls.find((b) => b.id === 8);
  assert.ok(Math.abs(eight.x - (BL.FOOT_X + 2 * (2 * BL.R * 0.866 + 0.02))) < 0.01);
  assert.ok(Math.abs(eight.y - BL.H / 2) < 0.01);
});

test('台球开球：满力开球能碰到顶点球，母球与目标球都在台内', () => {
  const balls = rackBalls();
  const res = simulateShot(balls, { angle: 0, power: 1 });
  assert.equal(res.firstContact, 1);
  assert.ok(res.frames.length > 30, '开球应有明显运动过程');
  assert.ok(noOverlap(res.balls));
  const live = res.balls.filter((b) => b.active);
  // 开球后球散开：目标球位置明显变化
  const moved = res.balls.filter((b) => b.id >= 1 && b.active && Math.hypot(b.x - balls[b.id].x, b.y - balls[b.id].y) > 2).length;
  assert.ok(moved >= 5, '开球后应有多颗球移动');
});

test('台球击球：力量过小打不到球，适中力量可击中', () => {
  const balls = rackBalls();
  const weak = simulateShot(balls, { angle: 0, power: 0.06 });
  assert.equal(weak.firstContact, null);
  const ok = simulateShot(balls, { angle: 0, power: 0.25 });
  assert.equal(ok.firstContact, 1);
});

test('台球进袋：直接打进目标球与白球落袋都能被识别', () => {
  const mk = () => Array.from({ length: 16 }, (_, id) => ({ id, x: -20, y: -20, active: false }));
  // 5 号球在右下角袋口前，白球正对它推过去
  const b1 = mk();
  b1[0] = { id: 0, x: 84, y: 34.5, active: true };
  b1[5] = { id: 5, x: 93, y: 42, active: true };
  const r1 = simulateShot(b1, { angle: Math.atan2(42 - 34.5, 93 - 84), power: 0.6 });
  assert.equal(r1.firstContact, 5);
  assert.deepEqual(r1.potted, [5]);
  assert.equal(r1.balls[0].active, true);
  // 白球直接打进左下角袋
  const b2 = mk();
  b2[0] = { id: 0, x: 12, y: 38, active: true };
  const r2 = simulateShot(b2, { angle: Math.atan2(50 - 38, 0 - 12), power: 0.6 });
  assert.ok(r2.potted.includes(0));
  const respot = respotCue(r2.balls);
  const cue = respot.find((b) => b.id === 0);
  assert.equal(cue.active, true);
  assert.ok(Math.abs(cue.y - BL.H / 2) < 0.01);
});

test('台球补位：白球/8 号球重摆不会压在其它球上', () => {
  const b = rackBalls().map((x) => ({ ...x }));
  b.find((x) => x.id === 0).active = false;
  const r = respotCue(b);
  const cue = r.find((x) => x.id === 0);
  assert.ok(cue.active);
  for (const o of r) {
    if (o.id === 0 || !o.active) continue;
    assert.ok(Math.hypot(o.x - cue.x, o.y - cue.y) >= 2 * BL.R);
  }
  const b2 = rackBalls().map((x) => ({ ...x }));
  b2.find((x) => x.id === 8).active = false;
  const r2 = respotEight(b2);
  const eight = r2.find((x) => x.id === 8);
  assert.ok(eight.active);
  for (const o of r2) {
    if (o.id === 8 || !o.active) continue;
    assert.ok(Math.hypot(o.x - eight.x, o.y - eight.y) >= 2 * BL.R);
  }
});

test('台球球组：1-7 实色、9-15 花色、8 号与白球不属于任何组', () => {
  for (let i = 1; i <= 7; i++) assert.equal(ballGroup(i), 0);
  for (let i = 9; i <= 15; i++) assert.equal(ballGroup(i), 1);
  assert.equal(ballGroup(8), -1);
  assert.equal(ballGroup(0), -1);
});
