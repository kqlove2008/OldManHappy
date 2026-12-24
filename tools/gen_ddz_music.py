#!/usr/bin/env python3
"""生成斗地主对局配乐 public/audio/ddz.mp3（原创欢乐棋牌风格：唢呐/竹笛主旋律 + 琵琶扫弦 + 弹跳贝斯 + 锣鼓）。

用法：python tools/gen_ddz_music.py [输出目录，默认 public/audio]
说明：这是脚本合成的原创曲目，不是任何商业游戏的现成音乐。
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_extra_music import (  # noqa: E402
    SR, midi, place, add_reverb, pluck, flute, bass, woodblock, gong,
    shaker, stage, write_mp3, new_track, bt
)


def reed(f, dur=0.45, amp=0.55, seed=0, vib=5.8, depth=0.0058):
    """唢呐/笙般的明亮簧片主奏：富谐波 + 起音轻微上滑 + 延迟颤音。"""
    n = max(32, int(dur * SR))
    t = np.arange(n) / SR
    scoop = -0.018 * np.exp(-t * 48.0)
    vibr = depth * np.minimum(1.0, t * 4.0) * np.sin(2 * np.pi * vib * t)
    inst = f * (1.0 + scoop + vibr)
    ph = 2 * np.pi * np.cumsum(inst) / SR
    sig = (
        np.sin(ph)
        + 0.62 * np.sin(2 * ph + 0.3)
        + 0.46 * np.sin(3 * ph + 1.05)
        + 0.30 * np.sin(4 * ph + 0.2)
        + 0.20 * np.sin(5 * ph + 1.5)
        + 0.12 * np.sin(6 * ph + 0.65)
    )
    rs = np.random.RandomState(seed + int(f) % 777)
    breath = np.convolve(rs.randn(n), np.ones(7) / 7.0, mode='same')
    sig += breath * 0.10
    env = np.minimum(1.0, t / 0.018) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.065))
    env *= 0.86 + 0.14 * np.exp(-t * 6.0)
    sig *= env
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def kick(dur=0.24, amp=0.95):
    n = int(dur * SR)
    t = np.arange(n) / SR
    freq = 54.0 + 82.0 * np.exp(-t * 36.0)
    ph = 2 * np.pi * np.cumsum(freq) / SR
    sig = np.sin(ph) * np.exp(-t * 14.0)
    sig += np.random.RandomState(11).randn(n) * np.exp(-t * 260.0) * 0.22
    sig *= 1.0 - np.exp(-t * 500.0)
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def clap(dur=0.2, amp=0.55, seed=0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rs = np.random.RandomState(seed + 40)
    noise = rs.randn(n)
    # 带通感的拍手：去掉低频和高频毛刺
    noise = noise - np.convolve(noise, np.ones(9) / 9.0, mode='same')
    noise = np.convolve(noise, np.ones(3) / 3.0, mode='same')
    burst = np.exp(-t * 34.0)
    for d in (0.013, 0.026):
        burst += 0.55 * np.exp(-np.maximum(0.0, t - d) * 55.0) * (t >= d)
    sig = noise * np.minimum(1.0, t / 0.002) * burst
    sig += np.sin(2 * np.pi * 205.0 * t) * np.exp(-t * 42.0) * 0.22
    sig *= np.minimum(1.0, np.maximum(0.0, (dur - t) * 45.0))
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def cymbal(dur=1.1, amp=0.35, seed=0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    rs = np.random.RandomState(seed + 90)
    noise = rs.randn(n)
    noise = noise - np.convolve(noise, np.ones(13) / 13.0, mode='same')
    env = (1.0 - np.exp(-t * 700.0)) * np.exp(-t * 4.6)
    sig = noise * env
    sig *= np.minimum(1.0, np.maximum(0.0, (dur - t) * 20.0))
    return sig / (np.max(np.abs(sig)) + 1e-9) * amp


def gen_ddz():
    bpm = 132
    bars = 32
    buf, beat, total = new_track(bpm, bars)

    def T(bar, off):
        return bt(beat, bar * 4 + off)

    # 每小节低音根音（G 宫五声）
    roots = [
        43, 43, 48, 50,              # 引子：G G C D
        43, 43, 48, 50, 43, 40, 48, 50,  # A：G G C D G Em C D
        40, 48, 43, 50, 40, 48, 50, 50,  # B：Em C G D Em C D D
        43, 43, 48, 50, 43, 40, 48, 50,  # A'：同 A
        43, 40, 48, 50               # 尾声：G Em C D
    ]
    voicings = {
        43: [55, 59, 62, 67],
        48: [55, 60, 64, 67],
        50: [57, 62, 64, 69],
        40: [52, 55, 59, 64],
    }

    # ---------- 节奏组 ----------
    k = kick(0.24, 0.95)
    for bar in range(bars):
        r = roots[bar]
        # 弹跳贝斯：八分音符根音/五度/八度
        bass_pat = [0, 0, 7, 0, 0, 12, 7, 0]
        accents = [0.30, 0.19, 0.24, 0.19, 0.28, 0.20, 0.23, 0.19]
        for i, (iv, g) in enumerate(zip(bass_pat, accents)):
            m = r + iv
            if m > 55:
                m -= 12
            place(buf, bass(midi(m), dur=beat * 0.42, decay=9.0, seed=bar * 11 + i, amp=0.95), T(bar, i * 0.5) + 0.004 * (i % 2), gain=g, pan=0.0)
        # 底鼓：蹦-恰-蹦-恰，带切分
        place(buf, k, T(bar, 0), gain=0.42, pan=0.0)
        place(buf, k, T(bar, 2), gain=0.36, pan=0.0)
        if bar % 2 == 1:
            place(buf, kick(0.16, 0.7), T(bar, 3.5), gain=0.24, pan=0.0)
        else:
            place(buf, kick(0.15, 0.6), T(bar, 1.5), gain=0.18, pan=0.0)
        # 拍手：第 2、4 拍
        place(buf, clap(0.2, 0.55, seed=bar), T(bar, 1), gain=0.36, pan=0.12)
        place(buf, clap(0.2, 0.55, seed=bar + 100), T(bar, 3), gain=0.36, pan=-0.12)
        # 沙锤十六分音符
        for i in range(16):
            off = i * 0.25
            acc = 1.0 if i % 4 == 2 else (0.72 if i % 2 == 0 else 0.5)
            place(buf, shaker(0.065, 0.3, seed=bar * 37 + i, tone=0.35 if i % 2 else 0.1), T(bar, off), gain=0.14 * acc, pan=0.32)
        # 梆子/木鱼点拍
        if bar % 2 == 0:
            place(buf, woodblock(760, 0.1, bar, 0.5), T(bar, 1.5), gain=0.10, pan=-0.28)
            place(buf, woodblock(820, 0.1, bar + 5, 0.5), T(bar, 3.5), gain=0.09, pan=-0.26)
        # 琵琶/古筝扫弦：反拍与切分
        notes = voicings[r]
        strums = [(0.5, 0), (1.0, 2), (1.5, 1), (2.5, 3), (3.0, 1), (3.5, 2)]
        for j, (off, idx) in enumerate(strums):
            if bar < 4 and j % 2 == 1:
                continue
            place(buf, pluck(midi(notes[idx] + 12), dur=0.5, bright=0.88, decay=5.0, seed=bar * 73 + j, amp=0.85), T(bar, off), gain=0.125, pan=0.26 - 0.1 * (j % 3))
        if bar % 2 == 1:
            for j, idx in enumerate((0, 1, 2, 3)):
                place(buf, pluck(midi(notes[idx] + 12), dur=0.42, bright=0.9, decay=5.6, seed=bar * 79 + j, amp=0.85), T(bar, 3.0 + j * 0.125), gain=0.10 + 0.015 * j, pan=0.22)

    # 段落起点镲/小锣
    for bar in (0, 4, 12, 20, 28):
        place(buf, cymbal(1.2, 0.35, seed=bar), T(bar, 0), gain=0.22, pan=-0.15)
    for bar in (4, 20):
        place(buf, gong(118, 3.2, 0.75), T(bar, 0), gain=0.18, pan=0.0)
    place(buf, gong(118, 2.4, 0.6), T(28, 0), gain=0.14, pan=0.0)

    # ---------- 主旋律 ----------
    A = [
        [(0, 74, .5), (0.5, 74, .5), (1, 76, .5), (1.5, 74, .5), (2, 71, 1), (3, 69, .5), (3.5, 67, .5)],
        [(0, 67, .75), (0.75, 69, .25), (1, 71, .5), (1.5, 74, .5), (2, 71, 1.25)],
        [(0, 71, .5), (0.5, 71, .5), (1, 74, .5), (1.5, 76, .5), (2, 79, 1), (3, 76, .5), (3.5, 74, .5)],
        [(0, 76, 1), (1, 74, .5), (1.5, 71, .5), (2, 69, 1.25)],
        [(0, 74, .5), (0.5, 74, .5), (1, 76, .5), (1.5, 74, .5), (2, 71, 1), (3, 69, .5), (3.5, 67, .5)],
        [(0, 67, .75), (0.75, 69, .25), (1, 71, .5), (1.5, 74, .5), (2, 76, 1), (3, 74, .5), (3.5, 71, .5)],
        [(0, 69, .5), (0.5, 71, .5), (1, 74, .5), (1.5, 76, .5), (2, 79, 1), (3, 81, .5), (3.5, 79, .5)],
        [(0, 76, 1), (1, 74, .5), (1.5, 71, .5), (2, 67, 1.5)],
    ]
    B = [
        [(0, 76, .5), (0.5, 79, .5), (1, 81, .5), (1.5, 79, .5), (2, 76, 1), (3, 74, .5), (3.5, 76, .5)],
        [(0, 79, 1), (1, 76, .5), (1.5, 74, .5), (2, 71, 1), (3, 69, .5), (3.5, 71, .5)],
        [(0, 74, .5), (0.5, 74, .5), (1, 76, .5), (1.5, 74, .5), (2, 71, 1), (3, 69, .5), (3.5, 67, .5)],
        [(0, 69, .5), (0.5, 71, .5), (1, 74, 1), (2, 71, .5), (2.5, 69, .5), (3, 67, 1)],
        [(0, 76, .5), (0.5, 79, .5), (1, 81, .5), (1.5, 79, .5), (2, 76, 1), (3, 74, .5), (3.5, 76, .5)],
        [(0, 79, 1), (1, 81, .5), (1.5, 79, .5), (2, 76, 1), (3, 74, .5), (3.5, 71, .5)],
        [(0, 74, .5), (0.5, 76, .5), (1, 79, .5), (1.5, 81, .5), (2, 79, .5), (2.5, 76, .5), (3, 74, .5), (3.5, 71, .5)],
        [(0, 69, .5), (0.5, 71, .5), (1, 74, 1), (2, 67, 1.5)],
    ]
    INTRO = [
        None,
        None,
        [(0, 74, .5), (0.5, 76, .5), (1, 79, .5), (1.5, 81, .5), (2, 79, 1), (3, 76, .5), (3.5, 74, .5)],
        [(0, 71, .5), (0.5, 74, .5), (1, 76, .5), (1.5, 79, .5), (2, 74, 1.5)],
    ]
    OUTRO = [
        [(0, 74, .5), (0.5, 74, .5), (1, 76, .5), (1.5, 74, .5), (2, 71, 1), (3, 69, .5), (3.5, 67, .5)],
        [(0, 67, .75), (0.75, 69, .25), (1, 71, .5), (1.5, 74, .5), (2, 76, 1), (3, 74, .5), (3.5, 71, .5)],
        [(0, 74, .5), (0.5, 71, .5), (1, 69, .5), (1.5, 67, .5), (2, 69, 1), (3, 71, .5), (3.5, 74, .5)],
        [(0, 67, 1), (1, 71, .5), (1.5, 74, .5), (2, 67, 1.5)],
    ]

    def emit(start_bar, section, energy=0.5, harmony=True, start_idx=0):
        for b, evs in enumerate(section):
            if evs is None:
                continue
            bar = start_bar + b
            for j, (off, m, d) in enumerate(evs):
                t = T(bar, off)
                dur = d * beat
                seed = bar * 53 + j + start_idx * 97
                place(buf, reed(midi(m), dur=dur * 0.94, amp=0.55, seed=seed), t, gain=0.42 + energy * 0.06, pan=0.05)
                if harmony:
                    place(buf, flute(midi(m - 12), dur=dur + 0.08, vib=5.2, vib_depth=0.004, breath=0.02, seed=seed + 300, amp=0.42), t, gain=0.22, pan=-0.2)
                if energy >= 0.8:
                    place(buf, flute(midi(m + 12), dur=dur + 0.06, vib=5.4, vib_depth=0.0035, breath=0.018, seed=seed + 600, amp=0.34), t, gain=0.2, pan=0.26)

    emit(0, INTRO, energy=0.5, harmony=True, start_idx=1)
    emit(4, A, energy=0.55, harmony=True, start_idx=2)
    emit(12, B, energy=0.6, harmony=True, start_idx=3)
    emit(20, A, energy=0.9, harmony=True, start_idx=4)
    emit(28, OUTRO, energy=0.55, harmony=True, start_idx=5)

    # 前奏 1-2 小节加一段迎宾式锣鼓花点
    for bar in (0, 1):
        for off, f, g in ((0.5, 700, 0.12), (1.5, 700, 0.1), (2.5, 760, 0.12), (3.25, 820, 0.1), (3.5, 760, 0.12), (3.75, 700, 0.1)):
            place(buf, woodblock(f, 0.1, bar * 9 + int(off * 4), 0.55), T(bar, off), gain=g, pan=-0.3 + 0.15 * (int(off * 4) % 3))
    return stage(buf, drive=1.22, peak=0.88)


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'public', 'audio')
    os.makedirs(out_dir, exist_ok=True)
    buf = gen_ddz()
    out = os.path.join(out_dir, 'ddz.mp3')
    write_mp3(buf, out)
    dur = buf.shape[1] / SR
    print(f'ddz.mp3  {dur:.2f}s  peak={float(np.max(np.abs(buf))):.2f} rms={float(np.sqrt(np.mean(buf ** 2))):.3f}  {os.path.getsize(out) // 1024}KB')


if __name__ == '__main__':
    main()
