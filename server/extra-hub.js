// 新增四游戏服务端大厅：象棋 xq / 五子棋 gm / 围棋 go / 梭哈 sh
// 每个游戏 6 个分厅 × 4 张桌 × 2 个座位；支持入座、准备、补充电脑、回合计时、机器人对战、结算。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';
import { DEFAULT_CHARACTER, normalizeCharacter, characterLine } from '../public/shared/characters.js';
import { botProfileFor } from './bot-profile.js';
import { recordCardGameResult, publicUser } from './users.js';
import {
  XQ_COLS, xqInitialBoard, xqApplyMove, xqLegalMovesForSeat, xqWinnerAfterMove, xqInCheck,
  xqPieceChar, xqPieceSide, xqPickMove,
  GM_SIZE, gmNewBoard, gmIndex, gmFindWin, gmPickMove,
  goNewBoard, goTryMove, goScore, goPickMove,
  shNewDeck, shEvaluate, shHandName, shCompare, shActions, shPickAction,
  shFirstSeat, shStreetLabel, SH_MIN_RAISE, SH_MAX_RAISES
} from '../public/shared/extra-rules.js';

const HALL_COUNT = 6;
const TABLE_COUNT = 4;
const SEAT_COUNT = 2;
const KEYS = ['xq', 'gm', 'go', 'sh'];
const GAMES = {
  xq: { key: 'xq', label: '象棋', offset: 1000, defaultTurnMs: 60000 },
  gm: { key: 'gm', label: '五子棋', offset: 2000, defaultTurnMs: 60000 },
  go: { key: 'go', label: '围棋', offset: 3000, defaultTurnMs: 60000 },
  sh: { key: 'sh', label: '梭哈', offset: 4000, defaultTurnMs: 30000 }
};
const BOT_NAMES = {
  xq: ['棋友·老周', '棋友·阿珍', '棋友·老陈', '棋友·小吴', '棋友·阿豪', '棋友·小敏'],
  gm: ['五子·小棋', '五子·阿弈', '五子·东东', '五子·小满', '五子·阿哲', '五子·小鹿'],
  go: ['围棋·老聂', '围棋·小柯', '围棋·阿古', '围棋·小雅', '围棋·老李', '围棋·小夏'],
  sh: ['梭哈·阿豪', '梭哈·小美', '梭哈·老K', '梭哈·阿杰', '梭哈·小琳', '梭哈·大伟']
};
const BOT_AVATARS = [
  'boy_beanie', 'girl_pink', 'boy_hipster', 'girl_arts', 'boy_uncle', 'girl_blue',
  'boy_sunny', 'girl_elegant', 'boy_chill', 'girl_punk'
];

