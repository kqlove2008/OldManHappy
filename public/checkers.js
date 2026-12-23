// 跳棋游戏室：4 张棋桌 × 6 个座位，在线 2-6 人中国跳棋 + 人机补位。
import { avatarById } from './shared/avatars.js';
import { audio } from './audio.js';

const ROW_COUNTS = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1];
const SQRT3 = Math.sqrt(3);
const VIEW_W = 560;
const VIEW_H = 580;
const SCALE = 19.2;
const CX = VIEW_W / 2;
const CY = 24;
const SEAT_COUNT = 6;

export const CHK_COLORS = [
  { name: '红方', main: '#f05a4a', hi: '#ffc0b4', mid: '#f05a4a', lo: '#9c221c', glows: 'rgba(240,90,74,.55)' },
  { name: '蓝方', main: '#4c8df7', hi: '#c2dcff', mid: '#4c8df7', lo: '#1b429c', glows: 'rgba(76,141,247,.55)' },
  { name: '黄方', main: '#ffc340', hi: '#fff6cf', mid: '#ffc94f', lo: '#a86208', glows: 'rgba(255,195,64,.55)' },
  { name: '紫方', main: '#a78bfa', hi: '#e6dcff', mid: '#9a7bf5', lo: '#5634ad', glows: 'rgba(167,139,250,.55)' },
  { name: '橙方', main: '#ff8a3d', hi: '#ffd9bd', mid: '#ff964d', lo: '#a64a0d', glows: 'rgba(255,138,61,.55)' },
  { name: '青方', main: '#37d6c4', hi: '#ccfff7', mid: '#4fe0c8', lo: '#0f7c6d', glows: 'rgba(55,214,196,.55)' }
];

function armOf(row, x) {
  if (row <= 3) return 3;
  if (row >= 13) return 0;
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
      holes.push({
        id: holes.length,
        row,
        col: i,
        x,
        y,
        cx: CX + x * SCALE,
        cy: CY + y * SCALE,
        arm: armOf(row, x)
      });
    }
  }
  return holes;
}

const HOLES = buildHoles();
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

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const seatName = (seat) => CHK_COLORS[seat]?.name || `座位${seat + 1}`;
const avatarEmoji = (id) => avatarById(id || 'panda').emoji;
const phaseText = (phase) => (phase === 'playing' ? '对局中' : phase === 'ended' ? '结算中' : '等待中');

