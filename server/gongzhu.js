import { botProfileFor } from './bot-profile.js';
// 拱猪厅服务端：6 个大厅 × 4 张拱猪桌 × 4 个座位，支持 2/3/4 人规则、亮牌、对家计分与人机补位。
import { DEFAULT_AVATAR, resolveAvatar } from '../public/shared/avatars.js';
import { DEFAULT_CHARACTER, normalizeCharacter, characterLine } from '../public/shared/characters.js';
import { recordCardGameResult, publicUser } from './users.js';

const HALL_COUNT = 6;
const TABLE_COUNT = 4;
const SEAT_COUNT = 4;
const TURN_MS = 45000;
const REVEAL_MS = 30000;
const BOT_DELAY_MS = 850;
const NEXT_HAND_MS = 5000;
const END_RESET_MS = 8000;

const BOT_NAMES = ['猪友·老赵', '猪友·阿兰', '猪友·大周', '猪友·小吴', '猪友·老钱', '猪友·阿琴'];
const BOT_AVATARS = ['boy_sunny', 'girl_elegant', 'boy_chill', 'girl_pink', 'boy_hipster', 'girl_blue', 'boy_beanie', 'girl_arts', 'boy_uncle', 'girl_punk'];

// 牌 id: 0..51；花色 = id % 4 (♠0 ♥1 ♣2 ♦3)，点数 = 3 + floor(id/4) (3..15, 15=2)
const S3 = 0; // ♠3
const SQ = 36; // ♠Q 猪
const DJ = 35; // ♦J 羊
const C10 = 30; // ♣10 变压器
const HA = 45; // ♥A
const C2 = 50; // ♣2
const D2 = 51; // ♦2（三人局去掉）
const REVEALABLE = [36, 35, 30, 45];
const HEARTS = [];
for (let id = 0; id < 52; id++) if (id % 4 === 1) HEARTS.push(id);

const rankOf = (id) => 3 + Math.floor(id / 4);
const suitOf = (id) => id % 4;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sortHand(cards) {
  return cards.slice().sort((a, b) => suitOf(a) - suitOf(b) || rankOf(b) - rankOf(a));
}

function heartValue(card, n, revealed) {
  const rank = rankOf(card);
  let v;
  if (rank === 14) v = -50;
  else if (rank === 13) v = -40;
  else if (rank === 12) v = -30;
  else if (rank === 11) v = -20;
  else if (rank >= 5 && rank <= 10) v = -10; // 5..10
  else v = n === 2 ? -10 : 0; // 2(rank 15)/3/4
  if (n === 4 && card === HA && revealed && revealed.has(HA)) v *= 2;
  return v;
}

// 单副牌组（3/4 人局即单个玩家手牌）的基础分
function groupBasicScore(taken, n, revealed) {
  let heartsSum = 0;
  let allHearts = true;
  for (const h of HEARTS) {
    if (taken.has(h)) heartsSum += heartValue(h, n, revealed);
    else allHearts = false;
  }
  const hasPig = taken.has(SQ);
  const hasSheep = taken.has(DJ);
  const hasTrans = taken.has(C10);

  let heartsScore = heartsSum;
  if (n !== 2 && allHearts) heartsScore = 200; // 满红

  let pigScore = 0;
  let sheepScore = 0;
  if (hasPig) pigScore = n === 4 && revealed.has(SQ) ? -200 : -100;
  if (hasSheep) sheepScore = n === 4 && revealed.has(DJ) ? 200 : 100;

  let subtotal = heartsScore + pigScore + sheepScore;
  if (hasTrans) subtotal *= n === 4 && revealed.has(C10) ? 4 : 2;
  let score = subtotal;

  if (n !== 2 && allHearts && hasPig && hasSheep && hasTrans) {
    score = 800; // 3/4人：全收800
  }
  return score;
}

