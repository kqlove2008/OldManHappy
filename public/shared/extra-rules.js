// 新增四种游戏的纯规则（前后端共用）：
// 象棋（9×10 完整走子/将帅照面/将军将死）、五子棋（15×15 五连）、
// 围棋（9×9 提子/禁入点/打劫/双过终局数子，贴目 6.5）、梭哈（52 张 5 张牌型 + 单轮下注）。

/* =========================================================================
   一、象棋 Xiangqi
   ========================================================================= */
export const XQ_COLS = 9;
export const XQ_ROWS = 10;

export function xqIndex(x, y) {
  return y * XQ_COLS + x;
}
export function xqXY(idx) {
  return { x: idx % XQ_COLS, y: Math.floor(idx / XQ_COLS) };
}
export function xqInitialBoard() {
  const rows = [
    'rnbakabnr',
    '.........',
    '..c....c.',
    'p.p.p.p.p',
    '.........',
    '.........',
    'P.P.P.P.P',
    '..C....C.',
    '.........',
    'RNBAKABNR'
  ];
  return rows.join('').split('');
}
const XQ_NAMES = {
  K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵',
  k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒'
};
export function xqPieceChar(p) {
  return XQ_NAMES[p] || '';
}
export function xqPieceSide(p) {
  if (!p || p === '.') return null;
  return p === p.toUpperCase() ? 'r' : 'b';
}
const XQ_VALUE = { k: 1000, K: 1000, r: 90, R: 90, n: 45, N: 45, c: 45, C: 45, b: 22, B: 22, a: 20, A: 20, p: 10, P: 10 };

function xqInPalace(x, y, side) {
  if (x < 3 || x > 5) return false;
  return side === 'r' ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
}

// 不考虑“己方是否被将军”的走法
export function xqPseudoTargets(board, from) {
  const p = board[from];
  const side = xqPieceSide(p);
  if (!side) return [];
  const x = from % XQ_COLS;
  const y = Math.floor(from / XQ_COLS);
  const out = [];
  const inside = (nx, ny) => nx >= 0 && nx < XQ_COLS && ny >= 0 && ny < XQ_ROWS;
  const add = (nx, ny) => {
    if (!inside(nx, ny)) return false;
    const q = board[xqIndex(nx, ny)];
    if (xqPieceSide(q) === side) return false;
    out.push(xqIndex(nx, ny));
    return !q || q === '.';
  };
  const type = p.toUpperCase();
  if (type === 'K') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (xqInPalace(nx, ny, side)) add(nx, ny);
    }
    // 将帅照面：同一路且中间无子可直接吃对方将/帅
    const dir = side === 'r' ? -1 : 1;
    for (let ny = y + dir; ny >= 0 && ny < XQ_ROWS; ny += dir) {
      const q = board[xqIndex(x, ny)];
      if (!q || q === '.') continue;
      if ((side === 'r' && q === 'k') || (side === 'b' && q === 'K')) out.push(xqIndex(x, ny));
      break;
    }
  } else if (type === 'A') {
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (xqInPalace(nx, ny, side)) add(nx, ny);
    }
  } else if (type === 'B') {
    for (const [dx, dy] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      if (side === 'r' ? ny < 5 : ny > 4) continue;
      const eye = board[xqIndex(x + dx / 2, y + dy / 2)];
      if (eye && eye !== '.') continue;
      add(nx, ny);
    }
  } else if (type === 'N') {
    const moves = [
      [1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1],
      [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0]
    ];
    for (const [dx, dy, lx, ly] of moves) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      const leg = board[xqIndex(x + lx, y + ly)];
      if (leg && leg !== '.') continue;
      add(nx, ny);
    }
  } else if (type === 'R' || type === 'C') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let nx = x + dx, ny = y + dy;
      let screen = false;
      while (inside(nx, ny)) {
        const q = board[xqIndex(nx, ny)];
        if (type === 'R') {
          if (!q || q === '.') out.push(xqIndex(nx, ny));
          else {
            if (xqPieceSide(q) !== side) out.push(xqIndex(nx, ny));
            break;
          }
        } else {
          if (!screen) {
            if (!q || q === '.') out.push(xqIndex(nx, ny));
            else screen = true;
          } else if (q && q !== '.') {
            if (xqPieceSide(q) !== side) out.push(xqIndex(nx, ny));
            break;
          }
        }
        nx += dx; ny += dy;
      }
    }
  } else if (type === 'P') {
    const dir = side === 'r' ? -1 : 1;
    add(x, y + dir);
    const crossed = side === 'r' ? y <= 4 : y >= 5;
    if (crossed) {
      add(x - 1, y);
      add(x + 1, y);
    }
  }
  return out;
}

