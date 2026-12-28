import {
  analyze,
  beats,
  hintOptions,
  smartSelection,
  inferComboSelection,
  TYPE_NAMES,
  RANK_LABEL,
  cardRank,
  cardSuit
} from './shared/rules.js?v=73';
import { audio } from './audio.js?v=114';
import { voice } from './voice.js?v=121';
import { haptics } from './haptics.js';
import { rtc } from './rtc.js?v=105';
import { VOICE_LINES } from './shared/voice-lines.js';
import {
  CHARACTERS,
  DEFAULT_CHARACTER,
  characterById,
  characterLine,
  normalizeCharacter,
  RECORDING_LINE_IDS,
  FIXED_LINES
} from './shared/characters.js';
import {
  CARD_BACKS,
  CARD_BACK_MAP,
  DEFAULT_CARD_BACK,
  isCardBackId,
  computeUnlockedBacks,
  evaluateAchievements,
  normalizeCardBack,
  normalizeCardStats,
  normalizeUnlockedBacks
} from './shared/card-backs.js';
import { applyCardFace } from './shared/cards-ui.js';
import {
  INITIAL_COINS,
  levelProgress,
  levelTitle
} from './shared/progression.js';
import {
  AVATARS,
  DEFAULT_AVATAR,
  avatarById,
  avatarImgTag,
  isAvatar,
  normalizeAvatar
} from './shared/avatars.js';
import { createCheckersRoom } from './checkers.js?v=101';
import { createGongzhuRoom } from './gongzhu.js?v=123';
import { createDoushouRoom } from './doushou.js?v=101';
import { createBilliardsRoom } from './billiards.js?v=101';
import { createFeixingRoom } from './feixing.js?v=101';
import { createExtraRoom, EXTRA_GAMES } from './extra.js?v=123';

const $ = (id) => document.getElementById(id);

const lobbyEl = $('lobby');
const gameEl = $('game');
const handEl = $('hand');
const actionbarEl = $('actionbar');
const playLeftEl = $('playLeft');
const playRightEl = $('playRight');
const playMineEl = $('playMine');

let ws = null;
let state = null;
let orientationGate = null;
let selected = new Set();
let pendingJoin = null;
let currentMode = null;
let tables = [];
let tableState = null;
let tablePanelMinimized = false;
let inHall = false;
let inSenior = true;
let inCheckers = false;
let inGongzhu = false;
let inDoushou = false;
let inBilliards = false;
let inFeixing = false;
let inExtra = false;
let extraKey = '';
let extra = null;
let checkers = null;
let gz = null;
let doushou = null;
let billiards = null;
let fx = null;
let currentHall = 1;
let lastTablesAt = 0;
let hall3d = null;
let hall3dPromise = null;
let hall3dFailed = false;
let chkHall3d = null;
let chkHall3dPromise = null;
let chkHall3dFailed = false;
let latestChkTables = [];
let gzHall3d = null;
let gzHall3dPromise = null;
let gzHall3dFailed = false;
let latestGzTables = [];
let dsHall3d = null;
let dsHall3dPromise = null;
let dsHall3dFailed = false;
let latestDsTables = [];
let blHall3d = null;
let blHall3dPromise = null;
let blHall3dFailed = false;
let latestBlTables = [];
let fxHall3d = null;
let fxHall3dPromise = null;
let fxHall3dFailed = false;
let latestFxTables = [];
let nick = localStorage.getItem('ddz:nick') || '';
let toastTimer = null;
let actionLock = 0;
let hintCycle = { key: '', index: -1 };

const PREF_KEY = 'ddz:prefs';
const DEFAULT_PREFS = {
  theme: 'jiangnan',
  large: false,
  contrast: false,
  colorblind: false,
  haptics: true,
  reduce: false,
  autoNight: true
};

function loadPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

let prefs = loadPrefs();

/* ---------- 账号 / 等级 / 撒币 / 角色 ---------- */
const TOKEN_KEY = 'ddz:token';
const GUEST_CHAR_KEY = 'ddz:character';
const GUEST_BACK_KEY = 'ddz:cardBack';
const CLIENT_ID_KEY = 'ddz:clientId';
const RESUME_KEY = 'ddz:resume';

// 本机设备 ID：游客/刷新后也能凭它找回原座位
let clientId = '';
try {
  clientId = localStorage.getItem(CLIENT_ID_KEY) || '';
  if (!clientId) {
    clientId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(CLIENT_ID_KEY, clientId);
  }
} catch {
  clientId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// 切到 HTTPS 时通过 URL #ddz= 携带登录 token 和当前牌桌座位，避免切换协议后掉登录/掉座位
try {
  const m = /[#&]ddz=([^&]+)/.exec(location.hash || '');
  if (m) {
    const carried = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    if (carried.token) localStorage.setItem(TOKEN_KEY, carried.token);
    if (carried.resume) sessionStorage.setItem(RESUME_KEY, JSON.stringify(carried.resume));
    history.replaceState(null, '', location.pathname + location.search);
  }
} catch {}

let profile = null;
let authToken = '';
try {
  authToken = localStorage.getItem(TOKEN_KEY) || '';
} catch {}
let guestProfile = {
  name: '游客',
  level: 1,
  exp: 0,
  coins: INITIAL_COINS,
  character: (() => {
    try {
      const c = localStorage.getItem(GUEST_CHAR_KEY);
      return CHARACTERS.some((x) => x.id === c) ? c : DEFAULT_CHARACTER;
    } catch {
      return DEFAULT_CHARACTER;
    }
  })(),
  cardBack: (() => {
    try {
      const b = localStorage.getItem(GUEST_BACK_KEY);
      return b && isCardBackId(b) ? b : DEFAULT_CARD_BACK;
    } catch {
      return DEFAULT_CARD_BACK;
    }
  })(),
  unlockedBacks: [DEFAULT_CARD_BACK],
  cardStats: normalizeCardStats({}),
  guest: true
};
let regCharacter = DEFAULT_CHARACTER;
let regAvatar = AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
let authTab = 'login';
let lastReward = null;
let pendingAuthMode = null;
let talkingSeats = new Set();
let micDenied = false;
let immersiveWindow = 0;
let iosGuideShown = false;

function isIosSafari() {
  const ua = navigator.userAgent || '';
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return iPad || /iPhone|iPod/.test(ua);
}

function isStandalone() {
  return (
    navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  );
}

function showIosFullscreenGuide() {
  if (iosGuideShown) return;
  iosGuideShown = true;
  toast('iPad/iPhone 浏览器无法盖住顶部栏：点分享按钮 → 添加到主屏幕，再从主屏幕图标打开即可全屏', 7500);
}

function myCharacterId() {
  return normalizeCharacter(profile?.character || guestProfile.character || DEFAULT_CHARACTER);
}

function myProgress() {
  return profile || guestProfile;
}

function saveGuestCharacter(id) {
  guestProfile.character = normalizeCharacter(id);
  try {
    localStorage.setItem(GUEST_CHAR_KEY, guestProfile.character);
  } catch {}
}

function myCardBack() {
  if (profile) {
    const unlocked = computeUnlockedBacks(profile.cardStats, profile.unlockedBacks);
    return normalizeCardBack(profile.cardBack, unlocked);
  }
  return DEFAULT_CARD_BACK;
}

function applyCardBackUI() {
  const id = myCardBack();
  const b = CARD_BACK_MAP[id] || CARD_BACK_MAP[DEFAULT_CARD_BACK];
  document.body.dataset.cardBack = b.id;
  document.documentElement.style.setProperty('--card-back-img', `url("cardbacks/${b.id}.svg")`);
  if (scene3d && typeof scene3d.setCardBack === 'function') scene3d.setCardBack(b.id);
  try { window.dispatchEvent(new CustomEvent('ddz:cardback', { detail: { id: b.id } })); } catch {}
}

function chooseCardBack(id) {
  if (!isCardBackId(id)) return;
  const me = profile || guestProfile;
  const unlocked = profile ? computeUnlockedBacks(profile.cardStats, profile.unlockedBacks) : [DEFAULT_CARD_BACK];
  if (!unlocked.includes(id)) {
    const b = CARD_BACK_MAP[id];
    toast(`「${b?.name || id}」尚未解锁：${b?.tag || '完成对应成就'}`, 2800);
    haptics.warn();
    return;
  }
  me.cardBack = id;
  if (profile) {
    profile.unlockedBacks = unlocked;
    send({ t: 'setCardBack', cardBack: id });
  } else {
    try {
      localStorage.setItem(GUEST_BACK_KEY, id);
    } catch {}
  }
  applyCardBackUI();
  renderProfileUI();
  if (state) render();
  haptics.tap();
  toast(`已切换卡背：${CARD_BACK_MAP[id].name}`, 1800);
}

function renderCardBackGrid(el) {
  if (!el) return;
  const me = profile || guestProfile;
  const unlocked = profile ? computeUnlockedBacks(profile.cardStats, profile.unlockedBacks) : [DEFAULT_CARD_BACK];
  const current = myCardBack();
  el.innerHTML = '';
  for (const b of CARD_BACKS) {
    const ok = unlocked.includes(b.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cardback-choice' + (b.id === current ? ' active' : '') + (ok ? '' : ' locked');
    btn.dataset.cardBack = b.id;
    btn.disabled = !ok;
    const ach = b.achievement ? evaluateAchievements(me.cardStats || {}, unlocked).find((a) => a.backId === b.id) : null;
    btn.title = `${b.name} · ${b.tag}${b.desc ? '：' + b.desc : ''}${ach ? `（成就进度 ${ach.pct}%）` : ''}`;
    btn.innerHTML = `<span class="cb-preview" style="background-image:url('cardbacks/${b.id}.svg')"></span>
      <span class="cb-text"><b>${esc(b.name)}</b><small>${ok ? esc(b.tag) : `🔒 ${esc(b.tag)}`}</small>${ach ? `<span class="cb-progress"><i style="width:${ach.pct}%"></i></span>` : ''}</span>
      <span class="cb-state">${b.id === current ? '使用中' : ok ? '可选择' : '未解锁'}</span>`;
    btn.addEventListener('click', () => chooseCardBack(b.id));
    el.append(btn);
  }
}

function renderAchievements() {
  const boxes = [$('achievementList'), $('authAchievements')].filter(Boolean);
  if (!boxes.length) return;
  const me = profile || guestProfile;
  const stats = normalizeCardStats(me.cardStats);
  const unlocked = profile ? computeUnlockedBacks(stats, me.unlockedBacks) : [DEFAULT_CARD_BACK];
  const list = evaluateAchievements(stats, unlocked);
  const statLine = $('achStatsLine');
  if (statLine) {
    statLine.innerHTML = `<span>斗地主 ${stats.ddzGames} 局 / ${stats.ddzWins} 胜 · 最高连胜 ${stats.ddzBestStreak}</span>
      <span>炸弹+王炸 ${stats.ddzBombs + stats.ddzRockets} · 爆破胜 ${stats.ddzBombWins} · 春天 ${stats.ddzSprings}</span>
      <span>拱猪 ${stats.gzGames} 局 / ${stats.gzWins} 胜 · 梭哈 ${stats.shGames} 局 / ${stats.shWins} 胜</span>`;
  }
  for (const box of boxes) {
    box.innerHTML = '';
    for (const a of list) {
      const b = CARD_BACK_MAP[a.backId];
      const row = document.createElement('div');
      row.className = 'ach-row' + (a.unlocked ? ' done' : '');
      row.innerHTML = `<div class="ach-head">
          <span class="ach-icon">${a.icon}</span>
          <span class="ach-title"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span>
          <span class="ach-badge" style="--cb-accent:${b?.accent || '#d6b35f'}">${a.unlocked ? '已解锁 · ' + esc(b?.name || '') : `${a.pct}%`}</span>
        </div>
        <div class="ach-bar"><i style="width:${a.pct}%"></i></div>
        <div class="ach-tasks">${a.tasks.map((t) => `<span class="ach-task${t.done ? ' done' : ''}">${t.done ? '✓' : '○'} ${esc(t.label)} ${t.value}/${t.need}</span>`).join('')}</div>`;
      box.append(row);
    }
  }
}

function showAuthMsg(text, ok = false) {
  const el = $('authMsg');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('ok', !!ok);
}

// 角色试听轮询：每点击一次依次播放该口音的下一条语音（25 条循环，sample → 快捷语音 → 牌型播报）
let charPreview = { id: '', index: -1 };
function previewCharacterLine(id) {
  const c = characterById(id);
  if (charPreview.id !== c.id) charPreview = { id: c.id, index: -1 };
  charPreview.index = (charPreview.index + 1) % RECORDING_LINE_IDS.length;
  const lineId = RECORDING_LINE_IDS[charPreview.index];
  const text =
    lineId === 'sample'
      ? c.sample
      : characterLine(c.id, lineId) || FIXED_LINES[lineId] || c.sample;
  voice.playLine(c.id, lineId);
  toast(`试听 ${c.name}（${charPreview.index + 1}/${RECORDING_LINE_IDS.length}）：${text}`, 2400);
}

function renderCharacterGrid(el, current, onPick) {
  if (!el) return;
  el.innerHTML = '';
  for (const c of CHARACTERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'character-card' + (c.id === current ? ' active' : '');
    btn.dataset.character = c.id;
    btn.title = '每次点击试听该口音的下一条语音（循环全部 25 条）';
    btn.innerHTML = `<span class="char-emoji">${c.emoji}</span><span class="char-text"><span class="char-name">${c.name}</span><span class="char-desc">${c.desc}</span></span>`;
    btn.addEventListener('click', () => {
      onPick(c.id);
      haptics.tap();
      previewCharacterLine(c.id);
    });
    el.append(btn);
  }
}

function renderAvatarGrid(el, current, onPick) {
  if (!el) return;
  el.innerHTML = '';
  for (const a of AVATARS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'avatar-choice' + (a.id === current ? ' active' : '');
    btn.dataset.avatar = a.id;
    btn.title = a.name;
    btn.innerHTML = `<span class="avatar-emoji">${avatarImgTag(a.id)}</span><span class="avatar-name">${a.name}</span>`;
    btn.addEventListener('click', () => {
      onPick(a.id);
      haptics.tap();
    });
    el.append(btn);
  }
}

function refreshVoiceList() {
  const list = $('voiceList');
  if (!list) return;
  [...list.children].forEach((btn, i) => {
    const line = VOICE_LINES[i];
    if (!line) return;
    btn.textContent = characterLine(myCharacterId(), line.id) || line.text;
  });
}

function renderProfileUI() {
  const p = profile;
  const info = p || guestProfile;
  const char = characterById(info.character || DEFAULT_CHARACTER);
  const displayName = p ? p.nickname || p.username : '游客';
  const level = p ? p.level || 1 : guestProfile.level || 1;
  const coins = Number.isFinite(info.coins) ? info.coins : INITIAL_COINS;

  if ($('accountAvatar')) {
    if (p) $('accountAvatar').innerHTML = avatarImgTag(p.avatar); else $('accountAvatar').textContent = '游';
    $('accountAvatar').title = p ? avatarById(p.avatar).name : '游客';
  }
  if ($('accountName')) $('accountName').textContent = displayName;
  if ($('accountLevel')) $('accountLevel').textContent = `Lv.${level}`;
  if ($('accountTitle')) $('accountTitle').textContent = p ? levelTitle(level) : '登录后开始游戏';
  if ($('accountUsername')) {
    $('accountUsername').style.display = p ? '' : 'none';
    $('accountUsername').textContent = p ? `@${p.username}` : '';
  }
  if ($('accountCoins')) $('accountCoins').textContent = `${coins} 撒币`;
  if ($('accountChar')) $('accountChar').textContent = char.name;
  if ($('btnAuth')) $('btnAuth').textContent = p ? '账号' : '登录 / 注册';
  if ($('btnEnterLobby')) {
    $('btnEnterLobby').textContent = p ? '进入大厅' : '登录后进入大厅';
  }
  if ($('lobbyGuestTip')) $('lobbyGuestTip').classList.toggle('hidden', !!p);

  // 老年活动中心首页账号条
  if ($('seniorHome')) {
    $('seniorHome').classList.toggle('guest', !p);
    $('seniorHome').classList.toggle('logged', !!p);
  }
  if ($('seniorAvatar')) { if (p) $('seniorAvatar').innerHTML = avatarImgTag(p.avatar); else $('seniorAvatar').textContent = '游'; }
  if ($('seniorName')) $('seniorName').textContent = displayName;
  if ($('seniorMeta')) {
    $('seniorMeta').textContent = p ? `Lv.${level} · ${coins} 撒币` : '未登录';
  }
  if ($('btnSeniorAuth')) $('btnSeniorAuth').textContent = '账号';

  const voiceTip = $('voiceCharacterTip');
  if (voiceTip) {
    voiceTip.textContent = `当前角色：${char.name}（${char.desc} · AI 占位配音，可替换真人录音）`;
  }
  refreshVoiceList();
  applyCardBackUI();
  renderCardBackGrid($('settingsCardBacks'));
  renderCardBackGrid($('authCardBacks'));
  renderAchievements();

  // 设置面板里的角色选择
  renderCharacterGrid($('settingsCharacters'), myCharacterId(), chooseCharacter);
  const pickReg = (id) => {
    regCharacter = id;
    renderCharacterGrid($('regCharacters'), regCharacter, pickReg);
  };
  renderCharacterGrid($('regCharacters'), regCharacter, pickReg);
  const pickRegAvatar = (id) => {
    regAvatar = normalizeAvatar(id);
    renderAvatarGrid($('regAvatars'), regAvatar, pickRegAvatar);
  };
  renderAvatarGrid($('regAvatars'), regAvatar, pickRegAvatar);

  // 账号面板
  const logged = $('authLogged');
  const forms = $('authForms');
  const title = $('authTitle');
  if (p) {
    if (logged) logged.classList.remove('hidden');
    if (forms) forms.classList.add('hidden');
    if (title) title.textContent = '我的账号';
    if ($('authAvatar')) $('authAvatar').innerHTML = avatarImgTag(p.avatar);
    renderAvatarGrid($('authAvatars'), p.avatar || DEFAULT_AVATAR, chooseAvatar);
    if ($('authName')) $('authName').textContent = displayName;
    if ($('authLevel')) $('authLevel').textContent = `Lv.${p.level || 1}`;
    if ($('authTitleText')) $('authTitleText').textContent = levelTitle(p.level || 1);
    if ($('authUsername')) $('authUsername').textContent = `账号：${p.username}`;
    if ($('authCoins')) $('authCoins').textContent = `${coins} 撒币`;
    if ($('authStats')) {
      $('authStats').textContent = `${p.wins || 0} 胜 ${p.losses || 0} 负 · 共 ${p.games || 0} 局`;
    }
    const lp = levelProgress(p.exp || 0);
    if ($('authLevelBar')) $('authLevelBar').style.width = `${lp.pct}%`;
    if ($('authLevelInfo')) {
      $('authLevelInfo').textContent = lp.need
        ? `距 Lv.${lp.level + 1}「${lp.nextTitle}」还差 ${Math.max(0, lp.need - lp.into)} 经验`
        : '已达最高等级称号';
    }
    const nickInput = $('authNick');
    if (nickInput && document.activeElement !== nickInput) {
      nickInput.value = p.nickname || p.username;
    }
    renderCharacterGrid($('authCharacters'), myCharacterId(), chooseCharacter);
  } else {
    if (logged) logged.classList.add('hidden');
    if (forms) forms.classList.remove('hidden');
    if (title) title.textContent = '登录 / 注册';
  }
}

function chooseAvatar(id) {
  if (!isAvatar(id)) return;
  if (profile) {
    profile.avatar = id;
    send({ t: 'setAvatar', avatar: id });
  } else {
    regAvatar = id;
  }
  renderProfileUI();
  renderHall();
  if (tableState) renderTablePanel();
  if (state) render();
}

function chooseCharacter(id) {
  if (!CHARACTERS.some((c) => c.id === id)) return;
  if (profile) {
    profile.character = id;
    send({ t: 'setCharacter', character: id });
  } else {
    saveGuestCharacter(id);
    send({ t: 'setCharacter', character: id });
  }
  renderProfileUI();
  if (state) render();
}

function openAuth() {
  const panel = $('authPanel');
  if (!panel) return;
  closeVoicePanel();
  $('settingsPanel')?.classList.add('hidden');
  showAuthMsg('');
  panel.classList.remove('hidden');
  renderProfileUI();
}

function closeAuth() {
  $('authPanel')?.classList.add('hidden');
  pendingAuthMode = null;
  showAuthMsg('');
}

function setAuthTab(tab) {
  authTab = tab === 'register' ? 'register' : 'login';
  document.querySelectorAll('.auth-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.authTab === authTab);
  });
  $('authLogin')?.classList.toggle('hidden', authTab !== 'login');
  $('authRegister')?.classList.toggle('hidden', authTab !== 'register');
  showAuthMsg('');
}

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {}
}

function isNightNow() {
  const hour = new Date().getHours();
  return hour >= 22 || hour < 6;
}

function applyPrefs() {
  const body = document.body;
  body.classList.toggle('large-text', !!prefs.large);
  body.classList.toggle('high-contrast', !!prefs.contrast);
  body.classList.toggle('colorblind', !!prefs.colorblind);
  body.classList.toggle('reduce-motion', !!prefs.reduce);
  const night = !!prefs.autoNight && isNightNow();
  body.classList.toggle('night', night);

  haptics.setEnabled(prefs.haptics !== false);
  const ddzGame = document.getElementById('game');
  if (ddzGame) ddzGame.dataset.ddzTheme = prefs.theme || 'jiangnan';

  if (scene3d) {
    scene3d.setTheme(prefs.theme);
    scene3d.setColorblind(!!prefs.colorblind);
    scene3d.setReducedMotion(!!prefs.reduce);
    scene3d.setHandBoost(prefs.large ? 1.1 : 1);
    scene3d.setNight(night);
    scene3d.setCardBack?.(myCardBack());
  }

  const boxes = {
    setLarge: 'large',
    setContrast: 'contrast',
    setColorblind: 'colorblind',
    setHaptics: 'haptics',
    setReduce: 'reduce',
    setAutoNight: 'autoNight'
  };
  for (const [id, key] of Object.entries(boxes)) {
    const el = $(id);
    if (el) el.checked = !!prefs[key];
  }
  const hapticInput = $('setHaptics');
  if (hapticInput) hapticInput.disabled = !haptics.supported;
  document.querySelectorAll('.theme-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.theme === prefs.theme);
  });
}

