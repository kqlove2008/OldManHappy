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
  characterById,
  RECORDING_LINE_IDS,
  recordingScript
} from '../public/shared/characters.js';
import { VOICE_LINES } from '../public/shared/voice-lines.js';
import {
  CARD_BACKS,
  CARD_BACK_IDS,
  DEFAULT_CARD_BACK,
  ACHIEVEMENTS,
  evaluateAchievements,
  computeUnlockedBacks,
  normalizeCardStats,
  normalizeCardBack,
  canUseCardBack
} from '../public/shared/card-backs.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

test('角色配置：三十二种地方口音及各自快捷语音', () => {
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
      '台湾女声',
      '湖南男声',
      '湖南女声',
      '江西男声',
      '江西女声',
      '山西男声',
      '山西女声',
      '徽州男声',
      '徽州女声',
      '上海男声',
      '上海女声',
      '保定男声',
      '保定女声'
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

test('语音清单：29 条台词（含 4 条粗口快捷语音）且每个角色音频齐全', () => {
  const roasts = ['roast_praise', 'roast_pass', 'roast_cantbeat', 'roast_bomb'];
  assert.equal(RECORDING_LINE_IDS.length, 29);
  for (const id of roasts) assert.ok(RECORDING_LINE_IDS.includes(id));
  assert.deepEqual(
    VOICE_LINES.filter((v) => roasts.includes(v.id)).map((v) => v.text),
    ['我操！你这牌打的太牛逼了', '操他妈，不要，过！', '我了个操，管不住', '我尼玛，炸炸炸！']
  );
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (const c of recordingScript()) {
    assert.equal(c.files.length, 29);
    for (const f of c.files) {
      const file = path.join(root, 'public', 'audio', 'voices', c.id, f.file);
      assert.ok(fs.existsSync(file), `缺少音频 ${c.id}/${f.file}`);
      assert.ok(fs.statSync(file).size > 1000, `音频为空 ${c.id}/${f.file}`);
      assert.ok(typeof f.text === 'string' && f.text.length > 0, `缺少台词 ${c.id}/${f.id}`);
    }
  }
});

test('卡背成就：多条件组合、顺序解锁与最终收藏家卡背', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.equal(CARD_BACKS.length, 9);
  assert.equal(CARD_BACK_IDS[0], DEFAULT_CARD_BACK);
  assert.ok(fs.existsSync(path.join(root, 'public', 'cardbacks', 'wasteland.svg')));
  for (const b of CARD_BACKS) {
    assert.ok(fs.existsSync(path.join(root, 'public', 'cardbacks', `${b.id}.svg`)), `缺少卡背图 ${b.id}`);
  }
  const zero = normalizeCardStats({});
  assert.deepEqual(computeUnlockedBacks(zero, []), [DEFAULT_CARD_BACK]);
  assert.equal(normalizeCardBack('phoenix', [DEFAULT_CARD_BACK]), DEFAULT_CARD_BACK);
  assert.equal(canUseCardBack('phoenix', [DEFAULT_CARD_BACK, 'phoenix']), true);

  // 斗地主新星：必须同时满足 10 局 + 3 胜 + 2 连胜
  let stats = normalizeCardStats({ ddzGames: 10, ddzWins: 3, ddzBestStreak: 1 });
  assert.ok(!computeUnlockedBacks(stats, []).includes('zuldazar'));
  stats.ddzBestStreak = 2;
  assert.ok(computeUnlockedBacks(stats, []).includes('zuldazar'));

  // 爆破专家：6 次炸弹/王炸 + 2 次爆破局获胜
  stats = normalizeCardStats({ ddzBombs: 4, ddzRockets: 1, ddzBombWins: 2 });
  assert.ok(!computeUnlockedBacks(stats, []).includes('phoenix'));
  stats.ddzRockets = 2;
  assert.ok(computeUnlockedBacks(stats, []).includes('phoenix'));

  // 三栖牌手：三种都玩，并在至少两种取胜
  stats = normalizeCardStats({ ddzGames: 5, ddzWins: 2, gzGames: 1, shGames: 1 });
  assert.ok(!computeUnlockedBacks(stats, []).includes('dragon'));
  stats.gzWins = 1;
  assert.ok(computeUnlockedBacks(stats, []).includes('dragon'));

  // 全部前置成就解锁后，收藏家卡背自动解锁
  stats = normalizeCardStats({
    ddzGames: 30, ddzWins: 20, ddzBestStreak: 5, ddzBombs: 8, ddzRockets: 2,
    ddzBombWins: 3, ddzSprings: 3, gzGames: 8, gzWins: 5, shGames: 5, shWins: 4
  });
  const all = computeUnlockedBacks(stats, []);
  assert.deepEqual(all, CARD_BACK_IDS);
  const evalList = evaluateAchievements(stats, all);
  assert.equal(evalList.length, ACHIEVEMENTS.length);
  assert.ok(evalList.every((a) => a.unlocked && a.pct === 100 && a.tasks.every((t) => t.done)));
});
