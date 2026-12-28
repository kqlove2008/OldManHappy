import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './game.js';
import { createCheckersHub } from './checkers.js';
import { createGongzhuHub } from './gongzhu.js';
import { createDoushouHub } from './doushou.js';
import { createBilliardsHub } from './billiards.js';
import { createFeixingHub } from './feixing.js';
import { createExtraHub } from './extra-hub.js';
import {
  registerUser,
  loginUser,
  findByToken,
  logoutUser,
  setUserCharacter,
  setUserNickname,
  setUserAvatar,
  setUserCardBack,
  transferCoins,
  publicUser
} from './users.js';
import { DEFAULT_CHARACTER, isCharacter, normalizeCharacter } from '../public/shared/characters.js';
import { DEFAULT_AVATAR, isAvatar, normalizeAvatar, resolveAvatar } from '../public/shared/avatars.js';
import { INITIAL_COINS } from '../public/shared/progression.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg'
};

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';

  const file = path.resolve(PUBLIC_DIR, '.' + pathname);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    // 音频文件允许缓存，页面与脚本保持 no-store，方便更新。
    const cache = ext === '.mp3' ? 'public, max-age=604800' : 'no-store';
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        let start = match[1] ? Number(match[1]) : 0;
        let end = match[2] ? Number(match[2]) : data.length - 1;
        if (!match[1] && match[2]) {
          const suffix = Number(match[2]);
          start = Math.max(0, data.length - suffix);
          end = data.length - 1;
        }
        if (start >= data.length || start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${data.length}` });
          res.end();
          return;
        }
        end = Math.min(end, data.length - 1);
        res.writeHead(206, {
          'Content-Type': type,
          'Cache-Control': cache,
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${data.length}`,
          'Content-Length': end - start + 1
        });
        res.end(data.subarray(start, end + 1));
        return;
      }
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': cache,
      'Accept-Ranges': 'bytes',
      'Content-Length': data.length
    });
    res.end(data);
  });
}

function randomId() {
  return 'p' + Math.random().toString(36).slice(2, 10);
}

function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10);
}

const BOT_NAMES = ['机器人·小智', '机器人·阿福', '机器人·阿花', '机器人·大壮'];
const MATCH_WAIT_MS = Number(process.env.MATCH_FILL_MS) || 20000;
const TABLE_COUNT = 8;
const HALL_COUNT = 6;
const ACTIONS = {
  naogua: { label: '脑瓜崩', emoji: '💥' },
  qiannian: { label: '千年杀', emoji: '🗡️' },
  dabidao: { label: '大比兜', emoji: '🖐️' },
  baiyan: { label: '白眼', emoji: '🙄' },
  pai: { label: '拍了拍', emoji: '👉' }
};