function initSettings() {
  const panel = $('settingsPanel');
  const button = $('btnSettings');
  applyPrefs();

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    closeVoicePanel();
    panel.classList.toggle('hidden');
    haptics.tap();
  });
  $('settingsClose').addEventListener('click', () => panel.classList.add('hidden'));
  document.addEventListener('click', (e) => {
    if (panel.classList.contains('hidden')) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(panel) || path.includes(button) || button.contains(e.target)) return;
    panel.classList.add('hidden');
  });

  const bind = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('change', () => {
      prefs[key] = !!el.checked;
      savePrefs();
      applyPrefs();
      haptics.tap();
    });
  };
  bind('setLarge', 'large');
  bind('setContrast', 'contrast');
  bind('setColorblind', 'colorblind');
  bind('setHaptics', 'haptics');
  bind('setReduce', 'reduce');
  bind('setAutoNight', 'autoNight');

  document.querySelectorAll('.theme-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      prefs.theme = chip.dataset.theme || 'jiangnan';
      savePrefs();
      applyPrefs();
      haptics.tap();
      if (scene3d) scene3d.pulse('theme');
    });
  });

  setInterval(() => {
    if (!prefs.autoNight) return;
    const night = isNightNow();
    document.body.classList.toggle('night', night);
    if (scene3d) scene3d.setNight(night);
  }, 60000);
}

let dealAnimNeeded = false;
let scene3d = null;
let scene3dPromise = null;
/* v100 斗地主：Unity WebGL 3D 牌桌/手牌（失败自动回退 Three.js） */
const DDZ_USE_UNITY = false; // 斗地主牌局使用新版明亮 2.5D 场景（Unity 仍服务其余 5 个游戏）
let ddzUnityFailed = false;
let ddzUnityFrame = null;
let ddzUnityReady = false;
let ddzUnityTimer = 0;
let ddzUnityTheme = 'jiangnan';
let ddzUnityHandBoost = 1;
const ddzUnityQueue = [];
let lastHandSig = null;
let lastPlaySig = '';
let lastPassSeats = new Set();
let lastBidCount = 0;
let lastTurn = null;
let lastMultiplier = 0;
let lastPhase = null;
const activeVoices = new Map();

/* ---------- 小工具 ---------- */
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const firstChar = (name) => [...String(name || '?')][0] || '?';

let handHintTimer = 0;
function showHandHint(text, ms = 2600) {
  const el = $('handHint');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(handHintTimer);
  handHintTimer = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.classList.add('hidden'), 200);
  }, ms);
}
function hideHandHint() {
  const el = $('handHint');
  if (!el) return;
  clearTimeout(handHintTimer);
  el.classList.remove('show');
  el.classList.add('hidden');
}

function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

function makeCard(id, { back = false } = {}) {
  const el = document.createElement('div');
  el.className = 'card';
  if (back) {
    el.classList.add('back');
    return el;
  }

  const rank = cardRank(id);
  if (rank >= 16) {
    applyCardFace(el, {
      rankLabel: rank === 17 ? '大王' : '小王',
      suit: '★',
      joker: true,
      big: rank === 17
    });
  } else {
    const suit = cardSuit(id);
    applyCardFace(el, {
      rankLabel: RANK_LABEL[rank],
      suit,
      red: suit === '♥' || suit === '♦'
    });
  }
  el.dataset.id = String(id);
  return el;
}

const playerOf = (seat) => state && state.players.find((x) => x.seat === seat);
const nameOf = (seat) => {
  const p = playerOf(seat);
  return p ? p.name : '牌友';
};

/* ---------- 音频 ---------- */
function updateAudioUI() {
  const on = audio.enabled;
  for (const btn of [$('audioLobby'), $('audioGame')]) {
    if (!btn) continue;
    btn.classList.toggle('on', on);
    btn.title = on ? '关闭背景音乐与音效' : '开启背景音乐与音效';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  document.body.dataset.music = on ? 'on' : 'off';
}

function initAudio() {
  updateAudioUI();
  for (const btn of [$('audioLobby'), $('audioGame')]) {
    if (!btn) continue;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.setEnabled(!audio.enabled);
      updateAudioUI();
      if (audio.enabled) audio.playSfx('bid');
    });
  }
  const unlock = () => audio.unlock();
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown', unlock, { once: true });
}

function updateVoiceUI() {
  const toggle = $('voiceToggle');
  if (toggle) toggle.checked = voice.enabled;
}

function toggleVoicePanel(force) {
  const panel = $('voicePanel');
  const show = typeof force === 'boolean' ? force : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !show);
  if (show) updateVoiceUI();
}

function closeVoicePanel() {
  const panel = $('voicePanel');
  if (panel) panel.classList.add('hidden');
}

function initOrientationGate() {
  const gate = $('rotateGate');
  if (!gate) return;
  const mq = window.matchMedia('(pointer: coarse) and (orientation: portrait)');
  let fallback = false;

  const update = () => {
    if (mq.matches && fallback) {
      gate.classList.remove('hidden');
      const h = gate.querySelector('h2');
      const p = gate.querySelector('p');
      if (h) h.textContent = '请横屏游玩';
      if (p) p.textContent = '当前浏览器未能自动锁定横屏，请把手机横过来';
      const rotateBtn = $('btnRotate');
      const portraitBtn = $('btnPortrait');
      if (rotateBtn) rotateBtn.style.display = 'none';
      if (portraitBtn) portraitBtn.style.display = 'none';
    } else {
      gate.classList.add('hidden');
    }
  };

  orientationGate = {
    update,
    showFallback: () => {
      fallback = true;
      update();
    }
  };
  update();
  if (mq.addEventListener) mq.addEventListener('change', update);
  else if (mq.addListener) mq.addListener(update);
}

// 必须由用户手势触发：自动全屏 + 锁定横屏
async function enterImmersiveLandscape() {
  if (!window.matchMedia('(pointer: coarse)').matches) return;
  if (!document.documentElement.requestFullscreen) {
    if (isIosSafari() && !isStandalone()) showIosFullscreenGuide();
    return;
  }
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch {}
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {}
  // 2.2 秒后仍然竖屏，说明浏览器不支持自动旋转：显示无按钮的横屏提示
  setTimeout(() => {
    try {
      if (window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches) {
        orientationGate?.showFallback?.();
      }
    } catch {}
  }, 2200);
}
document.addEventListener('fullscreenchange', () => {
  updateFullscreenUI();
  if (!document.fullscreenElement) return;
  if (!window.matchMedia('(pointer: coarse)').matches) return;
  try {
    const p = screen.orientation && screen.orientation.lock('landscape');
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {}
});

function updateFullscreenUI() {
  const buttons = [$('btnFullscreen'), $('btnFullscreenLobby')].filter(Boolean);
  const on = !!document.fullscreenElement;
  for (const btn of buttons) {
    btn.classList.toggle('on', on);
    btn.title = on ? '退出全屏' : '全屏横屏';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    try {
      const p = document.exitFullscreen();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  } else if (!document.documentElement.requestFullscreen) {
    showIosFullscreenGuide();
    return;
  } else {
    enterImmersiveLandscape();
  }
  setTimeout(updateFullscreenUI, 300);
}

function sendQuickVoice(id) {
  if (inGongzhu) send({ t: 'gzVoice', id });
  else if (inExtra && extraKey === 'sh') send({ t: 'shVoice', id });
  else send({ t: 'voice', id });
}

function initVoicePanel() {
  const list = $('voiceList');
  for (const line of VOICE_LINES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'voice-item';
    btn.textContent = line.text;
    btn.addEventListener('click', () => {
      sendQuickVoice(line.id);
      closeVoicePanel();
    });
    list.append(btn);
  }

  const triggers = [...document.querySelectorAll('[data-quick-voice]')];
  for (const btn of triggers) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sp = $('settingsPanel');
      if (sp) sp.classList.add('hidden');
      toggleVoicePanel();
      voice.warmup();
      haptics.tap();
    });
  }
  $('voiceClose')?.addEventListener('click', closeVoicePanel);
  $('voiceToggle').checked = voice.enabled;
  $('voiceToggle').addEventListener('change', (e) => {
    voice.setEnabled(e.target.checked);
    if (e.target.checked) voice.playSample(myCharacterId());
  });

  document.addEventListener('click', (e) => {
    const panel = $('voicePanel');
    if (!panel || panel.classList.contains('hidden')) return;
    if (panel.contains(e.target)) return;
    if (triggers.some((b) => b === e.target || b.contains(e.target) || e.target.closest?.('[data-quick-voice]') === b)) return;
    closeVoicePanel();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeVoicePanel();
  });
}

/* ---------- 连接 ---------- */
function socketUrl() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let base = location.pathname;
  if (!base.endsWith('/')) base = base.replace(/\/[^/]*$/, '/');
  return `${proto}://${location.host}${base}ws`;
}

/* ---------- 刷新后恢复斗地主牌桌座位（同一标签页 sessionStorage） ---------- */
let resumeAttemptKey = '';
function saveDdzResume(msg) {
  if (!msg || msg.roomId == null || msg.you == null) return;
  try {
    sessionStorage.setItem(RESUME_KEY, JSON.stringify({ roomId: msg.roomId, seat: msg.you, at: Date.now() }));
  } catch {}
}
function readDdzResume() {
  try {
    const r = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
    if (!r || r.roomId == null || r.seat == null) return null;
    if (r.at && Date.now() - r.at > 30 * 60 * 1000) { clearDdzResume(); return null; }
    return r;
  } catch {
    return null;
  }
}
function clearDdzResume() {
  try { sessionStorage.removeItem(RESUME_KEY); } catch {}
  resumeAttemptKey = '';
}
function tryResumeDdz() {
  if (!ws || ws.readyState !== 1) return;
  if (state || tableState) return;
  const r = readDdzResume();
  if (!r) return;
  const key = r.roomId + ':' + r.seat;
  if (resumeAttemptKey === key) return;
  resumeAttemptKey = key;
  send({ t: 'rejoin', tableId: r.roomId, seat: r.seat, clientId });
  setTimeout(() => {
    if (resumeAttemptKey === key) resumeAttemptKey = '';
  }, 2600);
}

function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  try {
    ws = new WebSocket(socketUrl());
    ws.binaryType = 'arraybuffer';
  } catch {
    setTimeout(connect, 2000);
    return;
  }
  ws.addEventListener('open', () => {
    send({ t: 'hello', clientId });
    // 顺序发送：hello -> auth -> (收到 auth/失败后) 自动 rejoin 原牌桌
    if (authToken) send({ t: 'auth', token: authToken });
    else setTimeout(() => tryResumeDdz(), 80);
    if (pendingJoin) {
      const mode = pendingJoin;
      pendingJoin = null;
      doJoin(mode);
    }
  });
  ws.addEventListener('message', (ev) => {
    if (ev.data instanceof ArrayBuffer) {
      rtc.receiveBinary(ev.data);
      return;
    }
    if (typeof Blob !== 'undefined' && ev.data instanceof Blob) {
      ev.data.arrayBuffer().then((buf) => rtc.receiveBinary(buf)).catch(() => {});
      return;
    }
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    handleMessage(msg);
  });
  ws.addEventListener('close', () => {
    ws = null;
    currentHall = 1;
    renderHallTabs();
    if (state || !gameEl.classList.contains('hidden')) {
      checkers?.handleLogout();
      gz?.handleLogout?.();
      doushou?.handleLogout?.();
  billiards?.handleLogout?.();
    fx?.handleLogout?.();
      showSeniorHome();
      toast('连接已断开，正在重连…', 3200);
    }
    setTimeout(connect, 1500);
  });
  ws.addEventListener('error', () => {});
}

function send(obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function sendBinary(buf) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(buf);
  } catch {}
}

function showVoice(msg) {
  if (!state) return;
  if ((state.players || []).find((p) => p.seat === msg.seat)?.isBot) return;
  const existing = activeVoices.get(msg.seat);
  if (existing && existing.timer) clearTimeout(existing.timer);
  const entry = { text: msg.text };
  entry.timer = setTimeout(() => {
    if (activeVoices.get(msg.seat) === entry) {
      activeVoices.delete(msg.seat);
      if (state) render();
    }
  }, 4200);
  activeVoices.set(msg.seat, entry);
  render();
  if (msg.voiceId) voice.playLine(msg.character, msg.voiceId);
}

