// 手机线性马达触觉反馈：不支持 vibration API 的设备自动静默。
const STORAGE_KEY = 'ddz:haptics';

function readPref() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

class Haptics {
  constructor() {
    this.enabled = readPref();
    this.supported =
      typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    this.lastAt = 0;
  }

  setEnabled(on) {
    this.enabled = !!on;
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
    } catch {}
    if (!this.enabled && this.supported) navigator.vibrate(0);
    return this.enabled;
  }

  pulse(pattern, minGap = 0) {
    if (!this.enabled || !this.supported) return;
    const now = performance.now();
    if (minGap && now - this.lastAt < minGap) return;
    this.lastAt = now;
    try {
      navigator.vibrate(pattern);
    } catch {}
  }

  tap() {
    this.pulse(6, 40);
  }

  select() {
    this.pulse(8, 45);
  }

  deselect() {
    this.pulse(5, 45);
  }

  play() {
    this.pulse(12);
  }

  warn() {
    this.pulse([0, 18, 28, 18]);
  }

  bomb() {
    this.pulse([0, 55, 35, 90, 25, 130]);
  }

  win() {
    this.pulse([0, 28, 45, 28, 45, 85]);
  }

  lose() {
    this.pulse([0, 70, 50, 110]);
  }
}

export const haptics = new Haptics();
