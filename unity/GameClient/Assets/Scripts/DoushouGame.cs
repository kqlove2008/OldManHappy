using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>斗兽棋规则（与 server/doushou.js 一致，供 Unity 端选子与可走点提示）。</summary>
public static class DoushouRules
{
    public const int COLS = 7, ROWS = 9;
    public const int RED_DEN = 8 * COLS + 3;
    public const int BLUE_DEN = 3;
    public static readonly HashSet<int> BLUE_TRAPS = new HashSet<int> { 2, 4, 10 };
    public static readonly HashSet<int> RED_TRAPS = new HashSet<int> { 58, 60, 52 };
    public static readonly HashSet<int> WATER = new HashSet<int>
    {
        22, 23, 25, 26, 29, 30, 32, 33, 36, 37, 39, 40
    };

    public static int SideOf(int v) { return (v - 1) / 8; }
    public static int RankOf(int v) { return ((v - 1) % 8) + 1; }
    private static bool InBoard(int r, int c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }

    public static bool CanCapture(int[] board, int attackerIdx, int targetIdx)
    {
        int a = board[attackerIdx], t = board[targetIdx];
        if (a == 0 || t == 0) return false;
        int asd = SideOf(a), tsd = SideOf(t);
        if (asd == tsd) return false;
        int ar = RankOf(a), tr = RankOf(t);
        var traps = asd == 0 ? RED_TRAPS : BLUE_TRAPS;
        if (traps.Contains(targetIdx)) return true;
        bool aWater = WATER.Contains(attackerIdx);
        bool tWater = WATER.Contains(targetIdx);
        if (aWater && ar == 1 && tr != 1) return false;
        if (tWater && tr == 1 && ar != 1) return false;
        if (ar == 8 && tr == 1) return false;
        if (ar == 1 && tr == 8) return true;
        return ar >= tr;
    }

    public static List<int> LegalMovesForPiece(int[] board, int from)
    {
        var moves = new List<int>();
        int v = board[from];
        if (v == 0) return moves;
        int side = SideOf(v), rank = RankOf(v);
        int r = from / COLS, c = from % COLS;
        int ownDen = side == 0 ? RED_DEN : BLUE_DEN;
        int[][] dirs = { new[] { -1, 0 }, new[] { 1, 0 }, new[] { 0, -1 }, new[] { 0, 1 } };
        foreach (var d in dirs)
        {
            int dr = d[0], dc = d[1];
            int nr = r + dr, nc = c + dc;
            if (!InBoard(nr, nc)) continue;
            int nidx = nr * COLS + nc;
            bool nWater = WATER.Contains(nidx);
            if (nWater)
            {
                if (rank == 1)
                {
                    if (nidx != ownDen && (board[nidx] == 0 || CanCapture(board, from, nidx))) moves.Add(nidx);
                    continue;
                }
                if (rank == 6 || rank == 7)
                {
                    int pr = nr, pc = nc;
                    bool blocked = false;
                    while (InBoard(pr, pc) && WATER.Contains(pr * COLS + pc))
                    {
                        int pv = board[pr * COLS + pc];
                        if (pv != 0 && RankOf(pv) == 1) { blocked = true; break; }
                        pr += dr;
                        pc += dc;
                    }
                    if (!blocked && InBoard(pr, pc))
                    {
                        int lidx = pr * COLS + pc;
                        if (lidx != ownDen && (board[lidx] == 0 || CanCapture(board, from, lidx))) moves.Add(lidx);
                    }
                }
                continue;
            }
            if (nidx != ownDen && (board[nidx] == 0 || CanCapture(board, from, nidx))) moves.Add(nidx);
        }
        return moves;
    }
}

/// <summary>斗兽棋 Unity 3D 俯视棋盘：贴图棋盘、立体棋子、选中光圈、可走点提示、点击走棋反馈。</summary>
public class DoushouGame : MonoBehaviour
{
    private const float CELL = 1.0f;
    private const float BW = 1024f / 125f; // 8.192
    private const float BH = 1250f / 125f; // 10.0

    private Camera cam;
    private Transform root;
    private bool built;
    private bool visible;
    private bool hasState;

    private string phase = "lobby";
    private int you = -1;
    private int turnSeat = 0;
    private int winnerSeat = -1;
    private int[] board = new int[63];
    private int[] pendingBoard = null;

    private int selected = -1;
    private List<int> targets = new List<int>();