function handleMessage(msg) {
  switch (msg.t) {
    case 'welcome':
      if (typeof msg.online === 'number') {
        if ($('online')) $('online').textContent = msg.online;
        if ($('hallOnline')) $('hallOnline').textContent = msg.online;
      }
      break;
    case 'lobby':
      if (typeof msg.online === 'number') {
        if ($('online')) $('online').textContent = msg.online;
        if ($('hallOnline')) $('hallOnline').textContent = msg.online;
      }
      break;
    case 'tables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      tables = Array.isArray(msg.tables) ? msg.tables : [];
      lastTablesAt = Date.now();
      if (typeof msg.online === 'number') {
        if ($('online')) $('online').textContent = msg.online;
        if ($('hallOnline')) $('hallOnline').textContent = msg.online;
      }
      if ($('tableCount')) $('tableCount').textContent = tables.length || 8;
      renderHall();
      break;
    case 'state':
      onState(msg);
      break;
    case 'voice':
      showVoice(msg);
      break;
    case 'notice':
      if (msg.text) toast(msg.text, 3600);
      break;
    case 'gift':
      handleGiftEvent(msg);
      break;
    case 'action':
      handleActionEvent(msg);
      break;
    case 'error':
      toast(msg.message || '操作失败');
      break;
    case 'authRequired':
      if (!pendingAuthMode && currentMode) pendingAuthMode = currentMode;
      openAuth();
      showAuthMsg(msg.message || '请先登录或注册再开始游戏');
      break;
    case 'rtc':
      rtc.handleSignal(msg.from, msg.data);
      break;
    case 'rtcState':
      if (msg.on) talkingSeats.add(msg.seat);
      else talkingSeats.delete(msg.seat);
      updateTalkUI();
      if (state) render();
      if (tableState) renderTablePanel();
      gz?.onRtcState?.(msg);
      checkers?.onRtcState?.(msg);
      doushou?.onRtcState?.(msg);
  billiards?.onRtcState?.(msg);
      fx?.onRtcState?.(msg);
      renderSpeakingNow();
      break;
    case 'auth': {
      const mode = pendingAuthMode;
      pendingAuthMode = null;
      profile = msg.user;
      if (msg.token) {
        authToken = msg.token;
        try {
          localStorage.setItem(TOKEN_KEY, authToken);
        } catch {}
      }
      if (profile?.character) saveGuestCharacter(profile.character);
      closeAuth();
      renderProfileUI();
      renderHall();
      if (state) render();
      toast(`已登录：${profile?.username || ''}`);
      if (mode) setTimeout(() => join(mode), 80);
      else setTimeout(() => tryResumeDdz(), 40);
      break;
    }
    case 'authFailed':
      profile = null;
      authToken = '';
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
      renderProfileUI();
      setTimeout(() => tryResumeDdz(), 60);
      break;
    case 'rejoinFailed':
      clearDdzResume();
      if (msg.reason && !state && !tableState) toast(`未能回到原牌桌：${msg.reason}`, 3600);
      break;
    case 'authError':
      showAuthMsg(msg.message || '操作失败');
      haptics.warn();
      break;
    case 'loggedOut':
      clearDdzResume();
      profile = null;
      authToken = '';
      try {
        localStorage.removeItem(TOKEN_KEY);
      } catch {}
      setAuthTab('login');
      inHall = false;
      tableState = null;
      $('tablePanel')?.classList.add('hidden');
      renderProfileUI();
      checkers?.handleLogout();
      gz?.handleLogout?.();
      doushou?.handleLogout?.();
  billiards?.handleLogout?.();
    fx?.handleLogout?.();
      showSeniorHome();
      closeAuth();
      renderHall();
      break;
    case 'character':
      if (msg.user) {
        profile = msg.user;
      } else if (msg.character) {
        saveGuestCharacter(msg.character);
      }
      renderProfileUI();
      renderHall();
      if (tableState) renderTablePanel();
      if (state) render();
      break;
    case 'avatar':
      if (msg.user) {
        profile = { ...(profile || {}), ...msg.user };
      } else if (msg.avatar) {
        regAvatar = normalizeAvatar(msg.avatar);
      }
      renderProfileUI();
      renderHall();
      if (tableState) renderTablePanel();
      if (state) render();
      break;
    case 'cardBack':
      if (msg.user) {
        profile = { ...(profile || {}), ...msg.user };
      }
      if (msg.cardBack && isCardBackId(msg.cardBack) && !profile) {
        guestProfile.cardBack = msg.cardBack;
      }
      applyCardBackUI();
      renderProfileUI();
      if (tableState) renderTablePanel();
      if (state) render();
      break;
    case 'nickname':
      if (msg.user) {
        profile = { ...(profile || {}), ...msg.user };
      }
      renderProfileUI();
      showAuthMsg('昵称已更新', true);
      toast('游戏昵称已更新');
      break;
    case 'profile': {
      const prog = msg.progress || null;
      lastReward = prog;
      if (msg.guest) {
        if (msg.user) {
          guestProfile = { ...guestProfile, ...msg.user, guest: true };
        }
      } else if (msg.user) {
        profile = { ...(profile || {}), ...msg.user };
      }
      renderProfileUI();
      if (state) render();
      if (msg.user && isCardBackId(msg.user.cardBack)) applyCardBackUI();
      if (prog) {
        const parts = [];
        parts.push(`撒币 ${prog.actualCoinDelta >= 0 ? '+' : ''}${prog.actualCoinDelta}`);
        parts.push(`经验 +${prog.expGain}`);
        if (prog.levelUp && msg.user) {
          parts.push(`升到 Lv.${msg.user.level} · ${levelTitle(msg.user.level)}`);
        }
        if (prog.subsidy > 0) parts.push(`破产补助 +${prog.subsidy}`);
        toast(parts.join(' · '), 3600);
      }
      if (Array.isArray(msg.newlyUnlocked) && msg.newlyUnlocked.length) {
        const names = msg.newlyUnlocked.map((id) => CARD_BACK_MAP[id]?.name || id).join('、');
        setTimeout(() => toast(`🎉 解锁新卡背：${names}`, 5200), prog ? 1500 : 0);
      }
      break;
    }
    case 'roomClosed':
      clearDdzResume();
      if (msg.reason) toast(msg.reason, 3200);
      if (state || tableState) {
        state = null;
        tableState = null;
        $('tablePanel')?.classList.add('hidden');
        if (inHall) showHallScreen();
        else showSeniorHome();
      }
      break;
    case 'left':
      clearDdzResume();
      tableState = null;
      tablePanelMinimized = false;
      state = null;
      rtc.reset();
      $('tablePanel')?.classList.add('hidden');
      closePlayerMenu();
      if (inHall) {
        showHallScreen();
      } else {
        showSeniorHome();
      }
      break;
    case 'hall':
      currentHall = Number(msg.hall) || 1;
      renderHallTabs();
      break;
    case 'setHall':
      break;
    case 'chkTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      checkers?.onTables(msg);
      break;
    case 'chkState':
      checkers?.onState(msg);
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        rtc.configure({
          roomId: `chk:${msg.tableId}`,
          you: msg.you,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    case 'chkLeft':
      checkers?.onLeft(msg);
      break;
    case 'gzTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      gz?.onTables(msg);
      break;
    case 'gzState': {
      const prevGz = gz?.getState?.().tableState;
      gz?.onState(msg);
      // 拱猪每次出牌都是一张牌：沿用斗地主的“单张”牌型播报，不额外播报地主/闲聊
      try {
        if (
          prevGz && msg && prevGz.tableId === msg.tableId &&
          (prevGz.phase === 'play' || prevGz.phase === 'reveal') && msg.phase === 'play'
        ) {
          const before = (prevGz.trick || []).length;
          const after = (msg.trick || []).length;
          const prevSig = (prevGz.trick || []).map((x) => x.pass ? 'p' : x.card).join(',');
          const curSig = (msg.trick || []).map((x) => x.pass ? 'p' : x.card).join(',');
          if (after > 0 && curSig !== prevSig && (after > before || after === 1)) {
            const entry = msg.trick[after - 1];
            if (entry && !entry.pass && Number.isInteger(entry.hand)) {
              const controller = msg.n === 2 ? entry.hand % 2 : entry.hand;
              const p = (msg.players || []).find((x) => x.index === controller);
              voice.playLine(p?.character || DEFAULT_CHARACTER, 'type_single');
            }
          }
        }
      } catch {}
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        const mySeat = msg.players.find((p) => p.index === msg.you)?.seat ?? msg.you;
        rtc.configure({
          roomId: `gz:${msg.tableId}`,
          you: mySeat,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    }
    case 'gzLeft':
      rtc.reset();
      gz?.onLeft(msg);
      break;
    case 'gzVoice':
    case 'shVoice':
      if (msg.id) {
        voice.playLine(msg.character || DEFAULT_CHARACTER, msg.id);
        toast(`${msg.name || '牌友'}：${msg.text || ''}`, 1800);
      }
      break;
    case 'dsTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      doushou?.onTables(msg);
      break;
    case 'dsState':
      doushou?.onState(msg);
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        rtc.configure({
          roomId: `ds:${msg.tableId}`,
          you: msg.you,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    case 'dsLeft':
      doushou?.onLeft(msg);
      break;
    case 'fxTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      fx?.onTables(msg);
      break;
    case 'fxState':
      fx?.onState(msg);
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        rtc.configure({
          roomId: `fx:${msg.tableId}`,
          you: msg.you,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    case 'fxLeft':
      fx?.onLeft(msg);
      break;
    case 'blTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      billiards?.onTables(msg);
      break;
    case 'blState':
      billiards?.onState(msg);
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        rtc.configure({
          roomId: `bl:${msg.tableId}`,
          you: msg.you,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    case 'blLeft':
      billiards?.onLeft(msg);
      break;
    case 'xqTables':
    case 'gmTables':
    case 'goTables':
    case 'shTables':
      if (msg.hall) {
        currentHall = msg.hall;
        renderHallTabs();
      }
      extra?.onTables(msg);
      break;
    case 'xqState':
    case 'gmState':
    case 'goState':
      extra?.onState(msg);
      break;
    case 'shState': {
      const prevSh = extra?.getState?.().tableState;
      extra?.onState(msg);
      // 梭哈自动语音：发新明牌报“单张”，过牌/弃牌报“不要”；其余操作交给快捷语音与按住说话
      try {
        if (prevSh && msg && prevSh.tableId === msg.tableId && prevSh.phase === 'playing' && msg.phase === 'playing') {
          const pg = prevSh.game || {};
          const cg = msg.game || {};
          let spoke = false;
          for (const seat of [0, 1]) {
            const before = pg.cards?.[seat]?.up?.length || 0;
            const after = cg.cards?.[seat]?.up?.length || 0;
            if (after > before) {
              const p = (msg.players || []).find((x) => x.seat === seat);
              voice.playLine(p?.character || DEFAULT_CHARACTER, 'type_single');
              spoke = true;
              break;
            }
          }
          if (!spoke && cg.lastAction && cg.lastAction !== pg.lastAction && cg.lastActionSeat != null) {
            const act = String(cg.lastAction);
            if (act.includes('弃牌') || act.includes('过牌')) {
              const p = (msg.players || []).find((x) => x.seat === cg.lastActionSeat);
              voice.playLine(p?.character || DEFAULT_CHARACTER, 'pass');
            }
          }
        }
      } catch {}
      if (msg && msg.you != null && Array.isArray(msg.players)) {
        rtc.configure({
          roomId: `sh:${msg.tableId}`,
          you: msg.you,
          players: msg.players.map((p) => ({ seat: p.seat, isBot: p.isBot }))
        });
      } else {
        rtc.reset();
      }
      break;
    }
    case 'xqLeft':
    case 'gmLeft':
    case 'goLeft':
      extra?.onLeft(msg);
      break;
    case 'shLeft':
      rtc.reset();
      extra?.onLeft(msg);
      break;
    default:
      break;
  }
}

/* ---------- 大厅 / 牌桌 ---------- */
function setMatchStatus(show, text) {
  const box = $('matchStatus');
  if (!box) return;
  box.classList.toggle('hidden', !show);
  if (text && $('matchText')) $('matchText').textContent = text;
}

function join(mode) {
  // 旧版匹配/练习入口已从大厅移除，保留函数仅用于兼容旧缓存脚本
  if (!profile) return;
  enterImmersiveLandscape();
  audio.unlock();
  voice.warmup();
  if (!ws || ws.readyState !== 1) {
    pendingJoin = mode;
    connect();
    return;
  }
  send({ t: 'join', name: profile.nickname || profile.username, mode, character: myCharacterId() });
}

function leaveTable() {
  clearDdzResume();
  send({ t: 'leave' });
  closePlayerMenu();
  tableState = null;
  inHall = true;
  // 对局结束/离开牌桌后回到 3D 大厅，而不是最外层首页
  showHallScreen();
}

function enterHall() {
  if (!profile) {
    openAuth();
    showAuthMsg('请先登录或注册，登录后即可进入大厅');
    return;
  }
  enterImmersiveLandscape();
  audio.unlock();
  voice.warmup();
  inHall = true;
  tablePanelMinimized = false;
  showHallScreen();
  if (tableState && tableState.phase === 'lobby') {
    renderTablePanel();
    $('tablePanel')?.classList.remove('hidden');
  }
}

/* ---------- 新增四游戏（象棋 / 五子棋 / 围棋 / 梭哈）：通用房间切换 ---------- */
function dismissExtraRoom() {
  inExtra = false;
  extraKey = '';
  extra?.close?.();
  $('extraRoom')?.classList.add('hidden');
  document.body.classList.remove('in-extra');
}

function showExtraRoom(gameKey) {
  if (!EXTRA_GAMES[gameKey]) return;
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  document.body.classList.add('in-extra');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  fx?.close?.();
  // 新增四游戏各自使用专属配乐：象棋 xq / 五子棋 gm / 围棋 go / 梭哈 sh
  audio.unlock();
  audio.setScene(EXTRA_GAMES[gameKey] ? gameKey : 'lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  for (const id of ['checkersRoom', 'gongzhuRoom', 'doushouRoom', 'billiardsRoom', 'feixingRoom']) {
    $(id)?.classList.add('hidden');
  }
  $('extraRoom')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  inExtra = true;
  extraKey = gameKey;
  extra?.open?.(gameKey, currentHall);
  orientationGate?.update();
}

function showHallScreen() {
  dismissExtraRoom();
  state = null;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  document.body.classList.remove('talk-held');
  renderSpeakingNow();
  // 斗地主大厅与牌局统一播放斗地主配乐 audio/ddz.mp3
  audio.unlock();
  audio.setScene('game');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  lobbyEl.classList.remove('hidden');
  gameEl.classList.add('hidden');
  document.body.classList.add('in-hall');
  document.body.classList.remove('in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing');
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  $('seniorHome')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.remove('hidden');
  $('lobbyHome')?.classList.add('hidden');
  $('hallPanel')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  closePlayerMenu();
  initHall3D();
  hall3d?.setActive(true);
  renderHall();
  orientationGate?.update();
}

function resetTracking() {
  dealAnimNeeded = false;
  lastHandSig = null;
  lastPlaySig = '';
  lastPassSeats = new Set();
  lastBidCount = 0;
  lastTurn = null;
  lastMultiplier = 0;
  lastPhase = null;
  hintCycle = { key: '', index: -1 };
}

function showSeniorHome() {
  dismissExtraRoom();
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  document.body.classList.add('in-senior');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.remove('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  if ($('confetti')) $('confetti').innerHTML = '';
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = true;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  orientationGate?.update();
  renderProfileUI();
}

function showCheckersRoom() {
  dismissExtraRoom();
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-gongzhu', 'talk-held');
  document.body.classList.add('in-checkers');
  hall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.remove('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = true;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  checkers?.open();
  initCheckersHall3D();
  orientationGate?.update();
}

function showLobby() {
  dismissExtraRoom();
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  $('lobbyHome')?.classList.remove('hidden');
  $('hallPanel')?.classList.add('hidden');
  if ($('confetti')) $('confetti').innerHTML = '';
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  orientationGate?.update();
  renderProfileUI();
}

function showGame() {
  dismissExtraRoom();
  lobbyEl.classList.add('hidden');
  gameEl.classList.remove('hidden');
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  $('tablePanel')?.classList.add('hidden');
  $('playerMenu')?.classList.add('hidden');
  inHall = false;
  tablePanelMinimized = false;
  tableState = null;
  orientationGate?.update();
  try {
    if (!audio.enabled && !sessionStorage.getItem('ddz:audioHint')) {
      sessionStorage.setItem('ddz:audioHint', '1');
      toast('背景音乐已关闭，点右上角音符按钮开启', 3400);
    }
  } catch {}
}

/* ---------- 大厅 3D 牌桌 ---------- */
function initHall3D() {
  if (hall3d || hall3dFailed || hall3dPromise) return;
  const canvas = $('hall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    hall3dFailed = true;
    return;
  }
  hall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      hall3d = new Hall3D(canvas, {
        onSeatClick: (data) => onHall3DSeatClick(data)
      });
      window.__ddzHall3d = hall3d;
      if (inHall && lobbyEl && !lobbyEl.classList.contains('hidden')) hall3d.setActive(true);
      renderHall();
    })
    .catch((err) => {
      console.warn('3D 大厅初始化失败，使用 2D 牌桌列表', err);
      hall3dFailed = true;
      hall3d = null;
      renderHall();
    });
}

/* ---------- 多大厅切换（1-6号厅） ---------- */
function hallTabsHtml(active) {
  let html = '';
  for (let i = 1; i <= 6; i++) {
    html += `<button type="button" class="hall-tab${i === active ? ' active' : ''}" data-hall="${i}" role="tab" aria-selected="${i === active ? 'true' : 'false'}">${i}号厅</button>`;
  }
  return html;
}

function renderHallTabs() {
  for (const id of ['ddzHallTabs', 'chkHallTabs', 'gzHallTabs', 'dsHallTabs', 'blHallTabs']) {
    const el = $(id);
    if (el) el.innerHTML = hallTabsHtml(currentHall);
  }
}

function switchHall(hall) {
  if (!Number.isInteger(hall) || hall < 1 || hall > 6 || hall === currentHall) return;
  if (!ws || ws.readyState !== 1) {
    toast('正在连接服务器…', 1800);
    return;
  }
  if (inHall && tableState) {
    toast('请先离开牌桌再切换大厅', 2000);
    return;
  }
  if (inCheckers && checkers?.getState()?.tableState?.you != null) {
    toast('请先离开棋桌再切换大厅', 2000);
    return;
  }
  if (inGongzhu && gz?.getState()?.tableState?.you != null) {
    toast('请先离开棋桌再切换大厅', 2000);
    return;
  }
  if (inDoushou && doushou?.getState()?.tableState?.you != null) {
    toast('请先离开棋桌再切换大厅', 2000);
    return;
  }
  if (inBilliards && billiards?.getState()?.tableState?.you != null) {
    toast('请先离开球桌再切换大厅', 2000);
    return;
  }
  haptics.tap();
  send({ t: 'setHall', hall });
}

function initHallTabs() {
  for (const id of ['ddzHallTabs', 'chkHallTabs', 'gzHallTabs', 'dsHallTabs', 'blHallTabs']) {
    const el = $(id);
    if (!el || el.dataset.bound) continue;
    el.dataset.bound = '1';
    el.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('.hall-tab') : null;
      if (!btn) return;
      switchHall(Number(btn.dataset.hall));
    });
  }
  renderHallTabs();
}

/* ---------- 跳棋 3D 大厅 ---------- */
function initCheckersHall3D() {
  if (chkHall3d || chkHall3dFailed || chkHall3dPromise) return;
  const canvas = $('chkHall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    chkHall3dFailed = true;
    return;
  }
  chkHall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      chkHall3d = new Hall3D(canvas, {
        game: 'checkers',
        seatCount: 6,
        cols: 2,
        rows: 2,
        xGap: 6.2,
        rowGap: 5.8,
        labelPrefix: '棋桌',
        onSeatClick: (data) => onChk3DSeatClick(data)
      });
      window.__ddzChkHall3d = chkHall3d;
      const st = checkers?.getState();
      const view = st?.view || 'hall';
      if (inCheckers) {
        chkHall3d.update(latestChkTables, st?.tableState || null);
        chkHall3d.setActive(view === 'hall');
      }
    })
    .catch((err) => {
      console.warn('跳棋 3D 大厅初始化失败，使用 2D 棋桌列表', err);
      chkHall3dFailed = true;
      chkHall3d = null;
      updateCheckersHall3D(latestChkTables);
    });
}

function updateCheckersHall3D(tbls, state) {
  if (Array.isArray(tbls)) latestChkTables = tbls;
  initCheckersHall3D();
  const wrap = $('chkHall3dWrap');
  const grid = $('chkTablesGrid');
  const use3d = !chkHall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid?.classList.toggle('hidden', use3d);
  if (!use3d) return;
  if (chkHall3d) {
    const st = checkers?.getState();
    chkHall3d.update(latestChkTables, state || st?.tableState || null);
    chkHall3d.setActive(inCheckers && st?.view === 'hall');
  }
}

function onChk3DSeatClick(data) {
  const st = checkers?.getState();
  const cur = st?.tableState;
  const mine = !!(cur && cur.you != null && cur.tableId === data.tableId);
  if (data.player) {
    if (mine) {
      checkers?.showPanel();
    } else {
      toast(`${data.player.name}${data.player.ready ? ' · 已就绪' : ''}`, 1800);
    }
    return;
  }
  if (data.phase !== 'lobby') {
    toast('这张棋桌正在对局中，请选择其他棋桌', 2200);
    return;
  }
  if (!profile) {
    openAuth();
    return;
  }
  haptics.tap();
  send({ t: 'chkSit', tableId: data.tableId, seat: data.seat });
}

/* ---------- 拱猪 3D 大厅 ---------- */
function initGzHall3D() {
  if (gzHall3d || gzHall3dFailed || gzHall3dPromise) return;
  const canvas = $('gzHall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    gzHall3dFailed = true;
    return;
  }
  gzHall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      gzHall3d = new Hall3D(canvas, {
        game: 'gongzhu',
        seatCount: 4,
        cols: 2,
        rows: 2,
        xGap: 6.2,
        rowGap: 5.8,
        labelPrefix: '拱猪桌',
        onSeatClick: (data) => onGz3DSeatClick(data)
      });
      window.__ddzGzHall3d = gzHall3d;
      const st = gz?.getState();
      const view = st?.view || 'hall';
      if (inGongzhu) {
        gzHall3d.update(latestGzTables, st?.tableState || null);
        gzHall3d.setActive(view === 'hall');
      }
    })
    .catch((err) => {
      console.warn('拱猪 3D 大厅初始化失败，使用 2D 棋桌列表', err);
      gzHall3dFailed = true;
      gzHall3d = null;
      updateGzHall3D(latestGzTables);
    });
}

function updateGzHall3D(tbls, state) {
  if (Array.isArray(tbls)) latestGzTables = tbls;
  initGzHall3D();
  const wrap = $('gzHall3dWrap');
  const grid = $('gzTablesGrid');
  const use3d = !gzHall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid?.classList.toggle('hidden', use3d);
  if (!use3d) return;
  if (gzHall3d) {
    const st = gz?.getState();
    gzHall3d.update(latestGzTables, state || st?.tableState || null);
    gzHall3d.setActive(inGongzhu && st?.view === 'hall');
  }
}

function onGz3DSeatClick(data) {
  const st = gz?.getState();
  const cur = st?.tableState;
  const mine = !!(cur && cur.you != null && cur.tableId === data.tableId);
  if (data.player) {
    if (mine) gz?.showPanel();
    else toast(`${data.player.name}${data.player.ready ? ' · 已就绪' : ''}`, 1800);
    return;
  }
  if (data.phase !== 'lobby') {
    toast('这张拱猪桌正在对局中，请选择其他棋桌', 2200);
    return;
  }
  if (!profile) {
    openAuth();
    return;
  }
  haptics.tap();
  send({ t: 'gzSit', tableId: data.tableId, seat: data.seat });
}

function showGongzhuRoom() {
  dismissExtraRoom();
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'talk-held');
  document.body.classList.add('in-gongzhu');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  checkers?.close();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = false;
  inGongzhu = true;
  gz?.open();
  initGzHall3D();
  orientationGate?.update();
}

/* ---------- 斗兽棋 3D 大厅 / 进入 ---------- */
function initDsHall3D() {
  if (dsHall3d || dsHall3dFailed || dsHall3dPromise) return;
  const canvas = $('dsHall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    dsHall3dFailed = true;
    return;
  }
  dsHall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      dsHall3d = new Hall3D(canvas, {
        game: 'doushou',
        seatCount: 2,
        cols: 2,
        rows: 2,
        xGap: 6.2,
        rowGap: 5.8,
        labelPrefix: '斗兽桌',
        onSeatClick: (data) => onDs3DSeatClick(data)
      });
      window.__ddzDsHall3d = dsHall3d;
      const st = doushou?.getState();
      const view = st?.view || 'hall';
      if (inDoushou) {
        dsHall3d.update(latestDsTables, st?.tableState || null);
        dsHall3d.setActive(view === 'hall');
      }
    })
    .catch((err) => {
      console.warn('斗兽棋 3D 大厅初始化失败，使用 2D 棋桌列表', err);
      dsHall3dFailed = true;
      dsHall3d = null;
      updateDsHall3D(latestDsTables);
    });
}

function updateDsHall3D(tbls, state) {
  if (Array.isArray(tbls)) latestDsTables = tbls;
  initDsHall3D();
  const wrap = $('dsHall3dWrap');
  const grid = $('dsTablesGrid');
  const use3d = !dsHall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid?.classList.toggle('hidden', use3d);
  if (!use3d) return;
  if (dsHall3d) {
    const st = doushou?.getState();
    dsHall3d.update(latestDsTables, state || st?.tableState || null);
    dsHall3d.setActive(inDoushou && st?.view === 'hall');
  }
}

function onDs3DSeatClick(data) {
  const st = doushou?.getState();
  const cur = st?.tableState;
  const mine = !!(cur && cur.you != null && cur.tableId === data.tableId);
  if (data.player) {
    if (mine) doushou?.showPanel();
    else toast(`${data.player.name}${data.player.ready ? ' · 已就绪' : ''}`, 1800);
    return;
  }
  if (data.phase !== 'lobby') {
    toast('这张棋桌正在对局中，请选择其他棋桌', 2200);
    return;
  }
  if (!profile) {
    openAuth();
    return;
  }
  haptics.tap();
  send({ t: 'dsSit', tableId: data.tableId, seat: data.seat });
}

function showDoushouRoom() {
  dismissExtraRoom();
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  document.body.classList.add('in-doushou', 'in-billiards');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  inDoushou = true;
  doushou?.open();
  initDsHall3D();
  orientationGate?.update();
}

/* ---------- 台球室 3D 大厅 / 进入 ---------- */
function initBlHall3D() {
  if (blHall3d || blHall3dFailed || blHall3dPromise) return;
  const canvas = $('blHall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    blHall3dFailed = true;
    return;
  }
  blHall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      blHall3d = new Hall3D(canvas, {
        game: 'billiards',
        seatCount: 2,
        cols: 2,
        rows: 2,
        xGap: 6.2,
        rowGap: 5.8,
        labelPrefix: '台球桌',
        onSeatClick: (data) => onBl3DSeatClick(data)
      });
      window.__ddzBlHall3d = blHall3d;
      const st = billiards?.getState();
      const view = st?.view || 'hall';
      if (inBilliards) {
        blHall3d.update(latestBlTables, st?.tableState || null);
        blHall3d.setActive(view === 'hall');
      }
    })
    .catch((err) => {
      console.warn('台球 3D 大厅初始化失败，使用 2D 球桌列表', err);
      blHall3dFailed = true;
      blHall3d = null;
      updateBlHall3D(latestBlTables);
    });
}

