using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>飞行棋 Unity 3D 棋盘：俯视 20×20 棋盘、16 架 3D 小飞机、掷骰走子/跳格/飞棋/撞子动画与点击选飞机。</summary>
public class FeixingGame : MonoBehaviour
{
    private const int SEATS = 4, PLANES = 4, LOOP = 52, TARGET = 57;
    private const float CELL = 1f, BOARD = 16f;
    private const float PLANE_Y = 0.27f;
    private static readonly int[] START = { 0, 13, 26, 39 };
    private static readonly int[] FLY = { 16, 32 };
    private static readonly Color[] SEAT_COLORS =
    {
        new Color(0.94f, 0.35f, 0.29f), new Color(1f, 0.76f, 0.25f),
        new Color(0.30f, 0.55f, 0.97f), new Color(0.22f, 0.84f, 0.77f)
    };
    private static readonly string[] SEAT_NAMES = { "红方", "黄方", "蓝方", "绿方" };

    // 16×16 经典十字跑道（52 格环线，从红方起飞点 [2,7] 起顺时针）
    private static readonly int[][] LOOP_COORDS =
    {
        new[] { 2, 7 }, new[] { 3, 7 }, new[] { 4, 7 }, new[] { 5, 7 }, new[] { 6, 7 }, new[] { 7, 6 }, new[] { 7, 5 }, new[] { 7, 4 }, new[] { 7, 3 }, new[] { 7, 2 }, new[] { 7, 1 }, new[] { 8, 1 }, new[] { 9, 1 },
        new[] { 9, 2 }, new[] { 9, 3 }, new[] { 9, 4 }, new[] { 9, 5 }, new[] { 9, 6 }, new[] { 10, 7 }, new[] { 11, 7 }, new[] { 12, 7 }, new[] { 13, 7 }, new[] { 14, 7 }, new[] { 15, 7 }, new[] { 15, 8 }, new[] { 15, 9 },
        new[] { 14, 9 }, new[] { 13, 9 }, new[] { 12, 9 }, new[] { 11, 9 }, new[] { 10, 9 }, new[] { 9, 10 }, new[] { 9, 11 }, new[] { 9, 12 }, new[] { 9, 13 }, new[] { 9, 14 }, new[] { 9, 15 }, new[] { 8, 15 }, new[] { 7, 15 },
        new[] { 7, 14 }, new[] { 7, 13 }, new[] { 7, 12 }, new[] { 7, 11 }, new[] { 7, 10 }, new[] { 6, 9 }, new[] { 5, 9 }, new[] { 4, 9 }, new[] { 3, 9 }, new[] { 2, 9 }, new[] { 1, 9 }, new[] { 1, 8 }, new[] { 1, 7 }
    };
    private static readonly int[][][] HOME_COORDS = new int[][][]
    {
        new[] { new[] { 2, 8 }, new[] { 3, 8 }, new[] { 4, 8 }, new[] { 5, 8 }, new[] { 6, 8 }, new[] { 7, 8 } },
        new[] { new[] { 8, 2 }, new[] { 8, 3 }, new[] { 8, 4 }, new[] { 8, 5 }, new[] { 8, 6 }, new[] { 8, 7 } },
        new[] { new[] { 14, 8 }, new[] { 13, 8 }, new[] { 12, 8 }, new[] { 11, 8 }, new[] { 10, 8 }, new[] { 9, 8 } },
        new[] { new[] { 8, 14 }, new[] { 8, 13 }, new[] { 8, 12 }, new[] { 8, 11 }, new[] { 8, 10 }, new[] { 8, 9 } }
    };
    private static readonly float[][][] HANGAR_SLOTS = new float[][][]
    {
        new[] { new[] { 1.8f, 1.8f }, new[] { 4.2f, 1.8f }, new[] { 1.8f, 4.2f }, new[] { 4.2f, 4.2f } },
        new[] { new[] { 11.8f, 1.8f }, new[] { 14.2f, 1.8f }, new[] { 11.8f, 4.2f }, new[] { 14.2f, 4.2f } },
        new[] { new[] { 11.8f, 11.8f }, new[] { 14.2f, 11.8f }, new[] { 11.8f, 14.2f }, new[] { 14.2f, 14.2f } },
        new[] { new[] { 1.8f, 11.8f }, new[] { 4.2f, 11.8f }, new[] { 1.8f, 14.2f }, new[] { 4.2f, 14.2f } }
    };

    private Camera cam;
    private Transform root;
    private bool built;
    private bool visible;

