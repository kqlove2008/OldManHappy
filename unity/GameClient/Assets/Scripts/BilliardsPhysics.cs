using System;
using System.Collections.Generic;

public class BBall
{
    public int id;
    public double x;
    public double y;
    public bool active;
    public BBall Clone() { return new BBall { id = id, x = x, y = y, active = active }; }
}

public class BEvent
{
    public int f;
    public string type;
    public double v;
    public int id;
}

public class SimResult
{
    public List<BBall> balls = new List<BBall>();
    public List<int> potted = new List<int>();
    public int firstContact = -1;
    public List<double[]> frames = new List<double[]>();
    public List<BEvent> events = new List<BEvent>();
}

/// <summary>台球物理（与网页版 shared/billiards-physics.js 完全一致的规则与数值）。</summary>
public static class BilliardsPhysics
{
    public const double W = 100, H = 50, R = 1.28, POCKET_R = 3.35, MOUTH = 3.55, POCKET_CAPTURE_K = 0.95;
    public const double MAX_SPEED = 320, FRICTION = 38, STOP_EPS = 1.2;
    public const double CUSHION_E = 0.78, BALL_E = 0.95;
    public const double DT = 1.0 / 240.0, FRAME_DT = 1.0 / 60.0;
    public const int SUBSTEPS = 4, MAX_FRAMES = 900;
    public const double HEAD_X = 25, FOOT_X = 72.5;
    public static readonly double[][] POCKETS = new double[][]
    {
        new double[] { 0, 0 }, new double[] { 50, 0 }, new double[] { 100, 0 },
        new double[] { 0, 50 }, new double[] { 50, 50 }, new double[] { 100, 50 }
    };

    private static readonly int[][] RackRows = new int[][]
    {
        new[] { 1 },
        new[] { 9, 2 },
        new[] { 10, 8, 3 },
        new[] { 11, 4, 12, 5 },
        new[] { 13, 6, 14, 7, 15 }
    };

    public static int BallGroup(int id)
    {
        if (id >= 1 && id <= 7) return 0;
        if (id >= 9 && id <= 15) return 1;
        return -1;
    }

    public static List<BBall> RackBalls()
    {
        var list = new List<BBall>();
        list.Add(new BBall { id = 0, x = HEAD_X, y = H / 2, active = true });
        double gapX = 2 * R * 0.866 + 0.02;
        double gapY = 2 * R + 0.03;
        for (int r = 0; r < RackRows.Length; r++)
        {
            for (int j = 0; j < RackRows[r].Length; j++)
            {
                list.Add(new BBall
                {
                    id = RackRows[r][j],
                    x = FOOT_X + r * gapX,
                    y = H / 2 + (j - r / 2.0) * gapY,
                    active = true
                });
            }
        }
        list.Sort((a, b) => a.id.CompareTo(b.id));
        return list;
    }

    public static List<BBall> Clone(List<BBall> balls)
    {
        var list = new List<BBall>(balls.Count);
        foreach (var b in balls) list.Add(new BBall { id = b.id, x = b.x, y = b.y, active = b.active });
        return list;
    }

    public static List<BBall> RespotCue(List<BBall> balls)
    {
        var outList = Clone(balls);
        var others = outList.FindAll(b => b.id != 0 && b.active);
        for (double dx = 0; dx <= 40; dx += 2.6)
        {
            double[] signs = dx == 0 ? new[] { 1.0 } : new[] { -1.0, 1.0 };
            foreach (double sgn in signs)
            {
                double cx = HEAD_X + sgn * dx;
                if (cx < R + 1 || cx > W / 2) continue;
                bool ok = true;
                foreach (var o in others)
                {
                    if (Math.Sqrt((o.x - cx) * (o.x - cx) + (o.y - H / 2) * (o.y - H / 2)) <= 2 * R + 0.15) { ok = false; break; }
                }
                if (ok)
                {
                    var cue = outList.Find(b => b.id == 0);
                    cue.x = cx; cue.y = H / 2; cue.active = true;
                    return outList;
                }
            }
        }
        outList.Find(b => b.id == 0).x = HEAD_X;
        outList.Find(b => b.id == 0).y = H / 2;
        outList.Find(b => b.id == 0).active = true;
        return outList;
    }

    public static List<BBall> RespotEight(List<BBall> balls)
    {
        var outList = Clone(balls);
        var others = outList.FindAll(b => b.id != 8 && b.active);
        for (double dx = 0; dx <= 40; dx += 2.6)
        {
            double[] signs = dx == 0 ? new[] { 1.0 } : new[] { -1.0, 1.0 };
            foreach (double sgn in signs)
            {
                double cx = FOOT_X + sgn * dx;
                if (cx < W / 2 || cx > W - R - 1) continue;
                bool ok = true;
                foreach (var o in others)
                {
                    if (Math.Sqrt((o.x - cx) * (o.x - cx) + (o.y - H / 2) * (o.y - H / 2)) <= 2 * R + 0.15) { ok = false; break; }
                }
                if (ok)
                {
                    var eight = outList.Find(b => b.id == 8);
                    eight.x = cx; eight.y = H / 2; eight.active = true;
                    return outList;
                }
            }
        }
        var e8 = outList.Find(b => b.id == 8);
        e8.x = FOOT_X; e8.y = H / 2; e8.active = true;
        return outList;
    }

