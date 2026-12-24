// 机器人叫分与出牌策略（与房间逻辑分离，便于单测和模拟）。
// 核心思路：
// 1. 叫分看大牌/炸弹强度，无人叫分时较积极，有人叫分时好牌会抢地主。
// 2. 农民队友出牌后不是无脑过：队友出的牌较小时，另一农民用稍大的牌“挤/顶”地主；
//    地主只剩 1-2 张时用最大普通牌或炸弹拦截；能一把走完直接走完。
// 3. 对手出牌时优先用代价最小的普通牌压，危险时（快走完/残局）才动炸弹或拆牌。
import {
  analyze,
  beats,
  cardRank,
  generateCombos,
  isBomb,
  TYPE_NAMES
} from '../public/shared/rules.js';

function normLevel(level) {
  const n = Number(level);
  return Number.isFinite(n) ? Math.max(1, Math.min(20, n)) : 10;
}

function rankCounts(hand) {
  const counts = new Map();
  for (const id of hand) {
    const r = cardRank(id);
    counts.set(r, (counts.get(r) || 0) + 1);
  }
  return counts;
}

function usedCounts(cards) {
  const used = new Map();
  for (const id of cards) {
    const r = cardRank(id);
    used.set(r, (used.get(r) || 0) + 1);
  }
  return used;
}

function isBombType(combo) {
  return !!combo && (combo.type === 'bomb' || combo.type === 'rocket');
}

function breaksBomb(cards, handCounts) {
  for (const [r, u] of usedCounts(cards)) {
    if ((handCounts.get(r) || 0) === 4 && u < 4) return true;
  }
  return false;
}

function wholeHandBeating(hand, lastCombo) {
  if (!hand || !hand.length) return null;
  const whole = analyze(hand);
  if (!whole) return null;
  if (lastCombo && !beats(whole, lastCombo)) return null;
  return { cards: whole.cards.slice(), combo: whole };
}

// 组合代价：越低越优先；尽量避免拆炸弹、拆对子/三张和浪费 2/王
function keepCost(item, handCounts) {
  const { combo, cards } = item;
  let cost = combo.mainRank + cards.length * 0.01;
  if (combo.type === 'bomb') cost += 300;
  if (combo.type === 'rocket') cost += 500;

  for (const [r, u] of usedCounts(cards)) {
    const total = handCounts.get(r) || 0;
    if (total === 4 && u < 4) cost += 450;
    else if (total === 3 && u < 3) cost += u === 1 ? 24 : 20;
    else if (total === 2 && u < 2) cost += 12;
  }
  for (const id of cards) {
    const r = cardRank(id);
    if (r >= 16) cost += 42;
    else if (r === 15) cost += 22;
    else if (r === 14) cost += 6;
  }
  return cost;
}

function leadCost(item, handCounts) {
  let cost = keepCost(item, handCounts);
  // 领出时优先把长牌型/连牌打出去，减少手数
  cost -= item.cards.length * 5;
  if (item.combo.type === 'single') cost += 2;
  return cost;
}

function cheapest(candidates, handCounts) {
  if (!candidates.length) return null;
  return candidates
    .slice()
    .sort((a, b) => keepCost(a, handCounts) - keepCost(b, handCounts))[0];
}

function highestMain(candidates) {
  if (!candidates.length) return null;
  return candidates
    .slice()
    .sort(
      (a, b) =>
        b.combo.mainRank - a.combo.mainRank ||
        b.cards.length - a.cards.length ||
        a.cards[0] - b.cards[0]
    )[0];
}

function pickBomb(bombs) {
  if (!bombs.length) return null;
  return bombs
    .slice()
    .sort((a, b) => {
      const ar = a.combo.type === 'rocket' ? 1 : 0;
      const br = b.combo.type === 'rocket' ? 1 : 0;
      return ar - br || a.combo.mainRank - b.combo.mainRank;
    })[0];
}

