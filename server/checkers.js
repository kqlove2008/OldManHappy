import { botProfileFor } from './bot-profile.js';
// 跳棋大厅服务端：4 张棋桌 × 6 个座位，支持 2-6 人在线对局与人机补位。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';

const TABLE_COUNT = 4;
const HALL_COUNT = 6;
const SEAT_COUNT = 6;
const ROW_COUNTS = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1];
const SQRT3 = Math.sqrt(3);
const TURN_MS = 45000;
const BOT_DELAY_MS = 850;
const END_RESET_MS = 5000;
const BOT_NAMES = ['棋友·老张', '棋友·阿芳', '棋友·大刘', '棋友·小陈', '棋友·老王', '棋友·阿梅'];
const BOT_AVATARS = ['boy_sunny', 'boy_chill', 'boy_hipster', 'boy_beanie', 'boy_uncle', 'girl_pink', 'girl_blue', 'girl_elegant', 'girl_arts', 'girl_punk'];

function armOf(row, x) {
  if (row <= 3) return 3; // 上方
  if (row >= 13) return 0; // 下方
  if (row === 4 && x >= 6) return 2;
  if (row === 5 && x >= 7) return 2;
  if (row === 6 && x >= 8) return 2;
  if (row === 7 && x >= 9) return 2;
  if (row === 12 && x >= 6) return 1;
  if (row === 11 && x >= 7) return 1;
  if (row === 10 && x >= 8) return 1;
  if (row === 9 && x >= 9) return 1;
  if (row === 4 && x <= -6) return 4;
  if (row === 5 && x <= -7) return 4;
  if (row === 6 && x <= -8) return 4;
  if (row === 7 && x <= -9) return 4;
  if (row === 12 && x <= -6) return 5;
  if (row === 11 && x <= -7) return 5;
  if (row === 10 && x <= -8) return 5;
  if (row === 9 && x <= -9) return 5;
  return -1;
}

function buildHoles() {
  const holes = [];
  for (let row = 0; row < ROW_COUNTS.length; row++) {
    const n = ROW_COUNTS[row];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 2;
      const y = row * SQRT3;
      holes.push({ id: holes.length, row, col: i, x, y, arm: armOf(row, x) });
    }
  }
  return holes;
}

const HOLES = buildHoles();
const HOLE_COUNT = HOLES.length; // 121
const NEIGHBORS = HOLES.map(() => []);
for (const a of HOLES) {
  for (const b of HOLES) {
    if (a.id === b.id) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (Math.abs(d - 2) < 0.04) {
      const tx = b.x + (b.x - a.x);
      const ty = b.y + (b.y - a.y);
      let landing = -1;
      for (const c of HOLES) {
        if (Math.abs(c.x - tx) < 0.04 && Math.abs(c.y - ty) < 0.04) {
          landing = c.id;
          break;
        }
      }
      NEIGHBORS[a.id].push({ to: b.id, landing });
    }
  }
}

// 各目标角落的距离表，用于电脑/托管走棋评分
const TARGET_DIST = [];
for (let targetArm = 0; targetArm < SEAT_COUNT; targetArm++) {
  const dist = new Array(HOLE_COUNT).fill(999);
  const q = [];
  for (const h of HOLES) {
    if (h.arm === targetArm) {
      dist[h.id] = 0;
      q.push(h.id);
    }
  }
  for (let head = 0; head < q.length; head++) {
    const cur = q[head];
    for (const n of NEIGHBORS[cur]) {
      if (dist[n.to] > dist[cur] + 1) {
        dist[n.to] = dist[cur] + 1;
        q.push(n.to);
      }
    }
  }
  TARGET_DIST[targetArm] = dist;
}

function legalEndpoints(board, start) {
  const ends = new Set();
  for (const n of NEIGHBORS[start]) {
    if (board[n.to] === 0) ends.add(n.to);
  }
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    for (const n of NEIGHBORS[cur]) {
      if (board[n.to] === 0 || n.landing < 0) continue;
      const land = n.landing;
      if (board[land] !== 0 || seen.has(land)) continue;
      seen.add(land);
      ends.add(land);
      stack.push(land);
    }
  }
  return ends;
}

function homeCount(board, seat) {
  let c = 0;
  const piece = seat + 1;
  for (const h of HOLES) {
    if (board[h.id] === piece && h.arm === (seat + 3) % 6) c++;
  }
  return c;
}

