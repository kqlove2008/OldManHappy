// 斗地主规则引擎（前后端共用）
// 牌 id: 0..51 为普通牌，52 小王，53 大王
// 普通牌 rank = 3 + floor(id / 4)，花色 = id % 4

export const SUITS = ['♠', '♥', '♣', '♦'];

export const RANK_LABEL = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王'
};

export const TYPE_NAMES = {
  single: '单张',
  pair: '对子',
  trio: '三张',
  trio_single: '三带一',
  trio_pair: '三带二',
  straight: '顺子',
  straight_pair: '连对',
  plane: '飞机',
  plane_single: '飞机带单',
  plane_pair: '飞机带对',
  four_two_single: '四带二',
  four_two_pair: '四带两对',
  bomb: '炸弹',
  rocket: '王炸'
};

export function cardRank(id) {
  if (id < 52) return 3 + Math.floor(id / 4);
  return id === 52 ? 16 : 17;
}

export function cardSuit(id) {
  return id < 52 ? SUITS[id % 4] : '';
}

export function cardLabel(id) {
  const rank = cardRank(id);
  return rank >= 16 ? RANK_LABEL[rank] : `${RANK_LABEL[rank]}${cardSuit(id)}`;
}

export function createDeck() {
  return Array.from({ length: 54 }, (_, i) => i);
}

export function shuffle(cards) {
  const arr = cards.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortHand(cards) {
  return cards.slice().sort((a, b) => cardRank(b) - cardRank(a) || b - a);
}

function isConsecutive(ranks) {
  if (ranks.length === 0) return false;
  for (let i = 1; i < ranks.length; i++) {
    if (ranks[i] !== ranks[i - 1] + 1) return false;
  }
  return true;
}

function rankCounts(cards) {
  const counts = new Map();
  for (const c of cards) {
    const r = cardRank(c);
    counts.set(r, (counts.get(r) || 0) + 1);
  }
  return counts;
}

// 找出 k 个连续、且数量恰好为 3 的 rank（用于飞机）
function findPlaneRun(counts, k) {
  const ranks = [...counts.keys()]
    .filter((r) => r <= 14 && counts.get(r) === 3)
    .sort((a, b) => a - b);
  for (let i = 0; i + k <= ranks.length; i++) {
    const run = ranks.slice(i, i + k);
    if (run[run.length - 1] - run[0] === k - 1) return run;
  }
  return null;
}

function planeWingsOk(counts, run, k, pair) {
  const rest = new Map(counts);
  for (const r of run) rest.delete(r);
  const ranks = [...rest.keys()];
  if (ranks.length !== k) return false;
  return ranks.every((r) => rest.get(r) === (pair ? 2 : 1));
}

/**
 * 解析牌型。
 * @param {number[]} cards
 * @returns {{type:string,len:number,mainRank:number,cards:number[]}|null}
 */
export function analyze(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const n = cards.length;
  const counts = rankCounts(cards);
  const ranks = [...counts.keys()].sort((a, b) => a - b);
  const sorted = sortHand(cards);
  const make = (type, mainRank) => ({ type, len: n, mainRank, cards: sorted });

  // 王炸
  if (n === 2 && counts.get(16) === 1 && counts.get(17) === 1) {
    return make('rocket', 100);
  }
  // 炸弹
  if (n === 4 && ranks.length === 1) return make('bomb', ranks[0]);
  if (n === 1) return make('single', ranks[0]);
  if (n === 2 && ranks.length === 1) return make('pair', ranks[0]);
  if (n === 3 && ranks.length === 1) return make('trio', ranks[0]);

  if (n === 4 && ranks.length === 2) {
    const trio = ranks.find((r) => counts.get(r) === 3);
    if (trio !== undefined) return make('trio_single', trio);
  }
  if (n === 5 && ranks.length === 2) {
    const trio = ranks.find((r) => counts.get(r) === 3);
    const pair = ranks.find((r) => counts.get(r) === 2);
    if (trio !== undefined && pair !== undefined) return make('trio_pair', trio);
  }

  // 顺子
  if (
    n >= 5 && ranks.length === n &&
    ranks[ranks.length - 1] <= 14 &&
    isConsecutive(ranks)
  ) {
    return make('straight', ranks[ranks.length - 1]);
  }

  // 连对
  if (
    n >= 6 && n % 2 === 0 && ranks.length === n / 2 &&
    ranks[ranks.length - 1] <= 14 &&
    ranks.every((r) => counts.get(r) === 2) &&
    isConsecutive(ranks)
  ) {
    return make('straight_pair', ranks[ranks.length - 1]);
  }

  // 纯飞机（连续三张）
  if (
    n >= 6 && n % 3 === 0 && ranks.length === n / 3 &&
    ranks[ranks.length - 1] <= 14 &&
    ranks.every((r) => counts.get(r) === 3) &&
    isConsecutive(ranks)
  ) {
    return make('plane', ranks[ranks.length - 1]);
  }

  // 飞机带单 / 飞机带对
  if (n % 4 === 0) {
    const k = n / 4;
    if (k >= 2) {
      const run = findPlaneRun(counts, k);
      if (run && planeWingsOk(counts, run, k, false)) {
        return make('plane_single', run[run.length - 1]);
      }
    }
  }
  if (n % 5 === 0) {
    const k = n / 5;
    if (k >= 2) {
      const run = findPlaneRun(counts, k);
      if (run && planeWingsOk(counts, run, k, true)) {
        return make('plane_pair', run[run.length - 1]);
      }
    }
  }

  // 四带二
  if (n === 6) {
    const quad = ranks.find((r) => counts.get(r) === 4);
    if (quad !== undefined) return make('four_two_single', quad);
  }
  if (n === 8) {
    const quad = ranks.find((r) => counts.get(r) === 4);
    if (quad !== undefined) {
      const rest = ranks.filter((r) => r !== quad);
      if (rest.length === 2 && rest.every((r) => counts.get(r) === 2)) {
        return make('four_two_pair', quad);
      }
    }
  }

  return null;
}

/**
 * a 是否能压过 b。b 为空表示自由出牌。
 */
export function beats(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.type === 'rocket') return b.type !== 'rocket';
  if (b.type === 'rocket') return false;
  if (a.type === 'bomb' && b.type !== 'bomb') return true;
  if (b.type === 'bomb' && a.type !== 'bomb') return false;
  if (a.type !== b.type) return false;
  if (a.cards.length !== b.cards.length) return false;
  return a.mainRank > b.mainRank;
}