export function handStrength(hand) {
  const counts = rankCounts(hand);
  let score = 0;
  if (counts.get(17)) score += 12;
  if (counts.get(16)) score += 10;
  score += (counts.get(15) || 0) * 5;
  score += (counts.get(14) || 0) * 3;
  score += (counts.get(13) || 0) * 1;
  for (const [r, c] of counts) {
    if (c === 4 && r < 16) score += 13;
    else if (c === 3 && r <= 14) score += 2;
  }
  return score;
}

/**
 * 机器人叫分：返回 0/1/2/3（必须大于 highestBid，否则归 0）。
 */
export function chooseBid(hand, highestBid = 0, level = 10) {
  if (!Array.isArray(hand) || hand.length === 0) return 0;
  const lv = normLevel(level);
  const base = handStrength(hand);
  // 等级越高牌力评估越准、抢叫越果断；低等级会低估牌力并偶尔乱叫/漏叫
  const strength =
    lv === 10
      ? base
      : Math.max(0, base + (lv > 10 ? (lv - 10) * 0.35 : -(10 - lv) * 1.25));
  const open = highestBid <= 0;
  let value = 0;

  if (strength >= 44) value = 3;
  else if (strength >= 30) value = 2;
  else if (strength >= 18) value = 1;
  else if (open && strength >= 9) value = 1;

  if (value <= highestBid) {
    // 抢地主：牌力够就往上叫，而不是一律放弃
    if (highestBid === 1 && strength >= 25) value = strength >= 43 ? 3 : 2;
    else if (highestBid === 2 && strength >= 37) value = 3;
    else value = 0;
  }
  if (lv < 10) {
    const mistake = Math.min(0.45, (10 - lv) * 0.055);
    if (Math.random() < mistake) {
      if (highestBid >= 3) return 0;
      if (Math.random() < 0.45) return 0; // 好牌也不叫
      return highestBid + 1 + Math.floor(Math.random() * (3 - highestBid)); // 乱加叫
    }
  }
  return value;
}

const SQUEEZE_CAP = {
  single: 14,
  pair: 13,
  trio: 13,
  trio_single: 12,
  trio_pair: 12,
  straight: 13,
  straight_pair: 12,
  plane: 12,
  plane_single: 12,
  plane_pair: 12
};

// 队友出的牌是否还值得另一农民抬一手去挤地主
function squeezeable(combo) {
  if (!combo || isBombType(combo)) return false;
  if (!Object.prototype.hasOwnProperty.call(SQUEEZE_CAP, combo.type)) return false;
  const lowLimit =
    combo.type === 'single'
      ? 12
      : combo.type === 'pair' || combo.type === 'trio'
        ? 11
        : 10;
  return combo.mainRank <= lowLimit;
}

function chooseLead(ctx) {
  const hand = ctx.hand;
  const whole = wholeHandBeating(hand, null);
  if (whole) return whole;

  const handCounts = rankCounts(hand);
  const all = generateCombos(hand);
  if (!all.length) return null;
  const normal = all.filter((i) => !isBombType(i.combo));
  let pool = normal.length ? normal : all;

  const nextSeat = (ctx.seat + 2) % 3;
  const iAmLandlord = ctx.seat === ctx.landlordSeat;
  const teammateSeat = iAmLandlord ? -1 : 3 - ctx.seat - ctx.landlordSeat;
  const nextCount = ctx.counts ? ctx.counts[nextSeat] : undefined;

  // 农民领出：下家队友只剩 1-2 张时，喂小单张/小对子
  if (
    !iAmLandlord &&
    nextSeat === teammateSeat &&
    Number.isFinite(nextCount) &&
    nextCount >= 1 &&
    nextCount <= 2
  ) {
    const want = nextCount === 1 ? 'single' : 'pair';
    const feed = pool.filter(
      (i) => i.combo.type === want && !breaksBomb(i.cards, handCounts)
    );
    if (feed.length) {
      feed.sort(
        (a, b) =>
          a.combo.mainRank - b.combo.mainRank ||
          keepCost(a, handCounts) - keepCost(b, handCounts)
      );
      return feed[0];
    }
  }

  // 下家是对手且只剩 1 张：尽量不出单张；只能出单张时用最大的顶住
  if (Number.isFinite(nextCount) && nextCount === 1) {
    const opponentNext = iAmLandlord || nextSeat === ctx.landlordSeat;
    if (opponentNext) {
      const nonSingle = pool.filter((i) => i.combo.type !== 'single');
      if (nonSingle.length) {
        pool = nonSingle;
      } else {
        const singles = all.filter((i) => i.combo.type === 'single');
        if (singles.length) return highestMain(singles);
      }
    }
  }

  return pool
    .slice()
    .sort((a, b) => leadCost(a, handCounts) - leadCost(b, handCounts))[0];
}

