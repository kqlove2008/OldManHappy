// 台球室：6 个大厅 × 4 张 3D 台球桌 × 2 个座位（简化中式八球）。
// 对局使用 Three.js 3D 球桌场景（billiards3d.js），WebGL 不可用时退回 2D 画布。
import { avatarById } from './shared/avatars.js';
import { audio } from './audio.js';
import { BL, ballGroup, cloneBalls } from './shared/billiards-physics.js?v=98';

const SEAT_COUNT = 2;
const SIDE_NAME = ['1 号位', '2 号位'];
const GROUP_LABEL = ['实色', '花色'];
const BALL_COLORS = {
  1: '#f2bc16', 2: '#1f57d6', 3: '#d92b2b', 4: '#7a2fc2', 5: '#ef6f16',
  6: '#128a4c', 7: '#7c1f24', 8: '#101215',
  9: '#f2bc16', 10: '#1f57d6', 11: '#d92b2b', 12: '#7a2fc2', 13: '#ef6f16',
  14: '#128a4c', 15: '#7c1f24'
};
const avatarEmoji = (id) => avatarById(id || 'tiger').emoji;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const phaseText = (phase) => (phase === 'playing' ? '对局中' : phase === 'ended' ? '结算中' : '等待中');
const isStripe = (id) => id >= 9 && id <= 15;

// 蓄力：0.06 → 1.0 → 0.06 往复循环（单程约 0.95 秒）
const CHARGE_CYCLE = 1900;
function powerAt(elapsed) {
  const p = ((elapsed % CHARGE_CYCLE) + CHARGE_CYCLE) % CHARGE_CYCLE / CHARGE_CYCLE;
  const tri = p < 0.5 ? p * 2 : (1 - p) * 2;
  return 0.06 + 0.94 * tri;
}

