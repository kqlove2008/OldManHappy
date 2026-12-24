#!/usr/bin/env python3
"""生成新增四游戏（象棋/五子棋/围棋/梭哈）的背景音乐 MP3。

用法：python tools/gen_extra_music.py [输出目录，默认 public/audio]
依赖：numpy、ffmpeg（libmp3lame）。所有音乐为脚本合成的循环曲，不依赖外部素材。
"""
import math
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100


def midi(n):
    return 440.0 * (2.0 ** ((n - 69) / 12.0))


def place(buf, sig, start, gain=1.0, pan=0.0):
    """把单声道片段按 pan(-1..1) 叠加进立体声循环缓冲；超出末尾自动绕回开头，保证循环无缝。"""
    n = buf.shape[1]
    l_gain = math.cos((pan + 1.0) * math.pi / 4.0) * gain * 1.12
    r_gain = math.sin((pan + 1.0) * math.pi / 4.0) * gain * 1.12
    s = int(round(start)) % n
    i = 0
    ln = len(sig)
    while i < ln:
        take = min(ln - i, n - s)
        seg = sig[i:i + take]
        buf[0, s:s + take] += seg * l_gain
        buf[1, s:s + take] += seg * r_gain
        i += take
        s = 0


def add_reverb(buf, wet=0.22, taps=((0.093, 0.42), (0.181, 0.30), (0.277, 0.22), (0.409, 0.15), (0.593, 0.10))):
    out = buf.copy()
    for delay, g in taps:
        d = int(delay * SR)
        out[0] += np.roll(buf[0], d) * wet * g
        out[1] += np.roll(buf[1], d * 1.03) * wet * g
        out[1] += np.roll(buf[0], d * 0.97) * wet * g * 0.35
        out[0] += np.roll(buf[1], d * 1.04) * wet * g * 0.35
    return out


# ---------------------------------------------------------------------------
# 音色合成
# ---------------------------------------------------------------------------
def pluck(f, dur=2.4, bright=0.82, decay=1.7, seed=0, amp=0.9):
    """古筝/琵琶/古琴类拨弦：多谐波指数衰减 + 起音噪声。"""
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for k in range(1, 11):
        fk = f * k * (1.0 + 0.00035 * k * k)
        if fk > 11000:
            break
        g = (bright ** (k - 1)) / (k ** 0.95)
        sig += g * np.sin(2 * np.pi * fk * t + 0.37 * k) * np.exp(-t * (decay + 0.42 * (k - 1)))
    rs = np.random.RandomState(seed + int(f * 7) % 9973)
    click = rs.randn(n) * np.exp(-t * 110.0) * 0.12
    sig = (sig + click) * (1.0 - np.exp(-t * 520.0))
    # 轻微揉弦
    sig *= 1.0 + 0.04 * np.sin(2 * np.pi * 5.1 * t) * np.minimum(1.0, t * 3.0)
    edge = np.minimum(1.0, (dur - t) * 14.0)
    sig *= np.maximum(0.0, edge)
    peak = np.max(np.abs(sig)) + 1e-9
    return sig / peak * amp


def flute(f, dur=1.8, vib=5.1, vib_depth=0.006, breath=0.03, seed=0, amp=0.5):
    """笛子/箫：基频 + 谐波 + 气息噪声 + 延迟颤音。"""
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    vib_env = np.clip((t - 0.22) / 0.55, 0.0, 1.0)
    inst = f * (1.0 + vib_depth * vib_env * np.sin(2 * np.pi * vib * t))
    ph = 2 * np.pi * np.cumsum(inst) / SR
    sig = np.sin(ph) + 0.34 * np.sin(2 * ph + 0.4) + 0.15 * np.sin(3 * ph + 0.9) + 0.05 * np.sin(4 * ph)
    rs = np.random.RandomState(seed + int(f) % 1000)
    noise = np.convolve(rs.randn(n), np.ones(9) / 9.0, mode='same')
    sig += noise * breath * 8.0
    env = np.minimum(1.0, t / 0.075) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.16))
    env *= 0.88 + 0.12 * np.sin(np.pi * np.clip(t / dur, 0, 1))
    return sig * env * amp * 0.55


