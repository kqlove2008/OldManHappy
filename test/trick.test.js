import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/game.js';

function ids(rank, n = 1) {
  const base = (rank - 3) * 4;
  return Array.from({ length: n }, (_, i) => base + i);
}

function makeRoom(hands) {
  const room = new Room();
  room.phase = 'play';
  room.landlord = 0;
  room.baseScore = 1;
  room.multiplier = 1;
  room.turn = 0;
  room.lastPlay = null;
  room.passCount = 0;
  room.trick = [null, null, null];
  room.players = [0, 1, 2].map((seat) => ({
    id: `p${seat}`,
    name: `P${seat}`,
    seat,
    ws: null,
    isBot: true,
    connected: true,
    hand: hands[seat].slice(),
    score: 0,
    bid: null,
    ready: false,
    playCount: 0,
    lastVoiceAt: 0,
    auto: false,
    character: 'zhaobenshan'
  }));
  return room;
}

function cleanup(room) {
  room.closed = true;
  clearTimeout(room.turnTimer);
  clearTimeout(room.botReadyTimer);
  clearTimeout(room.nudgeTimer);
  for (const t of room.botVoiceTimers || []) clearTimeout(t);
}

test('出牌顺序为逆时针', () => {
  const room = makeRoom([[], [], []]);
  assert.equal(room.nextSeat(0), 2);
  assert.equal(room.nextSeat(2), 1);
  assert.equal(room.nextSeat(1), 0);
});

test('一轮结束后，下一轮开始时清空上一轮桌面', (t) => {
  const room = makeRoom([
    [ids(3)[0], ids(4)[0]],
    [ids(5)[0], ids(6)[0]],
    [ids(7)[0], ids(8)[0]]
  ]);
  t.after(() => cleanup(room));

  room.play(0, [ids(3)[0]]);
  assert.equal(room.trick[0].cards[0], ids(3)[0]);

  room.pass(2);
  room.pass(1);
  assert.equal(room.lastPlay, null, '两家不要后应清空 lastPlay');
  assert.equal(room.trick[0].cards[0], ids(3)[0], '清空前保留上一轮展示');
  assert.equal(room.trick[2].pass, true);
  assert.equal(room.trick[1].pass, true);

  // 新一轮由上一轮赢家出牌
  room.play(0, [ids(4)[0]]);
  assert.equal(room.trick[0].cards[0], ids(4)[0]);
  assert.equal(room.trick[1], null, '新一轮开始时其他座位应清空');
  assert.equal(room.trick[2], null, '新一轮开始时其他座位应清空');
});

test('快捷语音只接受白名单，并对同一玩家限频', (t) => {
  const room = makeRoom([
    [ids(3)[0]],
    [ids(4)[0]],
    [ids(5)[0]]
  ]);
  t.after(() => cleanup(room));

  const events = [];
  room.broadcast = (obj) => events.push(obj);

  room.voice(0, 'hurry');
  assert.equal(events.length, 1);
  assert.equal(events[0].text, '麻溜儿的，别搁那儿磨叽了');
  assert.equal(events[0].seat, 0);
  assert.equal(events[0].character, 'dongbei_male');
  assert.equal(events[0].voiceId, 'hurry');

  room.players[0].character = 'songdandan';
  room.players[0].lastVoiceAt = 0;
  room.voice(0, 'hurry');
  assert.equal(events[1].text, '快点儿吧，别磨磨蹭蹭的');
  assert.equal(events[1].character, 'dongbei_female');
  assert.equal(events[1].voiceId, 'hurry');

  room.voice(1, 'bomb');
  assert.equal(events.length, 3);
  assert.equal(events[2].text, '炸了嗷！');
  assert.equal(events[2].voiceId, 'bomb');

  room.voice(0, 'fight'); // 同一玩家 1.5 秒内第二条，忽略
  assert.equal(events.length, 3);

  room.voice(2, 'not-in-whitelist'); // 非法 id，忽略
  assert.equal(events.length, 3);

  room.voice(2, 'toString'); // 原型链上的键也要拒绝
  room.voice(2, '__proto__');
  assert.equal(events.length, 3);
});

