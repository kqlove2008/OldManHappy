// 实时语音聊天：按住按钮 / V 键临时开麦。
// 使用 WebSocket 二进制帧转发 16kHz 单声道 PCM，不依赖 WebRTC / NAT / TURN，
// 只要双方能连上游戏服务器，就能互相听到。
//
// 注意：浏览器只在 HTTPS 或 localhost 下允许使用麦克风。

const TARGET_RATE = 16000;
const CHUNK = 4096;

class VoiceChat {
  constructor() {
    this.sendJson = null;
    this.sendBinary = null;
    this.humanSeats = new Set();
    this.roomId = null;
    this.you = null;
    this.talking = false;
    this.connecting = false;
    this.wanted = false;
    this.localStream = null;
    this.source = null;
    this.processor = null;
    this.silent = null;
    this.nextAt = new Map();
    this.lastError = null;
  }

  init(sendJson, sendBinary) {
    this.sendJson = sendJson;
    this.sendBinary = sendBinary;
  }

  get secure() {
    return !!(
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      window.isSecureContext
    );
  }

  configure(state) {
    if (!state) return;
    if (this.roomId !== state.roomId) {
      this.reset(false);
      this.roomId = state.roomId;
    }
    this.you = state.you;
    this.humanSeats = new Set(
      (state.players || []).filter((p) => !p.isBot && p.seat !== state.you).map((p) => p.seat)
    );
  }

  hasPeers() {
    return this.humanSeats.size > 0;
  }

  connectedCount() {
    // 服务器中继模式：有人在线即可用
    return this.humanSeats.size;
  }

  status() {
    return {
      mode: 'relay',
      secure: this.secure,
      talking: this.talking,
      mic: !!this.localStream,
      peers: this.humanSeats.size,
      lastError: this.lastError
    };
  }

  async startTalk() {
    if (this.talking) return true;
    if (!this.secure) {
      const err = new Error('INSECURE');
      err.code = 'INSECURE';
      err.name = 'SecurityError';
      throw err;
    }
    if (!this.hasPeers()) {
      const err = new Error('NO_PEER');
      err.code = 'NO_PEER';
      err.name = 'NoPeerError';
      throw err;
    }
    if (this.connecting) return false;
    this.connecting = true;
    this.wanted = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },
        video: false
      });
      if (!this.wanted || !this.hasPeers()) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.localStream = stream;
      this.startRelay(stream);
      this.talking = true;
      this.lastError = null;
      if (this.sendJson) this.sendJson({ t: 'rtcState', on: true });
      return true;
    } catch (err) {
      this.lastError = err;
      const e = new Error((err && err.name) || 'MIC_ERROR');
      e.code = 'MIC_ERROR';
      e.name = (err && err.name) || 'MIC_ERROR';
      e.detail = (err && err.message) || '';
      throw e;
    } finally {
      this.connecting = false;
    }
  }

  startRelay(stream) {
    const ctx = window.AudioContext || window.webkitAudioContext;
    const audio = window.__ddzAudio;
    const actx = audio && audio.ctx ? audio.ctx : new ctx();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    audio && audio.resume && audio.resume();

    const source = actx.createMediaStreamSource(stream);
    const processor = actx.createScriptProcessor(CHUNK, 1, 1);
    const silent = actx.createGain();
    silent.gain.value = 0;

    processor.onaudioprocess = (e) => {
      if (!this.talking && !this.localStream) return;
      const input = e.inputBuffer.getChannelData(0);
      const pcm = this.downsample(input, actx.sampleRate, TARGET_RATE);
      if (!pcm || !pcm.length) return;
      if (this.sendBinary) this.sendBinary(pcm.buffer);
    };

    source.connect(processor);
    processor.connect(silent);
    silent.connect(actx.destination);

    this.source = source;
    this.processor = processor;
    this.silent = silent;
  }

  downsample(input, inRate, outRate) {
    if (outRate >= inRate) {
      const out = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        out[i] = Math.max(-1, Math.min(1, input[i])) * 0x7fff;
      }
      return out;
    }
    const ratio = inRate / outRate;
    const len = Math.floor(input.length / ratio);
    const out = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
        count += 1;
      }
      const v = count ? sum / count : 0;
      out[i] = Math.max(-1, Math.min(1, v)) * 0x7fff;
    }
    return out;
  }

  receiveBinary(buffer) {
    if (!buffer || buffer.byteLength < 3) return;
    if ((buffer.byteLength - 1) % 2 !== 0) return;
    const view = new Uint8Array(buffer);
    const seat = view[0];
    // 只处理其他座位的语音
    if (seat === this.you) return;
    // 服务器前缀占 1 字节，Int16Array 要求 2 字节对齐，必须先复制到新缓冲区
    const pcmBytes = new Uint8Array(buffer, 1);
    const aligned = new Uint8Array(pcmBytes.length);
    aligned.set(pcmBytes);
    const pcm = new Int16Array(aligned.buffer);
    if (!pcm.length) return;

    const audio = window.__ddzAudio;
    const ctx = audio && audio.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    audio && audio.resume && audio.resume();

    const ab = ctx.createBuffer(1, pcm.length, TARGET_RATE);
    const data = ab.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) data[i] = pcm[i] / 0x8000;

    const src = ctx.createBufferSource();
    src.buffer = ab;
    const gain = ctx.createGain();
    gain.gain.value = 1.0;
    src.connect(gain);
    gain.connect(audio.master || ctx.destination);

    const now = ctx.currentTime;
    let at = this.nextAt.get(seat) || 0;
    if (at < now + 0.03) at = now + 0.06;
    // 延迟累积过多时丢弃一点，避免越听越滞后
    if (at > now + 0.55) at = now + 0.08;
    this.nextAt.set(seat, at + ab.duration);
    try {
      src.start(at);
    } catch {}
  }

  stopTalk() {
    this.wanted = false;
    const wasActive = this.talking || !!this.localStream || !!this.processor;
    if (!wasActive) return;
    this.talking = false;
    if (this.processor) {
      try {
        this.processor.onaudioprocess = null;
        this.processor.disconnect();
      } catch {}
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {}
    }
    if (this.silent) {
      try {
        this.silent.disconnect();
      } catch {}
    }
    this.processor = null;
    this.source = null;
    this.silent = null;
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
    }
    this.localStream = null;
    this.nextAt.clear();
    if (this.sendJson) this.sendJson({ t: 'rtcState', on: false });
    // 松开麦克风后：恢复背景音乐音量，并尝试把移动端音频会话从通话音量切回媒体音量
    try {
      window.__ddzAudio?.recoverAfterTalk?.();
    } catch {}
  }

  reset(notify = true) {
    if (notify && this.talking && this.sendJson) this.sendJson({ t: 'rtcState', on: false });
    const wasActive = this.talking || !!this.localStream || !!this.processor;
    this.talking = false;
    this.wanted = false;
    this.connecting = false;
    if (this.processor) {
      try {
        this.processor.onaudioprocess = null;
        this.processor.disconnect();
      } catch {}
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {}
    }
    if (this.silent) {
      try {
        this.silent.disconnect();
      } catch {}
    }
    this.processor = null;
    this.source = null;
    this.silent = null;
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
    }
    this.localStream = null;
    this.nextAt.clear();
    this.humanSeats.clear();
    this.roomId = null;
    this.you = null;
    if (wasActive) {
      try { window.__ddzAudio?.recoverAfterTalk?.(); } catch {}
    }
  }
}

export const rtc = new VoiceChat();