function updateBlHall3D(tbls, state) {
  if (Array.isArray(tbls)) latestBlTables = tbls;
  initBlHall3D();
  const wrap = $('blHall3dWrap');
  const grid = $('blTablesGrid');
  const use3d = !blHall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid?.classList.toggle('hidden', use3d);
  if (!use3d) return;
  if (blHall3d) {
    const st = billiards?.getState();
    blHall3d.update(latestBlTables, state || st?.tableState || null);
    blHall3d.setActive(inBilliards && st?.view === 'hall');
  }
}

function onBl3DSeatClick(data) {
  const st = billiards?.getState();
  const cur = st?.tableState;
  const mine = !!(cur && cur.you != null && cur.tableId === data.tableId);
  if (data.player) {
    if (mine) billiards?.showPanel();
    else toast(`${data.player.name}${data.player.ready ? ' · 已就绪' : ''}`, 1800);
    return;
  }
  if (data.phase !== 'lobby') {
    toast('这张球桌正在对局中，请选择其他球桌', 2200);
    return;
  }
  if (!profile) {
    openAuth();
    return;
  }
  haptics.tap();
  send({ t: 'blSit', tableId: data.tableId, seat: data.seat });
}

function showBilliardsRoom() {
  dismissExtraRoom();
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  document.body.classList.add('in-billiards');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  inBilliards = true;
  billiards?.open();
  initBlHall3D();
  orientationGate?.update();
}

/* ---------- 飞行棋室：3D 大厅 / 房间切换 ---------- */
function initFxHall3D() {
  if (fxHall3d || fxHall3dFailed || fxHall3dPromise) return;
  const canvas = $('fxHall3d');
  if (!canvas) return;
  if (!window.WebGLRenderingContext) {
    fxHall3dFailed = true;
    updateFxHall3D(latestFxTables);
    return;
  }
  fxHall3dPromise = import('./hall3d.js?v=112')
    .then(({ Hall3D }) => {
      fxHall3d = new Hall3D(canvas, {
        game: 'feixing',
        seatCount: 4,
        cols: 2,
        rows: 2,
        xGap: 6.2,
        rowGap: 5.8,
        labelPrefix: '飞行棋桌',
        onSeatClick: (data) => onFx3DSeatClick(data)
      });
      window.__ddzFxHall3d = fxHall3d;
      const st = fx?.getState();
      const view = st?.view || 'hall';
      if (inFeixing) {
        fxHall3d.update(latestFxTables, st?.tableState || null);
        fxHall3d.setActive(view === 'hall');
      }
    })
    .catch((err) => {
      console.warn('飞行棋 3D 大厅初始化失败，使用 2D 棋桌列表', err);
      fxHall3dFailed = true;
      fxHall3d = null;
      updateFxHall3D(latestFxTables);
    });
}

function updateFxHall3D(tbls, state) {
  if (Array.isArray(tbls)) latestFxTables = tbls;
  initFxHall3D();
  const wrap = $('fxHall3dWrap');
  const grid = $('fxTablesGrid');
  const use3d = !fxHall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid?.classList.toggle('hidden', use3d);
  if (!use3d) return;
  if (fxHall3d) {
    const st = fx?.getState();
    fxHall3d.update(latestFxTables, state || st?.tableState || null);
    fxHall3d.setActive(inFeixing && st?.view === 'hall');
  }
}

function onFx3DSeatClick(data) {
  const st = fx?.getState();
  const cur = st?.tableState;
  const mine = !!(cur && cur.you != null && cur.tableId === data.tableId);
  if (data.player) {
    if (mine) fx?.showPanel();
    else toast(`${data.player.name}${data.player.ready ? ' · 已准备' : ''}`, 1800);
    return;
  }
  if (data.phase !== 'lobby') {
    toast('这张棋桌正在对局中，请选择其他棋桌', 2200);
    return;
  }
  if (!profile) {
    openAuth();
    return;
  }
  haptics.tap();
  send({ t: 'fxSit', tableId: data.tableId, seat: data.seat });
}

function showFeixingRoom() {
  dismissExtraRoom();
  if (tableState) send({ t: 'leave' });
  state = null;
  tableState = null;
  tablePanelMinimized = false;
  selected.clear();
  resetTracking();
  rtc.reset();
  talkingSeats.clear();
  renderSpeakingNow();
  document.body.classList.remove('in-hall', 'in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing', 'talk-held');
  document.body.classList.add('in-feixing');
  hall3d?.setActive(false);
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  audio.setScene('lobby');
  audio.setTension(0);
  for (const v of activeVoices.values()) if (v.timer) clearTimeout(v.timer);
  activeVoices.clear();
  closeVoicePanel();
  closePlayerMenu();
  gameEl.classList.add('hidden');
  lobbyEl.classList.remove('hidden');
  $('seniorHome')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  $('tablePanel')?.classList.add('hidden');
  setMatchStatus(false);
  currentMode = null;
  inHall = false;
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = true;
  fx?.open();
  fx?.onTables?.({ tables: latestFxTables, online: 0 });
  initFxHall3D();
  orientationGate?.update();
}

function onHall3DSeatClick(data) {
  const t = tables.find((x) => x.id === data.tableId);
  if (!t) return;
  if (data.phase !== 'lobby') {
    toast('这张牌桌正在对局中，请选择其他牌桌');
    return;
  }
  if (data.player) {
    if (tableState && tableState.phase === 'lobby' && tableState.roomId === t.id) {
      if (data.seat === tableState.you) {
        tablePanelMinimized = false;
        renderTablePanel();
        $('tablePanel')?.classList.remove('hidden');
      } else {
        openPlayerMenu(data.seat);
      }
    } else {
      toast(`${data.player.name} 已入座${data.player.ready ? ' · 已就绪' : ''}`);
    }
    return;
  }
  if (!profile) {
    openAuth();
    showAuthMsg('请先登录后入座');
    return;
  }
  sitAt(t.id, data.seat);
}

/* ---------- 大厅牌桌渲染 ---------- */
function tableNoOf(roomId) {
  const t = tables.find((x) => x.id === roomId);
  return t ? t.tableNo : (tableState && tableState.tableNo) || '?';
}

function renderHall() {
  const grid = $('tableGrid');
  if (!grid) return;
  const banner = $('hallSeatBanner');
  if (banner) {
    if (tableState && tableState.phase === 'lobby') {
      banner.classList.remove('hidden');
      if ($('hallSeatText')) {
        $('hallSeatText').textContent = `你已坐在牌桌 #${tableNoOf(tableState.roomId)} 的 ${
          Number(tableState.you) + 1
        } 号位`;
      }
    } else {
      banner.classList.add('hidden');
    }
  }
  initHall3D();
  const wrap = $('hall3dWrap');
  const use3d = !hall3dFailed;
  wrap?.classList.toggle('hidden', !use3d);
  grid.classList.toggle('hidden', use3d);
  if (use3d) {
    if (hall3d) {
      hall3d.update(tables, tableState);
      if (inHall) hall3d.setActive(true);
    }
    return;
  }
  grid.innerHTML = '';
  if (!tables.length) {
    grid.innerHTML = '<div class="hall-empty">正在连接大厅牌桌…</div>';
    return;
  }
  for (const t of tables) {
    const card = document.createElement('div');
    card.className = 'hall-table' + (t.phase !== 'lobby' ? ' busy' : '');
    const phaseText =
      t.phase === 'lobby'
        ? t.players.length >= 3
          ? '已满 · 等待就绪'
          : `等待入座 ${t.players.length}/3`
        : t.phase === 'ended'
          ? '本局结算中'
          : '对局进行中';
    const head = document.createElement('div');
    head.className = 'hall-table-head';
    head.innerHTML = `<b>牌桌 #${t.tableNo}</b><span class="hall-phase ${t.phase === 'lobby' ? '' : 'busy'}">${phaseText}</span>`;
    card.append(head);
    const seats = document.createElement('div');
    seats.className = 'hall-seats';
    for (let s = 0; s < 3; s++) {
      const p = t.players.find((x) => x.seat === s);
      const seatEl = document.createElement('button');
      seatEl.type = 'button';
      seatEl.className = 'hall-seat' + (p ? ' occupied' : ' empty') + (p && p.ready ? ' is-ready' : '');
      if (p) {
        const av = avatarById(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR));
        seatEl.innerHTML = `
          <span class="chair-avatar">${avatarImgTag(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR))}</span>
          <span class="chair-info">
            <b>${esc(p.name)}</b>
            <small>Lv.${p.level || 1}${p.isBot ? ' · 电脑' : ''}</small>
          </span>
          ${p.ready ? '<span class="chair-ready">已就绪</span>' : ''}
        `;
        seatEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (tableState && tableState.phase === 'lobby' && tableState.roomId === t.id) {
            if (p.seat === tableState.you) {
              tablePanelMinimized = false;
              renderTablePanel();
              $('tablePanel')?.classList.remove('hidden');
            } else {
              openPlayerMenu(p.seat);
            }
          } else if (profile && p.userId && p.userId === profile.id) {
            tablePanelMinimized = false;
            $('tablePanel')?.classList.remove('hidden');
          } else {
            toast(`${p.name} 已入座${p.ready ? ' · 已就绪' : ''}`);
          }
        });
      } else {
        seatEl.innerHTML = `
          <span class="chair-avatar empty-avatar">＋</span>
          <span class="chair-info"><b>空位</b><small>${t.phase === 'lobby' ? '点击入座' : '暂不可入座'}</small></span>
        `;
        seatEl.disabled = t.phase !== 'lobby';
        seatEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!profile) {
            openAuth();
            showAuthMsg('请先登录后入座');
            return;
          }
          if (t.phase !== 'lobby') {
            toast('这张牌桌正在对局中');
            return;
          }
          sitAt(t.id, s);
        });
      }
      seats.append(seatEl);
    }
    card.append(seats);
    card.addEventListener('click', () => {
      if (tableState && tableState.phase === 'lobby' && tableState.roomId === t.id) {
        tablePanelMinimized = false;
        renderTablePanel();
        $('tablePanel')?.classList.remove('hidden');
      }
    });
    grid.append(card);
  }
}

function sitAt(tableId, seat) {
  if (!profile) {
    openAuth();
    showAuthMsg('请先登录后入座');
    return;
  }
  enterImmersiveLandscape();
  audio.unlock();
  voice.warmup();
  inHall = true;
  tablePanelMinimized = false;
  send({ t: 'sit', tableId, seat });
}

function renderTablePanel() {
  const panel = $('tablePanel');
  if (!panel) return;
  const ts = tableState;
  if (!ts || ts.phase !== 'lobby') {
    panel.classList.add('hidden');
    return;
  }
  const me = ts.players.find((p) => p.seat === ts.you);
  if (!me) {
    panel.classList.add('hidden');
    return;
  }
  const humans = ts.players.filter((p) => !p.isBot);
  const readyCount = ts.players.filter((p) => p.ready || p.isBot).length;
  if ($('tpTitle')) $('tpTitle').textContent = `牌桌 #${tableNoOf(ts.roomId)}`;
  if ($('tpStatus')) $('tpStatus').textContent = `等待阶段 · 已就绪 ${readyCount}/3`;
  const seatsEl = $('tpSeats');
  if (seatsEl) {
    seatsEl.innerHTML = '';
    for (let s = 0; s < 3; s++) {
      const p = ts.players.find((x) => x.seat === s);
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'tp-seat' + (p ? ' occupied' : ' empty') + (p && p.seat === ts.you ? ' me' : '') + (p && p.ready ? ' is-ready' : '');
      box.dataset.seat = p ? String(p.seat) : '';
      if (p) {
        const av = avatarById(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR));
        const tags = [];
        if (p.seat === ts.you) tags.push('<span class="tp-tag me">我</span>');
        if (p.isBot) tags.push('<span class="tp-tag bot">电脑</span>');
        if (!p.ready && !p.isBot) tags.push('<span class="tp-tag waiting">未就绪</span>');
        if (talkingSeats.has(p.seat)) tags.push('<span class="tp-tag talking">🎙 说话中</span>');
        box.innerHTML = `
          <span class="tp-avatar">${avatarImgTag(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR))}</span>
          <b class="tp-name">${esc(p.name)}</b>
          <small class="tp-level">Lv.${p.level || 1}</small>
          <span class="tp-tags">${tags.join('')}</span>
          ${p.seat !== ts.you ? '<span class="tp-click-tip">点击互动</span>' : ''}
          ${p.ready ? '<span class="seat-ready-overlay">已就绪</span>' : ''}
        `;
        if (p.seat !== ts.you) {
          box.addEventListener('click', (e) => {
            e.stopPropagation();
            openPlayerMenu(p.seat);
          });
        }
      } else {
        box.classList.add('clickable');
        box.innerHTML = `
          <span class="tp-avatar empty-avatar">＋</span>
          <b class="tp-name">空位</b>
          <small class="tp-level">点击换座</small>
        `;
        box.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!tableState || tableState.phase !== 'lobby') return;
          send({ t: 'sit', tableId: tableState.roomId, seat: s });
          haptics.tap();
        });
      }
      seatsEl.append(box);
    }
  }
  if ($('tpReadyInfo')) {
    $('tpReadyInfo').textContent =
      humans.length >= 3
        ? `已有 ${humans.length} 位玩家，全部点击「准备就绪」后自动开局`
        : humans.length === 2
          ? '当前 2 位玩家：全部准备后仍缺 1 人；可申请直接补充人机并开局，需双方同意'
          : '先点击「准备就绪」，再点「直接补充人机并开局」，即可进入人机对局';
  }
  const readyBtn = $('btnLobbyReady');
  if (readyBtn) {
    readyBtn.textContent = me.ready ? '取消就绪' : '准备就绪';
    readyBtn.classList.toggle('primary', !me.ready);
    readyBtn.classList.toggle('ghost', me.ready);
  }
  const reqBtn = $('btnLobbyRequestBot');
  const botBox = $('tpBotBox');
  const req = ts.botRequest;
  const allReady = humans.length > 0 && humans.every((p) => p.ready);
  if (botBox) {
    botBox.innerHTML = '';
    botBox.classList.add('hidden');
  }
  if (reqBtn) {
    reqBtn.classList.remove('hidden');
    reqBtn.disabled = false;
    if (humans.length >= 3 || ts.players.length >= 3) {
      reqBtn.disabled = true;
      reqBtn.textContent = '已满 3 人 · 全部准备即可开局';
    } else if (!allReady) {
      reqBtn.disabled = true;
      reqBtn.textContent = '全部准备后可补充人机';
    } else if (req) {
      const requester = ts.players.find((p) => p.seat === req.requesterSeat);
      if (req.requesterSeat === ts.you) {
        reqBtn.disabled = true;
        reqBtn.textContent = `已申请直接补充人机并开局 · 等待 ${humans.filter((p) => p.seat !== ts.you).map((p) => p.name).join('、') || '对方'} 同意…`;
      } else {
        reqBtn.classList.add('hidden');
        if (botBox) {
          botBox.classList.remove('hidden');
          botBox.innerHTML = `<span>${esc(requester ? requester.name : '对方')} 申请直接补充人机并开局，是否同意？</span>
            <div class="tp-vote-actions">
              <button type="button" class="btn tiny primary" id="btnVoteBotYes">同意</button>
              <button type="button" class="btn tiny ghost" id="btnVoteBotNo">拒绝</button>
            </div>`;
          $('btnVoteBotYes')?.addEventListener('click', () => send({ t: 'voteBot', approve: true }));
          $('btnVoteBotNo')?.addEventListener('click', () => send({ t: 'voteBot', approve: false }));
        }
      }
    } else {
      reqBtn.textContent = '直接补充人机并开局';
    }
  }
  updateTalkUI();
}

/* ---------- 玩家互动：赠送撒币 / 动作 ---------- */
const PLAYER_ACTIONS = [
  { id: 'naogua', label: '脑瓜崩', emoji: '💥' },
  { id: 'qiannian', label: '千年杀', emoji: '🗡️' },
  { id: 'dabidao', label: '大比兜', emoji: '🖐️' },
  { id: 'baiyan', label: '白眼', emoji: '🙄' },
  { id: 'pai', label: '拍了拍', emoji: '👉' }
];
let actionFloatTimer = null;

function currentInteractionContext() {
  if (state) return state;
  if (tableState) return tableState;
  const gs = gz?.getState?.().tableState;
  if (gs && gs.you != null) {
    const mySeat = gs.players?.find((p) => p.index === gs.you)?.seat ?? gs.you;
    return { ...gs, you: mySeat, players: (gs.players || []).map((p) => ({ ...p })) };
  }
  const ex = extra?.getState?.();
  if (ex && ex.key === 'sh' && ex.view === 'game' && ex.tableState && ex.tableState.you != null) return ex.tableState;
  const cs = checkers?.getState?.().tableState;
  if (cs && cs.you != null) return cs;
  const ds = doushou?.getState?.().tableState;
  if (ds && ds.you != null) return ds;
  const bl = billiards?.getState?.().tableState;
  if (bl && bl.you != null) return bl;
  return null;
}

function myCurrentSeat() {
  const ctx = currentInteractionContext();
  return ctx ? ctx.you : null;
}

function closePlayerMenu() {
  $('playerMenu')?.classList.add('hidden');
}

function openPlayerMenu(seat) {
  const ctx = currentInteractionContext();
  if (!ctx) return;
  const target = ctx.players.find((p) => p.seat === seat);
  if (!target || seat === ctx.you) return;
  const menu = $('playerMenu');
  const card = $('playerMenuCard');
  if (!menu || !card) return;
  const av = avatarById(target.avatar || (target.isBot ? 'bot' : DEFAULT_AVATAR));
  card.innerHTML = `
    <div class="pm-head">
      <span class="pm-avatar">${avatarImgTag(target.avatar || (target.isBot ? 'bot' : DEFAULT_AVATAR))}</span>
      <div class="pm-title">
        <b>${esc(target.name)}</b>
        <small>Lv.${target.level || 1} · ${target.isBot ? '电脑' : '玩家'}</small>
      </div>
      <button type="button" class="voice-close" id="pmClose" aria-label="关闭">×</button>
    </div>
    <div id="pmMain" class="pm-main">
      <button type="button" class="btn ghost" data-pm="gift" ${target.isBot || !target.isUser ? 'disabled' : ''}>🎁 赠送礼物</button>
      <button type="button" class="btn ghost" data-pm="action">🎬 动作</button>
      ${target.isBot || !target.isUser ? '<div class="pm-tip">电脑/未登录玩家不支持赠送撒币</div>' : ''}
    </div>
    <div id="pmGift" class="pm-sub hidden">
      <button type="button" class="btn tiny ghost pm-back" data-pm-back>← 返回</button>
      <div class="pm-label">选择赠送撒币数量</div>
      <div class="pm-chips">
        ${[100, 500, 1000, 5200].map((n) => `<button type="button" class="pm-chip" data-amt="${n}">${n}</button>`).join('')}
      </div>
      <div class="pm-custom">
        <input id="pmAmount" type="number" min="1" step="1" placeholder="自定义撒币数量">
        <button type="button" class="btn tiny primary" id="pmSendGift">送出</button>
      </div>
      <div class="pm-tip">提交成功后撒币立即加到对方账号，并通知对方；当前余额 ${
        profile ? profile.coins : 0
      } 撒币</div>
    </div>
    <div id="pmAction" class="pm-sub hidden">
      <button type="button" class="btn tiny ghost pm-back" data-pm-back>← 返回</button>
      <div class="pm-label">选择动作</div>
      <div class="pm-actions">
        ${PLAYER_ACTIONS.map(
          (a) => `<button type="button" class="pm-action" data-action="${a.id}"><span>${a.emoji}</span>${a.label}</button>`
        ).join('')}
      </div>
    </div>
  `;
  menu.classList.remove('hidden');
  $('pmClose')?.addEventListener('click', closePlayerMenu);
  card.querySelectorAll('[data-pm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const which = btn.dataset.pm;
      $('pmMain')?.classList.add('hidden');
      if (which === 'gift') $('pmGift')?.classList.remove('hidden');
      if (which === 'action') $('pmAction')?.classList.remove('hidden');
    });
  });
  card.querySelectorAll('[data-pm-back]').forEach((btn) =>
    btn.addEventListener('click', () => {
      $('pmGift')?.classList.add('hidden');
      $('pmAction')?.classList.add('hidden');
      $('pmMain')?.classList.remove('hidden');
    })
  );
  card.querySelectorAll('.pm-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('pmAmount');
      if (input) input.value = btn.dataset.amt || '';
      btn.parentElement?.querySelectorAll('.pm-chip').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  const sendGift = () => {
    const amount = Math.floor(Number($('pmAmount')?.value || 0));
    if (!Number.isFinite(amount) || amount <= 0) {
      toast('请输入要赠送的撒币数量');
      return;
    }
    send({ t: 'gift', seat: target.seat, amount });
    closePlayerMenu();
  };
  $('pmSendGift')?.addEventListener('click', sendGift);
  $('pmAmount')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendGift();
  });
  card.querySelectorAll('.pm-action').forEach((btn) => {
    btn.addEventListener('click', () => {
      send({ t: 'action', seat: target.seat, action: btn.dataset.action });
      closePlayerMenu();
    });
  });
}