export function xqInCheck(board, seat) {
  // 同时接受座位号（0 红 / 1 黑）与 'r' / 'b'
  const side = seat === 0 ? 'r' : seat === 1 ? 'b' : seat;
  const king = side === 'r' ? 'K' : 'k';
  const idx = board.indexOf(king);
  if (idx < 0) return true;
  const opp = side === 'r' ? 'b' : 'r';
  for (let i = 0; i < board.length; i++) {
    const p = board[i];
    if (!p || p === '.' || xqPieceSide(p) !== opp) continue;
    if (xqPseudoTargets(board, i).includes(idx)) return true;
  }
  return false;
}

export function xqApplyMove(board, from, to) {
  const nb = board.slice();
  const captured = nb[to];
  nb[to] = nb[from];
  nb[from] = '.';
  return { board: nb, captured };
}

export function xqLegalMovesForSeat(board, seat) {
  const side = seat === 0 ? 'r' : 'b';
  const out = [];
  for (let i = 0; i < board.length; i++) {
    const p = board[i];
    if (!p || p === '.' || xqPieceSide(p) !== side) continue;
    for (const to of xqPseudoTargets(board, i)) {
      const { board: nb } = xqApplyMove(board, i, to);
      if (!xqInCheck(nb, side)) out.push({ from: i, to, captured: board[to] });
    }
  }
  return out;
}

export function xqMovesFrom(board, seat, from) {
  return xqLegalMovesForSeat(board, seat).filter((m) => m.from === from);
}

// 行棋后检查下一方是否无子可动（将死/困毙均判负）
export function xqWinnerAfterMove(board, nextSeat) {
  if (!xqLegalMovesForSeat(board, nextSeat).length) return 1 - nextSeat;
  return null;
}

export function xqPickMove(board, seat, level = 10) {
  const moves = xqLegalMovesForSeat(board, seat);
  if (!moves.length) return null;
  const rnd = Math.random;
  const mySide = seat === 0 ? 'r' : 'b';
  const oppSide = seat === 0 ? 'b' : 'r';
  let best = [];
  let bestScore = -Infinity;
  for (const mv of moves) {
    const { board: nb, captured } = xqApplyMove(board, mv.from, mv.to);
    if (captured === 'k' || captured === 'K') return { from: mv.from, to: mv.to };
    let score = captured && captured !== '.' ? (XQ_VALUE[captured] || 0) * 10 + 6 : 0;
    if (xqInCheck(nb, oppSide)) score += 14;
    // 两步眼光：避免白送子
    let worst = 0;
    for (const om of xqLegalMovesForSeat(nb, 1 - seat)) {
      const ch = nb[om.to];
      if (ch && ch !== '.' && xqPieceSide(ch) === mySide) {
        const v = XQ_VALUE[ch] || 0;
        if (v > worst) worst = v;
      }
    }
    score -= worst * 9;
    const noise = level >= 14 ? 0.4 : (20 - level) * 0.7;
    score += (rnd() - 0.5) * noise;
    if (score > bestScore + 0.001) { bestScore = score; best = [mv]; }
    else if (Math.abs(score - bestScore) <= 0.001) best.push(mv);
  }
  const pick = best[Math.floor(rnd() * best.length)] || moves[0];
  return { from: pick.from, to: pick.to };
}

/* =========================================================================
   二、五子棋 Gomoku（15×15，五连及以上获胜）
   ========================================================================= */
export const GM_SIZE = 15;
const GM_WIN = 1000000;
const GM_DOUBLE_THREAT = 300000;
const GM_DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
// 全部横/竖/斜方向的 5 格窗口（共 572 个），用于精确识别成五点与跳形冲四
const GM_WINDOWS = (() => {
  const list = [];
  for (const [dx, dy] of GM_DIRS) {
    for (let y = 0; y < GM_SIZE; y++) {
      for (let x = 0; x < GM_SIZE; x++) {
        const ex = x + dx * 4, ey = y + dy * 4;
        if (ex < 0 || ex >= GM_SIZE || ey < 0 || ey >= GM_SIZE) continue;
        const cells = [];
        for (let k = 0; k < 5; k++) cells.push((y + dy * k) * GM_SIZE + (x + dx * k));
        list.push(cells);
      }
    }
  }
  return list;
})();
export function gmNewBoard() {
  return new Array(GM_SIZE * GM_SIZE).fill(0);
}
export function gmIndex(x, y) {
  return y * GM_SIZE + x;
}

