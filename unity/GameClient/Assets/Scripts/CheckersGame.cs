using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>跳棋 Unity 3D 俯视棋盘：星形木盘贴图 + 立体玻璃弹珠、选中光圈、可跳/可走点提示、跳子动画。</summary>
public class CheckersGame : MonoBehaviour
{
    private struct Hole { public int id; public float x; public float z; public int arm; }
    private struct Nb { public int to; public int landing; }

    private static readonly int[] ROW_COUNTS = { 1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1 };
    private static readonly string[] SEAT_HEX = { "#f05a4a", "#4c8df7", "#ffc340", "#a78bfa", "#ff8a3d", "#37d6c4" };
    private const float PXW = 560f, PXH = 580f, SCALE = 58f;
    private const float BW = PXW / SCALE; // 9.655
    private const float BH = PXH / SCALE; // 10.0
    private const float MARBLE_R = 13.5f / SCALE;

    private Hole[] holes;
    private List<Nb>[] neighbors;
    private static List<Nb>[] sharedNeighbors;

    private Camera cam;
    private Transform root;
    private bool built;
    private bool visible;
    private bool hasState;

    private string phase = "lobby";
    private int you = -1;
    private int turnSeat = 0;
    private int winnerSeat = -1;
    private int[] board = new int[121];

    private int selected = -1;
    private List<int> targets = new List<int>();

    private Texture2D shadowTex, ringTex;
    private Transform[] marbles; // 60 池
    private Transform[] shadows;
    private Material[] seatMats;
    private Transform selRing;
    private Transform[] targetRings;
    private Material ringBaseMat;
    private int lastW, lastH;

    private int animFrom = -1, animTo = -1, animSlot = -1;
    private bool animOn;
    private float animT;
    private int handledFrom = -1, handledTo = -1;

    private static int ArmOf(int row, float x)
    {
        if (row <= 3) return 3;
        if (row >= 13) return 0;
        if (row == 4 && x >= 6) return 2;
        if (row == 5 && x >= 7) return 2;
        if (row == 6 && x >= 8) return 2;
        if (row == 7 && x >= 9) return 2;
        if (row == 12 && x >= 6) return 1;
        if (row == 11 && x >= 7) return 1;
        if (row == 10 && x >= 8) return 1;
        if (row == 9 && x >= 9) return 1;
        if (row == 4 && x <= -6) return 4;
        if (row == 5 && x <= -7) return 4;
        if (row == 6 && x <= -8) return 4;
        if (row == 7 && x <= -9) return 4;
        if (row == 12 && x <= -6) return 5;
        if (row == 11 && x <= -7) return 5;
        if (row == 10 && x <= -8) return 5;
        if (row == 9 && x <= -9) return 5;
        return -1;
    }

    private static void EnsureGeometry()
    {
        if (sharedNeighbors != null) return;
        float sqrt3 = Mathf.Sqrt(3f);
        var list = new List<Hole>();
        for (int row = 0; row < ROW_COUNTS.Length; row++)
        {
            int n = ROW_COUNTS[row];
            for (int i = 0; i < n; i++)
            {
                float gx = (i - (n - 1) * 0.5f) * 2f;
                float gy = row * sqrt3;
                float cx = 280f + gx * 19.2f;
                float cy = 24f + gy * 19.2f;
                list.Add(new Hole
                {
                    id = list.Count,
                    x = (cx - 280f) / SCALE,
                    z = (290f - cy) / SCALE,
                    arm = ArmOf(row, gx)
                });
            }
        }
        sharedNeighbors = new List<Nb>[list.Count];
        for (int a = 0; a < list.Count; a++)
        {
            sharedNeighbors[a] = new List<Nb>();
            for (int b = 0; b < list.Count; b++)
            {
                if (a == b) continue;
                float dx = (list[b].x - list[a].x) * SCALE / 19.2f; // 回到网格单位
                float dz = (list[b].z - list[a].z) * SCALE / 19.2f;
                float d = Mathf.Sqrt(dx * dx + dz * dz);
                if (Mathf.Abs(d - 2f) < 0.04f)
                {
                    float tx = (list[a].x * SCALE + (list[b].x - list[a].x) * SCALE * 2f) / SCALE;
                    float tz = (list[a].z * SCALE + (list[b].z - list[a].z) * SCALE * 2f) / SCALE;
                    int landing = -1;
                    for (int c = 0; c < list.Count; c++)
                    {
                        if (Mathf.Abs((list[c].x - tx) * SCALE) < 0.04f * 19.2f * 0.2f + 1.2f && Mathf.Abs((list[c].z - tz) * SCALE) < 2.4f && Mathf.Abs(list[c].x - tx) * SCALE < 2.4f)
                        {
                            landing = c;
                            break;
                        }
                    }
                    sharedNeighbors[a].Add(new Nb { to = b, landing = landing });
                }
            }
        }
    }