export function isBomb(combo) {
  return !!combo && (combo.type === 'bomb' || combo.type === 'rocket');
}

const CHAIN_TYPES = new Set(['straight', 'straight_pair', 'plane', 'plane_single', 'plane_pair']);

/**
 * 列出手牌中所有可出的组合（每种结构只取一个代表，足够用于提示与机器人）。
 */
export function generateCombos(hand) {
  const groups = new Map();
  for (const id of hand) {
    const r = cardRank(id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(id);
  }
  for (const ids of groups.values()) ids.sort((a, b) => a - b);

  const out = [];
  const seen = new Set();
  const push = (cards) => {
    if (!cards || cards.length === 0) return;
    const ids = [...new Set(cards)];
    if (ids.length !== cards.length) return;
    const key = ids.slice().sort((a, b) => a - b).join(',');
    if (seen.has(key)) return;
    const combo = analyze(ids);
    if (!combo) return;
    seen.add(key);
    out.push({ cards: combo.cards, combo });
  };

  const ranks = [...groups.keys()].sort((a, b) => a - b);

  // 单、对、三、炸
  for (const r of ranks) {
    const ids = groups.get(r);
    push([ids[0]]);
    if (ids.length >= 2) push(ids.slice(0, 2));
    if (ids.length >= 3) push(ids.slice(0, 3));
    if (ids.length === 4) push(ids.slice(0, 4));
  }

  // 王炸
  if (groups.has(16) && groups.has(17)) {
    push([groups.get(16)[0], groups.get(17)[0]]);
  }

  // 顺子
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] > 14) continue;
    const run = [];
    for (let j = i; j < ranks.length; j++) {
      if (j > i && ranks[j] !== ranks[j - 1] + 1) break;
      if (ranks[j] > 14) break;
      run.push(ranks[j]);
      if (run.length >= 5) push(run.map((r) => groups.get(r)[0]));
    }
  }

  // 连对
  const pairRanks = ranks.filter((r) => r <= 14 && groups.get(r).length >= 2);
  for (let i = 0; i < pairRanks.length; i++) {
    const run = [];
    for (let j = i; j < pairRanks.length; j++) {
      if (j > i && pairRanks[j] !== pairRanks[j - 1] + 1) break;
      run.push(pairRanks[j]);
      if (run.length >= 3) {
        push(run.flatMap((r) => groups.get(r).slice(0, 2)));
      }
    }
  }

  // 飞机（纯）
  const trioRanks = ranks.filter((r) => r <= 14 && groups.get(r).length >= 3);
  for (let i = 0; i < trioRanks.length; i++) {
    const run = [];
    for (let j = i; j < trioRanks.length; j++) {
      if (j > i && trioRanks[j] !== trioRanks[j - 1] + 1) break;
      run.push(trioRanks[j]);
      if (run.length >= 2) {
        push(run.flatMap((r) => groups.get(r).slice(0, 3)));
      }
    }
  }

  // 三带一 / 三带二
  for (const r of ranks) {
    const ids = groups.get(r);
    if (ids.length < 3) continue;
    const trio = ids.slice(0, 3);
    const single = lowestAttachment(groups, new Set([r]), 1, 1);
    if (single) push([...trio, ...single]);
    const pair = lowestAttachment(groups, new Set([r]), 1, 2);
    if (pair) push([...trio, ...pair]);
  }

  // 飞机带单 / 飞机带对
  for (let i = 0; i < trioRanks.length; i++) {
    const run = [];
    for (let j = i; j < trioRanks.length; j++) {
      if (j > i && trioRanks[j] !== trioRanks[j - 1] + 1) break;
      run.push(trioRanks[j]);
      if (run.length >= 2) {
        const body = run.flatMap((r) => groups.get(r).slice(0, 3));
        const exclude = new Set(run);
        const singles = lowestAttachment(groups, exclude, run.length, 1);
        if (singles) push([...body, ...singles]);
        const pairs = lowestAttachment(groups, exclude, run.length, 2);
        if (pairs) push([...body, ...pairs]);
      }
    }
  }

  // 四带二
  for (const r of ranks) {
    const ids = groups.get(r);
    if (ids.length !== 4) continue;
    const restIds = hand
      .filter((id) => cardRank(id) !== r)
      .sort((a, b) => cardRank(a) - cardRank(b) || a - b);
    if (restIds.length >= 2) push([...ids, ...restIds.slice(0, 2)]);
    const pair = lowestAttachment(groups, new Set([r]), 2, 2);
    if (pair) push([...ids, ...pair]);
  }

  return out;
}