export function createCheckersRoom({
  send,
  toast,
  haptics,
  onHallUpdate,
  onViewChange
} = {}) {
  const $ = (id) => document.getElementById(id);
  const svg = $('checkersBoard');
  const hallView = $('chkHallView');
  const panelView = $('chkTablePanel');
  const gameView = $('chkGameView');
  const grid = $('chkTablesGrid');
  const panelSeats = $('chkPanelSeats');
  const playersList = $('chkPlayersList');
  const winEl = $('checkersWin');
  const boardWrap = svg ? svg.closest('.chk-game-board-wrap') : null;
  const myTableBtn = $('btnChkMyTable');
  const tablesBar = $('chkOnlineHint');

  if (!svg || !grid) {
    return {
      open() {},
      close() {},
      leave() {},
      onTables() {},
      onState() {},
      onLeft() {},
      handleLogout() {}
    };
  }

  let tables = [];
  let tableState = null;
  let view = 'hall';
  let selected = null;
  let targets = new Set();
  let pendingMove = false;
  let pendingTimer = 0;
  let isOpen = false;
  let lastNotifiedView = '';
  const talkingSeats = new Set();

  const me = () => (tableState ? tableState.players.find((p) => p.seat === tableState.you) : null);
  const myTurn = () => {
    if (!tableState || tableState.phase !== 'playing' || tableState.you == null) return false;
    if (tableState.turnSeat !== tableState.you) return false;
    const p = me();
    return !!p && !p.auto;
  };

  function clearPending() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = 0;
    }
    pendingMove = false;
  }

  /* ---------------- 内嵌 Unity WebGL（跳棋棋盘；失败/超时自动回退网页棋盘） ---------------- */
  const USE_UNITY = true;
  let unityFrame = null;
  let unityReady = false;
  let unityFailed = false;
  let unityLoadTimer = 0;
  let unityPendingMsg = null;
  const useUnity = () => USE_UNITY && !unityFailed;

  function ensureUnityFrame() {
    if (!useUnity() || unityFrame || !boardWrap) return;
    const f = document.createElement('iframe');
    f.className = 'chk-unity-frame';
    f.title = 'Unity 跳棋 3D 棋盘';
    f.src = 'unity/index.html?v=100';
    f.setAttribute('allow', 'autoplay');
    boardWrap.appendChild(f);
    unityFrame = f;
    unityReady = false;
    unityPendingMsg = null;
    boardWrap.classList.add('unity-on');
    clearTimeout(unityLoadTimer);
    unityLoadTimer = setTimeout(() => {
      if (!unityReady) {
        console.warn('Unity 跳棋加载超时，回退网页棋盘');
        dropUnity();
      }
    }, 45000);
  }

  function dropUnity() {
    if (unityFailed) return;
    unityFailed = true;
    clearTimeout(unityLoadTimer);
    try {
      unityFrame?.remove();
    } catch {}
    unityFrame = null;
    unityReady = false;
    unityPendingMsg = null;
    boardWrap?.classList.remove('unity-on');
    if (isOpen && view === 'game') renderAll();
  }

  function destroyUnity() {
    clearTimeout(unityLoadTimer);
    try {
      unityFrame?.remove();
    } catch {}
    unityFrame = null;
    unityReady = false;
    unityPendingMsg = null;
    boardWrap?.classList.remove('unity-on');
  }

  function postUnity(obj) {
    const raw = JSON.stringify(obj);
    if (!unityFrame) return;
    unityPendingMsg = raw;
    if (!unityReady) return;
    try {
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: raw }, '*');
    } catch {}
  }

  function sendUnityState() {
    if (!tableState || !unityFrame) return;
    const lm = tableState.lastMove;
    postUnity({
      type: 'chkState',
      phase: tableState.phase,
      you: tableState.you,
      turnSeat: tableState.turnSeat,
      winnerSeat: tableState.winnerSeat == null ? -1 : tableState.winnerSeat,
      board: Array.isArray(tableState.board) ? tableState.board : [],
      lastMove: lm ? { from: lm.from, to: lm.to } : null
    });
  }

  function sendUnityHide() {
    if (!unityFrame || !unityReady) return;
    try {
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: JSON.stringify({ type: 'chkHide' }) }, '*');
    } catch {}
  }

  function onUnityMessage(raw, source) {
    if (unityFrame && source && source !== unityFrame.contentWindow) return;
    let msg;
    try {
      msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'loaded') {
      unityReady = true;
      clearTimeout(unityLoadTimer);
      if (unityPendingMsg && unityFrame) {
        try {
          unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: unityPendingMsg }, '*');
        } catch {}
      }
      if (isOpen && view === 'game') sendUnityState();
      return;
    }
    if (!useUnity()) return;
    if (msg.type === 'chkMove') {
      if (!isOpen || !myTurn() || pendingMove || !tableState || tableState.phase !== 'playing' || tableState.turnSeat !== tableState.you) return;
      const from = Number(msg.from), to = Number(msg.to);
      if (!Number.isInteger(from) || !Number.isInteger(to)) return;
      pendingMove = true;
      haptics?.tap?.();
      send?.({ t: 'chkMove', from, to });
      if (pendingTimer) clearTimeout(pendingTimer);
      pendingTimer = setTimeout(() => {
        pendingMove = false;
        pendingTimer = 0;
      }, 1800);
    }
  }

  function syncUnity() {
    if (!useUnity()) return;
    if (isOpen && view === 'game') {
      ensureUnityFrame();
      if (unityReady) sendUnityState();
    } else {
      sendUnityHide();
    }
  }

  function renderSvg() {
    const st = tableState;
    if (!st || !st.board) {
      svg.innerHTML = '';
      return;
    }
    const board = st.board;
    const defs = CHK_COLORS.map(
      (c, i) => `
      <radialGradient id="chkGrad${i}" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="${c.hi}"/>
        <stop offset="45%" stop-color="${c.mid}"/>
        <stop offset="100%" stop-color="${c.lo}"/>
      </radialGradient>`
    ).join('');
    const parts = [];
    parts.push(`<defs>
      <linearGradient id="chkBoardBg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#15535e"/>
        <stop offset="52%" stop-color="#0a2a46"/>
        <stop offset="100%" stop-color="#041222"/>
      </linearGradient>
      <filter id="chkPieceShadow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity="0.55"/>
      </filter>
      ${defs}
    </defs>
    <rect x="8" y="8" width="${VIEW_W - 16}" height="${VIEW_H - 16}" rx="30" fill="url(#chkBoardBg)" stroke="rgba(255,209,102,.48)" stroke-width="2"/>
    <rect x="18" y="18" width="${VIEW_W - 36}" height="${VIEW_H - 36}" rx="22" fill="none" stroke="rgba(145,183,255,.18)" stroke-width="1.5"/>`);

    for (const h of HOLES) {
      const armCls = h.arm >= 0 ? ` arm-${h.arm}` : '';
      const last = st.lastMove && (st.lastMove.from === h.id || st.lastMove.to === h.id) ? ' last-hole' : '';
      parts.push(
        `<circle class="chk-hole${armCls}${last}" data-hole="${h.id}" cx="${h.cx.toFixed(1)}" cy="${h.cy.toFixed(1)}" r="10"/>`
      );
    }

    if (myTurn() && selected != null) {
      for (const id of targets) {
        const h = HOLES[id];
        parts.push(
          `<circle class="chk-target" data-hole="${id}" cx="${h.cx.toFixed(1)}" cy="${h.cy.toFixed(1)}" r="17"/>`
        );
      }
    }

    for (const h of HOLES) {
      const val = board[h.id];
      if (!val) continue;
      const seat = val - 1;
      if (seat < 0 || seat >= SEAT_COUNT) continue;
      const cls = [
        'chk-piece',
        `seat-${seat}`,
        selected === h.id ? 'selected' : '',
        st.lastMove && st.lastMove.to === h.id ? 'moved' : ''
      ].filter(Boolean).join(' ');
      parts.push(
        `<g class="${cls}" data-hole="${h.id}" transform="translate(${h.cx.toFixed(1)} ${h.cy.toFixed(1)})" filter="url(#chkPieceShadow)">
          <circle class="piece-body" r="13.5" fill="url(#chkGrad${seat})"/>
          <circle class="piece-ring" r="13.5" fill="none" stroke="rgba(255,255,255,.42)" stroke-width="1.5"/>
          <circle cx="-4.2" cy="-4.6" r="3.4" fill="rgba(255,255,255,.55)"/>
          ${selected === h.id ? '<circle class="piece-select-ring" r="18.5" fill="none" stroke="#ffd166" stroke-width="3"/>' : ''}
        </g>`
      );
    }
    svg.innerHTML = parts.join('');
  }

  function seatTags(p, st) {
    const tags = [];
    if (st.you === p.seat) tags.push('<span class="chk-tag me">你</span>');
    if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
    if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
    if (st.phase === 'lobby') {
      if (p.ready) tags.push('<span class="chk-tag ready">已准备</span>');
      else if (!p.isBot) tags.push('<span class="chk-tag">未准备</span>');
    }
    if (p.isBot && !p.online) tags.push('<span class="chk-tag auto">离线</span>');
    return tags.join('');
  }

  function renderHall() {
    if (!grid) return;
    if (tablesBar) tablesBar.textContent = tables.length ? `在线 ${tablesBar.dataset.online || ''}`.trim() : '';
    grid.innerHTML = tables
      .map((table) => {
        const mine = tableState && tableState.you != null && tableState.tableId === table.id;
        const phaseCls = table.phase === 'lobby' ? 'wait' : table.phase === 'playing' ? 'playing' : 'ended';
        const seated = table.players.length;
        const canSit = table.phase === 'lobby';
        const seats = [];
        for (let s = 0; s < SEAT_COUNT; s++) {
          const p = table.players.find((x) => x.seat === s);
          if (p) {
            const tags = [];
            if (p.isBot) tags.push('电脑');
            else if (p.auto) tags.push('托管');
            else if (table.phase === 'lobby' && p.ready) tags.push('已准备');
            const ready = table.phase === 'lobby' && !!p.ready;
            seats.push(`<button type="button" class="chk-table-seat occupied seat-${s}${mine ? ' mine' : ''}${ready ? ' is-ready' : ''}" data-table="${table.id}" data-seat="${s}" data-mine="${mine ? '1' : '0'}">
              <span class="chk-color-dot"></span>
              <span class="chk-seat-avatar">${esc(avatarEmoji(p.avatar))}</span>
              <span class="chk-seat-info"><b>${esc(p.name)}</b><small>${tags.join(' · ') || seatName(s)}</small></span>
              ${ready ? '<span class="chk-seat-ready">已就绪</span>' : ''}
            </button>`);
          } else {
            seats.push(`<button type="button" class="chk-table-seat empty seat-${s}" data-table="${table.id}" data-seat="${s}" ${canSit ? '' : 'disabled'}>
              <span class="chk-color-dot"></span>
              <span class="chk-seat-empty">＋ 空位</span>
            </button>`);
          }
        }
        return `<article class="chk-table-card phase-${phaseCls}${mine ? ' mine' : ''}" data-table="${table.id}">
          <header class="chk-table-card-head">
            <b>跳棋桌 #${table.tableNo}</b>
            <span class="chk-table-phase ${phaseCls}">${phaseText(table.phase)} · ${seated}/6</span>
          </header>
          <div class="chk-table-felt">
            <div class="chk-table-center">
              <span class="chk-table-emblem">跳</span>
              <small>6 人桌</small>
            </div>
            <div class="chk-table-seats">${seats.join('')}</div>
          </div>
          ${mine ? `<div class="chk-table-mine-tip">我的棋桌 · 点击回到棋桌</div>` : ''}
        </article>`;
      })
      .join('');
  }

  function renderPanel() {
    const st = tableState;
    if (!st || st.you == null) return;
    if ($('chkPanelTitle')) $('chkPanelTitle').textContent = `跳棋桌 #${st.tableNo}`;
    if ($('chkPanelStatus')) $('chkPanelStatus').textContent = `${phaseText(st.phase)} · ${st.players.length}/6 人`;
    if (panelSeats) {
      const cards = [];
      for (let s = 0; s < SEAT_COUNT; s++) {
        const p = st.players.find((x) => x.seat === s);
        const mine = st.you === s;
        if (p) {
          const ready = st.phase === 'lobby' && !!p.ready;
          const tags = [];
          if (mine) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (st.phase === 'lobby' && !ready) {
            if (!p.isBot) tags.push('<span class="chk-tag">未准备</span>');
          }
          cards.push(`<div class="chk-panel-seat occupied seat-${s}${mine ? ' me' : ''}${ready ? ' is-ready' : ''}">
            <span class="chk-color-dot"></span>
            <span class="chk-seat-avatar big">${esc(avatarEmoji(p.avatar))}</span>
            <b>${esc(p.name)}</b>
            <small>${seatName(s)}</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已就绪</span>' : ''}
          </div>`);
        } else {
          cards.push(`<button type="button" class="chk-panel-seat empty seat-${s}" data-seat="${s}" ${st.phase === 'lobby' ? '' : 'disabled'}>
            <span class="chk-color-dot"></span>
            <span class="chk-seat-empty">＋ 空位</span>
            <small>${seatName(s)}</small>
          </button>`);
        }
      }
      panelSeats.innerHTML = cards.join('');
    }
    if ($('chkReadyBtn')) {
      const p = me();
      const btn = $('chkReadyBtn');
      btn.textContent = p && p.ready ? '取消准备' : '准备';
      btn.classList.toggle('primary', !(p && p.ready));
      btn.classList.toggle('ghost', !!(p && p.ready));
      btn.disabled = st.phase !== 'lobby';
    }
    if ($('chkFillBtn')) {
      const btn = $('chkFillBtn');
      btn.textContent = '直接补充人机并开局';
      const humans = st.players.filter((p) => !p.isBot);
      const allReady = humans.length > 0 && humans.every((p) => p.ready);
      btn.disabled = st.phase !== 'lobby' || st.players.length >= SEAT_COUNT || !allReady;
    }
    if ($('chkLeaveBtn')) $('chkLeaveBtn').disabled = false;
  }

  function renderGame() {
    const st = tableState;
    svg.classList.toggle('no-turn', !myTurn());
    renderSvg();
    if (!st) return;
    const turnP = st.players.find((p) => p.seat === st.turnSeat);
    const winnerP = st.players.find((p) => p.seat === st.winnerSeat);
    const dot = $('chkTurnDot');
    if (dot) dot.className = `chk-turn-dot seat-${st.phase === 'ended' && st.winnerSeat != null ? st.winnerSeat : (st.turnSeat ?? 0)}`;
    if ($('chkTurnName')) {
      if (st.phase === 'ended' && st.winnerSeat != null) {
        $('chkTurnName').textContent = `${winnerP ? winnerP.name : seatName(st.winnerSeat)} 获胜`;
      } else if (turnP) {
        $('chkTurnName').textContent = `${seatName(st.turnSeat)}${st.turnSeat === st.you ? '（你）' : ''} ${turnP.auto && !turnP.isBot ? '托管中' : '走棋'}`;
      } else {
        $('chkTurnName').textContent = '等待开始';
      }
    }
    if (playersList) {
      playersList.innerHTML = st.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const isTurn = st.phase === 'playing' && st.turnSeat === p.seat;
          const isWinner = st.phase === 'ended' && st.winnerSeat === p.seat;
          const tags = [];
          if (st.you === p.seat) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (isWinner) tags.push('<span class="chk-tag ready">获胜</span>');
          else if (isTurn) tags.push('<span class="chk-tag turn">走棋中</span>');
          const home = p.homeCount || 0;
          return `<div class="chk-player-row seat-${p.seat}${isTurn ? ' active' : ''}${st.you === p.seat ? ' me' : ''}${isWinner ? ' winner' : ''}">
            <span class="chk-color-dot"></span>
            <span class="chk-player-avatar">${esc(avatarEmoji(p.avatar))}</span>
            <div class="chk-player-info">
              <div class="chk-player-line"><b>${esc(p.name)}</b>${tags.join('')}</div>
              <div class="chk-player-progress"><i style="width:${Math.min(100, home * 10)}%"></i></div>
            </div>
            <span class="chk-player-home">${home}/10</span>
          </div>`;
        })
        .join('');
    }
    if (winEl) {
      const showWin = st.phase === 'ended' && st.winnerSeat != null;
      if (showWin) {
        const w = st.players.find((p) => p.seat === st.winnerSeat);
        winEl.classList.remove('hidden');
        winEl.innerHTML = `<span class="chk-win-emoji">🏆</span><b>${esc(w ? w.name : seatName(st.winnerSeat))} 获胜！</b><small>${seatName(st.winnerSeat)}率先到位</small><button type="button" class="btn primary" id="chkWinBack">返回棋桌</button>`;
      } else {
        winEl.classList.add('hidden');
        winEl.innerHTML = '';
      }
    }
  }

  function syncViews() {
    if (!hallView || !panelView || !gameView) return;
    const seated = !!(tableState && tableState.you != null);
    if (!seated) view = 'hall';
    if (view === 'panel' && !seated) view = 'hall';
    if (view === 'game' && !seated) view = 'hall';
    hallView.classList.toggle('hidden', view !== 'hall');
    panelView.classList.toggle('hidden', view !== 'panel');
    gameView.classList.toggle('hidden', view !== 'game');
    if (myTableBtn) myTableBtn.classList.toggle('hidden', !(seated && view === 'hall'));
    if (view !== lastNotifiedView) {
      lastNotifiedView = view;
      onViewChange?.(view);
    }
  }

  function renderAll() {
    syncViews();
    renderHall();
    if (view === 'panel') renderPanel();
    if (view === 'game') renderGame();
    else if (winEl) {
      winEl.classList.add('hidden');
      winEl.innerHTML = '';
    }
    syncUnity();
    onHallUpdate?.(tables, tableState);
  }

  function showPanel() {
    if (!tableState || tableState.you == null) {
      view = 'hall';
    } else if (tableState.phase === 'playing') {
      view = 'game';
    } else {
      view = 'panel';
    }
    renderAll();
  }

  function handleBoardClick(idx) {
    if (!myTurn() || pendingMove || !tableState || !tableState.board) return;
    const board = tableState.board;
    const piece = tableState.you + 1;
    if (board[idx] === piece) {
      if (selected === idx) {
        selected = null;
        targets = new Set();
        audio.playSfx('deselect');
      } else {
        selected = idx;
        targets = legalEndpoints(board, idx);
        audio.playSfx('select');
      }
      if (haptics?.tap) haptics.tap();
      renderGame();
      return;
    }
    if (selected != null && targets.has(idx)) {
      pendingMove = true;
      send?.({ t: 'chkMove', from: selected, to: idx });
      pendingTimer = setTimeout(() => {
        pendingMove = false;
        pendingTimer = 0;
      }, 1800);
      selected = null;
      targets = new Set();
      renderGame();
      return;
    }
    if (selected != null) {
      selected = null;
      targets = new Set();
      audio.playSfx('deselect');
      renderGame();
    }
  }

  svg.addEventListener('click', (e) => {
    if (useUnity()) return;
    const target = e.target instanceof Element ? e.target.closest('[data-hole]') : null;
    if (!target) return;
    const idx = Number(target.getAttribute('data-hole'));
    if (!Number.isFinite(idx)) return;
    handleBoardClick(idx);
  });

  grid?.addEventListener('click', (e) => {
    const seatBtn = e.target instanceof Element ? e.target.closest('[data-table][data-seat]') : null;
    if (!seatBtn) return;
    const tableId = Number(seatBtn.getAttribute('data-table'));
    const seat = Number(seatBtn.getAttribute('data-seat'));
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    const p = table.players.find((x) => x.seat === seat);
    const mine = !!(tableState && tableState.you != null && tableState.tableId === tableId);
    if (p) {
      if (mine) {
        haptics?.tap?.();
        showPanel();
      } else if (table.phase === 'lobby') {
        toast?.('这个座位已经有人了', 1800);
      } else {
        toast?.('这张棋桌正在对局中', 1800);
      }
      return;
    }
    if (table.phase !== 'lobby') {
      toast?.('这张棋桌正在对局中，请选择其他棋桌', 2200);
      return;
    }
    haptics?.tap?.();
    send?.({ t: 'chkSit', tableId, seat });
  });

  panelSeats?.addEventListener('click', (e) => {
    const seatBtn = e.target instanceof Element ? e.target.closest('[data-seat].empty') : null;
    if (!seatBtn || !tableState || tableState.phase !== 'lobby') return;
    const seat = Number(seatBtn.getAttribute('data-seat'));
    if (!Number.isInteger(seat)) return;
    haptics?.tap?.();
    send?.({ t: 'chkSit', tableId: tableState.tableId, seat });
  });

  $('chkPanelBack')?.addEventListener('click', () => {
    haptics?.tap?.();
    view = 'hall';
    renderAll();
  });
  $('chkReadyBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    const p = me();
    haptics?.tap?.();
    send?.({ t: 'chkReady', on: !(p && p.ready) });
  });
  $('chkFillBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'chkFillBots' });
  });
  const leaveClick = () => {
    haptics?.tap?.();
    leave();
  };
  $('chkLeaveBtn')?.addEventListener('click', leaveClick);
  $('chkLeaveGame')?.addEventListener('click', leaveClick);
  myTableBtn?.addEventListener('click', () => {
    haptics?.tap?.();
    showPanel();
  });
  winEl?.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.id === 'chkWinBack') {
      haptics?.tap?.();
      view = 'panel';
      renderAll();
    }
  });

  function leave() {
    clearPending();
    if (tableState && tableState.you != null) {
      send?.({ t: 'chkLeave' });
    }
    tableState = null;
    selected = null;
    targets = new Set();
    view = 'hall';
    talkingSeats.clear();
    renderAll();
  }

  return {
    open() {
      isOpen = true;
      send?.({ t: 'chkList' });
      if (tableState && tableState.you != null) {
        if (tableState.phase === 'playing' || tableState.phase === 'ended') view = 'game';
        else if (view === 'hall') view = 'panel';
      } else {
        view = 'hall';
      }
      renderAll();
    },
    close() {
      isOpen = false;
      clearPending();
      selected = null;
      targets = new Set();
      destroyUnity();
    },
    leave,
    showPanel,
    onUnityMessage(raw, source) {
      onUnityMessage(raw, source);
    },
    onTables(msg) {
      tables = Array.isArray(msg.tables) ? msg.tables : [];
      if (tablesBar) tablesBar.dataset.online = String(msg.online ?? '');
      renderAll();
    },
    onState(msg) {
      clearPending();
      const prev = tableState;
      tableState = msg;
      selected = null;
      targets = new Set();
      // 落子 / 吃子 / 轮到你 / 胜负 音效
      try {
        if (msg && prev && prev.tableId === msg.tableId) {
          if (msg.phase === 'playing' && Array.isArray(prev.board) && Array.isArray(msg.board)) {
            const before = prev.board.filter((v) => v !== 0).length;
            const after = msg.board.filter((v) => v !== 0).length;
            const moved = msg.lastMove && JSON.stringify(msg.lastMove) !== JSON.stringify(prev.lastMove);
            if (moved) {
              audio.playSfx(after < before ? 'capture' : 'move');
              if (after < before && msg.you != null && prev.turnSeat !== msg.you && msg.turnSeat === msg.you) {
                // 对方吃子后轮到自己，落子声已足够
              }
            }
            if (msg.turnSeat === msg.you && prev.turnSeat !== msg.you) audio.playSfx('turn');
          } else if (msg.phase === 'playing' && prev.phase === 'lobby') {
            audio.playSfx('turn');
          }
          if (msg.phase === 'ended' && prev.phase !== 'ended' && msg.winnerSeat != null) {
            audio.playSfx(msg.winnerSeat === msg.you ? 'win' : 'lose');
          }
        }
      } catch {}
      if (!msg || msg.you == null) {
        view = 'hall';
      } else {
        const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
        if (msg.phase === 'playing' || msg.phase === 'ended') view = 'game';
        else if (newlySeated || view === 'game') view = 'panel';
      }
      renderAll();
    },
    onLeft() {
      clearPending();
      tableState = null;
      selected = null;
      targets = new Set();
      view = 'hall';
      talkingSeats.clear();
      renderAll();
    },
    handleLogout() {
      clearPending();
      tableState = null;
      selected = null;
      targets = new Set();
      view = 'hall';
      talkingSeats.clear();
      renderAll();
    },
    onRtcState(msg) {
      const seat = Number(msg && msg.seat);
      if (!Number.isFinite(seat)) return;
      if (msg.on) talkingSeats.add(seat);
      else talkingSeats.delete(seat);
      if (view === 'game') renderGame();
      else if (view === 'panel') renderPanel();
      else renderHall();
    },
    getState() {
      return {
        tables,
        tableState,
        view,
        selected,
        targets: [...targets],
        talkingSeats: [...talkingSeats],
        unity: { ready: unityReady, failed: unityFailed, enabled: useUnity() }
      };
    }
  };
}
