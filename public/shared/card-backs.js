// 卡背与卡背成就（服务端 / 客户端共用）
// 成就只根据服务端累计的 cardStats 解锁，客户端用同一份定义展示进度。

export const DEFAULT_CARD_BACK = 'wasteland';

export const CARD_BACKS = [
  {
    id: 'wasteland',
    name: '贫瘠之地',
    tag: '初始卡背',
    desc: '风沙、古老图腾与永不停歇的牌局。',
    accent: '#c98a4b',
    achievement: null
  },
  {
    id: 'zuldazar',
    name: '祖达萨',
    tag: '斗地主新星',
    desc: '黄金太阳与翡翠图腾，献给初露锋芒的牌手。',
    accent: '#27b7a2',
    achievement: 'ddz_rising'
  },
  {
    id: 'phoenix',
    name: '凤凰之谜',
    tag: '爆破专家',
    desc: '烈焰中重生的凤凰，奖励善用炸弹的牌手。',
    accent: '#e6a735',
    achievement: 'bomb_expert'
  },
  {
    id: 'golden_sky',
    name: '碧空流金',
    tag: '春天使者',
    desc: '碧空与流金交织，纪念一手不留的春天。',
    accent: '#f2c04c',
    achievement: 'spring_master'
  },
  {
    id: 'dragon',
    name: '苍龙纹章',
    tag: '三栖牌手',
    desc: '苍龙盘踞，属于在多种牌戏中都能取胜的人。',
    accent: '#4c8ee8',
    achievement: 'triple_card'
  },
  {
    id: 'clover',
    name: '三叶劲草',
    tag: '拱猪名手',
    desc: '三叶草在手，拱猪场上也能稳稳收分。',
    accent: '#65b84a',
    achievement: 'gongzhu_master'
  },
  {
    id: 'flame',
    name: '熔火之怒',
    tag: '连胜狂潮',
    desc: '熔岩与黑曜石，为连胜不止的牌桌霸主打造。',
    accent: '#ff7a32',
    achievement: 'streak_legend'
  },
  {
    id: 'shadow',
    name: '暗影漩涡',
    tag: '全能牌王',
    desc: '暗影与符文环绕，只有全能牌王才配拥有。',
    accent: '#9a6bff',
    achievement: 'all_rounder'
  },
  {
    id: 'jade',
    name: '翡翠梦境',
    tag: '卡背收藏家',
    desc: '集齐前面全部卡背成就后解锁的翡翠秘宝。',
    accent: '#38d6b0',
    achievement: 'collector'
  }
];

export const CARD_BACK_IDS = CARD_BACKS.map((b) => b.id);
export const CARD_BACK_MAP = Object.fromEntries(CARD_BACKS.map((b) => [b.id, b]));

export const CARD_STAT_KEYS = [
  'ddzGames',
  'ddzWins',
  'ddzStreak',
  'ddzBestStreak',
  'ddzLandlordWins',
  'ddzPeasantWins',
  'ddzBombs',
  'ddzRockets',
  'ddzBombWins',
  'ddzSprings',
  'gzGames',
  'gzWins',
  'shGames',
  'shWins'
];

export function normalizeCardStats(raw) {
  const stats = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const k of CARD_STAT_KEYS) {
    const n = Number(src[k]);
    stats[k] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  return stats;
}

export function cardGameKindsWon(stats) {
  const s = normalizeCardStats(stats);
  return (s.ddzWins > 0 ? 1 : 0) + (s.gzWins > 0 ? 1 : 0) + (s.shWins > 0 ? 1 : 0);
}