    public void Init(Camera camera)
    {
        cam = camera;
        EnsureGeometry();
        holes = new Hole[121];
        // 重新精确生成坐标与邻居（用世界坐标做严格判定更稳）
        BuildGeometryWorld();
    }

    private void BuildGeometryWorld()
    {
        float sqrt3 = Mathf.Sqrt(3f);
        var list = new List<Hole>();
        for (int row = 0; row < ROW_COUNTS.Length; row++)
        {
            int n = ROW_COUNTS[row];
            for (int i = 0; i < n; i++)
            {
                float gx = (i - (n - 1) * 0.5f) * 2f;
                float gy = row * sqrt3;
                float cx = 280f + gx * 19.2f;
                float cy = 24f + gy * 19.2f;
                list.Add(new Hole
                {
                    id = list.Count,
                    x = (cx - 280f) / SCALE,
                    z = (290f - cy) / SCALE,
                    arm = ArmOf(row, gx)
                });
            }
        }
        holes = list.ToArray();
        neighbors = new List<Nb>[holes.Length];
        float stepWorld = 2f * 19.2f / SCALE; // 邻接距离 = 0.66207
        for (int a = 0; a < holes.Length; a++)
        {
            neighbors[a] = new List<Nb>();
            for (int b = 0; b < holes.Length; b++)
            {
                if (a == b) continue;
                float dx = holes[b].x - holes[a].x;
                float dz = holes[b].z - holes[a].z;
                float d = Mathf.Sqrt(dx * dx + dz * dz);
                if (Mathf.Abs(d - stepWorld) < 0.02f)
                {
                    float tx = holes[a].x + dx * 2f;
                    float tz = holes[a].z + dz * 2f;
                    int landing = -1;
                    for (int c = 0; c < holes.Length; c++)
                    {
                        if (Mathf.Abs(holes[c].x - tx) < 0.03f && Mathf.Abs(holes[c].z - tz) < 0.03f) { landing = c; break; }
                    }
                    neighbors[a].Add(new Nb { to = b, landing = landing });
                }
            }
        }
    }

    private Material TransBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
    private Material StdBase() { var m = Resources.Load<Material>("Base/standard"); return m != null ? m : new Material(Shader.Find("Standard")); }
    private Texture2D Tex(string path) { return Resources.Load<Texture2D>(path); }

    private Mesh FlatQuad()
    {
        var mesh = new Mesh();
        mesh.vertices = new[]
        {
            new Vector3(-0.5f, 0, -0.5f), new Vector3(0.5f, 0, -0.5f),
            new Vector3(-0.5f, 0, 0.5f), new Vector3(0.5f, 0, 0.5f)
        };
        mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
        mesh.triangles = new[] { 0, 2, 1, 2, 3, 1 };
        mesh.RecalculateNormals();
        return mesh;
    }

    private Transform MakeQuad(string name, Material mat, float y, float sx, float sz, Transform parent)
    {
        var go = new GameObject(name);
        go.transform.SetParent(parent, false);
        go.transform.localPosition = new Vector3(0, y, 0);
        go.transform.localScale = new Vector3(sx, 1, sz);
        go.AddComponent<MeshFilter>().sharedMesh = FlatQuad();
        var r = go.AddComponent<MeshRenderer>();
        r.sharedMaterial = mat;
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        return go.transform;
    }

