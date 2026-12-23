// 斗兽棋室：6 个大厅 × 4 张 3D 兽棋桌 × 2 个座位（红方在下先手，蓝方在上）。
import { avatarById } from './shared/avatars.js';
import { audio } from './audio.js';

const COLS = 7;
const ROWS = 9;
const SEAT_COUNT = 2;
const RANK_CHAR = { 1: '鼠', 2: '猫', 3: '狗', 4: '狼', 5: '豹', 6: '虎', 7: '狮', 8: '象' };
const RED_DEN = 8 * COLS + 3;
const BLUE_DEN = 3;
const BLUE_TRAPS = new Set([0 * COLS + 2, 0 * COLS + 4, 1 * COLS + 3]);
const RED_TRAPS = new Set([8 * COLS + 2, 8 * COLS + 4, 7 * COLS + 3]);
const WATER = new Set();
for (const r of [3, 4, 5]) for (const c of [1, 2, 4, 5]) WATER.add(r * COLS + c);
const SIDE_NAME = ['红方', '蓝方'];

const rankOf = (v) => ((v - 1) % 8) + 1;
const sideOf = (v) => Math.floor((v - 1) / 8);
const avatarEmoji = (id) => avatarById(id || 'tiger').emoji;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const phaseText = (phase) => (phase === 'playing' ? '对局中' : phase === 'ended' ? '结算中' : '等待中');