// 队友出牌后，另一农民的应对：能走完就走完，否则按情况挤牌/拦截/让牌
function chooseFarmerSupport(ctx) {
  const hand = ctx.hand;
  const last = ctx.lastPlay;
  const handCounts = rankCounts(hand);

  const whole = wholeHandBeating(hand, last.combo);
  if (whole) return whole;

  const able = generateCombos(hand).filter((i) => beats(i.combo, last.combo));
  if (!able.length) return null;

  const lv = normLevel(ctx.level);
  const landlordCount = ctx.counts ? ctx.counts[ctx.landlordSeat] ?? 0 : 99;
  const teammateLeft = ctx.counts ? ctx.counts[last.seat] ?? 0 : 0;
  // 等级越高越会盯防地主残牌；低等级防守意识差
  const dangerLimit = lv >= 15 ? 3 : lv >= 7 ? 2 : 1;
  const squeezeOk = lv >= 6;
  const normal = able.filter(
    (i) => !isBombType(i.combo) && !breaksBomb(i.cards, handCounts)
  );
  const bombs = able.filter((i) => isBombType(i.combo));

  // 地主快走完：用最大的普通牌顶住，别让地主轻易走掉
  if (landlordCount <= dangerLimit && !isBombType(last.combo)) {
    if (normal.length) return highestMain(normal);
    if (bombs.length && last.combo.mainRank < 15) return pickBomb(bombs);
    return null;
  }

  // 地主只剩 1 张且队友出的是对子/三张等：地主管不上，直接让队友继续
  if (landlordCount === 1) return null;

  // 挤牌/顶牌：队友出了小牌，另一农民出稍大的同类牌逼地主用更大的牌接
  // （例如队友出单张 4，自己用 7/9 顶上去，而不是直接过让地主轻松出小牌）
  // 队友只剩 1 张时让地主先动，队友有机会用最后一张接牌，不抢队友的牌。
  if (squeezeOk && squeezeable(last.combo) && landlordCount > 0 && teammateLeft >= 2) {
    const cap = SQUEEZE_CAP[last.combo.type] + (lv >= 15 ? 1 : 0);
    const candidates = normal.filter((i) => {
      if (i.combo.type !== last.combo.type) return false;
      if (i.cards.length !== last.combo.cards.length) return false;
      if (i.combo.mainRank > cap) return false;
      if (breaksBomb(i.cards, handCounts)) return false;
      return true;
    });
    if (candidates.length) return cheapest(candidates, handCounts);
  }

  // 地主快走完但没法用普通牌拦截：炸弹/王炸该用就用
  if (landlordCount <= dangerLimit && teammateLeft > 0 && bombs.length) {
    return pickBomb(bombs);
  }

  return null;
}