// 每个成就由多个条件组成（不是单一局数），勾选全部条件才解锁对应卡背
export const ACHIEVEMENTS = [
  {
    id: 'ddz_rising',
    backId: 'zuldazar',
    name: '斗地主新星',
    icon: '🌴',
    desc: '累计参加斗地主、取得胜利并打出连胜。',
    tasks: [
      { label: '参加斗地主', need: 10, get: (s) => s.ddzGames },
      { label: '斗地主获胜', need: 3, get: (s) => s.ddzWins },
      { label: '最高连胜', need: 2, get: (s) => s.ddzBestStreak }
    ]
  },
  {
    id: 'bomb_expert',
    backId: 'phoenix',
    name: '爆破专家',
    icon: '💥',
    desc: '多打炸弹/王炸，并靠爆破拿下胜局。',
    tasks: [
      { label: '打出炸弹或王炸', need: 6, get: (s) => s.ddzBombs + s.ddzRockets },
      { label: '爆破局获胜', need: 2, get: (s) => s.ddzBombWins }
    ]
  },
  {
    id: 'spring_master',
    backId: 'golden_sky',
    name: '春天使者',
    icon: '🌤️',
    desc: '打出春天/反春，同时保持足够的斗地主胜场。',
    tasks: [
      { label: '斗地主获胜', need: 8, get: (s) => s.ddzWins },
      { label: '春天/反春', need: 2, get: (s) => s.ddzSprings }
    ]
  },
  {
    id: 'triple_card',
    backId: 'dragon',
    name: '三栖牌手',
    icon: '🐉',
    desc: '斗地主、拱猪、梭哈都要下场，并至少在其中两种取胜。',
    tasks: [
      { label: '斗地主局数', need: 5, get: (s) => s.ddzGames },
      { label: '拱猪对局', need: 1, get: (s) => s.gzGames },
      { label: '梭哈对局', need: 1, get: (s) => s.shGames },
      { label: '取胜的牌种', need: 2, get: (s) => cardGameKindsWon(s) }
    ]
  },
  {
    id: 'gongzhu_master',
    backId: 'clover',
    name: '拱猪名手',
    icon: '🍀',
    desc: '在拱猪场站稳脚跟，同时兼顾斗地主胜场。',
    tasks: [
      { label: '拱猪对局', need: 5, get: (s) => s.gzGames },
      { label: '拱猪获胜', need: 3, get: (s) => s.gzWins },
      { label: '斗地主获胜', need: 5, get: (s) => s.ddzWins }
    ]
  },
  {
    id: 'streak_legend',
    backId: 'flame',
    name: '连胜狂潮',
    icon: '🔥',
    desc: '斗地主打出长连胜，并在梭哈中赢过一局。',
    tasks: [
      { label: '斗地主最高连胜', need: 4, get: (s) => s.ddzBestStreak },
      { label: '斗地主获胜', need: 12, get: (s) => s.ddzWins },
      { label: '梭哈获胜', need: 1, get: (s) => s.shWins }
    ]
  },
  {
    id: 'all_rounder',
    backId: 'shadow',
    name: '全能牌王',
    icon: '🌀',
    desc: '三种卡牌游戏都要有足够的胜场。',
    tasks: [
      { label: '斗地主获胜', need: 20, get: (s) => s.ddzWins },
      { label: '拱猪获胜', need: 3, get: (s) => s.gzWins },
      { label: '梭哈获胜', need: 3, get: (s) => s.shWins }
    ]
  },
  {
    id: 'collector',
    backId: 'jade',
    name: '卡背收藏家',
    icon: '💎',
    desc: '解锁前面全部 7 个卡背成就（不含本成就）。',
    tasks: [
      { label: '已解锁其他卡背成就', need: CARD_BACKS.length - 2, get: (s, unlocked) => unlocked.length - 1 }
    ]
  }
];

export const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementForBack(backId) {
  const b = CARD_BACK_MAP[backId];
  if (!b || !b.achievement) return null;
  return ACHIEVEMENT_MAP[b.achievement] || null;
}

export function isCardBackId(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CARD_BACK_MAP, id);
}

// 既支持传已解锁列表，也支持传 user 对象
function unlockedListOf(input) {
  if (Array.isArray(input)) return input.filter(isCardBackId);
  if (input && typeof input === 'object') return normalizeUnlockedBacks(input.unlockedBacks);
  return [];
}

export function normalizeUnlockedBacks(raw) {
  const set = new Set([DEFAULT_CARD_BACK]);
  if (Array.isArray(raw)) for (const id of raw) if (isCardBackId(id)) set.add(id);
  return CARD_BACK_IDS.filter((id) => set.has(id));
}

// 计算应解锁列表（顺序处理，最后一个“卡背收藏家”依赖前面结果）
export function computeUnlockedBacks(stats, existing = []) {
  const s = normalizeCardStats(stats);
  const unlocked = new Set(normalizeUnlockedBacks(existing));
  for (const ach of ACHIEVEMENTS) {
    const ok = ach.tasks.every((task) => task.get(s, [...unlocked]) >= task.need);
    if (ok) unlocked.add(ach.backId);
  }
  return CARD_BACK_IDS.filter((id) => unlocked.has(id));
}

export function unlockNewCardBacks(stats, existing = []) {
  const before = new Set(normalizeUnlockedBacks(existing));
  const after = computeUnlockedBacks(stats, existing);
  return after.filter((id) => !before.has(id));
}

export function evaluateAchievements(stats, unlockedInput = []) {
  const s = normalizeCardStats(stats);
  const unlocked = new Set(computeUnlockedBacks(s, unlockedListOf(unlockedInput)));
  return ACHIEVEMENTS.map((ach) => {
    const tasks = ach.tasks.map((task) => {
      const value = Math.max(0, Number(task.get(s, [...unlocked])) || 0);
      return {
        label: task.label,
        need: task.need,
        value: Math.min(value, task.need),
        raw: value,
        done: value >= task.need
      };
    });
    const total = tasks.reduce((sum, t) => sum + t.need, 0) || 1;
    const done = tasks.reduce((sum, t) => sum + Math.min(t.raw, t.need), 0);
    return {
      id: ach.id,
      backId: ach.backId,
      name: ach.name,
      icon: ach.icon,
      desc: ach.desc,
      unlocked: unlocked.has(ach.backId),
      tasks,
      pct: Math.min(100, Math.round((done / total) * 100))
    };
  });
}

export function canUseCardBack(backId, unlockedInput = []) {
  return isCardBackId(backId) && unlockedListOf(unlockedInput).includes(backId);
}

export function normalizeCardBack(backId, unlockedInput = []) {
  const unlocked = unlockedListOf(unlockedInput);
  return isCardBackId(backId) && unlocked.includes(backId) ? backId : DEFAULT_CARD_BACK;
}