// 从其他 rank 中取 count 组、每组 need 张，优先最低 rank
function lowestAttachment(groups, excludeRanks, count, need) {
  const picks = [];
  const ranks = [...groups.keys()]
    .filter((r) => !excludeRanks.has(r) && groups.get(r).length >= need)
    .sort((a, b) => a - b);
  for (const r of ranks) {
    if (picks.length >= count * need) break;
    picks.push(...groups.get(r).slice(0, need));
  }
  return picks.length === count * need ? picks : null;
}

function comboCost(item, quadRanks) {
  const { combo, cards } = item;
  let cost = combo.mainRank;
  if (combo.type === 'bomb') cost += 500;
  if (combo.type === 'rocket') cost += 800;
  if (combo.type !== 'bomb' && combo.type !== 'rocket' && cards.some((c) => quadRanks.has(cardRank(c)))) {
    cost += 200; // 尽量不拆炸弹
  }
  // 同等大小时，优先出更多张（推进牌局）
  cost += cards.length * 0.01;
  return cost;
}

/**
 * 拆牌代价等级：0 表示没有拆任何对子/三张/炸弹，数字越大拆得越狠。
 * 例如手里有对 7 时把一张 7 当单张出，等级为 2；单张 10 等级为 0。
 */
export function splitTier(combo, cards, handOrCounts) {
  if (!combo) return 99;
  if (combo.type === 'bomb' || combo.type === 'rocket') return 50;
  const counts = handOrCounts instanceof Map ? handOrCounts : rankCounts(handOrCounts || []);
  const used = rankCounts(cards || []);
  let tier = 0;
  for (const [r, u] of used) {
    const total = counts.get(r) || 0;
    if (u >= total) continue;
    if (total >= 4) tier = Math.max(tier, 4);
    else if (total === 3) tier = Math.max(tier, 3);
    else if (total === 2) tier = Math.max(tier, 2);
    else tier = Math.max(tier, 1);
  }
  return tier;
}

