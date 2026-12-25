// 角色语音：播放 public/audio/voices/<角色>/<语音id>.mp3。
// 使用 Web Audio 解码播放，保证其他玩家发言时也能绕过自动播放限制；
// 仅在系统提示（如“语音播报已开启”）才使用浏览器 TTS 兜底。

import { audio } from './audio.js';
import { characterById, CHARACTERS } from './shared/characters.js';

const STORAGE_KEY = 'ddz:speech';

const LINE_IDS = [
  'sample',
  'hurry',
  'fight',
  'praise',
  'grab',
  'pass',
  'cantbeat',
  'bomb',
  'rocket',
  'stable',
  'thanks',
  'again',
  'roast_praise',
  'roast_pass',
  'roast_cantbeat',
  'roast_bomb',
  'start',
  'type_single',
  'type_pair',
  'type_trio',
  'type_trio_single',
  'type_trio_pair',
  'type_straight',
  'type_straight_pair',
  'type_plane',
  'type_plane_single',
  'type_plane_pair',
  'type_four_two_single',
  'type_four_two_pair'
];

class VoiceEngine {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voice = null;
    this.enabled = this.readPref();
    this.currentAudio = null;
    this.currentSource = null;
    this.playToken = 0;
    this.buffers = new Map();
    this.pending = new Map();
    this.warmStarted = false;
    this.lastPlayed = '';
    this.refresh();
    if (this.synth) {
      const handler = () => this.refresh();
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', handler);
      } else {
        this.synth.onvoiceschanged = handler;
      }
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

  refresh() {
    if (!this.synth) return;
    let list = [];
    try {
      list = this.synth.getVoices() || [];
    } catch {
      list = [];
    }
    this.voice =
      list.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
      list.find((v) => /^zh/i.test(v.lang)) ||
      list.find((v) => /chinese|中文|普通话/i.test(`${v.name} ${v.lang}`)) ||
      null;
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.writePref();
    if (!this.enabled) {
      this.stopAudio();
      if (this.synth) {
        try {
          this.synth.cancel();
        } catch {}
      }
      audio.duck(false);
    } else {
      this.warmup();
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  stopAudio() {
    this.playToken += 1;
    const src = this.currentSource;
    if (src) {
      this.currentSource = null;
      try {
        src.onended = null;
        src.stop();
      } catch {}
    }
    const au = this.currentAudio;
    if (au) {
      this.currentAudio = null;
      try {
        au.onended = null;
        au.onerror = null;
        au.pause();
      } catch {}
    }
    audio.duck(false);
  }

  lineUrl(characterId, lineId) {
    const c = characterById(characterId).id;
    return new URL(`audio/voices/${c}/${lineId}.mp3?v=119`, document.baseURI).href;
  }

  async loadBuffer(characterId, lineId) {
    const c = characterById(characterId).id;
    const key = `${c}/${lineId}`;
    if (this.buffers.has(key)) return this.buffers.get(key);
    if (this.pending.has(key)) return this.pending.get(key);

    const task = (async () => {
      const res = await fetch(this.lineUrl(c, lineId), { cache: 'force-cache' });
      if (!res.ok) throw new Error(`voice http ${res.status}`);
      const data = await res.arrayBuffer();
      const ctx = audio.ctx;
      if (!ctx) throw new Error('audio context unavailable');
      const buf = await ctx.decodeAudioData(data);
      this.buffers.set(key, buf);
      return buf;
    })();
    this.pending.set(key, task);
    try {
      return await task;
    } finally {
      this.pending.delete(key);
    }
  }

  // 首次交互后后台预加载所有角色语音，避免其他玩家发言时等待网络
  warmup() {
    if (this.warmStarted || !this.enabled) return;
    if (!audio.ensure()) return;
    this.warmStarted = true;
    audio.resume();
    const tasks = [];
    for (const c of CHARACTERS) {
      for (const id of LINE_IDS) tasks.push([c.id, id]);
    }
    let index = 0;
    const worker = async () => {
      while (index < tasks.length) {
        const [cid, lineId] = tasks[index++];
        try {
          await this.loadBuffer(cid, lineId);
        } catch {}
      }
    };
    for (let n = 0; n < 4; n++) worker();
  }

  playBuffer(buffer, token) {
    if (token !== this.playToken) return false;
    const ctx = audio.ctx;
    if (!ctx) return false;
    audio.resume();
    let src = null;
    try {
      src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = 0.95;
      src.connect(gain);
      gain.connect(audio.master || ctx.destination);
      this.currentSource = src;
      audio.duck(true);
      src.onended = () => {
        if (this.currentSource === src) {
          this.currentSource = null;
          audio.duck(false);
        }
      };
      src.start(0);
      return true;
    } catch {
      if (src && this.currentSource === src) this.currentSource = null;
      audio.duck(false);
      return false;
    }
  }

  playHtmlFallback(characterId, lineId, token) {
    if (token !== this.playToken) return false;
    const c = characterById(characterId).id;
    let au;
    try {
      au = new Audio(this.lineUrl(c, lineId));
    } catch {
      return false;
    }
    au.preload = 'auto';
    au.volume = 0.95;
    this.currentAudio = au;
    audio.duck(true);
    let released = false;
    let guard = null;
    const release = () => {
      if (released) return;
      released = true;
      if (guard) clearTimeout(guard);
      if (this.currentAudio === au) this.currentAudio = null;
      audio.duck(false);
    };
    au.onended = release;
    au.onerror = release;
    guard = setTimeout(() => {
      if (!released && au.paused) release();
    }, 4000);
    const p = au.play();
    if (p && typeof p.catch === 'function') p.catch(() => release());
    return true;
  }

  /**
   * 播放角色独立配音。不会再退化为浏览器 TTS；
   * 文件缺失时只尝试 HTMLAudio 兜底，仍失败则静默。
   */
  playLine(characterId, lineId) {
    if (!this.enabled || !lineId) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    this.stopAudio();
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {}
    }

    const c = characterById(characterId).id;
    const token = this.playToken;
    this.lastPlayed = this.lineUrl(c, lineId);

    if (audio.ensure && audio.ensure()) {
      audio.resume();
      const key = `${c}/${lineId}`;
      const start = (buf) => {
        if (token !== this.playToken) return;
        if (!this.playBuffer(buf, token)) this.playHtmlFallback(c, lineId, token);
      };
      if (this.buffers.has(key)) {
        start(this.buffers.get(key));
      } else {
        this.loadBuffer(c, lineId)
          .then(start)
          .catch(() => {
            if (token === this.playToken) this.playHtmlFallback(c, lineId, token);
          });
      }
      return true;
    }
    return this.playHtmlFallback(c, lineId, token);
  }

  playSample(characterId) {
    const c = characterById(characterId);
    return this.playLine(c.id, 'sample');
  }

  // 仅用于系统提示（非角色台词）；角色语音一律走 playLine 的 MP3
  speak(text, characterId) {
    if (!this.enabled || !text || !this.synth) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      this.stopAudio();
      this.synth.cancel();
      if (!this.voice) this.refresh();
      const style = characterById(characterId);
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'zh-CN';
      utter.rate = style.rate || 1.03;
      utter.pitch = style.pitch || 1.02;
      utter.volume = 0.95;
      if (this.voice) utter.voice = this.voice;

      audio.duck(true);
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        audio.duck(false);
      };
      utter.onend = release;
      utter.onerror = release;
      const guard = Math.min(12000, 1400 + String(text).length * 260);
      setTimeout(release, guard);

      this.synth.speak(utter);
    } catch {
      audio.duck(false);
    }
  }
}

export const voice = new VoiceEngine();