function visiblePlayerAnchor(seat) {
  const mine = myCurrentSeat();
  if (seat === mine) {
    const el = document.querySelector('#meAvatar, .me .avatar');
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 8 && r.height > 8) return el;
    }
  }
  for (const el of document.querySelectorAll(`[data-seat="${seat}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 8 && r.height > 8) return el;
  }
  return null;
}

function ensureActionFxLayer() {
  let layer = document.getElementById('actionFxLayer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'actionFxLayer';
    layer.className = 'action-fx-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  return layer;
}

const ACTION_FX_TEXT = { naogua: '脑瓜崩', qiannian: '千年杀', dabidao: '大比兜', baiyan: '白眼', pai: '拍了拍' };

// 动作特效：出手者前冲 + emoji 飞行轨迹 + 命中爆点冲击圈（对电脑和真人都生效）
function playActionDomFx(msg) {
  const layer = ensureActionFxLayer();
  const actionId = msg.actionId || 'pai';
  const emoji = msg.emoji || '✨';
  const targetEl = visiblePlayerAnchor(msg.toSeat);
  const originEl = visiblePlayerAnchor(msg.fromSeat);
  const tr = targetEl ? targetEl.getBoundingClientRect() : null;
  const or = originEl ? originEl.getBoundingClientRect() : null;
  const tx = tr ? tr.left + tr.width / 2 : window.innerWidth / 2;
  const ty = tr ? tr.top + tr.height / 2 : window.innerHeight * 0.36;
  const ox = or ? or.left + or.width / 2 : window.innerWidth / 2;
  const oy = or ? or.top + or.height / 2 : window.innerHeight * 0.84;
  if (originEl) {
    originEl.classList.remove('action-throw');
    void originEl.offsetWidth;
    originEl.classList.add('action-throw');
    setTimeout(() => originEl.classList.remove('action-throw'), 540);
  }
  const fly = document.createElement('div');
  fly.className = `action-fx fx-${actionId}`;
  fly.textContent = emoji;
  fly.style.left = `${ox}px`;
  fly.style.top = `${oy}px`;
  layer.append(fly);
  const dx = tx - ox;
  const dy = ty - oy;
  let anims;
  if (actionId === 'pai') {
    anims = [
      { transform: 'translate(-50%,-50%) scale(0.6) rotate(-12deg)', opacity: 0.6 },
      { transform: `translate(calc(-50% + ${dx * 0.55}px), calc(-50% + ${dy * 0.55 - 26}px)) scale(1.1) rotate(6deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx * 0.8}px), calc(-50% + ${dy * 0.8 - 8}px)) scale(0.95) rotate(-5deg)`, opacity: 0.95, offset: 0.68 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.35) rotate(8deg)`, opacity: 0 }
    ];
  } else if (actionId === 'baiyan') {
    anims = [
      { transform: 'translate(-50%,-50%) scale(0.6) rotate(-10deg)', opacity: 0.5 },
      { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.55 - 36}px)) scale(1.15) rotate(15deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy - 20}px)) scale(1.5) rotate(-6deg)`, opacity: 0 }
    ];
  } else {
    anims = [
      { transform: 'translate(-50%,-50%) scale(0.45) rotate(-28deg)', opacity: 0.4 },
      { transform: `translate(calc(-50% + ${dx * 0.22}px), calc(-50% + ${dy * 0.22 - 30}px)) scale(1.25) rotate(16deg)`, opacity: 1, offset: 0.3 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.85) rotate(0deg)`, opacity: 0.2 }
    ];
  }
  const flyDur = actionId === 'baiyan' ? 760 : actionId === 'pai' ? 620 : 520;
  let removed = false;
  const dropFly = () => { if (!removed) { removed = true; fly.remove(); } };
  try {
    const anim = fly.animate(anims, { duration: flyDur, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'forwards' });
    anim.onfinish = dropFly;
  } catch {}
  setTimeout(dropFly, flyDur + 120);
  setTimeout(() => {
    if (!layer.isConnected) return;
    const burst = document.createElement('div');
    burst.className = `action-burst fx-${actionId}`;
    burst.style.left = `${tx}px`;
    burst.style.top = `${ty}px`;
    burst.innerHTML = `<span class="ab-ring"></span><b class="ab-emoji">${emoji}</b><span class="ab-label">${esc(ACTION_FX_TEXT[actionId] || msg.label || '动作')}</span>`;
    layer.append(burst);
    try {
      const anim = burst.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.35)', opacity: 0.2 },
          { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.45 },
          { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0 }
        ],
        { duration: 820, easing: 'cubic-bezier(.2,.9,.3,1)' }
      );
      anim.onfinish = () => burst.remove();
    } catch {}
    setTimeout(() => burst.remove(), 900);
  }, Math.max(0, flyDur - 140));
}

function flashAction(seat, msg) {
  audio.playSfx(msg.actionId || 'pai');
  document.querySelectorAll(`[data-seat="${seat}"]`).forEach((el) => {
    el.classList.remove('action-hit');
    void el.offsetWidth;
    el.classList.add('action-hit');
    setTimeout(() => el.classList.remove('action-hit'), 900);
  });
  const float = $('actionFloat');
  if (float) {
    float.innerHTML = `<b>${msg.emoji || '👉'} ${esc(msg.label || '动作')}</b><span>${esc(msg.fromName)} → ${esc(
      msg.toName
    )}</span>`;
    float.classList.remove('hidden');
    float.classList.add('show');
    clearTimeout(actionFloatTimer);
    actionFloatTimer = setTimeout(() => {
      float.classList.remove('show');
      setTimeout(() => float.classList.add('hidden'), 250);
    }, 1600);
  }
  // 3D 人物动作：出手者挥臂 + 目标后仰/抖动 + 头顶 emoji 特效
  try {
    scene3d?.playAction?.(msg.fromSeat, msg.toSeat, msg.actionId || 'pai', msg.emoji || '✨');
  } catch {}
  playActionDomFx(msg);
  haptics.tap();
}

function handleActionEvent(msg) {
  const mine = myCurrentSeat();
  const suffix = msg.toSeat === mine ? '（你）' : '';
  toast(`${msg.fromName} 对 ${msg.toName}${suffix} 使出了 ${msg.emoji || ''}${msg.label}`, 3200);
  flashAction(msg.toSeat, msg);
  if (tableState && tableState.phase === 'lobby') renderTablePanel();
}

function handleGiftEvent(msg) {
  const mine = myCurrentSeat();
  if (profile) {
    if (msg.fromSeat === mine && Number.isFinite(msg.fromCoins)) profile.coins = msg.fromCoins;
    if (msg.toSeat === mine && Number.isFinite(msg.toCoins)) profile.coins = msg.toCoins;
  }
  renderProfileUI();
  if (msg.toSeat === mine) {
    toast(`🎁 ${msg.fromName} 赠送给你的 ${msg.amount} 撒币已到账！`, 4200);
  } else if (msg.fromSeat === mine) {
    toast(`🎁 已赠送给 ${msg.toName} ${msg.amount} 撒币`, 3600);
  } else {
    toast(`🎁 ${msg.fromName} 赠送给 ${msg.toName} ${msg.amount} 撒币`, 3600);
  }
  document.querySelectorAll(`[data-seat="${msg.toSeat}"]`).forEach((el) => {
    el.classList.remove('gift-hit');
    void el.offsetWidth;
    el.classList.add('gift-hit');
    setTimeout(() => el.classList.remove('gift-hit'), 900);
  });
  if (tableState) renderTablePanel();
  if (state) render();
  renderHall();
}

function onTableState(msg) {
  saveDdzResume(msg);
  state = null;
  tableState = msg;
  inHall = true;
  talkingSeats = new Set(
    [...talkingSeats].filter((seat) => {
      const p = (msg.players || []).find((x) => x.seat === seat);
      return p && p.connected !== false;
    })
  );
  lobbyEl.classList.remove('hidden');
  gameEl.classList.add('hidden');
  document.body.classList.add('in-hall');
  document.body.classList.remove('in-senior', 'in-checkers', 'in-gongzhu', 'in-doushou', 'in-billiards', 'in-feixing');
  inSenior = false;
  inCheckers = false;
  inGongzhu = false;
  inDoushou = false;
  inBilliards = false;
  inFeixing = false;
  fx?.close?.();
  fxHall3d?.setActive(false);
  checkers?.close();
  gz?.close?.();
  doushou?.close?.();
  billiards?.close?.();
  chkHall3d?.setActive(false);
  gzHall3d?.setActive(false);
  dsHall3d?.setActive(false);
  blHall3d?.setActive(false);
  fxHall3d?.setActive(false);
  $('seniorHome')?.classList.add('hidden');
  $('checkersRoom')?.classList.add('hidden');
  $('gongzhuRoom')?.classList.add('hidden');
  $('doushouRoom')?.classList.add('hidden');
  $('billiardsRoom')?.classList.add('hidden');
  $('feixingRoom')?.classList.add('hidden');
  document.querySelector('#lobby .lobby-card')?.classList.remove('hidden');
  $('lobbyHome')?.classList.add('hidden');
  $('hallPanel')?.classList.remove('hidden');
  $('modal')?.classList.add('hidden');
  closePlayerMenu();
  initHall3D();
  hall3d?.setActive(true);
  rtc.configure(msg);
  audio.setScene('lobby');
  audio.setTension(0);
  const meP = (msg.players || []).find((p) => p.seat === msg.you);
  if (meP && profile) {
    if (meP.level) profile.level = meP.level;
    if (Number.isFinite(meP.coins)) profile.coins = meP.coins;
    if (meP.character) profile.character = meP.character;
    if (meP.avatar) profile.avatar = meP.avatar;
  }
  renderProfileUI();
  renderHall();
  renderTablePanel();
  // 其他人进入/离开牌桌只会更新数据；只有玩家主动操作才重新弹出牌桌面板
  if (!tablePanelMinimized) $('tablePanel')?.classList.remove('hidden');
  else $('tablePanel')?.classList.add('hidden');
  orientationGate?.update();
}

/* ---------- 状态与音效 ---------- */
let shakeTimer = null;
function shakeScreen(hard = false) {
  if (prefs.reduce) return;
  const body = document.body;
  body.classList.remove('screen-shake', 'screen-shake-hard');
  void body.offsetWidth;
  body.classList.add(hard ? 'screen-shake-hard' : 'screen-shake');
  clearTimeout(shakeTimer);
  shakeTimer = setTimeout(() => {
    body.classList.remove('screen-shake', 'screen-shake-hard');
  }, hard ? 800 : 560);
}

function onState(msg) {
  if (msg.phase === 'lobby') {
    onTableState(msg);
    return;
  }
  saveDdzResume(msg);
  const prev = state;
  const prevPhase = prev ? prev.phase : null;
  const first = !prev;
  talkingSeats = new Set(
    [...talkingSeats].filter((seat) => {
      const p = (msg.players || []).find((x) => x.seat === seat);
      return p && p.connected !== false;
    })
  );
  const charOf = (seat) =>
    (msg.players || []).find((p) => p.seat === seat)?.character || DEFAULT_CHARACTER;

  const handSig = (msg.myHand || []).join(',');
  if (msg.phase === 'bid' && lastHandSig !== null && handSig !== lastHandSig) {
    // 重新发牌/新一局清掉上一局残留的选牌
    selected.clear();
  }
  if (msg.phase === 'bid' && (first || (lastHandSig !== null && handSig !== lastHandSig))) {
    dealAnimNeeded = true;
    audio.playSfx('deal');
  }
  lastHandSig = handSig;

  const playSig = msg.lastPlay ? `${msg.lastPlay.seat}:${msg.lastPlay.cards.join(',')}` : '';
  if (playSig && playSig !== lastPlaySig) {
    const type = msg.lastPlay.type;
    const actorSeat = msg.lastPlay.seat;
    // 保留出牌/不要的语音播报（电脑也播）；电脑的地主开场、闲聊、快捷语音等“废话”一律不播
    audio.playSfx('play', type);
    const actorChar = charOf(actorSeat);
    if (type === 'bomb' || type === 'rocket') voice.playLine(actorChar, type);
    else voice.playLine(actorChar, `type_${type}`);
    if (scene3d) scene3d.pulse(type);
  }
  lastPlaySig = playSig;

  if (msg.landlord != null && (!prev || prev.landlord == null)) {
    // 地主产生只做画面提示，不自动播报“地主已产生/开始出牌”，避免每局重复吵人
    if (scene3d) scene3d.pulse('bid');
  }

  const passSeats = [];
  (msg.trick || []).forEach((t, seat) => {
    if (t && t.pass) passSeats.push(seat);
  });
  const newPassSeat = passSeats.find((seat) => !lastPassSeats.has(seat));
  if (passSeats.length > lastPassSeats.size && newPassSeat !== undefined) {
    audio.playSfx('pass');
    // 出牌 / 不要 是牌局核心语音：电脑与真人都保留
    voice.playLine(charOf(newPassSeat), 'pass');
  }
  lastPassSeats = new Set(passSeats);

  const bidCount = msg.players.filter((p) => p.bid != null).length;
  if (msg.phase === 'bid' && bidCount > lastBidCount) audio.playSfx('bid');
  lastBidCount = bidCount;

  if (msg.multiplier > lastMultiplier && lastMultiplier > 0 && msg.phase !== 'ended') {
    audio.playSfx('bomb');
    haptics.bomb();
    shakeScreen(true);
    if (scene3d) scene3d.pulse('bomb');
  }
  lastMultiplier = msg.multiplier || 0;

  if (
    (msg.phase === 'bid' || msg.phase === 'play') &&
    msg.turn === msg.you &&
    lastTurn !== msg.you
  ) {
    audio.playSfx('turn');
  }
  lastTurn = msg.turn;

  if (msg.phase === 'ended' && prevPhase !== 'ended' && msg.result) {
    const won =
      (msg.result.landlordWon && msg.you === msg.result.landlordSeat) ||
      (!msg.result.landlordWon && msg.you !== msg.result.landlordSeat);
    audio.playSfx(won ? 'win' : 'lose');
    if (won) {
      haptics.win();
      if (msg.result.spring) {
        audio.playSfx('spring');
        shakeScreen(true);
      }
      if (scene3d) scene3d.pulse('win');
    } else {
      haptics.lose();
    }
    // 结算只保留胜负音效/动画，不自动播报承让/再来一局等闲聊语音
  }
  lastPhase = msg.phase;

  // 牌局张力：叫分渐强，残局/高倍数最紧张
  if (msg.phase === 'bid') {
    audio.setTension(0.35);
  } else if (msg.phase === 'play') {
    const minCards = Math.min(...msg.players.map((p) => p.handCount || 17));
    audio.setTension(
      Math.min(1, 0.35 + (minCards <= 5 ? 0.35 : 0) + (msg.multiplier >= 2 ? 0.18 : 0))
    );
  } else if (msg.phase === 'ended') {
    audio.setTension(0.2);
  }

  state = msg;
  window.__ddzState = msg;
  rtc.configure(msg);
  audio.setScene('game');

  const meP = (msg.players || []).find((p) => p.seat === msg.you);
  if (meP) {
    if (profile) {
      if (meP.level) profile.level = meP.level;
      if (Number.isFinite(meP.coins)) profile.coins = meP.coins;
      if (meP.character) profile.character = meP.character;
      if (meP.avatar) profile.avatar = meP.avatar;
    } else {
      if (meP.level) guestProfile.level = meP.level;
      if (Number.isFinite(meP.coins)) guestProfile.coins = meP.coins;
      if (meP.character) guestProfile.character = meP.character;
    }
    renderProfileUI();
  }

  if (msg.phase === 'bid' && prevPhase === 'ended') {
    selected.clear();
    lastReward = null;
  }
  const handSet = new Set(msg.myHand || []);
  for (const id of [...selected]) if (!handSet.has(id)) selected.delete(id);

  setMatchStatus(false);
  showGame();

  // 先激活 3D，再渲染 DOM，避免先看到 2D 再突然切成 3D
  const active3D = activateScene3D();
  render();
  if (!active3D) initScene3D();

  if (msg.phase === 'ended' && msg.result) showResult();
  else $('modal').classList.add('hidden');
}

/* ---------- 渲染 ---------- */
function activateScene3D() {
  if (!scene3d) return false;
  if (scene3d.isDdz3D) {
    gameEl.classList.add('ddz-3d-on');
    gameEl.classList.remove('three-d');
    scene3d.canvas?.classList.remove('hidden');
    scene3d.resize();
    if (state) scene3d.setState(state, selected);
    return true;
  }
  const canvas = $('scene3d');
  if (!canvas) return false;

  if (!gameEl.classList.contains('three-d')) {
    gameEl.classList.add('three-d');
    canvas.classList.remove('hidden');
  }
  scene3d.resize();
  if (state) {
    scene3d.setState(state, selected);
    renderStatus3D(state);
  }
  return true;
}

function postDdzUnity(obj) {
  const raw = JSON.stringify(obj);
  if (ddzUnityReady && ddzUnityFrame) {
    try {
      ddzUnityFrame.contentWindow?.postMessage({ source: 'ddzPage', data: raw }, '*');
    } catch {}
    return;
  }
  ddzUnityQueue.push(raw);
  if (ddzUnityQueue.length > 60) ddzUnityQueue.shift();
}

function createDdzUnityAdapter() {
  return {
    isUnity: true,
    setTheme(id) {
      ddzUnityTheme = id === 'cyber' || id === 'casino' ? id : 'jiangnan';
      postDdzUnity({ type: 'ddzTheme', id: ddzUnityTheme });
    },
    setColorblind() {},
    setReducedMotion() {},
    setHandBoost(value) {
      const next = Math.max(0.85, Math.min(1.35, Number(value) || 1));
      if (Math.abs(next - ddzUnityHandBoost) < 0.001) return;
      ddzUnityHandBoost = next;
      if (state) postDdzUnity({ type: 'ddzState', phase: state.phase, hand: state.myHand || [], selected: [...selected], prefs: { handBoost: ddzUnityHandBoost } });
    },
    setNight() {},
    pulse(kind) {
      postDdzUnity({ type: 'ddzPulse', kind: String(kind || '') });
    },
    resize() {},
    setState(s, sel) {
      if (!s) return;
      postDdzUnity({ type: 'ddzState', phase: s.phase, hand: s.myHand || [], selected: [...(sel || selected)], prefs: { handBoost: ddzUnityHandBoost } });
    },
    setSelected(sel) {
      postDdzUnity({ type: 'ddzSelected', selected: [...(sel || [])] });
    }
  };
}