export function createDoushouRoom({ send, toast, haptics, onHallUpdate, onViewChange } = {}) {
  const $ = (id) => document.getElementById(id);
  const hallView = $('dsHallView');
  const panelView = $('dsTablePanel');
  const gameView = $('dsGameView');
  const grid = $('dsTablesGrid');
  const panelSeats = $('dsPanelSeats');
  const boardEl = $('dsBoard');
  const boardWrap = boardEl ? boardEl.closest('.ds-board-wrap') : null;
  const playersEl = $('dsPlayers');
  const overlayEl = $('dsResultOverlay');
  const myTableBtn = $('btnDsMyTable');
  const onlineEl = $('dsOnlineHint');

  if (!hallView || !panelView || !gameView) {
    return { open() {}, close() {}, leave() {}, showPanel() {}, onTables() {}, onState() {}, onLeft() {}, handleLogout() {}, onRtcState() {}, getState: () => ({}) };
  }

  let tables = [];
  let tableState = null;
  let view = 'hall';
  let selected = null;
  let targets = new Set();
  let pending = false;
  let pendingTimer = 0;
  let lastNotifiedView = '';
  let dismissedEnded = false;
  const talkingSeats = new Set();

  const myPlayer = () => (tableState ? tableState.players.find((p) => p.seat === tableState.you) : null);

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = 0;
    pending = false;
  }

  /* ---------------- 内嵌 Unity WebGL（斗兽棋棋盘；失败自动回退网页棋盘） ---------------- */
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
    f.className = 'ds-unity-frame';
    f.title = 'Unity 斗兽棋 3D 棋盘';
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
        console.warn('Unity 斗兽棋加载超时，回退网页棋盘');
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
    if (view === 'game') renderAll();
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
      type: 'dsState',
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
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: JSON.stringify({ type: 'dsHide' }) }, '*');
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
      if (view === 'game') sendUnityState();
      return;
    }
    if (!useUnity()) return;
    if (msg.type === 'dsMove') {
      if (!tableState || tableState.phase !== 'playing' || tableState.turnSeat !== tableState.you || pending) return;
      const from = Number(msg.from), to = Number(msg.to);
      if (!Number.isInteger(from) || !Number.isInteger(to)) return;
      pending = true;
      haptics?.tap?.();
      send?.({ t: 'dsMove', from, to });
      if (pendingTimer) clearTimeout(pendingTimer);
      pendingTimer = setTimeout(() => {
        pending = false;
        pendingTimer = 0;
      }, 1600);
    }
  }

  function syncUnity() {
    if (!useUnity()) return;
    if (view === 'game') {
      ensureUnityFrame();
      if (unityReady) sendUnityState();
    } else {
      sendUnityHide();
    }
  }

  /* ---------------- 大厅 ---------------- */
  function renderHall() {
    if (!grid) return;
    grid.innerHTML = tables
      .map((table) => {
        const mine = !!(tableState && tableState.you != null && tableState.tableId === table.id);
        const phaseCls = table.phase === 'lobby' ? 'wait' : table.phase === 'ended' ? 'ended' : 'playing';
        const seats = [];
        for (let s = 0; s < SEAT_COUNT; s++) {
          const p = table.players.find((x) => x.seat === s);
          const sideCls = s === 0 ? 'ds-red-seat' : 'ds-blue-seat';
          if (p) {
            const ready = table.phase === 'lobby' && p.ready;
            seats.push(`<button type="button" class="chk-table-seat ds-table-seat occupied seat-${s} ${sideCls}${mine ? ' mine' : ''}${ready ? ' is-ready' : ''}" data-table="${table.id}" data-seat="${s}">
              <span class="chk-color-dot"></span>
              <span class="chk-seat-avatar">${esc(avatarEmoji(p.avatar))}</span>
              <span class="chk-seat-info"><b>${esc(p.name)}</b><small>${SIDE_NAME[s]}${p.isBot ? ' · 电脑' : ready ? ' · 已就绪' : ''}</small></span>
              ${ready ? '<span class="chk-seat-ready">已就绪</span>' : ''}
            </button>`);
          } else {
            seats.push(`<button type="button" class="chk-table-seat ds-table-seat empty seat-${s} ${sideCls}" data-table="${table.id}" data-seat="${s}" ${table.phase === 'lobby' ? '' : 'disabled'}>
              <span class="chk-color-dot"></span><span class="chk-seat-empty">＋ ${SIDE_NAME[s]}空位</span>
            </button>`);
          }
        }
        return `<article class="chk-table-card ds-table-card phase-${phaseCls}${mine ? ' mine' : ''}">
          <header class="chk-table-card-head"><b>斗兽棋桌 #${table.tableNo}</b><span class="chk-table-phase ${phaseCls}">${phaseText(table.phase)} · ${table.players.length}/2</span></header>
          <div class="chk-table-felt ds-table-felt">
            <div class="chk-table-seats ds-table-seats">${seats.join('')}</div>
          </div>
          ${mine ? '<div class="chk-table-mine-tip">我的棋桌 · 点击回到棋桌</div>' : ''}
        </article>`;
      })
      .join('');
  }

  /* ---------------- 等待面板 ---------------- */
  function renderPanel() {
    const st = tableState;
    if (!st || st.you == null) return;
    if ($('dsPanelTitle')) $('dsPanelTitle').textContent = `斗兽棋桌 #${st.tableNo}`;
    if ($('dsPanelStatus')) $('dsPanelStatus').textContent = `${phaseText(st.phase)} · ${st.players.length}/2 人`;
    if (panelSeats) {
      const cards = [];
      for (let s = 0; s < SEAT_COUNT; s++) {
        const p = st.players.find((x) => x.seat === s);
        const mine = p && p.seat === st.you;
        const sideCls = s === 0 ? 'ds-red-seat' : 'ds-blue-seat';
        if (p) {
          const ready = st.phase === 'lobby' && !!p.ready;
          const tags = [];
          if (mine) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (st.phase === 'lobby' && !ready && !p.isBot) tags.push('<span class="chk-tag">未准备</span>');
          cards.push(`<div class="chk-panel-seat occupied seat-${s} ${sideCls}${mine ? ' me' : ''}${ready ? ' is-ready' : ''}">
            <span class="chk-color-dot"></span>
            <span class="chk-seat-avatar big">${esc(avatarEmoji(p.avatar))}</span>
            <b>${esc(p.name)}</b>
            <small>${SIDE_NAME[s]}${s === 0 ? ' · 先手' : ''}</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已就绪</span>' : ''}
          </div>`);
        } else {
          cards.push(`<button type="button" class="chk-panel-seat empty seat-${s} ${sideCls}" data-seat="${s}" ${st.phase === 'lobby' ? '' : 'disabled'}>
            <span class="chk-color-dot"></span><span class="chk-seat-empty">＋ ${SIDE_NAME[s]}空位</span><small>${s === 0 ? '红方 · 先手' : '蓝方'}</small>
          </button>`);
        }
      }
      panelSeats.innerHTML = cards.join('');
    }
    const p = myPlayer();
    if ($('dsReadyBtn')) {
      const btn = $('dsReadyBtn');
      btn.textContent = p && p.ready ? '取消准备' : '准备';
      btn.classList.toggle('primary', !(p && p.ready));
      btn.classList.toggle('ghost', !!(p && p.ready));
      btn.disabled = st.phase !== 'lobby';
    }
    if ($('dsFillBtn')) {
      const btn = $('dsFillBtn');
      btn.textContent = '直接补充人机并开局';
      const humans = st.players.filter((x) => !x.isBot);
      btn.disabled = st.phase !== 'lobby' || st.players.length >= SEAT_COUNT || !(humans.length > 0 && humans.every((x) => x.ready));
    }
    if ($('dsLeaveBtn')) $('dsLeaveBtn').disabled = false;
  }

  /* ---------------- 对局界面 ---------------- */
  function targetSet(st) {
    if (!selected || !st || st.phase !== 'playing') return new Set();
    return new Set((st.legal || []).filter((m) => m.from === selected).map((m) => m.to));
  }

  function renderBoard(st) {
    if (!boardEl) return;
    const board = st.board || [];
    const tSet = targetSet(st);
    const cells = [];
    for (let i = 0; i < ROWS * COLS; i++) {
      const v = board[i];
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      const cls = ['ds-cell'];
      if (WATER.has(i)) cls.push('ds-water');
      if (i === RED_DEN) cls.push('ds-den', 'ds-den-red');
      else if (i === BLUE_DEN) cls.push('ds-den', 'ds-den-blue');
      else if (RED_TRAPS.has(i)) cls.push('ds-trap', 'ds-trap-red');
      else if (BLUE_TRAPS.has(i)) cls.push('ds-trap', 'ds-trap-blue');
      if (st.lastMove && (st.lastMove.from === i || st.lastMove.to === i)) cls.push('ds-last');
      if (tSet.has(i)) cls.push('ds-target');
      if (selected === i) cls.push('ds-selected');
      let inner = '';
      if (i === RED_DEN || i === BLUE_DEN) inner += `<span class="ds-mark">穴</span>`;
      else if (RED_TRAPS.has(i) || BLUE_TRAPS.has(i)) inner += `<span class="ds-mark">陷</span>`;
      if (v) {
        const side = sideOf(v);
        const rank = rankOf(v);
        inner += `<span class="ds-piece side-${side} rank-${rank}" title="${side === 0 ? '红方' : '蓝方'} · ${RANK_CHAR[rank]}">${RANK_CHAR[rank]}</span>`;
      }
      if (tSet.has(i)) inner += '<span class="ds-target-dot"></span>';
      cells.push(`<div class="${cls.join(' ')}" data-idx="${i}" role="gridcell" aria-label="第${r + 1}行第${c + 1}列">${inner}</div>`);
    }
    boardEl.innerHTML = cells.join('');
  }

  function capturedOf(board, seat) {
    const alive = new Set();
    for (const v of board || []) if (v && sideOf(v) === seat) alive.add(rankOf(v));
    const lost = [];
    for (let rank = 1; rank <= 8; rank++) if (!alive.has(rank)) lost.push(rank);
    return lost;
  }

  function renderGame() {
    const st = tableState;
    if (!st) return;
    renderBoard(st);
    const you = st.you;
    const me = myPlayer();
    const myTurn = st.phase === 'playing' && st.turnSeat === you && !(me && me.auto);
    const viewSide = you === 0 ? 0 : 1;

    if ($('dsTurnName')) {
      if (st.phase === 'ended' && st.winnerSeat === -1) {
        $('dsTurnName').textContent = '和棋';
      } else if (st.phase === 'ended' && st.winnerSeat != null) {
        const w = st.players.find((p) => p.seat === st.winnerSeat);
        $('dsTurnName').textContent = `${SIDE_NAME[st.winnerSeat]}${w && w.seat === you ? '（你）' : ''}获胜`;
      } else if (st.phase === 'playing') {
        const t = st.players.find((p) => p.seat === st.turnSeat);
        $('dsTurnName').textContent = `${SIDE_NAME[st.turnSeat]}走棋${st.turnSeat === you ? '（你）' : ''}${t && t.auto && !t.isBot ? ' · 托管中' : ''}`;
      } else {
        $('dsTurnName').textContent = '等待开局';
      }
    }
    if ($('dsScoreboard')) {
      $('dsScoreboard').innerHTML = st.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const side = p.seat === 0 ? 'red' : 'blue';
          return `<span class="ds-score-chip ds-${side}${p.seat === you ? ' me' : ''}${st.phase === 'ended' && st.winnerSeat === p.seat ? ' winner' : ''}">
            <span class="ds-score-avatar">${esc(avatarEmoji(p.avatar))}</span>
            <b>${esc(p.name)}</b>
            <i>${SIDE_NAME[p.seat]}${p.seat === you ? '（你）' : ''}</i>
            <em>${p.pieces} 子</em>
          </span>`;
        })
        .join('');
    }
    if (playersEl) {
      playersEl.innerHTML = st.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const isTurn = st.phase === 'playing' && st.turnSeat === p.seat;
          const isWinner = st.phase === 'ended' && st.winnerSeat === p.seat;
          const side = p.seat === 0 ? 'red' : 'blue';
          const tags = [];
          if (p.seat === you) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (isTurn) tags.push('<span class="chk-tag turn">走棋中</span>');
          if (isWinner) tags.push('<span class="chk-tag ready">获胜</span>');
          const lost = capturedOf(st.board, p.seat).map((rank) => `<span class="ds-lost-chip">${RANK_CHAR[rank]}</span>`).join('');
          return `<div class="ds-player-card ds-${side}${p.seat === you ? ' me' : ''}${isTurn ? ' active' : ''}${isWinner ? ' winner' : ''}">
            <span class="ds-player-avatar">${esc(avatarEmoji(p.avatar))}</span>
            <div class="ds-player-info">
              <div class="ds-player-line"><b>${esc(p.name)}</b>${tags.join('')}</div>
              <small>${SIDE_NAME[p.seat]} · ${p.pieces} 颗棋子${lost ? ` · 已失：${lost}` : ''}</small>
            </div>
          </div>`;
        })
        .join('');
    }
    if ($('dsActionHint')) {
      let txt = '';
      if (st.phase === 'playing') {
        if (me && me.auto) txt = '托管中，自动走棋…';
        else if (!myTurn) txt = `等待 ${SIDE_NAME[st.turnSeat]} 走棋…`;
        else if (selected != null) txt = '点击绿色标记落子';
        else txt = '点击你的棋子选择，再点落点移动／吃子';
      } else if (st.phase === 'ended') txt = '本局结束';
      $('dsActionHint').textContent = txt;
    }
    if (overlayEl) {
      const show = st.phase === 'ended' && st.winnerSeat != null && !dismissedEnded;
      if (show) {
        const isDraw = st.winnerSeat === -1;
        const w = st.players.find((p) => p.seat === st.winnerSeat);
        const win = st.winnerSeat === you;
        overlayEl.classList.remove('hidden');
        overlayEl.innerHTML = `<div class="ds-result-card">
          <span class="ds-result-emoji">${isDraw ? '🤝' : win ? '🏆' : '🐾'}</span>
          <b>${isDraw ? '本局和棋' : `${SIDE_NAME[st.winnerSeat]}${w && w.seat === you ? '（你）' : ''} 获胜！`}</b>
          <small>${isDraw ? '长时间无吃子，双方握手言和' : `${st.winnerSeat === 0 ? '红方先手' : '蓝方'}赢得本局`}</small>
          <button type="button" class="btn primary" id="dsResultBack">返回棋桌</button>
        </div>`;
      } else {
        overlayEl.classList.add('hidden');
        overlayEl.innerHTML = '';
      }
    }
  }

  function syncViews() {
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
    else if (overlayEl) {
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
    }
    syncUnity();
    onHallUpdate?.(tables, tableState);
  }

  function showPanel() {
    if (!tableState || tableState.you == null) view = 'hall';
    else if (tableState.phase === 'playing') view = 'game';
    else view = 'panel';
    renderAll();
  }

  function leave() {
    clearPending();
    if (tableState && tableState.you != null) send?.({ t: 'dsLeave' });
    tableState = null;
    view = 'hall';
    selected = null;
    targets = new Set();
    dismissedEnded = false;
    talkingSeats.clear();
    renderAll();
  }

  /* ---------------- 事件 ---------------- */
  const pickSeat = (tableId, seat) => {
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    const p = table.players.find((x) => x.seat === seat);
    const mine = !!(tableState && tableState.you != null && tableState.tableId === tableId);
    if (p) {
      if (mine) showPanel();
      else if (table.phase === 'lobby') toast?.('这个座位已经有人了', 1800);
      else toast?.('这张棋桌正在对局中', 1800);
      return;
    }
    if (table.phase !== 'lobby') {
      toast?.('这张棋桌正在对局中，请选择其他棋桌', 2200);
      return;
    }
    haptics?.tap?.();
    send?.({ t: 'dsSit', tableId, seat });
  };

  grid?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-table][data-seat]') : null;
    if (!btn) return;
    pickSeat(Number(btn.dataset.table), Number(btn.dataset.seat));
  });
  panelSeats?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-seat].empty') : null;
    if (!btn || !tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'dsSit', tableId: tableState.tableId, seat: Number(btn.dataset.seat) });
  });
  boardEl?.addEventListener('click', (e) => {
    if (useUnity()) return;
    const cell = e.target instanceof Element ? e.target.closest('[data-idx]') : null;
    if (!cell || !tableState || tableState.phase !== 'playing' || pending) return;
    if (tableState.turnSeat !== tableState.you) return;
    const me = myPlayer();
    if (!me || me.auto) return;
    const idx = Number(cell.dataset.idx);
    if (!Number.isInteger(idx)) return;
    const v = (tableState.board || [])[idx] || 0;
    if (v && sideOf(v) === tableState.you) {
      selected = selected === idx ? null : idx;
      targets = targetSet(tableState);
      audio.playSfx(selected === idx ? 'select' : 'deselect');
      haptics?.tap?.();
      renderGame();
      return;
    }
    if (selected != null && targets.has(idx)) {
      pending = true;
      haptics?.tap?.();
      send?.({ t: 'dsMove', from: selected, to: idx });
      pendingTimer = setTimeout(() => {
        pending = false;
        pendingTimer = 0;
      }, 1600);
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
  });

  $('dsPanelBack')?.addEventListener('click', () => {
    haptics?.tap?.();
    view = 'hall';
    renderAll();
  });
  $('dsReadyBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    const me = myPlayer();
    haptics?.tap?.();
    send?.({ t: 'dsReady', on: !(me && me.ready) });
  });
  $('dsFillBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'dsFillBots' });
  });
  const leaveClick = () => {
    haptics?.tap?.();
    leave();
  };
  $('dsLeaveBtn')?.addEventListener('click', leaveClick);
  $('dsLeaveGame')?.addEventListener('click', leaveClick);
  myTableBtn?.addEventListener('click', () => {
    haptics?.tap?.();
    showPanel();
  });
  overlayEl?.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.id === 'dsResultBack') {
      haptics?.tap?.();
      dismissedEnded = true;
      view = 'panel';
      renderAll();
    }
  });

  return {
    open() {
      send?.({ t: 'dsList' });
      if (tableState && tableState.you != null) {
        if (tableState.phase === 'playing' || tableState.phase === 'ended') view = 'game';
        else if (view === 'hall') view = 'panel';
      } else view = 'hall';
      renderAll();
    },
    close() {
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
      if (onlineEl) onlineEl.textContent = typeof msg.online === 'number' ? `在线 ${msg.online}` : '';
      renderAll();
    },
    onState(msg) {
      clearPending();
      const prev = tableState;
      tableState = msg;
      selected = null;
      targets = new Set();
      dismissedEnded = false;
      // 落子 / 吃子 / 轮到你 / 胜负 音效
      try {
        if (msg && prev && prev.tableId === msg.tableId) {
          if (msg.phase === 'playing' && Array.isArray(prev.board) && Array.isArray(msg.board)) {
            const before = prev.board.filter((v) => v !== 0).length;
            const after = msg.board.filter((v) => v !== 0).length;
            const moved = msg.lastMove && JSON.stringify(msg.lastMove) !== JSON.stringify(prev.lastMove);
            if (moved) audio.playSfx(after < before ? 'capture' : 'move');
            if (msg.turnSeat === msg.you && prev.turnSeat !== msg.you) audio.playSfx('turn');
          } else if (msg.phase === 'playing' && prev.phase === 'lobby') {
            audio.playSfx('turn');
          }
          if (msg.phase === 'ended' && prev.phase !== 'ended' && msg.winnerSeat != null) {
            audio.playSfx(msg.winnerSeat === msg.you ? 'win' : msg.winnerSeat === -1 ? 'pass' : 'lose');
          }
        }
      } catch {}
      if (!msg || msg.you == null) view = 'hall';
      else {
        const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
        if (msg.phase === 'playing') view = 'game';
        else if (msg.phase === 'ended') {
          if (newlySeated) view = 'game';
          else if (view !== 'panel') view = 'game';
        } else if (msg.phase === 'lobby') {
          if (newlySeated || view === 'game') view = 'panel';
        }
      }
      renderAll();
    },
    onLeft() {
      clearPending();
      tableState = null;
      view = 'hall';
      selected = null;
      targets = new Set();
      dismissedEnded = false;
      talkingSeats.clear();
      renderAll();
    },
    handleLogout() {
      clearPending();
      tableState = null;
      view = 'hall';
      selected = null;
      targets = new Set();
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
