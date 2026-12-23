// 台球（简化中式八球）共享物理：服务端结算与客户端动画共用同一套模拟。
// 桌面坐标：宽 100、高 50（2:1），左上角 (0,0)，右下角 (100,50)。

export const BL = {
  W: 100,
  H: 50,
  R: 1.28,
  POCKET_R: 3.35,
  MOUTH: 3.55,
  POCKET_CAPTURE_K: 0.95,
  MAX_SPEED: 320,
  FRICTION: 38,
  STOP_EPS: 1.2,
  CUSHION_E: 0.78,
  BALL_E: 0.95,
  DT: 1 / 240,
  FRAME_DT: 1 / 60,
  SUBSTEPS: 4,
  MAX_FRAMES: 900,
  HEAD_X: 25,
  FOOT_X: 72.5,
  POCKETS: [
    [0, 0],
    [50, 0],
    [100, 0],
    [0, 50],
    [50, 50],
    [100, 50]
  ]
};

// 15 颗目标球在三角框里的排布（8 号在中心），1-7 实色，9-15 花色
const RACK_ROWS = [
  [1],
  [9, 2],
  [10, 8, 3],
  [11, 4, 12, 5],
  [13, 6, 14, 7, 15]
];

export function ballGroup(id) {
  if (id >= 1 && id <= 7) return 0; // 实色（小号）
  if (id >= 9 && id <= 15) return 1; // 花色（大号）
  return -1; // 白球 / 8 号
}

export function cloneBalls(balls) {
  return (balls || []).map((b) => ({ id: b.id, x: b.x, y: b.y, active: b.active !== false }));
}

// 标准摆球：白球在左侧开球点，目标球三角框朝右，顶点在右侧
export function rackBalls() {
  const balls = [{ id: 0, x: BL.HEAD_X, y: BL.H / 2, active: true }];
  const gapX = 2 * BL.R * 0.866 + 0.02;
  const gapY = 2 * BL.R + 0.03;
  RACK_ROWS.forEach((row, r) => {
    row.forEach((id, j) => {
      balls.push({
        id,
        x: BL.FOOT_X + r * gapX,
        y: BL.H / 2 + (j - r / 2) * gapY,
        active: true
      });
    });
  });
  balls.sort((a, b) => a.id - b.id);
  return balls;
}

// 库边是否在袋口留出通道：仅当球心进入袋口沿库边的 MOUTH 半宽范围才放行
function nearPocketMouth(x, y) {
  const R = BL.R;
  const G = BL.MOUTH;
  // 顶边 / 底边（三个袋口：左角、中袋、右角）
  if (y < R * 1.6 || y > BL.H - R * 1.6) {
    if (x <= G || Math.abs(x - BL.W / 2) <= G || x >= BL.W - G) return true;
  }
  // 左边 / 右边（上下角袋）
  if (x < R * 1.6 || x > BL.W - R * 1.6) {
    if (y <= G || y >= BL.H - G) return true;
  }
  return false;
}

// 判定球是否已入袋：
// 1) 球心进入袋口捕获圆（略小于袋口半径，避免库边球被“吸”进袋）；
// 2) 球心越过库边鼻线且仍在袋口宽度内（进入袋口喉部），直接落袋，
//    避免漏捕后飞出球台又被“兜底”弹回造成卡球/瞬移。
function pocketAt(x, y) {
  const R2 = BL.POCKET_R * BL.POCKET_R * BL.POCKET_CAPTURE_K * BL.POCKET_CAPTURE_K;
  const G = BL.MOUTH;
  for (let k = 0; k < BL.POCKETS.length; k++) {
    const px = BL.POCKETS[k][0];
    const py = BL.POCKETS[k][1];
    const dx = x - px;
    const dy = y - py;
    if (dx * dx + dy * dy < R2) return k;
    const sx = px === 0 ? -1 : px === BL.W ? 1 : 0;
    const sy = py === 0 ? -1 : py === BL.H ? 1 : 0;
    if (sx === 0) {
      // 上下两个中袋
      if (Math.abs(dx) <= G && dy * sy > 0) return k;
    } else {
      // 四个角袋
      if (dx * sx > 0 && Math.abs(dy) <= G) return k;
      if (dy * sy > 0 && Math.abs(dx) <= G) return k;
    }
  }
  return -1;
}