function fallbackDdzUnity(reason) {
  if (ddzUnityFailed) return;
  ddzUnityFailed = true;
  clearTimeout(ddzUnityTimer);
  console.warn('Unity 斗地主加载失败，回退 Three.js 3D 牌桌', reason || '');
  try {
    ddzUnityFrame?.remove();
  } catch {}
  ddzUnityFrame = null;
  ddzUnityReady = false;
  ddzUnityQueue.length = 0;
  gameEl?.classList.remove('ddz-unity-on');
  if (scene3d && scene3d.isUnity) {
    scene3d = null;
    window.__ddzScene = null;
  }
  scene3dPromise = null;
  gameEl?.classList.remove('three-d');
  if (window.WebGLRenderingContext) initThreeScene3D(false);
}

function initUnityDdz() {
  const tableEl = $('table');
  if (!tableEl) {
    ddzUnityFailed = true;
    scene3dPromise = null;
    return null;
  }
  const f = document.createElement('iframe');
  f.className = 'ddz-unity-frame';
  f.title = 'Unity 斗地主 3D 牌桌';
  f.src = 'unity/index.html?v=101';
  f.setAttribute('allow', 'autoplay');
  tableEl.insertBefore(f, tableEl.firstChild);
  ddzUnityFrame = f;
  ddzUnityReady = false;
  ddzUnityQueue.length = 0;
  gameEl.classList.add('ddz-unity-on');
  clearTimeout(ddzUnityTimer);
  ddzUnityTimer = setTimeout(() => {
    if (!ddzUnityReady) fallbackDdzUnity('timeout');
  }, 45000);
  const adapter = createDdzUnityAdapter();
  scene3d = adapter;
  window.__ddzScene = adapter;
  applyPrefs();
  if (state && !gameEl.classList.contains('hidden')) activateScene3D();
  return adapter;
}

function onDdzUnityMessage(raw, source) {
  if (ddzUnityFrame && source && source !== ddzUnityFrame.contentWindow) return;
  let msg;
  try {
    msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;
  if (msg.type === 'error') {
    if (scene3d && scene3d.isUnity) fallbackDdzUnity(msg.message || 'unity error');
    return;
  }
  if (msg.type === 'loaded') {
    if (!ddzUnityFrame) return;
    ddzUnityReady = true;
    clearTimeout(ddzUnityTimer);
    const queue = ddzUnityQueue.splice(0);
    for (const data of queue) {
      try {
        ddzUnityFrame.contentWindow?.postMessage({ source: 'ddzPage', data }, '*');
      } catch {}
    }
    if (state && scene3d && scene3d.isUnity) scene3d.setState(state, selected);
    return;
  }
  if (!scene3d || !scene3d.isUnity) return;
  if (msg.type === 'ddzCard') {
    const id = Number(msg.id);
    if (Number.isFinite(id)) setCardSelected(id, !!msg.on);
  } else if (msg.type === 'ddzCardDouble') {
    const id = Number(msg.id);
    if (Number.isFinite(id)) smartPlayFromCard(id);
  } else if (msg.type === 'ddzSwipe') {
    swipePlay();
  } else if (msg.type === 'ddzDragEnd') {
    autoComboSelectAfterDrag();
  }
}

function fallbackDdz3d(reason) {
  if (!scene3d || !scene3d.isDdz3D) {
    gameEl?.classList.remove('ddz-3d-on');
    return;
  }
  console.warn('斗地主 3D 人物场景不可用，回退静态人物立绘', reason || '');
  try { scene3d.dispose?.(); } catch {}
  scene3d = null;
  window.__ddzScene = null;
  scene3dPromise = null;
  gameEl?.classList.remove('ddz-3d-on', 'three-d');
}

function initDdz3dScene() {
  if (scene3d && scene3d.isDdz3D) return scene3dPromise;
  if (scene3dPromise) return scene3dPromise;
  if (!window.WebGLRenderingContext) return null;
  const canvas = $('ddzScene');
  if (!canvas) return null;
  scene3dPromise = import('./ddz3d.js?v=121')
    .then(({ DdzScene3D }) => {
      const instance = new DdzScene3D(canvas, {
        onFail: (reason) => fallbackDdz3d(reason)
      });
      scene3d = instance;
      window.__ddzScene = instance;
      gameEl.classList.add('ddz-3d-on');
      gameEl.classList.remove('three-d');
      canvas.classList.remove('hidden');
      applyPrefs();
      if (state && !gameEl.classList.contains('hidden')) activateScene3D();
      return instance;
    })
    .catch((err) => {
      console.warn('斗地主 3D 场景加载失败，使用静态人物立绘', err);
      scene3d = null;
      window.__ddzScene = null;
      scene3dPromise = null;
      gameEl?.classList.remove('ddz-3d-on');
      return null;
    });
  return scene3dPromise;
}

function initScene3D(preload = false) {
  if (!DDZ_USE_UNITY) {
    if (preload) return null;
    return initDdz3dScene();
  }
  if (scene3d) {
    if (!preload) activateScene3D();
    return scene3dPromise;
  }
  if (scene3dPromise) return scene3dPromise;
  if (DDZ_USE_UNITY && !ddzUnityFailed) {
    if (preload) return null;
    const adapter = initUnityDdz();
    scene3dPromise = adapter ? Promise.resolve(adapter) : null;
    return scene3dPromise;
  }
  return initThreeScene3D(preload);
}

function initThreeScene3D(preload = false) {
  if (scene3d) {
    if (!preload) activateScene3D();
    return scene3dPromise;
  }
  if (scene3dPromise) return scene3dPromise;
  if (!window.WebGLRenderingContext) return null;

  scene3dPromise = import('./scene3d.js?v=101')
    .then(({ Scene3D }) => {
      const canvas = $('scene3d');
      if (!canvas) throw new Error('缺少 3D canvas');
      const instance = new Scene3D(canvas, {
        onCardState: (id, on) => setCardSelected(id, on),
        onCardDouble: (id) => smartPlayFromCard(id),
        onSwipeUp: () => swipePlay(),
        onDragEnd: () => autoComboSelectAfterDrag(),
        onFail: () => {
          // WebGL 上下文丢失时回退到 2D 牌桌，保证还能继续打
          scene3d = null;
          window.__ddzScene = null;
          gameEl.classList.remove('three-d');
          canvas.classList.add('hidden');
          if (state) render();
        }
      });
      scene3d = instance;
      window.__ddzScene = instance;
      applyPrefs();
      // 预加载时只建好场景，等真正开局再显示；若加载期间已经开局则立即激活
      if (state && !gameEl.classList.contains('hidden')) activateScene3D();
    })
    .catch((err) => {
      console.warn('3D 牌桌初始化失败，继续使用 2D 牌桌', err);
    });
  return scene3dPromise;
}

function render() {
  const s = state;
  if (!s) return;

  $('baseScore').textContent = s.baseScore ? s.baseScore : '—';
  $('multi').textContent = s.multiplier || 1;
  const myVoice = activeVoices.get(s.you);
  $('banner').textContent = myVoice ? `你：${myVoice.text}` : s.lastLog || '';

  renderBottom(s);

  const left = s.players.find((p) => p.seat === (s.you + 1) % 3);
  const right = s.players.find((p) => p.seat === (s.you + 2) % 3);
  const active = (p) => !!p && s.turn === p.seat && (s.phase === 'bid' || s.phase === 'play');
  renderSeat($('seatLeft'), left, active(left), s);
  renderSeat($('seatRight'), right, active(right), s);

  renderMe(s);
  renderTableCenter(s);
  renderStatus3D(s);
  updateSpotlight(s);
  renderPlayZones(s);
  renderHand(dealAnimNeeded);
  dealAnimNeeded = false;
  renderSelection();
  renderActions();
  updateTalkUI();
  renderSpeakingNow();
  tick();

  if (scene3d) scene3d.setState(s, selected);
}

function renderBottom(s) {
  const box = $('bottomCards');
  box.innerHTML = '';
  if (s.bottom) {
    for (const id of s.bottom) box.append(makeCard(id));
  } else {
    for (let i = 0; i < 3; i++) box.append(makeCard(0, { back: true }));
  }
}

function renderSeat(el, p, isActive, s) {
  el.innerHTML = '';
  el.classList.toggle('active', !!isActive);
  el.classList.toggle('empty', !p);
  el.onclick = null;
  if (!p) {
    const empty = document.createElement('div');
    empty.className = 'seat-name';
    empty.textContent = '等待牌友…';
    el.append(empty);
    return;
  }
  el.dataset.seat = String(p.seat);
  el.classList.toggle('actionable', p.seat !== s.you);
  if (p.seat !== s.you) {
    el.onclick = (e) => {
      e.stopPropagation();
      openPlayerMenu(p.seat);
    };
  }

  const wrap = document.createElement('div');
  wrap.className = 'avatar-wrap';

  const av = document.createElement('div');
  av.className = `avatar a${p.seat % 3}`;
  const avInfo = avatarById(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR));
  av.innerHTML = avatarImgTag(p.avatar || (p.isBot ? 'bot' : DEFAULT_AVATAR));
  av.title = avInfo.name;
  wrap.append(av);

  if (p.role === 'landlord') {
    const crown = document.createElement('span');
    crown.className = 'crown';
    crown.textContent = '♛';
    wrap.append(crown);
  }

  const timer = document.createElement('div');
  timer.className = 'timer-bar';
  timer.innerHTML = '<i></i>';
  wrap.append(timer);

  const name = document.createElement('div');
  name.className = 'seat-name';
  name.textContent = p.name;

  const line = document.createElement('div');
  line.className = 'seat-line';
  const lv = document.createElement('span');
  lv.className = 'seat-level';
  lv.textContent = `Lv.${p.level || 1}`;
  lv.title = levelTitle(p.level || 1);
  line.append(lv);
  if (p.role) {
    const rb = document.createElement('span');
    rb.className = 'role-badge' + (p.role === 'peasant' ? ' peasant' : '');
    rb.textContent = p.role === 'landlord' ? '地主' : '农民';
    line.append(rb);
  }
  if (Number.isFinite(p.coins)) {
    const cs = document.createElement('span');
    cs.className = 'seat-coins';
    cs.textContent = p.coins >= 10000 ? `${(p.coins / 10000).toFixed(1)}万` : `${p.coins}`;
    cs.title = `${p.coins} 撒币`;
    line.append(cs);
  }

  const count = document.createElement('div');
  count.className = 'hand-count';
  const back = document.createElement('i');
  back.className = 'mini-back';
  const num = document.createElement('b');
  num.textContent = p.handCount;
  count.append(back, num);

  el.append(wrap, name, line, count);

  const voiceMsg = activeVoices.get(p.seat);
  if (voiceMsg) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble voice';
    bubble.textContent = `🔊 ${voiceMsg.text}`;
    el.append(bubble);
  } else if (s.phase === 'bid' && p.bid != null) {
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    bubble.textContent = p.bid === 0 ? '不叫' : `${p.bid} 分`;
    el.append(bubble);
  }

  if (talkingSeats.has(p.seat)) {
    const talk = document.createElement('div');
    talk.className = 'talk-badge';
    talk.textContent = '🎙 说话中';
    el.append(talk);
  }
  if (p.auto && !p.isBot) {
    const autoTag = document.createElement('div');
    autoTag.className = 'seat-auto';
    autoTag.textContent = p.connected === false ? '掉线托管' : '托管中';
    el.append(autoTag);
  }

  if (isActive) {
    const badge = document.createElement('div');
    badge.className = 'turn-badge';
    badge.textContent = s.phase === 'bid' ? '叫分中' : '出牌中';
    el.append(badge);
  }
}

function updateTalkUI() {
  const btns = [$('btnTalk'), $('btnLobbyTalk'), $('gzTalk'), $('gzPanelTalk'), $('shTalk'), $('chkGameTalk'), $('chkPanelTalk'), $('dsGameTalk'), $('dsPanelTalk'), $('blGameTalk'), $('blPanelTalk')].filter(Boolean);
  if (!btns.length) return;
  // 统一刷新全部语音按钮状态
  for (const btn of btns) {
    const label = btn.querySelector('.talk-label');
    btn.classList.toggle('talking', rtc.talking);
    btn.classList.toggle('unavailable', !rtc.secure);
    btn.classList.toggle('denied', micDenied);
    btn.setAttribute('aria-pressed', rtc.talking ? 'true' : 'false');
    if (label) label.textContent = rtc.talking ? '松开结束' : '按住说话';
    if (!rtc.talking && rtc.hasPeers() && rtc.connectedCount() === 0) {
      if (label) label.textContent = '语音连接中';
    }
    btn.title = micDenied
      ? '麦克风权限被拒绝，请到浏览器网站设置中允许'
      : rtc.secure
        ? rtc.hasPeers() && rtc.connectedCount() === 0
          ? '语音通道连接中…（可点按住说话重试）'
          : '按住说话（V 键），临时开麦'
        : '语音聊天需要 HTTPS 访问';
  }
  document.body.classList.toggle('talk-held', !!rtc.talking);
  renderSpeakingNow();
}

// 屏幕中央显示正在说话的玩家（同牌桌/同对局所有玩家可见）
function renderSpeakingNow() {
  const el = $('speakingNow');
  if (!el) return;
  const ctx = currentInteractionContext();
  if (!ctx || !talkingSeats.size) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  const names = [];
  for (const seat of talkingSeats) {
    const p = (ctx.players || []).find((x) => x.seat === seat && x.connected !== false);
    if (!p) continue;
    names.push(seat === ctx.you ? '你' : p.name);
  }
  if (!names.length) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  el.innerHTML = `<span class="speak-dot">🎙</span><span class="speak-text">${esc(
    names.join('、')
  )} 正在说话…</span>`;
  el.classList.remove('hidden');
}

function renderMe(s) {
  const me = s.players.find((p) => p.seat === s.you);
  if (!me) return;

  const av = $('meAvatar');
  av.className = `avatar a${me.seat % 3}`;
  const myAv = avatarById(me.avatar || DEFAULT_AVATAR);
  av.innerHTML = avatarImgTag(me.avatar || DEFAULT_AVATAR);
  av.title = myAv.name;
  $('meName').textContent = me.name;
  if ($('meLevel')) {
    $('meLevel').textContent = `Lv.${me.level || 1}`;
    $('meLevel').title = levelTitle(me.level || 1);
  }
  if ($('meTitle')) $('meTitle').textContent = levelTitle(me.level || 1);
  if ($('meCoins')) $('meCoins').textContent = `${Number.isFinite(me.coins) ? me.coins : 0} 撒币`;

  const crown = $('meCrown');
  crown.classList.toggle('hidden', me.role !== 'landlord');

  const autoBtn = $('btnAuto');
  if (autoBtn) {
    autoBtn.classList.toggle('on', !!me.auto);
    autoBtn.textContent = me.auto ? '取消托管' : '托管';
    autoBtn.title = me.auto ? '取消托管' : '托管：自动叫分和出牌';
  }

  const role = $('meRole');
  if (me.role) {
    role.classList.remove('hidden');
    role.textContent = me.role === 'landlord' ? '地主' : '农民';
    role.classList.toggle('peasant', me.role !== 'landlord');
  } else {
    role.classList.add('hidden');
  }

  const myActive = s.turn === s.you && (s.phase === 'bid' || s.phase === 'play');
  $('meHead').classList.toggle('active', myActive);
  $('meArea').classList.toggle('my-turn', myActive);

  const myBadge = $('meTurnBadge');
  if (myActive) {
    myBadge.textContent = s.phase === 'bid' ? '轮到你叫分' : '轮到你出牌';
    myBadge.classList.remove('hidden');
  } else {
    myBadge.classList.add('hidden');
  }

  const bubble = $('meBubble');
  bubble.classList.remove('voice');
  if (s.phase === 'bid' && me.bid != null) {
    bubble.textContent = me.bid === 0 ? '不叫' : `${me.bid} 分`;
    bubble.classList.remove('hidden');
  } else {
    bubble.classList.add('hidden');
  }
}

function renderTableCenter(s) {
  const el = $('tableCenter');
  let label = '当前牌局';
  let value = '准备中';
  let sub = '';

  if (s.phase === 'bid') {
    label = '叫地主';
    value = s.highestBid.value > 0 ? `最高 ${s.highestBid.value} 分` : '等待叫分';
    sub = s.turn != null ? `${nameOf(s.turn)} 正在叫分` : '三家不叫，重新发牌';
  } else if (s.phase === 'play') {
    if (s.lastPlay) {
      label = '当前最大';
      value = TYPE_NAMES[s.lastPlay.type] || '出牌';
      sub = `${nameOf(s.lastPlay.seat)} 打出`;
    } else if ((s.trick || []).some(Boolean)) {
      label = '上一轮';
      value = '已结束';
      sub = s.turn != null ? `${nameOf(s.turn)} 先出` : '';
    } else {
      label = '自由出牌';
      value = '新一轮';
      sub = s.turn != null ? `${nameOf(s.turn)} 先出` : '';
    }
  } else if (s.phase === 'ended') {
    label = '本局结束';
    value = s.result ? (s.result.landlordWon ? '地主胜利' : '农民胜利') : '结算中';
    sub = `倍数 ×${s.multiplier || 1}`;
  }

  el.innerHTML = `<div class="center-emblem">斗</div>
    <div class="center-label">${esc(label)}</div>
    <div class="center-value">${esc(value)}</div>
    <div class="center-sub">${esc(sub)}</div>`;
}

function updateSpotlight(s) {
  const el = $('tableSpotlight');
  if (!el) return;
  const active = (s.phase === 'bid' || s.phase === 'play') && s.turn != null;
  if (!active) {
    el.style.opacity = '0';
    return;
  }
  let left = '50%';
  let top = '50%';
  if (s.turn === s.you) {
    left = '50%';
    top = '80%';
  } else if (s.turn === (s.you + 1) % 3) {
    left = '17%';
    top = '45%';
  } else {
    left = '83%';
    top = '45%';
  }
  el.style.left = left;
  el.style.top = top;
  el.style.opacity = '1';
}

function renderStatus3D(s) {
  const el = $('status3d');
  if (!el) return;
  if (!gameEl.classList.contains('three-d')) {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');

  let text = '';
  if (s.phase === 'bid') {
    text = s.highestBid.value > 0 ? `叫分 · 最高 ${s.highestBid.value} 分` : '等待叫分';
  } else if (s.phase === 'play') {
    if (s.lastPlay) {
      text = `当前最大 ${TYPE_NAMES[s.lastPlay.type] || ''} · ${nameOf(s.lastPlay.seat)}`;
    } else {
      const hasHistory = (s.trick || []).some(Boolean);
      const turnName = s.turn != null ? nameOf(s.turn) : '';
      text = hasHistory
        ? `上一轮结束 · ${turnName} 先出`
        : turnName
          ? `自由出牌 · ${turnName} 先出`
          : '自由出牌';
    }
  } else if (s.phase === 'ended') {
    text = '本局结束';
  }
  el.textContent = text;
}

function renderPlayZones(s) {
  const zones = [
    { el: playLeftEl, seat: (s.you + 1) % 3 },
    { el: playRightEl, seat: (s.you + 2) % 3 },
    { el: playMineEl, seat: s.you }
  ];

  for (const { el, seat } of zones) {
    const entry = s.trick ? s.trick[seat] : null;
    const isLeading = !!(s.lastPlay && s.lastPlay.seat === seat);
    const sig = entry ? (entry.pass ? 'pass' : `cards:${entry.cards.join(',')}`) : 'none';

    el.classList.toggle('leading', isLeading);
    if (el.dataset.sig === sig) continue;
    el.dataset.sig = sig;
    el.innerHTML = '';

    if (!entry) continue;

    const head = document.createElement('div');
    head.className = 'play-head';
    const nm = document.createElement('span');
    nm.className = 'play-name';
    nm.textContent = seat === s.you ? '我' : nameOf(seat);
    head.append(nm);

    if (!entry.pass) {
      const tp = document.createElement('span');
      tp.className = 'play-type';
      tp.textContent = TYPE_NAMES[entry.type] || '出牌';
      head.append(tp);
    }
    el.append(head);

    if (entry.pass) {
      const stamp = document.createElement('div');
      stamp.className = 'pass-stamp';
      stamp.textContent = '不要';
      el.append(stamp);
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'play-cards';
      for (const id of entry.cards) wrap.append(makeCard(id));
      el.append(wrap);
    }
  }
}

function layoutHand() {
  if (!handEl) return;
  const n = Math.max(1, handEl.children.length);
  const gameEl2 = document.getElementById('game');
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 640;
  const boxW = Math.max(320, (gameEl2?.clientWidth || vw) * 0.9);
  let cw = Math.round(Math.max(56, Math.min(96, vh * 0.126, vw * 0.074)));
  if (document.body.classList.contains('large-text')) cw = Math.round(Math.min(104, cw * 1.08));
  const ch = Math.round(cw * 1.58);
  const avail = Math.max(cw, Math.min(boxW, 1240) - 8);
  const step = n > 1 ? Math.min(cw * 0.62, (avail - cw) / (n - 1)) : cw;
  handEl.style.setProperty('--card-w', cw + 'px');
  handEl.style.setProperty('--card-h', ch + 'px');
  handEl.style.setProperty('--hand-ml', (step - cw).toFixed(1) + 'px');
  handEl.style.height = (ch + 38) + 'px';
  if (gameEl2) gameEl2.style.setProperty('--hand-h', ch + 'px');
}

let handResizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(handResizeTimer);
  handResizeTimer = setTimeout(() => {
    if (state) layoutHand();
  }, 80);
});