/**
 * 给一个建议出牌（提示 / 机器人）。
 * @param {number[]} hand
 * @param {{type:string,len:number,mainRank:number,cards:number[]}|null} lastCombo
 */
export function suggestPlay(hand, lastCombo) {
  if (!hand || hand.length === 0) return null;
  const all = generateCombos(hand);
  if (all.length === 0) return null;

  const quadRanks = new Set();
  const counts = rankCounts(hand);
  for (const [r, c] of counts) if (c === 4) quadRanks.add(r);

  const byCost = (a, b) => comboCost(a, quadRanks) - comboCost(b, quadRanks);

  if (lastCombo) {
    const able = all.filter((item) => beats(item.combo, lastCombo));
    if (able.length === 0) return null;
    const normal = able.filter((item) => !isBomb(item.combo));
    const pool = normal.length ? normal : able;
    const byHint = (a, b) => {
      const ta = splitTier(a.combo, a.cards, counts);
      const tb = splitTier(b.combo, b.cards, counts);
      if (ta !== tb) return ta - tb;
      if (a.combo.mainRank !== b.combo.mainRank) return a.combo.mainRank - b.combo.mainRank;
      return byCost(a, b);
    };
    return pool.slice().sort(byHint)[0];
  }

  const whole = analyze(hand);
  if (whole) return { cards: whole.cards, combo: whole };

  const normal = all.filter((item) => !isBomb(item.combo));
  const chains = normal.filter((item) => CHAIN_TYPES.has(item.combo.type));
  if (chains.length) return chains.slice().sort(byCost)[0];

  return (normal.length ? normal : all).slice().sort(byCost)[0];
}

/**
 * 双击某张牌时的智能选牌：优先炸弹/三张/对子，否则尝试包含该牌的顺子/连对。
 * @param {number[]} hand
 * @param {number} anchorId
 * @returns {number[]}
 */
export function smartSelection(hand, anchorId) {
  if (!Array.isArray(hand) || !hand.includes(anchorId)) return [];
  const anchor = cardRank(anchorId);
  const byRank = new Map();
  for (const id of hand) {
    const r = cardRank(id);
    if (!byRank.has(r)) byRank.set(r, []);
    byRank.get(r).push(id);
  }
  const own = byRank.get(anchor) || [];
  if (own.length >= 4) return own.slice(0, 4);
  if (own.length === 3) return own.slice(0, 3);
  if (own.length === 2) return own.slice(0, 2);

  if (anchor <= 14) {
    // 顺子：找包含当前牌的最长连续段
    const present = new Set([...byRank.keys()].filter((r) => r <= 14));
    if (present.has(anchor)) {
      let lo = anchor;
      let hi = anchor;
      while (present.has(lo - 1)) lo -= 1;
      while (present.has(hi + 1)) hi += 1;
      if (hi - lo + 1 >= 5) {
        const run = [];
        for (let r = lo; r <= hi; r++) run.push(byRank.get(r)[0]);
        return run;
      }
    }

    // 连对：连续三对及以上
    const pairs = new Set([...byRank.entries()].filter(([, ids]) => ids.length >= 2).map(([r]) => r));
    if (pairs.has(anchor)) {
      let lo = anchor;
      let hi = anchor;
      while (pairs.has(lo - 1)) lo -= 1;
      while (pairs.has(hi + 1)) hi += 1;
      if (hi - lo + 1 >= 3) {
        const run = [];
        for (let r = lo; r <= hi; r++) run.push(byRank.get(r)[0], byRank.get(r)[1]);
        return run;
      }
    }
  }

  return [anchorId];
}