// 给定球位，计算模拟（纯函数，不修改入参）
export function simulateShot(balls, shot, { recordFrames = true } = {}) {
  const W = BL.W;
  const H = BL.H;
  const R = BL.R;
  const D = 2 * R;
  const D2 = D * D;
  const src = cloneBalls(balls);
  const x = new Float64Array(16);
  const y = new Float64Array(16);
  const vx = new Float64Array(16);
  const vy = new Float64Array(16);
  const active = new Uint8Array(16);
  const byId = new Array(16);
  for (const b of src) {
    if (b.id < 0 || b.id > 15) continue;
    byId[b.id] = b;
    x[b.id] = b.x;
    y[b.id] = b.y;
    active[b.id] = b.active ? 1 : 0;
  }
  // 白球不在场上时放回开球点，保证模拟总是物理有效
  if (!byId[0]) byId[0] = { id: 0, x: BL.HEAD_X, y: H / 2 };
  if (!active[0]) {
    x[0] = BL.HEAD_X;
    y[0] = H / 2;
    active[0] = 1;
  }
  const angle = Number.isFinite(shot && shot.angle) ? shot.angle : 0;
  const power = Math.max(0.05, Math.min(1, Number(shot && shot.power) || 0.5));
  const speed = BL.MAX_SPEED * (0.12 + 0.88 * power);
  vx[0] = Math.cos(angle) * speed;
  vy[0] = Math.sin(angle) * speed;

  const potted = [];
  const events = recordFrames ? [] : null;
  let frameIdx = -1;
  let firstContact = null;
  const frames = recordFrames ? [] : null;
  const record = () => {
    if (!recordFrames) return;
    const f = new Array(32);
    for (let i = 0; i < 16; i++) {
      f[i * 2] = x[i];
      f[i * 2 + 1] = y[i];
    }
    frames.push(f);
  };

  const dt = BL.DT;
  const substeps = BL.SUBSTEPS || Math.round(BL.FRAME_DT / BL.DT);
  const moving = () => {
    for (let i = 0; i < 16; i++) {
      if (active[i] && (vx[i] !== 0 || vy[i] !== 0)) return true;
    }
    return false;
  };

  for (let frame = 0; frame < BL.MAX_FRAMES && moving(); frame++) {
    frameIdx = frame;
    for (let sub = 0; sub < substeps; sub++) {
      // 1) 摩擦 + 位移
      for (let i = 0; i < 16; i++) {
        if (!active[i]) continue;
        if (vx[i] === 0 && vy[i] === 0) continue;
        x[i] += vx[i] * dt;
        y[i] += vy[i] * dt;
        const sp = Math.hypot(vx[i], vy[i]);
        if (sp <= BL.STOP_EPS) {
          vx[i] = 0;
          vy[i] = 0;
          continue;
        }
        const ns = Math.max(0, sp - BL.FRICTION * dt);
        const k = ns / sp;
        vx[i] *= k;
        vy[i] *= k;
        if (ns <= BL.STOP_EPS * 0.6) {
          vx[i] = 0;
          vy[i] = 0;
        }
      }
      // 2) 球与球碰撞
      for (let i = 0; i < 16; i++) {
        if (!active[i]) continue;
        for (let j = i + 1; j < 16; j++) {
          if (!active[j]) continue;
          let dx = x[j] - x[i];
          let dy = y[j] - y[i];
          const d2 = dx * dx + dy * dy;
          if (d2 >= D2 || d2 <= 1e-12) continue;
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          // 分离重叠
          const overlap = D - d;
          x[i] -= nx * overlap * 0.5;
          y[i] -= ny * overlap * 0.5;
          x[j] += nx * overlap * 0.5;
          y[j] += ny * overlap * 0.5;
          // 冲量
          const rvx = vx[j] - vx[i];
          const rvy = vy[j] - vy[i];
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const imp = (-(1 + BL.BALL_E) * vn) / 2;
            vx[i] -= imp * nx;
            vy[i] -= imp * ny;
            vx[j] += imp * nx;
            vy[j] += imp * ny;
            if (events && -vn > 3) {
              events.push({ f: frameIdx, type: 'ball', v: Math.min(1, -vn / 170) });
            }
            if (firstContact == null) {
              if (i === 0 && j !== 0) firstContact = j;
              else if (j === 0 && i !== 0) firstContact = i;
            }
          }
        }
      }
      // 3) 袋口检测（先判入袋，再处理未入袋的库边）
      for (let i = 0; i < 16; i++) {
        if (!active[i]) continue;
        if (pocketAt(x[i], y[i]) >= 0) {
          active[i] = 0;
          vx[i] = 0;
          vy[i] = 0;
          potted.push(i);
          if (events) events.push({ f: frameIdx, type: 'pot', id: i });
          continue;
        }
        // 4) 库边反弹（袋口附近放行）
        const mouth = nearPocketMouth(x[i], y[i]);
        if (x[i] < R) {
          if (!mouth) {
            x[i] = R;
            if (vx[i] < 0) {
              if (events && -vx[i] > 10) events.push({ f: frameIdx, type: 'rail', v: Math.min(1, -vx[i] / 190) });
              vx[i] = -vx[i] * BL.CUSHION_E;
            }
          }
        } else if (x[i] > W - R) {
          if (!mouth) {
            x[i] = W - R;
            if (vx[i] > 0) {
              if (events && vx[i] > 10) events.push({ f: frameIdx, type: 'rail', v: Math.min(1, vx[i] / 190) });
              vx[i] = -vx[i] * BL.CUSHION_E;
            }
          }
        }
        if (y[i] < R) {
          if (!mouth) {
            y[i] = R;
            if (vy[i] < 0) {
              if (events && -vy[i] > 10) events.push({ f: frameIdx, type: 'rail', v: Math.min(1, -vy[i] / 190) });
              vy[i] = -vy[i] * BL.CUSHION_E;
            }
          }
        } else if (y[i] > H - R) {
          if (!mouth) {
            y[i] = H - R;
            if (vy[i] > 0) {
              if (events && vy[i] > 10) events.push({ f: frameIdx, type: 'rail', v: Math.min(1, vy[i] / 190) });
              vy[i] = -vy[i] * BL.CUSHION_E;
            }
          }
        }
        // 兜底：极端情况下（袋口没捕获却飞出桌外）强制拉回
        if (!active[i]) continue;
        if (x[i] < -2 || x[i] > W + 2 || y[i] < -2 || y[i] > H + 2) {
          // 兜底：极端情况下（袋口没捕获却飞出桌外）就近判入袋或复位回库边
          if (pocketAt(x[i], y[i]) >= 0) {
            active[i] = 0;
            vx[i] = 0;
            vy[i] = 0;
            potted.push(i);
          } else {
            x[i] = Math.max(R, Math.min(W - R, x[i]));
            y[i] = Math.max(R, Math.min(H - R, y[i]));
            vx[i] = -vx[i] * 0.5;
            vy[i] = -vy[i] * 0.5;
          }
        }
      }
    }
    record();
  }

  const out = [];
  for (let i = 0; i < 16; i++) {
    out.push({
      id: i,
      x: active[i] ? x[i] : (byId[i] ? byId[i].x : BL.HEAD_X),
      y: active[i] ? y[i] : (byId[i] ? byId[i].y : H / 2),
      active: !!active[i]
    });
  }
  // 记录落袋球的最终位置（供客户端动画把球收入袋口）
  for (const id of potted) {
    const b = out.find((v) => v.id === id);
    if (b) {
      // 取离它最近的袋口
      let best = BL.POCKETS[0];
      let bd = Infinity;
      for (const p of BL.POCKETS) {
        const d = Math.hypot(x[id] - p[0], y[id] - p[1]);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      b.x = best[0];
      b.y = best[1];
    }
  }
  if (recordFrames && frames.length) {
    const last = frames[frames.length - 1];
    for (const id of potted) {
      let best = BL.POCKETS[0];
      let bd = Infinity;
      for (const p of BL.POCKETS) {
        const d = Math.hypot(last[id * 2] - p[0], last[id * 2 + 1] - p[1]);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      last[id * 2] = best[0];
      last[id * 2 + 1] = best[1];
    }
  }
  return { balls: out, potted, firstContact, frames, events };
}

// 把白球放到开球点（若被占则往右找空位）
export function respotCue(balls) {
  const out = cloneBalls(balls);
  const others = out.filter((b) => b.id !== 0 && b.active);
  for (let dx = 0; dx <= 40; dx += 2.6) {
    for (const sgn of dx === 0 ? [1] : [-1, 1]) {
      const cx = BL.HEAD_X + sgn * dx;
      if (cx < BL.R + 1 || cx > BL.W / 2) continue;
      if (others.every((b) => Math.hypot(b.x - cx, b.y - BL.H / 2) > 2 * BL.R + 0.15)) {
        const cue = out.find((b) => b.id === 0);
        cue.x = cx;
        cue.y = BL.H / 2;
        cue.active = true;
        return out;
      }
    }
  }
  const cue = out.find((b) => b.id === 0);
  cue.x = BL.HEAD_X;
  cue.y = BL.H / 2;
  cue.active = true;
  return out;
}

// 把 8 号球重新摆到置球点附近（开球时误进 8 号）
export function respotEight(balls) {
  const out = cloneBalls(balls);
  const eight = out.find((b) => b.id === 8);
  const others = out.filter((b) => b.id !== 8 && b.active);
  for (let dx = 0; dx <= 40; dx += 2.6) {
    for (const sgn of dx === 0 ? [1] : [-1, 1]) {
      const cx = BL.FOOT_X + sgn * dx;
      if (cx < BL.W / 2 || cx > BL.W - BL.R - 1) continue;
      if (others.every((b) => Math.hypot(b.x - cx, b.y - BL.H / 2) > 2 * BL.R + 0.15)) {
        eight.x = cx;
        eight.y = BL.H / 2;
        eight.active = true;
        return out;
      }
    }
  }
  eight.x = BL.FOOT_X;
  eight.y = BL.H / 2;
  eight.active = true;
  return out;
}