function scoreHand(table, game) {
  const n = table.match.n;
  const revealed = game.revealed;
  const basic = [];
  for (let v = 0; v < game.handCount; v++) {
    basic.push(groupBasicScore(new Set(game.captured[v]), n, revealed));
  }

  let handScores;
  let teamBasicScores = null;
  if (n === 2) {
    // 2 人局每人控两副牌：满红 / 全收按玩家两手牌合并判定
    teamBasicScores = [0, 0];
    for (let team = 0; team < 2; team++) {
      const union = new Set();
      for (let v = 0; v < game.handCount; v++) {
        if (game.handSeats[v] !== team) continue;
        for (const c of game.captured[v]) union.add(c);
      }
      let allHearts = true;
      for (const h of HEARTS) {
        if (!union.has(h)) {
          allHearts = false;
          break;
        }
      }
      const hasPig = union.has(SQ);
      const hasSheep = union.has(DJ);
      const hasTrans = union.has(C10);
      if (allHearts && hasPig && hasSheep && hasTrans) {
        teamBasicScores[team] = 1200; // 2人：大全1200
      } else {
        let teamScore = 0;
        for (let v = 0; v < game.handCount; v++) {
          if (game.handSeats[v] === team) teamScore += basic[v];
        }
        if (allHearts) teamScore += 200; // 2人：小全正常计分后 +200
        teamBasicScores[team] = teamScore;
      }
    }
    const delta = teamBasicScores[0] - teamBasicScores[1];
    handScores = [delta, -delta];
  } else {
    handScores = basic.slice(0, n);
  }
  for (let i = 0; i < n; i++) table.match.cumulative[i] += handScores[i];
  return { basic, handScores, teamBasicScores, cumulative: table.match.cumulative.slice() };
}

