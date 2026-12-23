using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>拱猪 Unity 3D 牌桌：俯视椭圆绒面木框牌桌 + 对手牌背牌堆 + 当前出牌高亮，文字与手牌仍由网页叠加。</summary>
public class GongzhuGame : MonoBehaviour
{
    private const int MAX_STACK = 8;
    private const float TABLE_HALF_X = 8.2f;
    private const float TABLE_HALF_Z = 3.0f;
    private const float FELT_HALF_X = 7.8f;
    private const float FELT_HALF_Z = 2.8f;

    private Camera cam;
    private Transform root;
    private bool built;
    private bool visible;
    private bool hasState;

    private Material arenaMat, woodMat, feltMat, backMat, shadowMat, ringMat;
    private Mesh quadXZ;
    private Mesh ringMesh;

    private readonly Transform[] pileRoot = new Transform[4];
    private readonly Transform[] pileShadow = new Transform[4];
    private readonly Transform[] pileRing = new Transform[4];
    private readonly Transform[][] pileCards = new Transform[4][];
    private readonly Vector3[] pilePos = new Vector3[4];
    private readonly bool[] pileActive = new bool[4];
    private readonly int[] pileCount = new int[4];
    private int[] targetCount = new int[4];
    private bool[] targetActive = new bool[4];

    private int lastW, lastH;

    public void Init(Camera camera)
    {
        cam = camera;
        // 四个对手/自己相对座位的牌堆位置（相对座位顺序：0 我，1 右，2 上，3 左）
        pilePos[0] = new Vector3(-4.6f, 0f, -1.28f);
        pilePos[1] = new Vector3(5.0f, 0f, -0.35f);
        pilePos[2] = new Vector3(3.4f, 0f, 1.45f);
        pilePos[3] = new Vector3(-5.0f, 0f, 0.25f);
    }

    private Material StdBase() { var m = Resources.Load<Material>("Base/standard"); return m != null ? m : new Material(Shader.Find("Standard")); }
    private Material TransBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
    private Texture2D Tex(string path) { return Resources.Load<Texture2D>(path); }

    private static Mesh BuildQuadXZ(float halfX, float halfZ)
    {
        var mesh = new Mesh();
        mesh.vertices = new[]
        {
            new Vector3(-halfX, 0f, -halfZ), new Vector3(halfX, 0f, -halfZ),
            new Vector3(-halfX, 0f, halfZ), new Vector3(halfX, 0f, halfZ)
        };
        mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
        mesh.triangles = new[] { 0, 2, 1, 2, 3, 1 };
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        return mesh;
    }

    private static Mesh BuildQuad(float halfX, float halfZ)
    {
        // 单位 XZ 面片（-0.5..0.5），通过 localScale 控制宽高
        return BuildQuadXZ(0.5f, 0.5f);
    }

