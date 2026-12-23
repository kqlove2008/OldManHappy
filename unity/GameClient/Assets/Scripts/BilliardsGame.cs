using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>Unity 端台球渲染 + 物理动画 + 触摸/鼠标瞄准蓄力交互（嵌入式，与网页端通过桥消息同步）。</summary>
public class BilliardsGame : MonoBehaviour
{
    private const float SCALE = 0.1f; // 物理单位 → 世界单位
    private const float R_W = (float)BilliardsPhysics.R * SCALE;

    private Camera cam;
    private Transform root;
    private bool built;

    // 显示状态
    private bool visible;
    private string phase = "lobby";
    private int you = -1;
    private int turn = 0;
    private int shotCount = 0;
    private bool ballInHand = false;
    private int handledSeq = 0;
    private bool hasState = false;
    private List<BBall> steady = new List<BBall>();   // 静止球（含本地自由球摆放）
    private List<BBall> target = new List<BBall>();   // 服务器最终球位
    private List<BBall> display = new List<BBall>();

    // 交互
    private float aimAngle = 0f;
    private bool charging = false;
    private float chargeStart = 0f;
    private float power = 0.06f;
    private bool placing = false;
    private bool ballPlaced = false;
    private float[] cuePos = null; // 自由球本地摆放位置（物理）
    private bool sentWaiting = false;
    private int sentSeq = 0;
    private bool chargeMsgOn = false;
    private float lastChargeSent = -1f;
    private bool lastPlacedSent = false;
    private bool hadTouch = false;

    // 动画
    private class Anim
    {
        public int seq;
        public int shooter;
        public List<double[]> frames;
        public List<BEvent> events;
        public int i = 0;
        public double elapsed = 0;
        public int eventIdx = 0;
        public double[][] prev;
        public HashSet<int> hidden = new HashSet<int>();
        public SimResult sim;
    }
    private Anim anim;
    private float lastClackAt = -1f, lastRailAt = -1f, lastPotAt = -1f;

    // 场景对象
    private Transform[] ballT = new Transform[16];
    private Transform[] shadowT = new Transform[16];
    private Transform cueT;
    private Transform ghostT;
    private Transform ghostRingT, targetRingT, cueRingT;
    private Transform aimLineT, objLineT;
    private Material lineMat, objLineMat, ringCueMat, ghostMat;
    private Texture2D whiteTex, ringTex, shadowTex, tableTex;
    private int lastW, lastH;

    private static double w2x(double px) { return (px - BilliardsPhysics.W / 2) * SCALE; }
    private static double w2z(double py) { return (py - BilliardsPhysics.H / 2) * SCALE; }

    public void Init(Camera camera)
    {
        cam = camera;
    }

    private Material BaseMat() { var m = Resources.Load<Material>("Base/standard"); return m != null ? m : new Material(Shader.Find("Standard")); }
    private Material TransparentBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
    private Texture2D Tex(string name) { return Resources.Load<Texture2D>("Tex/billiards/" + name); }

    private Mesh FlatQuadMesh(float w, float h, float vFlip = 0f)
    {
        // 位于 XZ 平面（y=0），朝上(+Y)；u 沿 +X，v 沿 +Z
        var mesh = new Mesh();
        float x0 = -w / 2, x1 = w / 2, z0 = -h / 2, z1 = h / 2;
        mesh.vertices = new[]
        {
            new Vector3(x0, 0, z0), new Vector3(x1, 0, z0), new Vector3(x0, 0, z1), new Vector3(x1, 0, z1)
        };
        float v0 = vFlip > 0.5f ? 1f : 0f, v1 = vFlip > 0.5f ? 0f : 1f;
        mesh.uv = new[]
        {
            new Vector2(0, v0), new Vector2(1, v0), new Vector2(0, v1), new Vector2(1, v1)
        };
        mesh.triangles = new[] { 0, 2, 1, 2, 3, 1 };
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        return mesh;
    }

