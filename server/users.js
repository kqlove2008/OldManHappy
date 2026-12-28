// 账号与进度持久化：使用轻量 JSON 文件，避免引入数据库依赖。
// 生产环境数据放在 /opt/doudizhu/data/users.json（部署时保留 data 目录）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { applyProgress, INITIAL_COINS, levelFromExp } from '../public/shared/progression.js';
import { DEFAULT_CHARACTER, isCharacter, normalizeCharacter } from '../public/shared/characters.js';
import { DEFAULT_AVATAR, isAvatar, normalizeAvatar, defaultAvatarForName, resolveAvatar } from '../public/shared/avatars.js';
import {
  DEFAULT_CARD_BACK,
  normalizeCardStats,
  normalizeUnlockedBacks,
  computeUnlockedBacks,
  normalizeCardBack,
  canUseCardBack,
  isCardBackId
} from '../public/shared/card-backs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR =
  process.env.DDZ_DATA_DIR || path.join(path.resolve(__dirname, '..'), 'data');
const DATA_FILE = path.join(DATA_DIR, 'users.json');
const TOKEN_TTL = 30 * 24 * 60 * 60 * 1000;

let cache = null;

function load() {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    cache = {
      version: 1,
      users: Array.isArray(parsed.users) ? parsed.users : []
    };
  } catch {
    cache = { version: 1, users: [] };
  }
  return cache;
}

function save() {
  const data = load();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('[users] 保存失败:', err.message);
  }
}

