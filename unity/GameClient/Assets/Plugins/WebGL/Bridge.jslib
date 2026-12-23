mergeInto(LibraryManager.library, {
  BridgeSend: function (msgPtr) {
    var msg = UTF8ToString(msgPtr);
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ source: 'ddzUnity', data: msg }, '*');
      } else if (window.ddzUnityOnMessage) {
        window.ddzUnityOnMessage(msg);
      }
    } catch (e) {}
  },
  BridgeLog: function (msgPtr) {
    try { console.log('[Unity] ' + UTF8ToString(msgPtr)); } catch (e) {}
  }
});
