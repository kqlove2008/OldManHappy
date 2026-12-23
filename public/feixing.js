// 飞行棋室：6 个大厅 × 4 张棋桌 × 4 个座位；页面负责大厅/面板/骰子/操作，Unity 负责 3D 棋盘与飞机。
import { audio } from './audio.js';
import { avatarImgTag } from './shared/avatars.js';

const SEAT_COUNT = 4;
const LOOP = 52;
const TARGET = 57;
const START = [0, 13, 26, 39];
const FLY = [16, 32];
const SEAT_COLORS = ['#f05a4a', '#ffc340', '#4c8df7', '#37d6c4'];
const SEAT_NAMES = ['红方', '黄方', '蓝方', '绿方'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const avatarHtml = (id) => avatarImgTag(id || 'boy_glasses');
const phaseText = (p) => (p === 'playing' ? '对局中' : p === 'ended' ? '结算中' : '等待中');

const LOOP_COORDS = [
  [2,7],[3,7],[4,7],[5,7],[6,7],[7,6],[7,5],[7,4],[7,3],[7,2],[7,1],[8,1],[9,1],
  [9,2],[9,3],[9,4],[9,5],[9,6],[10,7],[11,7],[12,7],[13,7],[14,7],[15,7],[15,8],[15,9],
  [14,9],[13,9],[12,9],[11,9],[10,9],[9,10],[9,11],[9,12],[9,13],[9,14],[9,15],[8,15],[7,15],
  [7,14],[7,13],[7,12],[7,11],[7,10],[6,9],[5,9],[4,9],[3,9],[2,9],[1,9],[1,8],[1,7]
];
const HOME_COORDS = [
  [[2,8],[3,8],[4,8],[5,8],[6,8],[7,8]],
  [[8,2],[8,3],[8,4],[8,5],[8,6],[8,7]],
  [[14,8],[13,8],[12,8],[11,8],[10,8],[9,8]],
  [[8,14],[8,13],[8,12],[8,11],[8,10],[8,9]]
];
// 机场停机位（16×16 网格坐标）
const HANGAR_SLOTS = [
  [[1.8,1.8],[4.2,1.8],[1.8,4.2],[4.2,4.2]],
  [[11.8,1.8],[14.2,1.8],[11.8,4.2],[14.2,4.2]],
  [[11.8,11.8],[14.2,11.8],[11.8,14.2],[14.2,14.2]],
  [[1.8,11.8],[4.2,11.8],[1.8,14.2],[4.2,14.2]]
];
const FLY_CELLS = new Set();
for (let p = 0; p < 4; p++) for (const f of FLY) FLY_CELLS.add((START[p] + f) % LOOP);

export function createFeixingRoom({ send, toast, haptics, onHallUpdate, onViewChange } = {}) {
  const $ = (id) => document.getElementById(id);
  const hallView = $('fxHallView');
  const panelView = $('fxTablePanel');
  const gameView = $('fxGameView');
  const grid = $('fxTablesGrid');
  const panelSeats = $('fxPanelSeats');
  const onlineEl = $('fxOnlineHint');
  const boardWrap = gameView ? gameView.querySelector('.fx-board-wrap') : null;
  const fallbackCanvas = $('fxFallbackCanvas');
  const overlayEl = $('fxResultOverlay');
  const playersEl = $('fxPlayersList');
  const scoreboardEl = $('fxScoreboard');
  const movesEl = $('fxMoves');
  const diceEl = $('fxDice');
  const myTableBtn = $('btnFxMyTable');

  if (!hallView || !panelView || !gameView) {
    return { open() {}, close() {}, leave() {}, showPanel() {}, onTables() {}, onState() {}, onLeft() {}, handleLogout() {}, onRtcState() {}, getState: () => ({}) };
  }

  let tables = [];
  let tableState = null;
  let view = 'hall';
  let isOpen = false;
  let lastNotifiedView = '';
  let pendingRoll = false;
  let pendingMove = false;
  let pendingTimer = 0;
  let lastDiceSeq = -1;
  let lastSfxMoveSeq = -1;
  const talkingSeats = new Set();

  const me = () => (tableState ? tableState.players.find((p) => p.seat === tableState.you) : null);
  const myTurn = () => {
    if (!tableState || tableState.phase !== 'playing' || tableState.you == null) return false;
    if (tableState.turnSeat !== tableState.you) return false;
    const p = me();
    return !!p && !p.auto;
  };
  const playerAt = (seat) => (tableState ? tableState.players.find((p) => p.seat === seat) : null);

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = 0;
    pendingRoll = false;
    pendingMove = false;
  }

  /* ---------------- 内嵌 Unity WebGL（3D 飞行棋棋盘；失败/超时回退 Canvas 2D 棋盘） ---------------- */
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
    f.className = 'fx-unity-frame';
    f.title = 'Unity 飞行棋 3D 棋盘';
    f.src = 'unity/index.html?v=101';
    f.setAttribute('allow', 'autoplay');
    boardWrap.appendChild(f);
    unityFrame = f;
    unityReady = false;
    unityPendingMsg = null;
    boardWrap.classList.add('unity-on');
    clearTimeout(unityLoadTimer);
    unityLoadTimer = setTimeout(() => {
      if (!unityReady) {
        console.warn('Unity 飞行棋加载超时，回退 2D 棋盘');
        dropUnity();
      }
    }, 45000);
  }

  function dropUnity() {
    if (unityFailed) return;
    unityFailed = true;
    clearTimeout(unityLoadTimer);
    try { unityFrame?.remove(); } catch {}
    unityFrame = null;
    unityReady = false;
    unityPendingMsg = null;
    boardWrap?.classList.remove('unity-on');
    if (isOpen && view === 'game') renderAll();
  }

  function postUnity(obj) {
    const raw = JSON.stringify(obj);
    if (!unityFrame) return;
    unityPendingMsg = raw;
    if (!unityReady) return;
    try { unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: raw }, '*'); } catch {}
  }

  function compactUnityState() {
    const st = tableState;
    if (!st) return null;
    return {
      type: 'fxState',
      phase: st.phase,
      you: st.you,
      turnSeat: st.turnSeat,
      winnerSeat: st.winnerSeat == null ? -1 : st.winnerSeat,
      dice: st.dice,
      legal: Array.isArray(st.legal) ? st.legal : [],
      planes: Array.isArray(st.planes) ? st.planes : null,
      lastRoll: st.lastRoll || null,
      lastMove: st.lastMove || null
    };
  }

  function sendUnityState() {
    if (!tableState || !unityFrame) return;
    const s = compactUnityState();
    if (s) postUnity(s);
  }

  function sendUnityHide() {
    if (!unityFrame || !unityReady) return;
    try { unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: JSON.stringify({ type: 'fxHide' }) }, '*'); } catch {}
  }

  function onUnityMessage(raw, source) {
    if (unityFrame && source && source !== unityFrame.contentWindow) return;
    let msg;
    try { msg = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'loaded') {
      if (!unityFrame) return;
      unityReady = true;
      clearTimeout(unityLoadTimer);
      if (unityPendingMsg) {
        try { unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: unityPendingMsg }, '*'); } catch {}
      }
      if (isOpen && view === 'game') sendUnityState();
      return;
    }
    if (msg.type === 'error') { dropUnity(); return; }
    if (msg.type === 'fxMove') {
      const plane = Number(msg.plane);
      if (Number.isInteger(plane)) doMove(plane);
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

  /* ---------------- 操作 ---------------- */
  function doRoll() {
    if (!myTurn() || pendingRoll || pendingMove || tableState.dice != null) return;
    pendingRoll = true;
    haptics?.tap?.();
    send?.({ t: 'fxRoll' });
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pendingRoll = false; pendingMove = false; pendingTimer = 0; }, 1500);
  }

  function doMove(plane) {
    if (!myTurn() || pendingMove || pendingRoll) return;
    if (tableState.dice == null || !(tableState.legal || []).includes(plane)) return;
    pendingMove = true;
    haptics?.tap?.();
    send?.({ t: 'fxMove', plane });
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pendingRoll = false; pendingMove = false; pendingTimer = 0; }, 1500);
  }

  function seatName(s) { return SEAT_NAMES[s] || `座位${s + 1}`; }

  function seatTags(p, st) {
    const tags = [];
    if (st.you === p.seat) tags.push('<span class="chk-tag me">你</span>');
    if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
    if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
    if (st.phase === 'lobby') {
      if (p.ready) tags.push('<span class="chk-tag ready">已准备</span>');
      else if (!p.isBot) tags.push('<span class="chk-tag">未准备</span>');
    }
    if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
    return tags.join('');
  }

  function renderHall() {
    if (!grid) return;
    grid.innerHTML = tables.map((table) => {
      const mine = tableState && tableState.you != null && tableState.tableId === table.id;
      const phaseCls = table.phase === 'lobby' ? 'wait' : table.phase === 'playing' ? 'playing' : 'ended';
      const seated = table.players.length;
      const canSit = table.phase === 'lobby';
      const seats = [];
      for (let s = 0; s < SEAT_COUNT; s++) {
        const p = table.players.find((x) => x.seat === s);
        if (p) {
          const ready = table.phase === 'lobby' && !!p.ready;
          const tags = [];
          if (p.isBot) tags.push('电脑');
          else if (p.auto) tags.push('托管');
          else if (ready) tags.push('已准备');
          seats.push(`<button type="button" class="chk-table-seat occupied seat-${s}${mine ? ' mine' : ''}${ready ? ' is-ready' : ''}" data-table="${table.id}" data-seat="${s}" data-mine="${mine ? '1' : '0'}">
            <span class="chk-color-dot"></span>
            <span class="chk-seat-avatar">${avatarHtml(p.avatar)}</span>
            <span class="chk-seat-info"><b>${esc(p.name)}</b><small>${tags.join(' · ') || seatName(s)}</small></span>
            ${ready ? '<span class="chk-seat-ready">已准备</span>' : ''}
          </button>`);
        } else {
          seats.push(`<button type="button" class="chk-table-seat empty seat-${s}" data-table="${table.id}" data-seat="${s}" ${canSit ? '' : 'disabled'}>
            <span class="chk-color-dot"></span>
            <span class="chk-seat-empty">空 座 位</span>
          </button>`);
        }
      }
      return `<article class="chk-table-card phase-${phaseCls}${mine ? ' mine' : ''}" data-table="${table.id}">
        <header class="chk-table-card-head">
          <b>飞行棋桌 #${table.tableNo}</b>
          <span class="chk-table-phase ${phaseCls}">${phaseText(table.phase)} · ${seated}/4</span>
        </header>
        <div class="chk-table-felt">
          <div class="chk-table-center">
            <span class="chk-table-emblem">✈</span>
            <small>4 人飞行棋</small>
          </div>
          <div class="chk-table-seats">${seats.join('')}</div>
        </div>
        ${mine ? '<div class="chk-table-mine-tip">我的棋桌 · 点击空位可换座</div>' : ''}
      </article>`;
    }).join('');
  }

  function renderPanel() {
    const st = tableState;
    if (!st || st.you == null) return;
    if ($('fxPanelTitle')) $('fxPanelTitle').textContent = `飞行棋桌 #${st.tableNo}`;
    if ($('fxPanelStatus')) $('fxPanelStatus').textContent = `${phaseText(st.phase)} · ${st.players.length}/4 人`;
    const humans = st.players.filter((p) => !p.isBot);
    const allReady = humans.length > 0 && humans.every((p) => p.ready);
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
          if (st.phase === 'lobby' && !ready && !p.isBot) tags.push('<span class="chk-tag">未准备</span>');
          cards.push(`<div class="chk-panel-seat occupied seat-${s}${mine ? ' me' : ''}${ready ? ' is-ready' : ''}">
            <span class="chk-color-dot"></span>
            <span class="chk-seat-avatar big">${avatarHtml(p.avatar)}</span>
            <b>${esc(p.name)}</b>
            <small>${seatName(s)}</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已准备</span>' : ''}
          </div>`);
        } else {
          cards.push(`<button type="button" class="chk-panel-seat empty seat-${s}" data-seat="${s}" ${st.phase === 'lobby' ? '' : 'disabled'}>
            <span class="chk-color-dot"></span>
            <span class="chk-seat-empty">空 座 位</span>
            <small>${seatName(s)}</small>
          </button>`);
        }
      }
      panelSeats.innerHTML = cards.join('');
    }
    const meP = playerByIdx0(st.you);
    if ($('fxReadyBtn')) {
      $('fxReadyBtn').textContent = meP && meP.ready ? '取消准备' : '准备';
      $('fxReadyBtn').disabled = st.phase !== 'lobby';
    }
    if ($('fxFillBtn')) {
      $('fxFillBtn').disabled = !(st.phase === 'lobby' && allReady && st.players.length < SEAT_COUNT);
      $('fxFillBtn').textContent = st.players.length >= SEAT_COUNT ? '座位已满' : '直接补充人机并开局';
    }
  }
  function playerByIdx0(seat) { return tableState ? tableState.players.find((p) => p.seat === seat) : null; }

  /* ---------------- 2D 回退棋盘 ---------------- */
  function drawFallback(st) {
    if (!fallbackCanvas || !(unityFailed || !useUnity())) return;
    const cvs = fallbackCanvas;
    fallbackCanvas.classList.remove('hidden');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, cvs.clientWidth || 480);
    const px = Math.round(cssW * dpr);
    if (cvs.width !== px || cvs.height !== px) { cvs.width = px; cvs.height = px; }
    const ctx = cvs.getContext('2d');
    const S = px / 16; // 每格像素（16×16 经典十字棋盘）
    const P = (gx, gy) => [(gx) * S, (gy) * S];
    const C = (c, r) => [(c + 0.5) * S, (r + 0.5) * S];
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    // 背景
    const bg = ctx.createRadialGradient(px * 0.5, px * 0.45, px * 0.05, px * 0.5, px * 0.5, px * 0.72);
    bg.addColorStop(0, '#16426f'); bg.addColorStop(0.62, '#0a2244'); bg.addColorStop(1, '#051226');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, px, px);
    // 内场
    rr(S * 0.2, S * 0.2, S * 15.6, S * 15.6, S * 0.5);
    ctx.fillStyle = 'rgba(6,24,48,0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,150,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    // 机场
    for (let seat = 0; seat < 4; seat++) {
      const [hx, hy] = seat === 0 ? [0, 0] : seat === 1 ? [10, 0] : seat === 2 ? [10, 10] : [0, 10];
      rr(hx * S + S * 0.16, hy * S + S * 0.16, S * 5.68, S * 5.68, S * 0.55);
      x.fillStyle = 'rgba(4,16,34,0.42)'; x.fill();
      x.fillStyle = SEAT_COLORS[seat] + '2e'; x.fill();
      ctx.fillStyle = SEAT_COLORS[seat] + '2e'; ctx.fill();
      ctx.strokeStyle = SEAT_COLORS[seat] + 'cc'; ctx.lineWidth = Math.max(1.5, S * 0.07); ctx.stroke();
      for (const [sx, sy] of HANGAR_SLOTS[seat]) {
        const [x, y] = P(sx, sy);
        ctx.beginPath(); ctx.arc(x, y, S * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(3,14,28,0.5)'; ctx.fill();
      }
    }
    // 终点跑道（4 条对角线）
    for (let seat = 0; seat < 4; seat++) {
      HOME_COORDS[seat].forEach(([c, r], i) => {
        const [x, y] = C(c, r);
        rr(x - S * 0.42, y - S * 0.42, S * 0.84, S * 0.84, S * 0.18);
        ctx.fillStyle = SEAT_COLORS[seat] + (i === 5 ? 'ee' : 'aa'); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, S * 0.045); ctx.stroke();
      });
    }
    // 环线格
    for (let i = 0; i < LOOP; i++) {
      const [c, r] = LOOP_COORDS[i];
      const [x, y] = C(c, r);
      const col = SEAT_COLORS[i % 4];
      rr(x - S * 0.4, y - S * 0.4, S * 0.8, S * 0.8, S * 0.16);
      const g = ctx.createLinearGradient(x - S * 0.4, y - S * 0.4, x + S * 0.4, y + S * 0.4);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, S * 0.04); ctx.stroke();
      if (i === 0 || i === 13 || i === 26 || i === 39) {
        ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(S * 0.42)}px "Microsoft YaHei",sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('起', x, y + S * 0.02);
      } else if (FLY_CELLS.has(i)) {
        ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(S * 0.46)}px "Segoe UI Symbol",sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✈', x, y + S * 0.02);
      }
    }
    // 飞机位置
    if (st && Array.isArray(st.planes)) {
      for (let seat = 0; seat < SEAT_COUNT; seat++) {
        const row = st.planes[seat] || [];
        for (let i = 0; i < 4; i++) {
          const prog = row[i];
          let gx, gy;
          if (prog == null || prog < 0) { [gx, gy] = HANGAR_SLOTS[seat][i]; }
          else if (prog <= 51) { const cc = LOOP_COORDS[(START[seat] + prog) % LOOP]; gx = cc[0] + 0.5; gy = cc[1] + 0.5; }
          else { const hc = HOME_COORDS[seat][Math.min(5, prog - 52)]; gx = hc[0] + 0.5; gy = hc[1] + 0.5; }
          const x = gx * S, y = gy * S;
          // 叠子时稍微错开显示
          const stack = st.planes[seat].slice(0, i).filter((v) => v === prog && prog != null && prog >= 0).length;
          const ox = stack * S * 0.1, oy = -stack * S * 0.08;
          const px2 = x + ox, py2 = y + oy;
          ctx.beginPath(); ctx.arc(px2, py2, S * 0.33, 0, Math.PI * 2);
          ctx.fillStyle = SEAT_COLORS[seat]; ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, S * 0.07); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(S * 0.34)}px "Segoe UI Symbol",sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✈', px2, py2 + S * 0.02);
          if (st.phase === 'playing' && st.turnSeat === st.you && st.dice != null && (st.legal || []).includes(i) && st.turnSeat === seat) {
            ctx.beginPath(); ctx.arc(px2, py2, S * 0.48, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = Math.max(2, S * 0.09); ctx.stroke();
          }
        }
      }
    }
  }

  /* ---------------- 游戏视图 ---------------- */
  function moveLabel(m) {
    const st = tableState;
    if (!m) return '';
    if (m.launch) return `${m.plane + 1}号机 起飞`;
    let s = `${m.plane + 1}号机 前进${m.roll}格`;
    if (m.flyTo != null) s += ' + 飞棋12格';
    else if (m.jumpTo != null) s += ' + 跳格4格';
    if (m.captures && m.captures.length) s += ` · 撞${m.captures.length}机`;
    return s;
  }

  function lastNoteText(m, roll) {
    if (!m) return '掷出 6 点可起飞并再投一次';
    if (m.type === 'tripleSix') return '连续三次掷出 6 点！己方所有飞机返回机场';
    if (m.type === 'noMove') return `掷出 ${m.roll || roll || '?'} 点，无棋可走，轮到下家`;
    if (m.type === 'move') {
      const parts = [];
      if (m.launch) parts.push('飞机起飞！');
      else if (m.flyTo != null) parts.push(`飞棋！前进 ${m.roll} 格并直飞 12 格`);
      else if (m.jumpTo != null) parts.push(`跳格！前进 ${m.roll} 格并跳 4 格`);
      else parts.push(`前进 ${m.roll} 格`);
      if (m.captures && m.captures.length) parts.push(`撞子！${m.captures.length} 架对手飞机回机场`);
      if (m.to === TARGET) parts.push(`${m.plane + 1}号机到达终点`);
      if (m.extra) parts.push('掷出 6 点，再投一次');
      return parts.join(' · ');
    }
    return '';
  }

  function renderGame() {
    const st = tableState;
    if (!st) return;
    const myTurnNow = myTurn();
    if (playersEl) {
      playersEl.innerHTML = st.players.slice().sort((a, b) => a.seat - b.seat).map((p) => {
        const active = st.phase === 'playing' && st.turnSeat === p.seat;
        const winner = st.phase === 'ended' && st.winnerSeat === p.seat;
        const tags = [];
        if (p.seat === st.you) tags.push('<span class="fx-player-tag me">你</span>');
        if (p.isBot) tags.push('<span class="fx-player-tag bot">电脑</span>');
        if (p.auto && !p.isBot) tags.push('<span class="fx-player-tag auto">托管</span>');
        if (active) tags.push('<span class="fx-player-tag turn">行动中</span>');
        if (winner) tags.push('<span class="fx-player-tag win">获胜</span>');
        if (talkingSeats.has(p.seat)) tags.push('<span class="fx-player-tag turn">🎙 说话中</span>');
        const row = st.planes ? st.planes[p.seat] || [] : [];
        const dots = row.map((v) => {
          const cls = v === TARGET ? 'home' : v >= 0 ? 'on' : '';
          return `<i class="${cls}" style="background:${SEAT_COLORS[p.seat]};color:${SEAT_COLORS[p.seat]}"></i>`;
        }).join('');
        return `<div class="fx-player-row seat-${p.seat}${active ? ' active' : ''}${winner ? ' winner' : ''}${p.seat === st.you ? ' me' : ''}">
          <span class="fx-player-avatar">${avatarHtml(p.avatar)}</span>
          <div class="fx-player-info"><b>${esc(p.name)}${tags.join('')}</b><small>${seatName(p.seat)} · 到达 ${p.finished || 0}/4 <span class="fx-plane-dots">${dots}</span></small></div>
          <span class="fx-player-done">${winner ? '🏆' : `${p.finished || 0}/4`}</span>
        </div>`;
      }).join('');
    }
    if (scoreboardEl) {
      scoreboardEl.innerHTML = st.players.slice().sort((a, b) => a.seat - b.seat).map((p) => {
        const winner = st.phase === 'ended' && st.winnerSeat === p.seat;
        return `<span class="fx-score-chip${p.seat === st.you ? ' me' : ''}${winner ? ' winner' : ''}">
          <span class="fx-score-avatar">${avatarHtml(p.avatar)}</span><b>${esc(p.name)}</b><i>${p.finished || 0}/4</i>
        </span>`;
      }).join('');
    }
    const turnP = st.turnSeat != null ? st.players.find((p) => p.seat === st.turnSeat) : null;
    if ($('fxTurnDot')) $('fxTurnDot').className = `fx-turn-dot seat-${st.turnSeat != null ? st.turnSeat : 0}`;
    if ($('fxTurnName')) {
      if (st.phase === 'ended') $('fxTurnName').textContent = '本局结束';
      else if (st.phase !== 'playing') $('fxTurnName').textContent = '等待开局';
      else if (st.turnSeat === st.you) $('fxTurnName').textContent = '轮到你行动';
      else $('fxTurnName').textContent = turnP ? `等待 ${turnP.name}` : '等待行动';
    }
    // 骰子
    const lr = st.lastRoll;
    if (lr && lr.seq !== lastDiceSeq) {
      lastDiceSeq = lr.seq;
      if (diceEl) {
        diceEl.dataset.value = String(lr.value);
        diceEl.classList.remove('rolling');
        void diceEl.offsetWidth;
        diceEl.classList.add('rolling');
      }
    }
    if (diceEl && lr && st.dice == null && st.phase !== 'playing') diceEl.dataset.value = String(lr.value);
    // 提示
    const auto = me()?.auto;
    let hint = '轮到你掷骰子';
    if (st.phase === 'ended') hint = '本局结束，即将自动回到棋桌大厅';
    else if (st.phase !== 'playing') hint = '等待所有玩家准备';
    else if (myTurnNow) {
      hint = pendingRoll || pendingMove ? '正在提交行动…' : st.dice == null ? '轮到你了：点击「投掷骰子」' : `掷出 ${st.dice} 点：点击棋盘上高亮的飞机，或点下方按钮`;
    } else if (st.turnSeat === st.you && auto) hint = '托管中：自动掷骰与移动飞机…';
    else if (turnP) hint = `${turnP.name} 正在行动…`;
    if ($('fxDiceHint')) {
      $('fxDiceHint').textContent = st.phase === 'ended' ? '本局结束' : st.phase !== 'playing' ? '准备开局' : myTurnNow ? (st.dice == null ? '轮到你了，投骰子' : `掷出 ${st.dice} 点，请选择飞机`) : (st.dice == null ? (turnP ? `${turnP.name} 投骰中…` : '等待行动') : `${turnP ? turnP.name : '对手'} 选择飞机…`);
    }
    if ($('fxLastNote')) $('fxLastNote').textContent = lastNoteText(st.lastMove, st.dice);
    if ($('fxActionHint')) $('fxActionHint').textContent = hint;
    // 投骰子按钮
    const rollBtn = $('fxRollBtn');
    if (rollBtn) {
      rollBtn.disabled = !(st.phase === 'playing' && myTurnNow && st.dice == null && !pendingRoll && !pendingMove);
      rollBtn.textContent = st.phase === 'playing' && myTurnNow && st.dice != null ? '请点击飞机' : myTurnNow ? '投掷骰子' : '等待对手';
    }
    // 可选飞机按钮
    if (movesEl) {
      if (st.phase === 'playing' && myTurnNow && st.dice != null && (st.legalMoves || []).length) {
        movesEl.innerHTML = st.legalMoves.map((m) => `<button type="button" class="fx-move-btn" data-plane="${m.plane}">${esc(moveLabel(m))}</button>`).join('');
      } else movesEl.innerHTML = '';
    }
    // 结算浮层
    if (overlayEl) {
      if (st.phase === 'ended' && st.winnerSeat != null) {
        const won = st.winnerSeat === st.you;
        const wp = st.players.find((p) => p.seat === st.winnerSeat);
        overlayEl.classList.remove('hidden');
        overlayEl.innerHTML = `<div class="fx-result-card">
          <div class="fx-result-emoji">${won ? '🏆✈️' : '🛬'}</div>
          <b>${won ? '恭喜获胜！' : `${esc(wp ? wp.name : '对手')} 获胜`}</b>
          <small>所有 4 架飞机均抵达终点 · 稍后自动回到棋桌大厅</small>
        </div>`;
      } else {
        overlayEl.classList.add('hidden');
        overlayEl.innerHTML = '';
      }
    }
    drawFallback(st);
  }

  function syncViews() {
    if (!hallView || !panelView || !gameView) return;
    const seated = !!(tableState && tableState.you != null);
    if (!seated) view = 'hall';
    if ((view === 'panel' || view === 'game') && !seated) view = 'hall';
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
    syncUnity();
    onHallUpdate?.(tables, tableState);
  }

  function showPanel() {
    if (!tableState || tableState.you == null) view = 'hall';
    else if (tableState.phase === 'lobby') view = 'panel';
    else view = 'game';
    renderAll();
  }

  function leave() {
    clearPending();
    if (tableState && tableState.you != null) send?.({ t: 'fxLeave' });
    tableState = null;
    view = 'hall';
    talkingSeats.clear();
    renderAll();
  }

  /* ---------------- 事件 ---------------- */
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
      if (mine) { haptics?.tap?.(); showPanel(); }
      else if (table.phase === 'lobby') toast?.('这个座位已经有人了', 1800);
      else toast?.('这张棋桌正在对局中', 1800);
      return;
    }
    if (table.phase !== 'lobby') { toast?.('这张棋桌正在对局中，请选择其他棋桌', 2200); return; }
    haptics?.tap?.();
    send?.({ t: 'fxSit', tableId, seat });
  });

  panelSeats?.addEventListener('click', (e) => {
    const seatBtn = e.target instanceof Element ? e.target.closest('[data-seat].empty') : null;
    if (!seatBtn || !tableState || tableState.phase !== 'lobby') return;
    const seat = Number(seatBtn.getAttribute('data-seat'));
    if (!Number.isInteger(seat)) return;
    haptics?.tap?.();
    send?.({ t: 'fxSit', tableId: tableState.tableId, seat });
  });

  movesEl?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-plane]') : null;
    if (!btn) return;
    doMove(Number(btn.getAttribute('data-plane')));
  });

  $('fxPanelBack')?.addEventListener('click', () => { haptics?.tap?.(); view = 'hall'; renderAll(); });
  $('fxReadyBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    const p = me();
    haptics?.tap?.();
    send?.({ t: 'fxReady', on: !(p && p.ready) });
  });
  $('fxFillBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'fxFillBots' });
  });
  const leaveClick = () => { haptics?.tap?.(); leave(); };
  $('fxLeaveBtn')?.addEventListener('click', leaveClick);
  $('fxLeaveGame')?.addEventListener('click', leaveClick);
  myTableBtn?.addEventListener('click', () => { haptics?.tap?.(); showPanel(); });
  $('fxRollBtn')?.addEventListener('click', doRoll);

  return {
    open() {
      isOpen = true;
      send?.({ t: 'fxList' });
      if (tableState && tableState.you != null) {
        if (tableState.phase === 'lobby') view = view === 'hall' ? 'panel' : view;
        else view = 'game';
      } else view = 'hall';
      renderAll();
    },
    close() {
      isOpen = false;
      clearPending();
      sendUnityHide();
    },
    leave,
    showPanel,
    onUnityMessage(raw, source) { onUnityMessage(raw, source); },
    onTables(msg) {
      tables = Array.isArray(msg.tables) ? msg.tables : [];
      if (onlineEl) onlineEl.textContent = typeof msg.online === 'number' ? `在线 ${msg.online}` : '';
      renderAll();
    },
    onState(msg) {
      clearPending();
      const prev = tableState;
      tableState = msg;
      try {
        if (msg && prev && prev.tableId === msg.tableId && msg.phase === 'playing') {
          if (msg.lastRoll && msg.lastRoll.seq !== prev.lastRoll?.seq) {
            audio.playSfx('click');
            haptics?.tap?.();
          }
          const lm = msg.lastMove;
          if (lm && lm.seq !== prev.lastMove?.seq && lm.seq !== lastSfxMoveSeq) {
            lastSfxMoveSeq = lm.seq;
            if (lm.type === 'tripleSix') { audio.playSfx('foul'); haptics?.lose?.(); }
            else if (lm.type === 'noMove') audio.playSfx('pass');
            else if (lm.type === 'move') {
              const n = (lm.captured || []).length;
              if (n > 0) { audio.playSfx('capture'); haptics?.bomb?.(); }
              else if (lm.flyTo != null) audio.playSfx('pot');
              else if (lm.jumpTo != null) audio.playSfx('clack');
              else audio.playSfx('move');
              if (lm.win) audio.playSfx(lm.seat === msg.you ? 'win' : 'lose');
            }
          }
          if (msg.turnSeat === msg.you && prev.turnSeat !== msg.you) audio.playSfx('turn');
        } else if (msg && msg.phase === 'playing' && (!prev || prev.phase !== 'playing')) {
          audio.playSfx('turn');
        }
      } catch {}
      if (!msg || msg.you == null) {
        view = 'hall';
      } else {
        const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
        if (msg.phase === 'lobby') {
          if (newlySeated) view = 'panel';
          else if (view === 'game') view = 'panel';
        } else {
          view = 'game';
        }
      }
      renderAll();
    },
    onLeft() {
      clearPending();
      tableState = null;
      view = 'hall';
      talkingSeats.clear();
      renderAll();
    },
    handleLogout() {
      clearPending();
      tableState = null;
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
      return { tables, tableState, view, talkingSeats: [...talkingSeats], unity: { ready: unityReady, failed: unityFailed, enabled: useUnity() } };
    }
  };
}