    private Transform MakeQuad(string name, Mesh mesh, Material mat, float y, Transform parent)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = new Vector3(0, y, 0);
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        var r = go.AddComponent<MeshRenderer>();
        r.sharedMaterial = mat;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        return go.transform;
    }

    private Transform MakeUnitQuad(string name, Material mat, Transform parent, float y)
    {
        return MakeQuad(name, FlatQuadMesh(1f, 1f, 0f), mat, y, parent);
    }

    private Material TintMat(string baseRes, Texture tex, Color color, float alpha = 1f)
    {
        Material template = baseRes == "standard" ? BaseMat() : TransparentBase();
        var m = new Material(template);
        if (tex != null) m.mainTexture = tex;
        color.a = alpha;
        m.color = color;
        if (baseRes == "standard")
        {
            if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", 0.82f);
            if (m.HasProperty("_Metallic")) m.SetFloat("_Metallic", 0f);
            if (m.HasProperty("_SpecularHighlights")) m.SetFloat("_SpecularHighlights", 1f);
        }
        return m;
    }

    private void Build()
    {
        if (built) return;
        built = true;
        if (root == null)
        {
            root = new GameObject("BilliardsRoot").transform;
            root.SetParent(transform, false);
        }
        root.gameObject.SetActive(false);

        whiteTex = Tex("white");
        if (whiteTex == null) { whiteTex = new Texture2D(2, 2); whiteTex.SetPixels(new[] { Color.white, Color.white, Color.white, Color.white }); whiteTex.Apply(); }
        ringTex = Tex("ring");
        shadowTex = Tex("shadow");
        tableTex = Tex("table");

        // ---------- 球桌贴图（俯视，一次性烘焙） ----------
        if (tableTex != null)
        {
            tableTex.wrapMode = TextureWrapMode.Clamp;
            float w = 2048f / 163f; // 与生成脚本里的 163 px/world 对应
            float h = 1216f / 163f;
            var tm = TintMat("transparent", tableTex, Color.white, 1f);
            tm.renderQueue = 2000;
            MakeQuad("Table", FlatQuadMesh(w, h, 0f), tm, 0f, root);
        }

        // ---------- 球 ----------
        var ballGeo = Resources.GetBuiltinResource<Mesh>("Sphere.fbx");
        // CreatePrimitive 更稳妥（不同版本内置资源路径不同）
        for (int id = 0; id <= 15; id++)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            go.name = "Ball_" + id;
            var col = go.GetComponent<Collider>();
            if (col != null) Destroy(col);
            go.transform.SetParent(root, false);
            go.transform.localScale = Vector3.one * (2f * R_W);
            var tex = Tex("ball_" + id);
            var mat = new Material(BaseMat());
            if (tex != null) mat.mainTexture = tex;
            mat.color = Color.white;
            if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", 0.86f);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", 0f);
            if (mat.HasProperty("_SpecularHighlights")) mat.SetFloat("_SpecularHighlights", 1f);
            var rend = go.GetComponent<MeshRenderer>();
            rend.sharedMaterial = mat;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;
            ballT[id] = go.transform;
            go.SetActive(false);

            var shMat = TintMat("transparent", shadowTex, new Color(0, 0, 0, 0.62f), 0.62f);
            shMat.renderQueue = 3000;
            var sh = MakeUnitQuad("Shadow_" + id, shMat, root, 0.012f);
            sh.localScale = new Vector3(R_W * 4.0f, 1f, R_W * 4.0f);
            shadowT[id] = sh;
            sh.gameObject.SetActive(false);
        }

        // ---------- 球杆 ----------
        var cueGo = new GameObject("Cue");
        cueT = cueGo.transform;
        cueT.SetParent(root, false);
        // 沿本地 +X 指向击球方向；杆身向 -X 延伸
        AddCueSeg(cueT, 0.00f, 3.9f, 0.052f, 0.026f, new Color(0.86f, 0.68f, 0.44f), 0.45f);      // 前段木纹
        AddCueSeg(cueT, -0.10f, 0.14f, 0.027f, 0.027f, new Color(0.96f, 0.93f, 0.86f), 0.35f);     // 先角
        AddCueSeg(cueT, 0.035f, 0.07f, 0.027f, 0.024f, new Color(0.25f, 0.48f, 0.75f), 0.15f);     // 皮头
        AddCueSeg(cueT, 3.90f, 0.05f, 0.036f, 0.036f, new Color(0.85f, 0.66f, 0.32f), 0.8f);       // 金环
        AddCueSeg(cueT, 4.65f, 1.45f, 0.068f, 0.055f, new Color(0.10f, 0.08f, 0.07f), 0.75f);      // 黑檀后把
        AddCueSeg(cueT, 5.41f, 0.10f, 0.070f, 0.070f, new Color(0.85f, 0.66f, 0.32f), 0.85f);      // 金环
        AddCueSeg(cueT, 5.82f, 0.72f, 0.074f, 0.072f, new Color(0.08f, 0.22f, 0.19f), 0.2f);       // 握把
        AddCueSeg(cueT, 6.20f, 0.06f, 0.072f, 0.064f, new Color(0.85f, 0.66f, 0.32f), 0.85f);      // 尾环
        cueT.gameObject.SetActive(false);

        // ---------- 瞄准辅助 ----------
        var ghostGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        var gcol = ghostGo.GetComponent<Collider>(); if (gcol != null) Destroy(gcol);
        ghostT = ghostGo.transform;
        ghostT.SetParent(root, false);
        ghostT.localScale = Vector3.one * (2f * R_W * 0.985f);
        var ghostR = ghostGo.GetComponent<MeshRenderer>();
        var gm = new Material(BaseMat());
        gm.color = new Color(1f, 1f, 1f, 0.4f);
        SetupFadeMaterial(gm);
        ghostR.sharedMaterial = gm;
        ghostR.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        ghostGo.SetActive(false);

        // 环形指示器贴图（自绘 ring.png）
        var ringMatBase = TintMat("transparent", ringTex, new Color(1f, 0.94f, 0.76f, 0.9f), 0.9f);
        ringMatBase.renderQueue = 3100;
        ghostRingT = MakeUnitQuad("GhostRing", new Material(ringMatBase), root, 0.02f);
        ghostRingT.localScale = new Vector3(R_W * 2.5f, 1f, R_W * 2.5f);
        ghostRingT.gameObject.SetActive(false);

        var targetMat = TintMat("transparent", ringTex, new Color(1f, 0.86f, 0.45f, 0.95f), 0.95f);
        targetMat.renderQueue = 3100;
        targetRingT = MakeUnitQuad("TargetRing", targetMat, root, 0.022f);
        targetRingT.localScale = new Vector3(R_W * 2.9f, 1f, R_W * 2.9f);
        targetRingT.gameObject.SetActive(false);

        var cueRingMat = TintMat("transparent", ringTex, new Color(1f, 0.88f, 0.5f, 0.85f), 0.85f);
        cueRingMat.renderQueue = 3100;
        cueRingT = MakeUnitQuad("CueRing", cueRingMat, root, 0.022f);
        cueRingT.localScale = new Vector3(R_W * 3.1f, 1f, R_W * 3.1f);
        root.gameObject.SetActive(false);
        cueRingT.gameObject.SetActive(false);

        var whiteQuad = FlatQuadMesh(1f, 1f, 0f);
        lineMat = TintMat("transparent", whiteTex, new Color(1f, 0.96f, 0.8f, 0.92f), 0.92f);
        lineMat.renderQueue = 3050;
        aimLineT = new GameObject("AimLine").transform;
        aimLineT.SetParent(root, false);
        aimLineT.gameObject.AddComponent<MeshFilter>().sharedMesh = whiteQuad;
        var alr = aimLineT.gameObject.AddComponent<MeshRenderer>();
        alr.sharedMaterial = lineMat;
        alr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        aimLineT.gameObject.SetActive(false);

        objLineMat = TintMat("transparent", whiteTex, new Color(0.55f, 0.96f, 0.82f, 0.9f), 0.9f);
        objLineMat.renderQueue = 3050;
        objLineT = new GameObject("ObjLine").transform;
        objLineT.SetParent(root, false);
        objLineT.gameObject.AddComponent<MeshFilter>().sharedMesh = whiteQuad;
        var olr = objLineT.gameObject.AddComponent<MeshRenderer>();
        olr.sharedMaterial = objLineMat;
        olr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        objLineT.gameObject.SetActive(false);

        FitCamera();
    }

    private void AddCueSeg(Transform parent, float xStart, float len, float rTip, float rButt, Color color, float smooth)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        var col = go.GetComponent<Collider>(); if (col != null) Destroy(col);
        go.transform.SetParent(parent, false);
        // Unity Cylinder 沿 Y 轴、高 2、半径 0.5；缩放后沿 X 轴放置
        go.transform.localRotation = Quaternion.Euler(0, 0, 90f);
        // 让细端朝 +X（tip 在 xStart 附近，杆尾在 xStart+len）
        float avgR = (rTip + rButt) * 0.5f;
        go.transform.localScale = new Vector3(avgR * 2f, len * 0.5f, avgR * 2f);
        go.transform.localPosition = new Vector3(-(xStart + len * 0.5f), 0, 0);
        var rend = go.GetComponent<MeshRenderer>();
        var m = new Material(BaseMat());
        m.color = color;
        if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", smooth);
        if (m.HasProperty("_Metallic")) m.SetFloat("_Metallic", smooth > 0.6f ? 0.85f : 0.05f);
        rend.sharedMaterial = m;
        rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
    }

    private void SetupFadeMaterial(Material m)
    {
        if (!m.HasProperty("_Mode")) return;
        m.SetFloat("_Mode", 3f);
        m.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
        m.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
        m.SetInt("_ZWrite", 0);
        m.DisableKeyword("_ALPHATEST_ON");
        m.EnableKeyword("_ALPHABLEND_ON");
        m.DisableKeyword("_ALPHAPREMULTIPLY_ON");
        m.renderQueue = 3000;
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float tw = 2048f / 163f, th = 1216f / 163f;
        float sizeH = (th * 0.5f) / 0.945f;
        float sizeW = (tw * 0.5f) / (0.955f * aspect);
        cam.orthographic = true;
        cam.orthographicSize = Mathf.Max(sizeH, sizeW);
        cam.transform.position = new Vector3(0, 12f, 0);
        cam.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        lastW = Screen.width; lastH = Screen.height;
    }

    public void SetVisible(bool on)
    {
        visible = on;
        if (root != null) root.gameObject.SetActive(on);
        if (!on) StopInteractions();
    }

    private void StopInteractions()
    {
        charging = false;
        placing = false;
        if (chargeMsgOn) { chargeMsgOn = false; Send(new Dictionary<string, object> { { "type", "blCharge" }, { "on", false }, { "power", 0f } }); }
    }

    private static void Send(Dictionary<string, object> msg)
    {
        WebBridge.Send(MiniJson.Serialize(msg));
    }

    private bool CanShoot()
    {
        return visible && built && hasState && phase == "playing" && you >= 0 && turn == you && anim == null && !sentWaiting;
    }

    private bool FreeBallActive()
    {
        return CanShoot() && ballInHand && (!ballPlaced || placing);
    }

    /* =================== 页面状态同步 =================== */

    public void OnState(Dictionary<string, object> d)
    {
        if (!built) Build();
        if (!visible) SetVisible(true);

        string prevPhase = phase;
        hasState = true;
        phase = MiniJson.Str(d, "phase", "playing");
        you = MiniJson.Has(d, "you") ? MiniJson.Int(d, "you", -1) : -1;
        turn = MiniJson.Int(d, "turn", 0);
        shotCount = MiniJson.Int(d, "shotCount", 0);
        ballInHand = MiniJson.Bool(d, "ballInHand", false);
        int shotSeq = MiniJson.Int(d, "shotSeq", 0);
        shotSeqLocal = shotSeq;
        if (sentWaiting && shotSeq > sentSeq) sentWaiting = false;

        var ballsIn = MiniJson.AsList(d.ContainsKey("balls") ? d["balls"] : null);
        var serverBalls = new List<BBall>();
        if (ballsIn != null)
        {
            foreach (var o in ballsIn)
            {
                var arr = MiniJson.AsList(o);
                if (arr != null && arr.Count >= 4)
                {
                    serverBalls.Add(new BBall
                    {
                        id = (int)ToD(arr[0]),
                        x = ToD(arr[1]),
                        y = ToD(arr[2]),
                        active = ToD(arr[3]) != 0
                    });
                }
            }
        }
        if (serverBalls.Count == 16)
        {
            serverBalls.Sort((a, b) => a.id.CompareTo(b.id));
            target = serverBalls;
        }
        else if (target.Count == 0)
        {
            target = BilliardsPhysics.RackBalls();
        }

        // 新的一杆：用动画播放（从上一静止球位重演物理）
        var ls = MiniJson.AsDict(d.ContainsKey("lastShot") ? d["lastShot"] : null);
        if (ls != null && phase != "lobby")
        {
            int seq = MiniJson.Int(ls, "seq", 0);
            if (seq > handledSeq && anim == null)
            {
                handledSeq = seq;
                double angle = Num(ls, "angle", 0);
                double pw = Num(ls, "power", 0.5);
                int shooter = MiniJson.Int(ls, "shooter", 0);
                var fromBalls = steady.Count == 16 ? BilliardsPhysics.Clone(steady) : BilliardsPhysics.Clone(target);
                StartAnim(fromBalls, angle, pw, seq, shooter);
                sentWaiting = false;
                cuePos = null;
                ballPlaced = false;
                aimAngle = DefaultAim(target, you);
            }
        }

        if (anim == null)
        {
            // 若之前有本地自由球摆放，保留
            steady = BilliardsPhysics.Clone(target);
            if (cuePos != null && ballInHand && ballPlaced)
            {
                var cue = steady.Find(b => b.id == 0);
                if (cue != null) { cue.x = cuePos[0]; cue.y = cuePos[1]; cue.active = true; }
            }
            SyncDisplayFromSteady();
        }
        else
        {
            // 动画中仅记录目标，等播完对齐
        }

        // 新回合 / 非自由球时重置摆球状态
        bool myTurnNow = phase == "playing" && turn == you;
        if (!myTurnNow || !ballInHand)
        {
            if (!(anim == null && cuePos != null && ballInHand && ballPlaced))
            {
                cuePos = null;
                ballPlaced = false;
            }
            if (lastPlacedSent) SendPlaced(false);
        }
        else if (aimAngle == 0f || anim == null)
        {
            aimAngle = DefaultAim(steady.Count == 16 ? steady : target, you);
        }
        if (!myTurnNow) StopInteractions();
        if (prevPhase != "playing" && phase == "playing") { aimAngle = DefaultAim(steady.Count == 16 ? steady : target, you); }
    }

    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o, System.Globalization.CultureInfo.InvariantCulture), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }
    private static double Num(Dictionary<string, object> d, string key, double def)
    {
        object v;
        if (d != null && d.TryGetValue(key, out v) && v != null) return ToD(v);
        return def;
    }

    private static float DefaultAim(List<BBall> balls, int seat)
    {
        var cue = balls.Find(b => b.id == 0 && b.active);
        if (cue == null) return seat == 1 ? Mathf.PI : 0f;
        BBall best = null; double bd = double.MaxValue;
        foreach (var b in balls)
        {
            if (!b.active || b.id == 0 || b.id == 8) continue;
            double d = Math.Sqrt((b.x - cue.x) * (b.x - cue.x) + (b.y - cue.y) * (b.y - cue.y));
            if (d < bd) { bd = d; best = b; }
        }
        if (best == null) return seat == 1 ? Mathf.PI : 0f;
        return (float)Math.Atan2(best.y - cue.y, best.x - cue.x);
    }

    private void StartAnim(List<BBall> from, double angle, double power, int seq, int shooter)
    {
        var sim = BilliardsPhysics.Simulate(from, angle, power, true);
        var frames = sim.frames.Count > 0 ? sim.frames : new List<double[]> { FlatFrame(from) };
        var prev = new double[16][];
        for (int i = 0; i < 16; i++)
        {
            var b = from.Find(v => v.id == i);
            prev[i] = new[] { b != null ? b.x : 0, b != null ? b.y : 0 };
        }
        anim = new Anim { seq = seq, shooter = shooter, frames = frames, events = sim.events, prev = prev, sim = sim };
        // 动画前把球位重置为击球前状态
        steady = BilliardsPhysics.Clone(from);
        foreach (var id in anim.hidden) { }
        SyncDisplayFromSteady();
    }

    private static double[] FlatFrame(List<BBall> balls)
    {
        var f = new double[32];
        foreach (var b in balls) { f[b.id * 2] = b.x; f[b.id * 2 + 1] = b.y; }
        return f;
    }

    private void SyncDisplayFromSteady()
    {
        display = BilliardsPhysics.Clone(steady);
        for (int id = 0; id <= 15; id++)
        {
            var b = display.Find(v => v.id == id);
            if (b == null) continue;
            bool show = b.active;
            if (ballT[id] != null)
            {
                ballT[id].gameObject.SetActive(show);
                if (show) ballT[id].localPosition = new Vector3((float)w2x(b.x), R_W, (float)w2z(b.y));
            }
            if (shadowT[id] != null)
            {
                shadowT[id].gameObject.SetActive(show);
                if (show) shadowT[id].localPosition = new Vector3((float)w2x(b.x), 0.012f, (float)w2z(b.y));
            }
        }
    }

    /* =================== 交互 =================== */

    private bool ScreenToPhysics(Vector3 screenPos, out double px, out double py)
    {
        // 射线与 y=0 平面求交
        Ray ray = cam.ScreenPointToRay(screenPos);
        if (Mathf.Abs(ray.direction.y) < 1e-6f) { px = 50; py = 25; return false; }
        float t = -ray.origin.y / ray.direction.y;
        Vector3 hit = ray.origin + ray.direction * t;
        px = hit.x / SCALE + BilliardsPhysics.W / 2;
        py = hit.z / SCALE + BilliardsPhysics.H / 2;
        return true;
    }

    private BBall CueBall()
    {
        var list = placing && cuePos != null ? BuildDisplayWithCue(cuePos[0], cuePos[1]) : steady;
        return list.Find(b => b.id == 0 && b.active) ?? steady.Find(b => b.id == 0);
    }

    private List<BBall> BuildDisplayWithCue(double cx, double cy)
    {
        var bs = BilliardsPhysics.Clone(steady);
        var cue = bs.Find(b => b.id == 0);
        if (cue != null) { cue.x = cx; cue.y = cy; cue.active = true; }
        return bs;
    }

    private bool ValidCuePos(List<BBall> others, double x, double y)
    {
        double R = BilliardsPhysics.R;
        if (x < R + 0.35 || x > BilliardsPhysics.W - R - 0.35 || y < R + 0.35 || y > BilliardsPhysics.H - R - 0.35) return false;
        foreach (var b in others)
        {
            if (!b.active || b.id == 0) continue;
            if (Math.Sqrt((b.x - x) * (b.x - x) + (b.y - y) * (b.y - y)) < 2 * R + 0.4) return false;
        }
        return true;
    }

    private void MoveCuePreview(double px, double py)
    {
        double x = Math.Max(BilliardsPhysics.R + 0.35, Math.Min(BilliardsPhysics.W - BilliardsPhysics.R - 0.35, px));
        double y = Math.Max(BilliardsPhysics.R + 0.35, Math.Min(BilliardsPhysics.H - BilliardsPhysics.R - 0.35, py));
        if (!ValidCuePos(steady, x, y)) return;
        cuePos = new[] { (float)x, (float)y };
        var bs = BuildDisplayWithCue(x, y);
        display = bs;
        // 只移动白球网格，避免其它球抖动
        var cue = bs.Find(b => b.id == 0);
        if (cue != null && ballT[0] != null)
        {
            ballT[0].gameObject.SetActive(true);
            ballT[0].localPosition = new Vector3((float)w2x(cue.x), R_W, (float)w2z(cue.y));
            if (shadowT[0] != null)
            {
                shadowT[0].gameObject.SetActive(true);
                shadowT[0].localPosition = new Vector3((float)w2x(cue.x), 0.012f, (float)w2z(cue.y));
            }
        }
    }

    private void SetAimFromPhysics(double px, double py)
    {
        var cue = CueBall();
        if (cue == null) return;
        double dx = px - cue.x, dy = py - cue.y;
        if (Math.Sqrt(dx * dx + dy * dy) < 1.6) return;
        aimAngle = (float)Math.Atan2(dy, dx);
    }

    private static float PowerAt(float elapsedMs)
    {
        const float cycle = 1900f;
        float p = ((elapsedMs % cycle) + cycle) % cycle / cycle;
        float tri = p < 0.5f ? p * 2f : (1f - p) * 2f;
        return 0.06f + 0.94f * tri;
    }

    private void SendCharge(bool on, float pw)
    {
        if (on == chargeMsgOn && !on) return;
        chargeMsgOn = on;
        Send(new Dictionary<string, object> { { "type", "blCharge" }, { "on", on }, { "power", pw } });
    }

    private void SendPlaced(bool on)
    {
        lastPlacedSent = on;
        Send(new Dictionary<string, object> { { "type", "blPlaced" }, { "on", on } });
    }

    private void Shoot()
    {
        if (!CanShoot()) return;
        var cue = CueBall();
        if (cue == null) return;
        var msg = new Dictionary<string, object>
        {
            { "type", "blShot" },
            { "angle", (double)aimAngle },
            { "power", (double)Mathf.Clamp(power, 0.06f, 1f) }
        };
        if (ballInHand && cuePos != null) { msg["cueX"] = (double)cuePos[0]; msg["cueY"] = (double)cuePos[1]; }
        sentWaiting = true;
        sentSeq = shotSeqLocal;
        charging = false;
        placing = false;
        SendCharge(false, 0f);
        Send(msg);
        SendSfx("cue");
    }
    private int shotSeqLocal = 0;

    private float sfxTime = 0f;
    private void SendSfx(string name)
    {
        if (sfxTime > 0 && Time.unscaledTime - sfxTime < 0.03f) return;
        sfxTime = Time.unscaledTime;
        Send(new Dictionary<string, object> { { "type", "blSfx" }, { "name", name } });
    }

    /* =================== 主循环 =================== */

    private void Update()
    {
        if (!built) return;
        if (Screen.width != lastW || Screen.height != lastH) FitCamera();
        if (!visible) return;

        float dt = Mathf.Min(0.05f, Time.deltaTime);
        float now = Time.unscaledTime;

        // ---- 物理动画 ----
        if (anim != null)
        {
            anim.elapsed += dt;
            int lastIdx = anim.frames.Count - 1;
            int targetIdx = Mathf.Min(lastIdx, (int)(anim.elapsed / BilliardsPhysics.FRAME_DT));
            if (targetIdx < anim.i) targetIdx = anim.i;
            var inactiveFinal = new HashSet<int>();
            foreach (var b in anim.sim.balls) if (!b.active) inactiveFinal.Add(b.id);

            for (int fi = anim.i + 1; fi <= targetIdx; fi++)
            {
                double[] fr = anim.frames[fi];
                if (fr == null) continue;
                for (int id = 0; id <= 15; id++)
                {
                    var t = ballT[id];
                    if (t == null || !t.gameObject.activeSelf) continue;
                    double nx = fr[id * 2], ny = fr[id * 2 + 1];
                    double px = anim.prev[id][0], py = anim.prev[id][1];
                    if (inactiveFinal.Contains(id) && !anim.hidden.Contains(id))
                    {
                        foreach (var pk in BilliardsPhysics.POCKETS)
                        {
                            if (Math.Sqrt((nx - pk[0]) * (nx - pk[0]) + (ny - pk[1]) * (ny - pk[1])) < 2.15)
                            {
                                anim.hidden.Add(id);
                                t.gameObject.SetActive(false);
                                if (shadowT[id] != null) shadowT[id].gameObject.SetActive(false);
                                break;
                            }
                        }
                    }
                    if (!t.gameObject.activeSelf) { anim.prev[id][0] = nx; anim.prev[id][1] = ny; continue; }
                    t.localPosition = new Vector3((float)w2x(nx), R_W, (float)w2z(ny));
                    if (shadowT[id] != null) shadowT[id].localPosition = new Vector3((float)w2x(nx), 0.012f, (float)w2z(ny));
                    double ddx = nx - px, ddy = ny - py;
                    double distW = Math.Sqrt(ddx * ddx + ddy * ddy) * SCALE;
                    if (distW > 1e-5)
                    {
                        Vector3 axis = new Vector3((float)(ddy * SCALE), 0f, (float)(-ddx * SCALE)).normalized;
                        float deg = (float)(distW / R_W * Mathf.Rad2Deg);
                        t.Rotate(axis, deg, Space.World);
                    }
                    anim.prev[id][0] = nx; anim.prev[id][1] = ny;
                }
                while (anim.eventIdx < anim.events.Count && anim.events[anim.eventIdx].f <= fi)
                {
                    var ev = anim.events[anim.eventIdx++];
                    if (ev.type == "ball" && ev.v > 0.14 && now - lastClackAt > 0.026f) { lastClackAt = now; SendSfx("clack"); }
                    else if (ev.type == "rail" && ev.v > 0.16 && now - lastRailAt > 0.045f) { lastRailAt = now; SendSfx("bank"); }
                    else if (ev.type == "pot" && now - lastPotAt > 0.08f) { lastPotAt = now; SendSfx("pot"); }
                }
            }
            anim.i = targetIdx;
            double totalDur = (lastIdx + 1) * BilliardsPhysics.FRAME_DT + 0.06;
            if (anim.elapsed >= totalDur)
            {
                // 播完对齐到目标状态（避免微小浮点差异）
                if (target.Count == 16)
                {
                    steady = BilliardsPhysics.Clone(target);
                    if (cuePos != null && ballInHand && ballPlaced)
                    {
                        var cue = steady.Find(b => b.id == 0);
                        if (cue != null) { cue.x = cuePos[0]; cue.y = cuePos[1]; cue.active = true; }
                    }
                }
                else
                {
                    steady = BilliardsPhysics.Clone(anim.sim.balls);
                }
                anim = null;
                SyncDisplayFromSteady();
                Send(new Dictionary<string, object> { { "type", "blAnimDone" } });
                if (phase == "playing" && turn == you) aimAngle = DefaultAim(steady, you);
            }
        }

        // ---- 交互 ----
        bool canShoot = CanShoot();
        bool mouseDown = Input.GetMouseButtonDown(0) || (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Began);
        bool mouseHeld = Input.GetMouseButton(0) || Input.touchCount > 0;
        bool mouseUp = Input.GetMouseButtonUp(0) || (Input.touchSupported && Input.touchCount == 0 && hadTouch);
        if (Input.touchCount > 0) hadTouch = true;
        Vector3 mpos = Input.touchCount > 0 ? (Vector3)Input.GetTouch(0).position : Input.mousePosition;
        double tpx, tpy;
        bool hasPt = ScreenToPhysics(mpos, out tpx, out tpy);
        bool pointerMoved = Mathf.Abs(Input.GetAxis("Mouse X")) > 0.01f || Mathf.Abs(Input.GetAxis("Mouse Y")) > 0.01f || Input.touchCount > 0;

        if (canShoot && hasPt)
        {
            if (mouseDown)
            {
                bool begun = false;
                if (ballInHand)
                {
                    var cue = CueBall();
                    bool nearCue = cue != null && Math.Sqrt((tpx - cue.x) * (tpx - cue.x) + (tpy - cue.y) * (tpy - cue.y)) < 4.2;
                    if (!ballPlaced || nearCue)
                    {
                        placing = true;
                        ballPlaced = false;
                        MoveCuePreview(tpx, tpy);
                        SendPlaced(false);
                        SendSfx("select");
                        begun = true;
                    }
                }
                if (!begun)
                {
                    charging = true;
                    chargeStart = now;
                    power = 0.06f;
                    SetAimFromPhysics(tpx, tpy);
                    begun = true;
                }
            }
            if (placing && mouseHeld)
            {
                MoveCuePreview(tpx, tpy);
            }
            else if (charging && mouseHeld)
            {
                power = PowerAt((now - chargeStart) * 1000f);
                SetAimFromPhysics(tpx, tpy);
                if (Mathf.Abs(power - lastChargeSent) > 0.008f || !chargeMsgOn)
                {
                    lastChargeSent = power;
                    SendCharge(true, power);
                }
            }
            else if (!charging && !placing && pointerMoved && !mouseHeld)
            {
                // 悬停瞄准（鼠标）
                SetAimFromPhysics(tpx, tpy);
            }
            if (mouseUp)
            {
                if (placing)
                {
                    placing = false;
                    if (cuePos != null)
                    {
                        ballPlaced = true;
                        SendPlaced(true);
                        SendSfx("move");
                        // 更新 steady 以反映本地摆放
                        var cue = steady.Find(b => b.id == 0);
                        if (cue != null) { cue.x = cuePos[0]; cue.y = cuePos[1]; cue.active = true; }
                        SyncDisplayFromSteady();
                    }
                }
                else if (charging)
                {
                    charging = false;
                    power = powerAtLast;
                    Shoot();
                }
            }
        }
        else
        {
            if (charging || placing) StopInteractions();
        }
        powerAtLast = power;

        // ---- 桌面行为：提示/球杆/辅助线 ‐---
        var cueDisplay = CueBall();
        bool showCue = canShoot && !placing && !(ballInHand && !ballPlaced) && anim == null;
        if (cueT != null)
        {
            cueT.gameObject.SetActive(showCue && cueDisplay != null);
            if (showCue && cueDisplay != null)
            {
                float gap = charging ? 0.26f + power * 1.18f : 0.30f;
                float wx = (float)w2x(cueDisplay.x), wz = (float)w2z(cueDisplay.y);
                cueT.localPosition = new Vector3(wx - Mathf.Cos(aimAngle) * gap, R_W + 0.01f, wz - Mathf.Sin(aimAngle) * gap);
                cueT.localRotation = Quaternion.Euler(0, -aimAngle * Mathf.Rad2Deg, 0);
            }
        }
        bool showCueRing = canShoot && cueDisplay != null && !placing;
        if (cueRingT != null)
        {
            cueRingT.gameObject.SetActive(showCueRing);
            if (showCueRing)
            {
                float pulse = 1f + Mathf.Sin(now * 3.4f) * 0.05f;
                cueRingT.localPosition = new Vector3((float)w2x(cueDisplay.x), 0.022f, (float)w2z(cueDisplay.y));
                cueRingT.localScale = new Vector3(R_W * 3.1f * pulse, 1f, R_W * 3.1f * pulse);
            }
        }
        UpdateGuide(showCue && cueDisplay != null && !placeBlockedByFree(), cueDisplay);
    }

    private float powerAtLast = 0.06f;
    private bool placeBlockedByFree() { return ballInHand && !ballPlaced; }

    private void UpdateGuide(bool show, BBall cue)
    {
        if (!show || cue == null)
        {
            if (aimLineT != null) aimLineT.gameObject.SetActive(false);
            if (objLineT != null) objLineT.gameObject.SetActive(false);
            if (ghostT != null) ghostT.gameObject.SetActive(false);
            if (ghostRingT != null) ghostRingT.gameObject.SetActive(false);
            if (targetRingT != null) targetRingT.gameObject.SetActive(false);
            return;
        }
        double dx = Math.Cos(aimAngle), dy = Math.Sin(aimAngle);
        double cx = cue.x, cy = cue.y;
        double hitT = double.MaxValue; BBall hitBall = null;
        foreach (var b in steady)
        {
            if (!b.active || b.id == 0) continue;
            double ox = b.x - cx, oy = b.y - cy;
            double t = ox * dx + oy * dy;
            if (t <= 0.5) continue;
            double px = ox - t * dx, py = oy - t * dy;
            double perp = Math.Sqrt(px * px + py * py);
            double sumR = BilliardsPhysics.R * 2;
            if (perp > sumR) continue;
            double back = Math.Sqrt(Math.Max(0, sumR * sumR - perp * perp));
            double tt = t - back;
            if (tt > 0 && tt < hitT) { hitT = tt; hitBall = b; }
        }
        double wallT = double.MaxValue;
        if (dx > 1e-4) wallT = Math.Min(wallT, (BilliardsPhysics.W - BilliardsPhysics.R - cx) / dx);
        if (dx < -1e-4) wallT = Math.Min(wallT, (BilliardsPhysics.R - cx) / dx);
        if (dy > 1e-4) wallT = Math.Min(wallT, (BilliardsPhysics.H - BilliardsPhysics.R - cy) / dy);
        if (dy < -1e-4) wallT = Math.Min(wallT, (BilliardsPhysics.R - cy) / dy);

        if (hitBall != null && hitT < wallT)
        {
            double gx = cx + dx * hitT, gy = cy + dy * hitT;
            PlaceLine(aimLineT, cx + dx * (BilliardsPhysics.R + 0.6), cy + dy * (BilliardsPhysics.R + 0.6), gx, gy, 0.034f);
            if (ghostT != null)
            {
                ghostT.gameObject.SetActive(true);
                ghostT.localPosition = new Vector3((float)w2x(gx), R_W, (float)w2z(gy));
            }
            if (ghostRingT != null)
            {
                ghostRingT.gameObject.SetActive(true);
                ghostRingT.localPosition = new Vector3((float)w2x(gx), 0.02f, (float)w2z(gy));
            }
            double odx = hitBall.x - gx, ody = hitBall.y - gy;
            double oLen = Math.Sqrt(odx * odx + ody * ody) + 1e-9;
            double ux = odx / oLen, uy = ody / oLen;
            double ow = double.MaxValue;
            if (ux > 1e-4) ow = Math.Min(ow, (BilliardsPhysics.W - BilliardsPhysics.R - hitBall.x) / ux);
            if (ux < -1e-4) ow = Math.Min(ow, (BilliardsPhysics.R - hitBall.x) / ux);
            if (uy > 1e-4) ow = Math.Min(ow, (BilliardsPhysics.H - BilliardsPhysics.R - hitBall.y) / uy);
            if (uy < -1e-4) ow = Math.Min(ow, (BilliardsPhysics.R - hitBall.y) / uy);
            double oT = Math.Min(ow, 42);
            if (oT > 1.5) PlaceLine(objLineT, hitBall.x, hitBall.y, hitBall.x + ux * oT, hitBall.y + uy * oT, 0.030f);
            else if (objLineT != null) objLineT.gameObject.SetActive(false);
            if (targetRingT != null)
            {
                targetRingT.gameObject.SetActive(true);
                targetRingT.localPosition = new Vector3((float)w2x(hitBall.x), 0.022f, (float)w2z(hitBall.y));
            }
        }
        else
        {
            double len = double.IsInfinity(wallT) ? 0 : Math.Max(0, wallT);
            PlaceLine(aimLineT, cx + dx * (BilliardsPhysics.R + 0.6), cy + dy * (BilliardsPhysics.R + 0.6), cx + dx * len, cy + dy * len, 0.034f);
            if (objLineT != null) objLineT.gameObject.SetActive(false);
            if (ghostT != null) ghostT.gameObject.SetActive(false);
            if (ghostRingT != null) ghostRingT.gameObject.SetActive(false);
            if (targetRingT != null) targetRingT.gameObject.SetActive(false);
        }
    }

    private void PlaceLine(Transform line, double x1, double y1, double x2, double y2, float width)
    {
        if (line == null) return;
        float ax = (float)w2x(x1), az = (float)w2z(y1), bx = (float)w2x(x2), bz = (float)w2z(y2);
        float len = Mathf.Sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
        if (len < 0.01f) { line.gameObject.SetActive(false); return; }
        line.gameObject.SetActive(true);
        line.localPosition = new Vector3((ax + bx) * 0.5f, 0.016f, (az + bz) * 0.5f);
        float ang = -Mathf.Atan2(bz - az, bx - ax) * Mathf.Rad2Deg;
        line.localRotation = Quaternion.Euler(0, ang, 0);
        line.localScale = new Vector3(len, 1f, width);
    }
}