export function start(port = Number(process.env.PORT) || 3000, options = {}) {
  const matchWaitMs = Number(options.matchWaitMs) || MATCH_WAIT_MS;
  const allowGuest = options.allowGuest === true || process.env.ALLOW_GUEST === '1';
  const host = (process.env.HOST || '').trim();
  const rooms = new Map();
  const tables = [];
  let queue = [];

  const server = http.createServer(serveStatic);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const send = (ws, obj) => {
    if (ws.readyState === 1) {
      try {
        ws.send(JSON.stringify(obj));
      } catch {}
    }
  };

  const applyAuth = (ws, user, token) => {
    ws.user = user;
    ws.meta.name = user.nickname || user.username;
    ws.meta.character = normalizeCharacter(user.character || DEFAULT_CHARACTER);
    ws.meta.avatar = resolveAvatar(user.avatar, user.username || user.id);
    ws.meta.level = user.level || 1;
    ws.meta.exp = user.exp || 0;
    ws.meta.coins = user.coins;
    send(ws, { t: 'auth', user: publicUser(user), token });
  };

  function handleRegister(ws, msg) {
    if (ws.meta.roomId != null) {
      send(ws, { t: 'authError', message: '牌局中不能注册账号' });
      return;
    }
    try {
      const { user, token } = registerUser({
        username: msg.username,
        password: msg.password,
        character: msg.character,
        nickname: msg.nickname,
        avatar: msg.avatar
      });
      applyAuth(ws, user, token);
      broadcastLobby();
      broadcastTables();
    } catch (err) {
      send(ws, { t: 'authError', message: err.message || '注册失败' });
    }
  }

  function handleLogin(ws, msg) {
    if (ws.meta.roomId != null) {
      send(ws, { t: 'authError', message: '牌局中不能切换账号' });
      return;
    }
    try {
      const { user, token } = loginUser({
        username: msg.username,
        password: msg.password
      });
      applyAuth(ws, user, token);
      broadcastLobby();
      broadcastTables();
    } catch (err) {
      send(ws, { t: 'authError', message: err.message || '登录失败' });
    }
  }

  function handleTokenAuth(ws, msg) {
    if (ws.meta.roomId != null) return;
    const user = findByToken(msg.token);
    if (!user) {
      send(ws, { t: 'authFailed' });
      return;
    }
    applyAuth(ws, user, user.token);
    broadcastTables();
  }

  function handleNickname(ws, msg) {
    if (!ws.user) {
      send(ws, { t: 'authError', message: '请先登录' });
      return;
    }
    if (ws.meta.roomId != null) {
      send(ws, { t: 'authError', message: '牌局中不能修改昵称' });
      return;
    }
    try {
      const user = setUserNickname(ws.user.id, msg.nickname);
      ws.user = user;
      ws.meta.name = user.nickname || user.username;
      send(ws, { t: 'nickname', user: publicUser(user) });
      broadcastTables();
    } catch (err) {
      send(ws, { t: 'authError', message: err.message || '修改昵称失败' });
    }
  }

  function handleCharacter(ws, msg) {
    const character = isCharacter(msg.character) ? msg.character : null;
    if (!character) return;
    let user = ws.user;
    if (user) {
      const updated = setUserCharacter(user.id, character);
      if (updated) {
        ws.user = updated;
        user = updated;
      }
    }
    ws.meta.character = character;
    send(ws, {
      t: 'character',
      character,
      user: user ? publicUser(user) : null,
      guest: !user
    });
    if (ws.meta.roomId != null) {
      const room = rooms.get(ws.meta.roomId);
      if (room) room.setCharacter(ws.meta.id, character);
    }
    broadcastTables();
  }

  function handleCardBack(ws, msg) {
    const backId = typeof msg.cardBack === 'string' ? msg.cardBack : '';
    let user = ws.user;
    if (!user) {
      // 游客只能用默认卡背，本地保存由前端处理
      send(ws, { t: 'cardBack', cardBack: backId === 'wasteland' ? backId : 'wasteland', guest: true });
      return;
    }
    const res = setUserCardBack(user.id, backId);
    if (!res.ok) {
      send(ws, { t: 'authError', message: res.error || '卡背设置失败' });
      send(ws, { t: 'cardBack', user: publicUser(ws.user), cardBack: publicUser(ws.user).cardBack });
      return;
    }
    ws.user = res.user;
    user = res.user;
    send(ws, { t: 'cardBack', user: publicUser(user), cardBack: publicUser(user).cardBack });
  }

  function handleAvatar(ws, msg) {
    const avatar = isAvatar(msg.avatar) ? msg.avatar : null;
    if (!avatar) return;
    let user = ws.user;
    if (user) {
      const updated = setUserAvatar(user.id, avatar);
      if (updated) {
        ws.user = updated;
        user = updated;
      }
    }
    ws.meta.avatar = avatar;
    send(ws, { t: 'avatar', avatar, user: user ? publicUser(user) : null });
    if (ws.meta.roomId != null) {
      const room = rooms.get(ws.meta.roomId);
      if (room) room.setAvatar(ws.meta.id, avatar);
    }
    broadcastTables();
  }

  const onlineCount = () => wss.clients.size;
  const checkersHub = createCheckersHub({
    allowGuest,
    send,
    onlineCount,
    getClients: () => wss.clients,
    botDelayMs: options.checkersBotDelayMs,
    turnMs: options.checkersTurnMs,
    endResetMs: options.checkersEndResetMs
  });
  const gongzhuHub = createGongzhuHub({
    allowGuest,
    send,
    onlineCount,
    getClients: () => wss.clients,
    botDelayMs: options.gzBotDelayMs,
    turnMs: options.gzTurnMs,
    revealMs: options.gzRevealMs,
    nextHandMs: options.gzNextHandMs,
    endResetMs: options.gzEndResetMs
  });
  const doushouHub = createDoushouHub({
    allowGuest,
    send,
    onlineCount,
    getClients: () => wss.clients,
    botDelayMs: options.dsBotDelayMs,
    turnMs: options.dsTurnMs,
    endResetMs: options.dsEndResetMs
  });
  const feixingHub = createFeixingHub({
    allowGuest,
    send,
    onlineCount,
    getClients: () => wss.clients,
    botDelayMs: options.fxBotDelayMs,
    turnMs: options.fxTurnMs,
    endResetMs: options.fxEndResetMs,
    random: options.fxRandom
  });
  const billiardsHub = createBilliardsHub({
    allowGuest,
    send,
    onlineCount,
    getClients: () => wss.clients,
    botDelayMs: options.blBotDelayMs,
    turnMs: options.blTurnMs,
    endResetMs: options.blEndResetMs
  });
  const extraHub = createExtraHub({
    allowGuest,
    send,
    getClients: () => wss.clients,
    botDelayMs: options.extraBotDelayMs,
    turnMs: options.extraTurnMs,
    endResetMs: options.extraEndResetMs
  });

  const broadcastLobby = () => {
    cleanQueue();
    for (const client of wss.clients) {
      if (client.meta && client.meta.roomId == null) {
        send(client, {
          t: 'lobby',
          online: onlineCount(),
          queue: queue.length,
          queued: queue.includes(client)
        });
      }
    }
  };

  const removeFromQueue = (ws) => {
    queue = queue.filter((x) => x !== ws);
  };

  function cleanQueue() {
    queue = queue.filter(
      (ws) => ws.readyState === 1 && !ws.meta.roomId
    );
  }

  // ---------- 固定牌桌大厅 ----------
  function tableSummary(room) {
    return {
      id: room.id,
      hallId: room.hallId || 1,
      tableNo: room.tableNo,
      phase: room.phase,
      botRequest: room.botRequest
        ? {
            requesterSeat: room.botRequest.requesterSeat,
            approvals: room.botRequest.approvals.slice()
          }
        : null,
      players: room.players
        .filter((p) => p.isBot || p.ws)
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          seat: p.seat,
          name: p.name,
          avatar: p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR),
          character: normalizeCharacter(p.character || DEFAULT_CHARACTER),
          level: p.level || 1,
          ready: !!p.ready,
          isBot: p.isBot,
          online: p.isBot || !!(p.ws && p.ws.readyState === 1),
          auto: !!p.auto,
          connected: p.connected !== false
        }))
    };
  }

  const hallOnline = (hall) =>
    [...wss.clients].filter((c) => c.meta && (c.meta.hallId || 1) === hall).length;

  function hallTableList(hall) {
    return tables
      .filter((r) => r.tableNo && (r.hallId || 1) === hall)
      .map(tableSummary);
  }

  function broadcastTables() {
    if (!wss) return;
    for (const client of wss.clients) {
      if (!client.meta) continue;
      const hall = client.meta.hallId || 1;
      send(client, {
        t: 'tables',
        hall,
        online: hallOnline(hall),
        queue: queue.length,
        tables: hallTableList(hall)
      });
    }
  }

  function createTable(no, hallId = 1) {
    const room = new Room();
    room.tableNo = no;
    room.hallId = hallId;
    room.phase = 'lobby';
    room.onTableChanged = () => broadcastTables();
    rooms.set(room.id, room);
    tables.push(room);
    return room;
  }

  for (let hall = 1; hall <= HALL_COUNT; hall++) {
    for (let i = 1; i <= TABLE_COUNT; i++) createTable(i, hall);
  }

  function resetTableLobby(room, keepHumans = true) {
    if (!room || !room.tableNo) return;
    room.resetToLobby(keepHumans);
    broadcastTables();
  }

  function clearBotRequestIfNeeded(room) {
    if (!room.botRequest) return;
    const humans = room.players.filter((p) => !p.isBot);
    const requester = humans.find((p) => p.seat === room.botRequest.requesterSeat);
    if (!requester || humans.length < 2 || humans.length > 2) {
      room.botRequest = null;
    }
  }

  function fillTableBots(room) {
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    let idx = 0;
    while (room.players.length < 3 && idx < names.length) {
      const bot = room.addBot(names[idx++]);
      if (!bot) break;
      bot.ready = true;
    }
  }

  function beginTableGame(room) {
    if (!room || room.phase !== 'lobby') return;
    room.botRequest = null;
    for (const p of room.players) if (p.isBot) p.ready = true;
    room.start();
    broadcastTables();
  }

  function removeFromLobby(room, playerId) {
    room.players = room.players.filter((p) => p.id !== playerId);
    clearBotRequestIfNeeded(room);
    room.sendAll();
    broadcastTables();
  }

  function leaveTableFor(ws) {
    if (ws.meta.roomId == null) return;
    const room = rooms.get(ws.meta.roomId);
    const id = ws.meta.id;
    ws.meta.roomId = null;
    if (!room) return;
    if (room.tableNo) {
      if (room.phase === 'lobby') {
        removeFromLobby(room, id);
      } else if (room.phase === 'bid' || room.phase === 'play') {
        room.removePlayer(id, `${ws.meta.name || '玩家'} 退出，已托管`);
        broadcastTables();
      } else if (room.phase === 'ended') {
        room.players = room.players.filter((p) => p.id !== id);
        const onlineHumans = room.players.some(
          (p) => !p.isBot && p.ws && p.ws.readyState === 1
        );
        resetTableLobby(room, onlineHumans);
      }
    } else {
      room.removePlayer(id, `${ws.meta.name || '玩家'} 离开了房间`);
    }
  }

  function createRoom() {
    const room = new Room();
    room.onDestroy = (r) => rooms.delete(r.id);
    rooms.set(room.id, room);
    return room;
  }

  function matchmake() {
    cleanQueue();
    while (queue.length >= 3) {
      const trio = queue.splice(0, 3);
      const room = createRoom();
      for (const ws of trio) {
        if (ws.meta.roomId != null) {
          rooms.delete(room.id);
          continue;
        }
        room.addHuman(ws);
      }
      if (room.players.length === 3) {
        room.start();
      } else {
        rooms.delete(room.id);
        room.destroy(null);
      }
    }
    broadcastLobby();
  }

  function startPractice(ws) {
    const room = createRoom();
    room.addHuman(ws);
    fillBots(room, 2);
    room.start();
  }

  function fillBots(room, count) {
    const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < count && room.players.length < 3; i++) {
      room.addBot(names[i]);
    }
  }

  // 排队超过 matchWaitMs 仍凑不齐三人时，自动用机器人补位
  function fillWithBots() {
    cleanQueue();
    if (queue.length === 0) return;
    const humans = queue.splice(0, 3);
    const room = createRoom();
    for (const ws of humans) {
      if (ws.meta.roomId != null) continue;
      room.addHuman(ws);
    }
    if (room.players.length === 0) {
      rooms.delete(room.id);
      room.destroy(null);
      return;
    }
    fillBots(room, 3 - room.players.length);
    room.start();
    broadcastLobby();
  }

  function handleJoin(ws, msg) {
    if (ws.meta.roomId != null) {
      send(ws, { t: 'error', message: '你已经在牌桌中' });
      return;
    }
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再开始游戏' });
      return;
    }
    removeFromQueue(ws);
    ws.meta.name = ws.user
      ? ws.user.nickname || ws.user.username
      : cleanName(msg.name) || '玩家' + ws.meta.id.slice(-4);
    ws.meta.character = ws.user
      ? normalizeCharacter(ws.user.character)
      : isCharacter(msg.character)
        ? msg.character
        : ws.meta.character || DEFAULT_CHARACTER;

    if (msg.mode === 'practice') {
      startPractice(ws);
    } else {
      ws.meta.queuedAt = Date.now();
      queue.push(ws);
      matchmake();
    }
    broadcastLobby();
  }

  function withRoom(ws, fn) {
    if (ws.meta.roomId == null) {
      send(ws, { t: 'error', message: '你不在牌桌中' });
      return;
    }
    const room = rooms.get(ws.meta.roomId);
    if (!room) {
      ws.meta.roomId = null;
      send(ws, { t: 'roomClosed', reason: '房间已不存在' });
      return;
    }
    const player = room.players.find((p) => p.id === ws.meta.id);
    if (!player) return;
    fn(room, player);
  }

  function leaveRoom(ws) {
    removeFromQueue(ws);
    if (ws.meta.roomId != null) {
      leaveTableFor(ws);
      broadcastTables();
    }
  }

  // 刷新页面 / 网络断开：斗地主牌桌保留座位等待重连（大厅宽限 60 秒，对局中沿用自动托管）
  function softLeaveDoudizhu(ws) {
    removeFromQueue(ws);
    if (ws.meta.roomId == null) return;
    const room = rooms.get(ws.meta.roomId);
    const id = ws.meta.id;
    if (!room) { ws.meta.roomId = null; return; }
    const p = room.players.find((x) => x.id === id && !x.isBot);
    if (!p) { ws.meta.roomId = null; return; }
    // 旧连接关闭时，座位已经被新连接接管：只清理旧连接标记
    if (p.ws && p.ws !== ws) { ws.meta.roomId = null; return; }
    if (room.tableNo && room.phase === 'lobby') {
      p.ws = null;
      p.connected = false;
      ws.meta.roomId = null;
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      p.disconnectTimer = setTimeout(() => {
        p.disconnectTimer = null;
        if (p.ws) return;
        const r = rooms.get(room.id);
        if (!r || r.phase !== 'lobby') return;
        r.players = r.players.filter((x) => x.id !== p.id);
        r.sendAll();
        broadcastTables();
      }, 60000);
      p.disconnectTimer.unref?.();
      room.sendAll();
      broadcastTables();
      return;
    }
    leaveTableFor(ws);
    broadcastTables();
  }

  // 页面刷新 / 重新登录后恢复原牌桌座位
  function handleRejoin(ws, msg) {
    if (ws.meta.roomId != null) return;
    const tableId = Number(msg.tableId);
    const seat = Number(msg.seat);
    const room = rooms.get(tableId);
    if (!room || !room.tableNo) {
      send(ws, { t: 'rejoinFailed', reason: '原牌桌已不存在' });
      return;
    }
    let p = Number.isInteger(seat)
      ? room.players.find((x) => !x.isBot && x.seat === seat)
      : null;
    if (!p && ws.user) {
      p = room.players.find(
        (x) => !x.isBot && x.user && x.user.id === ws.user.id && (!x.ws || x.ws.readyState !== 1)
      );
    }
    if (!p) {
      send(ws, { t: 'rejoinFailed', reason: room.phase === 'lobby' ? '原座位已空出' : '原牌桌对局已变化' });
      return;
    }
    const ownerUserId = p.userId || p.user?.id || null;
    if (ownerUserId) {
      if (!ws.user || ws.user.id !== ownerUserId) {
        send(ws, { t: 'rejoinFailed', reason: '账号与原座位不一致，请用原账号登录' });
        return;
      }
    } else if (p.clientId && ws.meta.clientId && p.clientId !== ws.meta.clientId) {
      send(ws, { t: 'rejoinFailed', reason: '设备与原座位不一致' });
      return;
    }
    // 同一账号/同一设备的旧连接（例如刷新前的页面）可能尚未完全断开：直接由新连接接管
    if (p.ws && p.ws !== ws && p.ws.readyState === 1) {
      const old = p.ws;
      try {
        old.meta.roomId = null;
        old.close(4001, 'replaced');
      } catch {}
    }
    if (p.disconnectTimer) {
      clearTimeout(p.disconnectTimer);
      p.disconnectTimer = null;
    }
    if (ws.user) {
      p.user = ws.user;
      p.userId = ws.user.id;
      p.name = ws.user.nickname || ws.user.username || p.name;
      p.level = ws.user.level || p.level;
      p.exp = Number.isFinite(ws.user.exp) ? ws.user.exp : p.exp;
      p.coins = Number.isFinite(ws.user.coins) ? ws.user.coins : p.coins;
      p.character = normalizeCharacter(ws.user.character || p.character || DEFAULT_CHARACTER);
      p.avatar = resolveAvatar(ws.user.avatar, ws.user.username || ws.user.id);
    }
    p.clientId = p.clientId || ws.meta.clientId || null;
    p.ws = ws;
    p.connected = true;
    p.auto = false;
    p.lastAction = '';
    ws.meta.id = p.id;
    ws.meta.roomId = room.id;
    ws.meta.name = p.name;
    ws.meta.character = p.character;
    ws.meta.avatar = p.avatar;
    ws.meta.hallId = room.hallId || ws.meta.hallId;
    room.log(`${p.name} 重新连接，已恢复座位`);
    send(ws, room.snapshot(p.seat));
    room.sendAll();
    broadcastTables();
  }

  function handleSetHall(ws, msg) {
    const hall = Number(msg.hall);
    if (!Number.isInteger(hall) || hall < 1 || hall > HALL_COUNT) {
      send(ws, { t: 'error', message: '大厅编号无效' });
      return;
    }
    if (
      ws.meta.roomId != null ||
      ws.meta.chkTableId != null ||
      ws.meta.gzTableId != null ||
      ws.meta.dsTableId != null ||
      ws.meta.blTableId != null ||
      ws.meta.fxTableId != null ||
      ws.meta.extraTableId != null
    ) {
      send(ws, { t: 'error', message: '请先离开棋桌再切换大厅' });
      return;
    }
    ws.meta.hallId = hall;
    send(ws, { t: 'hall', hall });
    broadcastTables();
    checkersHub.broadcastTables();
    gongzhuHub.broadcastTables();
    doushouHub.broadcastTables();
    billiardsHub.broadcastTables();
    feixingHub.broadcastTables();
  }

  function handleSit(ws, msg) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再进入大厅入座' });
      return;
    }
    if (ws.meta.chkTableId != null || ws.meta.gzTableId != null || ws.meta.dsTableId != null || ws.meta.blTableId != null || ws.meta.fxTableId != null || ws.meta.extraTableId != null) {
      send(ws, { t: 'error', message: '请先离开棋桌' });
      return;
    }
    const room = rooms.get(Number(msg.tableId));
    if (!room || !room.tableNo) {
      send(ws, { t: 'error', message: '牌桌不存在' });
      return;
    }
    if ((room.hallId || 1) !== (ws.meta.hallId || 1)) {
      send(ws, { t: 'error', message: '这张牌桌不在当前大厅' });
      return;
    }
    if (room.phase !== 'lobby') {
      send(ws, { t: 'error', message: '这张牌桌正在对局中，请选择其他牌桌' });
      return;
    }
    const seat = Number(msg.seat);
    if (!Number.isInteger(seat) || seat < 0 || seat > 2) {
      send(ws, { t: 'error', message: '请选择有效的位子' });
      return;
    }
    if (room.players.some((p) => p.seat === seat)) {
      send(ws, { t: 'error', message: '这个位子已经有人了' });
      return;
    }
    if (ws.meta.roomId != null) {
      const cur = rooms.get(ws.meta.roomId);
      if (cur && cur.tableNo && cur.phase === 'lobby') {
        const already = cur.players.find((p) => p.id === ws.meta.id);
        if (cur === room && already && already.seat === seat) {
          send(ws, room.snapshot(seat));
          return;
        }
        leaveTableFor(ws);
      } else {
        send(ws, { t: 'error', message: '你正在牌局中，不能更换牌桌' });
        return;
      }
    }
    ws.meta.name = ws.user
      ? ws.user.nickname || ws.user.username
      : cleanName(msg.name) || ws.meta.name || '玩家' + ws.meta.id.slice(-4);
    ws.meta.character = ws.user
      ? normalizeCharacter(ws.user.character || DEFAULT_CHARACTER)
      : normalizeCharacter(ws.meta.character || DEFAULT_CHARACTER);
    ws.meta.avatar = ws.user
      ? resolveAvatar(ws.user.avatar, ws.user.username || ws.user.id)
      : normalizeAvatar(ws.meta.avatar || DEFAULT_AVATAR);
    if (ws.user) {
      ws.meta.level = ws.user.level || 1;
      ws.meta.exp = ws.user.exp || 0;
      ws.meta.coins = Number.isFinite(ws.user.coins) ? ws.user.coins : INITIAL_COINS;
    }
    const p = room.addHuman(ws, seat);
    if (!p) {
      send(ws, { t: 'error', message: '入座失败，请重试' });
      return;
    }
    p.ready = false;
    clearBotRequestIfNeeded(room);
    room.sendAll();
    broadcastTables();
  }

  function handleSetReady(ws, msg) {
    withRoom(ws, (room, p) => {
      if (room.phase === 'lobby') {
        p.ready = msg.on === true;
        room.log(`${p.name} ${p.ready ? '准备就绪' : '取消就绪'}`);
        room.sendAll();
        if (room.players.length === 3 && room.players.every((x) => x.isBot || x.ready)) {
          beginTableGame(room);
        } else {
          broadcastTables();
        }
        return;
      }
      if (room.phase === 'ended' && msg.on === true) room.ready(p.seat);
    });
  }

  function handleRequestBot(ws) {
    withRoom(ws, (room, p) => {
      if (room.phase !== 'lobby') {
        send(ws, { t: 'error', message: '只有在大厅等待时才能补充人机' });
        return;
      }
      const humans = room.players.filter((x) => !x.isBot);
      if (!room.players.every((x) => x.isBot || x.ready)) {
        send(ws, { t: 'error', message: '所有已入座玩家准备后才能直接补充人机开局' });
        return;
      }
      if (humans.length >= 3 || room.players.length >= 3) {
        send(ws, { t: 'error', message: '已经有三名玩家，全部准备后即可开局' });
        return;
      }
      if (humans.length <= 1) {
        room.botRequest = null;
        fillTableBots(room);
        beginTableGame(room);
        return;
      }
      if (room.botRequest) {
        if (room.botRequest.requesterSeat === p.seat) {
          send(ws, { t: 'notice', text: '已申请补充人机，等待对方同意' });
        } else {
          send(ws, { t: 'notice', text: '对方已申请补充人机，请点击同意或拒绝' });
        }
        room.sendAll();
        return;
      }
      room.botRequest = { requesterSeat: p.seat, approvals: [p.seat] };
      room.log(`${p.name} 申请补充人机`);
      room.sendAll();
      room.broadcast({ t: 'notice', text: `${p.name} 申请补充人机，等待另一位玩家同意` });
      broadcastTables();
    });
  }

  function handleVoteBot(ws, msg) {
    withRoom(ws, (room, p) => {
      const req = room.botRequest;
      if (room.phase !== 'lobby' || !req) {
        send(ws, { t: 'error', message: '当前没有待确认的补充人机申请' });
        return;
      }
      if (p.seat === req.requesterSeat) return;
      const humans = room.players.filter((x) => !x.isBot);
      if (humans.length !== 2 || !humans.some((x) => x.seat === req.requesterSeat)) {
        room.botRequest = null;
        room.sendAll();
        broadcastTables();
        return;
      }
      if (msg.approve === true) {
        if (!req.approvals.includes(p.seat)) req.approvals.push(p.seat);
        const both = humans.every((x) => req.approvals.includes(x.seat));
        if (both) {
          room.botRequest = null;
          fillTableBots(room);
          beginTableGame(room);
        } else {
          room.sendAll();
        }
        return;
      }
      room.botRequest = null;
      room.log(`${p.name} 拒绝补充人机`);
      room.sendAll();
      room.broadcast({ t: 'notice', text: `${p.name} 拒绝了补充人机` });
      broadcastTables();
    });
  }

  function handleGift(ws, msg) {
    withRoom(ws, (room, p) => {
      const target = room.player(Number(msg.seat));
      if (!target || target.seat === p.seat) {
        send(ws, { t: 'error', message: '请选择其他玩家' });
        return;
      }
      if (target.isBot || !target.user) {
        send(ws, { t: 'error', message: '只能赠送给已登录的真人玩家' });
        return;
      }
      if (!p.user) {
        send(ws, { t: 'error', message: '请先登录账号' });
        return;
      }
      const amount = Math.floor(Number(msg.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        send(ws, { t: 'error', message: '请输入正确的赠送撒币数量' });
        return;
      }
      try {
        const { from, to, fromCoins, toCoins } = transferCoins(p.user.id, target.user.id, amount);
        p.user = from;
        target.user = to;
        p.coins = fromCoins;
        target.coins = toCoins;
        if (p.ws) p.ws.user = from;
        if (target.ws) target.ws.user = to;
        room.broadcast({
          t: 'gift',
          fromSeat: p.seat,
          toSeat: target.seat,
          amount,
          fromName: p.name,
          toName: target.name,
          fromCoins,
          toCoins
        });
        if (p.ws) send(ws, { t: 'profile', user: publicUser(from) });
        if (target.ws) send(target.ws, { t: 'profile', user: publicUser(to) });
      } catch (err) {
        send(ws, { t: 'error', message: err.message || '赠送失败' });
      }
    });
  }

  function handleAction(ws, msg) {
    withRoom(ws, (room, p) => {
      const target = room.player(Number(msg.seat));
      if (!target || target.seat === p.seat) {
        send(ws, { t: 'error', message: '请选择其他玩家' });
        return;
      }
      const action = ACTIONS[msg.action];
      if (!action) return;
      room.broadcast({
        t: 'action',
        fromSeat: p.seat,
        toSeat: target.seat,
        actionId: msg.action,
        label: action.label,
        emoji: action.emoji,
        fromName: p.name,
        toName: target.name
      });
    });
  }

  // 实时语音中继：客户端发送 16k 单声道 PCM 二进制帧，服务端加座位号后转发给同房间其他真人
  function relayAudio(ws, raw) {
    if (!ws.meta || ws.meta.roomId == null) return;
    const room = rooms.get(ws.meta.roomId);
    if (!room) return;
    const player = room.players.find((p) => p.id === ws.meta.id && !p.isBot);
    if (!player) return;
    const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    if (data.length < 2 || data.length > 32768) return;
    const out = Buffer.allocUnsafe(data.length + 1);
    out[0] = player.seat;
    data.copy(out, 1);
    for (const other of room.players) {
      if (other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      if (other.id === player.id) continue;
      try {
        other.ws.send(out, { binary: true });
      } catch {}
    }
  }

  wss.on('connection', (ws) => {
    ws.meta = {
      id: randomId(),
      name: '',
      roomId: null,
      hallId: 1,
      character: DEFAULT_CHARACTER,
      avatar: DEFAULT_AVATAR,
      level: 1,
      exp: 0,
      coins: INITIAL_COINS
    };
    ws.user = null;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    send(ws, { t: 'welcome', online: onlineCount(), queue: queue.length });
    send(ws, { t: 'hall', hall: 1 });
    broadcastLobby();
    broadcastTables();
    checkersHub.onConnect(ws);
    gongzhuHub.onConnect(ws);
    doushouHub.onConnect(ws);
    billiardsHub.onConnect(ws);
    feixingHub.onConnect(ws);
    extraHub.onConnect(ws);

    ws.on('message', (raw, isBinary) => {
      if (isBinary) {
        if (ws.meta.gzTableId != null) gongzhuHub.relayAudio(ws, raw);
        else if (ws.meta.chkTableId != null) checkersHub.relayAudio(ws, raw);
        else if (ws.meta.dsTableId != null) doushouHub.relayAudio(ws, raw);
        else if (ws.meta.blTableId != null) billiardsHub.relayAudio(ws, raw);
        else if (ws.meta.fxTableId != null) feixingHub.relayAudio(ws, raw);
        else if (ws.meta.extraTableId != null) extraHub.relayAudio(ws, raw);
        else relayAudio(ws, raw);
        return;
      }
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.t !== 'string') return;

      switch (msg.t) {
        case 'hello':
          if (typeof msg.clientId === 'string' && msg.clientId) {
            ws.meta.clientId = msg.clientId.slice(0, 80);
          }
          break;
        case 'rejoin':
          handleRejoin(ws, msg);
          break;
        case 'register':
          handleRegister(ws, msg);
          break;
        case 'login':
          handleLogin(ws, msg);
          break;
        case 'auth':
          handleTokenAuth(ws, msg);
          break;
        case 'logout':
          if (ws.meta.roomId != null) leaveRoom(ws);
          checkersHub.onLogout(ws);
          gongzhuHub.onLogout(ws);
          doushouHub.onLogout(ws);
          billiardsHub.onLogout(ws);
          feixingHub.onLogout(ws);
          extraHub.onLogout(ws);
          if (ws.user) logoutUser(ws.user.id);
          ws.user = null;
          ws.meta.character = ws.meta.character || DEFAULT_CHARACTER;
          ws.meta.avatar = DEFAULT_AVATAR;
          send(ws, { t: 'loggedOut' });
          broadcastLobby();
          broadcastTables();
          break;
        case 'setCharacter':
          handleCharacter(ws, msg);
          break;
        case 'setNickname':
          handleNickname(ws, msg);
          break;
        case 'setAvatar':
        case 'avatar':
          handleAvatar(ws, msg);
          break;
        case 'setCardBack':
        case 'cardBack':
          handleCardBack(ws, msg);
          break;
        case 'sit':
          handleSit(ws, msg);
          break;
        case 'setHall':
          handleSetHall(ws, msg);
          break;
        case 'setReady':
          handleSetReady(ws, msg);
          break;
        case 'requestBot':
          handleRequestBot(ws);
          break;
        case 'voteBot':
          handleVoteBot(ws, msg);
          break;
        case 'gift':
          handleGift(ws, msg);
          break;
        case 'action':
          handleAction(ws, msg);
          break;
        case 'join':
          handleJoin(ws, msg);
          break;
        case 'bid':
          withRoom(ws, (room, p) => room.bid(p.seat, Number(msg.value)));
          break;
        case 'play':
          if (!Array.isArray(msg.cards)) return;
          withRoom(ws, (room, p) =>
            room.play(p.seat, msg.cards.filter((c) => Number.isInteger(c)))
          );
          break;
        case 'pass':
          withRoom(ws, (room, p) => room.pass(p.seat));
          break;
        case 'auto':
          withRoom(ws, (room, p) => room.setAuto(p.seat, msg.on === true));
          break;
        case 'voice':
          withRoom(ws, (room, p) => room.voice(p.seat, msg.id));
          break;
        case 'rtc':
          if (ws.meta.gzTableId != null) gongzhuHub.relayRtc(ws, msg.data);
          else if (ws.meta.chkTableId != null) checkersHub.relayRtc(ws, msg.data);
          else if (ws.meta.dsTableId != null) doushouHub.relayRtc(ws, msg.data);
          else if (ws.meta.blTableId != null) billiardsHub.relayRtc(ws, msg.data);
          else if (ws.meta.fxTableId != null) feixingHub.relayRtc(ws, msg.data);
          else if (ws.meta.extraTableId != null) extraHub.relayRtc(ws, msg.data);
          else withRoom(ws, (room, p) => room.relayRtc(p.seat, msg.data));
          break;
        case 'rtcState':
          if (ws.meta.gzTableId != null) gongzhuHub.relayRtcState(ws, msg.on === true);
          else if (ws.meta.chkTableId != null) checkersHub.relayRtcState(ws, msg.on === true);
          else if (ws.meta.dsTableId != null) doushouHub.relayRtcState(ws, msg.on === true);
          else if (ws.meta.blTableId != null) billiardsHub.relayRtcState(ws, msg.on === true);
          else if (ws.meta.fxTableId != null) feixingHub.relayRtcState(ws, msg.on === true);
          else if (ws.meta.extraTableId != null) extraHub.relayRtcState(ws, msg.on === true);
          else withRoom(ws, (room, p) => room.relayRtcState(p.seat, msg.on === true));
          break;
        case 'ready':
          withRoom(ws, (room, p) => room.ready(p.seat));
          break;
        case 'leave':
          leaveRoom(ws);
          send(ws, { t: 'left' });
          broadcastLobby();
          broadcastTables();
          break;
        case 'chkList':
        case 'chkSit':
        case 'chkLeave':
        case 'chkReady':
        case 'chkFillBots':
        case 'chkMove':
          checkersHub.handleMessage(ws, msg);
          break;
        case 'gzList':
        case 'gzSit':
        case 'gzLeave':
        case 'gzReady':
        case 'gzFillBots':
        case 'gzReveal':
        case 'gzRevealDone':
        case 'gzPlay':
        case 'gzVoice':
          gongzhuHub.handleMessage(ws, msg);
          break;
        case 'dsList':
        case 'dsSit':
        case 'dsLeave':
        case 'dsReady':
        case 'dsFillBots':
        case 'dsMove':
          doushouHub.handleMessage(ws, msg);
          break;
        case 'fxList':
        case 'fxSit':
        case 'fxLeave':
        case 'fxReady':
        case 'fxFillBots':
        case 'fxRoll':
        case 'fxMove':
          feixingHub.handleMessage(ws, msg);
          break;
        case 'blList':
        case 'blSit':
        case 'blLeave':
        case 'blReady':
        case 'blFillBots':
        case 'blShot':
          billiardsHub.handleMessage(ws, msg);
          break;
        case 'shVoice':
          extraHub.handleMessage(ws, msg);
          break;
        default:
          if (/^(xq|gm|go|sh)(List|Sit|Leave|Ready|FillBots|Move|Pass|Action)$/.test(msg.t)) {
            // 正在其他游戏桌（斗地主/棋类/台球/飞行棋）时不能直接坐进新游戏桌
            if (/Sit$/.test(msg.t) && (
              ws.meta.roomId != null || ws.meta.chkTableId != null || ws.meta.gzTableId != null ||
              ws.meta.dsTableId != null || ws.meta.blTableId != null || ws.meta.fxTableId != null
            )) {
              send(ws, { t: 'error', message: '请先离开当前牌桌' });
              break;
            }
            extraHub.handleMessage(ws, msg);
          }
          break;
      }
    });

    ws.on('close', () => {
      removeFromQueue(ws);
      checkersHub.onClose(ws);
      gongzhuHub.onClose(ws);
      doushouHub.onClose(ws);
      billiardsHub.onClose(ws);
      feixingHub.onClose(ws);
      extraHub.onClose(ws);
      softLeaveDoudizhu(ws);
      broadcastLobby();
      broadcastTables();
    });

    ws.on('error', () => {});
  });

  const matchSweep = setInterval(() => {
    cleanQueue();
    if (queue.length === 0) return;
    const oldest = Math.min(...queue.map((ws) => ws.meta.queuedAt || 0));
    if (oldest && Date.now() - oldest >= matchWaitMs) {
      fillWithBots();
    }
  }, 500);
  matchSweep.unref?.();

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {}
    }
  }, 30000);
  heartbeat.unref?.();

  wss.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(matchSweep);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    const onListening = () => {
      const actual = server.address().port;
      console.log(`斗地主服务已启动: http://localhost:${actual}`);
      if (isMain && (!host || host === '0.0.0.0' || host === '::')) {
        for (const list of Object.values(os.networkInterfaces())) {
          for (const net of list || []) {
            if (net.family === 'IPv4' && !net.internal) {
              console.log(`局域网访问: http://${net.address}:${actual}`);
            }
          }
        }
      }
      resolve({
        server,
        wss,
        rooms,
        close() {
          return new Promise((res) => {
            clearInterval(heartbeat);
            clearInterval(matchSweep);
            checkersHub.close();
            gongzhuHub.close();
            doushouHub.close();
            billiardsHub.close();
            feixingHub.close();
            extraHub.close();
            for (const room of rooms.values()) room.destroy(null);
            for (const ws of wss.clients) ws.terminate();
            wss.close(() => server.close(() => res()));
          });
        }
      });
    };
    if (host) server.listen(port, host, onListening);
    else server.listen(port, onListening);
  });
}

const isMain = (() => {
  try {
    return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isMain) {
  start().catch((err) => {
    console.error('启动失败:', err);
    process.exit(1);
  });
}