export function createBilliardsRoom({ send, toast, haptics, onHallUpdate, onViewChange } = {}) {
  const $ = (id) => document.getElementById(id);
  const hallView = $('blHallView');
  const panelView = $('blTablePanel');
  const gameView = $('blGameView');
  const grid = $('blTablesGrid');
  const panelSeats = $('blPanelSeats');
  const playersEl = $('blPlayers');
  const overlayEl = $('blResultOverlay');
  const canvas = $('blCanvas');
  const myTableBtn = $('btnBlMyTable');
  const onlineEl = $('blOnlineHint');
  const powerEl = $('blPower');
  const powerFill = $('blPowerFill');
  const powerText = $('blPowerText');

  if (!hallView || !panelView || !gameView) {
    return {
      open() {}, close() {}, leave() {}, showPanel() {}, onTables() {}, onState() {}, onLeft() {},
      handleLogout() {}, onRtcState() {}, getState: () => ({})
    };
  }

  let tables = [];
  let tableState = null;
  let view = 'hall';
  let pending = false;
  let pendingTimer = 0;
  let lastNotifiedView = '';
  let dismissedEnded = false;
  const talkingSeats = new Set();

  /* ---------------- 3D 引擎 / 动画 ---------------- */
  let engine = null;
  let engineLoading = false;
  let engineFailed = false;
  let viewBalls = null; // 静止时的球（可能含本地摆放的白球）
  let viewTableId = null;
  let animHandledSeq = 0;
  let anim = null; // { seq, shooter }
  let queuedShot = null;
  let uiRaf = 0;
  let lastUiTs = 0;

  /* ---------------- 瞄准 / 蓄力 / 自由球 ---------------- */
  let aimAngle = null;
  let charging = false;
  let chargeStart = 0;
  let power = 0.06;
  let placing = false;
  let ballPlaced = false; // 自由球是否已经摆好
  let cuePosLocal = null; // 本地摆放后的白球位置 {x,y}
  let pointerDown = false;
  let sentSeq = 0;
  let lastClackAt = 0;
  let lastRailAt = 0;
  let lastPotAt = 0;

  /* ---------------- 内嵌 Unity WebGL（台球对局；加载失败自动回退网页 3D） ---------------- */
  const USE_UNITY = true;
  let unityFrame = null;
  let unityReady = false;
  let unityFailed = false;
  let unityLoadTimer = 0;
  let unityAnimating = false;
  let pendingUnityMsg = null;
  const useUnity = () => USE_UNITY && !unityFailed;

  const myPlayer = () => (tableState ? tableState.players.find((p) => p.seat === tableState.you) : null);

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = 0;
    pending = false;
  }

  function myShootReady() {
    if (!tableState || tableState.phase !== 'playing') return false;
    if (tableState.turn !== tableState.you) return false;
    if (anim || pending) return false;
    const me = myPlayer();
    if (me && me.auto) return false;
    return true;
  }

  function ballInHandActive() {
    return myShootReady() && !!tableState.ballInHand && !ballPlaced;
  }

  function effectiveBalls() {
    if (!tableState || !tableState.balls) return null;
    const bs = cloneBalls(tableState.balls);
    if (cuePosLocal) {
      const cue = bs.find((b) => b.id === 0);
      if (cue) {
        cue.x = cuePosLocal.x;
        cue.y = cuePosLocal.y;
        cue.active = true;
      }
    }
    return bs;
  }

  function syncIdleBalls() {
    if (anim) return;
    const bs = effectiveBalls();
    if (!bs) return;
    viewBalls = cloneBalls(bs);
    if (engine) engine.setBalls(bs);
  }

  function defaultAim() {
    const st = tableState;
    if (!st || !st.balls) return st && st.you === 1 ? Math.PI : 0;
    const cue = st.balls.find((b) => b.id === 0 && b.active);
    if (!cue) return 0;
    const group = st.groups ? st.groups[st.you] : null;
    let targets = st.balls.filter((b) => b.active && b.id !== 0 && b.id !== 8 && (group == null || ballGroup(b.id) === group));
    if (group != null && !targets.length) targets = st.balls.filter((b) => b.active && b.id === 8);
    if (!targets.length) targets = st.balls.filter((b) => b.active && b.id !== 0);
    if (!targets.length) return st.you === 1 ? Math.PI : 0;
    let best = targets[0];
    let bd = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.x - cue.x, t.y - cue.y);
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return Math.atan2(best.y - cue.y, best.x - cue.x);
  }

  function onPoolEvent(ev) {
    const now = performance.now();
    if (ev.type === 'ball') {
      if (ev.v > 0.14 && now - lastClackAt > 26) {
        lastClackAt = now;
        audio.playSfx('clack');
      }
    } else if (ev.type === 'rail') {
      if (ev.v > 0.16 && now - lastRailAt > 45) {
        lastRailAt = now;
        audio.playSfx('bank');
      }
    } else if (ev.type === 'pot') {
      if (now - lastPotAt > 80) {
        lastPotAt = now;
        audio.playSfx('pot');
      }
    }
  }

  function ensureEngine() {
    if (useUnity()) return;
    if (engine || engineLoading || engineFailed) return;
    if (!canvas || !window.WebGLRenderingContext) {
      engineFailed = true;
      return;
    }
    engineLoading = true;
    import('./billiards3d.js?v=98')
      .then(({ Billiards3D }) => {
        engineLoading = false;
        engine = new Billiards3D(canvas, { onEvent: onPoolEvent });
        window.__ddzBlEngine = engine;
        engine.setActive(view === 'game');
        engine.resize();
        engine.setCameraSide(0, true);
        syncIdleBalls();
        renderGame();
      })
      .catch((err) => {
        console.warn('台球 3D 场景初始化失败，使用 2D 备用画面', err);
        engineLoading = false;
        engineFailed = true;
      });
  }

  /* ---------------- Unity 桥 ---------------- */
  function unityWrap() {
    return canvas ? canvas.closest('.bl-table-wrap') : null;
  }

  function ensureUnityFrame() {
    if (!useUnity() || unityFrame) return;
    const wrap = unityWrap();
    if (!wrap) {
      unityFailed = true;
      return;
    }
    const f = document.createElement('iframe');
    f.className = 'bl-unity-frame';
    f.title = 'Unity 台球 3D';
    f.src = 'unity/index.html?v=100';
    f.setAttribute('allow', 'autoplay');
    wrap.appendChild(f);
    unityFrame = f;
    wrap.classList.add('unity-on');
    unityReady = false;
    pendingUnityMsg = null;
    clearTimeout(unityLoadTimer);
    unityLoadTimer = setTimeout(() => {
      if (!unityReady) {
        console.warn('Unity WebGL 加载超时，回退到网页 3D');
        dropUnityToFallback();
      }
    }, 45000);
  }

  function dropUnityToFallback() {
    if (unityFailed) return;
    unityFailed = true;
    clearTimeout(unityLoadTimer);
    try {
      unityFrame?.remove();
    } catch {}
    unityFrame = null;
    unityReady = false;
    pendingUnityMsg = null;
    unityWrap()?.classList.remove('unity-on');
    setChargeUI(false, 0);
    if (view === 'game') {
      syncLoop();
      renderGame();
    }
  }

  function sendUnityState() {
    if (!tableState || !unityFrame) return;
    const ts = tableState;
    const msg = {
      type: 'blState',
      phase: ts.phase,
      you: ts.you,
      turn: ts.turn,
      shotCount: ts.shotCount,
      shotSeq: ts.shotSeq,
      ballInHand: !!ts.ballInHand,
      balls: (ts.balls || []).map((b) => [b.id, +b.x.toFixed(2), +b.y.toFixed(2), b.active ? 1 : 0]),
      lastShot: ts.lastShot
        ? {
            seq: ts.lastShot.seq,
            shooter: ts.lastShot.shooter,
            angle: ts.lastShot.shot ? ts.lastShot.shot.angle : 0,
            power: ts.lastShot.shot ? ts.lastShot.shot.power : 0.5
          }
        : null
    };
    const raw = JSON.stringify(msg);
    pendingUnityMsg = raw;
    if (!unityReady) return;
    try {
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: raw }, '*');
    } catch {}
  }

  function sendUnityHide() {
    if (!unityFrame || !unityReady) return;
    try {
      unityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: JSON.stringify({ type: 'blHide' }) }, '*');
    } catch {}
  }

  function setChargeUI(on, pw) {
    if (!powerEl) return;
    powerEl.classList.toggle('hidden', !on);
    if (!on) return;
    const pct = Math.max(0, Math.min(100, Math.round((Number(pw) || 0) * 100)));
    if (powerFill) {
      powerFill.style.width = `${pct}%`;
      powerFill.style.background =
        pct > 75
          ? 'linear-gradient(90deg,#ffd166,#ff6b4a)'
          : pct > 45
            ? 'linear-gradient(90deg,#7ff0d8,#ffd166)'
            : 'linear-gradient(90deg,#7ff0d8,#8fe8c8)';
    }
    if (powerText) powerText.textContent = `力度 ${pct}%${pct >= 95 ? '（最大）' : ''}`;
  }

  function onUnityMessage(raw) {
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
      if (pendingUnityMsg) {
        try {
          unityFrame?.contentWindow?.postMessage({ source: 'ddzPage', data: pendingUnityMsg }, '*');
        } catch {}
      }
      if (view === 'game' && tableState) sendUnityState();
      return;
    }
    if (!useUnity()) return;
    switch (msg.type) {
      case 'blCharge':
        setChargeUI(!!msg.on, msg.power);
        break;
      case 'blPlaced':
        ballPlaced = !!msg.on;
        renderGame();
        break;
      case 'blSfx':
        if (msg.name) {
          try {
            audio.playSfx(msg.name);
          } catch {}
        }
        break;
      case 'blAnimDone':
        unityAnimating = false;
        renderGame();
        break;
      case 'blShot': {
        if (!tableState || tableState.phase !== 'playing') return;
        const angle = Number(msg.angle) || 0;
        const pw = Math.max(0.06, Math.min(1, Number(msg.power) || 0.5));
        const out = { t: 'blShot', angle, power: pw };
        if (msg.cueX != null && msg.cueY != null && Number.isFinite(Number(msg.cueX)) && Number.isFinite(Number(msg.cueY))) {
          out.cueX = Number(msg.cueX);
          out.cueY = Number(msg.cueY);
        }
        pending = true;
        sentSeq = tableState.shotSeq;
        unityAnimating = true;
        charging = false;
        placing = false;
        send?.(out);
        setChargeUI(false, 0);
        if (pendingTimer) clearTimeout(pendingTimer);
        pendingTimer = setTimeout(() => {
          pending = false;
          pendingTimer = 0;
          renderGame();
        }, 3000);
        renderGame();
        break;
      }
      default:
        break;
    }
  }

  function displayTurn() {
    if (anim && anim.shooter != null) return anim.shooter;
    if (tableState && tableState.phase === 'playing') return tableState.turn;
    return 0;
  }

  function startShotAnim(fromBalls, lastShot) {
    if (!engine) {
      anim = null;
      if (tableState && tableState.balls) {
        viewBalls = cloneBalls(tableState.balls);
        syncIdleBalls();
      }
      return;
    }
    anim = { seq: lastShot.seq, shooter: lastShot.shooter };
    viewBalls = cloneBalls(fromBalls);
    const seq = lastShot.seq;
    engine.playShot(fromBalls, lastShot, {
      onEvent: onPoolEvent,
      onDone: (result) => onShotAnimDone(seq, result)
    });
  }

  function onShotAnimDone(seq, result) {
    anim = null;
    if (queuedShot) {
      const q = queuedShot;
      queuedShot = null;
      const from = cloneBalls(result.balls);
      viewBalls = cloneBalls(from);
      if (q.lastShot.shooter !== (tableState && tableState.you)) audio.playSfx('cue');
      startShotAnim(from, q.lastShot);
      renderGame();
      return;
    }
    syncIdleBalls();
    if (tableState && tableState.lastShot && tableState.lastShot.seq === seq) {
      if (tableState.phase === 'ended' && tableState.winnerSeat != null) {
        audio.playSfx(tableState.winnerSeat === tableState.you ? 'win' : 'lose');
      } else if (tableState.lastShot.foul) {
        audio.playSfx('foul');
      }
    }
    renderGame();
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
          const sideCls = s === 0 ? 'bl-seat-a' : 'bl-seat-b';
          if (p) {
            const ready = table.phase === 'lobby' && p.ready;
            seats.push(`<button type="button" class="chk-table-seat bl-table-seat occupied seat-${s} ${sideCls}${mine ? ' mine' : ''}${ready ? ' is-ready' : ''}" data-table="${table.id}" data-seat="${s}">
              <span class="bl-color-dot"></span>
              <span class="chk-seat-avatar">${esc(avatarEmoji(p.avatar))}</span>
              <span class="chk-seat-info"><b>${esc(p.name)}</b><small>${SIDE_NAME[s]}${p.isBot ? ' · 电脑' : ready ? ' · 已就绪' : ''}</small></span>
              ${ready ? '<span class="chk-seat-ready">已就绪</span>' : ''}
            </button>`);
          } else {
            seats.push(`<button type="button" class="chk-table-seat bl-table-seat empty seat-${s} ${sideCls}" data-table="${table.id}" data-seat="${s}" ${table.phase === 'lobby' ? '' : 'disabled'}>
              <span class="bl-color-dot"></span><span class="chk-seat-empty">＋ ${SIDE_NAME[s]}空位</span>
            </button>`);
          }
        }
        return `<article class="chk-table-card bl-table-card phase-${phaseCls}${mine ? ' mine' : ''}">
          <header class="chk-table-card-head"><b>台球桌 #${table.tableNo}</b><span class="chk-table-phase ${phaseCls}">${phaseText(table.phase)} · ${table.players.length}/2</span></header>
          <div class="chk-table-felt bl-table-felt">
            <div class="chk-table-seats bl-table-seats">${seats.join('')}</div>
          </div>
          ${mine ? '<div class="chk-table-mine-tip">我的球桌 · 点击回到球桌</div>' : ''}
        </article>`;
      })
      .join('');
  }

  /* ---------------- 等待面板 ---------------- */
  function renderPanel() {
    const st = tableState;
    if (!st || st.you == null) return;
    if ($('blPanelTitle')) $('blPanelTitle').textContent = `台球桌 #${st.tableNo}`;
    if ($('blPanelStatus')) $('blPanelStatus').textContent = `${phaseText(st.phase)} · ${st.players.length}/2 人`;
    if (panelSeats) {
      const cards = [];
      for (let s = 0; s < SEAT_COUNT; s++) {
        const p = st.players.find((x) => x.seat === s);
        const mine = p && p.seat === st.you;
        const sideCls = s === 0 ? 'bl-seat-a' : 'bl-seat-b';
        if (p) {
          const ready = st.phase === 'lobby' && !!p.ready;
          const tags = [];
          if (mine) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (st.phase === 'lobby' && !ready && !p.isBot) tags.push('<span class="chk-tag">未准备</span>');
          cards.push(`<div class="chk-panel-seat occupied seat-${s} ${sideCls}${mine ? ' me' : ''}${ready ? ' is-ready' : ''}">
            <span class="bl-color-dot"></span>
            <span class="chk-seat-avatar big">${esc(avatarEmoji(p.avatar))}</span>
            <b>${esc(p.name)}</b>
            <small>${SIDE_NAME[s]}${s === 0 ? ' · 先开球' : ''}</small>
            <div class="chk-seat-tags">${tags.join('')}</div>
            ${ready ? '<span class="seat-ready-overlay">已就绪</span>' : ''}
          </div>`);
        } else {
          cards.push(`<button type="button" class="chk-panel-seat empty seat-${s} ${sideCls}" data-seat="${s}" ${st.phase === 'lobby' ? '' : 'disabled'}>
            <span class="bl-color-dot"></span><span class="chk-seat-empty">＋ ${SIDE_NAME[s]}空位</span><small>${s === 0 ? '先开球' : '等待对手'}</small>
          </button>`);
        }
      }
      panelSeats.innerHTML = cards.join('');
    }
    const p = myPlayer();
    if ($('blReadyBtn')) {
      const btn = $('blReadyBtn');
      btn.textContent = p && p.ready ? '取消准备' : '准备';
      btn.classList.toggle('primary', !(p && p.ready));
      btn.classList.toggle('ghost', !!(p && p.ready));
      btn.disabled = st.phase !== 'lobby';
    }
    if ($('blFillBtn')) {
      const btn = $('blFillBtn');
      btn.textContent = '直接补充人机并开局';
      const humans = st.players.filter((x) => !x.isBot);
      btn.disabled = st.phase !== 'lobby' || st.players.length >= SEAT_COUNT || !(humans.length > 0 && humans.every((x) => x.ready));
    }
    if ($('blLeaveBtn')) $('blLeaveBtn').disabled = false;
  }

  /* ---------------- 对局界面 ---------------- */
  function renderGame() {
    const st = tableState;
    if (!st) return;
    const you = st.you;
    const me = myPlayer();
    const dturn = displayTurn();
    const myTurn = st.phase === 'playing' && dturn === you && !(me && me.auto);
    const turnP = st.players.find((p) => p.seat === dturn);

    if ($('blTurnName')) {
      if (st.phase === 'ended' && st.winnerSeat != null) {
        const w = st.players.find((p) => p.seat === st.winnerSeat);
        $('blTurnName').textContent = `${w ? w.name : SIDE_NAME[st.winnerSeat]}${w && w.seat === you ? '（你）' : ''} 获胜`;
      } else if (st.phase === 'playing') {
        $('blTurnName').textContent = `${turnP ? turnP.name : SIDE_NAME[dturn]}${dturn === you ? '（你）' : ''}${turnP && turnP.auto && !turnP.isBot ? ' · 托管中' : ''}`;
      } else {
        $('blTurnName').textContent = '等待开局';
      }
    }
    if ($('blScoreboard')) {
      $('blScoreboard').innerHTML = st.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const side = p.seat === 0 ? 'a' : 'b';
          const isTurn = st.phase === 'playing' && dturn === p.seat;
          const gtxt =
            p.group == null
              ? '未分组'
              : p.remaining === 0
                ? `${GROUP_LABEL[p.group]} · 打 8 号`
                : `${GROUP_LABEL[p.group]} · 剩 ${p.remaining} 颗`;
          return `<span class="bl-score-chip bl-${side}${p.seat === you ? ' me' : ''}${isTurn ? ' active-turn' : ''}${st.phase === 'ended' && st.winnerSeat === p.seat ? ' winner' : ''}">
            <span class="bl-score-avatar">${esc(avatarEmoji(p.avatar))}</span>
            <b>${esc(p.name)}${p.seat === you ? '（你）' : ''}</b>
            <em>${gtxt}</em>
            ${isTurn ? '<span class="bl-turn-tag">击球中</span>' : ''}
          </span>`;
        })
        .join('');
    }
    if (playersEl) {
      playersEl.innerHTML = st.players
        .slice()
        .sort((a, b) => a.seat - b.seat)
        .map((p) => {
          const isTurn = st.phase === 'playing' && dturn === p.seat;
          const isWinner = st.phase === 'ended' && st.winnerSeat === p.seat;
          const side = p.seat === 0 ? 'a' : 'b';
          const tags = [];
          if (p.seat === you) tags.push('<span class="chk-tag me">你</span>');
          if (p.isBot) tags.push('<span class="chk-tag bot">电脑</span>');
          if (p.auto && !p.isBot) tags.push('<span class="chk-tag auto">托管</span>');
          if (talkingSeats.has(p.seat)) tags.push('<span class="chk-tag talking">🎙 说话中</span>');
          if (isTurn) tags.push('<span class="chk-tag turn">击球中</span>');
          if (isWinner) tags.push('<span class="chk-tag ready">获胜</span>');
          const groupTxt = p.group == null ? '未分组（开放局）' : `${GROUP_LABEL[p.group]} · 剩 ${p.remaining} 颗`;
          const balls = [];
          if (p.group != null) {
            for (const b of st.balls || []) {
              if (!b.active) continue;
              if (ballGroup(b.id) === p.group) {
                balls.push(`<span class="bl-mini-ball${isStripe(b.id) ? ' stripe' : ''}" style="--bc:${BALL_COLORS[b.id]}" title="${b.id} 号">${b.id}</span>`);
              }
            }
            if (p.remaining === 0) balls.push('<span class="bl-mini-ball eight" title="8 号球">8</span>');
          }
          return `<div class="bl-player-card bl-${side}${p.seat === you ? ' me' : ''}${isTurn ? ' active' : ''}${isWinner ? ' winner' : ''}">
            <span class="bl-player-avatar">${esc(avatarEmoji(p.avatar))}</span>
            <div class="bl-player-info">
              <div class="bl-player-line"><b>${esc(p.name)}</b>${tags.join('')}</div>
              <small>${SIDE_NAME[p.seat]} · ${groupTxt}</small>
              ${balls.length ? `<div class="bl-player-balls">${balls.join('')}</div>` : ''}
            </div>
          </div>`;
        })
        .join('');
    }
    if ($('blActionHint')) {
      let txt = '';
      if (st.phase === 'playing') {
        if (me && me.auto) txt = '托管中，电脑自动帮你击球…';
        else if ((anim && !useUnity()) || pending || unityAnimating) txt = '击球中…';
        else if (!myTurn) txt = `等待 ${turnP ? turnP.name : SIDE_NAME[dturn]} 击球…`;
        else if (st.ballInHand && !ballPlaced) txt = '自由球：点击或拖动白球，把它放到合适位置，再瞄准蓄力击球';
        else if (st.shotCount === 0) txt = '移动鼠标 / 手指瞄准，按住蓄力，松开击球（开球）';
        else txt = '移动鼠标 / 手指瞄准，按住蓄力，松开击球';
      } else if (st.phase === 'ended') txt = '本局结束';
      $('blActionHint').textContent = txt;
    }
    const lastShot = st.lastShot;
    if ($('blShotMsg')) {
      $('blShotMsg').textContent = lastShot ? lastShot.message || '' : '';
    }
    if (overlayEl) {
      const show = st.phase === 'ended' && st.winnerSeat != null && !dismissedEnded;
      if (show) {
        const w = st.players.find((p) => p.seat === st.winnerSeat);
        const win = st.winnerSeat === you;
        overlayEl.classList.remove('hidden');
        overlayEl.innerHTML = `<div class="bl-result-card">
          <span class="bl-result-emoji">${win ? '🏆' : '🎱'}</span>
          <b>${w ? esc(w.name) : SIDE_NAME[st.winnerSeat]}${w && w.seat === you ? '（你）' : ''} 获胜！</b>
          <small>${lastShot && lastShot.message ? esc(lastShot.message) : '中式八球'}</small>
          <button type="button" class="btn primary" id="blResultBack">返回球桌</button>
        </div>`;
      } else {
        overlayEl.classList.add('hidden');
        overlayEl.innerHTML = '';
      }
    }
  }

  /* ---------------- 指针 / 瞄准 / 蓄力 ---------------- */
  function pointerPhysics(e) {
    if (engine) return engine.pickPhysics(e.clientX, e.clientY);
    // 2D 备用坐标换算
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const totalW = BL.W + 8;
    const totalH = BL.H + 8;
    const s = Math.min(r.width / totalW, r.height / totalH);
    const ox = (r.width - totalW * s) / 2;
    const oy = (r.height - totalH * s) / 2;
    return { x: (e.clientX - r.left - ox) / s - 4, y: (e.clientY - r.top - oy) / s - 4 };
  }

  function currentCue() {
    const bs = effectiveBalls();
    return bs ? bs.find((b) => b.id === 0 && b.active) : null;
  }

  function setAimFromPoint(pt) {
    const cue = currentCue();
    if (!cue || !pt) return;
    const dx = pt.x - cue.x;
    const dy = pt.y - cue.y;
    if (Math.hypot(dx, dy) < 1.6) return;
    aimAngle = Math.atan2(dy, dx);
  }

  function validCuePos(x, y) {
    const R = BL.R;
    if (x < R + 0.35 || x > BL.W - R - 0.35 || y < R + 0.35 || y > BL.H - R - 0.35) return false;
    for (const b of tableState.balls || []) {
      if (!b.active || b.id === 0) continue;
      if (Math.hypot(b.x - x, b.y - y) < 2 * R + 0.4) return false;
    }
    return true;
  }

  function moveCuePreview(pt) {
    if (!pt) return;
    const x = Math.max(BL.R + 0.35, Math.min(BL.W - BL.R - 0.35, pt.x));
    const y = Math.max(BL.R + 0.35, Math.min(BL.H - BL.R - 0.35, pt.y));
    if (!validCuePos(x, y)) return;
    cuePosLocal = { x, y };
    const bs = effectiveBalls();
    viewBalls = bs ? cloneBalls(bs) : viewBalls;
    if (engine) engine.moveCueBall(x, y);
  }

  function startCharging(e) {
    charging = true;
    chargeStart = performance.now();
    power = 0.06;
    if (e && e.clientX != null) {
      const pt = pointerPhysics(e);
      if (pt) setAimFromPoint(pt);
    }
    if (aimAngle == null) aimAngle = defaultAim();
  }

  function cancelCharge() {
    charging = false;
    power = 0.06;
  }

  function shoot() {
    if (!tableState || !myShootReady()) return;
    const angle = aimAngle == null ? defaultAim() : aimAngle;
    const p = Math.max(0.06, Math.min(1, power));
    const msg = { t: 'blShot', angle, power: p };
    if (tableState.ballInHand && cuePosLocal) {
      msg.cueX = cuePosLocal.x;
      msg.cueY = cuePosLocal.y;
    }
    pending = true;
    sentSeq = tableState.shotSeq;
    charging = false;
    placing = false;
    send?.(msg);
    audio.playSfx('cue');
    haptics?.tap?.();
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = setTimeout(() => {
      pending = false;
      pendingTimer = 0;
      renderGame();
    }, 3000);
    renderGame();
  }

  function onPointerDown(e) {
    if (useUnity()) return;
    if (!myShootReady()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    pointerDown = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    const pt = pointerPhysics(e);
    if (!pt) return;
    if (tableState.ballInHand) {
      const cue = currentCue();
      const nearCue = cue && Math.hypot(pt.x - cue.x, pt.y - cue.y) < 4.2;
      if (!ballPlaced || nearCue) {
        // 自由球：点击/拖动摆放白球
        placing = true;
        ballPlaced = false;
        moveCuePreview(pt);
        audio.playSfx('select');
        return;
      }
    }
    startCharging(e);
    audio.playSfx('select');
  }

  function onPointerMove(e) {
    if (useUnity()) return;
    if (placing) {
      e.preventDefault();
      moveCuePreview(pointerPhysics(e));
      return;
    }
    if (charging) {
      e.preventDefault();
      const pt = pointerPhysics(e);
      if (pt) setAimFromPoint(pt);
      return;
    }
    if (!canvas) return;
    // 悬停瞄准（鼠标）或按住前的手指移动
    if (e.pointerType === 'mouse' || pointerDown) {
      if (view === 'game' && myShootReady()) {
        const pt = pointerPhysics(e);
        if (pt) setAimFromPoint(pt);
      }
    }
  }

  function endPointer(e, cancel) {
    if (useUnity()) return;
    if (placing) {
      placing = false;
      pointerDown = false;
      if (!cancel && cuePosLocal) {
        ballPlaced = true;
        audio.playSfx('move');
        syncIdleBalls();
      } else if (!cuePosLocal) {
        ballPlaced = false;
      }
      renderGame();
      return;
    }
    if (charging) {
      const wasCharging = charging;
      pointerDown = false;
      if (cancel) {
        cancelCharge();
        renderGame();
        return;
      }
      if (e && e.clientX != null) {
        const pt = pointerPhysics(e);
        if (pt) setAimFromPoint(pt);
      }
      const p = power;
      charging = false;
      if (wasCharging && p >= 0.06) {
        power = p;
        shoot();
      }
    }
    pointerDown = false;
  }

  canvas?.addEventListener('pointerdown', onPointerDown);
  canvas?.addEventListener('pointermove', onPointerMove);
  canvas?.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas?.addEventListener('pointercancel', (e) => endPointer(e, true));
  canvas?.addEventListener('lostpointercapture', () => {
    if (pointerDown) endPointer(null, true);
  });
  window.addEventListener('keydown', (e) => {
    if (useUnity()) return;
    if (e.code !== 'Space' || e.repeat) return;
    if (view !== 'game' || !myShootReady()) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    if (!ballInHandActive() || ballPlaced) startCharging(null);
  });
  window.addEventListener('keyup', (e) => {
    if (useUnity()) return;
    if (e.code !== 'Space') return;
    if (charging) {
      charging = false;
      shoot();
    }
  });

  /* ---------------- 2D 备用绘制 ---------------- */
  function drawFallback2d() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || 600;
    const ch = canvas.clientHeight || 320;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const totalW = BL.W + 8;
    const totalH = BL.H + 8;
    const s = Math.min(cw / totalW, ch / totalH);
    const ox = (cw - totalW * s) / 2;
    const oy = (ch - totalH * s) / 2;
    const X = (x) => ox + (x + 4) * s;
    const Y = (y) => oy + (y + 4) * s;
    ctx.fillStyle = '#3d1e0c';
    ctx.fillRect(X(-5), Y(-4), BL.W * s + 8 * s - 3 * s, BL.H * s + 8 * s - 3 * s);
    ctx.fillStyle = '#137a57';
    ctx.fillRect(X(0), Y(0), BL.W * s, BL.H * s);
    for (const [px, py] of BL.POCKETS) {
      ctx.beginPath();
      ctx.arc(X(px), Y(py), BL.POCKET_R * s, 0, Math.PI * 2);
      ctx.fillStyle = '#020403';
      ctx.fill();
    }
    const bs = anim ? viewBalls : effectiveBalls();
    for (const b of bs || []) {
      if (!b.active) continue;
      const cx = X(b.x);
      const cy = Y(b.y);
      const r = BL.R * s;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (b.id === 0) ctx.fillStyle = '#f7f2e6';
      else if (b.id === 8) ctx.fillStyle = '#14181d';
      else if (isStripe(b.id)) {
        ctx.fillStyle = '#f6f1e4';
        ctx.fill();
        ctx.beginPath();
        ctx.rect(cx - r, cy - r * 0.34, r * 2, r * 0.68);
        ctx.fillStyle = BALL_COLORS[b.id];
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      } else ctx.fillStyle = BALL_COLORS[b.id];
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.stroke();
      if (b.id >= 1 && b.id <= 15) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.46, 0, Math.PI * 2);
        ctx.fillStyle = '#fffaf0';
        ctx.fill();
        ctx.fillStyle = '#15181c';
        ctx.font = `900 ${Math.max(7, r * 0.66)}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.id), cx, cy + r * 0.05);
      }
    }
    if (myShootReady() && aimAngle != null) {
      const cue = currentCue();
      if (cue) {
        const dx = Math.cos(aimAngle);
        const dy = Math.sin(aimAngle);
        const len = 60;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255,244,198,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(X(cue.x + dx * BL.R), Y(cue.y + dy * BL.R));
        ctx.lineTo(X(cue.x + dx * len), Y(cue.y + dy * len));
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  /* ---------------- UI 循环 ---------------- */
  function uiLoop(ts) {
    if (view !== 'game' || useUnity()) {
      uiRaf = 0;
      return;
    }
    const now = performance.now();
    if (charging) {
      power = powerAt(now - chargeStart);
    }
    const ready = myShootReady();
    const free = ballInHandActive();
    if (ready && aimAngle == null) aimAngle = defaultAim();
    // 力度条
    const showPower = charging;
    if (powerEl) {
      powerEl.classList.toggle('hidden', !showPower);
      if (showPower) {
        const pct = Math.round(power * 100);
        if (powerFill) {
          powerFill.style.width = `${pct}%`;
          powerFill.style.background = power > 0.75 ? 'linear-gradient(90deg,#ffd166,#ff6b4a)' : power > 0.45 ? 'linear-gradient(90deg,#7ff0d8,#ffd166)' : 'linear-gradient(90deg,#7ff0d8,#8fe8c8)';
        }
        if (powerText) powerText.textContent = `力度 ${pct}%${pct >= 95 ? '（最大）' : ''}`;
      }
    }
    if (canvas) canvas.style.cursor = ready ? (free ? 'grab' : 'crosshair') : 'default';
    if (engine) {
      // 固定机位（整桌自动适配画布），不随回合翻转镜头
      if (ready && aimAngle != null) {
        const placingNow = placing || free;
        engine.setAim({
          angle: aimAngle,
          power,
          charging,
          placing: placingNow,
          showCue: !placingNow,
          showGuide: !placingNow,
          yourTurn: true
        });
      } else {
        engine.setAim(null);
      }
    } else if (engineFailed) {
      drawFallback2d();
    }
    uiRaf = requestAnimationFrame(uiLoop);
  }

  function syncLoop() {
    const on = view === 'game';
    if (useUnity()) {
      if (engine) engine.setActive(false);
      if (uiRaf) {
        cancelAnimationFrame(uiRaf);
        uiRaf = 0;
      }
      if (on) {
        ensureUnityFrame();
        if (unityReady) sendUnityState();
      } else {
        charging = false;
        placing = false;
        pointerDown = false;
        setChargeUI(false, 0);
        sendUnityHide();
      }
      return;
    }
    if (on) {
      ensureEngine();
      if (engine) engine.setActive(true);
      if (!uiRaf) {
        lastUiTs = 0;
        uiRaf = requestAnimationFrame(uiLoop);
      }
    } else {
      if (engine) engine.setActive(false);
      if (uiRaf) {
        cancelAnimationFrame(uiRaf);
        uiRaf = 0;
      }
      charging = false;
      placing = false;
      pointerDown = false;
      if (powerEl) powerEl.classList.add('hidden');
    }
  }

  /* ---------------- 视图切换 ---------------- */
  function syncViews() {
    const seated = !!(tableState && tableState.you != null);
    if (!seated) view = 'hall';
    if ((view === 'panel' || view === 'game') && !seated) view = 'hall';
    hallView.classList.toggle('hidden', view !== 'hall');
    panelView.classList.toggle('hidden', view !== 'panel');
    gameView.classList.toggle('hidden', view !== 'game');
    gameView.closest('.bl-shell')?.classList.toggle('bl-in-game', view === 'game');
    if (myTableBtn) myTableBtn.classList.toggle('hidden', !(seated && view === 'hall'));
    if (view !== lastNotifiedView) {
      lastNotifiedView = view;
      onViewChange?.(view);
    }
    syncLoop();
    if (view === 'game') requestAnimationFrame(() => renderGame());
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
    onHallUpdate?.(tables, tableState);
  }

  function showPanel() {
    if (!tableState || tableState.you == null) view = 'hall';
    else if (tableState.phase === 'playing') view = 'game';
    else view = 'panel';
    renderAll();
  }

  function resetAimState() {
    charging = false;
    placing = false;
    pointerDown = false;
    power = 0.06;
    cuePosLocal = null;
    ballPlaced = false;
    aimAngle = null;
  }

  function leave() {
    clearPending();
    if (tableState && tableState.you != null) send?.({ t: 'blLeave' });
    tableState = null;
    view = 'hall';
    dismissedEnded = false;
    talkingSeats.clear();
    anim = null;
    queuedShot = null;
    viewBalls = null;
    viewTableId = null;
    animHandledSeq = 0;
    unityAnimating = false;
    pendingUnityMsg = null;
    setChargeUI(false, 0);
    sendUnityHide();
    resetAimState();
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
      else if (table.phase === 'lobby') toast?.('这个位置已经有人了', 1800);
      else toast?.('这张球桌正在对局中', 1800);
      return;
    }
    if (table.phase !== 'lobby') {
      toast?.('这张球桌正在对局中，请选择其他球桌', 2200);
      return;
    }
    haptics?.tap?.();
    send?.({ t: 'blSit', tableId, seat });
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
    send?.({ t: 'blSit', tableId: tableState.tableId, seat: Number(btn.dataset.seat) });
  });
  $('blPanelBack')?.addEventListener('click', () => {
    haptics?.tap?.();
    view = 'hall';
    renderAll();
  });
  $('blReadyBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    const me = myPlayer();
    haptics?.tap?.();
    send?.({ t: 'blReady', on: !(me && me.ready) });
  });
  $('blFillBtn')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    haptics?.tap?.();
    send?.({ t: 'blFillBots' });
  });
  const leaveClick = () => {
    haptics?.tap?.();
    leave();
  };
  $('blLeaveBtn')?.addEventListener('click', leaveClick);
  $('blLeaveGame')?.addEventListener('click', leaveClick);
  myTableBtn?.addEventListener('click', () => {
    haptics?.tap?.();
    showPanel();
  });
  overlayEl?.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.id === 'blResultBack') {
      haptics?.tap?.();
      dismissedEnded = true;
      view = 'panel';
      renderAll();
    }
  });
  window.addEventListener('resize', () => {
    if (view === 'game') {
      engine?.resize();
      renderGame();
    }
  });

  return {
    open() {
      send?.({ t: 'blList' });
      if (tableState && tableState.you != null) {
        if (tableState.phase === 'playing' || tableState.phase === 'ended') view = 'game';
        else if (view === 'hall') view = 'panel';
      } else view = 'hall';
      renderAll();
    },
    close() {
      clearPending();
      charging = false;
      placing = false;
      pointerDown = false;
      unityAnimating = false;
      if (uiRaf) {
        cancelAnimationFrame(uiRaf);
        uiRaf = 0;
      }
      if (engine) engine.setActive(false);
      setChargeUI(false, 0);
      sendUnityHide();
    },
    leave,
    showPanel,
    onUnityMessage(raw) {
      onUnityMessage(raw);
    },
    onTables(msg) {
      tables = Array.isArray(msg.tables) ? msg.tables : [];
      if (onlineEl) onlineEl.textContent = typeof msg.online === 'number' ? `在线 ${msg.online}` : '';
      if (view === 'hall') renderAll();
      else onHallUpdate?.(tables, tableState);
    },
    onState(msg) {
      if (useUnity()) {
        const prev = tableState;
        clearPending();
        charging = false;
        placing = false;
        unityAnimating = false;
        ballPlaced = false;
        cuePosLocal = null;
        setChargeUI(false, 0);
        tableState = msg;
        if (!msg || msg.you == null) {
          view = 'hall';
        } else {
          const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
          if (msg.phase === 'playing') view = 'game';
          else if (msg.phase === 'ended') {
            if (newlySeated) view = 'game';
            else if (view !== 'panel') view = 'game';
          } else if (msg.phase === 'lobby') {
            if (newlySeated || view === 'game') view = 'panel';
          }
        }
        if (view === 'game') {
          ensureUnityFrame();
          sendUnityState();
        } else {
          sendUnityHide();
        }
        renderAll();
        return;
      }
      const prev = tableState;
      if (pending && msg && msg.shotSeq > sentSeq) clearPending();
      if (!msg || msg.phase === 'lobby' || msg.you == null) {
        anim = null;
        queuedShot = null;
        viewBalls = null;
        viewTableId = null;
        animHandledSeq = 0;
        resetAimState();
      } else if (!msg.balls) {
        anim = null;
        viewBalls = null;
      } else {
        if (viewTableId !== msg.tableId) {
          viewTableId = msg.tableId;
          viewBalls = cloneBalls(msg.balls);
          animHandledSeq = msg.lastShot ? msg.lastShot.seq : 0;
          anim = null;
          queuedShot = null;
          aimAngle = null;
        }
        const ls = msg.lastShot;
        if ((msg.phase === 'playing' || msg.phase === 'ended') && ls && ls.seq && ls.seq !== animHandledSeq && ls.shot) {
          animHandledSeq = ls.seq;
          if (anim && anim.seq !== ls.seq) {
            // 上一杆动画未播完，先把下一杆排队
            queuedShot = { lastShot: ls };
          } else if (viewBalls && engine) {
            if (ls.shooter !== msg.you) audio.playSfx('cue');
            startShotAnim(cloneBalls(viewBalls), ls);
          } else if (msg.balls) {
            viewBalls = cloneBalls(msg.balls);
          }
          if (pending) clearPending();
          // 新的一杆：重置自由球与瞄准
          cuePosLocal = null;
          ballPlaced = false;
          aimAngle = null;
        } else if (!anim && msg.balls) {
          viewBalls = cloneBalls(msg.balls);
          if (animHandledSeq === 0 && ls && ls.seq) animHandledSeq = ls.seq;
        }
      }
      tableState = msg;
      if (!msg || msg.you == null) {
        view = 'hall';
      } else {
        const newlySeated = !prev || prev.you == null || prev.tableId !== msg.tableId;
        if (msg.phase === 'playing') view = 'game';
        else if (msg.phase === 'ended') {
          if (newlySeated) view = 'game';
          else if (view !== 'panel') view = 'game';
        } else if (msg.phase === 'lobby') {
          if (newlySeated || view === 'game') view = 'panel';
        }
      }
      if (view !== 'game') {
        anim = null;
        queuedShot = null;
      }
      // 非我方回合/非自由球：清理本地摆放
      const myTurnNow = !!(msg && msg.phase === 'playing' && msg.turn === msg.you);
      if (!myTurnNow || !msg.ballInHand) {
        cuePosLocal = null;
        ballPlaced = false;
      }
      if (tableState && tableState.phase !== 'playing') {
        charging = false;
        placing = false;
      }
      // 轮到我方击球：给一个默认瞄准方向（最近合法目标球）
      if (myTurnNow && !anim && !pending && aimAngle == null) {
        aimAngle = defaultAim();
      }
      if (view === 'game') {
        syncIdleBalls();
        renderAll();
      } else {
        renderAll();
      }
    },
    onLeft() {
      clearPending();
      tableState = null;
      view = 'hall';
      dismissedEnded = false;
      talkingSeats.clear();
      anim = null;
      queuedShot = null;
      viewBalls = null;
      viewTableId = null;
      animHandledSeq = 0;
      unityAnimating = false;
      pendingUnityMsg = null;
      setChargeUI(false, 0);
      sendUnityHide();
      resetAimState();
      renderAll();
    },
    handleLogout() {
      clearPending();
      tableState = null;
      view = 'hall';
      dismissedEnded = false;
      talkingSeats.clear();
      anim = null;
      queuedShot = null;
      viewBalls = null;
      viewTableId = null;
      animHandledSeq = 0;
      unityAnimating = false;
      pendingUnityMsg = null;
      setChargeUI(false, 0);
      sendUnityHide();
      resetAimState();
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
        talkingSeats: [...talkingSeats],
        animating: !!anim,
        engineReady: !!engine,
        engineFailed,
        aimAngle,
        power,
        charging,
        ballInHandActive: ballInHandActive(),
        ballPlaced,
        cuePosLocal,
        unity: { enabled: useUnity(), ready: unityReady, failed: unityFailed, animating: unityAnimating }
      };
    }
  };
}