    private static bool NearPocketMouth(double x, double y)
    {
        double G = MOUTH;
        if (y < R * 1.6 || y > H - R * 1.6)
        {
            if (x <= G || Math.Abs(x - W / 2) <= G || x >= W - G) return true;
        }
        if (x < R * 1.6 || x > W - R * 1.6)
        {
            if (y <= G || y >= H - G) return true;
        }
        return false;
    }

    // 袋口捕获：捕获圆（略缩小避免吸球）+ 越过库边鼻线的袋口通道判入袋，避免漏捕滚出台面后卡住
    private static bool PocketAt(double x, double y)
    {
        double cr = POCKET_R * POCKET_CAPTURE_K;
        double r2 = cr * cr;
        double G = MOUTH;
        foreach (var p in POCKETS)
        {
            double px = p[0], py = p[1];
            double dx = x - px, dy = y - py;
            if (dx * dx + dy * dy < r2) return true;
            double sx = px == 0 ? -1 : (px == W ? 1 : 0);
            double sy = py == 0 ? -1 : (py == H ? 1 : 0);
            if (sx == 0)
            {
                if (Math.Abs(dx) <= G && dy * sy > 0) return true;
            }
            else
            {
                if (dx * sx > 0 && Math.Abs(dy) <= G) return true;
                if (dy * sy > 0 && Math.Abs(dx) <= G) return true;
            }
        }
        return false;
    }

