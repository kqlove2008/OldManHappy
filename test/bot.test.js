import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBid, chooseBotPlay, handStrength } from '../server/bot.js';
import { Room } from '../server/game.js';
import { analyze, cardRank } from '../public/shared/rules.js';

function ids(rank, n = 1) {
  const base = (rank - 3) * 4;
  return Array.from({ length: n }, (_, i) => base + i);
}

test('机器人叫分：牌好会抢地主，无人叫分时不会全部不叫', () => {
  const rocket = [52, 53];
  const strong = [
    ...rocket,
    ...ids(15, 4),
    ...ids(14, 4),
    ...ids(11, 4),
    ...ids(12, 3)
  ];
  assert.equal(strong.length, 17);
  assert.ok(handStrength(strong) >= 44);
  assert.equal(chooseBid(strong, 0), 3);
  assert.equal(chooseBid(strong, 1), 3);
  assert.equal(chooseBid(strong, 2), 3);

  // 有大小王 + 两张 2 + A：牌力够, 人类叫 1 分时应抢到 2 分
  const good = [
    ...rocket,
    ...ids(15, 2),
    ...ids(14, 1),
    ...ids(13, 2),
    ...ids(10, 2),
    ...ids(9, 2),
    ...ids(8, 2),
    ...ids(7, 2),
    ...ids(6, 2)
  ];
  assert.equal(good.length, 17);
  assert.ok(handStrength(good) >= 25);
  assert.equal(chooseBid(good, 1), 2);

  // 全小牌无大牌，无人叫分时也可以不叫
  const weak = [
    ...ids(3, 1),
    ...ids(4, 1),
    ...ids(5, 1),
    ...ids(6, 1),
    ...ids(7, 1),
    ...ids(8, 2),
    ...ids(9, 2),
    ...ids(10, 2),
    ...ids(11, 2),
    ...ids(12, 2),
    ...ids(13, 1)
  ];
  assert.equal(weak.length, 16);
  assert.ok(handStrength(weak) < 9);
  assert.equal(chooseBid(weak, 0), 0);
});

test('机器人可以叫成地主', (t) => {
  const room = new Room();
  room.phase = 'bid';
  room.bottom = ids(3, 3);
  room.bidOrder = [0, 1, 2];
  room.bidIndex = 0;
  room.turn = 0;
  room.highestBid = { seat: -1, value: 0 };
  room.players = [0, 1, 2].map((seat) => ({
    id: `bot${seat}`,
    name: `机器人${seat}`,
    seat,
    ws: null,
    isBot: true,
    connected: true,
    hand: seat === 0 ? [52, 53, ...ids(15, 4), ...ids(14, 4), ...ids(11, 4), ...ids(12, 3)] : ids(6, 17),
    score: 0,
    bid: null,
    ready: false,
    playCount: 0,
    lastVoiceAt: 0,
    auto: false,
    character: 'dongbei_male'
  }));
  t.after(() => {
    room.closed = true;
    clearTimeout(room.turnTimer);
    for (const timer of room.botVoiceTimers) clearTimeout(timer);
  });
  room.botBid(0);
  assert.equal(room.landlord, 0, '牌好的机器人应叫 3 分成为地主');
  assert.equal(room.phase, 'play');
  assert.equal(room.baseScore, 3);
  assert.equal(room.players[0].hand.length, 20);
});

test('农民机器人：队友出小牌时用稍大的牌挤地主', () => {
  const last = { seat: 2, combo: analyze(ids(4)) };
  const res = chooseBotPlay({
    hand: [ids(7)[0], ids(10)[0]],
    seat: 1,
    landlordSeat: 0,
    counts: [5, 2, 2],
    lastPlay: last
  });
  assert.ok(res, '不应直接过牌');
  assert.deepEqual(res.cards, [ids(7)[0]]);
  assert.equal(cardRank(res.cards[0]), 7);
});

test('农民机器人：队友牌已经很大时让牌，不抢队友牌权', () => {
  const res = chooseBotPlay({
    hand: [ids(15)[0], ids(5)[0]],
    seat: 1,
    landlordSeat: 0,
    counts: [5, 2, 2],
    lastPlay: { seat: 2, combo: analyze(ids(14)) }
  });
  assert.equal(res, null);
});

test('农民机器人：地主只剩一张时用最大的单张顶住', () => {
  const res = chooseBotPlay({
    hand: [ids(7)[0], ids(15)[0], ids(12)[0]],
    seat: 1,
    landlordSeat: 0,
    counts: [1, 3, 2],
    lastPlay: { seat: 2, combo: analyze(ids(4)) }
  });
  assert.ok(res);
  assert.equal(cardRank(res.cards[0]), 15);
});

test('农民机器人：下家队友只剩一张时领出小单张喂牌', () => {
  const res = chooseBotPlay({
    hand: [ids(3)[0], ids(8)[0], ids(13)[0]],
    seat: 2,
    landlordSeat: 0,
    counts: [5, 1, 3],
    lastPlay: null
  });
  assert.ok(res);
  assert.equal(res.combo.type, 'single');
  assert.equal(cardRank(res.cards[0]), 3);
});

test('机器人：下家地主只剩一张时尽量不出单张', () => {
  const res = chooseBotPlay({
    hand: [ids(3)[0], ...ids(4, 2)],
    seat: 1,
    landlordSeat: 0,
    counts: [1, 3, 2],
    lastPlay: null
  });
  assert.ok(res);
  assert.equal(res.combo.type, 'pair');
  assert.equal(cardRank(res.cards[0]), 4);
});