/**
 * 提示功能的所有可行选项。第一次为当前最优解，后续按代价从低到高排列，
 * 供连续点击“提示”时循环切换。
 * @param {number[]} hand
 * @param {{type:string,len:number,mainRank:number,cards:number[]}|null} lastCombo
 */
export function hintOptions(hand, lastCombo) {
  if (!hand || hand.length === 0) return [];
  const all = generateCombos(hand);
  if (all.length === 0) return [];

  const quadRanks = new Set();
  const counts = rankCounts(hand);
  for (const [r, c] of counts) if (c === 4) quadRanks.add(r);
  const byCost = (a, b) => comboCost(a, quadRanks) - comboCost(b, quadRanks);

  const first = suggestPlay(hand, lastCombo);
  const pool = (lastCombo ? all.filter((item) => beats(item.combo, lastCombo)) : all.slice())
    .slice()
    .sort((a, b) => {
      if (lastCombo) {
        const ta = splitTier(a.combo, a.cards, counts);
        const tb = splitTier(b.combo, b.cards, counts);
        if (ta !== tb) return ta - tb;
        if (a.combo.mainRank !== b.combo.mainRank) {
          return a.combo.mainRank - b.combo.mainRank;
        }
      }
      return byCost(a, b);
    });

  const seen = new Set();
  const out = [];
  const add = (item) => {
    if (!item || !item.cards || item.cards.length === 0) return;
    const key = item.cards.slice().sort((a, b) => a - b).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };

  add(first);
  for (const item of pool) add(item);
  return out;
}

/**
 * 拖选组合自动识别：选中的牌不合法时，尝试从里面提取最长的合法牌型。
 * 例如拖选 33445678 会自动识别为顺子 345678。
 */
export function inferComboSelection(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  const whole = analyze(cards);
  if (whole) return whole.cards.slice();
  const counts = rankCounts(cards);
  const selectedRanks = new Set(cards.map(cardRank));
  const combos = generateCombos(cards)
    .map((item) => {
      const candRanks = new Set(item.cards.map(cardRank));
      let covered = 0;
      for (const r of selectedRanks) if (candRanks.has(r)) covered += 1;
      return {
        ...item,
        covered,
        tier: splitTier(item.combo, item.cards, counts),
        isChain: CHAIN_TYPES.has(item.combo.type)
      };
    })
    .sort((a, b) => {
      // 优先覆盖更多不同的点数（拖选的牌里含重复牌时，优先保留完整顺子而不是只取中间连对）
      if (b.covered !== a.covered) return b.covered - a.covered;
      if (b.cards.length !== a.cards.length) return b.cards.length - a.cards.length;
      if (a.isChain !== b.isChain) return a.isChain ? -1 : 1;
      if (a.tier !== b.tier) return a.tier - b.tier;
      return a.combo.mainRank - b.combo.mainRank;
    });
  if (!combos.length) return cards.slice();
  const best = combos[0];
  const trimmed = cards.length - best.cards.length;
  const keptRanks = new Set(best.cards.map(cardRank));
  const coversAllRanks = [...selectedRanks].every((r) => keptRanks.has(r));
  const accept =
    best.cards.length >= 2 &&
    (coversAllRanks ||
      (best.isChain && best.cards.length >= 5 && trimmed <= 2) ||
      (trimmed === 1 && best.cards.length >= 3) ||
      (trimmed <= 2 && best.cards.length >= 4));
  return accept ? best.cards.slice() : cards.slice();
}