export function gmFindWin(board, x, y, seat) {
  const color = seat + 1; // 1 黑 / 2 白
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const [dx, dy] of dirs) {
    const line = [{ x, y }];
    for (const sign of [1, -1]) {
      let nx = x + dx * sign, ny = y + dy * sign;
      while (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] === color) {
        line.push({ x: nx, y: ny });
        nx += dx * sign; ny += dy * sign;
      }
    }
    if (line.length >= 5) return line;
  }
  return null;
}

// 当前盘面上能立即成五（连续 ≥5）的所有空点索引
function gmWinCellIdx(board, color) {
  const wins = [];
  const seen = new Uint8Array(GM_SIZE * GM_SIZE);
  for (let wi = 0; wi < GM_WINDOWS.length; wi++) {
    const w = GM_WINDOWS[wi];
    let count = 0, empty = -1, blocked = false;
    for (let k = 0; k < 5; k++) {
      const v = board[w[k]];
      if (v === color) count++;
      else if (v === 0) empty = w[k];
      else { blocked = true; break; }
    }
    if (blocked || count !== 4 || empty < 0 || seen[empty]) continue;
    seen[empty] = 1;
    wins.push(empty);
  }
  return wins;
}

export function gmWinPoints(board, seat) {
  return gmWinCellIdx(board, seat + 1).map((idx) => ({ x: idx % GM_SIZE, y: Math.floor(idx / GM_SIZE) }));
}

// 假设 (x,y) 已落 color：统计它新制造出的「下一手成五点」数量（含跳四/跳三形状）
function gmLocalWinCount(board, x, y, color) {
  const seen = [];
  for (let di = 0; di < GM_DIRS.length; di++) {
    const dx = GM_DIRS[di][0], dy = GM_DIRS[di][1];
    for (let k = 0; k < 5; k++) {
      const sx = x - dx * k, sy = y - dy * k;
      const ex = sx + dx * 4, ey = sy + dy * 4;
      if (sx < 0 || sy < 0 || ex < 0 || ey < 0 || ex >= GM_SIZE || ey >= GM_SIZE) continue;
      let count = 0, empty = -1, blocked = false;
      for (let j = 0; j < 5; j++) {
        const idx = (sy + dy * j) * GM_SIZE + (sx + dx * j);
        const v = board[idx];
        if (v === color) count++;
        else if (v === 0) empty = idx;
        else { blocked = true; break; }
      }
      if (!blocked && count === 4 && empty >= 0 && !seen.includes(empty)) seen.push(empty);
    }
  }
  return seen.length;
}

function gmLineScore(board, x, y, color) {
  let total = 0;
  for (const [dx, dy] of GM_DIRS) {
    let count = 1;
    let openA = false, openB = false;
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] === color) { count++; nx += dx; ny += dy; }
    if (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] === 0) openA = true;
    nx = x - dx; ny = y - dy;
    while (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] === color) { count++; nx -= dx; ny -= dy; }
    if (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] === 0) openB = true;
    const open = (openA ? 1 : 0) + (openB ? 1 : 0);
    if (count >= 5) total += GM_WIN;
    else if (count === 4) total += open >= 2 ? 100000 : open === 1 ? 12000 : 0;
    else if (count === 3) total += open >= 2 ? 9000 : open === 1 ? 900 : 0;
    else if (count === 2) total += open >= 2 ? 520 : open === 1 ? 80 : 0;
    else total += open >= 2 ? 18 : open === 1 ? 4 : 0;
  }
  return total;
}

// 扫描盘面：成五点 + 所有能形成「冲四」的落点（3 子 + 2 空的 5 格窗口，两空点互为威胁点）
// 这种窗口扫描天然覆盖跳四/跳三，不再只认连续棋形
function gmThreatScan(board, color) {
  const wins = [];
  const winSeen = new Uint8Array(GM_SIZE * GM_SIZE);
  const moves = new Map();
  for (let wi = 0; wi < GM_WINDOWS.length; wi++) {
    const w = GM_WINDOWS[wi];
    let count = 0, e1 = -1, e2 = -1, blocked = false;
    for (let k = 0; k < 5; k++) {
      const v = board[w[k]];
      if (v === color) count++;
      else if (v === 0) { if (e1 < 0) e1 = w[k]; else e2 = w[k]; }
      else { blocked = true; break; }
    }
    if (blocked) continue;
    if (count === 4) {
      if (e1 >= 0 && !winSeen[e1]) { winSeen[e1] = 1; wins.push(e1); }
    } else if (count === 3 && e2 >= 0) {
      let arr = moves.get(e1);
      if (!arr) moves.set(e1, (arr = []));
      if (!arr.includes(e2)) arr.push(e2);
      arr = moves.get(e2);
      if (!arr) moves.set(e2, (arr = []));
      if (!arr.includes(e1)) arr.push(e1);
    }
  }
  return { wins, moves };
}