    private Material Tint(Texture2D tex, Color col, int queue = 3000)
    {
        var m = new Material(TransBase());
        if (tex != null) m.mainTexture = tex;
        m.color = col;
        m.renderQueue = queue;
        return m;
    }

    public void Build()
    {
        if (built) return;
        built = true;
        root = new GameObject("CheckersRoot").transform;
        root.SetParent(transform, false);
        root.gameObject.SetActive(false);

        shadowTex = Tex("Tex/billiards/shadow");
        ringTex = Tex("Tex/billiards/ring");
        var boardTex = Tex("Tex/chk/board");

        var bmat = Tint(boardTex, Color.white, 2500);
        MakeQuad("Board", bmat, 0f, BW, BH, root);
        var baseMat = new Material(StdBase());
        baseMat.color = new Color(0.04f, 0.11f, 0.15f);
        if (baseMat.HasProperty("_Glossiness")) baseMat.SetFloat("_Glossiness", 0.45f);
        var baseGo = GameObject.CreatePrimitive(PrimitiveType.Cube);
        var bc = baseGo.GetComponent<Collider>(); if (bc != null) Destroy(bc);
        baseGo.transform.SetParent(root, false);
        baseGo.transform.localScale = new Vector3(BW + 0.14f, 0.2f, BH + 0.14f);
        baseGo.transform.localPosition = new Vector3(0, -0.11f, 0);
        baseGo.GetComponent<MeshRenderer>().sharedMaterial = baseMat;

        seatMats = new Material[6];
        for (int s = 0; s < 6; s++)
        {
            Color c;
            ColorUtility.TryParseHtmlString(SEAT_HEX[s], out c);
            var m = new Material(StdBase());
            m.color = c;
            if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", 0.9f);
            if (m.HasProperty("_Metallic")) m.SetFloat("_Metallic", 0.12f);
            if (m.HasProperty("_SpecularHighlights")) m.SetFloat("_SpecularHighlights", 1f);
            seatMats[s] = m;
        }

        var shMat = Tint(shadowTex, new Color(0, 0, 0, 0.6f));
        int maxMarbles = 60;
        marbles = new Transform[maxMarbles];
        shadows = new Transform[maxMarbles];
        var sphere = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        var sc = sphere.GetComponent<Collider>(); if (sc != null) Destroy(sc);
        var sphereMesh = sphere.GetComponent<MeshFilter>().sharedMesh;
        Destroy(sphere);
        for (int i = 0; i < maxMarbles; i++)
        {
            shadows[i] = MakeQuad("MShadow" + i, shMat, 0.01f, 0.58f, 0.58f, root);
            var go = new GameObject("Marble" + i);
            go.transform.SetParent(root, false);
            go.transform.localScale = Vector3.one * (2f * MARBLE_R);
            go.AddComponent<MeshFilter>().sharedMesh = sphereMesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = seatMats[0];
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            marbles[i] = go.transform;
            marbles[i].gameObject.SetActive(false);
            shadows[i].gameObject.SetActive(false);
        }

        ringBaseMat = Tint(ringTex, Color.white, 3040);
        selRing = MakeQuad("SelRing", new Material(ringBaseMat) { color = new Color(1f, 0.86f, 0.4f, 0.95f) }, 0.02f, 0.72f, 0.72f, root);
        selRing.gameObject.SetActive(false);
        targetRings = new Transform[16];
        for (int i = 0; i < targetRings.Length; i++)
        {
            var m = new Material(ringBaseMat) { color = new Color(0.52f, 0.96f, 0.82f, 0.92f) };
            targetRings[i] = MakeQuad("TargetRing" + i, m, 0.021f, 0.66f, 0.66f, root);
            targetRings[i].gameObject.SetActive(false);
        }
        FitCamera();
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float sizeH = (BH * 0.5f) / 0.95f;
        float sizeW = (BW * 0.5f) / (0.95f * aspect);
        cam.orthographic = true;
        cam.orthographicSize = Mathf.Max(sizeH, sizeW);
        cam.transform.position = new Vector3(0, 12f, 0);
        cam.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        cam.backgroundColor = new Color(0.016f, 0.06f, 0.085f, 1f);
        lastW = Screen.width; lastH = Screen.height;
    }

