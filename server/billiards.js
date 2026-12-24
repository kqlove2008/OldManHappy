import { botProfileFor } from './bot-profile.js';
// 台球室：6 个大厅 × 4 张台球桌 × 2 个座位（简化中式八球）。
// 服务端权威物理结算，客户端用同一套共享物理做击球动画。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';
import {
  BL,
  ballGroup,
  rackBalls,
  simulateShot,
  respotCue,
  respotEight,
  cloneBalls
} from '../public/shared/billiards-physics.js';

const HALL_COUNT = 6;
const TABLE_COUNT = 4;
const SEAT_COUNT = 2;
const TURN_MS = 45000;
const BOT_DELAY_MS = 950;
const END_RESET_MS = 8000;
const BOT_NAMES = ['球友·老周', '球友·阿宁', '球友·大勇', '球友·小梅'];
const BOT_AVATARS = ['boy_sunny', 'girl_pink', 'boy_beanie', 'girl_arts', 'boy_chill', 'girl_punk', 'boy_uncle'];
const GROUP_NAME = ['实色（1-7）', '花色（9-15）'];

function remainingFor(balls, group) {
  if (group == null) return 7;
  let n = 0;
  for (const b of balls || []) if (b.active && ballGroup(b.id) === group) n++;
  return n;
}