// 冲四做杀（VCF）：只搜索强制手（落子后形成成五点）
// 我方走冲四/双四 → 对手只有被迫堵点；若我方形成 ≥2 个成五点则下一手必胜
function gmSearchVcf(board, color, depth, budget) {
  if (depth <= 0 || budget.nodes <= 0) return null;
  budget.nodes -= 1;
  const me = gmThreatScan(board, color);
  if (me.wins.length) return me.wins[0];
  const opp = 3 - color;
  const oppWins = gmWinCellIdx(board, opp);
  // 对手有两个成五点且我方不能立即成五 → 已无法防守
  if (oppWins.length >= 2) return null;
  let candidates;
  if (oppWins.length === 1) {
    // 对手已有冲四：我方只能堵住该点，且堵点还必须能反手形成冲四
    candidates = me.moves.has(oppWins[0]) ? [oppWins[0]] : [];
  } else {
    candidates = Array.from(me.moves.keys());
  }
  if (!candidates.length) return null;
  // 先试能形成更多成五点的点（双四/四三），再试靠近中心的点
  candidates.sort((a, b) => {
    const da = me.moves.get(a).length, db = me.moves.get(b).length;
    if (db !== da) return db - da;
    const ca = Math.abs((a % GM_SIZE) - 7) + Math.abs(Math.floor(a / GM_SIZE) - 7);
    const cb = Math.abs((b % GM_SIZE) - 7) + Math.abs(Math.floor(b / GM_SIZE) - 7);
    return ca - cb;
  });
  for (let ci = 0; ci < candidates.length; ci++) {
    const m = candidates[ci];
    if (board[m] !== 0) continue;
    const targets = me.moves.get(m).filter((t) => t !== m && board[t] === 0);
    if (!targets.length) continue;
    board[m] = color;
    if (targets.length >= 2) {
      board[m] = 0;
      return m;
    }
    const block = targets[0];
    board[block] = opp;
    const sub = depth > 1 ? gmSearchVcf(board, color, depth - 1, budget) : null;
    board[block] = 0;
    board[m] = 0;
    if (sub != null) return m;
  }
  return null;
}

export function gmPickVcf(board, seat, maxDepth = 4, maxNodes = 4000) {
  const budget = { nodes: maxNodes };
  const idx = gmSearchVcf(board, seat + 1, maxDepth, budget);
  if (idx == null) return null;
  return { x: idx % GM_SIZE, y: Math.floor(idx / GM_SIZE) };
}