function renderHand(animate) {
  if (!state) return;
  handEl.innerHTML = '';
  if (animate) {
    handEl.classList.remove('dealing');
    void handEl.offsetWidth;
    handEl.classList.add('dealing');
  } else {
    handEl.classList.remove('dealing');
  }

  const hand = state.myHand || [];
  hand.forEach((id, i) => {
    const card = makeCard(id);
    if (selected.has(id)) card.classList.add('selected');
    if (animate) card.style.animationDelay = `${Math.min(i, 20) * 0.026}s`;
    handEl.append(card);
  });
  layoutHand();
  if (scene3d) scene3d.setSelected(selected);
}

function currentPick() {
  if (!state) return { cards: [], combo: null, lastCombo: null, ok: false };
  const handSet = new Set(state.myHand || []);
  const cards = [...selected].filter((id) => handSet.has(id));
  const combo = analyze(cards);
  const lastCombo = state.lastPlay ? analyze(state.lastPlay.cards) : null;
  const ok = !!combo && (!lastCombo || beats(combo, lastCombo));
  return { cards, combo, lastCombo, ok };
}

function renderSelection() {
  const el = $('selection');
  el.classList.remove('bad');
  if (!state || state.phase !== 'play') {
    el.textContent = '';
    return;
  }
  const { cards, combo, lastCombo, ok } = currentPick();
  if (cards.length === 0) {
    el.textContent = lastCombo
      ? `请压过「${TYPE_NAMES[lastCombo.type]}」，或选择不要`
      : '请选择要出的牌';
    return;
  }
  if (!combo) {
    el.textContent = `已选 ${cards.length} 张 · 牌型不合法`;
    el.classList.add('bad');
    return;
  }
  if (!ok) {
    el.textContent = `${TYPE_NAMES[combo.type]} · 管不上上家`;
    el.classList.add('bad');
    return;
  }
  el.textContent = `${TYPE_NAMES[combo.type]} · ${cards.length} 张`;
}

function addButton(bar, label, kind, onClick, disabled = false) {
  const btn = document.createElement('button');
  btn.className = 'btn ' + (kind || '');
  btn.textContent = label;
  btn.disabled = disabled;
  btn.addEventListener('click', () => {
    if (Date.now() < actionLock) return;
    actionLock = Date.now() + 250;
    haptics.tap();
    onClick();
  });
  bar.append(btn);
  return btn;
}

function thinking(label) {
  return `<span class="hint"><span class="thinking"><i></i><i></i><i></i></span> ${esc(label)}<span id="cd"></span></span>`;
}

function renderActions() {
  const bar = actionbarEl;
  bar.innerHTML = '';
  const s = state;
  if (!s || s.phase === 'ended') return;

  const me = s.players.find((p) => p.seat === s.you);
  const autoOn = !!(me && me.auto);
  const cancelAuto = () => {
    send({ t: 'auto', on: false });
    toast('已取消托管');
  };

  if (s.phase === 'bid') {
    if (s.turn == null) {
      bar.innerHTML = '<span class="hint">三家都不叫，正在重新发牌…</span>';
    } else if (s.turn === s.you) {
      if (autoOn) {
        bar.innerHTML = thinking('托管中，正在自动叫分…');
        addButton(bar, '取消托管', 'ghost', cancelAuto);
        return;
      }
      addButton(bar, '不叫', 'ghost', () => send({ t: 'bid', value: 0 }));
      for (let v = 1; v <= 3; v++) {
        if (v > s.highestBid.value) {
          addButton(bar, `${v} 分`, v === 3 ? 'primary' : 'ghost', () => send({ t: 'bid', value: v }));
        }
      }
    } else {
      bar.innerHTML = thinking(`等待 ${nameOf(s.turn)} 叫分…`);
    }
    return;
  }

  if (s.phase === 'play') {
    if (s.turn === s.you) {
      if (autoOn) {
        bar.innerHTML = thinking('托管中，正在自动出牌…');
        addButton(bar, '取消托管', 'ghost', cancelAuto);
        return;
      }
      addButton(bar, '提示', 'ghost', useHint);
      if (s.lastPlay) {
        addButton(bar, '不要', 'ghost', () => {
          send({ t: 'pass' });
          selected.clear();
          renderHand(false);
          renderSelection();
          renderActions();
        });
      }
      const { ok } = currentPick();
      addButton(bar, '出牌', 'primary', playSelected, !ok);
    } else {
      bar.innerHTML = thinking(`等待 ${nameOf(s.turn)} 出牌…`);
    }
  }
}

function updateTimerBars(s) {
  const total = (s.phase === 'bid' ? 30 : 45) * 1000;
  const remain = s.deadline ? Math.max(0, s.deadline - Date.now()) : 0;
  const pct = s.deadline ? Math.max(0, Math.min(100, (remain / total) * 100)) : 0;
  for (const fill of document.querySelectorAll('.timer-bar i')) {
    fill.style.width = `${pct}%`;
  }
  // 屏幕最底部最醒目的倒计时进度条：显示当前轮到谁、剩余秒数，临近超时变红闪烁
  const bar = $('ddzTurnBar');
  const fill = $('ddzTurnFill');
  const label = $('ddzTurnLabel');
  if (!bar || !fill || !label) return;
  const show = (s.phase === 'bid' || s.phase === 'play') && !!s.deadline && s.turn != null;
  bar.classList.toggle('hidden', !show);
  if (!show) return;
  const sec = Math.max(0, Math.ceil(remain / 1000));
  const mine = s.turn === s.you;
  const who = mine ? '你' : nameOf(s.turn);
  fill.style.width = `${pct.toFixed(1)}%`;
  label.textContent = `${mine ? '轮到你' : `轮到 ${who}`} ${s.phase === 'bid' ? '叫分' : '出牌'} · 剩余 ${sec} 秒`;
  bar.classList.toggle('mine', mine);
  bar.classList.toggle('low', pct <= 40 && pct > 18);
  bar.classList.toggle('critical', pct <= 18);
  bar.dataset.seat = String(s.turn);
  bar.setAttribute('aria-valuenow', String(Math.round(pct)));
}

function tick() {
  if (!state) return;
  const s = state;
  let text = '';
  if (s.phase === 'bid') {
    if (s.turn == null) text = '三家都不叫，重新发牌中';
    else text = s.turn === s.you ? '轮到你叫分' : `${nameOf(s.turn)} 正在叫分`;
  } else if (s.phase === 'play') {
    text = s.turn === s.you ? '轮到你出牌' : `${nameOf(s.turn)} 正在出牌`;
  } else if (s.phase === 'ended') {
    text = '本局结束';
  } else {
    text = '等待中';
  }

  let remain = '';
  if (s.deadline && s.phase !== 'ended') {
    const sec = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000));
    remain = ` · ${sec}s`;
  }
  const hint = $('turnHint');
  hint.textContent = text + remain;
  hint.classList.toggle(
    'mine',
    (s.phase === 'bid' || s.phase === 'play') && s.turn === s.you
  );
  const cd = document.getElementById('cd');
  if (cd) cd.textContent = remain;
  updateTimerBars(s);
}

/* ---------- 操作 ---------- */
function useHint() {
  if (!state) return;
  const { lastCombo } = currentPick();
  const options = hintOptions(state.myHand, lastCombo);
  if (!options.length) {
    // 没有能管上的牌：不再播放“要不起”语音，只在手牌区域给出文字提示
    hideHandHint();
    showHandHint('没有能管上的牌，请点「不要」');
    return;
  }
  hideHandHint();

  const signed = (cards) => [...cards].sort((a, b) => a - b).join(',');
  const key = options.map((o) => signed(o.cards)).join('|');
  const selKey = signed(selected);
  let index = 0;

  if (hintCycle.key === key) {
    const prev = hintCycle.index;
    const prevKey = prev >= 0 && options[prev] ? signed(options[prev].cards) : '';
    if (prevKey === selKey) {
      index = (prev + 1) % options.length;
    } else {
      const found = options.findIndex((o) => signed(o.cards) === selKey);
      index = found >= 0 ? (found + 1) % options.length : 0;
    }
  } else {
    hintCycle.key = key;
  }

  hintCycle.index = index;
  selected = new Set(options[index].cards);
  renderHand(false);
  renderSelection();
  renderActions();
  if (options.length > 1) toast(`提示 ${index + 1} / ${options.length}`);
}

// 右键出牌：选中牌后无需找按钮，直接右键手牌/牌桌区域打出
function rightClickPlay() {
  if (!state || state.phase !== 'play') return;
  if (state.turn !== state.you) {
    toast('还没轮到你出牌');
    return;
  }
  const me = state.players.find((p) => p.seat === state.you);
  if (me && me.auto) {
    toast('托管中，请先取消托管');
    return;
  }
  if (!selected.size) {
    toast('先选牌，再右键出牌');
    haptics.warn();
    return;
  }
  playSelected();
}

function playSelected() {
  if (!state) return;
  const { cards, combo, lastCombo, ok } = currentPick();
  if (!combo) {
    toast('牌型不合法');
    haptics.warn();
    return;
  }
  if (lastCombo && !beats(combo, lastCombo)) {
    toast('管不上上家的牌');
    haptics.warn();
    return;
  }
  if (!ok) return;
  haptics.play();
  send({ t: 'play', cards });
}

// 拖选结束后：若选中的牌不是合法牌型，尝试自动提取最长合法牌型（如 33445678 → 顺子345678）
function autoComboSelectAfterDrag() {
  if (!state || state.phase !== 'play' || state.turn !== state.you) return;
  const handSet = new Set(state.myHand || []);
  const cards = [...selected].filter((id) => handSet.has(id));
  if (cards.length < 2) return;
  const inferred = inferComboSelection(cards);
  if (!inferred || !inferred.length) return;
  const sig = (arr) => [...arr].sort((a, b) => a - b).join(',');
  if (sig(inferred) === sig(cards)) return;
  hintCycle = { key: '', index: -1 };
  selected = new Set(inferred);
  renderHand(false);
  renderSelection();
  renderActions();
  const combo = analyze(inferred);
  if (combo) toast(`已自动识别：${TYPE_NAMES[combo.type]} · ${inferred.length} 张`);
}

// 双击一张牌：自动选出以该牌为核心的最大可用牌型，并在能出时直接打出
function smartPlayFromCard(id) {
  if (!state) return;
  if (state.phase !== 'play' || state.turn !== state.you) {
    toast('还没轮到你出牌');
    haptics.warn();
    return;
  }
  const me = state.players.find((p) => p.seat === state.you);
  if (me && me.auto) {
    toast('托管中，请先取消托管');
    return;
  }
  if (!state.myHand.includes(id)) return;

  const ids = smartSelection(state.myHand, id);
  if (!ids.length) return;
  hintCycle = { key: '', index: -1 };
  selected = new Set(ids);
  renderHand(false);
  renderSelection();
  renderActions();

  const combo = analyze(ids);
  const lastCombo = state.lastPlay ? analyze(state.lastPlay.cards) : null;
  if (!combo) {
    toast('这手牌型不合法');
    haptics.warn();
    return;
  }
  if (lastCombo && !beats(combo, lastCombo)) {
    toast('这手管不上上家，已帮你选中');
    haptics.warn();
    return;
  }
  if (Date.now() < actionLock) return;
  actionLock = Date.now() + 260;
  haptics.play();
  send({ t: 'play', cards: ids });
}

// 手牌上滑：把当前选中的牌直接打出
function swipePlay() {
  if (!state) return;
  if (state.phase !== 'play' || state.turn !== state.you) {
    toast('还没轮到你出牌');
    haptics.warn();
    return;
  }
  const me = state.players.find((p) => p.seat === state.you);
  if (me && me.auto) {
    toast('托管中，请先取消托管');
    return;
  }
  if (selected.size === 0) {
    toast('先选牌，再向上滑动出牌');
    haptics.warn();
    return;
  }
  const { cards, combo, lastCombo, ok } = currentPick();
  if (!ok || !combo) {
    toast('这手牌型不合法');
    haptics.warn();
    return;
  }
  if (lastCombo && !beats(combo, lastCombo)) {
    toast('管不上上家的牌');
    haptics.warn();
    return;
  }
  if (Date.now() < actionLock) return;
  actionLock = Date.now() + 260;
  haptics.play();
  send({ t: 'play', cards });
}

/* ---------- 结算 ---------- */
function burstConfetti() {
  const layer = $('confetti');
  layer.innerHTML = '';
  const colors = ['#f2cf7a', '#ff9c8f', '#7fe3a8', '#8fb7ff', '#ffd166', '#ffffff'];
  for (let i = 0; i < 48; i++) {
    const piece = document.createElement('i');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.width = `${4 + Math.random() * 6}px`;
    piece.style.height = `${8 + Math.random() * 10}px`;
    piece.style.animationDelay = `${Math.random() * 0.4}s`;
    piece.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
    layer.append(piece);
  }
  setTimeout(() => {
    layer.innerHTML = '';
  }, 4200);
}

function showResult() {
  const s = state;
  const r = s.result;
  const me = s.players.find((p) => p.seat === s.you);
  const mine = r.deltas[s.you];
  const won =
    (r.landlordWon && s.you === r.landlordSeat) ||
    (!r.landlordWon && s.you !== r.landlordSeat);

  const rows = s.players
    .slice()
    .sort((a, b) => a.seat - b.seat)
    .map((p) => {
      const coinsDelta = (r.deltas[p.seat] || 0) * 100;
      return `<div class="result-row ${p.seat === s.you ? 'me' : ''}">
        <span class="rname">${esc(p.name)}${p.seat === s.you ? '（你）' : ''}</span>
        <span class="rrole">${p.role === 'landlord' ? '地主' : '农民'}</span>
        <span class="rdelta ${coinsDelta >= 0 ? 'up' : 'down'}">${coinsDelta >= 0 ? '+' : ''}${coinsDelta} 撒币</span>
      </div>`;
    })
    .join('');

  const wasHidden = $('modal').classList.contains('hidden');
  const card = $('modalCard');
  const rw = lastReward;
  const mineCoins = rw ? rw.actualCoinDelta : (r.deltas[s.you] || 0) * 100;
  const rewardHtml = rw
    ? `<div class="result-reward">
        <span>经验 +${rw.expGain}</span>
        ${rw.levelUp && profile ? `<span class="up">升到 Lv.${profile.level} · ${esc(levelTitle(profile.level))}</span>` : ''}
        ${rw.subsidy > 0 ? `<span class="up">破产补助 +${rw.subsidy} 撒币</span>` : ''}
      </div>`
    : '';
  card.innerHTML = `
    <div class="result-icon ${won ? '' : 'lost'}">${won ? '胜' : '负'}</div>
    <div class="result-eyebrow">房间 #${s.roomId} · 本局结算</div>
    <div class="result-title">${r.landlordWon ? '地主胜利' : '农民胜利'}</div>
    <div class="result-sub">底分 ${r.baseScore} · 倍数 ×${r.multiplier}${r.spring ? ' · 春天' : ''}</div>
    <div class="result-delta ${mineCoins >= 0 ? 'up' : 'down'}">${mineCoins >= 0 ? '+' : ''}${mineCoins}<span class="delta-unit">撒币</span></div>
    <div class="result-sub">${won ? '这局你赢了' : '这局你输了'} · 当前 ${profile ? profile.coins : me ? me.coins : 0} 撒币</div>
    ${rewardHtml}
    <div class="result-rows">${rows}</div>
    <div class="modal-actions">
      <button id="btnReady" class="btn primary" ${me && me.ready ? 'disabled' : ''}>${
        me && me.ready ? '已准备，等待其他玩家…' : '再来一局'
      }</button>
      <button id="btnExit" class="btn ghost">返回大厅</button>
    </div>`;

  $('modal').classList.remove('hidden');
  if (won && wasHidden) burstConfetti();
  if (!won && wasHidden) $('confetti').innerHTML = '';

  const readyBtn = $('btnReady');
  if (readyBtn) {
    readyBtn.addEventListener('click', () => {
      if (readyBtn.disabled) return;
      send({ t: 'ready' });
      readyBtn.disabled = true;
      readyBtn.textContent = '已准备，等待其他玩家…';
    });
  }
  const exitBtn = $('btnExit');
  if (exitBtn) exitBtn.addEventListener('click', leaveTable);
}

/* ---------- 事件 ---------- */
$('btnLeave')?.addEventListener('click', leaveTable);
$('btnAuto').addEventListener('click', () => {
  if (!state) return;
  const me = state.players.find((p) => p.seat === state.you);
  const next = !(me && me.auto);
  send({ t: 'auto', on: next });
  toast(next ? '已开启托管，自动叫分和出牌' : '已取消托管');
});

function setCardSelected(id, on) {
  if (!state) return;
  const want = !!on;
  if (selected.has(id) === want) return;

  if (want) selected.add(id);
  else selected.delete(id);
  hintCycle = { key: '', index: -1 };

  if (want) haptics.select();
  else haptics.deselect();
  audio.playSfx(want ? 'select' : 'deselect');

  const card = [...handEl.children].find((el) => Number(el.dataset.id) === id);
  if (card) card.classList.toggle('selected', want);
  if (scene3d) scene3d.setSelected(selected);
  renderSelection();
  renderActions();
}

function toggleCard(id) {
  setCardSelected(id, !selected.has(id));
}

let suppressHandClick = false;
let handPress = null;
let lastPointerType = 'mouse';
let lastHandClick = { id: -1, t: 0, x: 0, y: 0 };

function handCardAtPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const card = el && el.closest ? el.closest('#hand .card') : null;
  return card || null;
}

// 划选：把开始牌与当前牌之间的所有牌统一设为 value（选中/取消选中），一次重绘
function applyDragRange(fromId, toId, value) {
  const cards = [...handEl.children].filter((el) => el.classList.contains('card'));
  let a = cards.findIndex((el) => Number(el.dataset.id) === fromId);
  let b = cards.findIndex((el) => Number(el.dataset.id) === toId);
  if (a < 0 || b < 0) return false;
  if (a > b) [a, b] = [b, a];
  let changed = false;
  for (let i = a; i <= b; i++) {
    const id = Number(cards[i].dataset.id);
    if (value) {
      if (!selected.has(id)) { selected.add(id); changed = true; }
    } else if (selected.has(id)) {
      selected.delete(id);
      changed = true;
    }
    cards[i].classList.toggle('selected', selected.has(id));
  }
  return changed;
}

function afterDragRange() {
  if (!state) return;
  hintCycle = { key: '', index: -1 };
  if (scene3d) scene3d.setSelected(selected);
  renderSelection();
  renderActions();
}

handEl.addEventListener('click', (e) => {
  if (suppressHandClick) return;
  const card =
    (e.target && e.target.closest ? e.target.closest('#hand .card') : null) ||
    handCardAtPoint(e.clientX, e.clientY);
  if (!card || !state) return;
  const id = Number(card.dataset.id);
  const now = performance.now();
  // 仅“鼠标 + 同一张牌 + 原位 + 300ms 内”才算双击智能出牌：
  // 连续点选不同的牌（如快速点三个 9）绝不会被误判成双击。
  const isDouble =
    lastPointerType === 'mouse' &&
    lastHandClick.id === id &&
    now - lastHandClick.t <= 300 &&
    Math.hypot(e.clientX - lastHandClick.x, e.clientY - lastHandClick.y) <= 14;
  if (isDouble) {
    lastHandClick = { id: -1, t: 0, x: 0, y: 0 };
    smartPlayFromCard(id);
    return;
  }
  lastHandClick = { id, t: now, x: e.clientX, y: e.clientY };
  toggleCard(id);
});