function usernameKey(name) {
  return String(name || '').trim().toLowerCase();
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  if (ba.length !== bb.length) return false;
  try {
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function issueToken(user) {
  const token = crypto.randomBytes(24).toString('hex');
  user.token = token;
  user.tokenExpires = Date.now() + TOKEN_TTL;
  return token;
}

function validateName(name) {
  const trimmed = String(name || '').trim();
  if (!/^[\p{L}\p{N}_-]{2,12}$/u.test(trimmed)) {
    throw new Error('用户名需为 2-12 位中文、字母、数字、下划线或短横线');
  }
  return trimmed;
}

function validateNickname(nickname) {
  const trimmed = String(nickname || '').trim();
  if (!/^[\p{L}\p{N}_\- ]{1,12}$/u.test(trimmed)) {
    throw new Error('昵称需为 1-12 位中文、字母、数字、下划线或短横线');
  }
  return trimmed;
}

function validatePassword(password) {
  const pass = String(password || '');
  if (pass.length < 4 || pass.length > 32) {
    throw new Error('密码长度需为 4-32 位');
  }
  return pass;
}

export function publicUser(user) {
  if (!user) return null;
  const cardStats = normalizeCardStats(user.cardStats);
  const unlockedBacks = computeUnlockedBacks(cardStats, normalizeUnlockedBacks(user.unlockedBacks));
  const cardBack = normalizeCardBack(user.cardBack, unlockedBacks);
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname || user.username,
    level: levelFromExp(user.exp || 0),
    exp: user.exp || 0,
    coins: Number.isFinite(user.coins) ? user.coins : INITIAL_COINS,
    wins: user.wins || 0,
    losses: user.losses || 0,
    games: user.games || 0,
    character: normalizeCharacter(user.character || DEFAULT_CHARACTER),
    avatar: resolveAvatar(user.avatar, user.username || user.id),
    cardBack,
    unlockedBacks,
    cardStats,
    createdAt: user.createdAt || null
  };
}

export function registerUser({ username, password, character, nickname, avatar }) {
  const name = validateName(username);
  const nick = nickname ? validateNickname(nickname) : name;
  const pass = validatePassword(password);
  const char = isCharacter(character) ? character : DEFAULT_CHARACTER;
  const av = isAvatar(avatar) ? avatar : defaultAvatarForName(name);
  const data = load();
  const key = usernameKey(name);
  if (data.users.some((u) => usernameKey(u.username) === key)) {
    throw new Error('这个用户名已经被注册了');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const user = {
    id: 'u_' + crypto.randomBytes(8).toString('hex'),
    username: name,
    nickname: nick,
    usernameKey: key,
    salt,
    hash: hashPassword(pass, salt),
    level: 1,
    exp: 0,
    coins: INITIAL_COINS,
    wins: 0,
    losses: 0,
    games: 0,
    character: char,
    avatar: av,
    cardBack: DEFAULT_CARD_BACK,
    unlockedBacks: normalizeUnlockedBacks([]),
    cardStats: normalizeCardStats({}),
    createdAt: Date.now(),
    lastLogin: Date.now()
  };
  const token = issueToken(user);
  data.users.push(user);
  save();
  return { user, token };
}

export function loginUser({ username, password }) {
  const data = load();
  const user = data.users.find((u) => usernameKey(u.username) === usernameKey(username));
  if (!user || !safeEqual(hashPassword(String(password || ''), user.salt), user.hash)) {
    throw new Error('用户名或密码错误');
  }
  user.lastLogin = Date.now();
  const token = issueToken(user);
  save();
  return { user, token };
}

export function findByToken(token) {
  if (!token) return null;
  const data = load();
  const user = data.users.find((u) => u.token && safeEqual(u.token, token));
  if (!user) return null;
  if (!user.tokenExpires || user.tokenExpires < Date.now()) return null;
  return user;
}

export function logoutUser(userId) {
  const user = load().users.find((u) => u.id === userId);
  if (!user) return;
  delete user.token;
  delete user.tokenExpires;
  save();
}

export function setUserCharacter(userId, character) {
  if (!isCharacter(character)) return null;
  const user = load().users.find((u) => u.id === userId);
  if (!user) return null;
  user.character = character;
  save();
  return user;
}

export function setUserNickname(userId, nickname) {
  const nick = validateNickname(nickname);
  const user = load().users.find((u) => u.id === userId);
  if (!user) return null;
  user.nickname = nick;
  save();
  return user;
}

export function setUserAvatar(userId, avatar) {
  if (!isAvatar(avatar)) return null;
  const user = load().users.find((u) => u.id === userId);
  if (!user) return null;
  user.avatar = avatar;
  save();
  return user;
}

// 玩家之间赠送撒币：原子修改双方余额并写入 users.json
export function transferCoins(fromUserId, toUserId, amount) {
  const value = Math.floor(Number(amount));
  if (!Number.isFinite(value) || value <= 0) throw new Error('赠送数量需为正整数');
  if (!fromUserId || !toUserId || fromUserId === toUserId) throw new Error('不能赠送给自己');
  const data = load();
  const from = data.users.find((u) => u.id === fromUserId);
  const to = data.users.find((u) => u.id === toUserId);
  if (!from || !to) throw new Error('对方账号不存在或未登录');
  if (!Number.isFinite(from.coins) || from.coins < value) throw new Error('你的撒币不足');
  from.coins -= value;
  to.coins = (Number.isFinite(to.coins) ? to.coins : INITIAL_COINS) + value;
  save();
  return { from, to, fromCoins: from.coins, toCoins: to.coins };
}

export function setUserCardBack(userId, cardBack) {
  const user = load().users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: '账号不存在' };
  if (!isCardBackId(cardBack)) return { ok: false, error: '卡背不存在' };
  const unlocked = computeUnlockedBacks(user.cardStats, normalizeUnlockedBacks(user.unlockedBacks));
  user.unlockedBacks = unlocked;
  if (!canUseCardBack(cardBack, unlocked)) return { ok: false, error: '这个卡背还没有解锁' };
  user.cardBack = cardBack;
  save();
  return { ok: true, user };
}

function updateCardAchievementState(user, extraStats) {
  const before = normalizeUnlockedBacks(user.unlockedBacks);
  const stats = normalizeCardStats({ ...normalizeCardStats(user.cardStats), ...(extraStats || {}) });
  const after = computeUnlockedBacks(stats, before);
  const newlyUnlocked = after.filter((id) => !before.includes(id));
  user.cardStats = stats;
  user.unlockedBacks = after;
  if (!canUseCardBack(user.cardBack, after)) user.cardBack = DEFAULT_CARD_BACK;
  return newlyUnlocked;
}

export function recordCardGameResult(user, info = {}) {
  if (!user) return { newlyUnlocked: [] };
  const base = normalizeCardStats(user.cardStats);
  const patch = {};
  if (info.game === 'gongzhu') {
    patch.gzGames = base.gzGames + 1;
    if (info.won) patch.gzWins = base.gzWins + 1;
  } else if (info.game === 'showhand') {
    patch.shGames = base.shGames + 1;
    if (info.won) patch.shWins = base.shWins + 1;
  }
  const newlyUnlocked = updateCardAchievementState(user, patch);
  user.lastPlayedAt = Date.now();
  save();
  return { user, newlyUnlocked };
}

export function applyGameResult(user, info) {
  const progress = applyProgress(user, info);
  user.coins = progress.coins;
  user.exp = progress.exp;
  user.level = progress.level;
  user.games = (user.games || 0) + 1;
  if (info.won) user.wins = (user.wins || 0) + 1;
  else user.losses = (user.losses || 0) + 1;

  // 卡背成就：斗地主详细统计（局数/连胜/地主农民/炸弹王炸/春天等）
  const cs = normalizeCardStats(user.cardStats);
  const won = !!info.won;
  cs.ddzGames += 1;
  if (won) {
    cs.ddzWins += 1;
    cs.ddzStreak += 1;
    cs.ddzBestStreak = Math.max(cs.ddzBestStreak, cs.ddzStreak);
    if (info.role === 'landlord') cs.ddzLandlordWins += 1;
    else cs.ddzPeasantWins += 1;
  } else {
    cs.ddzStreak = 0;
  }
  const bombs = Math.max(0, Number(info.bombs) || 0);
  const rockets = Math.max(0, Number(info.rockets) || 0);
  cs.ddzBombs += bombs;
  cs.ddzRockets += rockets;
  if (won && (bombs > 0 || rockets > 0)) cs.ddzBombWins += 1;
  if (won && info.spring) cs.ddzSprings += 1;
  user.cardStats = cs;
  const newlyUnlocked = updateCardAchievementState(user, {});
  user.lastPlayedAt = Date.now();
  save();
  return { user, progress, newlyUnlocked };
}