export function gmPickMove(board, seat, level = 10) {
  const empty = [];
  for (let y = 0; y < GM_SIZE; y++) for (let x = 0; x < GM_SIZE; x++) if (board[gmIndex(x, y)] === 0) empty.push({ x, y });
  if (!empty.length) return null;
  const hasStone = board.some((v) => v !== 0);
  if (!hasStone) {
    const c = 7;
    return { x: c + (Math.random() < 0.5 ? 0 : -1), y: c + (Math.random() < 0.5 ? 0 : 1) };
  }
  const myColor = seat + 1;
  const oppColor = 3 - myColor;

  // 1) 立即成五（含跳四补点）
  const myWins = gmWinCellIdx(board, myColor);
  if (myWins.length) {
    const idx = myWins[0];
    return { x: idx % GM_SIZE, y: Math.floor(idx / GM_SIZE) };
  }

  // 2) 冲四做杀搜索：等级越高搜索越深（低等级不开启）
  const vcfDepth = level >= 15 ? 4 : level >= 12 ? 3 : level >= 8 ? 2 : 0;
  if (vcfDepth > 0) {
    const vcf = gmPickVcf(board, seat, vcfDepth, 4000);
    if (vcf) return vcf;
  }

  // 3) 静态棋形评分
  let bestScore = -Infinity;
  let best = [];
  for (const cell of empty) {
    const idx = gmIndex(cell.x, cell.y);
    // 只评估已有棋子附近 2 格内的点，减少无意义计算
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = cell.x + dx, ny = cell.y + dy;
      if (nx >= 0 && nx < GM_SIZE && ny >= 0 && ny < GM_SIZE && board[gmIndex(nx, ny)] !== 0) { near = true; break; }
    }
    if (!near) continue;
    board[idx] = myColor;
    const atk = gmLineScore(board, cell.x, cell.y, myColor);
    const atkWins = gmLocalWinCount(board, cell.x, cell.y, myColor);
    board[idx] = oppColor;
    const def = gmLineScore(board, cell.x, cell.y, oppColor);
    const defWins = gmLocalWinCount(board, cell.x, cell.y, oppColor);
    board[idx] = 0;
    if (atk >= GM_WIN) return { x: cell.x, y: cell.y };
    // 精确威胁修正：跳四/双冲四不再被连续棋形评分低估
    const atkVal = Math.max(atk, atkWins >= 2 ? GM_DOUBLE_THREAT : atkWins === 1 ? 12000 : 0);
    const defVal = Math.max(def, defWins >= 2 ? GM_DOUBLE_THREAT : defWins === 1 ? 12000 : 0);
    let score = atkVal * 1.12 + defVal * 1.0;
    if (cell.x >= 5 && cell.x <= 9 && cell.y >= 5 && cell.y <= 9) score += 6;
    if (level < 13) score += (Math.random() - 0.5) * (13 - level) * 160;
    if (score > bestScore) { bestScore = score; best = [cell]; }
    else if (score === bestScore) best.push(cell);
  }
  if (!best.length) return empty[Math.floor(Math.random() * empty.length)];
  return best[Math.floor(Math.random() * best.length)];
}

/* =========================================================================
   三、围棋 Go（9×9 棋盘，提子 / 禁入点 / 简单打劫 / 双过数子，白贴 6.5 目）
   ========================================================================= */
export const GO_SIZE = 9;
export const GO_KOMI = 6.5;
export function goNewBoard() {
  return new Array(GO_SIZE * GO_SIZE).fill(0);
}
export function goIndex(x, y) {
  return y * GO_SIZE + x;
}
export function goNeighbors(idx) {
  const x = idx % GO_SIZE, y = Math.floor(idx / GO_SIZE);
  const out = [];
  if (x > 0) out.push(idx - 1);
  if (x < GO_SIZE - 1) out.push(idx + 1);
  if (y > 0) out.push(idx - GO_SIZE);
  if (y < GO_SIZE - 1) out.push(idx + GO_SIZE);
  return out;
}

function goGroup(board, start) {
  const color = board[start];
  const stones = [];
  const libs = new Set();
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    stones.push(cur);
    for (const n of goNeighbors(cur)) {
      const v = board[n];
      if (v === 0) libs.add(n);
      else if (v === color && !seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
  return { stones, libs };
}

export function goTryMove(board, idx, color, ko = null) {
  if (!Number.isInteger(idx) || idx < 0 || idx >= board.length) return { ok: false, reason: 'out' };
  if (board[idx] !== 0) return { ok: false, reason: 'occupied' };
  if (ko != null && idx === ko) return { ok: false, reason: 'ko' };
  const nb = board.slice();
  nb[idx] = color;
  const opp = 3 - color;
  const captured = [];
  const visited = new Set();
  for (const n of goNeighbors(idx)) {
    if (nb[n] !== opp || visited.has(n)) continue;
    const g = goGroup(nb, n);
    for (const s of g.stones) visited.add(s);
    if (g.libs.size === 0) {
      for (const s of g.stones) { nb[s] = 0; captured.push(s); }
    }
  }
  const mine = goGroup(nb, idx);
  if (mine.libs.size === 0) return { ok: false, reason: 'suicide' };
  let newKo = null;
  if (captured.length === 1 && mine.stones.length === 1 && mine.libs.size === 1 && mine.libs.has(captured[0])) {
    newKo = captured[0];
  }
  return { ok: true, board: nb, captured, ko: newKo };
}

export function goLegalMoves(board, color, ko = null) {
  const out = [];
  for (let idx = 0; idx < board.length; idx++) {
    if (board[idx] !== 0) continue;
    const r = goTryMove(board, idx, color, ko);
    if (r.ok) out.push({ x: idx % GO_SIZE, y: Math.floor(idx / GO_SIZE), idx, captures: r.captured.length, board: r.board, ko: r.ko });
  }
  return out;
}

function goIsOwnEye(board, idx, color) {
  const x = idx % GO_SIZE, y = Math.floor(idx / GO_SIZE);
  for (const n of goNeighbors(idx)) if (board[n] !== color) return false;
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || nx >= GO_SIZE || ny < 0 || ny >= GO_SIZE) continue;
    if (board[goIndex(nx, ny)] !== color && board[goIndex(nx, ny)] !== 0) return false;
  }
  return true;
}