    private Transform MakeQuadChild(string name, Transform parent, Mesh mesh, Material mat, Vector3 pos, Vector3 scale, int queue)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = pos;
        go.transform.localScale = scale;
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        var r = go.AddComponent<MeshRenderer>();
        var m = new Material(mat);
        m.renderQueue = queue;
        r.sharedMaterial = m;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        return go.transform;
    }

    public void Build()
    {
        if (built) return;
        built = true;
        root = new GameObject("GongzhuRoot").transform;
        root.SetParent(transform, false);
        root.gameObject.SetActive(false);

        quadXZ = BuildQuadXZ(0.5f, 0.5f);

        var arenaTex = Tex("Tex/ddz/arena_0");
        var feltTex = Tex("Tex/gz/felt");
        var backTex = Tex("Tex/gz/back");
        var shadowTex = Tex("Tex/billiards/shadow");
        var ringTex = Tex("Tex/billiards/ring");

        // 背景地面
        arenaMat = new Material(TransBase());
        arenaMat.mainTexture = arenaTex;
        arenaMat.color = Color.white;
        MakeQuadChild("Arena", root, quadXZ, arenaMat, new Vector3(0f, -0.55f, 0f), new Vector3(44f, 1f, 28f), 2050);

        // 木质椭圆桌沿
        woodMat = new Material(StdBase());
        woodMat.color = new Color(0.31f, 0.16f, 0.09f, 1f);
        if (woodMat.HasProperty("_Glossiness")) woodMat.SetFloat("_Glossiness", 0.55f);
        if (woodMat.HasProperty("_Metallic")) woodMat.SetFloat("_Metallic", 0.15f);
        var rimGo = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        var col = rimGo.GetComponent<Collider>(); if (col != null) Destroy(col);
        rimGo.name = "Rim";
        rimGo.transform.SetParent(root, false);
        rimGo.transform.localPosition = new Vector3(0f, -0.26f, 0f);
        rimGo.transform.localScale = new Vector3(TABLE_HALF_X * 2f, 0.25f, TABLE_HALF_Z * 2f);
        rimGo.GetComponent<MeshRenderer>().sharedMaterial = woodMat;

        // 椭圆绒面桌布
        feltMat = new Material(TransBase());
        feltMat.mainTexture = feltTex;
        feltMat.color = Color.white;
        MakeQuadChild("Felt", root, quadXZ, feltMat, new Vector3(0f, 0.03f, 0f), new Vector3(FELT_HALF_X * 2f, 1f, FELT_HALF_Z * 2f), 2200);

        // 牌堆材质
        backMat = new Material(TransBase());
        backMat.mainTexture = backTex;
        backMat.color = Color.white;

        shadowMat = new Material(TransBase());
        shadowMat.mainTexture = shadowTex;
        shadowMat.color = new Color(0f, 0f, 0f, 0.5f);

        ringMat = new Material(TransBase());
        ringMat.mainTexture = ringTex;
        ringMat.color = new Color(1f, 0.84f, 0.38f, 0.82f);

        for (int p = 0; p < 4; p++)
        {
            var pr = new GameObject("Pile" + p).transform;
            pr.SetParent(root, false);
            pr.localPosition = pilePos[p];
            pileRoot[p] = pr;

            pileShadow[p] = MakeQuadChild("Shadow", pr, quadXZ, shadowMat, new Vector3(0.12f, 0.012f, -0.06f), new Vector3(2.0f, 1f, 2.75f), 2970);
            pileRing[p] = MakeQuadChild("TurnRing", pr, quadXZ, ringMat, new Vector3(0f, 0.018f, 0f), new Vector3(3.0f, 1f, 3.55f), 2980);
            pileCards[p] = new Transform[MAX_STACK];
            for (int i = 0; i < MAX_STACK; i++)
            {
                var c = MakeQuadChild("Card" + i, pr, quadXZ, backMat,
                    new Vector3(i * 0.055f, 0.035f + i * 0.002f, i * 0.042f),
                    new Vector3(1.22f, 1f, 1.7f), 3000 + p * 20 + i);
                c.localRotation = Quaternion.Euler(0f, (p % 2 == 0 ? 1f : -1f) * (2.5f + i * 0.8f), 0f);
                pileCards[p][i] = c;
                c.gameObject.SetActive(false);
            }
            pr.gameObject.SetActive(false);
        }
        FitCamera();
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float sizeH = (TABLE_HALF_Z + 0.25f) / 0.92f;
        float sizeW = (TABLE_HALF_X + 0.2f) / (0.92f * aspect);
        cam.orthographic = true;
        cam.orthographicSize = Mathf.Max(sizeH, sizeW);
        cam.nearClipPlane = 0.1f;
        cam.farClipPlane = 100f;
        cam.transform.position = new Vector3(0f, 15f, 0f);
        cam.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        cam.backgroundColor = new Color(0.014f, 0.065f, 0.105f, 1f);
        lastW = Screen.width;
        lastH = Screen.height;
    }

    public void SetVisible(bool on)
    {
        if (on) Build();
        visible = on;
        if (root != null) root.gameObject.SetActive(on);
        if (on)
        {
            FitCamera();
            ApplyPiles();
        }
    }

    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }

    public void OnState(Dictionary<string, object> d)
    {
        Build();
        if (!visible) SetVisible(true);
        for (int i = 0; i < 4; i++) { targetCount[i] = 0; targetActive[i] = false; }
        var piles = MiniJson.AsList(d.ContainsKey("piles") ? d["piles"] : null);
        if (piles != null)
        {
            for (int i = 0; i < piles.Count; i++)
            {
                var p = MiniJson.AsDict(piles[i]);
                if (p == null) continue;
                int pos = MiniJson.Int(p, "pos", -1);
                if (pos < 0 || pos > 3) continue;
                targetCount[pos] = Mathf.Clamp(MiniJson.Int(p, "count", 0), 0, 99);
                targetActive[pos] = MiniJson.Int(p, "active", 0) != 0;
            }
        }
        hasState = true;
        for (int i = 0; i < 4; i++) { pileCount[i] = targetCount[i]; pileActive[i] = targetActive[i]; }
        ApplyPiles();
    }

    private void ApplyPiles()
    {
        if (pileRoot == null) return;
        for (int p = 0; p < 4; p++)
        {
            int cnt = pileCount[p];
            int show = cnt <= 0 ? 0 : Mathf.Clamp((cnt + 2) / 3, 1, MAX_STACK);
            bool on = show > 0;
            if (pileRoot[p].gameObject.activeSelf != on) pileRoot[p].gameObject.SetActive(on);
            if (!on) continue;
            for (int i = 0; i < MAX_STACK; i++)
            {
                bool cOn = i < show;
                if (pileCards[p][i].gameObject.activeSelf != cOn) pileCards[p][i].gameObject.SetActive(cOn);
            }
            // 自己座位不显示牌堆（手牌在网页底部完整展示）
            bool showPile = p != 0;
            if (pileShadow[p].gameObject.activeSelf != showPile) pileShadow[p].gameObject.SetActive(showPile);
            for (int i = 0; i < MAX_STACK; i++)
                if (pileCards[p][i].gameObject.activeSelf != (showPile && i < show)) pileCards[p][i].gameObject.SetActive(showPile && i < show);
            bool ringOn = showPile && pileActive[p];
            if (pileRing[p].gameObject.activeSelf != ringOn) pileRing[p].gameObject.SetActive(ringOn);
        }
    }

    private void Update()
    {
        if (!built || !visible) return;
        if (Screen.width != lastW || Screen.height != lastH) FitCamera();
        if (!hasState) return;
        // 当前出牌座位光圈呼吸
        float pulse = 0.94f + Mathf.Sin(Time.unscaledTime * 5f) * 0.06f;
        for (int p = 1; p < 4; p++)
        {
            if (pileRing[p].gameObject.activeSelf)
                pileRing[p].localScale = new Vector3(3.0f * pulse, 1f, 3.55f * pulse);
        }
    }
}
