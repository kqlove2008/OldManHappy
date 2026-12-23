using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>斗地主 Unity 3D 牌桌 + 3D 手牌：透视桌面、手牌选中/拖动连选/双击/上滑出牌，牌局逻辑仍由网页状态机负责。</summary>
public class DoudizhuGame : MonoBehaviour
{
    private const int MAX_CARDS = 20;
    private static readonly Color[] THEME_BG =
    {
        new Color(0.016f, 0.063f, 0.075f, 1f),
        new Color(0.035f, 0.018f, 0.075f, 1f),
        new Color(0.085f, 0.014f, 0.022f, 1f)
    };
    private static readonly Color[] THEME_WOOD =
    {
        new Color(0.42f, 0.24f, 0.13f, 1f),
        new Color(0.14f, 0.085f, 0.25f, 1f),
        new Color(0.23f, 0.11f, 0.06f, 1f)
    };

    private Camera cam;
    private Transform root;
    private bool built;
    private bool visible;
    private bool hasState;

    private Texture2D[] cardTex;
    private Texture2D[] feltTex;
    private Texture2D[] arenaTex;
    private Texture2D glowTex;

    private Material arenaMat;
    private Material feltMat;
    private Material woodMat;
    private Material glowMat;
    private Mesh cardMesh;
    private Mesh glowMesh;
    private Mesh quadMesh;

    private Transform[] cardRoot;
    private MeshRenderer[] faceR;
    private Material[] faceM;
    private Transform[] glowRoot;
    private readonly Vector3[] targetPos = new Vector3[MAX_CARDS];
    private readonly Quaternion[] targetRot = new Quaternion[MAX_CARDS];
    private readonly Vector3[] targetScale = new Vector3[MAX_CARDS];
    private readonly bool[] snapNext = new bool[MAX_CARDS];

    private int[] hand = new int[0];
    private readonly HashSet<int> selected = new HashSet<int>();
    private string phase = "";
    private int theme = 0;
    private float handBoost = 1f;
    private float pulseT;
    private bool layoutDirty = true;

    // 指针/触摸手势
    private bool pointerDown;
    private bool usingTouch;
    private bool dragging;
    private int dragStartId = -1;
    private bool dragStartOn;
    private bool dragModeOn;
    private readonly HashSet<int> dragVisited = new HashSet<int>();
    private Vector2 pointerStart;
    private Vector2 pointerLast;
    private int lastTapId = -1;
    private float lastTapTime = -100f;

    private Vector3 camBasePos;
    private Vector3 camLook;
    private int lastW, lastH;

    public void Init(Camera camera)
    {
        cam = camera;
    }

    /* ======================= 构建 ======================= */
    private Material StdBase() { var m = Resources.Load<Material>("Base/standard"); return m != null ? m : new Material(Shader.Find("Standard")); }
    private Material UnlitBase() { var m = Resources.Load<Material>("Base/unlit"); return m != null ? m : new Material(Shader.Find("Unlit/Texture")); }
    private Material TransBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
    private Texture2D Tex(string path) { return Resources.Load<Texture2D>(path); }

    private static Mesh BuildCardMesh(float hw, float hh, bool flipU)
    {
        var mesh = new Mesh();
        mesh.vertices = new[]
        {
            new Vector3(-hw, -hh, 0f), new Vector3(hw, -hh, 0f),
            new Vector3(-hw, hh, 0f), new Vector3(hw, hh, 0f)
        };
        // 相机从 +Z 俯视时屏幕右方向对应世界 -X，牌面 UV 做水平镜像后文字/花色才正向
        mesh.uv = flipU
            ? new[] { new Vector2(1, 0), new Vector2(0, 0), new Vector2(1, 1), new Vector2(0, 1) }
            : new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
        mesh.triangles = new[] { 0, 1, 2, 2, 1, 3 };
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        return mesh;
    }

    private static Mesh BuildQuadXZ(float half)
    {
        var mesh = new Mesh();
        mesh.vertices = new[]
        {
            new Vector3(-half, 0f, -half), new Vector3(half, 0f, -half),
            new Vector3(-half, 0f, half), new Vector3(half, 0f, half)
        };
        mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
        mesh.triangles = new[] { 0, 2, 1, 2, 3, 1 };
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();
        return mesh;
    }