    public static SimResult Simulate(List<BBall> balls, double angle, double powerRaw, bool recordFrames = true)
    {
        double power = Math.Max(0.05, Math.Min(1.0, powerRaw));
        double[] x = new double[16], y = new double[16], vx = new double[16], vy = new double[16];
        bool[] active = new bool[16];
        BBall[] byId = new BBall[16];
        foreach (var b in balls)
        {
            if (b.id < 0 || b.id > 15) continue;
            byId[b.id] = b;
            x[b.id] = b.x; y[b.id] = b.y; active[b.id] = b.active;
        }
        if (byId[0] == null) byId[0] = new BBall { id = 0, x = HEAD_X, y = H / 2, active = true };
        if (!active[0]) { x[0] = HEAD_X; y[0] = H / 2; active[0] = true; }

        double speed = MAX_SPEED * (0.12 + 0.88 * power);
        vx[0] = Math.Cos(angle) * speed;
        vy[0] = Math.Sin(angle) * speed;

        var res = new SimResult();
        var frames = recordFrames ? res.frames : null;
        var events = recordFrames ? res.events : null;
        int frameIdx = -1;
        int firstContact = -1;
        double D = 2 * R, D2 = D * D;
        int substeps = SUBSTEPS;

        Func<bool> moving = () =>
        {
            for (int i = 0; i < 16; i++) if (active[i] && (vx[i] != 0 || vy[i] != 0)) return true;
            return false;
        };

        for (int frame = 0; frame < MAX_FRAMES && moving(); frame++)
        {
            frameIdx = frame;
            for (int sub = 0; sub < substeps; sub++)
            {
                // 摩擦 + 位移
                for (int i = 0; i < 16; i++)
                {
                    if (!active[i]) continue;
                    if (vx[i] == 0 && vy[i] == 0) continue;
                    x[i] += vx[i] * DT;
                    y[i] += vy[i] * DT;
                    double sp = Math.Sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
                    if (sp <= STOP_EPS) { vx[i] = 0; vy[i] = 0; continue; }
                    double ns = Math.Max(0, sp - FRICTION * DT);
                    double k = ns / sp;
                    vx[i] *= k; vy[i] *= k;
                    if (ns <= STOP_EPS * 0.6) { vx[i] = 0; vy[i] = 0; }
                }
                // 球与球碰撞
                for (int i = 0; i < 16; i++)
                {
                    if (!active[i]) continue;
                    for (int j = i + 1; j < 16; j++)
                    {
                        if (!active[j]) continue;
                        double dx = x[j] - x[i];
                        double dy = y[j] - y[i];
                        double d2 = dx * dx + dy * dy;
                        if (d2 >= D2 || d2 <= 1e-12) continue;
                        double d = Math.Sqrt(d2);
                        double nx = dx / d, ny = dy / d;
                        double overlap = D - d;
                        x[i] -= nx * overlap * 0.5; y[i] -= ny * overlap * 0.5;
                        x[j] += nx * overlap * 0.5; y[j] += ny * overlap * 0.5;
                        double rvx = vx[j] - vx[i], rvy = vy[j] - vy[i];
                        double vn = rvx * nx + rvy * ny;
                        if (vn < 0)
                        {
                            double imp = (-(1 + BALL_E) * vn) / 2;
                            vx[i] -= imp * nx; vy[i] -= imp * ny;
                            vx[j] += imp * nx; vy[j] += imp * ny;
                            if (events != null && -vn > 3)
                                events.Add(new BEvent { f = frameIdx, type = "ball", v = Math.Min(1, -vn / 170) });
                            if (firstContact < 0)
                            {
                                if (i == 0 && j != 0) firstContact = j;
                                else if (j == 0 && i != 0) firstContact = i;
                            }
                        }
                    }
                }
                // 袋口 / 库边
                for (int i = 0; i < 16; i++)
                {
                    if (!active[i]) continue;
                    bool pocketed = PocketAt(x[i], y[i]);
                    if (pocketed)
                    {
                        active[i] = false; vx[i] = 0; vy[i] = 0;
                        res.potted.Add(i);
                        if (events != null) events.Add(new BEvent { f = frameIdx, type = "pot", id = i });
                        continue;
                    }
                    bool mouth = NearPocketMouth(x[i], y[i]);
                    if (x[i] < R)
                    {
                        if (!mouth)
                        {
                            x[i] = R;
                            if (vx[i] < 0)
                            {
                                if (events != null && -vx[i] > 10) events.Add(new BEvent { f = frameIdx, type = "rail", v = Math.Min(1, -vx[i] / 190) });
                                vx[i] = -vx[i] * CUSHION_E;
                            }
                        }
                    }
                    else if (x[i] > W - R)
                    {
                        if (!mouth)
                        {
                            x[i] = W - R;
                            if (vx[i] > 0)
                            {
                                if (events != null && vx[i] > 10) events.Add(new BEvent { f = frameIdx, type = "rail", v = Math.Min(1, vx[i] / 190) });
                                vx[i] = -vx[i] * CUSHION_E;
                            }
                        }
                    }
                    if (y[i] < R)
                    {
                        if (!mouth)
                        {
                            y[i] = R;
                            if (vy[i] < 0)
                            {
                                if (events != null && -vy[i] > 10) events.Add(new BEvent { f = frameIdx, type = "rail", v = Math.Min(1, -vy[i] / 190) });
                                vy[i] = -vy[i] * CUSHION_E;
                            }
                        }
                    }
                    else if (y[i] > H - R)
                    {
                        if (!mouth)
                        {
                            y[i] = H - R;
                            if (vy[i] > 0)
                            {
                                if (events != null && vy[i] > 10) events.Add(new BEvent { f = frameIdx, type = "rail", v = Math.Min(1, vy[i] / 190) });
                                vy[i] = -vy[i] * CUSHION_E;
                            }
                        }
                    }
                    // 兜底
                    if (!active[i]) continue;
                    if (x[i] < -2 || x[i] > W + 2 || y[i] < -2 || y[i] > H + 2)
                    {
                        bool pocketed2 = PocketAt(x[i], y[i]);
                        if (pocketed2)
                        {
                            active[i] = false; vx[i] = 0; vy[i] = 0;
                            res.potted.Add(i);
                            if (events != null) events.Add(new BEvent { f = frameIdx, type = "pot", id = i });
                        }
                        else
                        {
                            x[i] = Math.Max(R, Math.Min(W - R, x[i]));
                            y[i] = Math.Max(R, Math.Min(H - R, y[i]));
                            vx[i] = -vx[i] * 0.5;
                            vy[i] = -vy[i] * 0.5;
                        }
                    }
                }
            }
            if (recordFrames)
            {
                double[] f = new double[32];
                for (int i = 0; i < 16; i++)
                {
                    f[i * 2] = active[i] ? x[i] : (byId[i] != null ? byId[i].x : HEAD_X);
                    f[i * 2 + 1] = active[i] ? y[i] : (byId[i] != null ? byId[i].y : H / 2);
                }
                frames.Add(f);
            }
        }

        // 输出最终球位
        for (int i = 0; i < 16; i++)
        {
            res.balls.Add(new BBall
            {
                id = i,
                x = active[i] ? x[i] : (byId[i] != null ? byId[i].x : HEAD_X),
                y = active[i] ? y[i] : (byId[i] != null ? byId[i].y : H / 2),
                active = active[i]
            });
        }
        // 落袋球归到最近的袋口（用于动画末尾）
        foreach (int id in res.potted)
        {
            var b = res.balls.Find(v => v.id == id);
            if (b != null)
            {
                double bd = double.MaxValue; double[] best = POCKETS[0];
                foreach (var p in POCKETS)
                {
                    double d = Math.Sqrt((x[id] - p[0]) * (x[id] - p[0]) + (y[id] - p[1]) * (y[id] - p[1]));
                    if (d < bd) { bd = d; best = p; }
                }
                b.x = best[0]; b.y = best[1];
            }
        }
        if (recordFrames && frames.Count > 0)
        {
            var last = frames[frames.Count - 1];
            foreach (int id in res.potted)
            {
                double bd = double.MaxValue; double[] best = POCKETS[0];
                foreach (var p in POCKETS)
                {
                    double d = Math.Sqrt((last[id * 2] - p[0]) * (last[id * 2] - p[0]) + (last[id * 2 + 1] - p[1]) * (last[id * 2 + 1] - p[1]));
                    if (d < bd) { bd = d; best = p; }
                }
                last[id * 2] = best[0];
                last[id * 2 + 1] = best[1];
            }
        }
        res.firstContact = firstContact;
        return res;
    }
}
