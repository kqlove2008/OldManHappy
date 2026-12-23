using System.Runtime.InteropServices;
using UnityEngine;

/// <summary>Unity WebGL ↔ 宿主网页的桥：Unity → 页面用 jslib postMessage；页面 → Unity 用 SendMessage("Bootstrap", "OnPageMessage", json)。</summary>
public static class WebBridge
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")]
    private static extern void BridgeSend(string msg);

    [DllImport("__Internal")]
    private static extern void BridgeLog(string msg);

    public static void Send(string json)
    {
        BridgeSend(json);
    }

    public static void Log(string msg)
    {
        BridgeLog(msg);
    }
#else
    public static void Send(string json)
    {
        Debug.Log("[BridgeSend] " + json);
    }

    public static void Log(string msg)
    {
        Debug.Log(msg);
    }
#endif
}
