import { botProfileFor } from './bot-profile.js';
// 飞行棋室：6 个大厅 × 4 张棋桌 × 4 个座位（4 人制，2-4 名真人其余人机补位）。
// 规则参照经典/腾讯飞行棋：掷 6 起飞并连投、落同色格跳 4 格、落带 ✈ 飞行格直飞 12 格、
// 撞子送回机场、同色可叠子；连续三次掷出 6 点则己方全部飞机回机场并结束回合。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';

export const FX_RULES = {
  HALLS: 6,
  TABLES: 4,
  SEATS: 4,
  LOOP: 52,
  HOME_START: 52,
  TARGET: 57, // 进度 52..57 为 6 格终点跑道；57 为到达终点
  START: [0, 13, 26, 39],
  FLY: [16, 32], // 相对起飞点的飞行格：直飞 12 格
  JUMP: 4,
  FLY_LEN: 12
};

const HALL_COUNT = FX_RULES.HALLS;
const TABLE_COUNT = FX_RULES.TABLES;
const SEAT_COUNT = FX_RULES.SEATS;
const TURN_MS = 30000;
const BOT_DELAY_MS = 650;
const END_RESET_MS = 6000;
const BOT_NAMES = ['飞行友·阿豪', '飞行友·小雨', '飞行友·大壮', '飞行友·小美', '飞行友·阿哲', '飞行友·小琳'];
const BOT_AVATARS = ['boy_sunny', 'girl_pink', 'boy_hipster', 'girl_blue', 'boy_beanie', 'girl_arts', 'boy_uncle', 'girl_punk'];

// ---------- 纯规则函数（便于测试复用） ----------
export function loopCell(seat, progress) {
  return (FX_RULES.START[seat] + progress) % FX_RULES.LOOP;
}

// 计算一次走子结果，不修改棋盘。planes 为 [4 个座位][4 架飞机] 的进度，-1=机场，0..51 环线，52..57 终点跑道。
export function resolveMove(planes, seat, planeIdx, roll) {
  const my = planes[seat];
  const from = my[planeIdx];
  if (from == null || from === FX_RULES.TARGET) return null;
  if (from < 0) {
    if (roll !== 6) return null;
    return { plane: planeIdx, from: -1, landing: 0, jumpTo: null, flyTo: null, to: 0, launch: true, captures: [], cell: loopCell(seat, 0) };
  }
  const landing = from + roll;
  if (landing > FX_RULES.TARGET) return null;
  let to = landing;
  let jumpTo = null;
  let flyTo = null;
  if (landing <= 51 && landing % 4 === 0) {
    if (FX_RULES.FLY.includes(landing) && landing + FX_RULES.FLY_LEN <= 51) {
      flyTo = landing + FX_RULES.FLY_LEN;
      to = flyTo;
    } else if (landing + FX_RULES.JUMP <= 51) {
      jumpTo = landing + FX_RULES.JUMP;
      to = jumpTo;
    }
  }
  let cell = null;
  const captures = [];
  if (to <= 51) {
    cell = loopCell(seat, to);
    for (let os = 0; os < SEAT_COUNT; os++) {
      if (os === seat) continue;
      const op = planes[os];
      for (let j = 0; j < 4; j++) {
        const p = op[j];
        if (p >= 0 && p <= 51 && loopCell(os, p) === cell) captures.push({ seat: os, plane: j });
      }
    }
  }
  return { plane: planeIdx, from, landing, jumpTo, flyTo, to, launch: false, captures, cell };
}

export function computeLegalMoves(planes, seat, roll) {
  const out = [];
  if (!Number.isInteger(roll) || roll < 1 || roll > 6) return out;
  for (let i = 0; i < 4; i++) {
    const mv = resolveMove(planes, seat, i, roll);
    if (mv) out.push(mv);
  }
  return out;
}