    private GameObject MakeQuadXZ(string name, Mesh mesh, Material mat, float y, float size, Transform parent)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = new Vector3(0f, y, 0f);
        go.transform.localScale = new Vector3(size, 1f, size);
        go.AddComponent<MeshFilter>().sharedMesh = mesh;
        var r = go.AddComponent<MeshRenderer>();
        r.sharedMaterial = mat;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        return go;
    }

    public void Build()
    {
        if (built) return;
        built = true;
        root = new GameObject("DdzRoot").transform;
        root.SetParent(transform, false);
        root.gameObject.SetActive(false);

        cardMesh = BuildCardMesh(0.5f, 0.7f, true);
        glowMesh = BuildCardMesh(0.56f, 0.78f, false);
        quadMesh = BuildQuadXZ(0.5f);

        glowTex = Tex("Tex/ddz/glow");
        cardTex = new Texture2D[54];
        for (int i = 0; i < 54; i++) cardTex[i] = Tex("Tex/ddz/card_" + i);
        feltTex = new Texture2D[3];
        arenaTex = new Texture2D[3];
        for (int i = 0; i < 3; i++)
        {
            feltTex[i] = Tex("Tex/ddz/felt_" + i);
            arenaTex[i] = Tex("Tex/ddz/arena_" + i);
        }

        // 背景氛围地面
        arenaMat = new Material(TransBase());
        arenaMat.mainTexture = arenaTex[theme];
        arenaMat.color = Color.white;
        arenaMat.renderQueue = 2050;
        MakeQuadXZ("Arena", quadMesh, arenaMat, -0.6f, 46f, root);

        // 木质桌沿（扁圆柱）
        woodMat = new Material(StdBase());
        woodMat.color = THEME_WOOD[theme];
        if (woodMat.HasProperty("_Glossiness")) woodMat.SetFloat("_Glossiness", 0.55f);
        if (woodMat.HasProperty("_Metallic")) woodMat.SetFloat("_Metallic", 0.18f);
        var rimGo = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        var rimCol = rimGo.GetComponent<Collider>(); if (rimCol != null) Destroy(rimCol);
        rimGo.name = "Rim";
        rimGo.transform.SetParent(root, false);
        rimGo.transform.localScale = new Vector3(9.9f, 0.275f, 9.9f);
        rimGo.transform.localPosition = new Vector3(0f, -0.27f, 0f);
        rimGo.GetComponent<MeshRenderer>().sharedMaterial = woodMat;

        // 圆形绒面桌布（贴图自带透明圆边/金环/暗纹）
        feltMat = new Material(TransBase());
        feltMat.mainTexture = feltTex[theme];
        feltMat.color = Color.white;
        feltMat.renderQueue = 2200;
        MakeQuadXZ("Felt", quadMesh, feltMat, 0.02f, 9.6f, root);

        // 发光描边（选中牌）
        glowMat = new Material(TransBase());
        glowMat.mainTexture = glowTex;
        glowMat.color = Color.white;
        glowMat.renderQueue = 2990;

        // 手牌池
        cardRoot = new Transform[MAX_CARDS];
        faceR = new MeshRenderer[MAX_CARDS];
        faceM = new Material[MAX_CARDS];
        glowRoot = new Transform[MAX_CARDS];
        for (int i = 0; i < MAX_CARDS; i++)
        {
            var cgo = new GameObject("HandCard" + i);
            cgo.transform.SetParent(root, false);
            cardRoot[i] = cgo.transform;

            var ggo = new GameObject("Glow");
            ggo.transform.SetParent(cgo.transform, false);
            ggo.transform.localPosition = new Vector3(0f, 0f, -0.012f);
            ggo.AddComponent<MeshFilter>().sharedMesh = glowMesh;
            var gr = ggo.AddComponent<MeshRenderer>();
            gr.sharedMaterial = glowMat;
            gr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            gr.receiveShadows = false;
            glowRoot[i] = ggo.transform;

            var fgo = new GameObject("Face");
            fgo.transform.SetParent(cgo.transform, false);
            fgo.transform.localPosition = Vector3.zero;
            fgo.AddComponent<MeshFilter>().sharedMesh = cardMesh;
            var fr = fgo.AddComponent<MeshRenderer>();
            var fm = new Material(UnlitBase());
            fm.mainTexture = cardTex[0];
            fm.renderQueue = 3000 + i;
            fr.sharedMaterial = fm;
            fr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            fr.receiveShadows = false;
            faceM[i] = fm;
            faceR[i] = fr;

            ggo.SetActive(false);
            cgo.SetActive(false);
        }

        FitCamera();
        ApplyTheme();
    }

    private void ApplyTheme()
    {
        if (arenaMat != null) arenaMat.mainTexture = arenaTex[theme];
        if (feltMat != null) feltMat.mainTexture = feltTex[theme];
        if (woodMat != null) woodMat.color = THEME_WOOD[theme];
        if (cam != null) cam.backgroundColor = THEME_BG[theme];
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        cam.orthographic = false;
        cam.fieldOfView = 38f;
        cam.nearClipPlane = 0.1f;
        cam.farClipPlane = 90f;
        float dist = 7.8f;
        if (aspect > 1.9f) dist = 7.4f;
        if (aspect < 1.25f) dist = 9.7f;
        if (aspect > 2.05f) dist += 0.1f;
        camBasePos = new Vector3(0f, dist * 0.98f, dist);
        camLook = new Vector3(0f, 0.05f, 0.35f);
        cam.transform.position = camBasePos;
        cam.transform.rotation = Quaternion.LookRotation(camLook - camBasePos, Vector3.up);
        cam.backgroundColor = THEME_BG[theme];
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
            layoutDirty = true;
            if (hasState) ApplyHandToPool();
        }
    }

    /* ======================= 消息 ======================= */
    private static void Send(Dictionary<string, object> msg)
    {
        WebBridge.Send(MiniJson.Serialize(msg));
    }

    private void SendCard(int id, bool on)
    {
        Send(new Dictionary<string, object> { { "type", "ddzCard" }, { "id", id }, { "on", on } });
    }

    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }

    private static string[] StrArr(object o)
    {
        var arr = MiniJson.AsList(o);
        if (arr == null) return null;
        var res = new string[arr.Count];
        for (int i = 0; i < arr.Count; i++) res[i] = Convert.ToString(arr[i]);
        return res;
    }

    public void OnState(Dictionary<string, object> d)
    {
        Build();
        if (!visible) SetVisible(true);
        phase = MiniJson.Str(d, "phase", "play");
        var hArr = MiniJson.AsList(d.ContainsKey("hand") ? d["hand"] : null);
        if (hArr != null)
        {
            var nh = new List<int>();
            for (int i = 0; i < hArr.Count && nh.Count < MAX_CARDS; i++)
            {
                int id = (int)Math.Round(ToD(hArr[i]));
                if (id >= 0 && id < 54) nh.Add(id);
            }
            hand = nh.ToArray();
        }
        if (!dragging)
        {
            selected.Clear();
            var sArr = MiniJson.AsList(d.ContainsKey("selected") ? d["selected"] : null);
            if (sArr != null)
                for (int i = 0; i < sArr.Count; i++) selected.Add((int)Math.Round(ToD(sArr[i])));
        }
        var hb = MiniJson.AsDict(d.ContainsKey("prefs") ? d["prefs"] : null);
        if (hb != null && hb.ContainsKey("handBoost")) handBoost = Mathf.Clamp((float)ToD(hb["handBoost"]), 0.85f, 1.35f);
        hasState = true;
        ApplyHandToPool();
        layoutDirty = true;
    }

    public void OnSelected(Dictionary<string, object> d)
    {
        if (dragging) return;
        var sArr = MiniJson.AsList(d.ContainsKey("selected") ? d["selected"] : null);
        selected.Clear();
        if (sArr != null)
            for (int i = 0; i < sArr.Count; i++) selected.Add((int)Math.Round(ToD(sArr[i])));
        layoutDirty = true;
    }

    public void OnTheme(Dictionary<string, object> d)
    {
        Build();
        string id = MiniJson.Str(d, "id", "jiangnan");
        int t = id == "cyber" ? 1 : (id == "casino" ? 2 : 0);
        if (t == theme) return;
        theme = t;
        ApplyTheme();
    }

    public void OnPulse(Dictionary<string, object> d)
    {
        string kind = MiniJson.Str(d, "kind", "");
        if (kind == "bomb" || kind == "win" || kind == "theme") pulseT = 1f;
        else if (pulseT < 0.35f) pulseT = 0.35f;
    }

    private void ApplyHandToPool()
    {
        if (cardRoot == null) return;
        int n = Mathf.Min(hand.Length, MAX_CARDS);
        for (int i = 0; i < MAX_CARDS; i++)
        {
            if (i < n)
            {
                int id = hand[i];
                cardRoot[i].gameObject.SetActive(true);
                if (faceM[i].mainTexture != cardTex[id]) faceM[i].mainTexture = cardTex[id];
                bool sel = selected.Contains(id);
                if (glowRoot[i].gameObject.activeSelf != sel) glowRoot[i].gameObject.SetActive(sel);
            }
            else
            {
                if (cardRoot[i].gameObject.activeSelf) cardRoot[i].gameObject.SetActive(false);
            }
        }
    }

    private void ComputeLayout()
    {
        int n = Mathf.Min(hand.Length, MAX_CARDS);
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float scale = handBoost * (aspect > 2.05f ? 1.22f : 1f);
        float step = n > 1 ? Mathf.Min(0.56f * scale, (8.4f * scale - scale) / (n - 1)) : 0f;
        for (int i = 0; i < n; i++)
        {
            int id = hand[i];
            bool sel = selected.Contains(id);
            // 屏幕右方向对应世界 -X：取负号让手牌按 myHand 顺序从左到右排列
            float x = -(i - (n - 1) * 0.5f) * step;
            // 手牌整体上移，短窗口下也能看到完整牌面，不被底部操作栏裁掉
            float z = 3.84f + i * 0.0006f + (sel ? 0.3f * scale : 0f);
            float y = 1.15f * scale + (sel ? 0.55f * scale : 0f);
            float s = scale * (sel ? 1.04f : 1f);
            targetPos[i] = new Vector3(x, y, z);
            targetRot[i] = Quaternion.Euler(-24f, 0f, 0f);
            targetScale[i] = Vector3.one * s;
            if (glowRoot[i].gameObject.activeSelf != sel) glowRoot[i].gameObject.SetActive(sel);
            faceM[i].renderQueue = 3000 + (sel ? 40 : 0) + i;
            if (snapNext[i])
            {
                cardRoot[i].localPosition = targetPos[i];
                cardRoot[i].localRotation = targetRot[i];
                cardRoot[i].localScale = targetScale[i];
                snapNext[i] = false;
            }
        }
    }

    private int HitCard(Vector2 screenPos)
    {
        if (cam == null || cardRoot == null) return -1;
        Ray ray = cam.ScreenPointToRay(new Vector3(screenPos.x, screenPos.y, 0f));
        int n = Mathf.Min(hand.Length, MAX_CARDS);
        float bestT = float.MaxValue;
        int bestId = -1;
        for (int i = 0; i < n; i++)
        {
            var t = cardRoot[i];
            if (!t.gameObject.activeSelf) continue;
            Vector3 normal = t.forward;
            float denom = Vector3.Dot(ray.direction, normal);
            if (Mathf.Abs(denom) < 1e-6f) continue;
            float tt = Vector3.Dot(t.position - ray.origin, normal) / denom;
            if (tt <= 0f || tt >= bestT) continue;
            Vector3 hit = ray.origin + ray.direction * tt;
            Vector3 local = t.InverseTransformPoint(hit);
            if (Mathf.Abs(local.x) <= 0.5f && Mathf.Abs(local.y) <= 0.7f)
            {
                bestT = tt;
                bestId = hand[i];
            }
        }
        return bestId;
    }

    private void SetLocalSelected(int id, bool on)
    {
        bool changed = on ? selected.Add(id) : selected.Remove(id);
        if (!changed) return;
        int idx = Array.IndexOf(hand, id);
        if (idx >= 0 && idx < MAX_CARDS)
        {
            bool sel = selected.Contains(id);
            if (glowRoot[idx].gameObject.activeSelf != sel) glowRoot[idx].gameObject.SetActive(sel);
        }
        layoutDirty = true;
    }

    private void BeginPointer(Vector2 pos)
    {
        pointerStart = pos;
        pointerLast = pos;
        int id = HitCard(pos);
        if (id < 0) { pointerDown = false; dragging = false; return; }
        float now = Time.unscaledTime;
        bool isDouble = id == lastTapId && (now - lastTapTime) < 0.33f;
        lastTapId = id;
        lastTapTime = now;
        if (isDouble)
        {
            pointerDown = false;
            dragging = false;
            Send(new Dictionary<string, object> { { "type", "ddzCardDouble" }, { "id", id } });
            return;
        }
        pointerDown = true;
        dragging = true;
        dragStartId = id;
        dragModeOn = !selected.Contains(id);
        dragStartOn = dragModeOn;
        dragVisited.Clear();
        dragVisited.Add(id);
        SetLocalSelected(id, dragModeOn);
        SendCard(id, dragModeOn);
    }

    private void MovePointer(Vector2 pos)
    {
        pointerLast = pos;
        if (!pointerDown || !dragging) return;
        int id = HitCard(pos);
        if (id >= 0 && !dragVisited.Contains(id))
        {
            dragVisited.Add(id);
            if (selected.Contains(id) != dragModeOn)
            {
                SetLocalSelected(id, dragModeOn);
                SendCard(id, dragModeOn);
            }
        }
    }

    private void EndPointer(Vector2 pos)
    {
        if (!pointerDown) return;
        pointerLast = pos;
        pointerDown = false;
        dragging = false;
        float dx = pointerLast.x - pointerStart.x;
        float dy = pointerLast.y - pointerStart.y; // Unity y 向上：上滑为正
        if (dy > Screen.height * 0.085f && Mathf.Abs(dx) < Screen.width * 0.15f)
        {
            if (dragStartId >= 0)
            {
                bool revertTo = !dragStartOn;
                if (selected.Contains(dragStartId) != revertTo)
                {
                    SetLocalSelected(dragStartId, revertTo);
                    SendCard(dragStartId, revertTo);
                }
            }
            Send(new Dictionary<string, object> { { "type", "ddzSwipe" } });
        }
        else
        {
            Send(new Dictionary<string, object> { { "type", "ddzDragEnd" } });
        }
    }

    private void Update()
    {
        if (!built || !visible) return;
        if (Screen.width != lastW || Screen.height != lastH)
        {
            FitCamera();
            layoutDirty = true;
        }

        // 布局平滑移动
        if (layoutDirty)
        {
            ComputeLayout();
            layoutDirty = false;
        }
        float k = 1f - Mathf.Exp(-15f * Mathf.Min(0.05f, Time.unscaledDeltaTime));
        int n = Mathf.Min(hand.Length, MAX_CARDS);
        for (int i = 0; i < n; i++)
        {
            if (!cardRoot[i].gameObject.activeSelf) continue;
            cardRoot[i].localPosition = Vector3.Lerp(cardRoot[i].localPosition, targetPos[i], k);
            cardRoot[i].localRotation = Quaternion.Slerp(cardRoot[i].localRotation, targetRot[i], k);
            cardRoot[i].localScale = Vector3.Lerp(cardRoot[i].localScale, targetScale[i], k);
        }

        // 脉冲：轻微镜头震动
        if (pulseT > 0f)
        {
            pulseT = Mathf.Max(0f, pulseT - Time.unscaledDeltaTime * 2.6f);
            float amp = pulseT * pulseT * 0.075f;
            Vector3 off = new Vector3(Mathf.Sin(Time.unscaledTime * 61f), Mathf.Sin(Time.unscaledTime * 47f), 0f) * amp;
            cam.transform.position = camBasePos + off;
        }
        else if ((cam.transform.position - camBasePos).sqrMagnitude > 1e-8f)
        {
            cam.transform.position = camBasePos;
        }

        // 输入（桌面鼠标 / 移动端触摸）
        if (cam == null) return;
        if (!pointerDown)
        {
            if (Input.touchCount > 0)
            {
                Touch t = Input.GetTouch(0);
                if (t.phase == TouchPhase.Began)
                {
                    usingTouch = true;
                    BeginPointer(t.position);
                }
            }
            if (!pointerDown && (Input.touchCount == 0 || !usingTouch) && Input.GetMouseButtonDown(0))
            {
                usingTouch = false;
                BeginPointer((Vector2)Input.mousePosition);
            }
        }
        else if (usingTouch)
        {
            if (Input.touchCount > 0)
            {
                Touch t = Input.GetTouch(0);
                if (t.phase == TouchPhase.Moved || t.phase == TouchPhase.Stationary) MovePointer(t.position);
                else if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled) EndPointer(t.position);
            }
            else
            {
                EndPointer(pointerLast);
            }
        }
        else
        {
            if (Input.GetMouseButton(0)) MovePointer((Vector2)Input.mousePosition);
            if (Input.GetMouseButtonUp(0)) EndPointer((Vector2)Input.mousePosition);
        }
    }
}
