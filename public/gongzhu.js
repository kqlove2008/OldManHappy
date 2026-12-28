// 拱猪厅：6 个大厅 × 4 张 3D 棋桌 × 4 个座位，在线 2/3/4 人规则与亮牌/结算界面。
import { avatarImgTag } from './shared/avatars.js';
import { audio } from './audio.js';
import { applyCardFace } from './shared/cards-ui.js';

const SEAT_COUNT = 4;
const SUITS = ['♠', '♥', '♣', '♦'];
const RANK_LABEL = { 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
const REVEALABLE = [36, 35, 30, 45];
const SQ = 36, DJ = 35, C10 = 30, HA = 45, S3 = 0, C2 = 50;
const HEARTS = [];
for (let id = 0; id < 52; id++) if (id % 4 === 1) HEARTS.push(id);
const RANK_NAME = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };
const heartName = (id) => `♥${RANK_NAME[rankOf(id)] || rankOf(id)}`;

const rankOf = (id) => 3 + Math.floor(id / 4);
const suitOf = (id) => id % 4;
const cardLabel = (id) => `${SUITS[suitOf(id)]}${RANK_LABEL[rankOf(id)]}`;
const isRed = (id) => suitOf(id) === 1 || suitOf(id) === 3;
const avatarHtml = (id) => avatarImgTag(id);

function heartValue(card, n, revealed) {
  const rank = rankOf(card);
  let v;
  if (rank === 14) v = -50;
  else if (rank === 13) v = -40;
  else if (rank === 12) v = -30;
  else if (rank === 11) v = -20;
  else if (rank >= 5 && rank <= 10) v = -10; // 5..10
  else v = n === 2 ? -10 : 0; // 2(rank 15)/3/4
  if (n === 4 && card === HA && revealed.has(HA)) v *= 2;
  return v;
}

function scoreCardValue(card, n, revealed) {
  if (card === SQ) return n === 4 && revealed.has(SQ) ? -200 : -100;
  if (card === DJ) return n === 4 && revealed.has(DJ) ? 200 : 100;
  if (card === C10) return 0;
  if (suitOf(card) === 1) return heartValue(card, n, revealed);
  return 0;
}

function isScoreCard(card, n) {
  if (card === SQ || card === DJ || card === C10) return true;
  if (suitOf(card) === 1) return n === 2 || (rankOf(card) >= 5 && rankOf(card) <= 14);
  return false;
}

function capturedBasicScore(captured, n, revealed) {
  const taken = new Set(captured);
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
  if (n !== 2 && allHearts) heartsScore = 200;
  const pigScore = hasPig ? (n === 4 && revealed.has(SQ) ? -200 : -100) : 0;
  const sheepScore = hasSheep ? (n === 4 && revealed.has(DJ) ? 200 : 100) : 0;
  let subtotal = heartsScore + pigScore + sheepScore;
  if (hasTrans) subtotal *= n === 4 && revealed.has(C10) ? 4 : 2;
  let score = subtotal;
  if (n !== 2 && allHearts && hasPig && hasSheep && hasTrans) score = 800;
  return score;
}

function pointChipHtml(card, n, revealed) {
  if (card === SQ) {
    const v = scoreCardValue(card, n, revealed);
    return `<span class="gz-point-chip neg">♠Q 猪 ${fmtScore(v)}</span>`;
  }
  if (card === DJ) {
    const v = scoreCardValue(card, n, revealed);
    return `<span class="gz-point-chip pos">♦J 羊 ${fmtScore(v)}</span>`;
  }
  if (card === C10) {
    const mult = n === 4 && revealed.has(C10) ? 4 : 2;
    return `<span class="gz-point-chip trans">♣10 变压 ×${mult}</span>`;
  }
  if (suitOf(card) === 1) {
    const v = heartValue(card, n, revealed);
    return `<span class="gz-point-chip ${v < 0 ? 'neg' : ''}">${heartName(card)} ${fmtScore(v)}</span>`;
  }
  return '';
}

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtScore = (n) => (n > 0 ? `+${n}` : `${n || 0}`);
const phaseText = (phase) =>
  phase === 'lobby' ? '等待中' : phase === 'ended' ? '已结束' : phase === 'handEnded' ? '结算中' : phase === 'reveal' ? '亮牌中' : '对局中';

function cardTag(card) {
  if (card === SQ) return '猪 -100';
  if (card === DJ) return '羊 +100';
  if (card === C10) return '变压 ×2';
  if (card === HA) return '红桃A -50';
  if (suitOf(card) === 1) {
    const r = rankOf(card);
    if (r === 13) return '红桃K -40';
    if (r === 12) return '红桃Q -30';
    if (r === 11) return '红桃J -20';
  }
  return '';
}

