// 老头乐新棋牌室：象棋 / 五子棋 / 围棋 / 梭哈
// 一个通用房间组件按 key 切换，复用大厅列表、等待面板与对局界面；
// 规则纯函数来自 shared/extra-rules.js（与后端共用），棋盘用 Canvas 2D 绘制。
import { avatarImgTag } from './shared/avatars.js';
import { audio } from './audio.js?v=114';
import { cardFaceHtml } from './shared/cards-ui.js';
import {
  xqIndex, xqPieceChar, xqPieceSide, xqMovesFrom, xqInCheck,
  gmIndex,
  goIndex, goTryMove,
  SH_SUITS, SH_RANK_LABELS, shCardRank, shCardSuit
} from './shared/extra-rules.js';

export const EXTRA_GAME_KEYS = ['xq', 'gm', 'go', 'sh'];

export const EXTRA_GAMES = {
  xq: {
    key: 'xq', label: '象棋', glyph: '将',
    seats: ['红方', '黑方'],
    sub: '楚河汉界 · 双人对弈',
    rule: '9×10 棋盘 · 马走日象走田 · 将帅不可照面 · 将死或困毙判负'
  },
  gm: {
    key: 'gm', label: '五子棋', glyph: '五',
    seats: ['黑方', '白方'],
    sub: '五子连珠 · 双人对弈',
    rule: '15×15 棋盘 · 黑先白后 · 横竖斜先连成五子者胜'
  },
  go: {
    key: 'go', label: '围棋', glyph: '围',
    seats: ['黑方', '白方'],
    sub: '提子打劫 · 双停数子',
    rule: '9 路棋盘 · 黑先白后 · 白贴 6.5 目 · 双方连续停一手后数子'
  },
  sh: {
    key: 'sh', label: '梭哈', glyph: '梭',
    seats: ['红方', '蓝方'],
    sub: '五张梭哈 · 分街下注',
    rule: '五张梭哈 · 一暗四明分街发牌 · 每街一轮下注 · 同花顺>四条>葫芦>同花>顺子>三条>两对>一对>散牌'
  }
};

const PHASE_TEXT = (p) => (p === 'playing' ? '对局中' : p === 'ended' ? '结算中' : '等待中');
const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const avatarHtml = (id) => avatarImgTag(id || 'boy_sunny');

// 画布逻辑尺寸与棋盘几何（点击换算也用它）
const XQ_W = 600, XQ_H = 650;
const XQ_G = { W: XQ_W, H: XQ_H, x0: 46, y0: 44, x1: 554, y1: 604, cols: 9, rows: 10 };
XQ_G.sx = (XQ_G.x1 - XQ_G.x0) / (XQ_G.cols - 1);
XQ_G.sy = (XQ_G.y1 - XQ_G.y0) / (XQ_G.rows - 1);
const GM_G = { W: 600, H: 600, x0: 32, y0: 32, step: (600 - 64) / 14, cols: 15, rows: 15 };
const GO_G = { W: 600, H: 600, x0: 44, y0: 44, step: (600 - 88) / 8, cols: 9, rows: 9 };
const GEOM = { xq: XQ_G, gm: GM_G, go: GO_G };

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function woodBg(ctx, W, H, c0, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, c0);
  g.addColorStop(0.55, c1);
  g.addColorStop(1, c2);
  roundRect(ctx, 0, 0, W, H, 22);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(82,48,16,.85)';
  ctx.stroke();
  roundRect(ctx, 7, 7, W - 14, H - 14, 16);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255,255,255,.24)';
  ctx.stroke();
}

/** 棋盘坐标（col,row）→ 画布坐标；seat=1 时象棋翻转，让己方在下 */
function drawPos(key, col, row, flip) {
  if (key === 'xq') {
    const gy = flip ? XQ_G.rows - 1 - row : row;
    return { x: XQ_G.x0 + col * XQ_G.sx, y: XQ_G.y0 + gy * XQ_G.sy };
  }
  const g = GEOM[key];
  return { x: g.x0 + col * g.step, y: g.y0 + row * g.step };
}

/** 画布点击点 → 最近的交叉点；超出容忍范围返回 null */
function pointToCell(key, px, py, flip) {
  const g = GEOM[key];
  if (key === 'xq') {
    const dx = (px - g.x0) / g.sx, dyRaw = (py - g.y0) / g.sy;
    const col = Math.round(dx), dy = Math.round(dyRaw);
    if (col < 0 || col >= g.cols || dy < 0 || dy >= g.rows) return null;
    const ax = g.x0 + col * g.sx, ay = g.y0 + dy * g.sy;
    if (Math.abs(px - ax) > g.sx * 0.56 || Math.abs(py - ay) > g.sy * 0.56) return null;
    return { x: col, y: flip ? g.rows - 1 - dy : dy };
  }
  const dx = (px - g.x0) / g.step, dy = (py - g.y0) / g.step;
  const col = Math.round(dx), row = Math.round(dy);
  if (col < 0 || col >= g.cols || row < 0 || row >= g.rows) return null;
  const ax = g.x0 + col * g.step, ay = g.y0 + row * g.step;
  if (Math.hypot(px - ax, py - ay) > g.step * 0.58) return null;
  return { x: col, y: row };
}

