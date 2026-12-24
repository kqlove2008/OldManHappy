import { botProfileFor } from './bot-profile.js';
﻿// 斗兽棋厅：6 个大厅 × 4 张兽棋桌 × 2 个座位（红方在下先手 / 蓝方在上）。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';

const HALL_COUNT = 6;
const TABLE_COUNT = 4;
const SEAT_COUNT = 2;
const COLS = 7;
const ROWS = 9;
const TURN_MS = 45000;
const BOT_DELAY_MS = 850;
const END_RESET_MS = 8000;
const BOT_NAMES = ['兽友·老周', '兽友·阿宁', '兽友·大勇', '兽友·小梅'];
const BOT_AVATARS = ['boy_chill', 'girl_blue', 'boy_hipster', 'girl_elegant', 'boy_beanie', 'girl_arts', 'boy_uncle', 'girl_punk'];
const IDLE_DRAW_PLIES = 240; // 连续 240 手无吃子判和

const RED_DEN = 8 * COLS + 3; // (8,3)
const BLUE_DEN = 3; // (0,3)
const BLUE_TRAPS = new Set([0 * COLS + 2, 0 * COLS + 4, 1 * COLS + 3]);
const RED_TRAPS = new Set([8 * COLS + 2, 8 * COLS + 4, 7 * COLS + 3]);
const WATER = new Set();
for (const r of [3, 4, 5]) for (const c of [1, 2, 4, 5]) WATER.add(r * COLS + c);
const RANK_NAME = { 1: '鼠', 2: '猫', 3: '狗', 4: '狼', 5: '豹', 6: '虎', 7: '狮', 8: '象' };

const rc = (i) => [Math.floor(i / COLS), i % COLS];
const idx = (r, c) => r * COLS + c;
const inBoard = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const sideOf = (v) => Math.floor((v - 1) / 8);
const rankOf = (v) => ((v - 1) % 8) + 1;
const pieceVal = (side, rank) => side * 8 + rank;

function initialBoard() {
  const b = new Array(ROWS * COLS).fill(0);
  // 蓝方（上，side 0）
  const blue = [
    [0, 0, 7], [0, 6, 6],
    [1, 1, 3], [1, 5, 2],
    [2, 0, 1], [2, 2, 5], [2, 4, 4], [2, 6, 8]
  ];
  // 红方（下，side 1）
  const red = [
    [8, 0, 7], [8, 6, 6],
    [7, 1, 3], [7, 5, 2],
    [6, 0, 1], [6, 2, 5], [6, 4, 4], [6, 6, 8]
  ];
  for (const [r, c, rank] of red) b[idx(r, c)] = pieceVal(0, rank);
  for (const [r, c, rank] of blue) b[idx(r, c)] = pieceVal(1, rank);
  return b;
}

function canCapture(board, attackerIdx, targetIdx) {
  const a = board[attackerIdx];
  const t = board[targetIdx];
  if (!a || !t) return false;
  const as = sideOf(a);
  const ts = sideOf(t);
  if (as === ts) return false;
  const ar = rankOf(a);
  const tr = rankOf(t);
  // 对方棋子踩在我方陷阱里，可被任意我方棋子吃
  const traps = as === 0 ? RED_TRAPS : BLUE_TRAPS;
  if (traps.has(targetIdx)) return true;
  const aWater = WATER.has(attackerIdx);
  const tWater = WATER.has(targetIdx);
  if (aWater && ar === 1 && tr !== 1) return false; // 水里的鼠不能吃岸上非鼠
  if (tWater && tr === 1 && ar !== 1) return false; // 岸上非鼠不能吃水里的鼠
  if (ar === 8 && tr === 1) return false; // 象不能吃鼠
  if (ar === 1 && tr === 8) return true; // 鼠吃象
  return ar >= tr;
}

function legalMovesForPiece(board, from) {
  const v = board[from];
  if (!v) return [];
  const side = sideOf(v);
  const rank = rankOf(v);
  const [r, c] = rc(from);
  const ownDen = side === 0 ? RED_DEN : BLUE_DEN;
  const enemyDen = side === 0 ? BLUE_DEN : RED_DEN;
  const moves = [];
  const tryMove = (to) => {
    if (to === ownDen) return;
    const t = board[to];
    if (!t) moves.push(to);
    else if (canCapture(board, from, to)) moves.push(to);
  };
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inBoard(nr, nc)) continue;
    const nidx = idx(nr, nc);
    const nWater = WATER.has(nidx);
    if (nWater) {
      if (rank === 1) {
        tryMove(nidx);
        continue;
      }
      if (rank === 6 || rank === 7) {
        // 狮/虎跳河：沿方向越过整片水域落到对岸，河中有鼠则不能跳
        let pr = nr, pc = nc;
        let blocked = false;
        while (inBoard(pr, pc) && WATER.has(idx(pr, pc))) {
          const pv = board[idx(pr, pc)];
          if (pv && rankOf(pv) === 1) {
            blocked = true;
            break;
          }
          pr += dr;
          pc += dc;
        }
        if (!blocked && inBoard(pr, pc)) tryMove(idx(pr, pc));
      }
      continue;
    }
    if (rank === 1 || !WATER.has(from) || true) {
      // 普通陆地移动（鼠也可以正常上/下岸）
      tryMove(nidx);
    }
  }
  return moves;
}