    private Texture2D boardTex, shadowTex, ringTex, whiteTex;
    private Texture2D[,] pieceTex;
    private Transform[] pieceT; // 16 slots
    private Transform[] pieceShadowT;
    private Transform[] tokenRingT; // 16 slots
    private Transform selRingT;
    private Transform[] targetRings; // pool
    private Material ringBaseMat;
    private int lastW, lastH;

    private bool animOn;
    private int animFrom, animTo, animSlot;
    private float animT;
    private int handledLastFrom = -1, handledLastTo = -1;

    private BBall dummy; // 无

    public void Init(Camera camera)
    {
        cam = camera;
    }

    private static float w2x(int c) { return (c - 3) * CELL; }
    private static float w2z(int r) { return (4 - r) * CELL; }

    private Material TransBase() { var m = Resources.Load<Material>("Base/transparent"); return m != null ? m : new Material(Shader.Find("Sprites/Default")); }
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
        root = new GameObject("DoushouRoot").transform;
        root.SetParent(transform, false);
        root.gameObject.SetActive(false);

        boardTex = Tex("Tex/ds/board");
        shadowTex = Tex("Tex/billiards/shadow");
        ringTex = Tex("Tex/billiards/ring");
        whiteTex = Tex("Tex/billiards/white");
        if (whiteTex == null) { whiteTex = new Texture2D(2, 2); whiteTex.SetPixels(new[] { Color.white, Color.white, Color.white, Color.white }); whiteTex.Apply(); }

        // 棋盘底盘（排在底座不透明队列之后绘制，避免被底座遮挡）
        var bmat = Tint(boardTex, Color.white, 2500);
        MakeQuad("Board", bmat, 0f, BW, BH, root);
        // 棋盘厚边底座（深色，略带立体）
        var baseMat = new Material(Resources.Load<Material>("Base/standard") ?? new Material(Shader.Find("Standard")));
        baseMat.color = new Color(0.05f, 0.12f, 0.14f);
        if (baseMat.HasProperty("_Glossiness")) baseMat.SetFloat("_Glossiness", 0.4f);
        var baseGo = GameObject.CreatePrimitive(PrimitiveType.Cube);
        var bc = baseGo.GetComponent<Collider>(); if (bc != null) Destroy(bc);
        baseGo.transform.SetParent(root, false);
        baseGo.transform.localScale = new Vector3(BW + 0.12f, 0.18f, BH + 0.12f);
        baseGo.transform.localPosition = new Vector3(0, -0.1f, 0);
        baseGo.GetComponent<MeshRenderer>().sharedMaterial = baseMat;

        // 棋子贴图
        pieceTex = new Texture2D[2, 9];
        for (int s = 0; s < 2; s++)
            for (int r = 1; r <= 8; r++)
                pieceTex[s, r] = Tex("Tex/ds/p" + s + "_" + r);

        pieceT = new Transform[16];
        pieceShadowT = new Transform[16];
        tokenRingT = new Transform[16];
        var shMat = Tint(shadowTex, new Color(0, 0, 0, 0.55f));
        for (int i = 0; i < 16; i++)
        {
            pieceShadowT[i] = MakeQuad("PShadow" + i, shMat, 0.012f, 1.02f, 1.02f, root);
            var mat = Tint(null, Color.white, 3020);
            pieceT[i] = MakeQuad("Piece" + i, mat, 0.035f, 1.06f, 1.06f, root);
            pieceShadowT[i].gameObject.SetActive(false);
            pieceT[i].gameObject.SetActive(false);
        }

