import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyProgress,
  INITIAL_COINS,
  MIN_COINS,
  COIN_UNIT,
  EXP_PER_LEVEL,
  MAX_LEVEL,
  LEVEL_TITLES,
  levelFromExp,
  levelTitle,
  levelProgress
} from '../public/shared/progression.js';
import {
  CHARACTERS,
  DEFAULT_CHARACTER,
  characterLine,
  characterById
} from '../public/shared/characters.js';

test('撒币与等级：按分数结算、升级与破产补助', () => {
  assert.equal(COIN_UNIT, 100);
  const win = applyProgress(
    { coins: INITIAL_COINS, exp: 0 },
    { delta: 3, won: true, multiplier: 2, spring: false }
  );
  assert.equal(win.coinDelta, 300);
  assert.equal(win.coins, INITIAL_COINS + 300);
  assert.equal(win.expGain, 12 + 24 + 6);
  assert.equal(win.level, 1);

  const levelUp = applyProgress({ coins: 5000, exp: 100 }, { delta: 0, won: true, multiplier: 1 });
  assert.equal(levelUp.level, 2);
  assert.equal(levelUp.levelUp, true);
  assert.equal(levelFromExp(120), 2);
  assert.equal(levelFromExp(239), 2);
  assert.equal(levelFromExp(240), 3);
  assert.equal(MAX_LEVEL, 20);
  assert.equal(LEVEL_TITLES.length, 20);
  assert.equal(EXP_PER_LEVEL, 120);
  assert.equal(levelTitle(1), '人机认证失败者');
  assert.equal(levelTitle(20), '至尊欢乐豆慈善家');
  assert.equal(levelFromExp(999999), 20);
  const lp = levelProgress(130);
  assert.equal(lp.level, 2);
  assert.equal(lp.title, '出牌许愿池');
  assert.equal(lp.nextTitle, '对子守墓人');
  assert.equal(lp.into, 10);

  const broke = applyProgress(
    { coins: 1000, exp: 0 },
    { delta: -12, won: false, multiplier: 8, spring: false }
  );
  assert.equal(broke.coins, MIN_COINS);
  assert.ok(broke.subsidy > 0);
  assert.equal(broke.actualCoinDelta, 0);
});

test('角色配置：二十种地方口音及各自快捷语音', () => {
  assert.deepEqual(
    CHARACTERS.map((c) => c.name),
    [
      '东北男声',
      '东北女声',
      '天津男声',
      '天津女声',
      '山东男声',
      '山东女声',
      '邯郸男声',
      '邯郸女声',
      '唐山男声',
      '唐山女声',
      '北京男声',
      '北京女声',
      '陕西男声',
      '陕西女声',
      '四川男声',
      '四川女声',
      '粤语男声',
      '粤语女声',
      '台湾男声',
      '台湾女声'
    ]
  );
  assert.equal(characterById('not-exists').id, DEFAULT_CHARACTER);
  assert.equal(characterById('zhaobenshan').id, 'dongbei_male');
  assert.equal(characterById('guodegang').id, 'dongbei_male');
  assert.equal(characterById('songdandan').id, 'dongbei_female');
  const texts = CHARACTERS.map((c) => characterLine(c.id, 'hurry'));
  assert.ok(texts.every((t) => typeof t === 'string' && t.length > 0));
  assert.equal(new Set(texts).size, CHARACTERS.length);
  assert.equal(characterLine('dongbei_male', 'not-a-voice'), null);
  assert.ok(characterLine('dongbei_male', 'bomb'));
  assert.equal(characterLine('tianjin_male', 'bomb'), '炸弹！嚯，热闹了');
});
