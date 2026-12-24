// 背景音乐使用本地 MP3：
// - 大厅 / 匹配界面：audio/pm01.mp3
// - 斗地主等对局中：audio/ddz.mp3（原创欢乐棋牌风格配乐）
// - 新增四游戏专属配乐：象棋 audio/xq.mp3、五子棋 audio/gm.mp3、围棋 audio/go.mp3、梭哈 audio/sh.mp3
// 通过 Web Audio 的 MediaElementSource + GainNode 做交叉淡入淡出、
// 静音、语音播报时自动压低；音效仍为实时合成，无额外音频文件。

const STORAGE_KEY = 'ddz:audio';

const TRACK_SRC = {
  lobby: 'audio/pm01.mp3',
  game: 'audio/ddz.mp3',
  xq: 'audio/xq.mp3',
  gm: 'audio/gm.mp3',
  go: 'audio/go.mp3',
  sh: 'audio/sh.mp3'
};
const TRACK_NAMES = Object.keys(TRACK_SRC);
const TRACK_LEVEL = { lobby: 1, game: 1, xq: 0.95, gm: 0.9, go: 0.9, sh: 0.95 };

const BASE_VOLUME = 0.4;
const FADE_STEP = 0.025;
const FADE_INTERVAL = 50;

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.enabled = this.readPref();
    this.started = false;
    this.hidden = false;
    this.ducked = false;
    this.duckUntil = 0;
    this.scene = 'lobby';
    this.levels = Object.fromEntries(TRACK_NAMES.map((n) => [n, 0]));
    this.gains = Object.fromEntries(TRACK_NAMES.map((n) => [n, null]));
    this.tracks = {};
    this.starting = Object.fromEntries(TRACK_NAMES.map((n) => [n, false]));
    this.failing = {};
    this.playing = false;
    this.tickTimer = null;
    this.noiseBuf = null;
    this.tension = 0;
    this.tensionLevel = 0;
    this.nextPulse = 0;
    this.musicFilter = null;

    this.createTracks();
    document.addEventListener('visibilitychange', () => this.onVisibility());
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => this.kick());
      window.addEventListener('pageshow', () => this.kick());
    }
  }

  readPref() {
    try {
      return localStorage.getItem(STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  }

  writePref() {
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
    } catch {}
  }

  createTracks() {
    if (typeof Audio === 'undefined') return;
    for (const [name, src] of Object.entries(TRACK_SRC)) {
      const el = new Audio();
      el.src = src;
      el.loop = true;
      el.preload = 'auto';
      el.volume = 1;
      el.addEventListener('error', () => {
        console.warn('[music] 加载失败:', src);
      });
      this.tracks[name] = el;
    }
  }

  ensure() {
    if (this.ctx) {
      this.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this.enabled = false;
      return false;
    }
    try {
      this.ctx = new AC();
    } catch {
      this.enabled = false;
      return false;
    }

    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    comp.release.value = 0.24;
    comp.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.92;
    this.sfxBus.connect(this.master);

    // 音乐低通：牌局越紧张，高频越通透，并叠加轻微心跳低频。
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 6000;
    this.musicFilter.Q.value = 0.5;
    this.musicFilter.connect(this.master);

    // 把两条 MP3 接入 Web Audio，方便统一控制音量与交叉淡化。
    for (const [name, el] of Object.entries(this.tracks)) {
      try {
        const source = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(this.musicFilter);
        this.gains[name] = gain;
      } catch {
        // 极少数浏览器不支持 MediaElementSource，退化为直接控制 volume
        el.volume = 0;
        this.gains[name] = null;
      }
    }
    return true;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  unlock() {
    this.kick();
  }

  // 每次用户交互都调用：恢复 AudioContext、确保当前场景音乐真正开始播放
  kick() {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    this.resume();
    this.started = true;
    this.ensureTick();
    const el = this.tracks[this.scene];
    if (el && el.paused && !this.starting[this.scene] && this.levels[this.scene] > 0.001) {
      this.play(this.scene);
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.writePref();
    if (this.enabled) {
      if (!this.ensure()) return false;
      this.resume();
      this.started = true;
      this.ensureTick();
      this.kick();
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  setScene(scene) {
    if (!TRACK_SRC[scene]) return;
    this.scene = scene;
    if (this.enabled && this.started && !this.hidden) this.ensureTick();
  }

  duck(on) {
    this.ducked = !!on;
    // 配音/系统播报最长不会超过几秒：自动到期释放，避免按住说话打断导致 duck 卡住永久变小
    this.duckUntil = on ? Date.now() + 6500 : 0;
  }

  // 按住说话结束后的音频恢复：解除压低，并尝试从移动浏览器的通话音量模式切回媒体音量
  recoverAfterTalk() {
    this.ducked = false;
    this.duckUntil = 0;
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {}
    try {
      if (ctx.state === 'running') {
        ctx
          .suspend()
          .then(() => setTimeout(() => {
            try { ctx.resume().catch(() => {}); } catch {}
            this.kick();
          }, 70))
          .catch(() => {});
      }
    } catch {}
  }

  // 0 = 轻松，1 = 残局/炸弹后的高张力
  setTension(level) {
    this.tension = Math.max(0, Math.min(1, Number(level) || 0));
  }

  ensureTick() {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => this.tick(), FADE_INTERVAL);
    this.tick();
  }

  tick() {
    if (this.ducked && this.duckUntil && Date.now() > this.duckUntil) {
      this.ducked = false;
      this.duckUntil = 0;
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
      this.resume();
    }
    const base = this.enabled && this.started && !this.hidden ? BASE_VOLUME : 0;
    const targetVolume = base * (this.ducked ? 0.3 : 1);

    for (const name of TRACK_NAMES) {
      const el = this.tracks[name];
      if (!el) continue;
      const target = this.scene === name ? targetVolume * (TRACK_LEVEL[name] ?? 1) : 0;
      let level = this.levels[name];
      if (target > level) level = Math.min(target, level + FADE_STEP);
      else if (target < level) level = Math.max(target, level - FADE_STEP);
      this.levels[name] = level;

      const gain = this.gains[name];
      if (gain) gain.gain.value = level;
      else el.volume = level;

      if (level > 0.001) {
        if (el.paused && !this.starting[name]) this.play(name);
        if (name === 'game') el.playbackRate = 1 + this.tensionLevel * 0.055;
      } else if (!el.paused) {
        el.pause();
      }
    }

    const current = this.tracks[this.scene];
    this.playing = !!current && !current.paused && this.levels[this.scene] > 0.001;

    // 动态音乐张力：平滑低通与低频心跳
    this.tensionLevel += (this.tension - this.tensionLevel) * 0.04;
    if (this.musicFilter) {
      const freq = 1600 + this.tensionLevel * 18400;
      this.musicFilter.frequency.value += (freq - this.musicFilter.frequency.value) * 0.08;
    }
    if (
      this.ctx &&
      this.scene === 'game' &&
      this.tensionLevel > 0.5 &&
      !this.ducked &&
      this.enabled &&
      this.started &&
      !this.hidden
    ) {
      const now = this.ctx.currentTime;
      if (now >= this.nextPulse) {
        this.nextPulse = now + 1.15 - this.tensionLevel * 0.5;
        this.tone(now, 43, {
          dur: 0.18,
          vol: 0.035 + this.tensionLevel * 0.025,
          type: 'sine',
          bus: this.sfxBus
        });
        this.noise(now, 0.08, 0.02 + this.tensionLevel * 0.02, 110, this.sfxBus);
      }
    } else {
      this.nextPulse = 0;
    }

    if (!this.enabled) {
      const done =
        Object.values(this.levels).every((v) => v <= 0.001) &&
        Object.values(this.tracks).every((el) => el.paused);
      if (done) this.stopTick();
    }
  }

  play(name) {
    const el = this.tracks[name];
    if (!el) return;
    this.starting[name] = true;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.catch(() => {
        // 自动播放被阻止时，等下一次用户点击再试
        this.bindRetry();
      }).finally(() => {
        this.starting[name] = false;
      });
    } else {
      this.starting[name] = false;
    }
  }

  bindRetry() {
    if (this.retryBound) return;
    this.retryBound = true;
    const retry = () => {
      this.retryBound = false;
      if (this.enabled && this.started) {
        this.ensure();
        this.resume();
        this.ensureTick();
      }
    };
    document.addEventListener('pointerdown', retry, { once: true });
    document.addEventListener('keydown', retry, { once: true });
  }

  stopTick() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
  }

  onVisibility() {
    this.hidden = document.hidden;
    if (this.hidden) {
      this.stopTick();
      for (const el of Object.values(this.tracks)) el.pause();
      for (const name of TRACK_NAMES) {
        this.levels[name] = 0;
        const gain = this.gains[name];
        if (gain) gain.gain.value = 0;
        else if (this.tracks[name]) this.tracks[name].volume = 0;
      }
      this.playing = false;
    } else if (this.enabled && this.started) {
      this.kick();
    }
  }

  tone(t, midi, { dur = 0.4, vol = 0.1, type = 'triangle', bus, attack = 0.008, detune = 0, pan = 0 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), t);
    if (detune) o.detune.setValueAtTime(detune, t);

    const g = ctx.createGain();
    const level = Math.max(0.0002, vol);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let node = o;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      o.connect(g).connect(p);
      node = p;
    } else {
      o.connect(g);
      node = g;
    }
    node.connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(t, dur = 0.1, vol = 0.2, frequency = 900, bus) {
    if (!this.noiseBuf) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = frequency;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(bus || this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  // 木质棋子/木鱼敲击：短促带通噪声 + 带轻微下滑的木质共鸣 + 高频泛音，比纯噪声+低音正弦更温润
  woodHit(t, { f = 620, gain = 0.15, dur = 0.11, bright = 0.3, bus } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = bus || this.sfxBus;
    const len = Math.max(64, Math.floor(ctx.sampleRate * 0.09));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const x = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-x * 26) * (1 - x);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200 + bright * 2000;
    bp.Q.value = 1.35;
    const ng = ctx.createGain();
    ng.gain.value = gain * 0.62;
    src.connect(bp).connect(ng).connect(out);
    src.start(t);
    src.stop(t + 0.1);

    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.86, t + dur);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + dur + 0.03);

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(f * 1.62, t);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(gain * 0.26, t + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.62);
    o2.connect(g2).connect(out);
    o2.start(t);
    o2.stop(t + dur + 0.02);
  }

  playSfx(name, variant) {
    if (!this.enabled || !this.ensure()) return;
    this.resume();
    const t = this.ctx.currentTime + 0.01;
    const bus = this.sfxBus;
    const bigPlay = new Set(['straight', 'straight_pair', 'plane', 'plane_single', 'plane_pair', 'four_two_single']);

    switch (name) {
      case 'deal':
        for (let i = 0; i < 5; i++) this.noise(t + i * 0.055, 0.045, 0.1, 2100 + i * 160, bus);
        this.noise(t + 0.03, 0.2, 0.05, 900, bus);
        break;
      case 'select':
        this.noise(t, 0.032, 0.2, 4500, bus);
        this.tone(t, 1420, { dur: 0.045, vol: 0.05, type: 'triangle', bus });
        break;
      case 'deselect':
        this.noise(t, 0.028, 0.15, 3000, bus);
        this.tone(t, 900, { dur: 0.05, vol: 0.04, type: 'triangle', bus });
        break;
      case 'play':
        if (bigPlay.has(variant)) {
          this.noise(t, 0.13, 0.42, 1000, bus);
          this.tone(t, 520, { dur: 0.13, vol: 0.12, type: 'triangle', bus });
          this.tone(t + 0.025, 150, { dur: 0.18, vol: 0.09, type: 'sine', bus });
          this.noise(t + 0.05, 0.16, 0.11, 620, bus);
        } else {
          this.noise(t, 0.06, 0.3, 2200, bus);
          this.tone(t, 880, { dur: 0.06, vol: 0.1, type: 'triangle', bus });
          this.tone(t + 0.015, 210, { dur: 0.09, vol: 0.06, type: 'sine', bus });
        }
        break;
      case 'pass':
        this.tone(t, 196, { dur: 0.16, vol: 0.1, type: 'sine', bus });
        break;
      case 'bid':
        this.tone(t, 523.25, { dur: 0.22, vol: 0.08, type: 'triangle', bus });
        this.tone(t + 0.09, 783.99, { dur: 0.28, vol: 0.07, type: 'triangle', bus });
        break;
      case 'turn':
        this.tone(t, 659.25, { dur: 0.3, vol: 0.045, type: 'sine', bus });
        break;
      case 'bomb':
        this.noise(t, 0.42, 0.34, 220, bus);
        this.tone(t, 48, { dur: 0.65, vol: 0.26, type: 'sine', bus });
        this.tone(t + 0.04, 96, { dur: 0.42, vol: 0.13, type: 'triangle', bus });
        this.noise(t + 0.1, 0.5, 0.12, 900, bus);
        break;
      case 'spring':
        [72, 76, 79, 84, 88].forEach((m, i) =>
          this.tone(t + i * 0.09, m, { dur: 0.55, vol: 0.09, type: 'triangle', bus })
        );
        this.noise(t, 0.5, 0.14, 380, bus);
        break;
      case 'win':
        [72, 76, 79, 84].forEach((m, i) =>
          this.tone(t + i * 0.11, m, { dur: 0.5, vol: 0.09, type: 'triangle', bus })
        );
        break;
      case 'lose':
        [67, 64, 60].forEach((m, i) =>
          this.tone(t + i * 0.14, m, { dur: 0.45, vol: 0.08, type: 'triangle', bus })
        );
        break;
      // 棋类：落子
      case 'move':
        this.noise(t, 0.035, 0.26, 1700, bus);
        this.tone(t, 64, { dur: 0.07, vol: 0.11, type: 'sine', bus });
        this.tone(t + 0.012, 76, { dur: 0.05, vol: 0.05, type: 'triangle', bus });
        break;
      // 棋类：吃子
      case 'capture':
        this.noise(t, 0.05, 0.3, 2600, bus);
        this.tone(t, 72, { dur: 0.08, vol: 0.11, type: 'triangle', bus });
        this.tone(t + 0.07, 79, { dur: 0.12, vol: 0.1, type: 'triangle', bus });
        this.tone(t + 0.07, 52, { dur: 0.14, vol: 0.09, type: 'sine', bus });
        break;
      // 台球：球与球碰撞的清脆声
      case 'click':
        this.noise(t, 0.025, 0.3, 3200, bus);
        this.tone(t, 86, { dur: 0.035, vol: 0.08, type: 'triangle', bus });
        break;
      // 台球：出杆
      case 'cue':
        this.noise(t, 0.045, 0.34, 1900, bus);
        this.tone(t, 48, { dur: 0.08, vol: 0.12, type: 'sine', bus });
        this.tone(t, 88, { dur: 0.04, vol: 0.08, type: 'triangle', bus });
        break;
      // 台球：两球相撞的清脆“嗒”声
      case 'clack':
        this.noise(t, 0.022, 0.32, 3400, bus);
        this.noise(t + 0.006, 0.03, 0.18, 1900, bus);
        this.tone(t, 88, { dur: 0.032, vol: 0.085, type: 'triangle', bus });
        this.tone(t + 0.004, 94, { dur: 0.026, vol: 0.05, type: 'sine', bus });
        break;
      // 台球：撞库边的闷响
      case 'bank':
        this.noise(t, 0.06, 0.22, 420, bus);
        this.tone(t, 50, { dur: 0.085, vol: 0.11, type: 'sine', bus });
        this.tone(t + 0.01, 62, { dur: 0.05, vol: 0.04, type: 'triangle', bus });
        break;
      // 台球：落袋
      case 'pot':
        this.noise(t + 0.03, 0.05, 0.2, 2600, bus);
        this.tone(t, 56, { dur: 0.09, vol: 0.1, type: 'sine', bus });
        this.tone(t + 0.06, 44, { dur: 0.2, vol: 0.13, type: 'sine', bus });
        this.noise(t + 0.05, 0.2, 0.16, 480, bus);
        this.noise(t + 0.09, 0.12, 0.08, 1200, bus);
        break;
      // 犯规 / 判负提示
      case 'foul':
        this.tone(t, 55, { dur: 0.22, vol: 0.11, type: 'sawtooth', bus });
        this.tone(t + 0.14, 50, { dur: 0.3, vol: 0.1, type: 'sawtooth', bus });
        break;
      // 玩家互动动作音效
      case 'naogua': // 脑瓜崩：清脆一弹 + 回弹颤音
        this.noise(t, 0.028, 0.3, 2700, bus);
        this.tone(t, 840, { dur: 0.06, vol: 0.14, type: 'triangle', bus });
        this.tone(t + 0.035, 190, { dur: 0.13, vol: 0.11, type: 'sine', bus });
        this.tone(t + 0.085, 560, { dur: 0.18, vol: 0.07, type: 'sine', bus });
        break;
      case 'qiannian': // 千年杀：破风 + 尖鸣 + 闷响
        this.noise(t, 0.075, 0.3, 3400, bus);
        this.tone(t, 1560, { dur: 0.055, vol: 0.1, type: 'sawtooth', bus });
        this.tone(t + 0.05, 210, { dur: 0.15, vol: 0.13, type: 'triangle', bus });
        this.tone(t + 0.085, 360, { dur: 0.22, vol: 0.055, type: 'sine', bus });
        break;
      case 'dabidao': // 大比兜：响亮耳光 + 低频冲击
        this.noise(t, 0.095, 0.52, 1350, bus);
        this.tone(t, 150, { dur: 0.12, vol: 0.19, type: 'sine', bus });
        this.tone(t + 0.022, 68, { dur: 0.19, vol: 0.12, type: 'triangle', bus });
        this.noise(t + 0.06, 0.18, 0.15, 720, bus);
        break;
      case 'baiyan': // 白眼：无语下滑音
        this.tone(t, 640, { dur: 0.17, vol: 0.09, type: 'triangle', bus });
        this.tone(t + 0.13, 430, { dur: 0.2, vol: 0.08, type: 'triangle', bus });
        this.tone(t + 0.27, 300, { dur: 0.26, vol: 0.07, type: 'sine', bus });
        break;
      case 'pai': // 拍了拍：两下轻拍
        this.noise(t, 0.032, 0.24, 1850, bus);
        this.tone(t, 225, { dur: 0.055, vol: 0.085, type: 'sine', bus });
        this.noise(t + 0.15, 0.032, 0.2, 1650, bus);
        this.tone(t + 0.15, 200, { dur: 0.055, vol: 0.075, type: 'sine', bus });
        break;
      // 象棋：木子轻拿 / 落盘 / 吃子 / 将军 / 胜局
      case 'xq_select':
        this.woodHit(t, { f: 880, gain: 0.065, dur: 0.065, bright: 0.45, bus });
        break;
      case 'xq_move':
        this.woodHit(t, { f: 610, gain: 0.15, dur: 0.11, bright: 0.24, bus });
        this.tone(t + 0.006, 67, { dur: 0.15, vol: 0.03, type: 'sine', bus });
        break;
      case 'xq_capture':
        this.woodHit(t, { f: 490, gain: 0.19, dur: 0.13, bright: 0.32, bus });
        this.woodHit(t + 0.07, { f: 690, gain: 0.13, dur: 0.1, bright: 0.28, bus });
        this.tone(t + 0.01, 55, { dur: 0.17, vol: 0.065, type: 'sine', bus });
        break;
      case 'xq_check':
        this.tone(t, 45, { dur: 0.55, vol: 0.16, type: 'sine', bus });
        this.tone(t, 52, { dur: 0.42, vol: 0.1, type: 'triangle', bus });
        this.tone(t + 0.015, 64, { dur: 0.3, vol: 0.06, type: 'triangle', bus });
        this.noise(t, 0.04, 0.2, 2400, bus);
        this.tone(t + 0.2, 76, { dur: 0.32, vol: 0.075, type: 'triangle', bus });
        this.tone(t + 0.32, 76, { dur: 0.32, vol: 0.05, type: 'triangle', bus });
        break;
      case 'xq_win':
        this.tone(t, 43, { dur: 0.95, vol: 0.17, type: 'sine', bus });
        this.tone(t, 50, { dur: 0.75, vol: 0.1, type: 'triangle', bus });
        this.noise(t, 0.08, 0.22, 800, bus);
        [62, 65, 69, 72, 74, 77, 81].forEach((m, i) =>
          this.tone(t + 0.08 + i * 0.085, m, { dur: 0.55, vol: 0.085, type: 'triangle', bus })
        );
        break;
      case 'xq_lose':
        this.tone(t, 45, { dur: 0.8, vol: 0.13, type: 'sine', bus });
        this.tone(t + 0.12, 43, { dur: 0.9, vol: 0.11, type: 'sine', bus });
        [69, 67, 65, 62].forEach((m, i) =>
          this.tone(t + 0.1 + i * 0.17, m, { dur: 0.5, vol: 0.07, type: 'triangle', bus })
        );
        break;
      // 五子棋 / 围棋：落子 / 提子
      case 'stone':
        this.noise(t, 0.022, 0.36, 3200, bus);
        this.tone(t, 86, { dur: 0.035, vol: 0.1, type: 'triangle', bus });
        this.tone(t, 60, { dur: 0.05, vol: 0.1, type: 'sine', bus });
        break;
      case 'stone_capture':
        this.noise(t, 0.03, 0.32, 2600, bus);
        this.tone(t, 86, { dur: 0.04, vol: 0.09, type: 'triangle', bus });
        this.tone(t + 0.05, 45, { dur: 0.2, vol: 0.1, type: 'sine', bus });
        for (let i = 0; i < 4; i++) {
          const tt = t + 0.08 + i * 0.04;
          this.noise(tt, 0.025, 0.17, 3600 - i * 260, bus);
          this.tone(tt, 88 - i * 3, { dur: 0.032, vol: 0.055, type: 'triangle', bus });
        }
        break;
      // 梭哈：筹码 / 全下 / 发牌
      case 'chip':
        this.noise(t, 0.02, 0.24, 4200, bus);
        this.tone(t, 96, { dur: 0.05, vol: 0.06, type: 'sine', bus });
        this.tone(t + 0.035, 103, { dur: 0.07, vol: 0.05, type: 'triangle', bus });
        this.noise(t + 0.06, 0.03, 0.16, 3000, bus);
        break;
      case 'allin':
        this.noise(t, 0.08, 0.3, 900, bus);
        this.tone(t, 43, { dur: 0.22, vol: 0.16, type: 'sine', bus });
        for (let i = 0; i < 6; i++) {
          const tt = t + 0.045 + i * 0.042;
          this.noise(tt, 0.022, 0.2, 4300 - i * 180, bus);
          this.tone(tt, 98 - i * 2, { dur: 0.04, vol: 0.05, type: 'triangle', bus });
        }
        break;
      case 'card':
        this.noise(t, 0.035, 0.3, 2600, bus);
        this.noise(t + 0.03, 0.05, 0.14, 1400, bus);
        this.tone(t + 0.01, 84, { dur: 0.03, vol: 0.05, type: 'triangle', bus });
        break;
      default:
        break;
    }
  }
}

export const audio = new AudioEngine();