function evaluateMove(board, seat) {
  const targetArm = (seat + 3) % 6;
  const piece = seat + 1;
  let home = 0;
  let progress = 0;
  const dist = TARGET_DIST[targetArm];
  for (const h of HOLES) {
    if (board[h.id] !== piece) continue;
    if (h.arm === targetArm) home++;
    progress -= dist[h.id] * 3;
  }
  return home * 1200 + progress;
}

function chooseAutoMove(board, seat) {
  const piece = seat + 1;
  let best = null;
  let bestScore = -Infinity;
  for (const h of HOLES) {
    if (board[h.id] !== piece) continue;
    const ends = legalEndpoints(board, h.id);
    for (const to of ends) {
      board[h.id] = 0;
      board[to] = piece;
      let score = evaluateMove(board, seat) + Math.random() * 1.5;
      if (homeCount(board, seat) === 10) score += 100000;
      board[to] = 0;
      board[h.id] = piece;
      if (score > bestScore) {
        bestScore = score;
        best = { from: h.id, to };
      }
    }
  }
  return best;
}

export function createCheckersHub({
  allowGuest = false,
  send,
  onlineCount,
  getClients,
  botDelayMs = BOT_DELAY_MS,
  turnMs = TURN_MS,
  endResetMs = END_RESET_MS
}) {
  const botDelay = Math.max(5, Number(botDelayMs) || BOT_DELAY_MS);
  const humanTurnMs = Math.max(50, Number(turnMs) || TURN_MS);
  const endReset = Math.max(20, Number(endResetMs) || END_RESET_MS);
  const tables = [];
  for (let hall = 1; hall <= HALL_COUNT; hall++) {
    for (let no = 1; no <= TABLE_COUNT; no++) {
      tables.push({
        id: (hall - 1) * TABLE_COUNT + no,
        hallId: hall,
        tableNo: no,
        phase: 'lobby', // lobby | playing | ended
        players: [],
        game: null,
        winnerSeat: null,
        turnTimer: null,
        resetTimer: null
      });
    }
  }

  function clearTableTimers(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    if (table.resetTimer) {
      clearTimeout(table.resetTimer);
      table.resetTimer = null;
    }
  }

  function hallTables(hall) {
    return tables.filter((t) => t.hallId === hall);
  }

  function summary(table) {
    return {
      id: table.id,
      hallId: table.hallId,
      tableNo: table.tableNo,
      phase: table.phase,
      winnerSeat: table.winnerSeat,
      players: table.players
        .filter((p) => p.isBot || p.ws)
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          seat: p.seat,
          name: p.name,
          avatar: p.avatar,
          level: p.level || 1,
          isBot: !!p.isBot,
          ready: !!p.ready,
          auto: !!p.auto,
          online: p.isBot || !!(p.ws && p.ws.readyState === 1)
        }))
    };
  }

  function stateFor(table, ws) {
    const me = table.players.find((p) => p.ws === ws && !p.isBot);
    const board = table.game ? table.game.board.slice() : null;
    return {
      t: 'chkState',
      tableId: table.id,
      tableNo: table.tableNo,
      phase: table.phase,
      you: me ? me.seat : null,
      players: table.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => ({
          seat: p.seat,
          name: p.name,
          avatar: p.avatar,
          level: p.level || 1,
          isBot: !!p.isBot,
          ready: !!p.ready,
          auto: !!p.auto,
          online: p.isBot || !!(p.ws && p.ws.readyState === 1),
          homeCount: board ? homeCount(board, p.seat) : 0,
          targetArm: (p.seat + 3) % 6
        })),
      board,
      active: table.game ? table.game.order.slice() : [],
      turnSeat: table.game ? table.game.turnSeat : null,
      winnerSeat: table.winnerSeat,
      lastMove: table.game ? table.game.lastMove : null,
      deadline: table.game ? table.game.deadline : null
    };
  }

  function broadcastTables() {
    if (!getClients) return;
    for (const client of getClients()) {
      if (!client.meta) continue;
      const hall = client.meta.hallId || 1;
      send(client, {
        t: 'chkTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    }
  }

  function sendState(table) {
    for (const p of table.players) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1) continue;
      send(p.ws, stateFor(table, p.ws));
    }
  }

  function findTableByWs(ws) {
    if (ws.meta.chkTableId == null) return null;
    const table = tables.find((t) => t.id === ws.meta.chkTableId);
    if (!table) {
      ws.meta.chkTableId = null;
      ws.meta.chkSeat = null;
      return null;
    }
    return table;
  }

  function playerOf(table, ws) {
    return table ? table.players.find((p) => !p.isBot && p.ws === ws) : null;
  }

  function clearWsSeat(ws) {
    ws.meta.chkTableId = null;
    ws.meta.chkSeat = null;
  }

  function resetToLobby(table) {
    clearTableTimers(table);
    table.phase = 'lobby';
    table.game = null;
    table.winnerSeat = null;
    // 结算后保留仍在线的真人玩家，移除电脑与已离开的玩家
    table.players = table.players.filter((p) => !p.isBot && p.ws && p.ws.readyState === 1);
    for (const p of table.players) {
      p.ready = false;
      p.auto = false;
      p.connected = true;
    }
  }

  function nextTurnSeat(game, fromSeat) {
    const idx = game.order.indexOf(fromSeat);
    if (idx < 0) return game.order[0];
    return game.order[(idx + 1) % game.order.length];
  }

  function clearTurnTimer(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
  }

  function scheduleTurn(table) {
    clearTurnTimer(table);
    if (table.phase !== 'playing' || !table.game) return;
    const seat = table.game.turnSeat;
    const p = table.players.find((x) => x.seat === seat);
    if (!p) return;
    const auto = p.isBot || p.auto || p.connected === false || !p.ws || p.ws.readyState !== 1;
    const delay = auto ? botDelay : humanTurnMs;
    table.game.deadline = auto ? null : Date.now() + delay;
    table.turnTimer = setTimeout(() => {
      table.turnTimer = null;
      if (table.phase !== 'playing' || !table.game) return;
      const cur = table.players.find((x) => x.seat === table.game.turnSeat);
      if (!cur) return;
      const mv = chooseAutoMove(table.game.board, cur.seat);
      if (mv) applyMove(table, cur.seat, mv.from, mv.to);
      else advanceTurn(table, cur.seat);
    }, delay);
    table.turnTimer.unref?.();
  }

  function advanceTurn(table, fromSeat) {
    if (table.phase !== 'playing' || !table.game) return;
    table.game.turnSeat = nextTurnSeat(table.game, fromSeat);
    table.game.lastMove = null;
    scheduleTurn(table);
    sendState(table);
  }

  function applyMove(table, seat, from, to) {
    if (table.phase !== 'playing' || !table.game) return false;
    const game = table.game;
    if (game.turnSeat !== seat) return false;
    const board = game.board;
    const piece = seat + 1;
    if (board[from] !== piece || board[to] !== 0) return false;
    const ends = legalEndpoints(board, from);
    if (!ends.has(to)) return false;

    board[from] = 0;
    board[to] = piece;
    game.lastMove = { from, to };

    if (homeCount(board, seat) === 10) {
      table.phase = 'ended';
      table.winnerSeat = seat;
      game.deadline = null;
      clearTurnTimer(table);
      for (const p of table.players) {
        if (!p.isBot) p.ready = false;
      }
      table.resetTimer = setTimeout(() => {
        table.resetTimer = null;
        if (table.phase !== 'ended') return;
        resetToLobby(table);
        sendState(table);
        broadcastTables();
      }, endReset);
      table.resetTimer.unref?.();
      sendState(table);
      broadcastTables();
      return true;
    }

    game.turnSeat = nextTurnSeat(game, seat);
    scheduleTurn(table);
    sendState(table);
    return true;
  }

  function startGame(table) {
    clearTableTimers(table);
    const active = table.players
      .filter((p) => p.seat >= 0 && p.seat < SEAT_COUNT)
      .sort((a, b) => a.seat - b.seat);
    if (active.length < 2) return false;
    const board = new Array(HOLE_COUNT).fill(0);
    for (const h of HOLES) {
      if (h.arm >= 0 && active.some((p) => p.seat === h.arm)) {
        board[h.id] = h.arm + 1;
      }
    }
    table.phase = 'playing';
    table.winnerSeat = null;
    table.game = {
      board,
      order: active.map((p) => p.seat),
      turnSeat: active[0].seat,
      lastMove: null,
      deadline: null
    };
    for (const p of table.players) {
      if (p.isBot) p.ready = true;
      p.auto = false;
    }
    scheduleTurn(table);
    sendState(table);
    broadcastTables();
    return true;
  }

  function checkStart(table) {
    if (!table || table.phase !== 'lobby') return false;
    if (table.players.length < 2) return false;
    if (!table.players.every((p) => p.isBot || p.ready)) return false;
    return startGame(table);
  }

  function addBot(table, seat) {
    if (table.players.some((p) => p.seat === seat)) return null;
    const idx = (seat + table.id) % BOT_NAMES.length;
    const used = new Set(table.players.map((p) => p.name));
    let name = BOT_NAMES[idx];
    let k = 0;
    while (used.has(name)) {
      k++;
      name = `${BOT_NAMES[idx]}${k > 1 ? k : ''}`;
    }
    const bot = {
      id: `bot-${table.id}-${seat}-${Math.random().toString(36).slice(2, 6)}`,
      seat,
      name,
      avatar: BOT_AVATARS[seat % BOT_AVATARS.length] || DEFAULT_AVATAR,
      ...botProfileFor(name),
      isBot: true,
      ws: null,
      ready: true,
      auto: true,
      connected: true
    };
    table.players.push(bot);
    return bot;
  }

  function addHuman(table, ws, seat) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再进入跳棋游戏室' });
      return null;
    }
    if (ws.meta.roomId != null || ws.meta.gzTableId != null || ws.meta.dsTableId != null || ws.meta.blTableId != null) {
      send(ws, { t: 'error', message: '请先离开其他棋桌' });
      return null;
    }
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEAT_COUNT) {
      send(ws, { t: 'error', message: '请选择有效的座位' });
      return null;
    }
    if (table.phase !== 'lobby') {
      send(ws, { t: 'error', message: '这张棋桌正在对局中，请选择其他棋桌' });
      return null;
    }
    if (table.players.some((p) => p.seat === seat)) {
      send(ws, { t: 'error', message: '这个座位已经有人了' });
      return null;
    }
    const prev = findTableByWs(ws);
    if (prev) {
      if (prev.phase !== 'lobby') {
        send(ws, { t: 'error', message: '对局进行中，不能更换棋桌' });
        return null;
      }
      if (prev === table) {
        const me = playerOf(prev, ws);
        if (me && me.seat === seat) {
          send(ws, stateFor(table, ws));
          return me;
        }
      }
      removeFromLobby(prev, ws, false);
    }
    if (ws.meta.chkTableId != null) {
      send(ws, { t: 'error', message: '你已经在其他棋桌中' });
      return null;
    }
    const user = ws.user;
    const name = user ? user.nickname || user.username : ws.meta.name || `玩家${String(ws.meta.id).slice(-4)}`;
    const avatar = user
      ? resolveAvatar(user.avatar, user.username || user.id)
      : resolveAvatar(ws.meta.avatar, ws.meta.id || name);
    const p = {
      id: ws.meta.id,
      seat,
      name,
      avatar,
      level: (user && user.level) || ws.meta.level || 1,
      isBot: false,
      ws,
      ready: false,
      auto: false,
      connected: true
    };
    table.players.push(p);
    ws.meta.chkTableId = table.id;
    ws.meta.chkSeat = seat;
    sendState(table);
    broadcastTables();
    return p;
  }

  function removeFromLobby(table, ws, notify = true) {
    const p = playerOf(table, ws);
    if (!p) return;
    table.players = table.players.filter((x) => x !== p);
    clearWsSeat(ws);
    if (!table.players.some((x) => !x.isBot)) {
      clearTableTimers(table);
      table.players = [];
      table.phase = 'lobby';
      table.game = null;
      table.winnerSeat = null;
    }
    if (notify) send(ws, { t: 'chkLeft' });
    sendState(table);
    if (notify) broadcastTables();
  }

  function leaveInternal(ws, { notify = true } = {}) {
    const table = findTableByWs(ws);
    if (!table) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'chkLeft' });
      return;
    }
    const p = playerOf(table, ws);
    if (!p) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'chkLeft' });
      return;
    }
    if (table.phase === 'lobby') {
      removeFromLobby(table, ws, notify);
      return;
    }
    // 对局中/结算中：真人离开后由电脑托管，棋局继续
    p.ws = null;
    p.auto = true;
    p.connected = false;
    p.ready = false;
    clearWsSeat(ws);
    if (notify) send(ws, { t: 'chkLeft' });
    if (table.phase === 'playing' && table.game && table.game.turnSeat === p.seat) {
      scheduleTurn(table);
    }
    if (table.phase === 'ended' && !table.players.some((x) => !x.isBot && x.ws && x.ws.readyState === 1)) {
      resetToLobby(table);
    }
    sendState(table);
    broadcastTables();
  }

  function handleMessage(ws, msg) {
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    switch (msg.t) {
      case 'chkList':
        if (table && p) send(ws, stateFor(table, ws));
        broadcastTables();
        return true;
      case 'chkSit': {
        const t = tables.find((x) => x.id === Number(msg.tableId));
        if (!t) {
          send(ws, { t: 'error', message: '棋桌不存在' });
          return true;
        }
        if (t.hallId !== (ws.meta.hallId || 1)) {
          send(ws, { t: 'error', message: '这张棋桌不在当前大厅' });
          return true;
        }
        addHuman(t, ws, Number(msg.seat));
        return true;
      }
      case 'chkLeave':
        leaveInternal(ws, { notify: true });
        return true;
      case 'chkReady': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        p.ready = msg.on === true;
        if (checkStart(table)) return true;
        sendState(table);
        broadcastTables();
        return true;
      }
      case 'chkFillBots': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        if (table.players.length >= SEAT_COUNT) {
          send(ws, { t: 'error', message: '6 个座位已经坐满' });
          return true;
        }
        const humans = table.players.filter((x) => !x.isBot);
        if (!humans.every((x) => x.ready)) {
          send(ws, { t: 'error', message: '所有已入座玩家准备后才能直接补充人机开局' });
          return true;
        }
        for (let s = 0; s < SEAT_COUNT; s++) {
          if (!table.players.some((x) => x.seat === s)) addBot(table, s);
        }
        for (const x of table.players) {
          if (x.isBot) x.ready = true;
        }
        checkStart(table);
        return true;
      }
      case 'chkMove': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'playing') return true;
        if (!applyMove(table, p.seat, Number(msg.from), Number(msg.to))) {
          // 操作无效时把最新棋盘发回，避免客户端卡在旧状态
          send(ws, stateFor(table, ws));
        }
        return true;
      }
      default:
        return false;
    }
  }

  function relayAudio(ws, raw) {
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    if (!p || !raw) return;
    const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    if (data.length < 2 || data.length > 32768) return;
    const out = Buffer.allocUnsafe(data.length + 1);
    out[0] = p.seat;
    data.copy(out, 1);
    for (const other of table.players) {
      if (other === p || other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      try {
        other.ws.send(out, { binary: true });
      } catch {}
    }
  }

  function relayRtcState(ws, on) {
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    if (!p) return;
    for (const other of table.players) {
      if (other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      send(other.ws, { t: 'rtcState', seat: p.seat, on: !!on });
    }
  }

  function relayRtc(ws, data) {
    if (!data || typeof data !== 'object') return;
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    if (!p) return;
    const target = table.players.find((x) => !x.isBot && x.seat === Number(data.to));
    if (!target || !target.ws || target.ws.readyState !== 1) return;
    const out = { t: 'rtc', from: p.seat, data: { type: data.type } };
    if (data.sdp) out.data.sdp = data.sdp;
    if (data.candidate) out.data.candidate = data.candidate;
    try {
      target.ws.send(JSON.stringify(out));
    } catch {}
  }

  return {
    handleMessage,
    relayAudio,
    relayRtcState,
    relayRtc,
    onConnect(ws) {
      const hall = ws.meta.hallId || 1;
      send(ws, {
        t: 'chkTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    },
    onClose(ws) {
      if (ws.meta.chkTableId != null) leaveInternal(ws, { notify: false });
    },
    onLogout(ws) {
      if (ws.meta.chkTableId != null) leaveInternal(ws, { notify: false });
    },
    leave(ws) {
      if (ws.meta.chkTableId != null) leaveInternal(ws, { notify: false });
    },
    broadcastTables,
    close() {
      for (const t of tables) clearTableTimers(t);
    }
  };
}