// 对手出牌时的应对
function chooseAgainstOpponent(ctx) {
  const hand = ctx.hand;
  const last = ctx.lastPlay;
  const handCounts = rankCounts(hand);

  const whole = wholeHandBeating(hand, last.combo);
  if (whole) return whole;

  const able = generateCombos(hand).filter((i) => beats(i.combo, last.combo));
  if (!able.length) return null;

  const oppLeft = ctx.counts ? ctx.counts[last.seat] ?? 99 : 99;
  const safeNormal = able.filter(
    (i) => !isBombType(i.combo) && !breaksBomb(i.cards, handCounts)
  );
  const normal = able.filter((i) => !isBombType(i.combo));
  const bombs = able.filter((i) => isBombType(i.combo));
  const iAmLandlord = ctx.seat === ctx.landlordSeat;
  const lv = normLevel(ctx.level);
  // 高等级对“对手快走完”更敏感（<=3 张就提前拦截），低等级反应迟钝
  const oppDanger = lv >= 15 ? 3 : lv >= 8 ? 2 : 1;
  const landlordDanger = lv >= 15 ? 3 : lv >= 8 ? 2 : 1;
  const otherDanger = lv >= 15 ? 2 : lv >= 8 ? 1 : 1;

  let danger = oppLeft <= oppDanger;
  if (!danger && ctx.counts) {
    if (iAmLandlord) {
      danger = [0, 1, 2].some(
        (s) => s !== ctx.seat && s !== last.seat && (ctx.counts[s] ?? 99) <= otherDanger
      );
    } else {
      danger = (ctx.counts[ctx.landlordSeat] ?? 99) <= landlordDanger;
    }
  }

  if (safeNormal.length) {
    if (oppLeft <= 2 || danger) return highestMain(safeNormal);
    return cheapest(safeNormal, handCounts);
  }

  // 只剩拆炸弹/拆牌的普通组合：只在危险时考虑
  if (normal.length && danger) return highestMain(normal);

  if (bombs.length) {
    const shouldBomb =
      oppLeft <= 2 ||
      danger ||
      hand.length <= 6 ||
      isBombType(last.combo) ||
      last.combo.mainRank >= 15;
    if (shouldBomb) return pickBomb(bombs);
  }
  return null;
}

/**
 * 选择机器人/托管玩家的出牌。
 * @param {{
 *   hand: number[],
 *   seat: number,
 *   landlordSeat: number,
 *   counts: number[],
 *   lastPlay: {seat:number, combo:object}|null
 * }} ctx
 * @returns {{cards:number[], combo:object}|null} 返回 null 表示不要/过牌
 */
export function chooseBotPlay(ctx) {
  if (!ctx || !Array.isArray(ctx.hand) || ctx.hand.length === 0) return null;
  const last = ctx.lastPlay;
  const lv = normLevel(ctx.level);
  // 低等级电脑会犯低级错误：该管不管、乱拆牌乱出、甚至乱用炸弹；高等级几乎不失误
  const mistakeChance = lv < 10 ? Math.min(0.42, (10 - lv) * 0.05) : 0;
  const makingMistake = mistakeChance > 0 && ctx.hand.length > 2 && Math.random() < mistakeChance;

  if (!last || !last.combo) {
    if (makingMistake) {
      const all = generateCombos(ctx.hand);
      if (all.length > 1) return all[Math.floor(Math.random() * all.length)];
    }
    return chooseLead(ctx);
  }

  if (makingMistake) {
    const able = generateCombos(ctx.hand).filter((i) => beats(i.combo, last.combo));
    if (!able.length) return null;
    // 一半概率“要不起”，一半概率随便甩一手能管的（可能白送炸弹/大牌）
    if (Math.random() < 0.5) return null;
    return able[Math.floor(Math.random() * able.length)];
  }

  const iAmLandlord = ctx.seat === ctx.landlordSeat;
  const lastIsLandlord = last.seat === ctx.landlordSeat;
  const lastIsTeammate = !iAmLandlord && !lastIsLandlord;
  const leveled = { ...ctx, level: lv };

  if (lastIsTeammate) return chooseFarmerSupport(leveled);
  return chooseAgainstOpponent(leveled);
}

export function describeCombo(combo) {
  if (!combo) return '';
  return TYPE_NAMES[combo.type] || combo.type;
}