def bass(f, dur=1.4, decay=2.0, seed=0, amp=0.9):
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) + 0.42 * np.sin(2 * np.pi * 2 * f * t + 0.2) + 0.16 * np.sin(2 * np.pi * 3 * f * t)
    rs = np.random.RandomState(seed)
    click = rs.randn(n) * np.exp(-t * 160.0) * 0.08
    sig = (sig + click) * (1.0 - np.exp(-t * 70.0)) * np.exp(-t * decay)
    sig *= np.minimum(1.0, np.maximum(0.0, (dur - t) * 12.0))
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def pad(freqs, dur, attack=1.4, release=1.8, seed=0, amp=0.4, lfo=0.13):
    """铺底氛围和声：多路轻微失谐正弦波 + 慢速呼吸。"""
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    sig = np.zeros(n)
    rs = np.random.RandomState(seed)
    for f in freqs:
        for det, w, ph0 in ((-0.004, 0.55, 0.0), (0.0, 0.7, 0.8), (0.0045, 0.5, 1.9), (0.008, 0.28, 2.7)):
            ff = f * (1.0 + det)
            p0 = ph0 + rs.rand() * 0.4
            sig += w * (np.sin(2 * np.pi * ff * t + p0) + 0.22 * np.sin(2 * np.pi * 2 * ff * t + p0 * 0.7) + 0.08 * np.sin(2 * np.pi * 3 * ff * t))
    env = np.minimum(1.0, t / max(0.05, attack)) * np.minimum(1.0, np.maximum(0.0, (dur - t) / max(0.05, release)))
    env = 0.5 - 0.5 * np.cos(np.pi * env)
    env *= 0.86 + 0.14 * np.sin(2 * np.pi * lfo * t + rs.rand() * 6.28)
    sig *= env
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def woodblock(f=520.0, dur=0.16, seed=0, amp=0.7):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rs = np.random.RandomState(seed)
    sig = (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.37 * t + 0.4)) * np.exp(-t * 58.0)
    sig += rs.randn(n) * np.exp(-t * 260.0) * 0.4
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def woodfish(f=190.0, dur=0.3, amp=0.8):
    """木鱼/小磬：较短促的低沉共鸣。"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.94 * t) * np.exp(-t * 30.0)) * np.exp(-t * 24.0)
    sig += np.random.RandomState(int(f)).randn(n) * np.exp(-t * 300.0) * 0.18
    return sig * amp


def gong(f0=98.0, dur=5.0, amp=0.8):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.zeros(n)
    for ratio, g, d, ph in ((1.0, 0.85, 0.62, 0.0), (1.48, 0.46, 0.86, 0.4), (2.03, 0.34, 1.12, 1.2), (2.74, 0.24, 1.45, 2.1), (3.76, 0.16, 1.9, 0.7), (5.18, 0.1, 2.5, 1.7)):
        sig += g * np.sin(2 * np.pi * f0 * ratio * t + ph) * np.exp(-t * d)
    sig *= 1.0 - np.exp(-t * 55.0)
    sig *= np.minimum(1.0, np.maximum(0.0, (dur - t) * 6.0))
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def bell(f=880.0, dur=3.0, amp=0.4):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3.5) + 0.25 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 6.0)) * np.exp(-t * 2.2)
    sig *= 1.0 - np.exp(-t * 900.0)
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def shaker(dur=0.09, amp=0.3, seed=0, tone=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rs = np.random.RandomState(seed)
    noise = rs.randn(n)
    noise = noise - np.convolve(noise, np.ones(5) / 5.0, mode='same')
    env = np.minimum(1.0, t / 0.006) * np.exp(-t * (38.0 - tone * 12.0))
    return noise * env * amp * 0.6


def brush_snare(dur=0.24, amp=0.5, seed=0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rs = np.random.RandomState(seed)
    noise = rs.randn(n)
    noise = np.convolve(noise, np.ones(7) / 7.0, mode='same')
    env = (1.0 - np.exp(-t / 0.035)) * np.exp(-t * 18.0)
    body = np.sin(2 * np.pi * 185.0 * t) * np.exp(-t * 28.0) * 0.22
    return (noise * 0.9 + body) * env * amp


def epiano(f, dur=1.8, amp=0.5, seed=0):
    """电钢琴/风琴感的 FM 音色，用于梭哈。"""
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    idx = 1.9 * np.exp(-t * 4.5) + 0.35
    ph = 2 * np.pi * f * t
    sig = np.sin(ph + idx * np.sin(2 * np.pi * 2 * f * t + 0.3)) + 0.34 * np.sin(2 * ph) * np.exp(-t * 2.0)
    sig *= (1.0 - np.exp(-t * 240.0)) * np.exp(-t * 1.75)
    sig *= np.minimum(1.0, np.maximum(0.0, (dur - t) * 18.0))
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def sax(f, dur=1.2, amp=0.42, seed=0):
    n = max(16, int(dur * SR))
    t = np.arange(n) / SR
    vib_env = np.clip((t - 0.16) / 0.4, 0, 1)
    inst = f * (1.0 + 0.007 * vib_env * np.sin(2 * np.pi * 5.2 * t))
    ph = 2 * np.pi * np.cumsum(inst) / SR
    sig = np.sin(ph) + 0.62 * np.sin(2 * ph + 0.3) + 0.42 * np.sin(3 * ph + 0.7) + 0.26 * np.sin(4 * ph + 0.2) + 0.14 * np.sin(5 * ph + 1.1)
    rs = np.random.RandomState(seed + int(f) % 500)
    breath = np.convolve(rs.randn(n), np.ones(11) / 11.0, mode='same')
    sig += breath * 0.2
    env = np.minimum(1.0, t / 0.055) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.11))
    sig *= env
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def stage(buf, drive=1.25, peak=0.86):
    out = add_reverb(buf, wet=0.22)
    out = np.tanh(out * drive) / np.tanh(drive)
    m = np.max(np.abs(out)) + 1e-9
    return out / m * peak


def find_ffmpeg():
    env = os.environ.get('FFMPEG_BIN')
    if env and os.path.exists(env):
        return env
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and os.path.exists(exe):
            return exe
    except Exception:
        pass
    return 'ffmpeg'


def write_mp3(buf, out_path, bitrate='128k'):
    """用 ffmpeg 编码 MP3；先写到 ASCII 临时目录，再复制到目标路径，避免 Windows 中文路径问题。"""
    import shutil
    pcm = np.clip(buf.T, -1.0, 1.0)
    data = (pcm * 32767.0).astype(np.int16)
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, 'm.wav')
        mp3 = os.path.join(td, 'm.mp3')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(data.tobytes())
        subprocess.run(
            [find_ffmpeg(), '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', bitrate, '-ar', str(SR), '-ac', '2', mp3],
            check=True
        )
        shutil.copyfile(mp3, out_path)


def new_track(bpm, bars, beats_per_bar=4):
    beat = 60.0 / bpm
    total = int(round(bars * beats_per_bar * beat * SR))
    return np.zeros((2, total)), beat, total


def bt(beat_sec, beat):
    return beat * beat_sec * SR


# ---------------------------------------------------------------------------
# 一、象棋：楚河汉界（D 羽调式五声：D F G A C，古筝 + 笛子 + 鼓点 + 铜锣）
# ---------------------------------------------------------------------------
def gen_xq():
    bpm = 84
    bars = 16
    buf, beat, total = new_track(bpm, bars)

    # 低音长音铺底（每 4 小节一段，循环内自然衔接）
    pad_freqs = [midi(38), midi(45), midi(50), midi(57)]  # D2 A2 D3 A3
    for i in range(4):
        seg = pad(pad_freqs, (4 * 4 * beat) + 0.8, attack=0.9, release=1.4, seed=100 + i, amp=0.20)
        place(buf, seg, bt(beat, i * 16), gain=1.0, pan=0.0)
    for i in range(4):
        seg = pad([midi(53), midi(57), midi(62)], (2 * 4 * beat) + 0.6, attack=0.8, release=1.2, seed=140 + i, amp=0.10)
        place(buf, seg, bt(beat, i * 16 + 8), gain=1.0, pan=0.18 if i % 2 else -0.18)

    # 古筝分解和弦：每小节 8 个八分音符
    patterns = [
        [50, 57, 62, 65, 69, 65, 62, 57],
        [50, 57, 62, 65, 72, 69, 65, 62],
        [53, 60, 65, 69, 72, 69, 65, 60],
        [50, 57, 62, 65, 69, 67, 65, 62],
        [55, 62, 67, 70, 74, 70, 67, 62],
        [48, 55, 60, 64, 67, 64, 60, 55],
        [50, 57, 62, 65, 69, 65, 62, 57],
        [50, 57, 62, 69, 65, 62, 57, 50],
    ]
    for bar in range(bars):
        pat = patterns[bar % 8]
        for i, m in enumerate(pat):
            t = bt(beat, bar * 4 + i * 0.5)
            g = 0.30 if i % 4 == 0 else (0.22 if i % 2 == 0 else 0.17)
            seed = bar * 31 + i * 7
            place(buf, pluck(midi(m), dur=1.7, bright=0.80, decay=2.4, seed=seed, amp=0.9), t + (0.012 * (i % 2)), gain=g, pan=-0.28 + 0.06 * (i % 4))
            if i in (0, 4):
                place(buf, pluck(midi(m - 12 if m - 12 >= 38 else m), dur=1.4, bright=0.62, decay=3.4, seed=seed + 3, amp=0.9), t, gain=0.22, pan=0.1)

    # 低音
    bass_roots = [38, 38, 41, 38, 43, 36, 38, 38, 38, 41, 43, 38, 43, 41, 38, 38]
    for bar, r in enumerate(bass_roots):
        place(buf, bass(midi(r), dur=1.9, decay=1.6, seed=bar, amp=0.9), bt(beat, bar * 4), gain=0.24 if bar % 2 == 0 else 0.19, pan=0.0)
        place(buf, bass(midi(r + 7 if r < 40 else r - 5), dur=1.2, decay=2.2, seed=bar + 50, amp=0.9), bt(beat, bar * 4 + 2.5), gain=0.14, pan=0.0)

    # 笛子主旋律（每项：(小节内起始拍, midi, 拍数)）
    melody = [
        # 前 8 小节
        (0, 69, 1.5), (1.5, 72, 0.5), (2, 74, 2),
        (4, 72, 1), (5, 69, 1), (6, 67, 1), (7, 65, 1),
        (8, 62, 1.5), (9.5, 65, 0.5), (10, 67, 1), (11, 69, 1),
        (12, 72, 2), (14, 69, 1), (15, 67, 1),
        (16, 65, 1), (17, 67, 0.5), (17.5, 69, 0.5), (18, 72, 1), (19, 74, 1),
        (20, 77, 1.5), (21.5, 74, 0.5), (22, 72, 1), (23, 69, 1),
        (24, 67, 1), (25, 69, 1), (26, 72, 1), (27, 74, 1),
        (28, 74, 3), (31, 69, 0.5), (31.5, 72, 0.5),
        # 后 8 小节（变奏）
        (32, 74, 1), (33, 77, 1), (34, 74, 0.5), (34.5, 72, 0.5), (35, 69, 1),
        (36, 67, 1.5), (37.5, 69, 0.5), (38, 72, 2),
        (40, 69, 1), (41, 72, 1), (42, 74, 0.5), (42.5, 72, 0.5), (43, 69, 1),
        (44, 67, 1), (45, 65, 1), (46, 62, 2),
        (48, 65, 1), (49, 67, 1), (50, 69, 1), (51, 72, 1),
        (52, 74, 1.5), (53.5, 72, 0.5), (54, 69, 1), (55, 67, 1),
        (56, 69, 1), (57, 72, 1), (58, 74, 1), (59, 72, 1),
        (60, 74, 2), (62, 69, 1), (63, 62, 1),
    ]
    for idx, (b, m, d) in enumerate(melody):
        dur = d * beat
        sig = flute(midi(m), dur=dur + 0.28, vib=5.0, vib_depth=0.0055, breath=0.028, seed=idx, amp=0.52)
        place(buf, sig, bt(beat, b), gain=0.62, pan=0.16)
        # 笛声泛音叠一层更轻的高八度，增加穿透力
        if d >= 1.5:
            sig2 = flute(midi(m + 12), dur=dur + 0.18, vib=5.0, vib_depth=0.004, breath=0.02, seed=idx + 900, amp=0.3)
            place(buf, sig2, bt(beat, b), gain=0.22, pan=0.3)

    # 打击：木鱼/小鼓点 + 每 4 小节铜锣
    for bar in range(bars):
        place(buf, woodfish(190, 0.32, 0.75), bt(beat, bar * 4), gain=0.22, pan=-0.12)
        place(buf, woodfish(228, 0.22, 0.55), bt(beat, bar * 4 + 2), gain=0.13, pan=0.14)
        if bar % 4 == 3:
            for k, off in enumerate((2.5, 3.0, 3.5)):
                place(buf, woodblock(620 + 90 * k, 0.13, bar * 10 + k, 0.6), bt(beat, bar * 4 + off), gain=0.16, pan=0.2 - 0.2 * k)
        if bar % 2 == 1:
            place(buf, woodblock(760, 0.1, bar, 0.5), bt(beat, bar * 4 + 1.5), gain=0.08, pan=0.22)
    for bar in (0, 8):
        place(buf, gong(92, 5.2, 0.85), bt(beat, bar * 4), gain=0.30, pan=0.0)
    place(buf, gong(92, 3.6, 0.7), bt(beat, 15 * 4 + 3), gain=0.18, pan=0.0)
    return stage(buf, drive=1.16, peak=0.86)


# ---------------------------------------------------------------------------
# 二、五子棋：松风落子（G 宫五声：G A B D E，古筝 + 竹笛 + 轻木鱼）
# ---------------------------------------------------------------------------
def gen_gm():
    bpm = 72
    bars = 16
    buf, beat, total = new_track(bpm, bars)
    # 和声铺底
    for i in range(4):
        place(buf, pad([midi(43), midi(50), midi(55), midi(62)], 4 * 4 * beat + 0.8, attack=1.2, release=1.6, seed=200 + i, amp=0.15), bt(beat, i * 16))
        place(buf, pad([midi(55), midi(59), midi(62), midi(67)], 4 * 4 * beat + 0.6, attack=1.4, release=1.6, seed=220 + i, amp=0.08), bt(beat, i * 16), pan=0.2 if i % 2 else -0.2)

    patterns = [
        [43, 50, 55, 59, 62, 67, 62, 59],
        [45, 52, 57, 60, 64, 69, 64, 60],
        [47, 54, 59, 62, 67, 71, 67, 62],
        [43, 50, 55, 59, 62, 67, 71, 67],
    ]
    for bar in range(bars):
        pat = patterns[(bar // 2) % 4]
        for i, m in enumerate(pat):
            t = bt(beat, bar * 4 + i * 0.5)
            gain = 0.26 if i % 4 == 0 else 0.16
            place(buf, pluck(midi(m), dur=2.0, bright=0.86, decay=2.2, seed=bar * 13 + i, amp=0.9), t + 0.01 * (i % 2), gain=gain, pan=-0.25 + 0.07 * i)
        if bar % 4 == 3:
            for k in range(4):
                place(buf, pluck(midi(74 + [0, 2, 4, 7][k]), dur=1.8, bright=0.9, decay=3.2, seed=bar * 7 + k, amp=0.88), bt(beat, bar * 4 + 2 + k * 0.5), gain=0.12, pan=0.3)
    roots = [43, 43, 45, 47, 43, 45, 47, 43, 43, 45, 47, 50, 43, 45, 47, 43]
    for bar, r in enumerate(roots):
        place(buf, bass(midi(r), dur=1.8, decay=1.4, seed=bar + 70, amp=0.9), bt(beat, bar * 4), gain=0.22)
        place(buf, bass(midi(r + 7), dur=1.1, decay=2.2, seed=bar + 90, amp=0.9), bt(beat, bar * 4 + 2), gain=0.12)

    melody = [
        (0, 74, 2), (2, 71, 1), (3, 74, 1),
        (4, 76, 1.5), (5.5, 74, 0.5), (6, 71, 2),
        (8, 69, 1), (9, 71, 1), (10, 74, 1.5), (11.5, 76, 0.5),
        (12, 74, 2), (14, 67, 1), (15, 69, 1),
        (16, 71, 1.5), (17.5, 74, 0.5), (18, 76, 2),
        (20, 79, 1), (21, 76, 1), (22, 74, 1), (23, 71, 1),
        (24, 69, 1.5), (25.5, 71, 0.5), (26, 74, 2),
        (28, 71, 2), (30, 67, 1), (31, 69, 1),
        (32, 74, 1), (33, 76, 1), (34, 79, 1.5), (35.5, 76, 0.5),
        (36, 74, 1), (37, 71, 1), (38, 69, 2),
        (40, 71, 1), (41, 74, 1), (42, 76, 1), (43, 79, 1),
        (44, 76, 1.5), (45.5, 74, 0.5), (46, 71, 1), (47, 69, 1),
        (48, 67, 1), (49, 69, 1), (50, 71, 1), (51, 74, 1),
        (52, 76, 2), (54, 74, 1), (55, 71, 1),
        (56, 69, 1.5), (57.5, 71, 0.5), (58, 67, 2),
        (60, 67, 1), (61, 69, 1), (62, 71, 1), (63, 74, 1),
    ]
    for idx, (b, m, d) in enumerate(melody):
        sig = flute(midi(m), dur=d * beat + 0.3, vib=5.3, vib_depth=0.0048, breath=0.03, seed=idx + 300, amp=0.46)
        place(buf, sig, bt(beat, b), gain=0.65, pan=0.2)
        if d >= 1.5:
            place(buf, flute(midi(m + 12), dur=d * beat + 0.2, vib=5.3, vib_depth=0.0038, breath=0.02, seed=idx + 1200, amp=0.28), bt(beat, b), gain=0.2, pan=0.32)
    for bar in range(bars):
        place(buf, woodfish(205, 0.28, 0.5), bt(beat, bar * 4), gain=0.12, pan=-0.15)
        if bar % 2 == 0:
            place(buf, woodblock(680, 0.12, bar, 0.45), bt(beat, bar * 4 + 2.5), gain=0.07, pan=0.2)
        if bar in (0, 8):
            place(buf, bell(midi(86), 3.6, 0.45), bt(beat, bar * 4), gain=0.24, pan=0.0)
    return stage(buf, drive=1.12, peak=0.85)


# ---------------------------------------------------------------------------
# 三、围棋：黑白山水（D 羽调式，古琴散板 + 长笛 + 颂钵）
# ---------------------------------------------------------------------------
def gen_go():
    bpm = 60
    bars = 12
    buf, beat, total = new_track(bpm, bars)
    for i in range(3):
        place(buf, pad([midi(38), midi(45), midi(50)], 4 * 4 * beat + 0.8, attack=1.4, release=1.8, seed=300 + i, amp=0.2), bt(beat, i * 16))
        place(buf, pad([midi(57), midi(62), midi(65)], 4 * 4 * beat + 0.6, attack=1.8, release=1.8, seed=320 + i, amp=0.075), bt(beat, i * 16), pan=0.22 if i % 2 else -0.22)
    # 稀疏的古琴拨弦音型
    for bar in range(bars):
        base = [38, 38, 41, 43, 38, 36, 38, 41, 43, 38, 41, 38][bar]
        events = [(0, base, 0.34), (0.75, base + 12, 0.24), (1.5, base + 7, 0.22), (2.25, base + 12, 0.18), (3.0, base + 15, 0.17)]
        if bar % 2 == 1:
            events.append((3.5, base + 19, 0.12))
        for j, (off, m, g) in enumerate(events):
            place(buf, pluck(midi(m), dur=2.6, bright=0.62, decay=1.6, seed=bar * 17 + j, amp=0.9), bt(beat, bar * 4 + off), gain=g, pan=-0.25 + 0.11 * j)
        place(buf, bass(midi(base), dur=2.4, decay=1.0, seed=bar + 500, amp=0.9), bt(beat, bar * 4), gain=0.16)

    phrases = [
        (1, 74, 3.2), (2.5, 72, 1.6),
        (5, 69, 2.4), (6.2, 74, 1.8),
        (9, 77, 3.0), (11, 74, 1.3),
        (13, 72, 2.4), (14.5, 69, 2.0),
        (17, 65, 3.0), (18.8, 67, 1.3),
        (21, 69, 2.6), (22.6, 72, 1.7),
        (25, 74, 3.2), (27, 72, 1.4),
        (29, 69, 2.8), (31, 67, 1.0),
        (33, 72, 3.0), (35, 74, 1.4),
        (37, 77, 2.6), (39, 74, 1.2),
        (41, 72, 3.2), (43, 69, 1.2),
        (45, 65, 2.8), (46.8, 62, 1.6),
    ]
    for idx, (b, m, d) in enumerate(phrases):
        sig = flute(midi(m), dur=d * beat + 0.5, vib=4.4, vib_depth=0.007, breath=0.045, seed=idx + 700, amp=0.6)
        place(buf, sig, bt(beat, b), gain=0.5, pan=0.18)
    for bar in (0, 4, 8):
        place(buf, bell(midi(74), 5.5, 0.5), bt(beat, bar * 4), gain=0.32, pan=-0.15)
        place(buf, gong(86, 6.0, 0.7), bt(beat, bar * 4 + 2), gain=0.14, pan=0.0)
    for bar in range(bars):
        if bar % 3 == 2:
            place(buf, woodfish(170, 0.5, 0.7), bt(beat, bar * 4 + 3.5), gain=0.14, pan=0.22)
    return stage(buf, drive=1.12, peak=0.84)


# ---------------------------------------------------------------------------
# 四、梭哈：午夜牌局（C 大调摇摆爵士，电钢琴 + 行走贝斯 + 刷子鼓 + 萨克斯）
# ---------------------------------------------------------------------------
def gen_sh():
    bpm = 104
    bars = 16
    buf, beat, total = new_track(bpm, bars)

    def sw(b):
        """八分音符摇摆：正拍不动，反拍后移约 0.16 拍。"""
        frac = b - math.floor(b)
        return b + 0.16 if abs(frac - 0.5) < 0.02 else b

    # 和弦进行：Cmaj7 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | E7 | Am7 | Dm7 G7 | C6
    chords = [
        [52, 55, 59, 60], [52, 55, 57, 60], [53, 57, 60, 62], [53, 55, 59, 62],
        [52, 55, 59, 62], [55, 57, 61, 64], [53, 57, 60, 62], [53, 55, 59, 62],
        [52, 55, 59, 60], [55, 57, 61, 64], [53, 57, 60, 62], [53, 55, 59, 62],
        [52, 56, 59, 62], [52, 55, 57, 60], [53, 55, 59, 62], [52, 55, 60, 64],
    ]
    for bar, ch in enumerate(chords):
        # 电钢琴切分伴奏（每小节 2~3 次）
        hits = [(0.0, 1.35, 0.24), (sw(1.5), 0.55, 0.16), (sw(2.5), 1.1, 0.2)] if bar % 2 == 0 else [(0.0, 0.8, 0.2), (sw(1.0), 0.95, 0.18), (sw(2.5), 0.9, 0.2)]
        for j, (hb, hd, hg) in enumerate(hits):
            for k, m in enumerate(ch):
                t = bt(beat, bar * 4 + hb) + k * 90.0
                place(buf, epiano(midi(m), dur=hd * beat + 0.25, amp=0.55, seed=bar * 11 + j * 5 + k), t, gain=hg / 2.2, pan=-0.28 + k * 0.12)
        # 行走贝斯：根音 - 三音 - 五音 - 经过音
        r = ch[0] - 12
        third = ch[1] - 12
        fifth = ch[2] - 12
        next_r = chords[(bar + 1) % len(chords)][0] - 12
        approach = next_r - 1 if next_r >= r else next_r + 2
        line = [r, third, fifth, approach]
        for k, m in enumerate(line):
            if m < 28:
                m += 12
            place(buf, bass(midi(m), dur=beat * 1.25, decay=2.8, seed=bar * 9 + k + 800, amp=0.95), bt(beat, bar * 4 + k + (0.02 if k % 2 else 0)), gain=0.36, pan=0.0)
        # 刷子鼓：2、4 拍重刷，轻踩镲/沙锤
        for k in range(8):
            place(buf, shaker(0.075, 0.3, seed=bar * 17 + k, tone=0.4 if k % 2 else 0.1), bt(beat, bar * 4 + sw(k * 0.5)), gain=0.16 if k % 2 else 0.11, pan=0.28)
        for k in (1, 3):
            place(buf, brush_snare(0.28, 0.52, seed=bar * 5 + k), bt(beat, bar * 4 + k), gain=0.34, pan=-0.2)
        place(buf, shaker(0.2, 0.28, seed=bar * 19 + 7, tone=0.6), bt(beat, bar * 4 + sw(3.5)), gain=0.12, pan=0.3)
        if bar in (7, 15):
            for k, off in enumerate((3.0, 3.25, 3.5, 3.75)):
                place(buf, brush_snare(0.16, 0.5, seed=bar * 3 + k), bt(beat, bar * 4 + off), gain=0.2 + 0.05 * k, pan=-0.15 + 0.1 * k)

    # 萨克斯主旋律（4 小节引子后进入，8 小节主题 + 4 小节变奏）
    lead = [
        (16, 76, 1.5), (17.5, 79, 0.5), (18, 81, 1.5), (19.5, 79, 0.5),
        (20, 76, 1), (21, 74, 0.5), (21.5, 76, 0.5), (22, 72, 2),
        (24, 74, 1), (25, 76, 0.5), (25.5, 79, 0.5), (26, 81, 1), (27, 84, 1),
        (28, 83, 1.5), (29.5, 81, 0.5), (30, 79, 1), (31, 74, 1),
        (32, 76, 1.5), (33.5, 79, 0.5), (34, 84, 2), (36, 81, 1), (37, 79, 1),
        (38, 76, 1), (39, 72, 0.5), (39.5, 74, 0.5),
        (40, 76, 1.5), (41.5, 74, 0.5), (42, 72, 1.5), (43.5, 69, 0.5),
        (44, 71, 1), (45, 74, 0.5), (45.5, 76, 0.5), (46, 79, 2),
        (48, 81, 1), (49, 79, 0.5), (49.5, 76, 0.5), (50, 74, 1), (51, 72, 1),
        (52, 74, 1.5), (53.5, 76, 0.5), (54, 79, 1), (55, 81, 1),
        (56, 76, 1), (57, 74, 0.5), (57.5, 72, 0.5), (58, 74, 2),
        (60, 76, 2), (62, 72, 1), (63, 67, 1),
    ]
    for idx, (b, m, d) in enumerate(lead):
        sig = sax(midi(m), dur=d * beat * 0.96, amp=0.5, seed=idx + 1300)
        place(buf, sig, bt(beat, sw(b) if abs((b % 1) - 0.5) > 0.01 else b), gain=0.58, pan=0.08)
    # 开场：洗牌/筹码声用短促高频噪声点缀
    for k in range(8):
        place(buf, shaker(0.05, 0.26, seed=3000 + k, tone=0.8), bt(beat, 0.25 + k * 0.18), gain=0.18, pan=-0.3 + 0.08 * k)
    return stage(buf, drive=1.2, peak=0.86)


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'public', 'audio')
    os.makedirs(out_dir, exist_ok=True)
    tracks = [('xq', gen_xq), ('gm', gen_gm), ('go', gen_go), ('sh', gen_sh)]
    only = set(sys.argv[2:]) if len(sys.argv) > 2 else None
    for name, fn in tracks:
        if only and name not in only:
            continue
        buf = fn()
        out = os.path.join(out_dir, f'{name}.mp3')
        write_mp3(buf, out)
        dur = buf.shape[1] / SR
        peak = float(np.max(np.abs(buf)))
        rms = float(np.sqrt(np.mean(buf ** 2)))
        print(f'{name}.mp3  {dur:.2f}s  peak={peak:.2f} rms={rms:.3f}  {os.path.getsize(out)//1024}KB')


if __name__ == '__main__':
    main()