function legalMovesForSeat(board, seat) {
  const out = [];
  for (let i = 0; i < board.length; i++) {
    const v = board[i];
    if (!v || sideOf(v) !== seat) continue;
    for (const to of legalMovesForPiece(board, i)) out.push({ from: i, to });
  }
  return out;
}

function pieceCount(board, seat) {
  let n = 0;
  for (const v of board) if (v && sideOf(v) === seat) n++;
  return n;
}

export function createDoushouHub({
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
        phase: 'lobby',
        players: [],
        board: null,
        turnSeat: null,
        winnerSeat: null,
        lastMove: null,
        idlePlies: 0,
        turnTimer: null,
        resetTimer: null
      });
    }
  }

  function hallTables(hall) {
    return tables.filter((t) => t.hallId === hall);
  }

  function clearTimers(table) {
    for (const k of ['turnTimer', 'resetTimer']) {
      if (table[k]) {
        clearTimeout(table[k]);
        table[k] = null;
      }
    }
  }

  function summary(table) {
    return {
      id: table.id,
      hallId: table.hallId,
      tableNo: table.tableNo,
      phase: table.phase,
      players: table.players
        .filter((p) => p.isBot || p.ws)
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
          online: p.isBot || !!(p.ws && p.ws.readyState === 1)
        }))
    };
  }

  function broadcastTables() {
    if (!getClients) return;
    for (const client of getClients()) {
      if (!client.meta) continue;
      const hall = client.meta.hallId || 1;
      send(client, {
        t: 'dsTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    }
  }

  function broadcastState(table) {
    for (const p of table.players) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1) continue;
      send(p.ws, stateFor(table, p.ws));
    }
  }

  function findTableByWs(ws) {
    if (ws.meta.dsTableId == null) return null;
    const table = tables.find((t) => t.id === ws.meta.dsTableId);
    if (!table) {
      ws.meta.dsTableId = null;
      ws.meta.dsSeat = null;
      return null;
    }
    return table;
  }

  function playerOf(table, ws) {
    return table ? table.players.find((p) => !p.isBot && p.ws === ws) : null;
  }

  function clearWsSeat(ws) {
    ws.meta.dsTableId = null;
    ws.meta.dsSeat = null;
  }

  function stateFor(table, ws) {
    const me = playerOf(table, ws);
    return {
      t: 'dsState',
      tableId: table.id,
      hallId: table.hallId,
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
          pieces: table.board ? pieceCount(table.board, p.seat) : 8
        })),
      board: table.board ? table.board.slice() : null,
      turnSeat: table.turnSeat,
      winnerSeat: table.winnerSeat,
      lastMove: table.lastMove ? { ...table.lastMove } : null,
      deadline: table.deadline || null,
      legal: table.phase === 'playing' && me && table.turnSeat === me.seat ? legalMovesForSeat(table.board, me.seat) : []
    };
  }

  function isAutoPlayer(p) {
    return !p || p.isBot || p.auto || p.connected === false || !p.ws || p.ws.readyState !== 1;
  }

  const PIECE_VALUE = { 1: 34, 2: 40, 3: 52, 4: 68, 5: 88, 6: 118, 7: 150, 8: 190 };

  function movesFor(board, seat) {
    return legalMovesForSeat(board, seat);
  }

  function bestImmediateCaptureValue(moves, board) {
    let best = 0;
    for (const m of moves) {
      const t = board[m.to];
      if (t) best = Math.max(best, PIECE_VALUE[rankOf(t)] || 30);
    }
    return best;
  }

  function chooseAutoMove(table, seat, board) {
    board = board || table.board;
    const moves = movesFor(board, seat);
    if (!moves.length) return null;
    const enemyDen = seat === 0 ? BLUE_DEN : RED_DEN;
    const ownDen = seat === 0 ? RED_DEN : BLUE_DEN;
    const opp = 1 - seat;
    const [er, ec] = rc(enemyDen);
    const [odr, odc] = rc(ownDen);
    const enemyTraps = seat === 0 ? BLUE_TRAPS : RED_TRAPS;
    const ownTraps = seat === 0 ? RED_TRAPS : BLUE_TRAPS;
    const last = table && table.lastMove ? table.lastMove : null;
    let best = moves[0];
    let bestScore = -Infinity;

    for (const mv of moves) {
      const piece = board[mv.from];
      const rank = rankOf(piece);
      const target = board[mv.to];
      const [fr, fc] = rc(mv.from);
      const [tr, tc] = rc(mv.to);
      let score = 0;

      if (mv.to === enemyDen) { score += 10000000; }
      if (target) {
        const trank = rankOf(target);
        score += 900 + (PIECE_VALUE[trank] || 40) * 6;
        if (enemyTraps.has(mv.to)) score += 120; // 在对方陷阱里吃子更稳
      }

      const next = board.slice();
      next[mv.from] = 0;
      next[mv.to] = piece;

      if (pieceCount(next, opp) === 0) {
        score += 5000000;
      } else {
        const oppMoves = movesFor(next, opp);
        if (!oppMoves.length) {
          score += 3000000;
        } else {
          // 对方下一步能直接进我方兽穴 -> 极危险
          if (oppMoves.some((om) => om.to === ownDen)) score -= 600000;
          // 对方下一步最大吃子收益（评估风险）
          let oppBestCapture = 0;
          let oppCanTakeMoved = false;
          for (const om of oppMoves) {
            const omT = next[om.to];
            if (omT && sideOf(omT) === seat) {
              const loss = PIECE_VALUE[rankOf(omT)] || 40;
              if (loss > oppBestCapture) oppBestCapture = loss;
              if (om.to === mv.to) oppCanTakeMoved = true;
            }
          }
          // 如果对方吃掉我方刚走的子后，我方有棋子能立即吃回，则风险减半
          let defended = false;
          if (oppCanTakeMoved) {
            for (const om of oppMoves) {
              if (om.to !== mv.to) continue;
              const b2 = next.slice();
              b2[om.from] = 0;
              b2[mv.to] = next[om.from];
              const reply = movesFor(b2, seat);
              if (reply.some((mm) => mm.to === mv.to)) { defended = true; break; }
            }
          }
          const riskWeight = rank >= 6 ? 1.0 : rank === 1 ? 0.72 : 0.85;
          score -= oppBestCapture * riskWeight * (defended ? 0.45 : 1);
          if (oppCanTakeMoved) {
            const rv = PIECE_VALUE[rank] || 40;
            score -= rv * (defended ? 0.2 : 0.45);
          }
          // 我方下一步潜在吃子（对方不动的情况下的威胁）
          {
            const nextMine = movesFor(next, seat);
            score += bestImmediateCaptureValue(nextMine, next) * 0.32;
            // 两步之内可破对方兽穴，持续施压
            if (nextMine.some((mm) => mm.to === enemyDen && mm.from === mv.to)) score += 140;
            else if (nextMine.some((mm) => mm.to === enemyDen)) {
              // 已有其他棋子威胁对方兽穴，保持压力
              score += 45;
            }
          }
        }
      }

      // 位置分：越靠近对方兽穴越好，慢速棋子权重低
      const distNow = Math.abs(tr - er) + Math.abs(tc - ec);
      const distOld = Math.abs(fr - er) + Math.abs(fc - ec);
      const advance = distOld - distNow;
      const speedW = rank === 8 ? 2.2 : rank === 1 ? 3.2 : 4.6;
      score += advance * speedW;
      // 老鼠在水里较安全（陆上非鼠不能吃水里的鼠）
      if (rank === 1 && WATER.has(mv.to)) score += 34;
      // 象走得慢，不轻易送象；豹/虎/狮尽量往前压
      if (rank === 8) {
        // 象不要堵自己家门：靠近己方兽穴太近反而扣分
        const ownDist = Math.abs(tr - odr) + Math.abs(tc - odc);
        if (ownDist <= 2) score -= 10;
      }
      // 避免同一棋子来回重复走同一步
      if (last && last.from === mv.to && last.to === mv.from) score -= 26;
      // 不要用大子换小子：不要无意义地踏进对方陷阱，除非吃子或进兽穴
      if (enemyTraps.has(mv.to) && !target && mv.to !== enemyDen) score -= 40;
      // 己方兽穴附近有敌人时，优先回防靠近兽穴
      let nearestOpp = 99;
      for (let i = 0; i < board.length; i++) {
        const v = next[i];
        if (!v || sideOf(v) !== opp) continue;
        const [r2, c2] = rc(i);
        const d = Math.abs(r2 - odr) + Math.abs(c2 - odc);
        if (d < nearestOpp) nearestOpp = d;
      }
      if (nearestOpp <= 2) {
        // 己方兽穴附近有敌人：减少远程位置分，鼓励回防
        const dNow = Math.abs(tr - odr) + Math.abs(tc - odc);
        score -= dNow * 2.4;
      }
      score += Math.random() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        best = mv;
      }
    }
    return best;
  }

  function scheduleTurn(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    if (table.phase !== 'playing' || !table.board) return;
    const p = table.players.find((x) => x.seat === table.turnSeat);
    if (!p) return;
    const auto = isAutoPlayer(p);
    const delay = auto ? botDelay : humanTurnMs;
    table.deadline = auto ? null : Date.now() + delay;
    table.turnTimer = setTimeout(() => {
      table.turnTimer = null;
      if (table.phase !== 'playing') return;
      const cur = table.players.find((x) => x.seat === table.turnSeat);
      if (!cur) return;
      const mv = chooseAutoMove(table, cur.seat, table.board);
      if (mv) applyMove(table, cur.seat, mv.from, mv.to);
    }, delay);
    table.turnTimer.unref?.();
  }

  function endGame(table, winnerSeat) {
    clearTimers(table);
    table.phase = 'ended';
    table.winnerSeat = winnerSeat;
    table.turnSeat = null;
    table.deadline = null;
    for (const p of table.players) {
      if (!p.isBot) p.ready = false;
    }
    table.resetTimer = setTimeout(() => {
      table.resetTimer = null;
      if (table.phase !== 'ended') return;
      resetToLobby(table);
      broadcastState(table);
      broadcastTables();
    }, endReset);
    table.resetTimer.unref?.();
    broadcastState(table);
    broadcastTables();
  }

  function applyMove(table, seat, from, to) {
    if (table.phase !== 'playing' || !table.board) return false;
    if (table.turnSeat !== seat) return false;
    const board = table.board;
    const piece = board[from];
    if (!piece || sideOf(piece) !== seat) return false;
    const legal = legalMovesForPiece(board, from);
    if (!legal.includes(to)) return false;
    const target = board[to];
    board[from] = 0;
    board[to] = piece;
    table.lastMove = { from, to, target };
    table.idlePlies = target ? 0 : (table.idlePlies || 0) + 1;
    const enemyDen = seat === 0 ? BLUE_DEN : RED_DEN;
    const opp = 1 - seat;
    if (to === enemyDen) {
      endGame(table, seat);
      return true;
    }
    const oppMoves = legalMovesForSeat(board, opp);
    if (pieceCount(board, opp) === 0 || oppMoves.length === 0) {
      endGame(table, seat);
      return true;
    }
    if (table.idlePlies >= IDLE_DRAW_PLIES) {
      endGame(table, -1);
      return true;
    }
    table.turnSeat = opp;
    scheduleTurn(table);
    broadcastState(table);
    return true;
  }

  function startGame(table) {
    clearTimers(table);
    const active = table.players.slice().sort((a, b) => a.seat - b.seat);
    if (active.length < 2) return false;
    table.board = initialBoard();
    table.phase = 'playing';
    table.turnSeat = 0;
    table.winnerSeat = null;
    table.lastMove = null;
    table.idlePlies = 0;
    table.deadline = null;
    for (const p of table.players) if (p.isBot) p.ready = true;
    scheduleTurn(table);
    broadcastState(table);
    broadcastTables();
    return true;
  }

  function checkStart(table) {
    if (!table || table.phase !== 'lobby') return false;
    if (table.players.length < 2) return false;
    if (!table.players.every((p) => p.isBot || p.ready)) return false;
    return startGame(table);
  }

  function resetToLobby(table) {
    clearTimers(table);
    table.phase = 'lobby';
    table.board = null;
    table.turnSeat = null;
    table.winnerSeat = null;
    table.lastMove = null;
    table.idlePlies = 0;
    table.deadline = null;
    table.players = table.players.filter((p) => !p.isBot && p.ws && p.ws.readyState === 1);
    for (const p of table.players) {
      p.ready = false;
      p.auto = false;
      p.connected = true;
    }
  }

  function addBot(table, seat) {
    if (table.players.some((p) => p.seat === seat)) return null;
    const idxb = (seat + table.id) % BOT_NAMES.length;
    let name = BOT_NAMES[idxb];
    const used = new Set(table.players.map((p) => p.name));
    let k = 0;
    while (used.has(name)) {
      k++;
      name = `${BOT_NAMES[idxb]}${k > 1 ? k : ''}`;
    }
    const bot = {
      id: `dsb-${table.id}-${seat}-${Math.random().toString(36).slice(2, 6)}`,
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

  function removeFromLobby(table, ws, notify = true) {
    const p = playerOf(table, ws);
    if (!p) return;
    table.players = table.players.filter((x) => x !== p);
    clearWsSeat(ws);
    if (!table.players.some((x) => !x.isBot)) {
      clearTimers(table);
      table.players = [];
      table.phase = 'lobby';
      table.board = null;
      table.winnerSeat = null;
    }
    if (notify) send(ws, { t: 'dsLeft' });
    broadcastState(table);
    if (notify) broadcastTables();
  }

  function addHuman(table, ws, seat) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再进入斗兽棋室' });
      return null;
    }
    if (ws.meta.roomId != null || ws.meta.chkTableId != null || ws.meta.gzTableId != null || ws.meta.blTableId != null) {
      send(ws, { t: 'error', message: '请先离开其他棋桌' });
      return null;
    }
    if (!Number.isInteger(seat) || seat < 0 || seat > 1) {
      send(ws, { t: 'error', message: '请选择红方或蓝方座位' });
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
    if (ws.meta.dsTableId != null) {
      send(ws, { t: 'error', message: '你已经在其他棋桌中' });
      return null;
    }
    const user = ws.user;
    const name = user ? user.nickname || user.username : ws.meta.name || `玩家${String(ws.meta.id).slice(-4)}`;
    const avatar = user ? resolveAvatar(user.avatar, user.username || user.id) : resolveAvatar(ws.meta.avatar, ws.meta.id || name);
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
    ws.meta.dsTableId = table.id;
    ws.meta.dsSeat = seat;
    broadcastState(table);
    broadcastTables();
    return p;
  }

  function leaveInternal(ws, { notify = true } = {}) {
    const table = findTableByWs(ws);
    if (!table) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'dsLeft' });
      return;
    }
    const p = playerOf(table, ws);
    if (!p) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'dsLeft' });
      return;
    }
    if (table.phase === 'lobby') {
      removeFromLobby(table, ws, notify);
      return;
    }
    p.ws = null;
    p.auto = true;
    p.connected = false;
    p.ready = false;
    clearWsSeat(ws);
    if (notify) send(ws, { t: 'dsLeft' });
    if (table.phase === 'playing' && table.turnSeat === p.seat) scheduleTurn(table);
    if (table.phase === 'ended' && !table.players.some((x) => !x.isBot && x.ws && x.ws.readyState === 1)) {
      resetToLobby(table);
    }
    broadcastState(table);
    broadcastTables();
  }

  function handleMessage(ws, msg) {
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    switch (msg.t) {
      case 'dsList':
        if (table && p) send(ws, stateFor(table, ws));
        broadcastTables();
        return true;
      case 'dsSit': {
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
      case 'dsLeave':
        leaveInternal(ws, { notify: true });
        return true;
      case 'dsReady': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        p.ready = msg.on === true;
        if (checkStart(table)) return true;
        broadcastState(table);
        broadcastTables();
        return true;
      }
      case 'dsFillBots': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        if (table.players.length >= SEAT_COUNT) return true;
        const humans = table.players.filter((x) => !x.isBot);
        if (!humans.every((x) => x.ready)) {
          send(ws, { t: 'error', message: '所有已入座玩家准备后才能直接补充人机开局' });
          return true;
        }
        for (let s = 0; s < SEAT_COUNT; s++) {
          if (!table.players.some((x) => x.seat === s)) addBot(table, s);
        }
        for (const x of table.players) if (x.isBot) x.ready = true;
        checkStart(table);
        return true;
      }
      case 'dsMove': {
        if (!table || !p) return true;
        if (table.phase !== 'playing') return true;
        if (!applyMove(table, p.seat, Number(msg.from), Number(msg.to))) {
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
        t: 'dsTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    },
    onClose(ws) {
      if (ws.meta.dsTableId != null) leaveInternal(ws, { notify: false });
    },
    onLogout(ws) {
      if (ws.meta.dsTableId != null) leaveInternal(ws, { notify: false });
    },
    broadcastTables,
    close() {
      for (const t of tables) clearTimers(t);
    }
  };
}

export const __doushouTest = {
  COLS,
  ROWS,
  RED_DEN,
  BLUE_DEN,
  RED_TRAPS,
  BLUE_TRAPS,
  WATER,
  initialBoard,
  legalMovesForPiece,
  legalMovesForSeat,
  canCapture,
  pieceVal,
  sideOf,
  rankOf,
  idx
};