export function createFeixingHub({
  allowGuest = false,
  send,
  onlineCount,
  getClients,
  botDelayMs = BOT_DELAY_MS,
  turnMs = TURN_MS,
  endResetMs = END_RESET_MS,
  random = Math.random
}) {
  const botDelay = Math.max(5, Number(botDelayMs) || BOT_DELAY_MS);
  const humanTurnMs = Math.max(50, Number(turnMs) || TURN_MS);
  const endReset = Math.max(20, Number(endResetMs) || END_RESET_MS);
  const rng = typeof random === 'function' ? random : Math.random;
  const rollDie = () => 1 + Math.floor(Math.max(0, Math.min(0.9999999, Number(rng()) || 0)) * 6);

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
    if (table.turnTimer) { clearTimeout(table.turnTimer); table.turnTimer = null; }
    if (table.resetTimer) { clearTimeout(table.resetTimer); table.resetTimer = null; }
  }

  function hallTables(hall) {
    return tables.filter((t) => t.hallId === hall);
  }

  function sortedPlayers(table) {
    return table.players.slice().sort((a, b) => a.seat - b.seat);
  }

  function summary(table) {
    return {
      id: table.id,
      hallId: table.hallId,
      tableNo: table.tableNo,
      phase: table.phase,
      winnerSeat: table.winnerSeat,
      players: sortedPlayers(table)
        .filter((p) => p.isBot || p.ws)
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
    const g = table.game;
    return {
      t: 'fxState',
      tableId: table.id,
      tableNo: table.tableNo,
      phase: table.phase,
      you: me ? me.seat : null,
      players: sortedPlayers(table).map((p) => ({
        seat: p.seat,
        name: p.name,
        avatar: p.avatar,
        level: p.level || 1,
        isBot: !!p.isBot,
        ready: !!p.ready,
        auto: !!p.auto,
        online: p.isBot || !!(p.ws && p.ws.readyState === 1),
        finished: g ? g.planes[p.seat].filter((v) => v === FX_RULES.TARGET).length : 0
      })),
      active: g ? g.order.slice() : [],
      turnSeat: g ? g.turnSeat : null,
      winnerSeat: table.winnerSeat,
      planes: g ? g.planes.map((row) => row.slice()) : null,
      dice: g ? g.dice : null,
      sixStreak: g ? g.sixStreak : 0,
      legal: g ? g.legalMoves.map((m) => m.plane) : [],
      legalMoves: g
        ? g.legalMoves.map((m) => ({
            plane: m.plane, from: m.from, to: m.to, landing: m.landing,
            launch: m.launch, jump: m.jumpTo != null, fly: m.flyTo != null,
            captured: m.captures.slice()
          }))
        : [],
      lastRoll: g ? g.lastRoll : null,
      lastMove: g ? g.lastMove : null,
      deadline: g ? g.deadline : null
    };
  }

  function broadcastTables() {
    if (!getClients) return;
    for (const client of getClients()) {
      if (!client.meta) continue;
      const hall = client.meta.hallId || 1;
      send(client, {
        t: 'fxTables',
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
    if (ws.meta.fxTableId == null) return null;
    const table = tables.find((t) => t.id === ws.meta.fxTableId);
    if (!table) {
      ws.meta.fxTableId = null;
      ws.meta.fxSeat = null;
      return null;
    }
    return table;
  }

  function playerOf(table, ws) {
    return table ? table.players.find((p) => !p.isBot && p.ws === ws) : null;
  }

  function clearWsSeat(ws) {
    ws.meta.fxTableId = null;
    ws.meta.fxSeat = null;
  }

  function resetToLobby(table) {
    clearTableTimers(table);
    table.phase = 'lobby';
    table.game = null;
    table.winnerSeat = null;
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

  function isAuto(table, p) {
    return !p || p.isBot || p.auto || p.connected === false || !p.ws || p.ws.readyState !== 1;
  }

  function chooseAutoMove(game, seat) {
    const moves = game.legalMoves || [];
    if (!moves.length) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const m of moves) {
      let score = m.to * 5 + (m.launch ? (game.planes[seat].filter((v) => v === -1).length >= 2 ? 130 : 80) : 0);
      if (m.jumpTo != null) score += 55;
      if (m.flyTo != null) score += 110;
      if (m.to === FX_RULES.TARGET) score += 700;
      if (m.to >= 52 && m.to < FX_RULES.TARGET) score += 120;
      for (const c of m.captures) {
        const p = game.planes[c.seat][c.plane];
        score += 420 + (p >= 0 ? p * 9 : 0);
      }
      // 自己到达终点）/ 清光对手）优先
      if (m.to === FX_RULES.TARGET && game.planes[seat].every((v, i) => (i === m.plane ? true : v === FX_RULES.TARGET))) score += 100000;
      score += rng() * 3;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    return best;
  }

  function applyMove(table, seat, planeIdx) {
    if (table.phase !== 'playing' || !table.game) return false;
    const game = table.game;
    if (game.turnSeat !== seat || game.dice == null) return false;
    const mv = game.legalMoves.find((m) => m.plane === Number(planeIdx));
    if (!mv) return false;
    const roll = game.dice;
    game.planes[seat][mv.plane] = mv.to;
    for (const c of mv.captures) game.planes[c.seat][c.plane] = -1;
    const seq = ++game.seq;
    const extra = roll === 6;
    game.dice = null;
    game.legalMoves = [];
    game.lastMove = {
      seq, type: 'move', seat, plane: mv.plane, roll, from: mv.from,
      landing: mv.landing, jumpTo: mv.jumpTo, flyTo: mv.flyTo, to: mv.to,
      launch: !!mv.launch, captured: mv.captures.slice(), extra
    };
    if (game.planes[seat].every((v) => v === FX_RULES.TARGET)) {
      table.phase = 'ended';
      table.winnerSeat = seat;
      game.deadline = null;
      game.lastMove.win = true;
      clearTableTimers(table);
      for (const p of table.players) if (!p.isBot) p.ready = false;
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
    if (extra) {
      // 掷出 6 点再投一次，仍由当前玩家行动；连续三次 6 在下一次投掷时结算惩罚
      game.turnSeat = seat;
    } else {
      game.sixStreak = 0;
      game.turnSeat = nextTurnSeat(game, seat);
    }
    scheduleTurn(table);
    sendState(table);
    return true;
  }

  function passTurn(table, seat, reason, roll) {
    const game = table.game;
    game.dice = null;
    game.legalMoves = [];
    game.sixStreak = 0;
    game.lastMove = { seq: ++game.seq, type: reason || 'noMove', seat, roll: roll || 0, captured: [] };
    game.turnSeat = nextTurnSeat(game, seat);
    scheduleTurn(table);
    sendState(table);
  }

  function handleRoll(table, seat, value) {
    if (table.phase !== 'playing' || !table.game) return false;
    const game = table.game;
    if (game.turnSeat !== seat || game.dice != null) return false;
    const roll = value != null ? Number(value) : rollDie();
    if (!Number.isInteger(roll) || roll < 1 || roll > 6) return false;
    game.lastRoll = { seq: ++game.seq, seat, value: roll };
    if (roll === 6) game.sixStreak = (game.sixStreak || 0) + 1;
    else game.sixStreak = 0;
    if (roll === 6 && game.sixStreak >= 3) {
      // 连续三次 6：己方所有飞机返回机场并换人
      game.planes[seat] = game.planes[seat].map(() => -1);
      game.dice = null;
      game.legalMoves = [];
      game.sixStreak = 0;
      game.lastMove = { seq: ++game.seq, type: 'tripleSix', seat, roll: 6, captured: [] };
      game.turnSeat = nextTurnSeat(game, seat);
      scheduleTurn(table);
      sendState(table);
      return true;
    }
    const legal = computeLegalMoves(game.planes, seat, roll);
    if (!legal.length) {
      passTurn(table, seat, 'noMove', roll);
      return true;
    }
    game.dice = roll;
    game.legalMoves = legal;
    game.lastMove = null; // 等待选飞机；上一步动画已完成
    scheduleTurn(table);
    sendState(table);
    return true;
  }

  function autoStep(table, seat) {
    if (table.phase !== 'playing' || !table.game) return;
    const game = table.game;
    if (game.turnSeat !== seat) return;
    if (game.dice == null) {
      handleRoll(table, seat);
      return;
    }
    const mv = chooseAutoMove(game, seat);
    if (mv) applyMove(table, seat, mv.plane);
    else passTurn(table, seat, 'noMove', game.dice);
  }

  function scheduleTurn(table) {
    clearTurnTimer(table);
    if (table.phase !== 'playing' || !table.game) return;
    const game = table.game;
    const seat = game.turnSeat;
    const p = table.players.find((x) => x.seat === seat);
    if (!p) return;
    const auto = isAuto(table, p);
    const delay = auto ? botDelay : humanTurnMs;
    game.deadline = auto ? null : Date.now() + delay;
    table.turnTimer = setTimeout(() => {
      table.turnTimer = null;
      if (table.phase !== 'playing' || !table.game) return;
      autoStep(table, seat);
    }, delay);
    table.turnTimer.unref?.();
  }

  function startGame(table) {
    clearTableTimers(table);
    const active = sortedPlayers(table).filter((p) => p.seat >= 0 && p.seat < SEAT_COUNT);
    if (active.length < SEAT_COUNT) return false;
    const order = active.map((p) => p.seat);
    const first = order[Math.floor(Math.max(0, Math.min(0.9999999, Number(rng()) || 0)) * order.length)];
    table.phase = 'playing';
    table.winnerSeat = null;
    table.game = {
      order,
      turnSeat: first,
      planes: Array.from({ length: SEAT_COUNT }, () => [-1, -1, -1, -1]),
      dice: null,
      sixStreak: 0,
      legalMoves: [],
      seq: 0,
      lastRoll: null,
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
    if (table.players.length < SEAT_COUNT) return false;
    if (!table.players.every((p) => p.isBot || p.ready)) return false;
    return startGame(table);
  }

  function addBot(table, seat) {
    if (table.players.some((p) => p.seat === seat)) return null;
    const idx = (seat + table.id) % BOT_NAMES.length;
    const used = new Set(table.players.map((p) => p.name));
    let name = BOT_NAMES[idx];
    let k = 0;
    while (used.has(name)) { k++; name = `${BOT_NAMES[idx]}${k > 1 ? k : ''}`; }
    const bot = {
      id: `bot-${table.id}-${seat}-${Math.random().toString(36).slice(2, 6)}`,
      seat, name,
      avatar: BOT_AVATARS[seat % BOT_AVATARS.length] || DEFAULT_AVATAR,
      ...botProfileFor(name),
      isBot: true, ws: null, ready: true, auto: true, connected: true
    };
    table.players.push(bot);
    return bot;
  }

  function addHuman(table, ws, seat) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册，再进入飞行棋室。' });
      return null;
    }
    if (ws.meta.roomId != null || ws.meta.chkTableId != null || ws.meta.gzTableId != null || ws.meta.dsTableId != null || ws.meta.blTableId != null) {
      send(ws, { t: 'error', message: '请先离开当前牌桌/棋桌。' });
      return null;
    }
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEAT_COUNT) {
      send(ws, { t: 'error', message: '请选择有效的座位。' });
      return null;
    }
    if (table.phase !== 'lobby') {
      send(ws, { t: 'error', message: '这张棋桌正在对局中，请选择其他棋桌。' });
      return null;
    }
    if (table.players.some((p) => p.seat === seat)) {
      send(ws, { t: 'error', message: '这个座位已经有人了。' });
      return null;
    }
    const prev = findTableByWs(ws);
    if (prev) {
      if (prev.phase !== 'lobby') {
        send(ws, { t: 'error', message: '对局进行中，不能更换座位。' });
        return null;
      }
      if (prev === table) {
        const me = playerOf(prev, ws);
        if (me && me.seat === seat) { send(ws, stateFor(table, ws)); return me; }
      }
      removeFromLobby(prev, ws, false);
    }
    if (ws.meta.fxTableId != null) {
      send(ws, { t: 'error', message: '你已经坐在其他棋桌了。' });
      return null;
    }
    const user = ws.user;
    const name = user ? user.nickname || user.username : ws.meta.name || `牌友${String(ws.meta.id).slice(-4)}`;
    const avatar = user
      ? resolveAvatar(user.avatar, user.username || user.id)
      : resolveAvatar(ws.meta.avatar, ws.meta.id || name);
    const p = {
      id: ws.meta.id, seat, name, avatar,
      level: (user && user.level) || ws.meta.level || 1,
      isBot: false, ws, ready: false, auto: false, connected: true
    };
    table.players.push(p);
    ws.meta.fxTableId = table.id;
    ws.meta.fxSeat = seat;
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
    if (notify) send(ws, { t: 'fxLeft' });
    sendState(table);
    if (notify) broadcastTables();
  }

  function leaveInternal(ws, { notify = true } = {}) {
    const table = findTableByWs(ws);
    if (!table) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'fxLeft' });
      return;
    }
    const p = playerOf(table, ws);
    if (!p) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'fxLeft' });
      return;
    }
    if (table.phase === 'lobby') {
      removeFromLobby(table, ws, notify);
      return;
    }
    // 对局中/结算中离开 → 自动托管，牌局继续
    p.ws = null;
    p.auto = true;
    p.connected = false;
    p.ready = false;
    clearWsSeat(ws);
    if (notify) send(ws, { t: 'fxLeft' });
    if (table.phase === 'playing' && table.game && table.game.turnSeat === p.seat) scheduleTurn(table);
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
      case 'fxList':
        if (table && p) send(ws, stateFor(table, ws));
        broadcastTables();
        return true;
      case 'fxSit': {
        const t = tables.find((x) => x.id === Number(msg.tableId));
        if (!t) { send(ws, { t: 'error', message: '找不到这张棋桌。' }); return true; }
        if (t.hallId !== (ws.meta.hallId || 1)) {
          send(ws, { t: 'error', message: '这张棋桌不在当前大厅。' });
          return true;
        }
        addHuman(t, ws, Number(msg.seat));
        return true;
      }
      case 'fxLeave':
        leaveInternal(ws, { notify: true });
        return true;
      case 'fxReady': {
        if (!table || !p) { send(ws, { t: 'error', message: '你还没有入座棋桌。' }); return true; }
        if (table.phase !== 'lobby') return true;
        p.ready = msg.on === true;
        if (checkStart(table)) return true;
        sendState(table);
        broadcastTables();
        return true;
      }
      case 'fxFillBots': {
        if (!table || !p) { send(ws, { t: 'error', message: '你还没有入座棋桌。' }); return true; }
        if (table.phase !== 'lobby') return true;
        const humans = table.players.filter((x) => !x.isBot);
        if (!humans.length || !humans.every((x) => x.ready)) {
          send(ws, { t: 'error', message: '请所有已入座真人先准备，再直接补充人机并开局。' });
          return true;
        }
        for (let s = 0; s < SEAT_COUNT; s++) if (!table.players.some((x) => x.seat === s)) addBot(table, s);
        for (const x of table.players) if (x.isBot) x.ready = true;
        checkStart(table);
        return true;
      }
      case 'fxRoll': {
        if (!table || !p) { send(ws, { t: 'error', message: '你还没有入座棋桌。' }); return true; }
        if (table.phase !== 'playing' || !table.game) return true;
        if (table.game.turnSeat !== p.seat || table.game.dice != null) return true;
        handleRoll(table, p.seat);
        return true;
      }
      case 'fxMove': {
        if (!table || !p) { send(ws, { t: 'error', message: '你还没有入座棋桌。' }); return true; }
        if (table.phase !== 'playing' || !table.game) return true;
        if (!applyMove(table, p.seat, Number(msg.plane))) send(ws, stateFor(table, ws));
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
      try { other.ws.send(out, { binary: true }); } catch {}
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
    try { target.ws.send(JSON.stringify(out)); } catch {}
  }

  return {
    handleMessage,
    relayAudio,
    relayRtcState,
    relayRtc,
    onConnect(ws) {
      const hall = ws.meta.hallId || 1;
      send(ws, {
        t: 'fxTables', hall, online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    },
    onClose(ws) { if (ws.meta.fxTableId != null) leaveInternal(ws, { notify: false }); },
    onLogout(ws) { if (ws.meta.fxTableId != null) leaveInternal(ws, { notify: false }); },
    leave(ws) { if (ws.meta.fxTableId != null) leaveInternal(ws, { notify: false }); },
    broadcastTables,
    close() { for (const t of tables) clearTableTimers(t); }
  };
}