export function createGongzhuHub({
  allowGuest = false,
  send,
  onlineCount,
  getClients,
  botDelayMs = BOT_DELAY_MS,
  turnMs = TURN_MS,
  revealMs = REVEAL_MS,
  nextHandMs = NEXT_HAND_MS,
  endResetMs = END_RESET_MS
}) {
  const botDelay = Math.max(5, Number(botDelayMs) || BOT_DELAY_MS);
  const humanTurnMs = Math.max(50, Number(turnMs) || TURN_MS);
  const humanRevealMs = Math.max(50, Number(revealMs) || REVEAL_MS);
  const handGap = Math.max(20, Number(nextHandMs) || NEXT_HAND_MS);
  const endReset = Math.max(20, Number(endResetMs) || END_RESET_MS);

  const tables = [];
  for (let hall = 1; hall <= HALL_COUNT; hall++) {
    for (let no = 1; no <= TABLE_COUNT; no++) {
      tables.push({
        id: (hall - 1) * TABLE_COUNT + no,
        hallId: hall,
        tableNo: no,
        phase: 'lobby', // lobby | reveal | play | handEnded | ended
        players: [],
        match: null,
        game: null,
        winnerSeats: [],
        turnTimer: null,
        resetTimer: null
      });
    }
  }

  function hallTables(hall) {
    return tables.filter((t) => t.hallId === hall);
  }

  function sortedPlayers(table) {
    return table.players.slice().sort((a, b) => a.seat - b.seat);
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
      winnerSeats: table.winnerSeats.slice(),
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

  function broadcastTables() {
    if (!getClients) return;
    for (const client of getClients()) {
      if (!client.meta) continue;
      const hall = client.meta.hallId || 1;
      send(client, {
        t: 'gzTables',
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
    if (ws.meta.gzTableId == null) return null;
    const table = tables.find((t) => t.id === ws.meta.gzTableId);
    if (!table) {
      ws.meta.gzTableId = null;
      ws.meta.gzSeat = null;
      return null;
    }
    return table;
  }

  function playerOf(table, ws) {
    return table ? table.players.find((p) => !p.isBot && p.ws === ws) : null;
  }

  function clearWsSeat(ws) {
    ws.meta.gzTableId = null;
    ws.meta.gzSeat = null;
  }

  function stateFor(table, ws) {
    const me = playerOf(table, ws);
    const game = table.phase === 'lobby' ? null : table.game;
    const active = game ? game.players : sortedPlayers(table);
    const myIdx = me && game ? game.players.findIndex((p) => p.id === me.id) : -1;
    const myHands = {};
    if (game && myIdx >= 0) {
      for (let v = 0; v < game.handCount; v++) {
        if (game.handSeats[v] === myIdx) myHands[v] = game.hands[v].slice();
      }
    }
    return {
      t: 'gzState',
      tableId: table.id,
      hallId: table.hallId,
      tableNo: table.tableNo,
      phase: table.phase,
      you: myIdx >= 0 ? myIdx : me ? active.findIndex((p) => p.id === me.id) : null,
      players: active.map((p, idx) => ({
        index: idx,
        id: p.id,
        seat: p.seat,
        name: p.name,
        avatar: p.avatar,
        character: normalizeCharacter(p.character || p.ws?.user?.character || p.ws?.meta?.character || DEFAULT_CHARACTER),
        level: p.level || 1,
        isBot: !!p.isBot,
        ready: !!p.ready,
        auto: !!p.auto,
        online: p.isBot || !!(p.ws && p.ws.readyState === 1),
        score: table.match ? table.match.cumulative[idx] || 0 : 0,
        handCount: game
          ? game.hands.reduce((sum, h, v) => sum + (game.handSeats[v] === idx ? h.length : 0), 0)
          : 0
      })),
      n: table.match ? table.match.n : active.length,
      handIndex: table.match ? table.match.handIndex : 0,
      cumulative: table.match ? table.match.cumulative.slice() : [],
      handCount: game ? game.handCount : 0,
      handSeats: game ? game.handSeats.slice() : [],
      handCounts: game ? game.hands.map((h) => h.length) : [],
      myHands,
      capturedHands: game ? game.captured.map((arr) => arr.slice()) : [],
      revealed: game ? [...game.revealed] : [],
      revealDone: game ? game.revealDone.slice() : [],
      suitFirstDone: game ? game.suitFirstDone.slice() : [false, false, false, false],
      trick: game ? game.trick.map((x) => ({ ...x })) : [],
      trickNo: game ? game.trickNo : 0,
      turnHand: game ? game.turnHand : null,
      forcedCard: game ? game.forcedCard : null,
      deadline: game ? game.deadline : null,
      lastResult: game ? game.lastResult : null,
      winnerSeats: table.winnerSeats.slice(),
      boardEmpty: false
    };
  }

  function controllerOf(table, v) {
    return table.match.n === 2 ? v % 2 : v;
  }

  function curPlayer(table, game = table.game) {
    if (!game) return null;
    const hand = game.turnHand;
    return game.players[game.handSeats[hand]] || null;
  }

  function isAutoPlayer(p) {
    return !p || p.isBot || p.auto || p.connected === false || !p.ws || p.ws.readyState !== 1;
  }

  function legalCards(table, handIdx) {
    const g = table.game;
    if (!g) return [];
    const hand = g.hands[handIdx] || [];
    if (!hand.length) return [];
    let avail = hand;
    if (!g.trick.length) {
      if (g.trickNo === 0 && g.forcedCard != null) {
        avail = hand.includes(g.forcedCard) ? [g.forcedCard] : hand.slice();
      }
    } else {
      const leadSuit = suitOf(g.trick[0].card);
      const same = hand.filter((c) => suitOf(c) === leadSuit);
      if (same.length) avail = same;
    }
    if (table.match.n === 4 && g.revealed.size) {
      avail = avail.filter((c) => {
        if (!g.revealed.has(c)) return true;
        const s = suitOf(c);
        if (g.suitFirstDone[s]) return true;
        const cnt = hand.filter((x) => suitOf(x) === s).length;
        return cnt <= 1;
      });
    }
    return avail;
  }

  function cardBadness(card) {
    if (card === SQ) return 500;
    if (card === C10) return 60;
    if (suitOf(card) === 1) return 100 + rankOf(card);
    if (card === DJ) return -100;
    return 0;
  }

  function trickCardValue(table, card) {
    const n = table.match.n;
    const rev = table.game.revealed;
    if (card === SQ) return n === 4 && rev.has(SQ) ? -200 : -100;
    if (card === DJ) return n === 4 && rev.has(DJ) ? 200 : 100;
    if (card === C10) return 0;
    if (suitOf(card) === 1) return heartValue(card, n, rev);
    return 0;
  }

  function trickTotalValue(table, cards) {
    let sum = 0;
    let hasTrans = false;
    for (const c of cards) {
      if (c === C10) {
        hasTrans = true;
        continue;
      }
      sum += trickCardValue(table, c);
    }
    if (hasTrans) sum *= table.match.n === 4 && table.game.revealed.has(C10) ? 4 : 2;
    return sum;
  }

  function currentTrickWinner(g) {
    if (!g.trick.length) return null;
    const leadSuit = suitOf(g.trick[0].card);
    let win = g.trick[0];
    for (const e of g.trick) {
      if (suitOf(e.card) !== leadSuit) continue;
      if (rankOf(e.card) > rankOf(win.card)) win = e;
    }
    return win;
  }

  function remainingHandsAfter(g, handIdx) {
    const out = [];
    const left = g.handCount - g.trick.length - 1;
    for (let i = 1; i <= left; i++) out.push((handIdx + i) % g.handCount);
    return out;
  }

  function chooseAutoCard(table, handIdx) {
    const g = table.game;
    const legal = legalCards(table, handIdx);
    if (!legal.length) return null;
    const hand = g.hands[handIdx];
    const n = table.match.n;
    const myController = controllerOf(table, handIdx);

    if (!g.trick.length) {
      if (g.trickNo === 0 && g.forcedCard != null && legal.length === 1) return legal[0];
      let best = legal[0];
      let bestScore = -Infinity;
      for (const c of legal) {
        const s = suitOf(c);
        const r = rankOf(c);
        const sameSuit = hand.filter((x) => suitOf(x) === s).length;
        let score = 0;
        if (c === SQ) score -= 620;
        if (c === C10) score -= 260;
        if (c === DJ) score -= 130;
        if (s === 1) score -= (n === 4 ? 75 : 48) + Math.max(0, r - 4) * 7;
        score -= r * 2.8;
        score += sameSuit * 4.5;
        if (s === 0 && hand.includes(SQ) && sameSuit > 1) score -= 60;
        if (s === 3 && hand.includes(DJ) && sameSuit > 1) score -= 35;
        if (s === 2 && hand.includes(C10) && sameSuit > 1) score -= 30;
        score += Math.random() * 0.5;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best;
    }

    const leadSuit = suitOf(g.trick[0].card);
    const before = g.trick.map((e) => e.card);
    const winEntry = currentTrickWinner(g);
    const winRank = winEntry ? rankOf(winEntry.card) : -1;
    const remaining = remainingHandsAfter(g, handIdx);
    const isLast = remaining.length === 0;
    const partnerWinning =
      n === 2 && !!winEntry && controllerOf(table, winEntry.hand) === myController && winEntry.hand !== handIdx;
    const follows = legal.filter((c) => suitOf(c) === leadSuit);

    if (follows.length) {
      const canWin = follows.filter((c) => rankOf(c) > winRank).sort((a, b) => rankOf(a) - rankOf(b));
      const canLose = follows.filter((c) => rankOf(c) < winRank).sort((a, b) => rankOf(b) - rankOf(a));
      if (canWin.length) {
        const winCard = canWin[0];
        const netIfWin = trickTotalValue(table, [...before, winCard]);
        const safeWin = canWin.find(
          (c) => !remaining.some((h) => (g.hands[h] || []).some((x) => suitOf(x) === leadSuit && rankOf(x) > rankOf(c)))
        );
        let wantWin = false;
        if (netIfWin > 0) {
          if (isLast) wantWin = true;
          else if (safeWin) wantWin = true;
          else if (!canLose.length) wantWin = true;
          else if (netIfWin >= 100 && rankOf(winCard) >= 12) wantWin = true;
        }
        if (partnerWinning) wantWin = false;
        if (wantWin) {
          if (isLast) return canWin[0];
          return safeWin || canWin[0];
        }
      }
      if (canLose.length) return canLose[0];
      return canWin[0] || follows[0];
    }

    // 缺门垫牌：2 人局队友快赢时别喂猪/红桃；否则尽量把负分牌甩给对手赢家
    const partnerLikelyWinner = n === 2 && partnerWinning;
    if (partnerLikelyWinner) {
      const safe = legal
        .filter((c) => c !== SQ && c !== DJ && c !== C10 && suitOf(c) !== 1)
        .sort((a, b) => rankOf(b) - rankOf(a));
      if (safe.length) return safe[0];
    }
    const rightNet = trickTotalValue(table, before);
    const dumpScore = (c) => {
      if (c === SQ) return 1000;
      if (suitOf(c) === 1) {
        if (c === HA) return 720;
        const r = rankOf(c);
        if (n === 2) return 320 + r * 5;
        return r >= 5 ? 200 + r * 5 : 25;
      }
      if (c === C10) return rightNet < 0 ? 280 : 35;
      if (c === DJ) return -200;
      return rankOf(c) * 0.6;
    };
    legal.sort((a, b) => dumpScore(b) - dumpScore(a));
    return legal[0];
  }

  function finishRevealTimer(table) {
    if (table.phase !== 'reveal' || !table.game) return;
    for (let i = 0; i < table.game.revealDone.length; i++) table.game.revealDone[i] = true;
    startPlayPhase(table);
  }

  function startPlayPhase(table) {
    if (!table.game) return;
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    table.phase = 'play';
    table.game.revealDone = table.game.revealDone.map(() => true);
    scheduleTurn(table);
    broadcastState(table);
    broadcastTables();
  }

  function startHand(table) {
    clearTimers(table);
    const active = sortedPlayers(table);
    const n = active.length;
    if (n < 2) return false;
    if (!table.match) {
      table.match = { n, cumulative: new Array(n).fill(0), handIndex: 1, prevPigHand: null };
    } else {
      table.match.n = n;
    }
    const handCount = n === 2 ? 4 : n;
    const deck = [];
    for (let id = 0; id < 52; id++) {
      if (n === 3 && id === D2) continue;
      deck.push(id);
    }
    shuffle(deck);
    const hands = Array.from({ length: handCount }, () => []);
    for (let i = 0; i < deck.length; i++) hands[i % handCount].push(deck[i]);
    for (let i = 0; i < handCount; i++) hands[i] = sortHand(hands[i]);

    const handSeats = [];
    for (let v = 0; v < handCount; v++) handSeats.push(n === 2 ? v % 2 : v);

    let forcedCard = null;
    let leaderHand = 0;
    if (table.match.handIndex === 1) {
      forcedCard = n === 4 || n === 2 ? C2 : S3;
      const v = hands.findIndex((h) => h.includes(forcedCard));
      leaderHand = v >= 0 ? v : 0;
    } else {
      forcedCard = null;
      leaderHand = table.match.prevPigHand != null ? table.match.prevPigHand : 0;
    }

    const revealed = new Set();
    const revealDone = new Array(n).fill(false);
    for (let i = 0; i < n; i++) if (active[i].isBot) revealDone[i] = true;

    table.game = {
      players: active,
      n,
      handCount,
      hands,
      handSeats,
      revealed,
      revealDone,
      captured: Array.from({ length: handCount }, () => []),
      trick: [],
      trickNo: 0,
      turnHand: leaderHand,
      forcedCard,
      suitFirstDone: [false, false, false, false],
      lastPigHand: null,
      deadline: null,
      lastResult: null
    };
    table.winnerSeats = [];
    // 机器人亮牌：手里该花色较硬时才亮
    if (n === 4) {
      for (let i = 0; i < n; i++) {
        if (!active[i].isBot) continue;
        const hand = hands[i];
        const cntSuit = (s) => hand.filter((c) => suitOf(c) === s).length;
        if (hand.includes(SQ) && cntSuit(0) >= 4) revealed.add(SQ);
        if (hand.includes(DJ) && cntSuit(3) >= 4) revealed.add(DJ);
        if (hand.includes(HA) && cntSuit(1) >= 5) revealed.add(HA);
        if (hand.includes(C10) && (cntSuit(1) >= 4 || hand.includes(SQ))) revealed.add(C10);
      }
      if (revealed.size >= 3) {
        for (const c of REVEALABLE) revealed.add(c);
      }
    }

    if (n === 4) {
      table.phase = 'reveal';
      table.turnTimer = setTimeout(() => finishRevealTimer(table), humanRevealMs);
      table.turnTimer.unref?.();
    } else {
      table.phase = 'play';
      scheduleTurn(table);
    }
    broadcastState(table);
    broadcastTables();
    return true;
  }

  function scheduleTurn(table) {
    if (table.turnTimer) {
      clearTimeout(table.turnTimer);
      table.turnTimer = null;
    }
    if (table.phase !== 'play' || !table.game) return;
    const p = curPlayer(table);
    if (!p) return;
    const auto = isAutoPlayer(p);
    const delay = auto ? botDelay : humanTurnMs;
    table.game.deadline = auto ? null : Date.now() + delay;
    table.turnTimer = setTimeout(() => {
      table.turnTimer = null;
      if (table.phase !== 'play' || !table.game) return;
      const handIdx = table.game.turnHand;
      const cur = curPlayer(table);
      if (!cur) return;
      const card = chooseAutoCard(table, handIdx);
      if (card != null) applyPlay(table, handIdx, card);
      else {
        // 理论上不会无牌可出；兜底跳过
        table.game.turnHand = (handIdx + 1) % table.game.handCount;
        scheduleTurn(table);
        broadcastState(table);
      }
    }, delay);
    table.turnTimer.unref?.();
  }

  function applyPlay(table, handIdx, card) {
    const g = table.game;
    if (table.phase !== 'play' || !g) return false;
    if (g.turnHand !== handIdx) return false;
    const hand = g.hands[handIdx];
    if (!hand || !hand.includes(card)) return false;
    const legal = legalCards(table, handIdx);
    if (!legal.includes(card)) return false;

    hand.splice(hand.indexOf(card), 1);
    g.trick.push({ hand: handIdx, card });
    if (g.trick.length < g.handCount) {
      g.turnHand = (handIdx + 1) % g.handCount;
      scheduleTurn(table);
      broadcastState(table);
      return true;
    }

    // 一轮结束，判断赢家
    const leadSuit = suitOf(g.trick[0].card);
    let win = g.trick[0];
    for (const entry of g.trick) {
      if (suitOf(entry.card) !== leadSuit) continue;
      if (rankOf(entry.card) > rankOf(win.card)) win = entry;
    }
    const cards = g.trick.map((x) => x.card);
    g.captured[win.hand].push(...cards);
    if (cards.includes(SQ)) g.lastPigHand = win.hand;
    g.suitFirstDone[leadSuit] = true;
    g.trick = [];
    g.trickNo += 1;
    g.turnHand = win.hand;

    if (g.hands.every((h) => h.length === 0)) {
      finishHand(table);
      return true;
    }
    scheduleTurn(table);
    broadcastState(table);
    return true;
  }

  function finishHand(table) {
    const g = table.game;
    if (!g) return;
    clearTimers(table);
    const result = scoreHand(table, g);
    const n = table.match.n;
    const high = [];
    const low = [];
    for (let i = 0; i < n; i++) {
      if (result.cumulative[i] >= 1000) high.push(i);
      if (result.cumulative[i] <= -1000) low.push(i);
    }
    let matchEnded = false;
    let winners = [];
    if (high.length) {
      matchEnded = true;
      winners = high.slice();
    } else if (low.length) {
      matchEnded = true;
      winners = [];
      for (let i = 0; i < n; i++) if (!low.includes(i)) winners.push(i);
    }
    const handIndex = table.match.handIndex;
    g.lastResult = {
      handIndex,
      basicScores: result.basic,
      handScores: result.handScores,
      teamBasicScores: result.teamBasicScores,
      cumulative: result.cumulative,
      matchEnded,
      winners,
      n
    };
    table.match.prevPigHand = g.lastPigHand != null ? g.lastPigHand : 0;
    g.deadline = null;

    if (matchEnded) {
      table.phase = 'ended';
      table.winnerSeats = winners.slice();
      for (const p of table.players) {
        if (p.isBot || !p.ws?.user) continue;
        try {
          const won = winners.includes(p.seat);
          const { user, newlyUnlocked } = recordCardGameResult(p.ws.user, { game: 'gongzhu', won });
          p.ws.user = user;
          send(p.ws, { t: 'profile', user: publicUser(user), newlyUnlocked });
        } catch {}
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
    } else {
      table.match.handIndex = handIndex + 1;
      table.phase = 'handEnded';
      broadcastState(table);
      broadcastTables();
      table.resetTimer = setTimeout(() => {
        table.resetTimer = null;
        if (table.phase !== 'handEnded') return;
        startHand(table);
      }, handGap);
      table.resetTimer.unref?.();
    }
  }

  function resetToLobby(table) {
    clearTimers(table);
    table.phase = 'lobby';
    table.match = null;
    table.game = null;
    table.winnerSeats = [];
    table.players = table.players.filter((p) => !p.isBot && p.ws && p.ws.readyState === 1);
    for (const p of table.players) {
      p.ready = false;
      p.auto = false;
      p.connected = true;
    }
  }

  function checkStart(table) {
    if (!table || table.phase !== 'lobby') return false;
    if (table.players.length < 2) return false;
    if (!table.players.every((p) => p.isBot || p.ready)) return false;
    table.match = null;
    table.game = null;
    startHand(table);
    return true;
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
      id: `gzb-${table.id}-${seat}-${Math.random().toString(36).slice(2, 6)}`,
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
      table.match = null;
      table.game = null;
      table.winnerSeats = [];
    }
    if (notify) send(ws, { t: 'gzLeft' });
    broadcastState(table);
    if (notify) broadcastTables();
  }

  function addHuman(table, ws, seat) {
    if (!ws.user && !allowGuest) {
      send(ws, { t: 'authRequired', message: '请先登录或注册再进入拱猪厅' });
      return null;
    }
    if (
      ws.meta.roomId != null ||
      ws.meta.chkTableId != null ||
      ws.meta.dsTableId != null ||
      ws.meta.blTableId != null ||
      ws.meta.fxTableId != null ||
      ws.meta.extraTableId != null
    ) {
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
    if (ws.meta.gzTableId != null) {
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
    ws.meta.gzTableId = table.id;
    ws.meta.gzSeat = seat;
    broadcastState(table);
    broadcastTables();
    return p;
  }

  function leaveInternal(ws, { notify = true } = {}) {
    const table = findTableByWs(ws);
    if (!table) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'gzLeft' });
      return;
    }
    const p = playerOf(table, ws);
    if (!p) {
      clearWsSeat(ws);
      if (notify) send(ws, { t: 'gzLeft' });
      return;
    }
    if (table.phase === 'lobby') {
      removeFromLobby(table, ws, notify);
      return;
    }
    // 对局中/结算中：真人离开后由电脑托管，本局继续
    p.ws = null;
    p.auto = true;
    p.connected = false;
    p.ready = false;
    clearWsSeat(ws);
    if (notify) send(ws, { t: 'gzLeft' });
    // 没有任何在线真人时立即回收牌桌，避免剩余电脑空转整局
    if (!table.players.some((q) => !q.isBot && q.ws && q.ws.readyState === 1)) {
      resetToLobby(table);
      broadcastState(table);
      broadcastTables();
      return;
    }
    if (table.phase === 'reveal' && table.game) {
      const idx = table.game.players.findIndex((q) => q.id === p.id);
      if (idx >= 0) table.game.revealDone[idx] = true;
      if (table.game.revealDone.every(Boolean)) {
        startPlayPhase(table);
        return;
      }
    }
    if (table.phase === 'play' && table.game && curPlayer(table) === p) {
      scheduleTurn(table);
    }
    if (table.phase === 'ended' && !table.players.some((q) => !q.isBot && q.ws && q.ws.readyState === 1)) {
      resetToLobby(table);
    }
    broadcastState(table);
    broadcastTables();
  }

  function finishRevealFor(table, player) {
    const g = table.game;
    if (!g) return;
    const idx = g.players.findIndex((p) => p.id === player.id);
    if (idx < 0) return;
    g.revealDone[idx] = true;
    if (g.revealDone.every(Boolean)) startPlayPhase(table);
    else broadcastState(table);
  }

  function handleMessage(ws, msg) {
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    switch (msg.t) {
      case 'gzList':
        if (table && p) send(ws, stateFor(table, ws));
        broadcastTables();
        return true;
      case 'gzSit': {
        const t = tables.find((x) => x.id === Number(msg.tableId));
        if (!t) {
          send(ws, { t: 'error', message: '拱猪桌不存在' });
          return true;
        }
        if (t.hallId !== (ws.meta.hallId || 1)) {
          send(ws, { t: 'error', message: '这张拱猪桌不在当前大厅' });
          return true;
        }
        addHuman(t, ws, Number(msg.seat));
        return true;
      }
      case 'gzLeave':
        leaveInternal(ws, { notify: true });
        return true;
      case 'gzReady': {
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
      case 'gzFillBots': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'lobby') return true;
        if (table.players.length >= SEAT_COUNT) {
          send(ws, { t: 'error', message: '4 个座位已经坐满' });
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
        for (const x of table.players) if (x.isBot) x.ready = true;
        checkStart(table);
        return true;
      }
      case 'gzReveal': {
        if (!table || !p || !table.game || table.phase !== 'reveal') return true;
        const g = table.game;
        if (g.n !== 4) return true;
        const idx = g.players.findIndex((x) => x.id === p.id);
        if (idx < 0 || g.revealDone[idx]) return true;
        const card = Number(msg.card);
        if (!REVEALABLE.includes(card)) return true;
        if (!g.hands[idx].includes(card)) return true;
        if (g.revealed.has(card)) return true;
        g.revealed.add(card);
        if (g.revealed.size === 3) {
          for (const c of REVEALABLE) g.revealed.add(c);
        }
        broadcastState(table);
        return true;
      }
      case 'gzRevealDone': {
        if (!table || !p || !table.game || table.phase !== 'reveal') return true;
        finishRevealFor(table, p);
        return true;
      }
      case 'gzPlay': {
        if (!table || !p) {
          send(ws, { t: 'error', message: '你还没有入座棋桌' });
          return true;
        }
        if (table.phase !== 'play' || !table.game) return true;
        const idx = table.game.players.findIndex((x) => x.id === p.id);
        if (idx < 0) return true;
        const handIdx = table.game.turnHand;
        if (controllerOf(table, handIdx) !== idx) return true;
        if (!applyPlay(table, handIdx, Number(msg.card))) {
          send(ws, stateFor(table, ws));
        }
        return true;
      }
      case 'gzVoice':
        quickVoice(ws, msg.id);
        return true;
      default:
        return false;
    }
  }

  function quickVoice(ws, id) {
    if (typeof id !== 'string') return;
    const table = findTableByWs(ws);
    const p = playerOf(table, ws);
    if (!table || !p) return;
    const character = normalizeCharacter(p.character || p.ws?.user?.character || p.ws?.meta?.character || DEFAULT_CHARACTER);
    const text = characterLine(character, id);
    if (!text) return;
    const now = Date.now();
    if (p.lastVoiceAt && now - p.lastVoiceAt < 1200) return;
    p.lastVoiceAt = now;
    const out = { t: 'gzVoice', seat: p.seat, index: p.index, name: p.name, id, text, character };
    for (const other of table.players) {
      if (other.isBot || !other.ws || other.ws.readyState !== 1) continue;
      send(other.ws, out);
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
        t: 'gzTables',
        hall,
        online: onlineCount ? onlineCount() : 0,
        tables: hallTables(hall).map(summary)
      });
    },
    onClose(ws) {
      if (ws.meta.gzTableId != null) leaveInternal(ws, { notify: false });
    },
    onLogout(ws) {
      if (ws.meta.gzTableId != null) leaveInternal(ws, { notify: false });
    },
    broadcastTables,
    close() {
      for (const t of tables) clearTimers(t);
    }
  };
}