export function createExtraHub(opts = {}) {
  const {
    allowGuest = false,
    send,
    getClients,
    botDelayMs = 700,
    turnMs = 0,
    endResetMs = 12000
  } = opts;
  const botDelay = Math.max(5, Number(botDelayMs) || 700);
  const endReset = Math.max(30, Number(endResetMs) || 12000);

  const tablesByKey = {};
  const byId = new Map();
  for (const key of KEYS) {
    tablesByKey[key] = [];
    for (let hall = 1; hall <= HALL_COUNT; hall++) {
      for (let no = 1; no <= TABLE_COUNT; no++) {
        const t = {
          id: GAMES[key].offset + (hall - 1) * TABLE_COUNT + no,
          game: key,
          hallId: hall,
          tableNo: no,
          phase: 'lobby', // lobby | playing | ended
          players: [],
          gameState: null,
          sh: null,
          turn: null,
          deadline: null,
          result: null,
          logs: [],
          gameNo: 0,
          turnTimer: null,
          botTimer: null,
          endTimer: null,
          turnMs: 0
        };
        tablesByKey[key].push(t);
        byId.set(t.id, t);
      }
    }
  }

  const turnMsFor = (table) => {
    const base = Number(turnMs) > 0 ? Number(turnMs) : GAMES[table.game].defaultTurnMs;
    return Math.max(200, base);
  };

  function nameOfWs(ws) {
    if (ws.user) return ws.user.nickname || ws.user.username || '玩家';
    return ws.meta.name || '玩家';
  }
  function publicPlayer(p) {
    return {
      seat: p.seat, name: p.name, avatar: p.avatar,
      character: normalizeCharacter(p.character || p.ws?.user?.character || p.ws?.meta?.character || DEFAULT_CHARACTER),
      level: p.level || 1,
      exp: p.exp || 0, coins: Number.isFinite(p.coins) ? p.coins : 0,
      isBot: !!p.isBot, ready: !!p.ready, connected: p.connected !== false,
      auto: !!p.auto
    };
  }
  function summary(table) {
    return {
      id: table.id, game: table.game, hallId: table.hallId, tableNo: table.tableNo,
      phase: table.phase, turn: table.game === 'sh' ? (table.sh ? table.sh.turn : null) : table.turn,
      players: table.players.slice().sort((a, b) => a.seat - b.seat).map(publicPlayer),
      winnerSeat: table.result ? table.result.winnerSeat : null
    };
  }
  function hallTables(key, hall) {
    return tablesByKey[key].filter((t) => t.hallId === hall).map(summary);
  }
  function pushLog(table, text) {
    table.logs.push(text);
    if (table.logs.length > 30) table.logs.shift();
  }
  function playerAt(table, seat) {
    return table.players.find((p) => p.seat === seat) || null;
  }
  function playerByWs(table, ws) {
    return table.players.find((p) => p.ws === ws) || null;
  }
  function tableOfWs(ws) {
    if (ws.meta.extraTableId == null) return null;
    return byId.get(ws.meta.extraTableId) || null;
  }
  function clearTimers(table) {
    clearTimeout(table.turnTimer); table.turnTimer = null;
    clearTimeout(table.botTimer); table.botTimer = null;
    clearTimeout(table.endTimer); table.endTimer = null;
  }
  function publicPlayers(table) {
    return table.players.slice().sort((a, b) => a.seat - b.seat).map(publicPlayer);
  }

  function shView(table, seat) {
    const g = table.sh;
    if (!g) return null;
    const revealed = table.phase === 'ended' || !!g.finished;
    const cards = [0, 1].map((s) => ({
      hole: s === seat || revealed ? g.cards[s][0] : null,
      up: g.cards[s].slice(1)
    }));
    const canAct = table.phase === 'playing' && g.turn === seat;
    const info = canAct ? shActions(g, seat) : { toCall: Math.max(0, g.currentBet - g.committed[seat]), actions: [], raiseOptions: [] };
    const myCards = g.cards[seat] || [];
    const oppUp = (g.cards[1 - seat] || []).slice(1);
    return {
      cards,
      stacks: g.stacks.slice(),
      committed: g.committed.slice(),
      pot: g.pot,
      currentBet: g.currentBet,
      turn: g.turn,
      street: g.street || (g.cards[0] ? g.cards[0].length : 0),
      streetLabel: shStreetLabel(g.street || (g.cards[0] ? g.cards[0].length : 0)),
      firstSeat: g.firstSeat ?? null,
      raiseCount: g.raiseCount,
      maxRaises: SH_MAX_RAISES,
      lastAction: g.lastAction || '',
      lastActionSeat: g.lastActionSeat ?? null,
      toCall: info.toCall,
      actions: info.actions,
      raiseOptions: info.raiseOptions || [],
      revealed,
      handNames: revealed
        ? [shHandName(g.cards[0]), shHandName(g.cards[1])]
        : [
            seat === 0 ? shHandName(myCards) : shHandName(oppUp),
            seat === 1 ? shHandName(myCards) : shHandName(oppUp)
          ],
      winnerSeat: g.winnerSeat ?? null,
      tie: !!g.tie,
      reason: g.reason || ''
    };
  }

  function snapshot(table, seat) {
    const base = {
      t: table.game + 'State',
      tableId: table.id,
      tableNo: table.tableNo,
      hallId: table.hallId,
      phase: table.phase,
      you: seat,
      turn: table.game === 'sh' ? (table.sh ? table.sh.turn : null) : table.turn,
      deadline: table.deadline || null,
      players: publicPlayers(table),
      logs: table.logs.slice(-6),
      result: table.result || null
    };
    if (table.phase === 'lobby' || !table.game) return { ...base, game: null };
    if (table.game === 'sh') return { ...base, game: shView(table, seat) };
    return { ...base, game: table.gameState };
  }

  function sendState(table) {
    for (const p of table.players) {
      if (!p.ws || p.ws.readyState !== 1) continue;
      send(p.ws, snapshot(table, p.seat));
    }
  }

  function onlineFor(key, hall) {
    const clients = getClients ? getClients() : [];
    let n = 0;
    for (const c of clients) {
      if (c.meta && c.meta.extraWatchGame === key && (c.meta.extraWatchHall || 1) === hall) n++;
    }
    return n;
  }
  function broadcastTables(key, hall) {
    const clients = getClients ? getClients() : [];
    const tables = hallTables(key, hall);
    for (const c of clients) {
      if (!c.meta || c.meta.extraWatchGame !== key || (c.meta.extraWatchHall || 1) !== hall) continue;
      send(c, { t: key + 'Tables', game: key, hall, tables, online: onlineFor(key, hall) });
    }
  }
  function broadcastAll(key) {
    for (let hall = 1; hall <= HALL_COUNT; hall++) broadcastTables(key, hall);
  }

  /* ---------------- 座位 / 准备 / 离开 ---------------- */
  function makeHuman(ws, seat) {
    const u = ws.user;
    const name = u ? (u.nickname || u.username) : (ws.meta.name || '玩家');
    const avatar = u ? resolveAvatar(u.avatar, u.username || u.id) : (ws.meta.avatar || DEFAULT_AVATAR);
    return {
      seat, ws, id: ws.meta.id, name, isBot: false, userId: u ? u.id : null,
      avatar, level: (u && u.level) || ws.meta.level || 1,
      exp: (u && u.exp) || ws.meta.exp || 0,
      coins: Number.isFinite(u?.coins) ? u.coins : Number.isFinite(ws.meta.coins) ? ws.meta.coins : 0,
      ready: false, connected: true, auto: false
    };
  }
  function makeBot(table, seat) {
    const names = BOT_NAMES[table.game];
    const used = new Set(table.players.map((p) => p.name));
    let name = names[(seat + table.tableNo + table.hallId) % names.length];
    let k = 1;
    while (used.has(name)) { k++; name = names[(seat + table.tableNo + table.hallId) % names.length] + k; }
    const prof = botProfileFor(name);
    return {
      seat, ws: null, id: 'xb-' + table.id + '-' + seat + '-' + Math.random().toString(36).slice(2, 6),
      name, isBot: true, userId: null,
      avatar: BOT_AVATARS[(table.id + seat * 3) % BOT_AVATARS.length],
      level: prof.level, exp: prof.exp, coins: prof.coins,
      ready: true, connected: true, auto: true
    };
  }
  function clearWsTable(ws) {
    ws.meta.extraTableId = null;
    ws.meta.extraGame = null;
  }
  function detachFromTable(ws, { silent = false } = {}) {
    const table = tableOfWs(ws);
    if (!table) { clearWsTable(ws); return null; }
    const p = playerByWs(table, ws);
    clearWsTable(ws);
    if (!p) return table;
    if (table.phase === 'playing') {
      // 对局中离开/掉线：对方获胜
      p.ws = null;
      p.connected = false;
      const winner = 1 - p.seat;
      endGame(table, winner, `${p.name} 离开，对方获胜`);
      if (!silent) send(ws, { t: table.game + 'Left' });
      return table;
    }
    // lobby / ended：直接移除该玩家（若桌上只剩电脑也清空）
    table.players = table.players.filter((x) => x !== p);
    if (!table.players.some((x) => !x.isBot)) table.players = [];
    // 清理无主电脑
    if (!table.players.some((x) => !x.isBot)) table.players = [];
    if (!silent) send(ws, { t: table.game + 'Left' });
    if (table.phase === 'ended' && !table.players.length) { clearTimers(table); }
    sendState(table);
    broadcastTables(table.game, table.hallId);
    return table;
  }

  function resetLobby(table, { keepBots = true } = {}) {
    clearTimers(table);
    table.phase = 'lobby';
    table.gameState = null;
    table.sh = null;
    table.turn = null;
    table.deadline = null;
    table.result = null;
    table.logs = [];
    table.players = table.players.filter((p) => p.isBot ? keepBots : p.ws && p.ws.readyState === 1);
    // 没有在线真人时清空整桌（含电脑），避免留下一桌只有机器人的僵尸桌
    if (!table.players.some((p) => !p.isBot)) table.players = [];
    for (const p of table.players) {
      if (p.isBot) { p.ready = true; continue; }
      p.ready = false;
      p.connected = true;
    }
  }

  function endGame(table, winnerSeat, reason, extra = {}) {
    clearTimers(table);
    table.phase = 'ended';
    table.turn = null;
    table.deadline = null;
    table.result = { winnerSeat: winnerSeat ?? null, reason: reason || '', ...extra };
    if (table.game === 'sh' && !table.achievementRecorded) {
      table.achievementRecorded = true;
      for (const p of table.players) {
        if (p.isBot || !p.ws?.user) continue;
        try {
          const { user, newlyUnlocked } = recordCardGameResult(p.ws.user, {
            game: 'showhand',
            won: winnerSeat != null && winnerSeat === p.seat
          });
          p.ws.user = user;
          send(p.ws, { t: 'profile', user: publicUser(user), newlyUnlocked });
        } catch {}
      }
    }
    pushLog(table, reason ? `本局结束：${reason}` : '本局结束');
    sendState(table);
    broadcastTables(table.game, table.hallId);
    clearTimeout(table.endTimer);
    table.endTimer = setTimeout(() => {
      table.endTimer = null;
      if (table.phase !== 'ended') return;
      resetLobby(table);
      sendState(table);
      broadcastTables(table.game, table.hallId);
    }, endReset);
    table.endTimer.unref?.();
  }

  /* ---------------- 回合定时 / 电脑行动 ---------------- */
  function scheduleTurn(table) {
    clearTimeout(table.turnTimer); table.turnTimer = null;
    clearTimeout(table.botTimer); table.botTimer = null;
    if (table.phase !== 'playing') { table.deadline = null; return; }
    table.turnMs = turnMsFor(table);
    table.deadline = Date.now() + table.turnMs;
    const seat = table.game === 'sh' ? table.sh.turn : table.turn;
    if (seat == null) return;
    const p = playerAt(table, seat);
    if (!p) return;
    const tick = () => {
      if (table.phase !== 'playing') return;
      const cur = table.game === 'sh' ? table.sh.turn : table.turn;
      if (cur !== seat) return;
      autoAct(table, seat, !!p.isBot);
    };
    if (p.isBot) {
      table.botTimer = setTimeout(() => { table.botTimer = null; tick(); }, botDelay);
    }
    table.turnTimer = setTimeout(() => { table.turnTimer = null; tick(); }, table.turnMs + 400);
    table.turnTimer.unref?.();
    if (table.botTimer) table.botTimer.unref?.();
  }

  function afterTurn(table) {
    sendState(table);
    scheduleTurn(table);
  }

  function autoAct(table, seat, isBot) {
    if (table.phase !== 'playing') return;
    // 只有真人读秒超时才会带“（超时）”标记；电脑/机器人是正常自动应招
    const timedOut = !isBot;
    const p = playerAt(table, seat);
    const lv = p?.level || 10;
    const key = table.game;
    if (key === 'xq') {
      const mv = xqPickMove(table.gameState.board, seat, lv);
      if (mv) applyXqMove(table, seat, mv.from, mv.to, timedOut, isBot);
      else endGame(table, 1 - seat, '无子可动');
    } else if (key === 'gm') {
      const mv = gmPickMove(table.gameState.board, seat, lv);
      if (mv) applyGmMove(table, seat, mv.x, mv.y, timedOut, isBot);
      else endGame(table, 1 - seat, '棋盘已满和棋', { draw: true });
    } else if (key === 'go') {
      const mv = goPickMove(table.gameState.board, seat + 1, table.gameState.ko, lv);
      if (mv) applyGoMove(table, seat, mv.x, mv.y, timedOut, isBot);
      else applyGoPass(table, seat, timedOut, isBot);
    } else if (key === 'sh') {
      const g = table.sh;
      let act = shPickAction(g, seat, lv);
      const info = shActions(g, seat);
      if (!act || !info.actions.includes(act.action)) {
        if (info.actions.includes('check')) act = { action: 'check' };
        else if (info.actions.includes('call')) act = { action: 'call' };
        else act = { action: 'fold' };
      }
      // 电脑选出的加注额可能不合法（如筹码不足），逐级回退保证不会卡死回合
      if (!applyShAction(table, seat, act, timedOut, isBot)) {
        const fallback = info.actions.includes('check')
          ? { action: 'check' }
          : info.actions.includes('call') ? { action: 'call' } : { action: 'fold' };
        if (!applyShAction(table, seat, fallback, timedOut, isBot)) endGame(table, 1 - seat, '操作无效');
      }
    }
  }

  /* ---------------- 各游戏走子 ---------------- */
  function applyXqMove(table, seat, from, to, auto = false, isBot = false) {
    if (table.phase !== 'playing' || table.turn !== seat) return false;
    const g = table.gameState;
    from = Number(from); to = Number(to);
    if (!Number.isInteger(from) || !Number.isInteger(to)) return false;
    const legal = xqLegalMovesForSeat(g.board, seat).some((m) => m.from === from && m.to === to);
    if (!legal) return false;
    const piece = g.board[from];
    const { board, captured } = xqApplyMove(g.board, from, to);
    g.board = board;
    g.lastMove = { from, to, seat, piece };
    const p = playerAt(table, seat);
    const xf = from % XQ_COLS, yf = Math.floor(from / XQ_COLS), xt = to % XQ_COLS, yt = Math.floor(to / XQ_COLS);
    const capTxt = captured && captured !== '.' ? ` 吃${xqPieceChar(captured)}` : '';
    pushLog(table, `${p?.name || ''}${auto ? '（超时）' : ''} ${xqPieceChar(piece)} ${xf + 1},${yf + 1}→${xt + 1},${yt + 1}${capTxt}`);
    const winner = xqWinnerAfterMove(board, 1 - seat);
    if (winner != null) {
      endGame(table, winner, xqInCheck(board, 1 - seat) ? '将死' : '困毙');
      return true;
    }
    table.turn = 1 - seat;
    afterTurn(table);
    return true;
  }

  function applyGmMove(table, seat, x, y, auto = false) {
    if (table.phase !== 'playing' || table.turn !== seat) return false;
    const g = table.gameState;
    x = Number(x); y = Number(y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= GM_SIZE || y < 0 || y >= GM_SIZE) return false;
    const idx = gmIndex(x, y);
    if (g.board[idx] !== 0) return false;
    g.board[idx] = seat + 1;
    g.lastMove = { x, y, seat };
    const p = playerAt(table, seat);
    pushLog(table, `${p?.name || ''}${auto ? '（超时）' : ''} 落子 ${x + 1},${y + 1}`);
    const line = gmFindWin(g.board, x, y, seat);
    if (line) {
      g.winLine = line;
      endGame(table, seat, '五子连珠');
      return true;
    }
    if (!g.board.some((v) => v === 0)) {
      endGame(table, null, '棋盘已满和棋', { draw: true });
      return true;
    }
    table.turn = 1 - seat;
    afterTurn(table);
    return true;
  }

  function applyGoMove(table, seat, x, y, auto = false) {
    if (table.phase !== 'playing' || table.turn !== seat) return false;
    const g = table.gameState;
    x = Number(x); y = Number(y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= 9 || y < 0 || y >= 9) return false;
    const idx = y * 9 + x;
    const res = goTryMove(g.board, idx, seat + 1, g.ko);
    if (!res.ok) return false;
    g.board = res.board;
    g.ko = res.ko;
    g.passes = 0;
    g.captures[seat] += res.captured.length;
    g.lastMove = { x, y, seat, captured: res.captured, auto: !!auto };
    const p = playerAt(table, seat);
    pushLog(table, `${p?.name || ''}${auto ? '（超时）' : ''} 落子 ${String.fromCharCode(65 + x)}${9 - y}${res.captured.length ? ` 提${res.captured.length}子` : ''}`);
    table.turn = 1 - seat;
    afterTurn(table);
    return true;
  }

  function applyGoPass(table, seat, auto = false) {
    if (table.phase !== 'playing' || table.turn !== seat) return false;
    const g = table.gameState;
    g.passes += 1;
    g.ko = null;
    g.lastMove = { pass: true, seat };
    const p = playerAt(table, seat);
    pushLog(table, `${p?.name || ''}${auto ? '（超时）' : ''} 停一手（Pass）`);
    if (g.passes >= 2) {
      const sc = goScore(g.board);
      g.score = sc;
      endGame(table, sc.winnerSeat, `双过数子 黑 ${sc.blackScore} : 白 ${sc.whiteScore}（含贴目 ${sc.komi}）`, { score: sc });
      return true;
    }
    table.turn = 1 - seat;
    afterTurn(table);
    return true;
  }

  /* ---------------- 梭哈 ---------------- */
  function normalizeSh(g) {
    const min = Math.min(g.committed[0], g.committed[1]);
    for (let s = 0; s < 2; s++) {
      const ex = g.committed[s] - min;
      if (ex > 0) {
        g.stacks[s] += ex;
        g.committed[s] = min;
        g.pot -= ex;
      }
    }
  }
  function shCommit(g, seat, amount) {
    const amt = Math.max(0, Math.min(Math.floor(amount), g.stacks[seat]));
    g.stacks[seat] -= amt;
    g.committed[seat] += amt;
    g.pot += amt;
    return amt;
  }
  function shDealTo(g, street) {
    while (g.cards[0].length < street && g.deck.length >= 2) {
      g.cards[0].push(g.deck.pop());
      g.cards[1].push(g.deck.pop());
    }
    g.street = g.cards[0].length;
  }
  function shResetStreetBet(g) {
    g.committed = [0, 0];
    g.currentBet = 0;
    g.raiseCount = 0;
    g.lastCheck = false;
    g.firstSeat = shFirstSeat(g);
    g.turn = g.firstSeat;
  }
  function shShowdown(table) {
    const g = table.sh;
    normalizeSh(g);
    shDealTo(g, 5);
    const e0 = shEvaluate(g.cards[0]);
    const e1 = shEvaluate(g.cards[1]);
    const cmp = shCompare(e0, e1);
    const names = [e0.name, e1.name];
    g.finished = true;
    g.revealed = true;
    let winnerSeat = null;
    if (cmp === 0) {
      g.tie = true;
      const half = Math.floor(g.pot / 2);
      g.stacks[0] += half;
      g.stacks[1] += g.pot - half;
      g.winnerSeat = null;
      g.reason = `平局（${e0.name} 对 ${e1.name}），平分底池`;
    } else {
      g.tie = false;
      winnerSeat = cmp > 0 ? 0 : 1;
      g.stacks[winnerSeat] += g.pot;
      g.winnerSeat = winnerSeat;
      g.reason = `${playerAt(table, winnerSeat)?.name || ''} 以 ${names[winnerSeat]} 胜过 ${names[1 - winnerSeat]}`;
    }
    g.pot = 0;
    table.sh = g;
    endGame(table, winnerSeat, g.reason, { tie: g.tie, handNames: names, stacks: g.stacks.slice(), revealed: true });
  }
  function shAllInLocked(g) {
    return g.stacks[0] <= 0 || g.stacks[1] <= 0;
  }
  function shRunOut(table) {
    const g = table.sh;
    normalizeSh(g);
    while (g.street < 5) {
      shDealTo(g, g.street + 1);
      pushLog(table, `全下后发${shStreetLabel(g.street)}`);
    }
    shShowdown(table);
  }
  function shFinishStreet(table) {
    const g = table.sh;
    normalizeSh(g);
    if (g.street >= 5) {
      shShowdown(table);
      return;
    }
    if (shAllInLocked(g)) {
      shRunOut(table);
      return;
    }
    shDealTo(g, g.street + 1);
    shResetStreetBet(g);
    const first = playerAt(table, g.turn);
    g.lastAction = `发${shStreetLabel(g.street)}`;
    g.lastActionSeat = null;
    pushLog(table, `发${shStreetLabel(g.street)}，${first?.name || ''} 先说话`);
    afterTurn(table);
  }
  function applyShAction(table, seat, act, auto = false, isBot = false) {
    if (table.phase !== 'playing' || !table.sh || table.sh.turn !== seat || table.sh.finished) return false;
    const g = table.sh;
    const action = String(act?.action || '');
    const info = shActions(g, seat);
    if (!info.actions.includes(action)) return false;
    const p = playerAt(table, seat);
    const pname = `${p?.name || ''}${auto ? '（超时）' : ''}`;
    g.lastActionSeat = seat;
    if (action === 'check') {
      if (info.rawCall > 0) return false;
      g.lastAction = '过牌';
      pushLog(table, `${pname} 过牌`);
      if (g.lastCheck || g.stacks[1 - seat] <= 0) { shFinishStreet(table); return true; }
      g.lastCheck = true;
      g.turn = 1 - seat;
      afterTurn(table);
      return true;
    }
    if (action === 'call') {
      if (info.rawCall <= 0) return false;
      const amt = shCommit(g, seat, info.rawCall);
      g.lastAction = `跟注 ${amt}`;
      pushLog(table, `${pname} 跟注 ${amt}`);
      g.lastCheck = false;
      shFinishStreet(table);
      return true;
    }
    if (action === 'fold') {
      if (info.rawCall <= 0) return false;
      g.lastAction = '弃牌';
      pushLog(table, `${pname} 弃牌`);
      normalizeSh(g);
      g.finished = true;
      const winner = 1 - seat;
      g.stacks[winner] += g.pot;
      g.pot = 0;
      g.winnerSeat = winner;
      g.reason = `${pname} 弃牌，${playerAt(table, winner)?.name || ''} 赢得底池`;
      endGame(table, winner, g.reason, { stacks: g.stacks.slice(), handNames: null, tie: false });
      return true;
    }
    if (action === 'raise') {
      const raiseBy = Math.floor(Number(act?.amount) || 0);
      const need = info.toCall + raiseBy;
      if (raiseBy < SH_MIN_RAISE || need > g.stacks[seat] || g.raiseCount >= SH_MAX_RAISES) return false;
      shCommit(g, seat, need);
      g.currentBet = g.committed[seat];
      g.raiseCount += 1;
      g.lastCheck = false;
      const verb = info.rawCall > 0 ? '加注到' : '下注';
      g.lastAction = info.rawCall > 0 ? `加注到 ${g.currentBet}` : `下注 ${raiseBy}`;
      pushLog(table, `${pname} ${verb} ${info.rawCall > 0 ? g.currentBet : raiseBy}`);
      g.turn = 1 - seat;
      if (g.stacks[1 - seat] <= 0) {
        shFinishStreet(table);
        return true;
      }
      afterTurn(table);
      return true;
    }
    if (action === 'allin') {
      const amount = g.stacks[seat];
      if (amount <= 0) return false;
      const beforeBet = g.currentBet;
      shCommit(g, seat, amount);
      const wasCall = g.committed[seat] <= beforeBet;
      if (!wasCall) {
        g.currentBet = g.committed[seat];
        g.raiseCount += 1;
      }
      g.lastCheck = false;
      g.lastAction = `梭哈（全下 ${amount}）`;
      pushLog(table, `${pname} 梭哈！全下 ${amount}`);
      if (wasCall) { shFinishStreet(table); return true; }
      g.turn = 1 - seat;
      if (g.stacks[1 - seat] <= 0) {
        shFinishStreet(table);
        return true;
      }
      afterTurn(table);
      return true;
    }
    return false;
  }

  /* ---------------- 开始一局 ---------------- */
  function startGame(table) {
    if (table.phase !== 'lobby') return;
    if (table.players.length !== SEAT_COUNT) return;
    clearTimers(table);
    table.phase = 'playing';
    table.turn = 0;
    table.result = null;
    table.achievementRecorded = false;
    table.logs = [];
    table.gameNo += 1;
    table.deadline = Date.now() + turnMsFor(table);
    const key = table.game;
    if (key === 'xq') {
      table.sh = null;
      table.gameState = { board: xqInitialBoard(), lastMove: null };
      pushLog(table, '对局开始：红方先手');
    } else if (key === 'gm') {
      table.sh = null;
      table.gameState = { board: gmNewBoard(), lastMove: null, winLine: null, draw: false };
      pushLog(table, '对局开始：黑方先手');
    } else if (key === 'go') {
      table.sh = null;
      table.gameState = { board: goNewBoard(), lastMove: null, ko: null, passes: 0, captures: [0, 0], score: null };
      pushLog(table, '对局开始：9 路围棋，黑方先手，白贴 6.5 目');
    } else if (key === 'sh') {
      table.gameState = null;
      const deck = shNewDeck();
      table.sh = {
        deck,
        cards: [[], []],
        stacks: [950, 950],
        committed: [0, 0],
        pot: 100,
        currentBet: 0,
        street: 0,
        turn: 0,
        firstSeat: 0,
        raiseCount: 0,
        lastCheck: false,
        lastAction: '底注 50',
        lastActionSeat: null,
        finished: false,
        revealed: false,
        winnerSeat: null,
        tie: false,
        reason: ''
      };
      shDealTo(table.sh, 2);
      shResetStreetBet(table.sh);
      const first = playerAt(table, table.sh.turn);
      pushLog(table, `对局开始：双方各下底注 50，先发一暗一明，${first?.name || ''} 先说话`);
    }
    sendState(table);
    broadcastTables(key, table.hallId);
    scheduleTurn(table);
  }

  function checkStart(table) {
    if (table.phase !== 'lobby') return;
    if (table.players.length !== SEAT_COUNT) return;
    if (table.players.every((p) => p.ready)) startGame(table);
    else { sendState(table); broadcastTables(table.game, table.hallId); }
  }

  /* ---------------- 消息处理 ---------------- */
  function handleList(ws, key, msg) {
    let hall = Number(msg.hall) || 1;
    if (hall < 1 || hall > HALL_COUNT) hall = 1;
    ws.meta.extraWatchGame = key;
    ws.meta.extraWatchHall = hall;
    send(ws, {
      t: key + 'Tables', game: key, hall,
      online: onlineFor(key, hall),
      tables: hallTables(key, hall)
    });
  }

  function handleSit(ws, key, msg) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录后进入游戏室' });
      return;
    }
    const table = byId.get(Number(msg.tableId));
    if (!table || table.game !== key) { send(ws, { t: 'error', message: '牌桌不存在' }); return; }
    const seat = Number(msg.seat);
    if (!Number.isInteger(seat) || seat < 0 || seat > 1) { send(ws, { t: 'error', message: '请选择有效座位' }); return; }
    ws.meta.extraWatchGame = key;
    ws.meta.extraWatchHall = table.hallId;
    const prev = tableOfWs(ws);
    if (prev) {
      const prevP = playerByWs(prev, ws);
      if (prev === table && prevP && prevP.seat === seat) { send(ws, snapshot(table, seat)); return; }
    }
    if (table.phase !== 'lobby') { send(ws, { t: 'error', message: '这张牌桌正在对局中，请选择其他牌桌' }); return; }
    if (playerAt(table, seat)) { send(ws, { t: 'error', message: '这个位子已经有人了' }); return; }
    if (prev) {
      if (prev.phase !== 'lobby' && prev.phase !== 'ended') {
        send(ws, { t: 'error', message: '你正在对局中，请先离开牌桌' });
        return;
      }
      detachFromTable(ws, { silent: true });
    }
    // 清理无主电脑后补人
    if (!table.players.some((p) => !p.isBot)) table.players = [];
    const p = makeHuman(ws, seat);
    table.players.push(p);
    ws.meta.extraTableId = table.id;
    ws.meta.extraGame = key;
    ws.meta.id = p.id;
    send(ws, snapshot(table, seat));
    broadcastTables(key, table.hallId);
  }

  function handleLeave(ws, key) {
    const table = tableOfWs(ws);
    if (table && table.game === key) detachFromTable(ws);
    else { clearWsTable(ws); send(ws, { t: key + 'Left' }); }
  }

  function handleReady(ws, key, msg) {
    const table = tableOfWs(ws);
    if (!table || table.game !== key) return;
    const p = playerByWs(table, ws);
    if (!p) return;
    if (table.phase === 'playing') return;
    if (table.phase === 'ended') {
      resetLobby(table);
      // 保持玩家已就绪状态由本次 Ready 重新设置
    }
    if (typeof msg.on === 'boolean') p.ready = msg.on;
    else p.ready = !p.ready;
    sendState(table);
    broadcastTables(key, table.hallId);
    if (table.phase === 'lobby') checkStart(table);
  }

  function handleFillBots(ws, key) {
    const table = tableOfWs(ws);
    if (!table || table.game !== key) return;
    if (table.phase !== 'lobby') return;
    if (!table.players.some((p) => !p.isBot)) return;
    if (table.players.some((p) => p.isBot)) { sendState(table); return; }
    for (let s = 0; s < SEAT_COUNT; s++) {
      if (!playerAt(table, s)) table.players.push(makeBot(table, s));
    }
    sendState(table);
    broadcastTables(key, table.hallId);
    checkStart(table);
  }

  function handleMove(ws, key, msg) {
    const table = tableOfWs(ws);
    if (!table || table.game !== key) return;
    const p = playerByWs(table, ws);
    if (!p) return;
    if (table.phase !== 'playing') return;
    if (key === 'xq') {
      if (applyXqMove(table, p.seat, msg.from, msg.to, false)) return;
    } else if (key === 'gm') {
      if (applyGmMove(table, p.seat, msg.x, msg.y, false)) return;
    } else if (key === 'go') {
      if (msg.pass === true) { if (applyGoPass(table, p.seat, false)) return; }
      else if (applyGoMove(table, p.seat, msg.x, msg.y, false)) return;
    }
    // 走子无效时回发状态让前端恢复
    send(ws, snapshot(table, p.seat));
  }

  function handlePass(ws, key) {
    if (key !== 'go') return;
    const table = tableOfWs(ws);
    if (!table || table.game !== key) return;
    const p = playerByWs(table, ws);
    if (!p || table.phase !== 'playing') return;
    if (!applyGoPass(table, p.seat, false)) send(ws, snapshot(table, p.seat));
  }

  function handleAction(ws, key, msg) {
    if (key !== 'sh') return;
    const table = tableOfWs(ws);
    if (!table || table.game !== key) return;
    const p = playerByWs(table, ws);
    if (!p || table.phase !== 'playing') return;
    if (!applyShAction(table, p.seat, { action: msg.action, amount: msg.amount }, false)) {
      send(ws, snapshot(table, p.seat));
    }
  }

  function quickVoice(ws, id) {
    if (typeof id !== 'string') return;
    const table = tableOfWs(ws);
    if (!table || table.game !== 'sh') return;
    const p = playerByWs(table, ws);
    if (!p) return;
    const character = normalizeCharacter(p.character || p.ws?.user?.character || p.ws?.meta?.character || DEFAULT_CHARACTER);
    const text = characterLine(character, id);
    if (!text) return;
    const now = Date.now();
    if (p.lastVoiceAt && now - p.lastVoiceAt < 1200) return;
    p.lastVoiceAt = now;
    const out = { t: 'shVoice', seat: p.seat, name: p.name, id, text, character };
    for (const other of table.players) {
      if (other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      send(other.ws, out);
    }
  }

  function relayAudio(ws, raw) {
    const table = tableOfWs(ws);
    const p = table ? playerByWs(table, ws) : null;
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
    const table = tableOfWs(ws);
    const p = table ? playerByWs(table, ws) : null;
    if (!p) return;
    for (const other of table.players) {
      if (other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      send(other.ws, { t: 'rtcState', seat: p.seat, on: !!on });
    }
  }

  function relayRtc(ws, data) {
    if (!data || typeof data !== 'object') return;
    const table = tableOfWs(ws);
    const p = table ? playerByWs(table, ws) : null;
    if (!p) return;
    const target = table.players.find((x) => !x.isBot && x.seat === Number(data.to));
    if (!target || !target.ws || target.ws.readyState !== 1) return;
    const out = { t: 'rtc', from: p.seat, data: { type: data.type } };
    if (data.sdp) out.data.sdp = data.sdp;
    if (data.candidate) out.data.candidate = data.candidate;
    try { target.ws.send(JSON.stringify(out)); } catch {}
  }

  function handleMessage(ws, msg) {
    if (!msg || typeof msg.t !== 'string') return false;
    if (msg.t === 'shVoice') { quickVoice(ws, msg.id); return true; }
    const m = /^(xq|gm|go|sh)(List|Sit|Leave|Ready|FillBots|Move|Pass|Action)$/.exec(msg.t);
    if (!m) return false;
    const key = m[1], act = m[2];
    if (act === 'List') handleList(ws, key, msg);
    else if (act === 'Sit') handleSit(ws, key, msg);
    else if (act === 'Leave') handleLeave(ws, key);
    else if (act === 'Ready') handleReady(ws, key, msg);
    else if (act === 'FillBots') handleFillBots(ws, key);
    else if (act === 'Move') handleMove(ws, key, msg);
    else if (act === 'Pass') handlePass(ws, key);
    else if (act === 'Action') handleAction(ws, key, msg);
    return true;
  }

  function onClose(ws) {
    const table = tableOfWs(ws);
    if (!table) return;
    clearWsTable(ws);
    const p = playerByWs(table, ws);
    if (!p) return;
    if (table.phase === 'playing') {
      p.ws = null;
      p.connected = false;
      const winner = 1 - p.seat;
      endGame(table, winner, `${p.name} 掉线，对方获胜`);
    } else {
      table.players = table.players.filter((x) => x !== p);
      if (!table.players.some((x) => !x.isBot)) table.players = [];
      if (table.phase === 'ended') clearTimers(table);
      sendState(table);
      broadcastTables(table.game, table.hallId);
    }
  }

  function onConnect() {}

  function onLogout(ws) {
    const table = tableOfWs(ws);
    if (table) detachFromTable(ws, { silent: true });
    ws.meta.extraWatchGame = null;
    ws.meta.extraWatchHall = null;
  }

  function close() {
    for (const key of KEYS) {
      for (const table of tablesByKey[key]) clearTimers(table);
    }
  }

  return {
    handleMessage,
    relayAudio,
    relayRtcState,
    relayRtc,
    onClose,
    onConnect,
    onLogout,
    close,
    get tableCount() { return KEYS.length * HALL_COUNT * TABLE_COUNT; },
    games: GAMES
  };
}