test('跟牌不会清空同轮其他人的出牌记录', (t) => {
  const room = makeRoom([
    [ids(3)[0], ids(9)[0]],
    [ids(4)[0], ids(10)[0]],
    [ids(5)[0], ids(11)[0]]
  ]);
  t.after(() => cleanup(room));

  room.play(0, [ids(3)[0]]);
  room.pass(2);
  room.play(1, [ids(4)[0]]);

  assert.equal(room.trick[0].cards[0], ids(3)[0]);
  assert.equal(room.trick[2].pass, true);
  assert.equal(room.trick[1].cards[0], ids(4)[0]);
});

test('农民机器人会抬高队友的小牌挤地主，也能一把走完', (t) => {
  // 座位 0 是地主，1、2 是队友。队友 2 出了一张 6，机器人 1 手里有 9、10，
  // 地主还有 4 张牌：机器人应出稍大的 9 顶上去，而不是直接过让地主轻松接 6。
  const room = makeRoom([
    [ids(3)[0], ids(4)[0], ids(5)[0], ids(8)[0]],
    [ids(9)[0], ids(10)[0]],
    [ids(6)[0], ids(7)[0], ids(11)[0]]
  ]);
  t.after(() => cleanup(room));
  room.turn = 2;
  room.play(2, [ids(6)[0]]);
  assert.equal(room.turn, 1);

  room.botPlay(1);
  assert.equal(room.lastPlay.seat, 1, '机器人应压过队友的小牌去挤地主');
  assert.equal(room.lastPlay.cards[0], ids(9)[0], '应选最小能压住的稍大牌');
  assert.equal(room.turn, 0, '出牌后轮到地主');

  // 机器人只剩一张 9，能直接走完时接手
  const room2 = makeRoom([
    [ids(3)[0], ids(3)[1]],
    [ids(9)[0]],
    [ids(6)[0], ids(7)[0]]
  ]);
  t.after(() => cleanup(room2));
  room2.turn = 2;
  room2.play(2, [ids(6)[0]]);
  room2.botPlay(1);
  assert.equal(room2.phase, 'ended', '机器人能走完时应直接出完');
  assert.equal(room2.result.winnerSeat, 1);
});

test('对局中玩家掉线自动转托管，不销毁房间', (t) => {
  const room = makeRoom([
    [ids(3)[0]],
    [ids(4)[0]],
    [ids(5)[0]]
  ]);
  t.after(() => cleanup(room));
  room.phase = 'play';
  room.landlord = 0;
  room.turn = 2;
  room.players.forEach((p) => {
    p.isBot = false;
    p.ws = { readyState: 1, meta: { roomId: room.id }, user: p.seat === 2 ? { id: 'u1' } : null };
  });

  room.removePlayer('p2', '掉线了');
  assert.equal(room.closed, false, '牌局不应因一名玩家掉线而销毁');
  const p2 = room.player(2);
  assert.ok(p2);
  assert.equal(p2.auto, true, '掉线玩家应自动托管');
  assert.equal(p2.connected, false);
  assert.equal(p2.ws, null);
  assert.equal(p2.user.id, 'u1', '账号引用应保留用于结算');
  assert.equal(room.players.length, 3);
});

test('手动出牌会取消托管', (t) => {
  const room = makeRoom([
    [ids(3)[0], ids(3)[1]],
    [ids(9)[0], ids(10)[0]],
    [ids(6)[0], ids(7)[0]]
  ]);
  t.after(() => cleanup(room));
  room.players[0].isBot = false;

  room.setAuto(0, true);
  assert.equal(room.players[0].auto, true);

  room.play(0, [ids(3)[0]]);
  assert.equal(room.players[0].auto, false, '手动出牌后应取消托管');
});