    // 状态
    private string phase = "lobby";
    private int you = -1;
    private int turnSeat = 0;
    private int winnerSeat = -1;
    private int dice = -1;
    private bool hasState;
    private readonly List<int> legal = new List<int>();
    private readonly int[,] planes = new int[SEATS, PLANES];
    private bool planesValid;
    private int lastRollSeq = -1;
    private int lastMoveSeq = -1;
    private bool animating;
    private float clickCooldown;

    // 视觉
    private Transform[] planeRoot = new Transform[16];
    private Transform[] planeShadow = new Transform[16];
    private Transform[] planeRing = new Transform[16];
    private Material[] planeMats = new Material[SEATS];
    private Material ringMat, shadowMat;
    private Mesh unitXZ;
    private int lastW, lastH;
    private float time;

    // 每架飞机的动画分段
    private class Seg
    {
        public Vector3 a, b;
        public float yawA, yawB, dur, arc, spin;
    }
    private class PlaneAnim
    {
        public bool active;
        public int idx;
        public float t;
        public readonly List<Seg> segs = new List<Seg>();
        public void Clear() { active = false; segs.Clear(); idx = 0; t = 0; }
    }
    private readonly PlaneAnim[] anims = new PlaneAnim[16];

    // 指针
    private bool ptrDown, usingTouch;
    private Vector2 ptrPos;

    public void Init(Camera camera)
    {
        cam = camera;
        for (int i = 0; i < 16; i++) anims[i] = new PlaneAnim();
    }

    /* ======================= 构建 ======================= */
    private Material StdBase() { var m = Resources.Load<Material>("Base/standard"); return m != null ? m : new Material(Shader.Find("Standard")); }
    private Material TransBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
    private Texture2D Tex(string path) { return Resources.Load<Texture2D>(path); }

    private static Mesh BuildQuadXZ()
    {
        var m = new Mesh();
        m.vertices = new[]
        {
            new Vector3(-0.5f, 0, -0.5f), new Vector3(0.5f, 0, -0.5f),
            new Vector3(-0.5f, 0, 0.5f), new Vector3(0.5f, 0, 0.5f)
        };
        m.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
        m.triangles = new[] { 0, 2, 1, 2, 3, 1 };
        m.RecalculateNormals();
        m.RecalculateBounds();
        return m;
    }

