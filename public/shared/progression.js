// 等级与虚拟游戏币「撒币」规则（前后端共用）。
export const INITIAL_COINS = 10000;
export const MIN_COINS = 1000;
export const COIN_UNIT = 100;
export const EXP_PER_LEVEL = 120;
export const MAX_LEVEL = 20;

export const LEVEL_TITLES = [
  '人机认证失败者',
  '出牌许愿池',
  '对子守墓人',
  '顺子裁缝铺学徒',
  '三带一送温暖',
  '炸弹听响员',
  '农民卧底',
  '叫地主嘴硬王',
  '底牌开盲盒非酋',
  '牌权快递员',
  '拆牌拆迁办主任',
  '记牌金鱼脑',
  '残局算命先生',
  '春天人形背景板',
  '王炸守墓人',
  '控场抽象艺术家',
  '牌桌老六本六',
  '斗地主街溜子',
  '牌桌显眼包 Pro Max',
  '至尊欢乐豆慈善家'
];

export function levelFromExp(exp) {
  const n = Math.max(0, Number(exp) || 0);
  return Math.max(1, Math.min(MAX_LEVEL, 1 + Math.floor(n / EXP_PER_LEVEL)));
}

export function levelTitle(level) {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)));
  return LEVEL_TITLES[lv - 1] || LEVEL_TITLES[0];
}

export function levelProgress(exp) {
  const level = levelFromExp(exp);
  const into = Math.max(0, Number(exp) || 0) - (level - 1) * EXP_PER_LEVEL;
  const need = level >= MAX_LEVEL ? 0 : EXP_PER_LEVEL;
  return {
    level,
    title: levelTitle(level),
    nextTitle: level >= MAX_LEVEL ? '' : levelTitle(level + 1),
    into: level >= MAX_LEVEL ? need : into,
    need,
    pct: level >= MAX_LEVEL ? 100 : Math.max(0, Math.min(100, (into / need) * 100))
  };
}

/**
 * 一局结束后的撒币与经验变化。
 * 撒币按斗地主通用规则：分数 × 100；低于 1000 时自动补到 1000，保证还能继续玩。
 */
export function applyProgress(profile, { delta = 0, won = false, multiplier = 1, spring = false } = {}) {
  const oldCoins = Number.isFinite(profile?.coins) ? profile.coins : INITIAL_COINS;
  const oldExp = Math.max(0, Number(profile?.exp) || 0);
  const oldLevel = levelFromExp(oldExp);

  const coinDelta = Math.round(delta * COIN_UNIT);
  const expGain =
    12 + (won ? 24 : 0) + Math.min(36, Math.max(1, multiplier || 1) * 3) + (spring ? 24 : 0);

  let coins = Math.max(0, oldCoins + coinDelta);
  let subsidy = 0;
  if (coins < MIN_COINS) {
    subsidy = MIN_COINS - coins;
    coins = MIN_COINS;
  }

  const exp = oldExp + expGain;
  const level = levelFromExp(exp);
  return {
    coins,
    exp,
    level,
    coinDelta,
    actualCoinDelta: coins - oldCoins,
    subsidy,
    expGain,
    levelUp: level > oldLevel
  };
}