export function createGongzhuRoom({ send, toast, haptics, onHallUpdate, onViewChange } = {}) {
  const $ = (id) => document.getElementById(id);
  const hallView = $('gzHallView');
  const panelView = $('gzTablePanel');
  const gameView = $('gzGameView');
  const grid = $('gzTablesGrid');
  const panelSeats = $('gzPanelSeats');
  const seatsEl = $('gzSeats');
  const trickEl = $('gzTrick');
  const handsEl = $('gzHands');
  const tableArea = gameView ? gameView.querySelector('.gz-table-area') : null;
  const table3dCanvas = $('gzTable3d');
  let table3d = null;
  let table3dPromise = null;
  let table3dFailed = false;
  const overlayEl = $('gzResultOverlay');
  const trickScoreEl = $('gzTrickScore');
  const capturedEl = $('gzCaptured');
  const myTableBtn = $('btnGzMyTable');
  const onlineEl = $('gzOnlineHint');

  if (!hallView || !panelView || !gameView) {
    return { open() {}, close() {}, leave() {}, showPanel() {}, onTables() {}, onState() {}, onLeft() {}, handleLogout() {}, getState: () => ({}) };
  }

  let tables = [];
  let tableState = null;
  let view = 'hall';
  let isOpen = false;
  let lastNotifiedView = '';
  window.addEventListener('ddz:cardback', (e) => {
    const id = (e && e.detail && e.detail.id) || document.body.dataset.cardBack || 'wasteland';
    table3d?.setCardBack(id);
  });
  let handRevealed = false;
  let pendingPlay = false;
  let pendingTimer = 0;
  let dismissedEnded = false;
  const talkingSeats = new Set();

  const myPlayer = () => (tableState ? tableState.players.find((p) => p.index === tableState.you) : null);
  const controllerOf = (st, v) => (st.n === 2 ? v % 2 : v);

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = 0;
    pendingPlay = false;
  }

  /* ---------------- 旧 Unity WebGL 拱猪牌桌已停用，改用与斗地主统一的 Three.js 3D 牌桌 ---------------- */
  const USE_UNITY = false;
  let unityFrame = null;
  let unityReady = false;
  let unityFailed = false;
  let unityTimer = 0;
  let unityPendingMsg = null;
  const useUnity = () => USE_UNITY && !unityFailed;

  function ensureUnityFrame() {
    if (!useUnity() || unityFrame || !tableArea) return;
    const f = document.createElement('iframe');
    f.className = 'gz-unity-frame';
    f.title = 'Unity 拱猪 3D 牌桌';
    f.src = 'unity/index.html?v=101';
    f.setAttribute('allow', 'autoplay');
    tableArea.insertBefore(f, tableArea.firstChild);
    unityFrame = f;
    unityReady = false;
    unityPendingMsg = null;
    tableArea.classList.add('unity-on');
    clearTimeout(unityTimer);
    unityTimer = setTimeout(() => {
      if (!unityReady) {
        console.warn('Unity 拱猪加载超时，回退网页牌桌');
        dropUnity();
      }
    }, 45000);
  }

  function dropUnity() {
    if (unityFailed) return;
    unityFailed = true;
    clearTimeout(unityTimer);
    try {
      unityFrame?.remove();
    } catch {}
    unityFrame = null;
    unityReady = false;
    unityPendingMsg = null;
    tableArea?.classList.remove('unity-on');
    if (isOpen && view === 'game') renderAll();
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

  function unityPileState(st) {
    const n = st.n || (st.players || []).length || 4;
    const you = st.you;
    const activeSeat =
      (st.phase === 'play' || st.phase === 'reveal') && st.handSeats && st.turnHand != null
        ? st.handSeats[st.turnHand]
        : null;
    return (st.players || []).map((p) => {
      const rel = ((p.index - you) % n + n) % n;
      let pos;
      if (n === 2) pos = rel === 0 ? 0 : 2;
      else if (n === 3) pos = rel === 0 ? 0 : rel === 1 ? 1 : 3;
      else pos = rel;
      let count = 0;
      (st.handCounts || []).forEach((cnt, v) => {
        if (st.handSeats && st.handSeats[v] === p.index) count += cnt;
      });
      return { pos, count, active: activeSeat === p.index ? 1 : 0 };
    });
  }

  function sendUnityState() {
    if (!tableState || !unityFrame) return;
    postUnity({ type: 'gzState', piles: unityPileState(tableState) });
  }

  function sendUnityHide() {
    if (!unityFrame || !unityReady) return;
    try {
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: JSON.stringify({ type: 'gzHide' }) }, '*');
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
      if (!unityFrame) return;
      unityReady = true;
      clearTimeout(unityTimer);
      if (unityPendingMsg) {
        try {
          unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: unityPendingMsg }, '*');
        } catch {}
      }
      if (isOpen && view === 'game') sendUnityState();
      return;
    }
    if (msg.type === 'error') {
      dropUnity();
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

  function makeCardEl(card, { playable = false, revealable = false, revealed = false, dimmed = false, mini = false } = {}) {
    const rank = rankOf(card);
    const suit = SUITS[suitOf(card)];
    const el = document.createElement('div');
    el.className = 'card gz-card' + (isRed(card) ? ' red' : '') +
      (playable ? ' playable' : '') +
      (revealable ? ' revealable' : '') +
      (revealed ? ' revealed' : '') +
      (dimmed ? ' dimmed' : '') +
      (mini ? ' mini' : '');
    el.dataset.card = String(card);
    const tag = mini ? '' : cardTag(card);
    el.title = tag ? `${cardLabel(card)} · ${tag}` : cardLabel(card);
    applyCardFace(el, { rankLabel: RANK_LABEL[rank], suit, red: isRed(card) });
    if (revealed || tag) {
      el.insertAdjacentHTML(
        'beforeend',
        `${revealed ? '<span class="gz-card-flag">亮</span>' : ''}${tag ? `<span class="gz-card-tag">${tag}</span>` : ''}`
      );
    }
    return el;
  }

  function legalCardsFor(st, handIdx) {
    const hand = st.myHands[handIdx] || [];
    if (!hand.length) return [];
    let avail = hand.slice();
    if (!st.trick.length) {
      if (st.trickNo === 0 && st.forcedCard != null) {
        avail = hand.includes(st.forcedCard) ? [st.forcedCard] : avail;
      }
    } else {
      const leadSuit = suitOf(st.trick[0].card);
      const same = hand.filter((c) => suitOf(c) === leadSuit);
      if (same.length) avail = same;
    }
    if (st.n === 4 && st.revealed.length) {
      const rev = new Set(st.revealed);
      avail = avail.filter((c) => {
        if (!rev.has(c)) return true;
        const s = suitOf(c);
        if (st.suitFirstDone[s]) return true;
        return hand.filter((x) => suitOf(x) === s).length <= 1;
      });
    }
    return avail;
  }

  /* ---------------- 大厅 ---------------- */
  function renderHall() {
    if (!grid) return;
    grid.innerHTML = tables
      .map((table) => {
        const mine = !!(tableState && tableState.you != null && tableState.tableId === table.id);
        const phaseCls = table.phase === 'lobby' ? 'wait' : table.phase === 'ended' ? 'ended' : 'playing';
        const canSit = table.phase === 'lobby';
        const seats = [];
        for (let s = 0; s < SEAT_COUNT; s++) {
          const p = table.players.find((x) => x.seat === s);
          if (p) {
            const tags = [];
            if (p.isBot) tags.push('电脑');
            else if (table.phase === 'lobby' && p.ready) tags.push('已就绪');
            else if (p.auto) tags.push('托管');
            seats.push(`<button type="button" class="chk-table-seat gz-table-seat occupied seat-${s}${mine ? ' mine' : ''}${table.phase === 'lobby' && p.ready ? ' is-ready' : ''}" data-table="${table.id}" data-seat="${s}">
              <span class="chk-color-dot"></span>
              <span class="chk-seat-avatar">${avatarHtml(p.avatar)}</span>
              <span class="chk-seat-info"><b>${esc(p.name)}</b><small>${tags.join(' · ') || '已入座'}</small></span>
              ${table.phase === 'lobby' && p.ready ? '<span class="chk-seat-ready">已就绪</span>' : ''}
            </button>`);
          } else {
            seats.push(`<button type="button" class="chk-table-seat gz-table-seat empty seat-${s}" data-table="${table.id}" data-seat="${s}" ${canSit ? '' : 'disabled'}>
              <span class="chk-color-dot"></span><span class="chk-seat-empty">＋ 空位</span>
            </button>`);
          }
        }
        return `<article class="chk-table-card gz-table-card phase-${phaseCls}${mine ? ' mine' : ''}">
          <header class="chk-table-card-head"><b>拱猪桌 #${table.tableNo}</b><span class="chk-table-phase ${phaseCls}">${phaseText(table.phase)} · ${table.players.length}/4</span></header>
          <div class="chk-table-felt gz-table-felt">
            <div class="chk-table-center"><span class="chk-table-emblem">猪</span><small>4 人桌</small></div>
            <div class="chk-table-seats gz-table-seats">${seats.join('')}</div>
          </div>
          ${mine ? '<div class="chk-table-mine-tip">我的棋桌 · 点击回到棋桌</div>' : ''}
        </article>`;
      })
      .join('');
    if (onlineEl) onlineEl.textContent = grid && !grid.classList.contains('hidden') ? '' : '';
  }

  /* ---------------- 等待面板 ---------------- */
  function renderPanel() {
    const st = tableState;
    if (!st || st.you == null) return;
    if ($('gzPanelTitle')) $('gzPanelTitle').textContent = `拱猪桌 #${st.tableNo}`;
    if ($('gzPanelStatus')) $('gzPanelStatus').textContent = `${phaseText(st.phase)} · ${st.players.length}/4 人`;
    if (panelSeats) {
      const cards = [];
      for (let s = 0; s < SEAT_COUNT; s++) {
        const p = st.players.find((x) => x.seat === s);
        const mine = p && p.index === st.you;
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
            <small>${s + 1} 号位</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已就绪</span>' : ''}
          </div>`);
        } else {
          cards.push(`<button type="button" class="chk-panel-seat empty seat-${s}" data-seat="${s}" ${st.phase === 'lobby' ? '' : 'disabled'}>
            <span class="chk-color-dot"></span><span class="chk-seat-empty">＋ 空位</span><small>${s + 1} 号位</small>
          </button>`);
        }
      }
      panelSeats.innerHTML = cards.join('');
    }
    const p = myPlayer();
    if ($('gzReadyBtn')) {
      const btn = $('gzReadyBtn');
      btn.textContent = p && p.ready ? '取消准备' : '准备';
      btn.classList.toggle('primary', !(p && p.ready));
      btn.classList.toggle('ghost', !!(p && p.ready));
      btn.disabled = st.phase !== 'lobby';
    }
    if ($('gzFillBtn')) {
      const btn = $('gzFillBtn');
      btn.textContent = '直接补充人机并开局';
      const humans = st.players.filter((p) => !p.isBot);
      const allReady = humans.length > 0 && humans.every((p) => p.ready);
      btn.disabled = st.phase !== 'lobby' || st.players.length >= SEAT_COUNT || !allReady;
    }
    if ($('gzLeaveBtn')) $('gzLeaveBtn').disabled = false;
  }

  /* ---------------- 对局界面 ---------------- */
  function renderGame() {
    const st = tableState;
    if (!st) return;
    const n = st.n || st.players.length;
    const you = st.you;
    const me = myPlayer();
    const turnSeatIndex = st.phase === 'play' || st.phase === 'reveal' ? st.handSeats[st.turnHand] : null;
    const turnPlayer = turnSeatIndex != null ? st.players.find((p) => p.index === turnSeatIndex) : null;
    const winnerSet = new Set(st.phase === 'ended' ? st.winnerSeats || [] : []);

    if ($('gzHandLabel')) $('gzHandLabel').textContent = `第 ${st.handIndex || 1} 局`;
    if ($('gzRuleLabel')) {
      $('gzRuleLabel').textContent =
        n === 2 ? '2 人 · 对家计分' : n === 3 ? '3 人 · 51 张' : '4 人 · 标准亮牌';
    }

    // 顶部累计分
    if ($('gzScoreboard')) {
      $('gzScoreboard').innerHTML = st.players
        .map(
          (p) => `<span class="gz-score-chip${p.index === you ? ' me' : ''}${winnerSet.has(p.index) ? ' winner' : ''}">
            <span class="gz-score-avatar">${avatarHtml(p.avatar)}</span>
            <b>${esc(p.name)}</b>
            <i>${fmtScore(p.score)}</i>
          </span>`
        )
        .join('');
    }

    // 座位
    if (seatsEl) {
      const seatParts = st.players.map((p) => {
        const rel = (p.index - you + n) % n;
        const isTurn = st.phase === 'play' && turnSeatIndex === p.index;
        const cardsLeft = st.handCounts.reduce((sum, cnt, v) => sum + (st.handSeats[v] === p.index ? cnt : 0), 0);
        const tags = [];
        if (p.index === you) tags.push('<span class="gz-tag me">你</span>');
        if (p.isBot) tags.push('<span class="gz-tag bot">电脑</span>');
        if (p.auto && !p.isBot) tags.push('<span class="gz-tag auto">托管</span>');
        if (talkingSeats.has(p.seat)) tags.push('<span class="gz-tag talking">🎙 说话中</span>');
        if (winnerSet.has(p.index)) tags.push('<span class="gz-tag win">获胜</span>');
        if (isTurn) tags.push('<span class="gz-tag turn">出牌中</span>');
        return `<div class="gz-seat pos-${rel} seat-${p.seat}${p.index === you ? ' me' : ''}${isTurn ? ' active' : ''}${winnerSet.has(p.index) ? ' winner' : ''}">
          <span class="gz-seat-avatar">${avatarHtml(p.avatar)}</span>
          <div class="gz-seat-info">
            <b>${esc(p.name)}</b>
            <div class="gz-seat-tags">${tags.join('')}</div>
          </div>
          <span class="gz-seat-cards">${cardsLeft} 张</span>
          <span class="gz-seat-score${p.score >= 0 ? ' plus' : ' minus'}">${fmtScore(p.score)}</span>
        </div>`;
      });
      seatsEl.className = `gz-seats n-${n}`;
      seatsEl.innerHTML = seatParts.join('');
    }

    // 中央状态
    if ($('gzTurnStatus')) {
      let txt = '';
      if (st.phase === 'reveal') {
        const done = st.revealDone[you];
        txt = done ? '已选择亮牌，等待其他人…' : '亮牌阶段：点击要亮的牌，再点「开始出牌」';
      } else if (st.phase === 'play') {
        if (turnPlayer) {
          txt = turnSeatIndex === you ? '轮到你出牌' : `等待 ${turnPlayer.name} 出牌…`;
          if (turnPlayer.auto && !turnPlayer.isBot) txt = `${turnPlayer.name} 托管出牌中…`;
        }
      } else if (st.phase === 'handEnded') txt = '本局结算';
      else if (st.phase === 'ended') txt = '对局结束';
      $('gzTurnStatus').textContent = txt;
    }
    if ($('gzForcedHint')) {
      let hint = '';
      if (st.phase === 'play' && !st.trick.length && st.trickNo === 0 && st.forcedCard != null) {
        hint = `首局首出必须出 ${cardLabel(st.forcedCard)}`;
      } else if (st.phase === 'reveal') {
        hint = '亮牌后该牌分值加倍；亮满 3 张时第 4 张自动亮出';
      }
      $('gzForcedHint').textContent = hint;
    }

    // 当前一轮出牌
    if (trickEl) {
      if (st.phase === 'reveal') {
        trickEl.innerHTML = '<div class="gz-trick-empty">亮牌阶段</div>';
      } else if (st.trick.length) {
        trickEl.innerHTML = st.trick
          .map((entry) => {
            const p = st.players.find((x) => x.index === controllerOf(st, entry.hand));
            const el = makeCardEl(entry.card, { mini: true });
            return `<div class="gz-trick-play"><span class="gz-trick-name">${esc(p ? p.name : '')}</span>${el.outerHTML}</div>`;
          })
          .join('');
      } else {
        const leaderHand = st.turnHand;
        const leader = leaderHand != null ? st.players.find((x) => x.index === controllerOf(st, leaderHand)) : null;
        trickEl.innerHTML = `<div class="gz-trick-empty">${leader ? `等待 ${esc(leader.name)} 出牌` : '等待开局'}</div>`;
      }
    }

    // 当前一轮的分牌与合计
    if (trickScoreEl) {
      const n = st.n || 1;
      const rev = new Set(st.revealed || []);
      const cards = st.trick.map((x) => x.card);
      if (st.phase === 'reveal') {
        trickScoreEl.innerHTML = '';
      } else if (!cards.length) {
        trickScoreEl.innerHTML = '<span class="gz-trick-score-label">本轮分牌</span><span class="gz-point-chip zero">暂无分牌</span>';
      } else {
        let sum = 0;
        let hasTrans = false;
        let mult = 1;
        const chips = [];
        for (const c of cards) {
          if (c === C10) {
            hasTrans = true;
            mult = n === 4 && rev.has(C10) ? 4 : 2;
            chips.push(pointChipHtml(c, n, rev));
          } else {
            const val = scoreCardValue(c, n, rev);
            if (val !== 0 || isScoreCard(c, n)) {
              sum += val;
              chips.push(pointChipHtml(c, n, rev));
            }
          }
        }
        const total = hasTrans ? sum * mult : sum;
        const cls = total > 0 ? 'pos' : total < 0 ? 'neg' : 'zero';
        if (!chips.length) chips.push('<span class="gz-point-chip zero">无分牌</span>');
        trickScoreEl.innerHTML = `<span class="gz-trick-score-label">本轮分牌</span>${chips.join('')}<b class="gz-trick-total ${cls}">${fmtScore(total)}</b>`;
      }
    }

    // 已获取的分牌（正分 / 负分 / 变压器）
    if (capturedEl) {
      if (st.phase === 'reveal') {
        capturedEl.classList.add('hidden');
        capturedEl.innerHTML = '';
      } else {
        capturedEl.classList.remove('hidden');
        const n = st.n || 1;
        const rev = new Set(st.revealed || []);
        const rows = [];
        if (n === 2) {
          for (let v = 0; v < st.handCount; v++) {
            const owner = st.handSeats[v];
            const p = st.players.find((x) => x.index === owner);
            const all = st.capturedHands?.[v] || [];
            const caps = all.filter((c) => isScoreCard(c, n));
            const basic = capturedBasicScore(all, n, rev);
            const isMe = owner === st.you;
            rows.push(`<div class="gz-cap-row seat-${p ? p.seat : 0}${isMe ? ' me' : ''}">
              <div class="gz-cap-head"><span class="chk-color-dot"></span><b>牌组 ${v + 1}</b><small>${esc(p ? p.name : '')}${isMe ? '（你）' : ''}</small><i class="${basic >= 0 ? 'plus' : 'minus'}">${fmtScore(basic)}</i></div>
              <div class="gz-cap-cards">${caps.length ? caps.map((c) => pointChipHtml(c, n, rev)).join('') : '<span class="gz-cap-empty">暂无分牌</span>'}</div>
            </div>`);
          }
        } else {
          for (const p of st.players.slice().sort((a, b) => a.index - b.index)) {
            const all = st.capturedHands?.[p.index] || [];
            const caps = all.filter((c) => isScoreCard(c, n));
            const basic = capturedBasicScore(all, n, rev);
            rows.push(`<div class="gz-cap-row seat-${p.seat}${p.index === st.you ? ' me' : ''}">
              <div class="gz-cap-head"><span class="chk-color-dot"></span><b>${esc(p.name)}${p.index === st.you ? '（你）' : ''}</b><i class="${basic >= 0 ? 'plus' : 'minus'}">${fmtScore(basic)}</i></div>
              <div class="gz-cap-cards">${caps.length ? caps.map((c) => pointChipHtml(c, n, rev)).join('') : '<span class="gz-cap-empty">暂无分牌</span>'}</div>
            </div>`);
          }
        }
        capturedEl.innerHTML = `<div class="gz-cap-title">已获分牌 <small>实时统计（含亮牌 / 变压器加倍）</small></div><div class="gz-cap-grid">${rows.join('')}</div>`;
      }
    }

    // 亮牌条
    const revealBar = $('gzRevealBar');
    if (revealBar) {
      const show = st.phase === 'reveal';
      revealBar.classList.toggle('hidden', !show);
      if (show) {
        const info = $('gzRevealInfo');
        if (info) {
          const names = st.revealed.length
            ? st.revealed.map((c) => `${cardLabel(c)}(${c === C10 ? '×4' : '×2'})`).join('、')
            : '尚未亮牌';
          const done = st.revealDone[you];
          info.textContent = done ? `已选择完毕 · 已亮：${names}` : `已亮：${names}`;
        }
        const btn = $('gzRevealDone');
        if (btn) {
          const done = !!st.revealDone[you];
          btn.disabled = done;
          btn.textContent = done ? '等待其他人…' : '开始出牌';
        }
      }
    }

    // 手牌
    renderHands(st);

    // 提示
    if ($('gzActionHint')) {
      let hint = '';
      const auto = me && me.auto;
      if (st.phase === 'reveal') {
        hint = st.revealDone[you] ? '等待其他玩家确认亮牌…' : '点击带「亮」标记的牌可亮牌（猪 / 羊 / 变压器 / 红桃A），然后点「开始出牌」';
      } else if (st.phase === 'play') {
        if (auto) hint = '托管中，自动出牌…';
        else if (turnSeatIndex === you) {
          const hasForced = st.trickNo === 0 && st.forcedCard != null && !st.trick.length;
          hint = hasForced ? `请出 ${cardLabel(st.forcedCard)}` : '轮到你出牌：点击一张可出的牌';
        } else if (turnPlayer) hint = `等待 ${turnPlayer.name} 出牌…`;
      } else if (st.phase === 'handEnded') hint = '下一局自动开始…';
      else if (st.phase === 'ended') hint = '对局结束';
      $('gzActionHint').textContent = hint;
    }

    // 结算浮层
    if (overlayEl) renderOverlay(st, winnerSet, me);
  }

  function handLabel(st, v) {
    if (st.n === 2) return v === 0 || v === 2 ? `你的牌组 ${v === 0 ? '1' : '2'}` : `牌组 ${v + 1}`;
    return '我的手牌';
  }

  function renderHands(st) {
    if (!handsEl) return;
    const myKeys = Object.keys(st.myHands || {}).map(Number).sort((a, b) => a - b);
    if (!myKeys.length) {
      handsEl.innerHTML = '';
      return;
    }
    const me = myPlayer();
    const myTurn = st.phase === 'play' && st.turnHand != null && st.handSeats[st.turnHand] === st.you && !(me && me.auto);
    const html = [];
    for (const v of myKeys) {
      const cardsArr = st.myHands[v] || [];
      const isActiveHand = myTurn && st.turnHand === v;
      const legal = isActiveHand ? new Set(legalCardsFor(st, v)) : new Set();
      const inReveal = st.phase === 'reveal';
      const revealDone = inReveal && st.revealDone[st.you];
      const cardsHtml = cardsArr
        .map((card) => {
          if (inReveal) {
            const canReveal = !revealDone && REVEALABLE.includes(card);
            const isRevealed = st.revealed.includes(card);
            return makeCardEl(card, {
              revealable: canReveal && !isRevealed,
              revealed: isRevealed,
              dimmed: false
            }).outerHTML;
          }
          const playable = isActiveHand && legal.has(card) && !pendingPlay;
          return makeCardEl(card, {
            playable,
            dimmed: isActiveHand ? !legal.has(card) : true
          }).outerHTML;
        })
        .join('');
      const activeLabel = isActiveHand ? '<span class="gz-hand-active">轮到你出牌</span>' : '';
      html.push(`<div class="gz-hand-row${isActiveHand ? ' active' : ''}${inReveal ? ' revealing' : ''}" data-hand="${v}">
        <div class="gz-hand-head"><span class="gz-hand-label">${handLabel(st, v)}</span>${activeLabel}</div>
        <div class="gz-hand-cards">${cardsHtml}</div>
      </div>`);
    }
    handsEl.innerHTML = html.join('');
  }

  function renderOverlay(st, winnerSet, me) {
    const res = st.lastResult;
    const show = !!res && (st.phase === 'handEnded' || st.phase === 'ended');
    if (!show) {
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
      return;
    }
    if (st.phase === 'ended' && dismissedEnded) {
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
      return;
    }
    const ended = st.phase === 'ended' || res.matchEnded;
    const title = ended ? '对局结束' : `第 ${res.handIndex} 局结算`;
    const rows = st.players
      .map((p) => {
        const hs = res.handScores ? res.handScores[p.index] : 0;
        const win = ended && winnerSet.has(p.index);
        return `<div class="gz-result-row${p.index === st.you ? ' me' : ''}${win ? ' winner' : ''}">
          <span class="gz-result-name">${esc(p.name)}${win ? ' 🏆' : ''}</span>
          <span class="gz-result-hand ${hs >= 0 ? 'plus' : 'minus'}">本局 ${fmtScore(hs)}</span>
          <b class="gz-result-total ${p.score >= 0 ? 'plus' : 'minus'}">累计 ${fmtScore(p.score)}</b>
        </div>`;
      })
      .join('');
    let basicLine = '';
    if (st.n === 2 && res.basicScores) {
      basicLine = `<div class="gz-result-basic">四组基本分：${res.basicScores.map((v, i) => `牌组${i + 1} ${fmtScore(v)}`).join(' · ')}（对家差值计分）</div>`;
      if (Array.isArray(res.teamBasicScores)) {
        const n0 = esc(st.players[0]?.name || '玩家1');
        const n1 = esc(st.players[1]?.name || '玩家2');
        basicLine += `<div class="gz-result-basic">对家基本分：${n0} ${fmtScore(res.teamBasicScores[0])} · ${n1} ${fmtScore(res.teamBasicScores[1])}</div>`;
      }
    }
    const winNames = ended
      ? st.players.filter((p) => winnerSet.has(p.index)).map((p) => p.name).join('、')
      : '';
    overlayEl.classList.remove('hidden');
    overlayEl.innerHTML = `<div class="gz-result-card">
      <b class="gz-result-title">${title}</b>
      ${ended ? `<div class="gz-result-winners">${esc(winNames || '本局结束')} 获胜</div>` : ''}
      <div class="gz-result-rows">${rows}</div>
      ${basicLine}
      ${ended ? '<button type="button" class="btn primary gz-result-back" id="gzResultBack">返回棋桌</button>' : '<div class="gz-result-next">下一局自动开始…</div>'}
    </div>`;
  }

  function ensureTable3D() {
    if (table3d || table3dFailed || !table3dCanvas) return table3d;
    if (!table3dPromise) {
      table3dPromise = import('./cardtable3d.js?v=123')
        .then(({ CardTable3D }) => {
          if (table3dFailed) return null;
          const inst = new CardTable3D(table3dCanvas, { game: 'gongzhu', title: '欢乐拱猪' });
          inst.setReducedMotion(document.body.classList.contains('reduce-motion'));
          inst.setCardBack(document.body.dataset.cardBack || 'wasteland');
          table3d = inst;
          tableArea?.classList.add('has-3d');
          if (view === 'game') {
            inst.setActive(true);
            syncTable3D();
          }
          return inst;
        })
        .catch(() => {
          table3dFailed = true;
          tableArea?.classList.remove('has-3d');
          return null;
        });
    }
    return table3d;
  }

  function syncTable3D() {
    const st = tableState;
    if (!table3d || !st || view !== 'game') return;
    const n = st.n || st.players.length;
    const turnSeatIndex = st.phase === 'play' ? st.handSeats?.[st.turnHand] : null;
    const winnerSet = new Set(st.phase === 'ended' ? st.winnerSeats || [] : []);
    const counts = Array.isArray(st.handCounts) ? st.handCounts : [];
    const handSeats = Array.isArray(st.handSeats) ? st.handSeats : [];
    const players = st.players.map((p) => {
      let cardsLeft = 0;
      for (let v = 0; v < counts.length; v++) if (handSeats[v] === p.index) cardsLeft += counts[v] || 0;
      return {
        seat: p.index,
        avatar: p.avatar,
        cardCount: Math.max(2, cardsLeft || p.handCount || 6),
        active: st.phase === 'play' && turnSeatIndex === p.index,
        won: winnerSet.has(p.index)
      };
    });
    table3d.setReducedMotion(document.body.classList.contains('reduce-motion'));
    table3d.setCardBack(document.body.dataset.cardBack || 'wasteland');
    table3d.setState({ you: st.you, players, activeSeat: turnSeatIndex, count: n });
  }

  function syncViews() {
    const seated = !!(tableState && tableState.you != null);
    if (!seated) view = 'hall';
    if ((view === 'panel' || view === 'game') && !seated) view = 'hall';
    hallView.classList.toggle('hidden', view !== 'hall');
    panelView.classList.toggle('hidden', view !== 'panel');
    gameView.classList.toggle('hidden', view !== 'game');
    gameView.closest('.gz-shell')?.classList.toggle('gz-in-game', view === 'game');
    if (view === 'game') {
      ensureTable3D();
      table3d?.setActive(true);
    } else {
      table3d?.setActive(false);
    }
    if (view !== 'game') handRevealed = false;
    if (myTableBtn) myTableBtn.classList.toggle('hidden', !(seated && view === 'hall'));
    if (view !== lastNotifiedView) {
      lastNotifiedView = view;
      onViewChange?.(view);
    }
  }

  function ensureHandVisible() {
    if (!handsEl) return;
    requestAnimationFrame(() => {
      const r = handsEl.getBoundingClientRect();
      if (!r.height) return;
      if (r.bottom > window.innerHeight - 6) {
        window.scrollBy({ top: r.bottom - window.innerHeight + 14, behavior: 'smooth' });
      }
    });
  }

  function renderAll() {
    syncViews();
    renderHall();
    if (view === 'panel') renderPanel();
    if (view === 'game') {
      renderGame();
      syncTable3D();
      if (lastNotifiedView === 'game' && !handRevealed) {
        handRevealed = true;
        ensureHandVisible();
      }
    }
    syncUnity();
    onHallUpdate?.(tables, tableState);
  }

  function showPanel() {
    if (!tableState || tableState.you == null) view = 'hall';
    else if (tableState.phase === 'lobby' || tableState.phase === 'ended') view = 'panel';
    else view = 'game';
    renderAll();
  }

  function leave() {
    clearPending();
    if (tableState && tableState.you != null) send?.({ t: 'gzLeave' });
    tableState = null;
    view = 'hall';
    dismissedEnded = false;
    talkingSeats.clear();
    renderAll();
  }

  /* ---------------- 事件 ---------------- */
  grid?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-table][data-seat]') : null;
    if (!btn) return;
    const tableId = Number(btn.dataset.table);
    const seat = Number(btn.dataset.seat);
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;
    const p = table.players.find((x) => x.seat === seat);
    const mine = !!(tableState && tableState.you != null && tableState.tableId === tableId);
    if (p) {
      if (mine) showPanel();
      else toast?.('这个座位已经有人了', 1800);
      return;
    }
    if (table.phase !== 'lobby') {
      toast?.('这张棋桌正在对局中，请选择其他棋桌', 2200);
      return;
    }
    haptics?.tap?.();
    send?.({ t: 'gzSit', tableId, seat });
  });

  panelSeats?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-seat].empty') : null;
    if (!btn || !tableState || tableState.phase !== 'lobby') return;
    const seat = Number(btn.dataset.seat);
    if (!Number.isInteger(seat)) return;
    haptics?.tap?.();
    send?.({ t: 'gzSit', tableId: tableState.tableId, seat });
  });

  handsEl?.addEventListener('click', (e) => {
    const cardEl = e.target instanceof Element ? e.target.closest('.gz-card') : null;
    if (!cardEl || !tableState) return;
    const card = Number(cardEl.dataset.card);
    if (!Number.isFinite(card)) return;
    const handRow = cardEl.closest('.gz-hand-row');
    const handIdx = handRow ? Number(handRow.dataset.hand) : Number(tableState.you);
    if (tableState.phase === 'reveal') {
      if (tableState.revealDone[tableState.you]) return;
      if (!REVEALABLE.includes(card)) return;
      if (!(tableState.myHands[handIdx] || []).includes(card)) return;
      if (tableState.revealed.includes(card)) return;
      haptics?.tap?.();
      send?.({ t: 'gzReveal', card });
      return;
    }
    if (tableState.phase !== 'play' || pendingPlay) return;
    if (tableState.turnHand !== handIdx) return;
    if (tableState.handSeats[handIdx] !== tableState.you) return;
    const me = myPlayer();
    if (me && me.auto) return;
    const legal = legalCardsFor(tableState, handIdx);
    if (!legal.includes(card)) return;
    pendingPlay = true;
    haptics?.tap?.();
    send?.({ t: 'gzPlay', card });
    pendingTimer = setTimeout(() => {
      pendingPlay = false;
      pendingTimer = 0;
    }, 1500);
    renderGame();
  });

  $('gzPanelBack')?.addEventListener('click', () => {
    haptics?.tap?.();
    view = 'hall';
    renderAll();
  });
  $('gzReadyBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    const me = myPlayer();
    haptics?.tap?.();
    send?.({ t: 'gzReady', on: !(me && me.ready) });
  });
  $('gzFillBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'gzFillBots' });
  });
  const leaveClick = () => {
    haptics?.tap?.();
    leave();
  };
  $('gzLeaveBtn')?.addEventListener('click', leaveClick);
  $('gzLeaveGame')?.addEventListener('click', leaveClick);
  myTableBtn?.addEventListener('click', () => {
    haptics?.tap?.();
    showPanel();
  });
  $('gzRevealDone')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'reveal') return;
    haptics?.tap?.();
    send?.({ t: 'gzRevealDone' });
  });
  overlayEl?.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.id === 'gzResultBack') {
      haptics?.tap?.();
      dismissedEnded = true;
      view = 'panel';
      renderAll();
    }
  });

  return {
    open() {
      isOpen = true;
      send?.({ t: 'gzList' });
      if (tableState && tableState.you != null) {
        if (tableState.phase === 'lobby') view = view === 'hall' ? 'panel' : view;
        else if (tableState.phase === 'ended') view = 'game';
        else view = 'game';
      } else {
        view = 'hall';
      }
      renderAll();
    },
    close() {
      isOpen = false;
      clearPending();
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
      dismissedEnded = false;
      // 出牌 / 轮到你 / 胜负 音效
      try {
        if (msg && prev && prev.tableId === msg.tableId) {
          if (msg.phase === 'play' && prev.phase === 'play') {
            const before = (prev.trick || []).length;
            const after = (msg.trick || []).length;
            if (after > before) audio.playSfx('play');
            const myTurnNow =
              msg.turnHand != null && msg.handSeats && msg.handSeats[msg.turnHand] === msg.you;
            const myTurnBefore =
              prev.turnHand != null && prev.handSeats && prev.handSeats[prev.turnHand] === prev.you;
            if (myTurnNow && !myTurnBefore) audio.playSfx('turn');
          } else if (msg.phase === 'play' && prev.phase !== 'play') {
            audio.playSfx('turn');
          }
          if (msg.phase === 'ended' && prev.phase !== 'ended') {
            const scores = (msg.players || []).map((p) => p.score || 0);
            const mine = (msg.players || []).find((p) => p.index === msg.you)?.score || 0;
            audio.playSfx(mine >= Math.max(...scores) ? 'win' : 'lose');
          }
        }
      } catch {}
      if (!msg || msg.you == null) {
        view = 'hall';
      } else {
        const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
        if (msg.phase === 'lobby') {
          if (newlySeated || view === 'game') view = 'panel';
        } else if (msg.phase === 'ended') {
          if (newlySeated) view = 'game';
          else if (view !== 'panel') view = 'game';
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
      dismissedEnded = false;
      talkingSeats.clear();
      renderAll();
    },
    handleLogout() {
      clearPending();
      tableState = null;
      view = 'hall';
      dismissedEnded = false;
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
    },
    getState() {
      return { tables, tableState, view, talkingSeats: [...talkingSeats], unity: { ready: unityReady, failed: unityFailed, enabled: useUnity() } };
    }
  };
}