        ringBaseMat = Tint(ringTex, Color.white, 3040);
        selRingT = MakeQuad("SelRing", new Material(ringBaseMat) { color = new Color(1f, 0.86f, 0.4f, 0.95f) }, 0.025f, 1.02f, 1.02f, root);
        selRingT.gameObject.SetActive(false);
        targetRings = new Transform[12];
        for (int i = 0; i < targetRings.Length; i++)
        {
            var m = new Material(ringBaseMat) { color = new Color(0.52f, 0.96f, 0.82f, 0.92f) };
            targetRings[i] = MakeQuad("TargetRing" + i, m, 0.026f, 0.92f, 0.92f, root);
            targetRings[i].gameObject.SetActive(false);
        }
        // 当前轮到你时的整盘边框光晕（可选）：用轻量选择环即可
        FitCamera();
    }

    private void FitCamera()
    {
        if (cam == null) return;
        float aspect = (float)Screen.width / Mathf.Max(1, Screen.height);
        float sizeH = (BH * 0.5f) / 0.955f;
        float sizeW = (BW * 0.5f) / (0.955f * aspect);
        cam.orthographic = true;
        cam.orthographicSize = Mathf.Max(sizeH, sizeW);
        cam.transform.position = new Vector3(0, 12f, 0);
        cam.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
        cam.backgroundColor = new Color(0.014f, 0.07f, 0.09f, 1f);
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

    private void ClearSelection()
    {
        selected = -1;
        targets.Clear();
        if (selRingT != null) selRingT.gameObject.SetActive(false);
        if (targetRings != null) foreach (var t in targetRings) if (t != null) t.gameObject.SetActive(false);
    }

    /* =================== 状态 =================== */
    public void OnState(Dictionary<string, object> d)
    {
        Build();
        if (!visible) SetVisible(true);
        phase = MiniJson.Str(d, "phase", "playing");
        you = MiniJson.Int(d, "you", -1);
        turnSeat = MiniJson.Int(d, "turnSeat", 0);
        winnerSeat = MiniJson.Int(d, "winnerSeat", -1);
        var arr = MiniJson.AsList(d.ContainsKey("board") ? d["board"] : null);
        int[] nb = new int[63];
        if (arr != null)
        {
            for (int i = 0; i < 63 && i < arr.Count; i++) nb[i] = (int)Math.Round(ToD(arr[i]));
        }
        board = nb;

        // 走子动画检测
        var lm = MiniJson.AsDict(d.ContainsKey("lastMove") ? d["lastMove"] : null);
        bool newMove = false;
        if (lm != null)
        {
            int f = MiniJson.Int(lm, "from", -1);
            int t = MiniJson.Int(lm, "to", -1);
            if (f >= 0 && t >= 0 && (f != handledLastFrom || t != handledLastTo))
            {
                handledLastFrom = f; handledLastTo = t;
                animOn = true; animFrom = f; animTo = t; animT = 0f;
                newMove = true;
            }
        }
        if (!newMove) { animOn = false; }
        ClearSelection();
        // 动画开始时先把移动的棋子放到起点
        if (animOn && pieceT != null && animSlot >= 0 && animSlot < 16 && pieceT[animSlot] != null && pieceT[animSlot].gameObject.activeSelf)
        {
            var p = pieceT[animSlot];
            if (p != null) p.localPosition = new Vector3(w2x(animFrom % 7), 0.035f, w2z(animFrom / 7));
        }
        if (!animOn) { animSlot = -1; }
        RenderPieces();
    }

    private void RenderPieces()
    {
        // 收集棋盘上所有棋子
        var list = new List<KeyValuePair<int, int>>();
        for (int i = 0; i < 63; i++) if (board[i] > 0) list.Add(new KeyValuePair<int, int>(i, board[i]));
        int used = Mathf.Min(16, list.Count);
        for (int s = 0; s < 16; s++)
        {
            if (s >= used)
            {
                pieceT[s].gameObject.SetActive(false);
                pieceShadowT[s].gameObject.SetActive(false);
                continue;
            }
            int cell = list[s].Key;
            int val = list[s].Value;
            int side = DoushouRules.SideOf(val);
            int rank = DoushouRules.RankOf(val);
            var tex = pieceTex[side, rank];
            var rend = pieceT[s].GetComponent<MeshRenderer>();
            rend.material.mainTexture = tex;
            bool isAnim = animOn && cell == animTo;
            if (isAnim) animSlot = s;
            float r = cell / DoushouRules.COLS, c = cell % DoushouRules.COLS;
            float px = w2x((int)c), pz = w2z((int)r);
            if (isAnim)
            {
                int fr = animFrom / DoushouRules.COLS, fc = animFrom % DoushouRules.COLS;
                px = w2x(fc); pz = w2z(fr);
            }
            pieceT[s].gameObject.SetActive(true);
            pieceShadowT[s].gameObject.SetActive(true);
            pieceT[s].localPosition = new Vector3(px, 0.035f, pz);
            pieceShadowT[s].localPosition = new Vector3(px, 0.012f, pz);
            pieceT[s].localScale = new Vector3(1.06f, 1f, 1.06f);
            pieceShadowT[s].localScale = new Vector3(1.02f, 1f, 1.02f);
            if (isAnim && animFrom >= 0)
            {
                int fr2 = animFrom / DoushouRules.COLS, fc2 = animFrom % DoushouRules.COLS;
                pieceT[s].localPosition = new Vector3(w2x(fc2), 0.035f, w2z(fr2));
                pieceShadowT[s].localPosition = new Vector3(w2x(fc2), 0.012f, w2z(fr2));
            }
        }
        if (!animOn) animSlot = -1;
    }

    private static double ToD(object o)
    {
        if (o is double) return (double)o;
        if (o is int) return (int)o;
        if (o is long) return (long)o;
        double r;
        return double.TryParse(Convert.ToString(o), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out r) ? r : 0;
    }

    private void ShowSelection()
    {
        if (selRingT != null)
        {
            if (selected >= 0)
            {
                selRingT.gameObject.SetActive(true);
                selRingT.localPosition = new Vector3(w2x(selected % 7), 0.025f, w2z(selected / 7));
            }
            else selRingT.gameObject.SetActive(false);
        }
        for (int i = 0; i < targetRings.Length; i++)
        {
            if (i < targets.Count)
            {
                targetRings[i].gameObject.SetActive(true);
                targetRings[i].localPosition = new Vector3(w2x(targets[i] % 7), 0.026f, w2z(targets[i] / 7));
            }
            else targetRings[i].gameObject.SetActive(false);
        }
    }

    private bool ScreenToCell(Vector3 screen, out int idx)
    {
        idx = -1;
        Ray ray = cam.ScreenPointToRay(screen);
        if (Mathf.Abs(ray.direction.y) < 1e-6f) return false;
        float t = -ray.origin.y / ray.direction.y;
        Vector3 hit = ray.origin + ray.direction * t;
        int c = Mathf.RoundToInt(hit.x / CELL + 3f);
        int r = Mathf.RoundToInt(4f - hit.z / CELL);
        if (r < 0 || r >= 9 || c < 0 || c >= 7) return false;
        if (Mathf.Abs(hit.x - w2x(c)) > 0.56f || Mathf.Abs(hit.z - w2z(r)) > 0.56f) return false;
        idx = r * 7 + c;
        return true;
    }

    private void Update()
    {
        if (!built || !visible) return;
        if (Screen.width != lastW || Screen.height != lastH) FitCamera();

        // 走子动画
        if (animOn)
        {
            animT += Mathf.Min(0.05f, Time.deltaTime) / 0.2f;
            float k = Mathf.Clamp01(animT);
            k = k * k * (3f - 2f * k);
            if (animSlot >= 0 && animSlot < 16 && pieceT[animSlot].gameObject.activeSelf)
            {
                float x0 = w2x(animFrom % 7), z0 = w2z(animFrom / 7);
                float x1 = w2x(animTo % 7), z1 = w2z(animTo / 7);
                float px = Mathf.Lerp(x0, x1, k), pz = Mathf.Lerp(z0, z1, k);
                pieceT[animSlot].localPosition = new Vector3(px, 0.035f + Mathf.Sin(k * Mathf.PI) * 0.14f, pz);
                pieceShadowT[animSlot].localPosition = new Vector3(px, 0.012f, pz);
                float sc = 1.06f + Mathf.Sin(k * Mathf.PI) * 0.1f;
                pieceT[animSlot].localScale = new Vector3(sc, 1f, sc);
            }
            if (animT >= 1f)
            {
                animOn = false;
                animSlot = -1;
                RenderPieces();
            }
        }

        // 选子/走子点击（用抬起事件，避免低帧率下按下+抬起被合并到同一帧而漏点）
        if (phase == "playing" && !animOn)
        {
            bool down = Input.GetMouseButtonUp(0) || (Input.touchCount > 0 && Input.GetTouch(0).phase == TouchPhase.Ended);
            if (down)
            {
                Vector3 pos = Input.touchCount > 0 ? (Vector3)Input.GetTouch(0).position : Input.mousePosition;
                int idx;
                if (ScreenToCell(pos, out idx))
                {
                    if (idx >= 0 && board[idx] > 0 && DoushouRules.SideOf(board[idx]) == you && turnSeat == you)
                    {
                        if (selected == idx) ClearSelection();
                        else
                        {
                            selected = idx;
                            targets = DoushouRules.LegalMovesForPiece(board, idx);
                            ShowSelection();
                        }
                    }
                    else if (selected >= 0 && targets.Contains(idx) && turnSeat == you)
                    {
                        int from = selected;
                        ClearSelection();
                        Send(new Dictionary<string, object> { { "type", "dsMove" }, { "from", from }, { "to", idx } });
                    }
                    else ClearSelection();
                }
            }
        }

        // 目标点呼吸
        if (targetRings != null)
        {
            float pulse = 0.92f + Mathf.Sin(Time.unscaledTime * 5f) * 0.08f;
            for (int i = 0; i < targets.Count && i < targetRings.Length; i++)
                if (targetRings[i].gameObject.activeSelf) targetRings[i].localScale = new Vector3(0.92f * pulse, 1f, 0.92f * pulse);
        }
    }
}
