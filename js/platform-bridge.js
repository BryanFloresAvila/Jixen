(function () {
  "use strict";

  var BUS_BASE = "http://127.0.0.1:18560";
  var SERVICE_ID = "JixenTV001.Service";
  var serviceReady = false;
  var serviceLaunching = false;
  var waitQueue = [];

  function logDiag(src, err) {
    try {
      if (window.JixenDiag && window.JixenDiag.log) window.JixenDiag.log(src, err);
    } catch (_e) {}
  }

  function registerRemoteKeys() {
    try {
      var dev = window.tizen && window.tizen.tvinputdevice;
      if (!dev) return;
      var keys = [
        "MediaPlayPause", "MediaPlay", "MediaPause", "MediaStop",
        "MediaFastForward", "MediaRewind", "MediaTrackNext", "MediaTrackPrevious",
        "ChannelUp", "ChannelDown", "ChannelList",
        "ColorF0Red", "ColorF1Green", "ColorF2Yellow", "ColorF3Blue",
        "Info", "Caption", "Guide",
        "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"
      ];
      for (var i = 0; i < keys.length; i++) {
        try { dev.registerKey(keys[i]); } catch (_e) {}
      }
    } catch (_e) {}
  }

  function launchNativeService(done) {
    var finished = false;
    function doneCb() {
      if (finished) return;
      finished = true;
      done();
    }
    var appApi = window.tizen && window.tizen.application;
    function fallbackLaunch() {
      try {
        if (appApi && appApi.launch) {
          appApi.launch(SERVICE_ID, doneCb, doneCb);
          return;
        }
      } catch (e3) { logDiag("bridge.launch", e3); }
      doneCb();
    }
    function fallbackAppControl() {
      try {
        if (appApi && appApi.launchAppControl && window.tizen.ApplicationControl) {
          var ctl = new window.tizen.ApplicationControl("http://tizen.org/appcontrol/operation/service");
          appApi.launchAppControl(ctl, SERVICE_ID, doneCb, fallbackLaunch);
          return;
        }
      } catch (e2) { logDiag("bridge.appControl", e2); }
      fallbackLaunch();
    }
    if (window.JixenAndroid && typeof window.JixenAndroid.ensureService === "function") {
      try { window.JixenAndroid.ensureService(); } catch (e0) { logDiag("bridge.androidService", e0); }
      doneCb();
      return;
    }
    if (window.__jixenNativeService) {
      try {
        Promise.resolve(new window.__jixenNativeService(SERVICE_ID).start()).then(doneCb, fallbackAppControl);
        return;
      } catch (e1) { logDiag("bridge.nativeService", e1); }
    }
    fallbackAppControl();
  }

  function pingBus(cb) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", BUS_BASE + "/health", true);
    xhr.timeout = 1200;
    xhr.onreadystatechange = function () {
      if (xhr.readyState === 4) {
        if (xhr.status < 200 || xhr.status >= 300) return cb(false);
        try {
          var data = JSON.parse(xhr.responseText || "{}");
          cb(!!(data && data.ok === true && data.service === "app.jixen.media.service"));
        } catch (_e) {
          cb(false);
        }
      }
    };
    xhr.onerror = function () { cb(false); };
    xhr.ontimeout = function () { cb(false); };
    xhr.send();
  }

  function drainWaiters(ok) {
    var q = waitQueue.splice(0, waitQueue.length);
    serviceLaunching = false;
    if (ok) serviceReady = true;
    for (var i = 0; i < q.length; i++) {
      try { q[i](ok); } catch (_e) {}
    }
  }

  function hasNativeBus() {
    return typeof window.PalmServiceBridge === "function";
  }

  function ensureService(cb) {
    if (hasNativeBus()) return cb(true);
    if (serviceReady) return cb(true);
    waitQueue.push(cb);
    if (serviceLaunching) return;
    serviceLaunching = true;

    pingBus(function (alive) {
      if (alive) return drainWaiters(true);
      launchNativeService(function () {
        var attempts = 0;
        function poll() {
          attempts++;
          pingBus(function (ok) {
            if (ok) return drainWaiters(true);
            if (attempts >= 35) return drainWaiters(false);
            setTimeout(poll, 350);
          });
        }
        setTimeout(poll, 200);
      });
    });
  }

  function getDeviceInfo(cb) {
    cb = typeof cb === "function" ? cb : function () {};
    var d = window.JixenDevice || {};
    var info = {
      modelName: d.modelName || "Smart TV",
      version: d.platformVersion || "1.0",
      screenWidth: d.screenWidth || 1920,
      screenHeight: d.screenHeight || 1080
    };
    cb(info);
    return info;
  }

  function exitApp() {
    if (window.JixenDevice && typeof window.JixenDevice.exit === "function") {
      window.JixenDevice.exit();
    }
  }

  function request(method, params, opts) {
    opts = opts || {};
    var onSuccess = typeof opts.onSuccess === "function" ? opts.onSuccess : function () {};
    var onFailure = typeof opts.onFailure === "function" ? opts.onFailure : function () {};
    var m = String(method || "").replace(/^\/+/, "");
    var payload = params && typeof params === "object" ? params : {};

    // Native IPK TV service bridge when present in host runtime
    if (hasNativeBus()) {
      var svcId = (window.JIXEN_API && window.JIXEN_API.serviceId) || "app.jixen.media.service";
      var bridge;
      try {
        bridge = new window.PalmServiceBridge();
        bridge.onservicecallback = function (raw) {
          var data;
          try {
            data = JSON.parse(raw || "{}");
          } catch (_e) {
            data = { returnValue: false, errorText: String(raw || "invalid response") };
          }
          if (data && data.returnValue === false) {
            onFailure(data);
          } else {
            onSuccess(data);
          }
        };
        bridge.call("luna://" + svcId + "/" + m, JSON.stringify(payload));
        return {
          cancel: function () {
            try { if (bridge && typeof bridge.cancel === "function") bridge.cancel(); } catch (_e) {}
          }
        };
      } catch (err) {
        logDiag("bridge.nativeCall", err);
        onFailure({ returnValue: false, errorText: (err && err.message) || String(err), errorCode: 500 });
        return { cancel: function () {} };
      }
    }

    var xhr = new XMLHttpRequest();
    var cancelled = false;

    ensureService(function (ok) {
      if (cancelled) return;
      if (!ok) {
        onFailure({ returnValue: false, errorText: "El servicio local de Jixen no responde", errorCode: 503 });
        return;
      }

      xhr.open("POST", BUS_BASE + "/rpc/" + encodeURIComponent(m), true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.timeout = Number(opts.timeoutMs) || 35000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || cancelled) return;
        if (xhr.status >= 200 && xhr.status < 300) {
          var data;
          try {
            data = JSON.parse(xhr.responseText || "{}");
          } catch (_e) {
            data = { returnValue: true };
          }
          if (data && data.returnValue === false) {
            onFailure(data);
          } else {
            onSuccess(data);
          }
        } else {
          serviceReady = false;
          onFailure({ returnValue: false, errorText: "HTTP " + xhr.status, errorCode: xhr.status || 500 });
        }
      };
      xhr.onerror = function () {
        if (cancelled) return;
        serviceReady = false;
        onFailure({ returnValue: false, errorText: "Network error reaching local service", errorCode: 502 });
      };
      xhr.ontimeout = function () {
        if (cancelled) return;
        onFailure({ returnValue: false, errorText: "Local service timeout", errorCode: 504 });
      };
      xhr.send(JSON.stringify(payload));
    });

    return {
      cancel: function () {
        cancelled = true;
        try { xhr.abort(); } catch (_e) {}
      }
    };
  }

  window.JixenBridge = {
    request: request,
    ensureService: ensureService,
    getDeviceInfo: getDeviceInfo,
    exitApp: exitApp,
    registerRemoteKeys: registerRemoteKeys
  };

  // Remote Back / Exit keys
  window.addEventListener("keydown", function (e) {
    var k = e.keyCode;
    if (k === 10182) {
      e.preventDefault();
      e.stopPropagation();
      exitApp();
      return;
    }
    if (k === 10009) {
      try {
        Object.defineProperty(e, "keyCode", { get: function () { return 461; } });
      } catch (err) {
        logDiag("bridge.keyMap", err);
      }
    }
  }, true);

  // Silent hourly & resume catalog refresh when not actively playing
  var lastRefreshAt = Date.now();
  function shouldSilentRefresh() {
    var jx = window.__jixen;
    if (!jx || !jx.state) return false;
    var scr = jx.state.screen;
    return scr !== "player" && scr !== "welcome";
  }
  function triggerSilentRefresh() {
    lastRefreshAt = Date.now();
    if (!shouldSilentRefresh()) return;
    var jx = window.__jixen;
    if (!jx) return;
    try {
      if (typeof jx.service === "function") {
        jx.service("refreshConfig", {}, function () {
          try { if (typeof jx.refreshPortal === "function") jx.refreshPortal(); } catch (e) { logDiag("bridge.refreshPortal", e); }
        });
        return;
      }
    } catch (e) { logDiag("bridge.refreshConfig", e); }
    try { if (typeof jx.refreshPortal === "function") jx.refreshPortal(); } catch (e) { logDiag("bridge.refreshPortal", e); }
  }
  setInterval(triggerSilentRefresh, 3600000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - lastRefreshAt > 1800000) {
      triggerSilentRefresh();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      registerRemoteKeys();
      ensureService(function () {});
    });
  } else {
    registerRemoteKeys();
    ensureService(function () {});
  }
})();