export function createExtraRoom({ send, toast, haptics, isLoggedIn, needLogin } = {}) {
  const $ = (id) => document.getElementById(id);
  const el = {
    root: $('extraRoom'),
    hallView: $('extraHallView'), gameView: $('extraGameView'), panel: $('extraTablePanel'),
    title: $('extraTitle'), subtitle: $('extraSubtitle'), back: $('btnExtraBack'),
    myTable: $('btnExtraMyTable'),
    tabs: $('extraHallTabs'), grid: $('extraTablesGrid'), online: $('extraOnlineHint'), hallRule: $('extraHallRule'),
    hall3dWrap: $('extraHall3dWrap'), hall3dCanvas: $('extraHall3d'),
    panelTitle: $('extraPanelTitle'), panelStatus: $('extraPanelStatus'), panelSeats: $('extraPanelSeats'),
    panelBack: $('extraPanelBack'), readyBtn: $('extraReadyBtn'), fillBtn: $('extraFillBtn'), leaveBtn: $('extraLeaveBtn'),
    gameLabel: $('extraGameLabel'), ruleLabel: $('extraRuleLabel'), scoreboard: $('extraScoreboard'),
    boardWrap: $('extraBoardWrap'), boardStage: $('extraBoardStage'), canvas: $('extraBoard'), sh: $('extraSh'), sh3d: $('shTable3d'), overlay: $('extraResultOverlay'),
    turnDot: $('extraTurnDot'), turnName: $('extraTurnName'), playersList: $('extraPlayersList'),
    actionArea: $('extraActionArea'), hint: $('extraHint'), moves: $('extraMoves'), leaveGame: $('extraLeaveGame'),
    shVoice: $('shVoice'), shTalk: $('shTalk')
  };
  if (!el.root || !el.hallView || !el.panel || !el.gameView || !el.canvas) {
    return {
      open() {}, close() {}, leave() {}, onTables() {}, onState() {}, onLeft() {}, getState: () => ({})
    };
  }

  let key = '';
  let isOpen = false;
  let view = 'hall';
  let tables = [];
  let tableState = null;
  let online = 0;
  let hallNo = 1;
  let selectedFrom = null;
  let hoverCell = null;
  let hoverSig = '';
  let pending = false;
  let pendingTimer = 0;
  // 与其它游戏室一致的 3D 牌桌大厅（同一个 Hall3D 实例按游戏切换桌面贴图）
  let hall3d = null;
  let hall3dPromise = null;
  let hall3dFailed = false;
  let shTable3d = null;
  let shTable3dPromise = null;
  let shTable3dFailed = false;
  window.addEventListener('ddz:cardback', (e) => {
    const id = (e && e.detail && e.detail.id) || document.body.dataset.cardBack || 'wasteland';
    shTable3d?.setCardBack(id);
  });
  // 对局音效去重标记（按最近一次落子/动作/阶段，避免重复快照重复响）
  const sfxMark = { xq: '', gm: '', go: '', sh: '', board: -1, xqPieces: -1 };

  const cfg = () => EXTRA_GAMES[key] || EXTRA_GAMES.xq;
  const me = () => (tableState ? tableState.players.find((p) => p.seat === tableState.you) : null);
  const playerAt = (seat) => (tableState ? tableState.players.find((p) => p.seat === seat) : null);
  const myTurn = () => {
    if (!tableState || tableState.phase !== 'playing' || tableState.you == null) return false;
    if (tableState.turn !== tableState.you) return false;
    const p = me();
    return !!p && !p.auto;
  };
  const isFlip = () => key === 'xq' && tableState && tableState.you === 1;

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = 0;
    pending = false;
  }
  function setPending(ms = 1600) {
    pending = true;
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => { pending = false; pendingTimer = 0; }, ms);
  }
  function sendList() {
    if (!key || !send) return;
    send({ t: key + 'List', hall: hallNo });
  }
  function listTablesForHall(arr) {
    return (arr || []).filter((t) => (t.hallId || 1) === hallNo);
  }

  /* =====================================================================
     音效：开局 / 落子 / 吃子 / 将军 / 下注 / 结算
     ===================================================================== */
  function sfx(name) {
    try { audio.playSfx(name); } catch {}
  }
  function resetSfxMark() {
    sfxMark.xq = '';
    sfxMark.gm = '';
    sfxMark.go = '';
    sfxMark.sh = '';
    sfxMark.board = -1;
    sfxMark.xqPieces = -1;
  }
  function pieceCount(board) {
    let n = 0;
    if (Array.isArray(board)) for (const p of board) if (p && p !== '.' && p !== 0) n++;
    return n;
  }
  function playStateSfx(prev, msg) {
    if (!msg || !key) return;
    const prevPhase = prev ? prev.phase : null;
    const st = msg;
    // 新的一局开始
    if (prevPhase !== 'playing' && st.phase === 'playing') {
      if (key === 'sh') { sfx('card'); sfx('deal'); }
      else { sfx('deal'); sfx('turn'); }
    }
    if (st.phase === 'playing' || st.phase === 'ended') {
      const g = st.game;
      if (key === 'xq' && g && Array.isArray(g.board)) {
        const now = pieceCount(g.board);
        const lm = g.lastMove;
        if (lm && Number.isInteger(lm.from) && Number.isInteger(lm.to)) {
          const sig = `${lm.seat}:${lm.from}>${lm.to}`;
          if (sig !== sfxMark.xq) {
            sfxMark.xq = sig;
            const captured = sfxMark.xqPieces >= 0 && now < sfxMark.xqPieces;
            const ended = st.phase === 'ended';
            sfx(captured ? 'xq_capture' : 'xq_move');
            if (!ended) {
              const oppCheck = xqInCheck(g.board, 1 - lm.seat);
              const meCheck = st.you != null && xqInCheck(g.board, st.you);
              if (oppCheck || meCheck) sfx('xq_check');
            }
          }
        }
        sfxMark.xqPieces = now;
      } else if (key === 'gm' && g && Array.isArray(g.board)) {
        const lm = g.lastMove;
        if (lm && Number.isInteger(lm.x) && Number.isInteger(lm.y)) {
          const sig = `${lm.seat}:${lm.x},${lm.y}`;
          if (sig !== sfxMark.gm) {
            sfxMark.gm = sig;
            sfx('stone');
          }
        }
      } else if (key === 'go' && g && Array.isArray(g.board)) {
        const lm = g.lastMove;
        if (lm) {
          const sig = lm.pass ? `pass:${lm.seat}` : `mv:${lm.seat}:${lm.x},${lm.y}`;
          if (sig !== sfxMark.go) {
            sfxMark.go = sig;
            if (lm.pass) sfx('pass');
            else if (Array.isArray(lm.captured) && lm.captured.length) sfx('stone_capture');
            else sfx('stone');
          }
        }
      } else if (key === 'sh' && g) {
        const act = g.lastAction || '';
        if (act === '底注 50') {
          if (sfxMark.sh !== 'ante') { sfxMark.sh = 'ante'; sfx('chip'); sfx('deal'); }
        } else if (act) {
          const sig = `${g.street || 0}:${g.lastActionSeat}:${act}`;
          if (sig !== sfxMark.sh) {
            sfxMark.sh = sig;
            if (act.includes('弃牌')) sfx('pass');
            else if (act.includes('梭哈')) sfx('allin');
            else if (act.includes('加注') || act.includes('跟注') || act.includes('下注')) sfx('chip');
            else if (act.includes('过牌')) sfx('pass');
            else if (act.includes('发第')) sfx('deal');
          }
        }
      }
    }
    // 终局音效
    if (prevPhase !== 'ended' && st.phase === 'ended') {
      const res = st.result || {};
      const draw = res.winnerSeat == null;
      const won = !draw && res.winnerSeat === st.you;
      if (key === 'xq') {
        sfx(draw ? 'turn' : won ? 'xq_win' : 'xq_lose');
      } else if (key === 'sh') {
        sfx('card');
        sfx(draw ? 'pass' : won ? 'win' : 'lose');
      } else {
        if (draw) sfx('pass');
        else if (won) { sfx('win'); sfx('stone_capture'); }
        else sfx('lose');
      }
    }
    // 轮到我了：轻提示音
    if (
      st.phase === 'playing' &&
      prev && prev.phase === 'playing' &&
      st.turn === st.you &&
      prev.turn !== st.turn
    ) {
      setTimeout(() => { if (tableState && tableState.phase === 'playing') sfx('turn'); }, 170);
    }
  }

  /* =====================================================================
     3D 大厅：真实 3D 桌子 + 椅子 + 3D 人物头像，失败时回退 2D 列表
     ===================================================================== */
  function syncHallMode() {
    const use3d = !!hall3d;
    el.hall3dWrap?.classList.toggle('hidden', !use3d);
    el.grid?.classList.toggle('hidden', use3d);
  }

  function on3DSeatClick(data) {
    if (!data || !key) return;
    if (data.player) {
      if (tableState && tableState.you != null && tableState.tableId === data.tableId) {
        view = tableState.phase === 'lobby' ? 'panel' : 'game';
        renderAll();
        return;
      }
      const p = data.player;
      const extra = p.isBot ? ' · 电脑' : data.phase === 'lobby' ? (p.ready ? ' · 已准备' : ' · 未准备') : '';
      toast(`${p.name} · Lv.${p.level || 1}${extra}`, 1800);
      return;
    }
    if (data.phase !== 'lobby') {
      toast('这张棋桌正在对局中，请选择其他棋桌', 2200);
      return;
    }
    if (isLoggedIn && !isLoggedIn()) {
      needLogin?.();
      return;
    }
    sfx('select');
    haptics?.tap?.();
    send?.({ t: key + 'Sit', tableId: data.tableId, seat: data.seat });
  }

  function ensureHall3D() {
    if (hall3d || hall3dPromise || hall3dFailed) return;
    if (!el.hall3dCanvas || !window.WebGLRenderingContext) {
      hall3dFailed = true;
      syncHallMode();
      return;
    }
    const initGame = key || 'xq';
    hall3dPromise = import('./hall3d.js?v=112')
      .then(({ Hall3D }) => {
        hall3d = new Hall3D(el.hall3dCanvas, {
          game: initGame,
          seatCount: 2,
          cols: 2,
          rows: 2,
          xGap: 6.4,
          rowGap: 5.8,
          labelPrefix: cfg().label,
          onSeatClick: (data) => on3DSeatClick(data)
        });
        hall3dPromise = null;
        window.__ddzExtraHall3d = hall3d;
        syncHallMode();
        if (key) {
          hall3d.setGame(key);
          hall3d.labelPrefix = cfg().label;
          hall3d.update(listTablesForHall(tables), tableState);
          hall3d.setActive(isOpen && view === 'hall');
        }
      })
      .catch((err) => {
        console.warn('新增游戏 3D 大厅初始化失败，使用 2D 棋桌列表', err);
        hall3dPromise = null;
        hall3dFailed = true;
        hall3d = null;
        syncHallMode();
      });
  }

  /* ---------- 梭哈 3D 牌桌：与斗地主一致的圆桌、椅子、3D 人物 ---------- */
  function sh3dVisible() {
    return key === 'sh' && view === 'game' && !!shTable3d;
  }

  function ensureShTable3D() {
    if (shTable3d || shTable3dFailed || shTable3dPromise) {
      if (shTable3d) syncShTable3D();
      return shTable3dPromise;
    }
    if (!el.sh3d || !window.WebGLRenderingContext) {
      shTable3dFailed = true;
      return null;
    }
    shTable3dPromise = import('./cardtable3d.js?v=123')
      .then(({ CardTable3D }) => {
        shTable3d = new CardTable3D(el.sh3d, { game: 'showhand', title: '五张梭哈' });
        shTable3dPromise = null;
        shTable3d.setReducedMotion(document.body.classList.contains('reduce-motion'));
        shTable3d.setCardBack(document.body.dataset.cardBack || 'wasteland');
        window.__ddzShTable3d = shTable3d;
        applySh3DLayout();
        syncShTable3D();
        return shTable3d;
      })
      .catch(() => {
        shTable3dPromise = null;
        shTable3dFailed = true;
        shTable3d = null;
        applySh3DLayout();
        return null;
      });
    return shTable3dPromise;
  }

  function applySh3DLayout() {
    const on = sh3dVisible();
    el.boardWrap?.classList.toggle('sh-3d-on', on);
    el.sh3d?.classList.toggle('hidden', !on);
    if (on) {
      shTable3d.setActive(true);
      shTable3d.resize();
    } else {
      shTable3d?.setActive(false);
    }
  }

  function syncShTable3D() {
    if (!shTable3d) return;
    const st = tableState;
    if (!st || key !== 'sh' || view !== 'game') {
      applySh3DLayout();
      return;
    }
    const g = st.game || {};
    const you = Number.isFinite(st.you) ? st.you : 0;
    const players = (st.players || []).map((p) => {
      const c = g.cards && g.cards[p.seat] ? g.cards[p.seat] : null;
      const held = c ? (c.hole != null ? 1 : 0) + (Array.isArray(c.up) ? c.up.length : 0) : 2;
      return {
        seat: p.seat,
        avatar: p.avatar,
        cardCount: Math.max(2, Math.min(5, held || 2)),
        active: st.phase === 'playing' && st.turn === p.seat,
        won: st.phase === 'ended' && !!(st.result && st.result.winnerSeat === p.seat)
      };
    });
    shTable3d.setReducedMotion(document.body.classList.contains('reduce-motion'));
    shTable3d.setCardBack(document.body.dataset.cardBack || 'wasteland');
    shTable3d.setState({
      you,
      players,
      activeSeat: st.phase === 'playing' ? st.turn : null
    });
    applySh3DLayout();
  }

  /* =====================================================================
     大厅列表
     ===================================================================== */
  function renderTabs() {
    if (!el.tabs) return;
    let html = '';
    for (let i = 1; i <= 6; i++) {
      html += `<button type="button" class="hall-tab${i === hallNo ? ' active' : ''}" data-hall="${i}" role="tab" aria-selected="${i === hallNo ? 'true' : 'false'}">${i}号厅</button>`;
    }
    el.tabs.innerHTML = html;
  }

  function tableSeatHtml(t, seat) {
    const c = cfg();
    const p = t.players.find((x) => x.seat === seat);
    const mine = tableState && tableState.you != null && tableState.tableId === t.id;
    if (p) {
      const tags = [];
      if (p.seat === 0) tags.push(c.seats[0]);
      if (p.isBot) tags.push('电脑');
      else if (t.phase === 'lobby') tags.push(p.ready ? '已准备' : '未准备');
      return `<button type="button" class="chk-table-seat occupied seat-${seat}${mine ? ' mine' : ''}" data-table="${t.id}" data-seat="${seat}" data-occupied="1">
        <span class="chk-color-dot"></span>
        <span class="chk-seat-avatar">${avatarHtml(p.avatar)}</span>
        <span class="chk-seat-info"><b>${esc(p.name)}</b><small>Lv.${p.level || 1} · ${tags.join(' · ')}</small></span>
      </button>`;
    }
    const label = `${c.seats[seat] || '座位'} · 空位`;
    return `<button type="button" class="chk-table-seat empty seat-${seat}" data-table="${t.id}" data-seat="${seat}" data-occupied="0" ${t.phase === 'lobby' ? '' : 'disabled'}>
      <span class="chk-color-dot"></span>
      <span class="chk-seat-empty">${label}</span>
    </button>`;
  }

  function renderHall() {
    if (!el.grid) return;
    const c = cfg();
    if (el.hallRule) el.hallRule.textContent = c.rule;
    if (el.online) el.online.textContent = `本厅在线 ${online} 人 · 点击 3D 桌子上的空椅或空位入座`;
    const list = listTablesForHall(tables);
    if (hall3d) {
      hall3d.setGame(key);
      hall3d.labelPrefix = c.label;
      hall3d.update(list, tableState);
    }
    syncHallMode();
    if (!list.length) {
      el.grid.innerHTML = `<div class="extra-empty">当前大厅暂无棋桌数据，请稍候…</div>`;
      return;
    }
    el.grid.innerHTML = list.map((t) => {
      const mine = tableState && tableState.you != null && tableState.tableId === t.id;
      const phaseCls = t.phase === 'lobby' ? 'wait' : t.phase === 'playing' ? 'playing' : 'ended';
      return `<article class="chk-table-card phase-${phaseCls}${mine ? ' mine' : ''}" data-table="${t.id}">
        <header class="chk-table-card-head">
          <b>${c.label} #${t.tableNo}</b>
          <span class="chk-table-phase ${phaseCls}">${PHASE_TEXT(t.phase)} · ${t.players.length}/2</span>
        </header>
        <div class="chk-table-felt extra-table-felt">
          <div class="chk-table-center">
            <span class="chk-table-emblem">${c.glyph}</span>
            <small>${c.seats[0]} vs ${c.seats[1]}</small>
          </div>
          <div class="chk-table-seats extra-table-seats">
            ${tableSeatHtml(t, 0)}${tableSeatHtml(t, 1)}
          </div>
        </div>
        ${mine ? '<div class="chk-table-mine-tip">我的棋桌 · 可回大厅列表随时回到牌桌</div>' : ''}
      </article>`;
    }).join('');
  }

  function onGridClick(e) {
    const btn = e.target.closest('[data-seat]');
    if (!btn || !key) return;
    const tableId = Number(btn.dataset.table);
    const seat = Number(btn.dataset.seat);
    const occupied = btn.dataset.occupied === '1';
    const t = tables.find((x) => x.id === tableId);
    if (occupied) {
      if (tableState && tableState.you != null && tableState.tableId === tableId) {
        view = tableState.phase === 'lobby' ? 'panel' : 'game';
        renderAll();
      } else {
        const p = t && t.players.find((x) => x.seat === seat);
        if (p) toast(`${p.name} · Lv.${p.level || 1}${p.isBot ? ' · 电脑' : t.phase === 'lobby' ? (p.ready ? ' · 已准备' : ' · 未准备') : ''}`, 1800);
      }
      return;
    }
    if (!t) return;
    if (t.phase !== 'lobby') {
      toast('这张棋桌正在对局中，请选择其他棋桌', 2200);
      return;
    }
    if (isLoggedIn && !isLoggedIn()) {
      needLogin?.();
      return;
    }
    sfx('select');
    haptics?.tap?.();
    send?.({ t: key + 'Sit', tableId, seat });
  }

  /* =====================================================================
     等待面板（入座/准备/补电脑）
     ===================================================================== */
  function renderPanel() {
    const st = tableState;
    if (!st) return;
    const c = cfg();
    const mine = st.you != null;
    if (el.panelTitle) el.panelTitle.textContent = `${c.label} #${st.tableNo}`;
    if (el.panelStatus) el.panelStatus.textContent = `${PHASE_TEXT(st.phase)} · ${st.players.length}/2 人`;
    const humans = st.players.filter((p) => !p.isBot);
    const allReady = humans.length > 0 && humans.every((p) => p.ready);
    if (el.panelSeats) {
      let html = '';
      for (let s = 0; s < 2; s++) {
        const p = st.players.find((x) => x.seat === s);
        const isMine = st.you === s;
        if (p) {
          const ready = st.phase === 'lobby' && !!p.ready;
          const tags = [];
          if (isMine) tags.push('<span class="chk-tag me">我</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (st.phase === 'lobby' && p.ready) tags.push('<span class="chk-tag ready">已准备</span>');
          if (st.phase === 'lobby' && !p.ready && !p.isBot) tags.push('<span class="chk-tag">未准备</span>');
          html += `<div class="chk-panel-seat occupied seat-${s}${isMine ? ' me' : ''}${ready ? ' is-ready' : ''}">
            <span class="chk-color-dot"></span>
            <span class="chk-seat-avatar big">${avatarHtml(p.avatar)}</span>
            <b>${esc(p.name)}</b>
            <small>${c.seats[s]} · Lv.${p.level || 1}</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已准备</span>' : ''}
          </div>`;
        } else {
          html += `<button type="button" class="chk-panel-seat empty seat-${s}" data-seat="${s}" ${st.phase === 'lobby' && mine ? '' : 'disabled'}>
            <span class="chk-color-dot"></span>
            <span class="chk-seat-empty">空 座 位</span>
            <small>${c.seats[s]}</small>
          </button>`;
        }
      }
      el.panelSeats.innerHTML = html;
    }
    const meP = mine ? playerAt(st.you) : null;
    if (el.readyBtn) {
      el.readyBtn.textContent = meP && meP.ready ? '取消准备' : '准备';
      el.readyBtn.disabled = !meP || st.phase !== 'lobby';
    }
    if (el.fillBtn) {
      const full = st.players.length >= 2;
      el.fillBtn.disabled = !(meP && st.phase === 'lobby' && allReady && !full);
      el.fillBtn.textContent = full ? '人位已满' : '直接补充人机开局';
    }
  }

  function onPanelSeatsClick(e) {
    const btn = e.target.closest('button[data-seat]');
    const st = tableState;
    if (!btn || btn.disabled || !st || st.phase !== 'lobby') return;
    sfx('select');
    haptics?.tap?.();
    send?.({ t: key + 'Sit', tableId: st.tableId, seat: Number(btn.dataset.seat) });
  }

  /* =====================================================================
     棋盘绘制：象棋
     ===================================================================== */
  function xqLegalTargets() {
    if (!tableState || tableState.phase !== 'playing' || !tableState.game || selectedFrom == null || tableState.you == null) return [];
    try {
      return xqMovesFrom(tableState.game.board, tableState.you, selectedFrom).map((m) => m.to);
    } catch {
      return [];
    }
  }

  function drawXqPiece(ctx, cx, cy, p, selected) {
    const red = p === p.toUpperCase();
    const r = 25;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.36)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - 7, cy - 9, 2, cx, cy, r * 1.15);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(0.58, '#f3d9aa');
    g.addColorStop(1, '#c5944f');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = red ? '#b3261b' : '#1f2a33';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5.2, 0, Math.PI * 2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = red ? 'rgba(179,38,27,.62)' : 'rgba(31,42,51,.56)';
    ctx.stroke();
    ctx.fillStyle = red ? '#b3261b' : '#1f2a33';
    ctx.font = '900 29px "KaiTi","STKaiti","Kaiti SC","Microsoft YaHei",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(xqPieceChar(p), cx, cy + 2);
    if (selected) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fff3b0';
      ctx.shadowColor = 'rgba(255,220,100,.95)';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  function drawXq(ctx, st) {
    const g = XQ_G;
    const flip = st.you === 1;
    woodBg(ctx, g.W, g.H, '#f7e5bb', '#e7c380', '#c99952');
    // 格线
    ctx.strokeStyle = 'rgba(74,42,12,.86)';
    ctx.lineWidth = 2;
    for (let r = 0; r < g.rows; r++) {
      const a = drawPos('xq', 0, r, flip), b = drawPos('xq', g.cols - 1, r, flip);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (let c = 0; c < g.cols; c++) {
      if (c === 0 || c === g.cols - 1) {
        const a = drawPos('xq', c, 0, flip), b = drawPos('xq', c, g.rows - 1, flip);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      } else {
        const a = drawPos('xq', c, 0, flip), b = drawPos('xq', c, 4, flip);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const d = drawPos('xq', c, 5, flip), e = drawPos('xq', c, g.rows - 1, flip);
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      }
    }
    // 外框
    const p0 = drawPos('xq', 0, 0, flip), p1 = drawPos('xq', g.cols - 1, g.rows - 1, flip);
    ctx.strokeStyle = 'rgba(74,42,12,.95)';
    ctx.lineWidth = 4;
    ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
    // 九宫斜线
    ctx.lineWidth = 2;
    for (const [c1, r1, c2, r2] of [[3, 0, 5, 2], [5, 0, 3, 2], [3, 7, 5, 9], [5, 7, 3, 9]]) {
      const a = drawPos('xq', c1, r1, flip), b = drawPos('xq', c2, r2, flip);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // 兵/炮位小十字
    ctx.lineWidth = 1.6;
    for (const [c, r] of [[0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [1, 2], [7, 2], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [1, 7], [7, 7]]) {
      const p = drawPos('xq', c, r, flip);
      const d = 5, gap = 4;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (c === 0 && dx < 0) continue;
        if (c === 8 && dx > 0) continue;
        ctx.beginPath();
        ctx.moveTo(p.x + dx * gap, p.y + dy * (gap + d));
        ctx.lineTo(p.x + dx * gap, p.y + dy * gap);
        ctx.lineTo(p.x + dx * (gap + d), p.y + dy * gap);
        ctx.stroke();
      }
    }
    // 楚河汉界
    const riverY = (drawPos('xq', 0, 4, flip).y + drawPos('xq', 0, 5, flip).y) / 2;
    ctx.fillStyle = 'rgba(82,46,14,.62)';
    ctx.font = '700 25px "KaiTi","STKaiti","Kaiti SC","Microsoft YaHei",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('楚  河', g.x0 + g.sx * 2, riverY);
    ctx.fillText('汉  界', g.x0 + g.sx * 6, riverY);
    // 上一步高亮
    const lm = st.game && st.game.lastMove;
    if (lm && Number.isInteger(lm.from) && Number.isInteger(lm.to)) {
      for (const idx of [lm.from, lm.to]) {
        const p = drawPos('xq', idx % XQ_G.cols, Math.floor(idx / XQ_G.cols), flip);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 29, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,214,90,.20)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(255,220,110,.82)';
        ctx.stroke();
      }
    }
    // 可走点
    const targets = xqLegalTargets();
    for (const idx of targets) {
      const p = drawPos('xq', idx % XQ_G.cols, Math.floor(idx / XQ_G.cols), flip);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,225,110,.82)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(120,66,8,.8)';
      ctx.stroke();
    }
    // 棋子
    const board = st.game ? st.game.board : [];
    for (let y = 0; y < XQ_G.rows; y++) {
      for (let x = 0; x < XQ_G.cols; x++) {
        const idx = xqIndex(x, y);
        const p = board[idx];
        if (!p || p === '.') continue;
        const pos = drawPos('xq', x, y, flip);
        drawXqPiece(ctx, pos.x, pos.y, p, idx === selectedFrom);
      }
    }
  }

  /* =====================================================================
     棋盘绘制：五子棋
     ===================================================================== */
  function drawStone(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.4)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.08, cx, cy, r * 1.05);
    if (color === 1) {
      g.addColorStop(0, '#77828f');
      g.addColorStop(0.45, '#2b343e');
      g.addColorStop(1, '#05080b');
    } else {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.55, '#f2ede1');
      g.addColorStop(1, '#bdb29c');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = color === 1 ? 1.2 : 1.6;
    ctx.strokeStyle = color === 1 ? 'rgba(0,0,0,.6)' : 'rgba(120,108,86,.55)';
    ctx.stroke();
  }

  function drawGm(ctx, st) {
    const g = GM_G;
    woodBg(ctx, g.W, g.H, '#f3dca6', '#dcb16b', '#b6803f');
    ctx.strokeStyle = 'rgba(66,38,10,.78)';
    for (let i = 0; i < 15; i++) {
      ctx.lineWidth = i === 0 || i === 14 ? 2.4 : 1.25;
      ctx.beginPath(); ctx.moveTo(g.x0, g.y0 + i * g.step); ctx.lineTo(g.x0 + 14 * g.step, g.y0 + i * g.step); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(g.x0 + i * g.step, g.y0); ctx.lineTo(g.x0 + i * g.step, g.y0 + 14 * g.step); ctx.stroke();
    }
    // 星位
    ctx.fillStyle = 'rgba(58,32,8,.9)';
    for (const [x, y] of [[3, 3], [11, 3], [7, 7], [3, 11], [11, 11]]) {
      const p = drawPos('gm', x, y);
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill();
    }
    const board = st.game ? st.game.board : [];
    // 悬停预览（空点，画在棋子下层）
    const lm = st.game && st.game.lastMove;
    if (hoverCell && myTurn() && board[gmIndex(hoverCell.x, hoverCell.y)] === 0) {
      const p = drawPos('gm', hoverCell.x, hoverCell.y);
      ctx.save(); ctx.globalAlpha = 0.38; drawStone(ctx, p.x, p.y, 16.5, st.you + 1); ctx.restore();
    }
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++) {
        const v = board[gmIndex(x, y)];
        if (!v) continue;
        const p = drawPos('gm', x, y);
        drawStone(ctx, p.x, p.y, 16.5, v);
      }
    }
    // 最后一步标记：画在棋子上层的小金点（避免被棋子盖住）
    if (lm && Number.isInteger(lm.x) && Number.isInteger(lm.y)) {
      const p = drawPos('gm', lm.x, lm.y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(88,42,4,.88)';
      ctx.stroke();
      ctx.restore();
    }
    // 胜利五连高亮
    const wl = st.game && st.game.winLine;
    if (Array.isArray(wl) && wl.length) {
      ctx.strokeStyle = '#ffe45c';
      ctx.lineWidth = 3.5;
      for (const c of wl) {
        const p = drawPos('gm', c.x, c.y);
        ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  /* =====================================================================
     棋盘绘制：围棋
     ===================================================================== */
  function drawGo(ctx, st) {
    const g = GO_G;
    woodBg(ctx, g.W, g.H, '#f2d995', '#d7a85b', '#aa7635');
    ctx.strokeStyle = 'rgba(58,32,8,.82)';
    for (let i = 0; i < 9; i++) {
      ctx.lineWidth = i === 0 || i === 8 ? 2.6 : 1.4;
      ctx.beginPath(); ctx.moveTo(g.x0, g.y0 + i * g.step); ctx.lineTo(g.x0 + 8 * g.step, g.y0 + i * g.step); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(g.x0 + i * g.step, g.y0); ctx.lineTo(g.x0 + i * g.step, g.y0 + 8 * g.step); ctx.stroke();
    }
    // 星位
    ctx.fillStyle = 'rgba(52,28,6,.92)';
    for (const [x, y] of [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]) {
      const p = drawPos('go', x, y);
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2); ctx.fill();
    }
    const board = st.game ? st.game.board : [];
    // 悬停预览
    if (hoverCell && myTurn() && st.game) {
      const idx = goIndex(hoverCell.x, hoverCell.y);
      if (board[idx] === 0 && goTryMove(board, idx, st.you + 1, st.game.ko).ok) {
        const p = drawPos('go', hoverCell.x, hoverCell.y);
        ctx.save(); ctx.globalAlpha = 0.42; drawStone(ctx, p.x, p.y, 27, st.you + 1); ctx.restore();
      }
    }
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const v = board[goIndex(x, y)];
        if (!v) continue;
        const p = drawPos('go', x, y);
        drawStone(ctx, p.x, p.y, 27, v);
      }
    }
    // 最后一手标记
    const lm = st.game && st.game.lastMove;
    if (lm && !lm.pass && Number.isInteger(lm.x) && Number.isInteger(lm.y)) {
      const p = drawPos('go', lm.x, lm.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = board[goIndex(lm.x, lm.y)] === 1 ? '#ffd166' : '#c22f2c';
      ctx.stroke();
    }
  }

  function drawBoard() {
    if (!key || key === 'sh' || view !== 'game' || !tableState || !tableState.game) return;
    const g = GEOM[key];
    const cvs = el.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pxW = Math.round(g.W * dpr), pxH = Math.round(g.H * dpr);
    if (cvs.width !== pxW || cvs.height !== pxH) { cvs.width = pxW; cvs.height = pxH; }
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, g.W, g.H);
    if (key === 'xq') drawXq(ctx, tableState);
    else if (key === 'gm') drawGm(ctx, tableState);
    else if (key === 'go') drawGo(ctx, tableState);
  }

  /* =====================================================================
     梭哈视图
     ===================================================================== */
  function cardHtml(id, faceUp = true) {
    if (!faceUp || id == null) {
      return `<span class="sh-card sh-card-back"></span>`;
    }
    const suit = shCardSuit(id);
    const rank = SH_RANK_LABELS[shCardRank(id)] || '?';
    const red = suit === 1 || suit === 3;
    return `<span class="sh-card antique-card${red ? ' red' : ''}">${cardFaceHtml({ rankLabel: rank, suit: SH_SUITS[suit], red })}</span>`;
  }

  function shSideHtml(st, seat, isMe) {
    const g = st.game;
    const p = playerAt(seat);
    if (!p) return '';
    const c = g.cards && g.cards[seat] ? g.cards[seat] : { hole: null, up: [] };
    const holeShown = isMe || g.revealed;
    const holeCard = cardHtml(c.hole, holeShown);
    const cards = [holeCard, ...(c.up || []).map((id) => cardHtml(id, true))].join('');
    const name = g.handNames && g.handNames[seat] ? g.handNames[seat] : '';
    const active = st.phase === 'playing' && g.turn === seat;
    const handLabel = name || (holeShown ? '' : '暗牌');
    return `<div class="sh-player${isMe ? ' me' : ' opp'} seat-${seat}${active ? ' active' : ''}">
      <div class="sh-player-head">
        <span class="chk-player-avatar">${avatarHtml(p.avatar)}</span>
        <b>${esc(p.name)}${isMe ? '（你）' : ''}</b>
        <span class="sh-hand-name">${esc(handLabel)}</span>
        ${active ? '<span class="sh-turn-tag">行动中</span>' : ''}
      </div>
      <div class="sh-cards">${cards}</div>
      <div class="sh-player-foot">筹码 <b>${g.stacks[seat]}</b> · 本街已下 <b>${g.committed[seat]}</b></div>
    </div>`;
  }

  function renderSh(st) {
    const g = st.game;
    if (!g || st.you == null) { el.sh.innerHTML = ''; return; }
    const opp = 1 - st.you;
    const lastSeat = g.lastActionSeat != null ? playerAt(g.lastActionSeat) : null;
    const lastLine = g.lastAction ? `<span>最近动作：${lastSeat ? esc(lastSeat.name) + ' ' : ''}${esc(g.lastAction)}</span>` : '';
    el.sh.innerHTML = `<div class="sh-table">
      <div class="sh-side sh-opp">${shSideHtml(st, opp, false)}</div>
      <div class="sh-center">
        <div class="sh-pot">底池 <b>${g.pot}</b></div>
        <div class="sh-center-meta"><span>${esc(g.streetLabel || '发牌中')}</span><span>当前注 ${g.currentBet}</span><span>加注 ${g.raiseCount}/${g.maxRaises || 4}</span>${lastLine}</div>
      </div>
      <div class="sh-side sh-me">${shSideHtml(st, st.you, true)}</div>
    </div>`;
  }

  /* =====================================================================
     对局界面
     ===================================================================== */
  function resultText(st) {
    const c = cfg();
    const res = st.result || {};
    const seat = res.winnerSeat;
    const winner = seat != null ? playerAt(seat) : null;
    const iWon = seat != null && seat === st.you;
    let detail = res.reason || '';
    if (key === 'sh' && Array.isArray(res.handNames)) {
      const n0 = playerAt(0)?.name || '红方';
      const n1 = playerAt(1)?.name || '蓝方';
      detail += ` · ${n0}：${res.handNames[0]} / ${n1}：${res.handNames[1]}`;
    }
    if (key === 'go' && res.score) {
      detail += ` · 数子 黑 ${res.score.blackScore} / 白 ${res.score.whiteScore}`;
    }
    return { winner, iWon, draw: seat == null, detail, label: c.label };
  }

  function subTextFor(p, st) {
    const c = cfg();
    const g = st.game || {};
    const lv = `Lv.${p.level || 1}`;
    if (key === 'sh') return `筹码 ${g.stacks ? g.stacks[p.seat] : '-'} · 本街已下 ${g.committed ? g.committed[p.seat] : '-'} · ${lv}`;
    if (key === 'go') return `${c.seats[p.seat]} · 提子 ${g.captures ? g.captures[p.seat] : 0} · ${lv}`;
    return `${c.seats[p.seat]} · ${lv}`;
  }

  function hintText(st) {
    if (!st) return '';
    if (st.phase === 'ended') return '本局已结束，稍后自动回到等待房间，可准备再来一局';
    if (st.phase !== 'playing') return '等待双方准备…';
    const tp = st.turn != null ? playerAt(st.turn) : null;
    const turnName = tp ? tp.name : '对方';
    const my = myTurn();
    if (key === 'xq') {
      if (!my) return `等待 ${turnName} 走子…`;
      return selectedFrom != null ? '已选中棋子：点击高亮落点走子；点其他己方棋子可改选' : '轮到你了：点击己方棋子选中，再点击落点走子';
    }
    if (key === 'gm') {
      if (!my) return `等待 ${turnName} 落子…`;
      return pending ? '正在落子…' : '轮到你了：点击棋盘交叉点落子';
    }
    if (key === 'go') {
      if (!my) return `等待 ${turnName} 落子…`;
      if (pending) return '正在提交…';
      return st.game && st.game.passes === 1
        ? '对方已停一手：你再「停一手」将立即双过数子，或继续落子'
        : '轮到你了：点击交叉点落子，或点「停一手」';
    }
    if (key === 'sh') {
      const g = st.game || {};
      if (!my) return `等待 ${turnName} 下注…`;
      if (pending) return '正在提交…';
      const street = g.streetLabel ? `当前${g.streetLabel}。` : '';
      return g.toCall > 0
        ? `${street}对方下注：需跟注 ${g.toCall} 筹码，可选择跟注、加注或弃牌`
        : `${street}无人下注：可过牌或下注（每街最多加注 4 次）`;
    }
    return '';
  }

  function renderGame() {
    const st = tableState;
    if (!st || st.you == null) return;
    const c = cfg();
    const g = st.game || {};
    if (el.gameLabel) el.gameLabel.textContent = `${c.label} #${st.tableNo}`;
    if (el.ruleLabel) el.ruleLabel.textContent = c.rule;

    // 计分板
    if (el.scoreboard) {
      el.scoreboard.innerHTML = st.players.slice().sort((a, b) => a.seat - b.seat).map((p) => {
        const active = st.phase === 'playing' && st.turn === p.seat;
        const winner = st.phase === 'ended' && st.result && st.result.winnerSeat === p.seat;
        let val = '';
        if (key === 'go') val = `提${(g.captures && g.captures[p.seat]) || 0}`;
        else if (key === 'sh') val = `筹${(g.stacks && g.stacks[p.seat]) ?? '-'}`;
        else val = c.seats[p.seat];
        return `<span class="extra-score-chip${p.seat === st.you ? ' me' : ''}${active ? ' active' : ''}${winner ? ' winner' : ''}">
          <span class="extra-score-avatar">${avatarHtml(p.avatar)}</span><b>${esc(p.name)}</b><i>${val}</i>
        </span>`;
      }).join('');
    }

    // 当前回合
    if (el.turnDot) el.turnDot.className = `extra-turn-dot seat-${st.turn != null ? st.turn : 0}`;
    if (el.turnName) {
      if (st.phase === 'ended') el.turnName.textContent = '本局结算';
      else if (st.phase !== 'playing') el.turnName.textContent = '等待开始';
      else if (st.turn === st.you) el.turnName.textContent = key === 'sh' ? '轮到你下注' : st.you === 0 ? '轮到你行动（先手）' : '轮到你行动';
      else {
        const tp = playerAt(st.turn);
        el.turnName.textContent = tp ? `等待 ${tp.name}` : '等待对方';
      }
    }

    // 玩家列表
    if (el.playersList) {
      el.playersList.innerHTML = st.players.slice().sort((a, b) => a.seat - b.seat).map((p) => {
        const active = st.phase === 'playing' && st.turn === p.seat;
        const winner = st.phase === 'ended' && st.result && st.result.winnerSeat === p.seat;
        const tags = [];
        if (p.seat === st.you) tags.push('<span class="chk-tag me">我</span>');
        if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
        if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
        if (active) tags.push('<span class="chk-tag turn">行动中</span>');
        if (winner) tags.push('<span class="chk-tag ready">胜</span>');
        return `<div class="chk-player-row${active ? ' active' : ''}${winner ? ' winner' : ''}${p.seat === st.you ? ' me' : ''}">
          <span class="chk-player-avatar">${avatarHtml(p.avatar)}</span>
          <div class="chk-player-info">
            <div class="chk-player-line"><b>${esc(p.name)}</b>${tags.join('')}</div>
            <small class="extra-player-sub">${esc(subTextFor(p, st))}</small>
          </div>
        </div>`;
      }).join('');
    }

    // 提示
    if (el.hint) el.hint.textContent = hintText(st);

    // 操作区
    if (el.actionArea) {
      if (key === 'go') {
        if (st.phase === 'playing' && myTurn()) {
          el.actionArea.innerHTML = `<button type="button" class="btn ghost extra-pass-btn" id="extraPassBtn" ${pending ? 'disabled' : ''}>停一手（Pass）</button>`;
        } else el.actionArea.innerHTML = '';
      } else if (key === 'sh') {
        const acts = (st.phase === 'playing' && g && Array.isArray(g.actions) && myTurn()) ? g.actions : [];
        if (acts.length) {
          const btns = [];
          if (acts.includes('check')) btns.push(`<button type="button" class="btn primary sh-act-btn" data-sh-action="check" ${pending ? 'disabled' : ''}>过牌</button>`);
          if (acts.includes('call')) btns.push(`<button type="button" class="btn primary sh-act-btn" data-sh-action="call" ${pending ? 'disabled' : ''}>跟注 ${g.toCall || 0}</button>`);
          for (const amt of (Array.isArray(g.raiseOptions) ? g.raiseOptions : [])) {
            const raiseLabel = (g.currentBet || 0) > 0 || (g.toCall || 0) > 0 ? `加注 ${Number(amt)}` : `下注 ${Number(amt)}`;
            btns.push(`<button type="button" class="btn ghost sh-act-btn" data-sh-action="raise" data-amount="${Number(amt)}" ${pending ? 'disabled' : ''}>${raiseLabel}</button>`);
          }
          if (acts.includes('allin')) btns.push(`<button type="button" class="btn ghost sh-act-btn danger" data-sh-action="allin" ${pending ? 'disabled' : ''}>梭哈</button>`);
          if (acts.includes('fold')) btns.push(`<button type="button" class="btn ghost sh-act-btn" data-sh-action="fold" ${pending ? 'disabled' : ''}>弃牌</button>`);
          el.actionArea.innerHTML = `<div class="sh-actions">${btns.join('')}</div>`;
        } else el.actionArea.innerHTML = '';
      } else {
        el.actionArea.innerHTML = '';
      }
    }

    // 日志
    if (el.moves) {
      const logs = Array.isArray(st.logs) ? st.logs.slice(-8).reverse() : [];
      el.moves.innerHTML = logs.length
        ? `<div class="extra-log-title">对局记录</div>${logs.map((x) => `<div class="extra-log-row">${esc(x)}</div>`).join('')}`
        : '';
    }

    // 结算浮层
    if (el.overlay) {
      if (st.phase === 'ended' && st.result) {
        const rt = resultText(st);
        el.overlay.classList.remove('hidden');
        el.overlay.innerHTML = `<div class="extra-result-card">
          <div class="extra-result-emoji">${rt.draw ? '🤝' : rt.iWon ? '🎉' : '💪'}</div>
          <b>${rt.draw ? '本局和棋' : rt.iWon ? '恭喜获胜！' : `${esc(rt.winner ? rt.winner.name : '对方')} 获胜`}</b>
          <p>${esc(rt.detail)}</p>
          <small>稍后自动回到等待房间，可准备再来一局</small>
        </div>`;
      } else if (el.overlay) {
        el.overlay.classList.add('hidden');
        el.overlay.innerHTML = '';
      }
    }

    // 棋盘 / 牌桌
    if (key === 'sh') {
      el.canvas.classList.add('hidden');
      el.sh.classList.remove('hidden');
      renderSh(st);
      ensureShTable3D();
      if (shTable3d) syncShTable3D();
      else applySh3DLayout();
    } else {
      el.sh.classList.add('hidden');
      el.canvas.classList.remove('hidden');
      drawBoard();
      shTable3d?.setActive(false);
      el.boardWrap?.classList.remove('sh-3d-on');
      el.sh3d?.classList.add('hidden');
    }
  }

  /* =====================================================================
     视图切换
     ===================================================================== */
  function renderAll() {
    if (!key) return;
    const c = cfg();
    const seated = !!(tableState && tableState.you != null);
    if (!seated) view = 'hall';
    else if (view !== 'hall') view = tableState.phase === 'lobby' ? 'panel' : 'game';
    if (el.title) el.title.textContent = `${c.label}室`;
    if (el.subtitle) el.subtitle.textContent = `${c.sub} · 6 个大厅 × 4 张桌`;
    el.hallView.classList.toggle('hidden', view !== 'hall');
    el.panel.classList.toggle('hidden', view !== 'panel');
    el.gameView.classList.toggle('hidden', view !== 'game');
    if (el.myTable) el.myTable.classList.toggle('hidden', !(seated && view === 'hall'));
    if (el.gameView) el.gameView.dataset.game = key;
    const showShVoice = view === 'game' && key === 'sh';
    el.shVoice?.classList.toggle('hidden', !showShVoice);
    el.shTalk?.classList.toggle('hidden', !showShVoice);
    if (view === 'hall') {
      ensureHall3D();
      renderTabs();
      renderHall();
      if (hall3d) hall3d.setActive(isOpen);
    } else {
      syncHallMode();
      if (hall3d) hall3d.setActive(false);
      if (view === 'panel') renderPanel();
      else renderGame();
    }
    if (!(view === 'game' && key === 'sh')) {
      shTable3d?.setActive(false);
      el.boardWrap?.classList.remove('sh-3d-on');
      el.sh3d?.classList.add('hidden');
    }
  }

  /* =====================================================================
     发送操作
     ===================================================================== */
  function sendXqMove(from, to) {
    if (pending) return;
    haptics?.tap?.();
    setPending();
    send?.({ t: 'xqMove', from, to });
    renderGame();
  }
  function sendGmMove(x, y) {
    if (pending) return;
    haptics?.tap?.();
    setPending();
    send?.({ t: 'gmMove', x, y });
    renderGame();
  }
  function sendGoMove(x, y) {
    if (pending) return;
    haptics?.tap?.();
    setPending();
    send?.({ t: 'goMove', x, y });
    renderGame();
  }
  function sendGoPass() {
    if (pending || !myTurn()) return;
    haptics?.tap?.();
    setPending();
    send?.({ t: 'goPass' });
    renderGame();
  }
  function sendShAction(action, amount) {
    if (pending || !myTurn()) return;
    haptics?.tap?.();
    const msg = { t: 'shAction', action };
    if (amount != null) msg.amount = amount;
    setPending(1400);
    send?.(msg);
    renderGame();
  }

  function onBoardClick(e) {
    const st = tableState;
    if (!key || key === 'sh' || !st || st.phase !== 'playing' || !st.game || !myTurn() || pending) return;
    const rect = el.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const g = GEOM[key];
    const px = ((e.clientX - rect.left) / rect.width) * g.W;
    const py = ((e.clientY - rect.top) / rect.height) * g.H;
    const cell = pointToCell(key, px, py, isFlip());
    if (!cell) return;
    if (key === 'gm' && st.game.board[gmIndex(cell.x, cell.y)] !== 0) { toast('这里已经有棋子了', 1400); sfx('deselect'); return; }
    if (key === 'go') {
      const idx0 = goIndex(cell.x, cell.y);
      if (st.game.board[idx0] !== 0) { toast('这里已经有棋子了', 1400); sfx('deselect'); return; }
      const r0 = goTryMove(st.game.board, idx0, st.you + 1, st.game.ko);
      if (!r0.ok) {
        toast(r0.reason === 'ko' ? '打劫：不能立即提回这一手' : r0.reason === 'suicide' ? '禁入点：落子后无气' : '这里不能落子', 1700);
        sfx('foul');
        return;
      }
    }
    if (key === 'xq') {
      const idx = xqIndex(cell.x, cell.y);
      const board = st.game.board;
      const p = board[idx];
      const mySide = st.you === 0 ? 'r' : 'b';
      const targets = xqLegalTargets();
      if (selectedFrom != null && targets.includes(idx)) {
        sendXqMove(selectedFrom, idx);
        return;
      }
      if (p && p !== '.' && xqPieceSide(p) === mySide) {
        const nextSel = selectedFrom === idx ? null : idx;
        selectedFrom = nextSel;
        haptics?.tap?.();
        sfx(nextSel == null ? 'deselect' : 'xq_select');
        drawBoard();
        if (el.hint) el.hint.textContent = hintText(st);
      } else if (selectedFrom != null) {
        selectedFrom = null;
        sfx('deselect');
        drawBoard();
        if (el.hint) el.hint.textContent = hintText(st);
      }
    } else if (key === 'gm') {
      if (st.game.board[gmIndex(cell.x, cell.y)] !== 0) { toast('这里已经有棋子了', 1400); return; }
      sendGmMove(cell.x, cell.y);
    } else if (key === 'go') {
      const idx = goIndex(cell.x, cell.y);
      if (st.game.board[idx] !== 0) { toast('这里已经有棋子了', 1400); return; }
      const r = goTryMove(st.game.board, idx, st.you + 1, st.game.ko);
      if (!r.ok) {
        toast(r.reason === 'ko' ? '打劫：不能立即提回这一手' : r.reason === 'suicide' ? '禁入点：落子后无气' : '这里不能落子', 1700);
        return;
      }
      sendGoMove(cell.x, cell.y);
    }
  }

  function onBoardMove(e) {
    if (!key || key === 'sh' || !tableState || tableState.phase !== 'playing' || !myTurn()) {
      if (hoverCell) { hoverCell = null; hoverSig = ''; drawBoard(); }
      if (el.canvas) el.canvas.style.cursor = 'default';
      return;
    }
    const rect = el.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const g = GEOM[key];
    const px = ((e.clientX - rect.left) / rect.width) * g.W;
    const py = ((e.clientY - rect.top) / rect.height) * g.H;
    const cell = pointToCell(key, px, py, isFlip());
    const sig = cell ? `${cell.x},${cell.y}` : '';
    if (sig !== hoverSig) {
      hoverSig = sig;
      hoverCell = cell;
      if (el.canvas) el.canvas.style.cursor = cell ? 'pointer' : 'default';
      if (key !== 'xq') drawBoard();
    }
  }

  function onActionAreaClick(e) {
    if (e.target.closest('#extraPassBtn')) { sendGoPass(); return; }
    const b = e.target.closest('[data-sh-action]');
    if (!b || b.disabled) return;
    const action = b.dataset.shAction;
    const amount = b.dataset.amount != null ? Number(b.dataset.amount) : undefined;
    sendShAction(action, amount);
  }

  /* =====================================================================
     外部接口
     ===================================================================== */
  function open(gameKey, hallArg) {
    if (!EXTRA_GAMES[gameKey]) return;
    if (key !== gameKey) {
      clearPending();
      resetSfxMark();
      key = gameKey;
      tableState = null;
      tables = [];
      online = 0;
      view = 'hall';
      selectedFrom = null;
      hoverCell = null;
      hoverSig = '';
    }
    if (Number.isInteger(hallArg) && hallArg >= 1 && hallArg <= 6) hallNo = hallArg;
    isOpen = true;
    const g = GEOM[key];
    if (el.canvas && g) el.canvas.style.aspectRatio = `${g.W} / ${g.H}`;
    renderAll();
    sendList();
  }

  function close() {
    isOpen = false;
    clearPending();
    selectedFrom = null;
    hoverCell = null;
    hoverSig = '';
    hall3d?.setActive(false);
  }

  function leave() {
    if (!key) return;
    send?.({ t: key + 'Leave' });
    clearPending();
    tableState = null;
    selectedFrom = null;
    hoverCell = null;
    view = 'hall';
    renderAll();
  }

  function onTables(msg) {
    if (!msg || (msg.game && key && msg.game !== key)) return;
    if (Array.isArray(msg.tables)) tables = msg.tables;
    if (Number.isFinite(Number(msg.online))) online = Number(msg.online);
    if (msg.hall) hallNo = Number(msg.hall) || hallNo;
    if (key) renderAll();
  }

  function onState(msg) {
    if (!msg || !key) return;
    const prev = tableState;
    tableState = msg;
    selectedFrom = null;
    hoverCell = null;
    hoverSig = '';
    clearPending();
    if (msg.phase === 'playing' || msg.phase === 'ended') view = 'game';
    else if (!prev || prev.tableId !== msg.tableId || view !== 'hall') view = 'panel';
    if (msg.phase === 'lobby') resetSfxMark();
    playStateSfx(prev, msg);
    if (isOpen) renderAll();
  }

  function onLeft() {
    clearPending();
    resetSfxMark();
    tableState = null;
    selectedFrom = null;
    hoverCell = null;
    hoverSig = '';
    view = 'hall';
    if (isOpen) {
      renderAll();
      sendList();
    }
  }

  /* ---------- 事件绑定（组件只初始化一次） ---------- */
  el.grid?.addEventListener('click', onGridClick);
  el.tabs?.addEventListener('click', (e) => {
    const b = e.target.closest('.hall-tab[data-hall]');
    if (!b) return;
    const h = Number(b.dataset.hall);
    if (!Number.isInteger(h) || h === hallNo) return;
    hallNo = h;
    haptics?.tap?.();
    sfx('click');
    renderTabs();
    sendList();
  });
  el.panelSeats?.addEventListener('click', onPanelSeatsClick);
  el.panelBack?.addEventListener('click', () => {
    if (!tableState) return;
    haptics?.tap?.();
    sfx('click');
    view = 'hall';
    renderAll();
    sendList();
  });
  el.myTable?.addEventListener('click', () => {
    if (!tableState || tableState.you == null) return;
    haptics?.tap?.();
    sfx('click');
    view = tableState.phase === 'lobby' ? 'panel' : 'game';
    renderAll();
  });
  el.readyBtn?.addEventListener('click', () => {
    const meP = me();
    if (!meP || !tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    sfx('click');
    send?.({ t: key + 'Ready', on: !meP.ready });
  });
  el.fillBtn?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby' || el.fillBtn.disabled) return;
    haptics?.tap?.();
    sfx('click');
    send?.({ t: key + 'FillBots' });
  });
  el.leaveBtn?.addEventListener('click', () => { haptics?.tap?.(); sfx('click'); leave(); });
  el.leaveGame?.addEventListener('click', () => { haptics?.tap?.(); sfx('click'); leave(); });
  el.actionArea?.addEventListener('click', onActionAreaClick);
  el.canvas?.addEventListener('click', onBoardClick);
  el.canvas?.addEventListener('pointermove', onBoardMove);
  el.canvas?.addEventListener('pointerleave', () => {
    if (!hoverCell) return;
    hoverCell = null;
    hoverSig = '';
    drawBoard();
  });

  return {
    open,
    close,
    leave,
    onTables,
    onState,
    onLeft,
    getState: () => ({ key, view, tableState, tables, hall: hallNo }),
    // 便于自动化测试
    _debug: { selectedFrom: () => selectedFrom }
  };
}