    public void SetVisible(bool on)
    {
        if (on) Build();
        visible = on;
        if (root != null) root.gameObject.SetActive(on);
        if (on) FitCamera();
    }

    private static void Send(Dictionary<string, object> msg)
    {
        WebBridge.Send(MiniJson.Serialize(msg));
    }

    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }

    private void ClearSelection()
    {
        selected = -1;
        targets.Clear();
        if (selRing != null) selRing.gameObject.SetActive(false);
        if (targetRings != null) foreach (var t in targetRings) if (t != null) t.gameObject.SetActive(false);
    }

    public void OnState(Dictionary<string, object> d)
    {
        Build();
        if (!visible) SetVisible(true);
        phase = MiniJson.Str(d, "phase", "playing");
        you = MiniJson.Int(d, "you", -1);
        turnSeat = MiniJson.Int(d, "turnSeat", 0);
        winnerSeat = MiniJson.Int(d, "winnerSeat", -1);
        var arr = MiniJson.AsList(d.ContainsKey("board") ? d["board"] : null);
        int[] nb = new int[121];
        if (arr != null)
            for (int i = 0; i < 121 && i < arr.Count; i++) nb[i] = (int)Math.Round(ToD(arr[i]));
        board = nb;

        var lm = MiniJson.AsDict(d.ContainsKey("lastMove") ? d["lastMove"] : null);
        bool newMove = false;
        if (lm != null)
        {
            int f = MiniJson.Int(lm, "from", -1);
            int t = MiniJson.Int(lm, "to", -1);
            if (f >= 0 && t >= 0 && f < 121 && t < 121 && (f != handledFrom || t != handledTo))
            {
                handledFrom = f; handledTo = t;
                animFrom = f; animTo = t; animT = 0f; animOn = true; animSlot = -1;
                newMove = true;
            }
        }
        if (!newMove) animOn = false;
        ClearSelection();
        RenderMarbles();
    }

    private void RenderMarbles()
    {
        int slot = 0;
        for (int h = 0; h < 121 && slot < 60; h++)
        {
            int val = board[h];
            if (val <= 0) continue;
            int seat = Mathf.Clamp(val - 1, 0, 5);
            var m = marbles[slot];
            var sh = shadows[slot];
            m.gameObject.SetActive(true);
            sh.gameObject.SetActive(true);
            m.GetComponent<MeshRenderer>().sharedMaterial = seatMats[seat];
            float x = holes[h].x, z = holes[h].z;
            if (animOn && h == animTo && animFrom >= 0)
            {
                animSlot = slot;
                x = holes[animFrom].x;
                z = holes[animFrom].z;
            }
            m.localPosition = new Vector3(x, MARBLE_R, z);
            sh.localPosition = new Vector3(x, 0.009f, z);
            slot++;
        }
        for (int i = slot; i < 60; i++)
        {
            marbles[i].gameObject.SetActive(false);
            shadows[i].gameObject.SetActive(false);
        }
        if (!animOn) animSlot = -1;
    }

    private void ShowSelection()
    {
        if (selRing != null)
        {
            if (selected >= 0 && selected < 121)
            {
                selRing.gameObject.SetActive(true);
                selRing.localPosition = new Vector3(holes[selected].x, 0.02f, holes[selected].z);
            }
            else selRing.gameObject.SetActive(false);
        }
        for (int i = 0; i < targetRings.Length; i++)
        {
            if (i < targets.Count)
            {
                targetRings[i].gameObject.SetActive(true);
                targetRings[i].localPosition = new Vector3(holes[targets[i]].x, 0.021f, holes[targets[i]].z);
            }
            else targetRings[i].gameObject.SetActive(false);
        }
    }

    private HashSet<int> LegalEndpoints(int start)
    {
        var ends = new HashSet<int>();
        if (start < 0 || start >= 121) return ends;
        foreach (var n in neighbors[start])
            if (board[n.to] == 0) ends.Add(n.to);
        var seen = new HashSet<int> { start };
        var stack = new Stack<int>();
        stack.Push(start);
        while (stack.Count > 0)
        {
            int cur = stack.Pop();
            foreach (var n in neighbors[cur])
            {
                if (board[n.to] == 0 || n.landing < 0) continue;
                int land = n.landing;
                if (board[land] != 0 || seen.Contains(land)) continue;
                seen.Add(land);
                ends.Add(land);
                stack.Push(land);
            }
        }
        return ends;
    }

    private bool ScreenToHole(Vector3 screen, out int holeId)
    {
        holeId = -1;
        Ray ray = cam.ScreenPointToRay(screen);
        if (Mathf.Abs(ray.direction.y) < 1e-6f) return false;
        float t = -ray.origin.y / ray.direction.y;
        Vector3 hit = ray.origin + ray.direction * t;
        float best = 0.32f;
        for (int i = 0; i < 121; i++)
        {
            float dx = hit.x - holes[i].x, dz = hit.z - holes[i].z;
            float d = Mathf.Sqrt(dx * dx + dz * dz);
            if (d < best) { best = d; holeId = i; }
        }
        return holeId >= 0;
    }

    private void Update()
    {
        if (!built || !visible) return;
        if (Screen.width != lastW || Screen.height != lastH) FitCamera();

        if (animOn)
        {
            animT += Mathf.Min(0.05f, Time.deltaTime) / 0.24f;
            float k = Mathf.Clamp01(animT);
            float e = k * k * (3f - 2f * k);
            if (animSlot >= 0 && animSlot < 60 && marbles[animSlot].gameObject.activeSelf)
            {
                float x0 = holes[animFrom].x, z0 = holes[animFrom].z;
                float x1 = holes[animTo].x, z1 = holes[animTo].z;
                float x = Mathf.Lerp(x0, x1, e), z = Mathf.Lerp(z0, z1, e);
                float y = MARBLE_R + Mathf.Sin(k * Mathf.PI) * 0.24f;
                marbles[animSlot].localPosition = new Vector3(x, y, z);
                shadows[animSlot].localPosition = new Vector3(x, 0.009f, z);
                float ss = Mathf.Lerp(0.58f, 0.48f, Mathf.Sin(k * Mathf.PI));
                shadows[animSlot].localScale = new Vector3(ss, 1f, ss);
            }
            if (animT >= 1f)
            {
                animOn = false;
                animSlot = -1;
                RenderMarbles();
            }
        }

        if (phase == "playing" && !animOn)
        {
            bool down = Input.GetMouseButtonUp(0) || (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Ended);
            if (down)
            {
                Vector3 pos = Input.touchCount > 0 ? (Vector3)Input.GetTouch(0).position : Input.mousePosition;
                int h;
                if (ScreenToHole(pos, out h))
                {
                    if (board[h] > 0 && board[h] - 1 == you && turnSeat == you)
                    {
                        if (selected == h) ClearSelection();
                        else
                        {
                            selected = h;
                            targets = new List<int>(LegalEndpoints(h));
                            targets.Sort();
                            ShowSelection();
                        }
                    }
                    else if (selected >= 0 && targets.Contains(h) && turnSeat == you)
                    {
                        int from = selected;
                        ClearSelection();
                        Send(new Dictionary<string, object> { { "type", "chkMove" }, { "from", from }, { "to", h } });
                    }
                    else ClearSelection();
                }
            }
        }

        if (targetRings != null)
        {
            float pulse = 0.66f + Mathf.Sin(Time.unscaledTime * 5f) * 0.06f;
            for (int i = 0; i < targets.Count && i < targetRings.Length; i++)
                if (targetRings[i].gameObject.activeSelf) targetRings[i].localScale = new Vector3(pulse, 1f, pulse);
        }
    }
}