export function goScore(board) {
  const n = GO_SIZE * GO_SIZE;
  const seen = new Array(n).fill(false);
  let blackTerritory = 0, whiteTerritory = 0, dame = 0, blackStones = 0, whiteStones = 0;
  for (let i = 0; i < n; i++) {
    if (board[i] === 1) { blackStones++; seen[i] = true; }
    else if (board[i] === 2) { whiteStones++; seen[i] = true; }
  }
  for (let i = 0; i < n; i++) {
    if (seen[i] || board[i] !== 0) continue;
    const stack = [i];
    seen[i] = true;
    const cells = [];
    let touchBlack = false, touchWhite = false;
    while (stack.length) {
      const cur = stack.pop();
      cells.push(cur);
      for (const nb of goNeighbors(cur)) {
        if (board[nb] === 1) touchBlack = true;
        else if (board[nb] === 2) touchWhite = true;
        else if (!seen[nb]) { seen[nb] = true; stack.push(nb); }
      }
    }
    if (touchBlack && !touchWhite) blackTerritory += cells.length;
    else if (touchWhite && !touchBlack) whiteTerritory += cells.length;
    else dame += cells.length;
  }
  const blackScore = blackStones + blackTerritory;
  const whiteScore = whiteStones + whiteTerritory + GO_KOMI;
  return {
    blackStones, whiteStones, blackTerritory, whiteTerritory, dame,
    komi: GO_KOMI, blackScore, whiteScore,
    winnerSeat: whiteScore > blackScore ? 1 : 0
  };
}

export function goPickMove(board, color, ko = null, level = 10) {
  const n = GO_SIZE * GO_SIZE;
  const hasStone = board.some((v) => v !== 0);
  const moves = goLegalMoves(board, color, ko).filter((m) => !(m.captures === 0 && goIsOwnEye(board, m.idx, color)));
  if (!moves.length) return null;
  if (!hasStone) return { x: 4, y: 4 };
  let bestScore = -Infinity;
  let best = null;
  for (const m of moves) {
    const g = goGroup(m.board, m.idx);
    let score = m.captures * 14 + g.libs.size * 1.0;
    if (g.libs.size === 1) score -= 3.5; // 自紧气危险
    for (const nb of goNeighbors(m.idx)) {
      const v = board[nb];
      if (v === color) score += 1.0;
      else if (v !== 0) score += 0.55;
    }
    // 靠近中心与已有棋子略加分
    const x = m.x, y = m.y;
    score -= (Math.abs(x - 4) + Math.abs(y - 4)) * 0.06;
    if (level < 12) score += (Math.random() - 0.5) * (12 - level) * 0.35;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return null;
  // 中后盘只剩一些价值很低的单官/自填时选择停一手
  if (board.filter((v) => v !== 0).length > 50 && bestScore < 1.4 && best.captures === 0) return null;
  return { x: best.x, y: best.y };
}

/* =========================================================================
   四、梭哈 Showhand（五张梭哈：1 暗 4 明，分街发牌，每街一轮下注）
   牌型：同花顺 > 四条 > 葫芦 > 同花 > 顺子 > 三条 > 两对 > 一对 > 散牌
   ========================================================================= */
export const SH_SUITS = ['♠', '♥', '♣', '♦'];
export const SH_SUIT_NAMES = ['黑桃', '红桃', '梅花', '方块'];
export const SH_RANK_LABELS = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
export const SH_HAND_NAMES = ['散牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];
export const SH_STREET_LABELS = { 2: '第二张', 3: '第三张', 4: '第四张', 5: '第五张' };
export const SH_MIN_RAISE = 50;
export const SH_MAX_RAISES = 4;
export function shCardRank(id) { return 2 + Math.floor(id / 4); }
export function shCardSuit(id) { return id % 4; }
export function shNewDeck() {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function shEvaluate(cards) {
  if (!Array.isArray(cards) || cards.length !== 5) return { cat: -1, name: '无效', score: [-1] };
  const ranks = cards.map(shCardRank).sort((a, b) => b - a);
  const suits = cards.map(shCardSuit);
  const flush = suits.every((s) => s === suits[0]);
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) straightHigh = 5;
  }
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let cat, kickers;
  if (flush && straightHigh) { cat = 8; kickers = [straightHigh]; }
  else if (groups[0][1] === 4) { cat = 7; kickers = [groups[0][0], groups[1][0]]; }
  else if (groups[0][1] === 3 && groups[1][1] === 2) { cat = 6; kickers = [groups[0][0], groups[1][0]]; }
  else if (flush) { cat = 5; kickers = ranks.slice(); }
  else if (straightHigh) { cat = 4; kickers = [straightHigh]; }
  else if (groups[0][1] === 3) { cat = 3; kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])]; }
  else if (groups[0][1] === 2 && groups[1][1] === 2) { cat = 2; kickers = [groups[0][0], groups[1][0], groups[2][0]]; }
  else if (groups[0][1] === 2) { cat = 1; kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])]; }
  else { cat = 0; kickers = ranks.slice(); }
  return { cat, name: SH_HAND_NAMES[cat], score: [cat, ...kickers] };
}