export function createBilliardsHub({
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
        balls: null,
        groups: [null, null],
        turn: 0,
        shotSeq: 0,
        shotCount: 0,
        winnerSeat: null,
        lastShot: null,
        ballInHand: false,
        deadline: null,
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
        t: 'blTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    }
  }

  function stateFor(table, ws) {
    const me = playerOf(table, ws);
    return {
      t: 'blState',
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
          group: table.groups[p.seat],
          remaining: table.balls ? remainingFor(table.balls, table.groups[p.seat]) : 7
        })),
      balls: table.balls ? cloneBalls(table.balls) : null,
      groups: table.groups.slice(),
      turn: table.turn,
      shotSeq: table.shotSeq,
      shotCount: table.shotCount,
      winnerSeat: table.winnerSeat,
      ballInHand: !!table.ballInHand,
      lastShot: table.lastShot ? { ...table.lastShot, shot: { ...table.lastShot.shot } } : null,
      deadline: table.deadline || null
    };
  }

  function broadcastState(table) {
    for (const p of table.players) {
      if (p.isBot || !p.ws || p.ws.readyState !== 1) continue;
      send(p.ws, stateFor(table, p.ws));
    }
  }

  function findTableByWs(ws) {
    if (ws.meta.blTableId == null) return null;
    const table = tables.find((t) => t.id === ws.meta.blTableId);
    if (!table) {
      ws.meta.blTableId = null;
      ws.meta.blSeat = null;
      return null;
    }
    return table;
  }

  function playerOf(table, ws) {
    return table ? table.players.find((p) => !p.isBot && p.ws === ws) : null;
  }

  function clearWsSeat(ws) {
    ws.meta.blTableId = null;
    ws.meta.blSeat = null;
  }

  function isAutoPlayer(p) {
    return !p || p.isBot || p.auto || p.connected === false || !p.ws || p.ws.readyState !== 1;
  }

  /* ---------------- 电脑 AI ---------------- */
  function chooseBotShot(table, seat) {
    const balls = table.balls || [];
    const cue = balls.find((b) => b.id === 0);
    if (!cue || !cue.active) return { angle: 0, power: 0.5 };
    if (table.shotCount === 0) {
      const apex = balls.find((b) => b.active && b.id === 1);
      const angle = apex ? Math.atan2(apex.y - cue.y, apex.x - cue.x) : 0;
      return { angle: angle + (Math.random() - 0.5) * 0.008, power: 1 };
    }
    const group = table.groups[seat];
    let targets;
    if (group == null) targets = balls.filter((b) => b.active && b.id !== 0 && b.id !== 8);
    else {
      targets = balls.filter((b) => b.active && ballGroup(b.id) === group);
      if (!targets.length) targets = balls.filter((b) => b.active && b.id === 8);
    }
    if (!targets.length) return { angle: Math.random() * Math.PI * 2, power: 0.45 };
    const R = BL.R;
    const segBlocked = (from, to, ignoreIds) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) return true;
      for (const b of balls) {
        if (!b.active || b.id === 0 || ignoreIds.includes(b.id)) continue;
        let t = ((b.x - from.x) * dx + (b.y - from.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = from.x + dx * t;
        const py = from.y + dy * t;
        const d = Math.hypot(b.x - px, b.y - py);
        const thresh = t < 0.06 || t > 0.94 ? R * 1.72 : R * 1.86;
        if (d < thresh) return true;
      }
      return false;
    };
    let best = null;
    let bestScore = -Infinity;
    for (const b of targets) {
      for (const [px, py] of BL.POCKETS) {
        const pdx = px - b.x;
        const pdy = py - b.y;
        const pd = Math.hypot(pdx, pdy);
        if (pd < 1.5) continue;
        const ux = pdx / pd;
        const uy = pdy / pd;
        const gx = b.x - ux * 2 * R;
        const gy = b.y - uy * 2 * R;
        const cdx = gx - cue.x;
        const cdy = gy - cue.y;
        const cd = Math.hypot(cdx, cdy);
        if (cd < 1) continue;
        const cux = cdx / cd;
        const cuy = cdy / cd;
        const cut = cux * ux + cuy * uy;
        if (cut < 0.3) continue;
        if (gx < R * 0.8 || gx > BL.W - R * 0.8 || gy < R * 0.8 || gy > BL.H - R * 0.8) continue;
        if (segBlocked({ x: cue.x, y: cue.y }, { x: gx, y: gy }, [b.id])) continue;
        if (segBlocked({ x: b.x, y: b.y }, { x: px, y: py }, [b.id])) continue;
        let score = 130 - cd * 0.5 - pd * 0.7 + cut * 95;
        if (b.id === 8) score -= 8;
        score += Math.random() * 6;
        if (score > bestScore) {
          bestScore = score;
          best = { gx, gy, cd, pd, cut };
        }
      }
    }
    if (best) {
      let angle = Math.atan2(best.gy - cue.y, best.gx - cue.x);
      angle += (Math.random() - 0.5) * 0.02;
      // ?????????????????????????????????/??
      const needV = Math.sqrt(2 * 38 * Math.max(4, best.cd + best.pd * 1.12)) / Math.max(0.45, best.cut) + 26;
      const power = Math.max(0.2, Math.min(0.8, (needV / 320 - 0.12) / 0.88));
      return { angle, power };
    }
    let near = targets[0];
    let nd = Infinity;
    for (const b of targets) {
      const d = Math.hypot(b.x - cue.x, b.y - cue.y);
      if (d < nd) {
        nd = d;
        near = b;
      }
    }
    const angle = Math.atan2(near.y - cue.y, near.x - cue.x) + (Math.random() - 0.5) * 0.035;
    const needV = Math.sqrt(2 * 38 * Math.max(6, nd + 6)) + 26;
    return { angle, power: Math.max(0.18, Math.min(0.55, (needV / 320 - 0.12) / 0.88)) };
  }

  function scheduleTurn(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    if (table.phase !== 'playing' || !table.balls) return;
    const p = table.players.find((x) => x.seat === table.turn);
    if (!p) return;
    const auto = isAutoPlayer(p);
    const delay = auto ? botDelay : humanTurnMs;
    table.deadline = auto ? null : Date.now() + delay;
    table.turnTimer = setTimeout(() => {
      table.turnTimer = null;
      if (table.phase !== 'playing') return;
      const cur = table.players.find((x) => x.seat === table.turn);
      if (!cur) return;
      // 托管/超时：由 AI 代打一杆
      const shot = chooseBotShot(table, cur.seat);
      doShot(table, cur.seat, shot);
    }, delay);
    table.turnTimer.unref?.();
  }

  /* ---------------- 规则结算 ---------------- */
  function doShot(table, seat, rawShot) {
    if (table.phase !== 'playing' || !table.balls) return false;
    if (table.turn !== seat) return false;
    const angle = Number.isFinite(rawShot && rawShot.angle) ? rawShot.angle : 0;
    const power = Math.max(0.05, Math.min(1, Number(rawShot && rawShot.power) || 0.5));
    const shot = { angle, power };
    // 犯规（白球落袋）后的自由球：允许击球前把白球放到台面任意合法空位
    if (table.ballInHand && rawShot) {
      const cx = Number(rawShot.cueX);
      const cy = Number(rawShot.cueY);
      if (Number.isFinite(cx) && Number.isFinite(cy)) {
        const R = BL.R;
        const inBounds = cx >= R + 0.2 && cx <= BL.W - R - 0.2 && cy >= R + 0.2 && cy <= BL.H - R - 0.2;
        const free = table.balls.every(
          (b) => b.id === 0 || !b.active || Math.hypot(b.x - cx, b.y - cy) >= 2 * R + 0.1
        );
        if (inBounds && free) {
          table.balls = table.balls.map((b) => (b.id === 0 ? { ...b, x: cx, y: cy, active: true } : b));
        }
      }
    }
    table.ballInHand = false;
    const sim = simulateShot(table.balls, shot, { recordFrames: false });
    const shooter = seat;
    const opp = 1 - seat;
    const preGroup = table.groups[shooter];
    const preOnEight = preGroup != null && remainingFor(table.balls, preGroup) === 0;
    const isBreak = table.shotCount === 0;
    const potted = sim.potted.slice();
    const cuePotted = potted.includes(0);
    const eightPotted = potted.includes(8);
    const objPotted = potted.filter((id) => id !== 0 && id !== 8);
    const firstContact = sim.firstContact;

    let foul = false;
    const reasons = [];
    const notes = [];
    if (firstContact == null) {
      foul = true;
      reasons.push('空杆，白球没有碰到任何球');
    } else if (preGroup == null) {
      if (firstContact === 8) {
        foul = true;
        reasons.push('开放局不能先碰 8 号球');
      }
    } else if (preOnEight) {
      if (firstContact !== 8) {
        foul = true;
        reasons.push('该打 8 号球了，必须先碰 8 号');
      }
    } else if (ballGroup(firstContact) !== preGroup) {
      foul = true;
      reasons.push('先碰到了对方的球');
    }
    if (cuePotted) {
      foul = true;
      reasons.push('白球落袋');
    }

    let nextBalls = cloneBalls(sim.balls);
    // 开球时 8 号球落袋：重新摆回置球点，不判负
    if (eightPotted && isBreak) {
      nextBalls = respotEight(nextBalls);
      notes.push('开球 8 号落袋，重新摆回');
    }
    if (cuePotted) nextBalls = respotCue(nextBalls);

    // 开放局：合法打进第一颗目标球后确定双方球组
    let assignedNow = false;
    if (preGroup == null && !foul && objPotted.length && !(eightPotted && !isBreak)) {
      const g = ballGroup(objPotted[0]);
      if (g === 0 || g === 1) {
        table.groups[shooter] = g;
        table.groups[opp] = 1 - g;
        assignedNow = true;
        notes.push(`选定${GROUP_NAME[g]}`);
      }
    }

    // 8 号球胜负判定
    let winner = null;
    if (eightPotted && !isBreak) {
      if (preOnEight && !foul) winner = shooter;
      else winner = opp;
    }

    if (objPotted.length) notes.unshift(`打进 ${objPotted.map((n) => `${n} 号`).join('、')}`);
    if (foul && reasons.length) notes.unshift(`犯规：${reasons[0]}`);

    let nextTurn = shooter;
    if (winner != null) {
      notes.push(winner === shooter ? '打进 8 号球，获胜！' : '提前/犯规打进 8 号球，判负');
    } else if (foul) {
      nextTurn = opp;
    } else {
      const groupNow = table.groups[shooter];
      const pottedOwn =
        assignedNow || (groupNow != null && objPotted.some((id) => ballGroup(id) === groupNow));
      if (!pottedOwn) nextTurn = opp;
    }

    if (!notes.length) {
      notes.push(isBreak ? '开球' : nextTurn === shooter ? '继续击球' : '未进球，换人击球');
    }

    table.balls = nextBalls;
    table.shotCount++;
    table.shotSeq++;
    table.lastShot = {
      seq: table.shotSeq,
      shooter,
      shot,
      potted,
      firstContact,
      foul,
      message: notes.join('，')
    };

    if (winner != null) {
      table.lastShot.winnerSeat = winner;
      endGame(table, winner);
      return true;
    }
    table.turn = nextTurn;
    table.ballInHand = !!cuePotted;
    scheduleTurn(table);
    broadcastState(table);
    broadcastTables();
    return true;
  }

  function endGame(table, winnerSeat) {
    clearTimers(table);
    table.phase = 'ended';
    table.winnerSeat = winnerSeat;
    table.ballInHand = false;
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

  function startGame(table) {
    clearTimers(table);
    if (table.players.length < 2) return false;
    table.balls = rackBalls();
    table.groups = [null, null];
    table.turn = 0;
    table.shotSeq = 0;
    table.shotCount = 0;
    table.winnerSeat = null;
    table.lastShot = null;
    table.ballInHand = false;
    table.deadline = null;
    table.phase = 'playing';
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
    table.balls = null;
    table.groups = [null, null];
    table.turn = 0;
    table.shotSeq = 0;
    table.shotCount = 0;
    table.winnerSeat = null;
    table.lastShot = null;
    table.ballInHand = false;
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
      id: `blb-${table.id}-${seat}-${Math.random().toString(36).slice(2, 6)}`,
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
      table.balls = null;
      table.winnerSeat = null;
      table.lastShot = null;
      table.ballInHand = false;
    }
    if (notify) send(ws, { t: 'blLeft' });
    broadcastState(table);
    if (notify) broadcastTables();
  }

  function addHuman(table, ws, seat) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再进入台球室' });
      return null;
    }
    if (
      ws.meta.roomId != null ||
      ws.meta.chkTableId != null ||
      ws.meta.gzTableId != null ||
      ws.meta.dsTableId != null
    ) {
      send(ws, { t: 'error', message: '请先离开其他棋桌' });
      return null;
    }
    if (!Number.isInteger(seat) || seat < 0 || seat > 1) {
      send(ws, { t: 'error', message: '请选择 1 号位或 2 号位' });
      return null;
    }
    if (table.phase !== 'lobby') {
      send(ws, { t: 'error', message: '这张台球桌正在对局中，请选择其他球桌' });
      return null;
    }
    if (table.players.some((p) => p.seat === seat)) {
      send(ws, { t: 'error', message: '这个位置已经有人了' });
      return null;
    }
    const prev = findTableByWs(ws);
    if (prev) {
      if (prev.phase !== 'lobby') {
        send(ws, { t: 'error', message: '对局进行中，不能更换球桌' });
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
    if (ws.meta.blTableId != null) {
      send(ws, { t: 'error', message: '你已经在其他球桌中' });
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
    ws.meta.blTableId = table.id;
    ws.meta.blSeat = seat;
    broadcastState(table);
    broadcastTables();
    return p;
  }

  function leaveInternal(ws, { notify = true } = {}) {
    const table = findTableByWs(ws);
    if (!table) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'blLeft' });
      return;
    }
    const p = playerOf(table, ws);
    if (!p) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'blLeft' });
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
    if (notify) send(ws, { t: 'blLeft' });
    if (table.phase === 'playing' && table.turn === p.seat) scheduleTurn(table);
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
      case 'blList':
        if (table && p) send(ws, stateFor(table, ws));
        broadcastTables();
        return true;
      case 'blSit': {
        const t = tables.find((x) => x.id === Number(msg.tableId));
        if (!t) {
          send(ws, { t: 'error', message: '球桌不存在' });
          return true;
        }
        if (t.hallId !== (ws.meta.hallId || 1)) {
          send(ws, { t: 'error', message: '这张球桌不在当前大厅' });
          return true;
        }
        addHuman(t, ws, Number(msg.seat));
        return true;
      }
      case 'blLeave':
        leaveInternal(ws, { notify: true });
        return true;
      case 'blReady': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座球桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        p.ready = msg.on === true;
        if (checkStart(table)) return true;
        broadcastState(table);
        broadcastTables();
        return true;
      }
      case 'blFillBots': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座球桌' });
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
      case 'blShot': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座球桌' });
          return true;
        }
        if (table.phase !== 'playing') return true;
        if (table.turn !== p.seat) {
          send(ws, stateFor(table, ws));
          return true;
        }
        const ok = doShot(table, p.seat, { angle: Number(msg.angle), power: Number(msg.power) });
        if (!ok) send(ws, stateFor(table, ws));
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
        t: 'blTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    },
    onClose(ws) {
      if (ws.meta.blTableId != null) leaveInternal(ws, { notify: false });
    },
    onLogout(ws) {
      if (ws.meta.blTableId != null) leaveInternal(ws, { notify: false });
    },
    broadcastTables,
    close() {
      for (const t of tables) clearTimers(t);
    }
  };
}
