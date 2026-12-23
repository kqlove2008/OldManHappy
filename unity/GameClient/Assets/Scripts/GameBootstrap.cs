using System.Collections.Generic;
using UnityEngine;

/// <summary>Unity WebGL 客户端入口：按网页消息切换/驱动各游戏（台球 / 斗兽棋 / 跳棋 / 斗地主 / 拱猪）。</summary>
public class GameBootstrap : MonoBehaviour
{
    private Camera cam;
    private BilliardsGame billiards;
    private DoushouGame doushou;
    private CheckersGame checkers;
    private DoudizhuGame doudizhu;
    private GongzhuGame gongzhu;
    private FeixingGame feixing;

    private void Awake()
    {
        Application.targetFrameRate = 60;
        SetupEnvironment();
        billiards = gameObject.AddComponent<BilliardsGame>();
        billiards.Init(cam);
        doushou = gameObject.AddComponent<DoushouGame>();
        doushou.Init(cam);
        checkers = gameObject.AddComponent<CheckersGame>();
        checkers.Init(cam);
        doudizhu = gameObject.AddComponent<DoudizhuGame>();
        doudizhu.Init(cam);
        gongzhu = gameObject.AddComponent<GongzhuGame>();
        gongzhu.Init(cam);
        feixing = gameObject.AddComponent<FeixingGame>();
        feixing.Init(cam);
        WebBridge.Send("{\"type\":\"ready\",\"game\":\"unity\"}");
    }

    private void SetupEnvironment()
    {
        var camGo = new GameObject("MainCamera");
        camGo.tag = "MainCamera";
        cam = camGo.AddComponent<Camera>();
        cam.clearFlags = CameraClearFlags.SolidColor;
        cam.backgroundColor = new Color(0.016f, 0.063f, 0.075f, 1f);
        cam.orthographic = true;
        cam.orthographicSize = 4f;
        cam.transform.position = new Vector3(0, 12, 0);
        cam.transform.rotation = Quaternion.Euler(90, 0, 0);
        cam.allowMSAA = true;

        var lightGo = new GameObject("KeyLight");
        var light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1.25f;
        light.color = new Color(1f, 0.96f, 0.88f);
        lightGo.transform.rotation = Quaternion.Euler(52, -32, 0);

        RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
        RenderSettings.ambientLight = new Color(0.34f, 0.4f, 0.42f, 1f);
    }

    /// <summary>宿主网页通过 unityInstance.SendMessage('Bootstrap', 'OnPageMessage', json) 或 iframe postMessage 调用。</summary>
    public void OnPageMessage(string json)
    {
        var d = MiniJson.AsDict(MiniJson.Deserialize(json));
        if (d == null) return;
        string type = MiniJson.Str(d, "type", "");
        switch (type)
        {
            case "blState":
                billiards.OnState(d);
                break;
            case "blHide":
                billiards.SetVisible(false);
                break;
            case "dsState":
                doushou.OnState(d);
                break;
            case "dsHide":
                doushou.SetVisible(false);
                break;
            case "chkState":
                checkers.OnState(d);
                break;
            case "chkHide":
                checkers.SetVisible(false);
                break;
            case "ddzState":
                doudizhu.OnState(d);
                break;
            case "ddzSelected":
                doudizhu.OnSelected(d);
                break;
            case "ddzTheme":
                doudizhu.OnTheme(d);
                break;
            case "ddzPulse":
                doudizhu.OnPulse(d);
                break;
            case "ddzHide":
                doudizhu.SetVisible(false);
                break;
            case "gzState":
                gongzhu.OnState(d);
                break;
            case "gzHide":
                gongzhu.SetVisible(false);
                break;
            case "fxState":
                feixing.OnState(d);
                break;
            case "fxHide":
                feixing.SetVisible(false);
                break;
            case "ping":
                WebBridge.Send("{\"type\":\"pong\"}");
                break;
            default:
                break;
        }
    }
}