    private Transform MakeQuad(string name, Transform parent, Material mat, Vector3 pos, Vector3 scale, int queue)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = pos;
        go.transform.localScale = scale;
        go.AddComponent<MeshFilter>().sharedMesh = unitXZ;
        var r = go.AddComponent<MeshRenderer>();
        var m = new Material(mat);
        m.renderQueue = queue;
        r.sharedMaterial = m;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        return go.transform;
    }

    private static Vector3 GridToWorld(float gx, float gy)
    {
        return new Vector3(gx - 8f, 0f, 8f - gy);
    }

    private static float LoopYaw(int seat, int progress)
    {
        // 沿环线切线方向（局部 +Z 为机头方向）
        int idx = (START[seat] + progress) % LOOP;
        int nx = idx + 1, px, py, qx, qy;
        if (progress <= 50)
        {
            nx = idx + 1;
            if (nx >= LOOP) nx = 0;
            px = LOOP_COORDS[idx][0]; py = LOOP_COORDS[idx][1];
            qx = LOOP_COORDS[nx][0]; qy = LOOP_COORDS[nx][1];
        }
        else
        {
            // 进入终点跑道
            px = LOOP_COORDS[idx][0]; py = LOOP_COORDS[idx][1];
            qx = HOME_COORDS[seat][0][0]; qy = HOME_COORDS[seat][0][1];
        }
        float dx = qx - px, dz = -(qy - py);
        return Mathf.Atan2(dx, dz) * Mathf.Rad2Deg;
    }

    private static float HomeYaw(int seat, int homeIdx)
    {
        // 终点跑道：红左→右、黄上→下、蓝右→左、绿下→上，全部指向中心
        return seat == 0 ? 90f : seat == 1 ? 180f : seat == 2 ? -90f : 0f;
    }

    private static float PlaneYaw(int seat, int progress)
    {
        if (progress < 0) return seat == 0 ? 90f : seat == 1 ? 180f : seat == 2 ? -90f : 0f;
        if (progress <= 51) return LoopYaw(seat, progress);
        if (progress >= TARGET) return HomeYaw(seat, 5);
        return HomeYaw(seat, progress - 52);
    }

    private static Vector3 PlanePoint(int seat, int plane, int progress)
    {
        if (progress < 0)
        {
            var h = HANGAR_SLOTS[seat][plane];
            return GridToWorld(h[0], h[1]);
        }
        if (progress <= 51)
        {
            var c = LOOP_COORDS[(START[seat] + progress) % LOOP];
            return GridToWorld(c[0] + 0.5f, c[1] + 0.5f);
        }
        int hi = Mathf.Clamp(progress - 52, 0, 5);
        var hc = HOME_COORDS[seat][hi];
        return GridToWorld(hc[0] + 0.5f, hc[1] + 0.5f);
    }

    private void AddPart(Transform parent, PrimitiveType type, Material mat, Vector3 pos, Vector3 scale, Vector3 euler = default(Vector3))
    {
        var go = GameObject.CreatePrimitive(type);
        var col = go.GetComponent<Collider>(); if (col != null) Destroy(col);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = pos;
        go.transform.localScale = scale;
        if (euler != default(Vector3)) go.transform.localEulerAngles = euler;
        var r = go.GetComponent<MeshRenderer>();
        r.sharedMaterial = mat;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
    }

    private Transform BuildPlane(int seat, int plane)
    {
        var rootGo = new GameObject("Plane_" + seat + "_" + plane);
        var rt = rootGo.transform;
        rt.SetParent(root, false);
        var col = planeMats[seat];
        var light = new Material(planeMats[seat]);
        light.color = Color.Lerp(SEAT_COLORS[seat], Color.white, 0.48f);
        var dark = new Material(StdBase());
        dark.color = new Color(0.12f, 0.16f, 0.22f);
        if (dark.HasProperty("_Glossiness")) dark.SetFloat("_Glossiness", 0.55f);
        if (dark.HasProperty("_Metallic")) dark.SetFloat("_Metallic", 0.45f);
        var glass = new Material(StdBase());
        glass.color = new Color(0.06f, 0.16f, 0.28f);
        if (glass.HasProperty("_Glossiness")) glass.SetFloat("_Glossiness", 0.86f);
        if (glass.HasProperty("_Metallic")) glass.SetFloat("_Metallic", 0.2f);
        var glow = new Material(StdBase());
        glow.color = Color.Lerp(SEAT_COLORS[seat], Color.white, 0.35f);
        glow.EnableKeyword("_EMISSION");
        glow.SetColor("_EmissionColor", SEAT_COLORS[seat] * 0.75f);
        var white = new Material(StdBase());
        white.color = new Color(1f, 0.97f, 0.88f);
        if (white.HasProperty("_Glossiness")) white.SetFloat("_Glossiness", 0.55f);

        // 机身（胶囊型流线体）与机头
        AddPart(rt, PrimitiveType.Sphere, col, new Vector3(0, 0.03f, 0.0f), new Vector3(0.20f, 0.155f, 0.82f));
        AddPart(rt, PrimitiveType.Sphere, light, new Vector3(0, 0.04f, 0.30f), new Vector3(0.13f, 0.10f, 0.28f));
        // 驾驶舱玻璃
        AddPart(rt, PrimitiveType.Sphere, glass, new Vector3(0, 0.095f, 0.075f), new Vector3(0.12f, 0.085f, 0.25f));
        // 主翼（后掠）
        for (int s = -1; s <= 1; s += 2)
        {
            AddPart(rt, PrimitiveType.Sphere, col, new Vector3(s * 0.27f, 0.025f, -0.045f), new Vector3(0.58f, 0.045f, 0.27f), new Vector3(0, s * 21f, s * 6f));
            AddPart(rt, PrimitiveType.Sphere, light, new Vector3(s * 0.53f, 0.045f, -0.085f), new Vector3(0.075f, 0.05f, 0.2f), new Vector3(0, s * 21f, s * 6f));
            // 翼面圆标
            AddPart(rt, PrimitiveType.Sphere, white, new Vector3(s * 0.28f, 0.064f, -0.03f), new Vector3(0.115f, 0.012f, 0.115f));
            // 发动机吊舱
            AddPart(rt, PrimitiveType.Cylinder, dark, new Vector3(s * 0.19f, -0.035f, -0.07f), new Vector3(0.085f, 0.13f, 0.085f), new Vector3(90, 0, 0));
            AddPart(rt, PrimitiveType.Sphere, glow, new Vector3(s * 0.19f, -0.035f, -0.205f), new Vector3(0.062f, 0.062f, 0.03f));
            // 尾翼
            AddPart(rt, PrimitiveType.Sphere, col, new Vector3(s * 0.125f, 0.03f, -0.36f), new Vector3(0.25f, 0.035f, 0.15f), new Vector3(0, s * 18f, 0));
        }
        // 垂直尾翼
        AddPart(rt, PrimitiveType.Sphere, light, new Vector3(0, 0.145f, -0.34f), new Vector3(0.055f, 0.24f, 0.22f), new Vector3(-16f, 0, 0));
        // 机身条纹（白）
        AddPart(rt, PrimitiveType.Sphere, white, new Vector3(0, 0.04f, 0.28f), new Vector3(0.095f, 0.07f, 0.12f));
        // 起落架小轮（增加细节）
        AddPart(rt, PrimitiveType.Sphere, dark, new Vector3(0, -0.065f, 0.12f), new Vector3(0.055f, 0.05f, 0.12f));
        AddPart(rt, PrimitiveType.Sphere, dark, new Vector3(0, -0.065f, -0.18f), new Vector3(0.045f, 0.04f, 0.08f));
        return rt;
    }

    public void Build()
    {
        if (built) return;
        built = true;
        root = new GameObject("FeixingRoot").transform;
        root.SetParent(transform, false);
        root.gameObject.SetActive(false);
        unitXZ = BuildQuadXZ();

        var boardTex = Tex("Tex/fx/board");
        var shadowTex = Tex("Tex/billiards/shadow");
        var ringTex = Tex("Tex/billiards/ring");

        var boardMat = new Material(TransBase());
        boardMat.mainTexture = boardTex;
        boardMat.color = Color.white;
        MakeQuad("Board", root, boardMat, new Vector3(0, 0, 0), new Vector3(BOARD, 1f, BOARD), 2000);

        shadowMat = new Material(TransBase());
        shadowMat.mainTexture = shadowTex;
        shadowMat.color = new Color(0f, 0f, 0f, 0.55f);
        ringMat = new Material(TransBase());
        ringMat.mainTexture = ringTex;
        ringMat.color = new Color(1f, 0.88f, 0.46f, 0.95f);

        for (int seat = 0; seat < SEATS; seat++)
        {
            var m = new Material(StdBase());
            m.color = SEAT_COLORS[seat];
            if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", 0.62f);
            if (m.HasProperty("_Metallic")) m.SetFloat("_Metallic", 0.28f);
            m.EnableKeyword("_EMISSION");
            m.SetColor("_EmissionColor", SEAT_COLORS[seat] * 0.16f);
            planeMats[seat] = m;
        }

        for (int i = 0; i < 16; i++)
        {
            planeShadow[i] = MakeQuad("PShadow_" + i, root, shadowMat, new Vector3(0, 0.022f, 0), new Vector3(0.86f, 1f, 0.9f), 3000);
            planeRing[i] = MakeQuad("PRing_" + i, root, ringMat, new Vector3(0, 0.035f, 0), new Vector3(0.92f, 1f, 0.92f), 3020);
            planeRoot[i] = BuildPlane(i / PLANES, i % PLANES);
            planeRing[i].gameObject.SetActive(false);
            planeRoot[i].gameObject.SetActive(false);
            planeShadow[i].gameObject.SetActive(false);
        }
        for (int s = 0; s < SEATS; s++) for (int p = 0; p < PLANES; p++) planes[s, p] = -1;
        FitCamera();
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float half = BOARD * 0.5f + 0.2f;
        float sizeH = half / 0.955f;
        float sizeW = half / (0.955f * Mathf.Max(0.2f, aspect));
        cam.orthographic = true;
        cam.orthographicSize = Mathf.Max(sizeH, sizeW);
        cam.nearClipPlane = 0.1f;
        cam.farClipPlane = 100f;
        cam.transform.position = new Vector3(0, 15f, 0);
        cam.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        cam.backgroundColor = new Color(0.02f, 0.07f, 0.14f, 1f);
        lastW = Screen.width; lastH = Screen.height;
    }

    public void SetVisible(bool on)
    {
        if (on) Build();
        visible = on;
        if (root != null) root.gameObject.SetActive(on);
        if (on) { FitCamera(); SyncAllFromState(); }
    }

    /* ======================= 消息 ======================= */
    private static void Send(Dictionary<string, object> msg) { WebBridge.Send(MiniJson.Serialize(msg)); }
    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }

    private void SnapPlane(int key)
    {
        int seat = key / PLANES, plane = key % PLANES;
        int prog = planes[seat, plane];
        Vector3 pos = PlanePoint(seat, plane, prog);
        planeRoot[key].gameObject.SetActive(true);
        planeShadow[key].gameObject.SetActive(true);
        planeRoot[key].localPosition = new Vector3(pos.x, PLANE_Y, pos.z);
        float yaw = PlaneYaw(seat, prog);
        planeRoot[key].localRotation = Quaternion.Euler(0f, yaw, 0f);
        planeShadow[key].localPosition = new Vector3(pos.x, 0.022f, pos.z);
        planeShadow[key].localRotation = Quaternion.Euler(0f, yaw, 0f);
        // 叠子轻微错开
        int stack = 0;
        for (int j = 0; j < plane; j++) if (planes[seat, j] == prog && prog >= 0) stack++;
        if (prog >= 0 && stack > 0)
        {
            float ox = stack * 0.12f;
            planeRoot[key].localPosition += new Vector3(ox, 0, -ox * 0.65f);
            planeShadow[key].localPosition += new Vector3(ox, 0, -ox * 0.65f);
        }
    }

    private void SyncAllFromState()
    {
        if (!built || !planesValid) return;
        bool show = phase == "playing" || phase == "ended";
        for (int k = 0; k < 16; k++)
        {
            if (!show) { planeRoot[k].gameObject.SetActive(false); planeShadow[k].gameObject.SetActive(false); continue; }
            if (!anims[k].active) SnapPlane(k);
        }
        RefreshRings();
    }

    private void RefreshRings()
    {
        bool canPick = phase == "playing" && turnSeat == you && dice > 0 && !animating && legal.Count > 0;
        for (int k = 0; k < 16; k++)
        {
            int seat = k / PLANES, plane = k % PLANES;
            bool on = canPick && seat == you && legal.Contains(plane) && planes[seat, plane] != TARGET;
            if (planeRing[k].gameObject.activeSelf != on) planeRing[k].gameObject.SetActive(on);
            if (on)
            {
                Vector3 p = planeRoot[k].localPosition;
                planeRing[k].localPosition = new Vector3(p.x, 0.04f, p.z);
            }
        }
    }

    private void StartPlaneAnim(int key, List<Seg> segs)
    {
        if (segs == null || segs.Count == 0) return;
        anims[key].Clear();
        anims[key].segs.AddRange(segs);
        anims[key].active = true;
        animating = true;
        planeRoot[key].gameObject.SetActive(true);
        planeShadow[key].gameObject.SetActive(true);
    }

    private Seg MakeSeg(Vector3 from, Vector3 to, float yawFrom, float yawTo, float dur, float arc, float spin = 0f)
    {
        return new Seg { a = new Vector3(from.x, PLANE_Y, from.z), b = new Vector3(to.x, PLANE_Y, to.z), yawA = yawFrom, yawB = yawTo, dur = dur, arc = arc, spin = spin };
    }

    private static float YawOf(Transform t) { return t.eulerAngles.y; }

    private void StartMoveAnim(Dictionary<string, object> mv)
    {
        int seat = MiniJson.Int(mv, "seat", -1);
        int plane = MiniJson.Int(mv, "plane", -1);
        if (seat < 0 || seat >= SEATS || plane < 0 || plane >= PLANES) return;
        int key = seat * PLANES + plane;
        bool launch = MiniJson.Bool(mv, "launch", false);
        int from = MiniJson.Int(mv, "from", -1);
        int landing = MiniJson.Int(mv, "landing", 0);
        int to = MiniJson.Int(mv, "to", 0);
        var jumpObj = mv.ContainsKey("jumpTo") ? mv["jumpTo"] : null;
        var flyObj = mv.ContainsKey("flyTo") ? mv["flyTo"] : null;
        int jumpTo = jumpObj == null ? -1 : (int)Math.Round(ToD(jumpObj));
        int flyTo = flyObj == null ? -1 : (int)Math.Round(ToD(flyObj));
        var segs = new List<Seg>();
        Vector3 curPos = planeRoot[key].localPosition;
        float curYaw = YawOf(planeRoot[key]);
        if (launch)
        {
            Vector3 tgt = PlanePoint(seat, plane, 0);
            segs.Add(MakeSeg(curPos, tgt, curYaw, PlaneYaw(seat, 0), 0.34f, 0.62f));
        }
        else
        {
            Vector3 prev = PlanePoint(seat, plane, from);
            float yaw = PlaneYaw(seat, from);
            // 如果当前显示位置远离起点（例如中途打断），先从当前位置快速飞到起点
            if (Vector3.Distance(new Vector3(curPos.x, 0, curPos.z), new Vector3(prev.x, 0, prev.z)) > 0.4f)
                segs.Add(MakeSeg(curPos, prev, curYaw, yaw, 0.12f, 0.1f));
            int rollEnd = landing;
            for (int p = from + 1; p <= rollEnd; p++)
            {
                Vector3 tgt = PlanePoint(seat, plane, p);
                segs.Add(MakeSeg(prev, tgt, yaw, PlaneYaw(seat, p), 0.058f, 0.07f));
                prev = tgt; yaw = PlaneYaw(seat, p);
            }
            if (jumpTo >= 0)
            {
                Vector3 tgt = PlanePoint(seat, plane, jumpTo);
                segs.Add(MakeSeg(prev, tgt, yaw, PlaneYaw(seat, jumpTo), 0.22f, 0.38f));
                prev = tgt; yaw = PlaneYaw(seat, jumpTo);
            }
            if (flyTo >= 0)
            {
                Vector3 tgt = PlanePoint(seat, plane, flyTo);
                segs.Add(MakeSeg(prev, tgt, yaw, PlaneYaw(seat, flyTo), 0.44f, 1.05f, 180f));
                prev = tgt; yaw = PlaneYaw(seat, flyTo);
            }
            // 至少有一个从当前位置到路径起点的段
            if (segs.Count == 0 && to != from)
            {
                Vector3 tgt = PlanePoint(seat, plane, to);
                segs.Add(MakeSeg(curPos, tgt, curYaw, PlaneYaw(seat, to), 0.24f, 0.2f));
            }
        }
        if (segs.Count == 0 && to != from)
        {
            Vector3 tgt = PlanePoint(seat, plane, to);
            segs.Add(MakeSeg(curPos, tgt, curYaw, PlaneYaw(seat, to), 0.3f, 0.2f));
        }
        StartPlaneAnim(key, segs);
    }

    private void StartReturnAnim(int seat, int plane)
    {
        int key = seat * PLANES + plane;
        Vector3 cur = planeRoot[key].localPosition;
        Vector3 tgt = PlanePoint(seat, plane, -1);
        var seg = new List<Seg> { MakeSeg(cur, tgt, YawOf(planeRoot[key]), PlaneYaw(seat, -1), 0.42f, 0.6f, 200f) };
        StartPlaneAnim(key, seg);
    }

    private void OnMoveState(Dictionary<string, object> mv)
    {
        string type = MiniJson.Str(mv, "type", "");
        int seat = MiniJson.Int(mv, "seat", -1);
        if (type == "move")
        {
            // 被撞回的飞机：先从旧位置飞回机场
            var caps = MiniJson.AsList(mv.ContainsKey("captured") ? mv["captured"] : null);
            if (caps != null)
            {
                for (int i = 0; i < caps.Count; i++)
                {
                    var c = MiniJson.AsDict(caps[i]);
                    if (c == null) continue;
                    int cs = MiniJson.Int(c, "seat", -1), cp = MiniJson.Int(c, "plane", -1);
                    if (cs < 0 || cs >= SEATS || cp < 0 || cp >= PLANES) continue;
                    int ck = cs * PLANES + cp;
                    Vector3 cur = planeRoot[ck].localPosition;
                    Vector3 tgt = PlanePoint(cs, cp, -1);
                    var seg = new List<Seg> { MakeSeg(cur, tgt, YawOf(planeRoot[ck]), PlaneYaw(cs, -1), 0.42f, 0.55f, -220f) };
                    StartPlaneAnim(ck, seg);
                }
            }
            StartMoveAnim(mv);
        }
        else if (type == "tripleSix" && seat >= 0 && seat < SEATS)
        {
            for (int p = 0; p < PLANES; p++)
            {
                int key = seat * PLANES + p;
                // 三次 6 惩罚：所有己方飞机回机场（已经不动的也飞回）
                if (planeRoot[key].gameObject.activeSelf) StartReturnAnim(seat, p);
                else anims[key].Clear();
            }
        }
        RefreshRings();
    }

    public void OnState(Dictionary<string, object> d)
    {
        Build();
        if (!visible) SetVisible(true);
        phase = MiniJson.Str(d, "phase", "playing");
        you = MiniJson.Int(d, "you", -1);
        turnSeat = MiniJson.Int(d, "turnSeat", 0);
        winnerSeat = MiniJson.Int(d, "winnerSeat", -1);
        dice = d.ContainsKey("dice") && d["dice"] != null ? (int)Math.Round(ToD(d["dice"])) : -1;
        legal.Clear();
        var la = MiniJson.AsList(d.ContainsKey("legal") ? d["legal"] : null);
        if (la != null) for (int i = 0; i < la.Count; i++) legal.Add((int)Math.Round(ToD(la[i])));

        var oldPlanes = new int[SEATS, PLANES];
        Array.Copy(planes, oldPlanes, planes.Length);
        var pa = MiniJson.AsList(d.ContainsKey("planes") ? d["planes"] : null);
        if (pa != null)
        {
            for (int s = 0; s < SEATS; s++)
            {
                var row = s < pa.Count ? MiniJson.AsList(pa[s]) : null;
                for (int p = 0; p < PLANES; p++)
                    planes[s, p] = row != null && p < row.Count ? (int)Math.Round(ToD(row[p])) : -1;
            }
            planesValid = true;
        }
        else planesValid = false;

        var lr = MiniJson.AsDict(d.ContainsKey("lastRoll") ? d["lastRoll"] : null);
        int rollSeq = lr != null ? MiniJson.Int(lr, "seq", -1) : -1;
        bool newRoll = rollSeq >= 0 && rollSeq != lastRollSeq;
        if (newRoll) lastRollSeq = rollSeq;

        var mv = MiniJson.AsDict(d.ContainsKey("lastMove") ? d["lastMove"] : null);
        int moveSeq = mv != null ? MiniJson.Int(mv, "seq", -1) : -1;
        bool newMove = mv != null && moveSeq >= 0 && moveSeq != lastMoveSeq;
        if (newMove) lastMoveSeq = moveSeq;

        hasState = true;
        bool show = phase == "playing" || phase == "ended";
        if (!show)
        {
            for (int k = 0; k < 16; k++)
            {
                anims[k].Clear();
                planeRoot[k].gameObject.SetActive(false);
                planeShadow[k].gameObject.SetActive(false);
                planeRing[k].gameObject.SetActive(false);
            }
            animating = false;
            return;
        }
        if (newMove)
        {
            OnMoveState(mv);
        }
        // 非动画中的飞机立即同步到新状态（已在动画中的飞机继续播放，不打断）
        bool anyAnim = false;
        for (int k = 0; k < 16; k++)
        {
            if (anims[k].active) { anyAnim = true; continue; }
            SnapPlane(k);
        }
        animating = anyAnim;
        RefreshRings();
        pendingClickCheck();
    }

    private void pendingClickCheck() { clickCooldown = Mathf.Max(clickCooldown, 0.05f); }

    private void UpdateAnims(float dt)
    {
        bool any = false;
        for (int k = 0; k < 16; k++)
        {
            var a = anims[k];
            if (!a.active) continue;
            any = true;
            a.t += dt;
            while (a.active && a.idx < a.segs.Count && a.t >= a.segs[a.idx].dur)
            {
                a.t -= a.segs[a.idx].dur;
                a.idx++;
                if (a.idx >= a.segs.Count) { a.active = false; break; }
            }
            if (!a.active)
            {
                int seat = k / PLANES, plane = k % PLANES;
                a.Clear();
                planeRoot[k].gameObject.SetActive(true);
                planeShadow[k].gameObject.SetActive(true);
                SnapPlane(k);
                continue;
            }
            var seg = a.segs[a.idx];
            float e = Mathf.Clamp01(seg.dur > 0.0001f ? a.t / seg.dur : 1f);
            float es = e * e * (3f - 2f * e);
            Vector3 pos = Vector3.Lerp(seg.a, seg.b, es);
            float y = PLANE_Y + seg.arc * Mathf.Sin(Mathf.PI * e);
            planeRoot[k].localPosition = new Vector3(pos.x, y, pos.z);
            float yaw = Mathf.LerpAngle(seg.yawA, seg.yawB, es) + seg.spin * e;
            planeRoot[k].localRotation = Quaternion.Euler(0f, yaw, 0f);
            // 阴影跟随地面并随高度扩大/变淡
            float h = Mathf.Clamp01((y - PLANE_Y) / 0.95f);
            planeShadow[k].localPosition = new Vector3(pos.x, 0.022f, pos.z);
            planeShadow[k].localRotation = Quaternion.Euler(0f, yaw, 0f);
            float ss = 1f + h * 0.35f;
            planeShadow[k].localScale = new Vector3(0.86f * ss, 1f, 0.9f * ss);
        }
        animating = any;
    }

    private void Update()
    {
        if (!built || !visible) return;
        time += Time.unscaledDeltaTime;
        if (Screen.width != lastW || Screen.height != lastH) FitCamera();

        UpdateAnims(Mathf.Min(0.05f, Time.deltaTime));
        // 待机悬浮 + 可选高亮光圈呼吸
        if (!animating && planesValid)
        {
            bool canPick = phase == "playing" && turnSeat == you && dice > 0 && legal.Count > 0;
            int shown = 0;
            for (int k = 0; k < 16; k++)
            {
                if (!planeRoot[k].gameObject.activeSelf) continue;
                var a = anims[k];
                if (a.active) continue;
                int seat = k / PLANES, plane = k % PLANES;
                int prog = planes[seat, plane];
                Vector3 basePos = PlanePoint(seat, plane, prog);
                int stack = 0;
                for (int j = 0; j < plane; j++) if (planes[seat, j] == prog && prog >= 0) stack++;
                if (prog >= 0 && stack > 0) basePos += new Vector3(stack * 0.12f, 0, -stack * 0.12f * 0.65f);
                float bob = Mathf.Sin(time * 2.1f + k * 0.7f) * 0.025f + (prog == TARGET ? 0.02f : 0f);
                planeRoot[k].localPosition = new Vector3(basePos.x, PLANE_Y + bob, basePos.z);
                if (prog < 0) planeRoot[k].localRotation = Quaternion.Euler(0f, PlaneYaw(seat, prog), 0f);
                else planeRoot[k].localRotation = Quaternion.Euler(0f, PlaneYaw(seat, prog), 0f);
            }
            float pulse = 1f + Mathf.Sin(time * 5f) * 0.06f;
            for (int k = 0; k < 16; k++)
            {
                if (planeRing[k].gameObject.activeSelf)
                {
                    planeRing[k].localScale = new Vector3(0.92f * pulse, 1f, 0.92f * pulse);
                    var p = planeRoot[k].localPosition;
                    planeRing[k].localPosition = new Vector3(p.x, 0.04f, p.z);
                }
            }
        }
        if (clickCooldown > 0) clickCooldown -= Time.unscaledDeltaTime;
        HandleInput();
    }

    /* ======================= 输入（点选高亮飞机） ======================= */
    private bool MyTurnNow()
    {
        return phase == "playing" && you >= 0 && turnSeat == you && dice > 0 && legal.Count > 0 && !animating && clickCooldown <= 0f;
    }

    private void TryClick(Vector2 screenPos, bool touch)
    {
        if (!MyTurnNow()) return;
        Vector3 world;
        if (cam.orthographic)
        {
            float zDist = Mathf.Abs(cam.transform.position.y - 0.15f);
            world = cam.ScreenToWorldPoint(new Vector3(screenPos.x, screenPos.y, zDist));
        }
        else
        {
            Ray ray = cam.ScreenPointToRay(new Vector3(screenPos.x, screenPos.y, 0f));
            float t = -ray.origin.y / ray.direction.y;
            world = ray.origin + ray.direction * t;
        }
        int best = -1;
        float bd = 0.62f;
        for (int p = 0; p < PLANES; p++)
        {
            if (!legal.Contains(p)) continue;
            int key = you * PLANES + p;
            if (!planeRoot[key].gameObject.activeSelf) continue;
            Vector3 pos = planeRoot[key].localPosition;
            // 命中判定：优先最近，允许点击飞机半径
            float dx = pos.x - world.x, dz = pos.z - world.z;
            float dist = Mathf.Sqrt(dx * dx + dz * dz);
            if (dist < bd) { bd = dist; best = p; }
        }
        if (best >= 0)
        {
            clickCooldown = 0.35f;
            Send(new Dictionary<string, object> { { "type", "fxMove" }, { "plane", best } });
        }
    }

    private void HandleInput()
    {
        if (phase != "playing") { ptrDown = false; return; }
        // 优先触摸
        if (!ptrDown)
        {
            if (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Began)
            {
                usingTouch = true;
                ptrDown = true;
                ptrPos = Input.GetTouch(0).position;
            }
            else if (Input.GetMouseButtonDown(0))
            {
                usingTouch = false;
                ptrDown = true;
                ptrPos = Input.mousePosition;
            }
        }
        else if (usingTouch)
        {
            if (Input.touchCount > 0)
            {
                Touch t = Input.GetTouch(0);
                if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled)
                {
                    ptrDown = false;
                    if (t.phase == TouchPhase.Ended) TryClick(t.position, true);
                }
            }
            else { ptrDown = false; }
        }
        else
        {
            if (Input.GetMouseButtonUp(0))
            {
                ptrDown = false;
                TryClick((Vector2)Input.mousePosition, false);
            }
        }
    }
}