// 未满 5 张时只判定已成手的对子/三条/四条，供当前街显示和比明牌
export function shEvaluatePartial(cards) {
  if (!Array.isArray(cards) || !cards.length) return { cat: -1, name: '', score: [-1] };
  if (cards.length === 5) return shEvaluate(cards);
  const ranks = cards.map(shCardRank).sort((a, b) => b - a);
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  let cat, kickers;
  if (groups[0][1] === 4) { cat = 7; kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])]; }
  else if (groups[0][1] === 3) { cat = 3; kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])]; }
  else if (groups[0][1] === 2 && groups[1] && groups[1][1] === 2) {
    cat = 2;
    kickers = [groups[0][0], groups[1][0], ...groups.slice(2).map((g) => g[0])];
  } else if (groups[0][1] === 2) {
    cat = 1;
    kickers = [groups[0][0], ...groups.slice(1).map((g) => g[0])];
  } else {
    cat = 0;
    kickers = ranks.slice();
  }
  return { cat, name: SH_HAND_NAMES[cat], score: [cat, ...kickers] };
}

export function shHandName(cards) {
  const ev = !cards || cards.length < 5 ? shEvaluatePartial(cards) : shEvaluate(cards);
  return ev.name || '';
}

export function shCompare(a, b) {
  const sa = Array.isArray(a) ? a : a.score;
  const sb = Array.isArray(b) ? b : b.score;
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    const x = sa[i] ?? 0, y = sb[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

export function shDisplayCard(id) {
  return `${SH_RANK_LABELS[shCardRank(id)]}${SH_SUITS[shCardSuit(id)]}`;
}

export function shStreetLabel(street) {
  return SH_STREET_LABELS[street] || `第${street}张`;
}

// 明牌大的先说话：先比明牌成手，再比点数；第二张同点时黑桃 > 红桃 > 梅花 > 方块
export function shFirstSeat(game) {
  const up0 = (game?.cards?.[0] || []).slice(1);
  const up1 = (game?.cards?.[1] || []).slice(1);
  if (!up0.length || !up1.length) return 0;
  if (up0.length === 1 && up1.length === 1) {
    const r0 = shCardRank(up0[0]);
    const r1 = shCardRank(up1[0]);
    if (r0 !== r1) return r0 > r1 ? 0 : 1;
    return shCardSuit(up0[0]) <= shCardSuit(up1[0]) ? 0 : 1;
  }
  const cmp = shCompare(shEvaluatePartial(up0), shEvaluatePartial(up1));
  if (cmp !== 0) return cmp > 0 ? 0 : 1;
  return 0;
}

function shRaiseOptions(game, seat, actions, stack, toCall, rawCall) {
  if (!actions.includes('raise')) return [];
  const maxBy = rawCall > 0 ? stack - toCall : stack;
  const opts = [100, 300, 1000].filter((n) => n >= SH_MIN_RAISE && n <= maxBy);
  if (!opts.length && maxBy >= SH_MIN_RAISE) opts.push(maxBy);
  return opts;
}

// 当前可执行动作（后端校验与前端按钮共用）
// raise 的 amount 表示在跟注之外再加多少；无人下注时 amount 就是本街下注额
export function shActions(game, seat) {
  if (!game || game.finished) return { toCall: 0, stack: 0, actions: [], raiseOptions: [] };
  const stack = game.stacks[seat];
  const committed = game.committed[seat];
  const rawCall = Math.max(0, game.currentBet - committed);
  const toCall = Math.min(stack, rawCall);
  const actions = [];
  if (stack <= 0) return { toCall: 0, rawCall, stack, actions, minRaise: SH_MIN_RAISE, raiseOptions: [] };
  // 对手已全下（没有剩余筹码）：只能跟注/弃牌或过牌，不能再加注/梭哈超过对手可跟注的额度
  const oppAllIn = Array.isArray(game.stacks) && game.stacks[1 - seat] <= 0;
  if (rawCall <= 0) {
    actions.push('check');
    if (!oppAllIn) {
      actions.push('allin');
      if (game.raiseCount < SH_MAX_RAISES && stack >= SH_MIN_RAISE) actions.push('raise');
    }
  } else {
    actions.push('fold', 'call');
    if (!oppAllIn) {
      actions.push('allin');
      if (game.raiseCount < SH_MAX_RAISES && stack - toCall >= SH_MIN_RAISE) actions.push('raise');
    }
  }
  return {
    toCall,
    rawCall,
    stack,
    actions,
    minRaise: SH_MIN_RAISE,
    raiseOptions: shRaiseOptions(game, seat, actions, stack, toCall, rawCall)
  };
}

function shMadeStrength(cards, street) {
  const ev = cards.length >= 5 ? shEvaluate(cards) : shEvaluatePartial(cards);
  let cat = ev.cat;
  // 早期未成对的大牌按高张强度处理，避免把两张散牌当成最终散牌直接弃掉
  if (cat <= 0) {
    const high = Math.max(...cards.map(shCardRank), 0);
    if (high >= 14) cat = street <= 3 ? 1 : 0;
    else if (high >= 12 && street <= 2) cat = 1;
  }
  return { cat, ev, street };
}

// 机器人梭哈动作：看自己当前成手、对手明牌和本街注码
export function shPickAction(game, seat, level = 10) {
  const info = shActions(game, seat);
  if (!info.actions.length) return null;
  const mine = game.cards[seat] || [];
  const street = mine.length || game.street || 2;
  const { cat, ev } = shMadeStrength(mine, street);
  const oppUp = (game.cards[1 - seat] || []).slice(1);
  const oppShow = oppUp.length ? shEvaluatePartial(oppUp) : { cat: 0, score: [0] };
  const rnd = Math.random;
  const has = (a) => info.actions.includes(a);
  const toCall = info.toCall;
  const ahead = shCompare(shEvaluatePartial(mine.slice(1)), oppShow) >= 0;
  const strong = cat >= 3 || (cat >= 2 && street >= 4) || (cat >= 1 && (ev.score[1] || 0) >= 12);
  const medium = cat >= 1 || ahead;

  const raiseAmt = () => {
    const opts = info.raiseOptions || [];
    if (!opts.length) return null;
    if (strong && opts.includes(300)) return 300;
    if (opts.includes(100)) return 100;
    return opts[0];
  };

  if (toCall <= 0) {
    if (strong && has('allin') && street >= 5 && rnd() < 0.28 + level * 0.015) return { action: 'allin' };
    if (has('raise')) {
      let chance = 0.1;
      if (strong) chance = 0.72 + level * 0.01;
      else if (medium) chance = 0.28 + level * 0.012;
      else if (level < 8) chance = 0.18;
      if (rnd() < Math.min(0.9, chance)) {
        const amt = raiseAmt();
        if (amt) return { action: 'raise', amount: amt };
      }
    }
    return { action: 'check' };
  }

  const ratio = toCall / Math.max(1, info.stack + toCall);
  if (strong) {
    if (has('allin') && street >= 5 && rnd() < 0.32 + level * 0.012) return { action: 'allin' };
    if (has('raise') && rnd() < 0.4) {
      const amt = raiseAmt();
      if (amt && info.stack > toCall + amt) return { action: 'raise', amount: amt };
    }
    return { action: 'call' };
  }
  if (cat >= 2 || (cat >= 1 && (ev.score[1] || 0) >= 11)) {
    if (ratio <= 0.45 || toCall <= 200) return { action: 'call' };
    return level >= 10 && ratio > 0.6 ? { action: 'fold' } : { action: 'call' };
  }
  if (medium) {
    if (toCall <= 100 || ratio <= 0.22) return { action: 'call' };
    if (level < 8 && rnd() < 0.35) return { action: 'call' };
    return { action: 'fold' };
  }
  if (toCall <= 50 && rnd() < (level < 8 ? 0.28 : 0.1)) return { action: 'call' };
  return { action: 'fold' };
}