handEl.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  lastPointerType = e.pointerType || 'mouse';
  if (handPress) return;
  const card = handCardAtPoint(e.clientX, e.clientY) || e.target.closest('#hand .card');
  if (!card || !state) return;
  handPress = {
    pointerId: e.pointerId,
    pointerType: lastPointerType,
    startX: e.clientX,
    startY: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    startCardId: Number(card.dataset.id),
    lastCardId: Number(card.dataset.id),
    mode: 'pending', // pending → select（划选）/ swipe（上滑出牌）
    value: false
  };
});

function beginDragSelect(press) {
  if (press.mode === 'select') return;
  press.mode = 'select';
  press.value = !selected.has(press.startCardId);
  lastHandClick = { id: -1, t: 0, x: 0, y: 0 };
  suppressHandClick = true;
  if (applyDragRange(press.startCardId, press.startCardId, press.value)) afterDragRange();
  haptics.select?.();
}

handEl.addEventListener('pointermove', (e) => {
  if (!handPress || e.pointerId !== handPress.pointerId) return;
  const press = handPress;
  const dx = e.clientX - press.startX;
  const dy = e.clientY - press.startY;
  press.lastX = e.clientX;
  press.lastY = e.clientY;

  if (press.mode === 'pending') {
    const threshold = press.pointerType === 'mouse' ? 6 : 9;
    if (Math.hypot(dx, dy) < threshold) return;
    // 进入拖动手势后才捕获指针：普通点击不会改变 click 的事件目标
    try { handEl.setPointerCapture?.(e.pointerId); } catch {}
    // 明显向上滑 → 保留“上滑出牌”手势
    if (dy < -18 && Math.abs(dx) < Math.abs(dy) * 0.75) {
      press.mode = 'swipe';
      return;
    }
    // 横向或斜向划过牌面 → 进入划选：手指划过的所有牌一起选中/取消
    if (Math.abs(dx) >= Math.abs(dy) * 0.42) {
      beginDragSelect(press);
    } else {
      return;
    }
  }

  if (press.mode === 'select') {
    if (e.cancelable) e.preventDefault();
    const card = handCardAtPoint(e.clientX, e.clientY);
    if (!card) return;
    const id = Number(card.dataset.id);
    if (id === press.lastCardId) return;
    press.lastCardId = id;
    if (applyDragRange(press.startCardId, id, press.value)) afterDragRange();
  }
});

function endHandPress(e) {
  if (!handPress) return;
  if (e && e.pointerId !== undefined && e.pointerId !== handPress.pointerId) return;
  const press = handPress;
  handPress = null;
  if (e && e.pointerId !== undefined) {
    try { handEl.releasePointerCapture?.(e.pointerId); } catch {}
  }
  if (press.mode === 'select') {
    suppressHandClick = true;
    setTimeout(() => { suppressHandClick = false; }, 380);
    afterDragRange();
    return;
  }
  if (press.mode === 'swipe' || press.mode === 'pending') {
    const dx = (e ? e.clientX : press.lastX) - press.startX;
    const dy = (e ? e.clientY : press.lastY) - press.startY;
    if (press.mode === 'swipe' || (dy < -62 && Math.abs(dx) < 100)) {
      suppressHandClick = true;
      setTimeout(() => { suppressHandClick = false; }, 380);
      swipePlay();
    }
  }
}
handEl.addEventListener('pointerup', (e) => endHandPress(e));
handEl.addEventListener('pointercancel', (e) => {
  if (handPress && e.pointerId === handPress.pointerId) {
    if (handPress.mode === 'select') suppressHandClick = true;
    handPress = null;
    setTimeout(() => { suppressHandClick = false; }, 380);
  }
});
handEl.addEventListener('lostpointercapture', (e) => {
  // 只处理 handEl 自己丢失捕获；触摸指针从手牌子元素转移捕获时子元素冒泡上来的 lost 事件忽略
  if (e.target !== handEl) return;
  if (handPress && e.pointerId === handPress.pointerId) {
    if (handPress.mode === 'select') suppressHandClick = true;
    handPress = null;
    setTimeout(() => { suppressHandClick = false; }, 380);
  }
});

const tableEl = $('table');
if (tableEl) {
  tableEl.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const r = tableEl.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    tableEl.style.setProperty('--mx', x.toFixed(3));
    tableEl.style.setProperty('--my', y.toFixed(3));
  });
  const resetParallax = () => {
    tableEl.style.setProperty('--mx', '0');
    tableEl.style.setProperty('--my', '0');
  };
  tableEl.addEventListener('pointerleave', resetParallax);
  tableEl.addEventListener('pointercancel', resetParallax);
}

document.addEventListener('contextmenu', (e) => {
  const target = e.target;
  const editable =
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable);
  // 游戏中屏蔽浏览器默认右键菜单
  if (!editable) e.preventDefault();
  if (editable) return;
  const inHand = handEl && handEl.contains(target);
  const on3dHand = target && target.id === 'scene3d';
  if (inHand || on3dHand) rightClickPlay();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !state || state.phase !== 'play' || state.turn !== state.you) return;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
  const { combo, lastCombo, ok } = currentPick();
  if (ok && combo && (!lastCombo || beats(combo, lastCombo))) playSelected();
});

function submitLogin() {
  enterImmersiveLandscape();
  const username = ($('loginName')?.value || '').trim();
  const password = $('loginPass')?.value || '';
  if (!username || !password) {
    showAuthMsg('请输入用户名和密码');
    return;
  }
  showAuthMsg('登录中…', true);
  send({ t: 'login', username, password });
}

function submitRegister() {
  enterImmersiveLandscape();
  const username = ($('regName')?.value || '').trim();
  const password = $('regPass')?.value || '';
  if (username.length < 2) {
    showAuthMsg('用户名至少 2 位');
    return;
  }
  if (password.length < 4) {
    showAuthMsg('密码至少 4 位');
    return;
  }
  showAuthMsg('注册中…', true);
  const nickname = ($('regNick')?.value || '').trim();
  send({ t: 'register', username, password, nickname, character: regCharacter, avatar: regAvatar });
}

function initAuth() {
  const panel = $('authPanel');
  if (!panel) return;
  $('btnAuth')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openAuth();
    haptics.tap();
  });
  $('authClose')?.addEventListener('click', closeAuth);
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => setAuthTab(tab.dataset.authTab));
  });
  $('btnLogin')?.addEventListener('click', submitLogin);
  $('btnRegister')?.addEventListener('click', submitRegister);
  $('loginPass')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitLogin();
  });
  $('regPass')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitRegister();
  });
  const saveNickname = () => {
    const nickname = ($('authNick')?.value || '').trim();
    if (!nickname) {
      showAuthMsg('请输入游戏昵称');
      return;
    }
    showAuthMsg('保存中…', true);
    send({ t: 'setNickname', nickname });
  };
  $('btnSaveNick')?.addEventListener('click', saveNickname);
  $('authNick')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveNickname();
  });
  $('btnLogout')?.addEventListener('click', () => {
    clearDdzResume();
    send({ t: 'logout' });
    profile = null;
    authToken = '';
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
    setAuthTab('login');
    inHall = false;
    tableState = null;
    $('tablePanel')?.classList.add('hidden');
    $('hallPanel')?.classList.add('hidden');
    $('lobbyHome')?.classList.remove('hidden');
    closeAuth();
    renderProfileUI();
    showSeniorHome();
    toast('已退出登录');
  });
  document.addEventListener('click', (e) => {
    if (panel.classList.contains('hidden')) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(panel) || path.includes($('btnAuth')) || $('btnAuth')?.contains(e.target)) return;
    closeAuth();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAuth();
  });
  renderProfileUI();
}

function httpsUrl() {
  try {
    const u = new URL(location.href);
    u.protocol = 'https:';
    return u.href;
  } catch {
    return location.href;
  }
}

function initTalk() {
  const btns = [$('btnTalk'), $('btnLobbyTalk'), $('gzTalk'), $('gzPanelTalk'), $('shTalk'), $('chkGameTalk'), $('chkPanelTalk'), $('dsGameTalk'), $('dsPanelTalk'), $('blGameTalk'), $('blPanelTalk')].filter(Boolean);
  if (!btns.length) return;
  let held = false;
  const activeContext = () => {
    if (state || tableState) return state || tableState;
    const gs = gz?.getState?.().tableState;
    if (gs && gs.you != null) {
      return { phase: gs.phase === 'ended' ? 'ended' : gs.phase === 'lobby' ? 'lobby' : 'playing' };
    }
    const ex = extra?.getState?.();
    if (ex && ex.key === 'sh' && ex.view === 'game' && ex.tableState && ex.tableState.you != null) {
      return { phase: ex.tableState.phase === 'ended' ? 'ended' : 'playing' };
    }
    const cs = checkers?.getState?.().tableState;
    if (cs && cs.you != null) {
      return { phase: cs.phase === 'ended' ? 'ended' : cs.phase === 'lobby' ? 'lobby' : 'playing' };
    }
    const ds = doushou?.getState?.().tableState;
    if (ds && ds.you != null) {
      return { phase: ds.phase === 'ended' ? 'ended' : ds.phase === 'lobby' ? 'lobby' : 'playing' };
    }
    const bl = billiards?.getState?.().tableState;
    if (bl && bl.you != null) {
      return { phase: bl.phase === 'ended' ? 'ended' : bl.phase === 'lobby' ? 'lobby' : 'playing' };
    }
    return null;
  };

  const isTyping = (target) =>
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable);

  const start = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    document.body.classList.add('talk-held');
    const ctx = activeContext();
    if (!ctx || ctx.phase === 'ended') return;
    if (!rtc.secure) {
      document.body.classList.remove('talk-held');
      const goSecure = window.confirm('语音聊天需要 HTTPS 安全地址。\n是否现在切换到 HTTPS？登录状态和当前牌桌座位会自动带过去。');
      if (goSecure) {
        try {
          const carried = { token: authToken, resume: readDdzResume() };
          const hash = btoa(unescape(encodeURIComponent(JSON.stringify(carried))));
          const u = new URL(httpsUrl());
          u.hash = 'ddz=' + encodeURIComponent(hash);
          location.href = u.href;
        } catch {
          location.href = httpsUrl();
        }
      }
      return;
    }
    if (!rtc.hasPeers()) {
      toast('当前牌桌没有其他真人玩家');
      return;
    }
    try {
      const ok = await rtc.startTalk();
      if (ok) {
        haptics.tap();
        updateTalkUI();
        if (rtc.connectedCount() === 0) {
          toast('麦克风已开启，正在连接对方语音通道…', 3000);
        }
      }
    } catch (err) {
      if (err.code === 'NO_PEER') {
        toast('当前牌桌没有其他真人玩家');
      } else if (err.name === 'NotAllowedError') {
        toast('麦克风权限被拒绝：点地址栏锁图标 → 网站设置 → 麦克风 → 允许，然后刷新页面', 6500);
      } else if (err.name === 'NotFoundError') {
        toast('没有检测到麦克风设备', 4500);
      } else if (err.name === 'NotReadableError') {
        toast('麦克风被其他应用占用，请关闭占用麦克风的应用后重试', 5000);
      } else if (err.name === 'SecurityError') {
        toast('麦克风需要 HTTPS 访问', 4500);
      } else {
        toast(`麦克风打开失败：${err.detail || err.name || '未知错误'}`, 5000);
      }
    }
  };

  const stop = () => {
    rtc.stopTalk();
    document.body.classList.remove('talk-held');
    updateTalkUI();
  };

  for (const btn of btns) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      held = true;
      document.body.classList.add('talk-held');
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {}
      start(e);
    });
    btn.addEventListener('pointerup', () => {
      if (!held) return;
      held = false;
      stop();
    });
    btn.addEventListener('pointercancel', () => {
      held = false;
      stop();
    });
    btn.addEventListener('lostpointercapture', () => {
      held = false;
      stop();
    });
    btn.addEventListener('touchstart', (e) => {
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
  }

  document.addEventListener('selectstart', (e) => {
    const target = e.target;
    const onTalkBtn =
      target && target.closest && target.closest('.talk-trigger, #btnTalkLobby, #btnTalk');
    const inField =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable);
    if (inField) return;
    if (rtc.talking || document.body.classList.contains('talk-held') || onTalkBtn) {
      e.preventDefault();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyV' || e.repeat || isTyping(e.target)) return;
    const ctx = activeContext();
    if (!ctx || ctx.phase === 'ended') return;
    e.preventDefault();
    start(e);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyV') stop();
  });
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions
      .query({ name: 'microphone' })
      .then((status) => {
        const apply = () => {
          micDenied = status.state === 'denied';
          updateTalkUI();
        };
        apply();
        status.onchange = apply;
      })
      .catch(() => {});
  }
  updateTalkUI();
}

function initHall() {
  $('btnEnterLobby')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    enterHall();
  });
  $('btnBackHome')?.addEventListener('click', () => {
    haptics.tap();
    if (tableState) send({ t: 'leave' });
    showSeniorHome();
  });
  $('btnMyTable')?.addEventListener('click', () => {
    if (!tableState) return;
    tablePanelMinimized = false;
    renderTablePanel();
    $('tablePanel')?.classList.remove('hidden');
  });
  $('tpHide')?.addEventListener('click', () => {
    tablePanelMinimized = true;
    $('tablePanel')?.classList.add('hidden');
    renderHall();
  });
  $('btnLobbyLeave')?.addEventListener('click', leaveTable);
  $('btnLobbyReady')?.addEventListener('click', () => {
    const ctx = tableState;
    if (!ctx || ctx.phase !== 'lobby') return;
    const me = ctx.players.find((p) => p.seat === ctx.you);
    if (!me) return;
    send({ t: 'setReady', on: !me.ready });
    haptics.tap();
  });
  $('btnLobbyRequestBot')?.addEventListener('click', () => {
    if (!tableState || tableState.phase !== 'lobby') return;
    send({ t: 'requestBot' });
    haptics.tap();
  });
  $('playerMenu')?.addEventListener('click', (e) => {
    if (e.target === $('playerMenu')) closePlayerMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePlayerMenu();
  });
}

function initSeniorHub() {
  checkers = createCheckersRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    onHallUpdate: (tbls, state) => updateCheckersHall3D(tbls, state),
    onViewChange: (view) => {
      if (chkHall3d) chkHall3d.setActive(inCheckers && view === 'hall');
    }
  });
  gz = createGongzhuRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    onHallUpdate: (tbls, state) => updateGzHall3D(tbls, state),
    onViewChange: (view) => {
      if (gzHall3d) gzHall3d.setActive(inGongzhu && view === 'hall');
    }
  });
  doushou = createDoushouRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    onHallUpdate: (tbls, state) => updateDsHall3D(tbls, state),
    onViewChange: (view) => {
      if (dsHall3d) dsHall3d.setActive(inDoushou && view === 'hall');
    }
  });
  fx = createFeixingRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    onHallUpdate: (tbls, state) => updateFxHall3D(tbls, state),
    onViewChange: (view) => {
      if (fxHall3d) fxHall3d.setActive(inFeixing && view === 'hall');
    }
  });
  billiards = createBilliardsRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    onHallUpdate: (tbls, state) => updateBlHall3D(tbls, state),
    onViewChange: (view) => {
      if (blHall3d) blHall3d.setActive(inBilliards && view === 'hall');
    }
  });
  extra = createExtraRoom({
    send: (msg) => send(msg),
    toast: (text, ms) => toast(text, ms),
    haptics,
    isLoggedIn: () => !!profile,
    needLogin: () => {
      openAuth();
      showAuthMsg('请先登录或注册，登录后即可入座对弈');
    }
  });
  window.addEventListener('message', (ev) => {
    const d = ev && ev.data;
    if (!d || d.source !== 'ddzUnity' || typeof d.data !== 'string') return;
    onDdzUnityMessage(d.data, ev.source);
    billiards?.onUnityMessage?.(d.data);
    checkers?.onUnityMessage?.(d.data, ev.source);
    doushou?.onUnityMessage?.(d.data, ev.source);
    gz?.onUnityMessage?.(d.data, ev.source);
    fx?.onUnityMessage?.(d.data, ev.source);
  });
  window.__ddzCheckers = checkers;
  window.__ddzGongzhu = gz;
  window.__ddzDoushou = doushou;
  window.__ddzBilliards = billiards;
  window.__ddzFeixing = fx;
  window.__ddzExtra = extra;
  $('btnRoomDdz')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    // 从老头乐点斗地主大厅直接进入 3D 大厅，不再经过中间页
    enterHall();
  });
  $('btnRoomCheckers')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    showCheckersRoom();
  });
  $('btnRoomGongzhu')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    showGongzhuRoom();
  });
  $('btnRoomDoushou')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    showDoushouRoom();
  });
  $('btnRoomBilliards')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    showBilliardsRoom();
  });
  $('btnRoomFeixing')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    if (!profile) {
      openAuth();
      return;
    }
    showFeixingRoom();
  });
  for (const [btnId, gameKey] of [
    ['btnRoomXiangqi', 'xq'],
    ['btnRoomGomoku', 'gm'],
    ['btnRoomWeiqi', 'go'],
    ['btnRoomShouhaku', 'sh']
  ]) {
    $(btnId)?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!profile) {
        haptics.tap();
        openAuth();
        return;
      }
      haptics.tap();
      showExtraRoom(gameKey);
    });
  }
  $('btnExtraBack')?.addEventListener('click', () => {
    haptics.tap();
    extra?.leave?.();
    showSeniorHome();
  });
  $('btnFxBack')?.addEventListener('click', () => {
    haptics.tap();
    fx?.leave();
    showSeniorHome();
  });
  $('btnSeniorLogin')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    openAuth();
  });
  $('btnSeniorAuth')?.addEventListener('click', (e) => {
    e.stopPropagation();
    haptics.tap();
    openAuth();
  });
  $('btnCheckersBack')?.addEventListener('click', () => {
    haptics.tap();
    checkers?.leave();
    showSeniorHome();
  });
  $('btnGzBack')?.addEventListener('click', () => {
    haptics.tap();
    gz?.leave();
    showSeniorHome();
  });
  $('btnDsBack')?.addEventListener('click', () => {
    haptics.tap();
    doushou?.leave();
    showSeniorHome();
  });
  $('btnBlBack')?.addEventListener('click', () => {
    haptics.tap();
    billiards?.leave();
    showSeniorHome();
  });
  $('btnDdzToSenior')?.addEventListener('click', () => {
    haptics.tap();
    if (tableState || state) send({ t: 'leave' });
    showSeniorHome();
  });
}

initAudio();
initOrientationGate();
initSettings();
initAuth();
initHall();
initHallTabs();
initSeniorHub();
initVoicePanel();
initTalk();
rtc.init(send, sendBinary);
rtc.onStatus = ({ state }) => {
  if (state === 'connected') updateTalkUI();
  if (state !== 'failed') return;
  try {
    if (sessionStorage.getItem('ddz:rtcFailHint')) return;
    sessionStorage.setItem('ddz:rtcFailHint', '1');
  } catch {}
  toast('语音连接失败：当前网络可能限制了 P2P，需要 TURN 中继', 5200);
};
$('btnFullscreen')?.addEventListener('click', toggleFullscreen);
$('btnFullscreenLobby')?.addEventListener('click', toggleFullscreen);
updateFullscreenUI();
document.addEventListener(
  'pointerdown',
  () => {
    enterImmersiveLandscape();
    audio.unlock();
    voice.warmup();
  },
  { once: true, capture: true }
);
for (const ev of ['pointerdown', 'touchend', 'keydown']) {
  window.addEventListener(ev, () => audio.kick(), { passive: true });
}
// 手机端用户点任意位置时，若还没全屏就再尝试一次（浏览器要求用户手势）
document.addEventListener(
  'click',
  () => {
    if (Date.now() > immersiveWindow) return;
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    if (document.fullscreenElement) return;
    enterImmersiveLandscape();
  },
  true
);
immersiveWindow = Date.now() + 120000;
if (isIosSafari() && !isStandalone()) {
  setTimeout(showIosFullscreenGuide, 1800);
}
setInterval(tick, 250);
showSeniorHome();
connect();

// 大厅阶段就加载 Three.js 场景，开局直接显示 3D，避免 2D→3D 闪切
setTimeout(() => initScene3D(true), 0);

window.__ddzAudio = audio;
window.__ddzVoice = voice;
window.__ddzRtc = rtc;
window.__ddzVoice = voice;
