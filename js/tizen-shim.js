(function () {
  "use strict";

  var SHIM_BASE = "http://127.0.0.1:18550";
  var SERVICE_ID = "XuperMHTV1.Service";
  var serviceReady = false;
  var serviceLaunching = false;
  var waitQueue = [];

  function logDiag(src, err) {
    try {
      if (window.XuperDiag && window.XuperDiag.log) window.XuperDiag.log(src, err);
    } catch (_e) {}
  }

  function registerTizenKeys() {
    try {
      if (!window.tizen || !tizen.tvinputdevice) return;
      var keys = [
        "MediaPlayPause",
        "MediaPlay",
        "MediaPause",
        "MediaStop",
        "MediaFastForward",
        "MediaRewind",
        "MediaTrackNext",
        "MediaTrackPrevious",
        "ChannelUp",
        "ChannelDown",
        "ColorF0Red",
        "ColorF1Green",
        "ColorF2Yellow",
        "ColorF3Blue",
        "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"
      ];
      for (var i = 0; i < keys.length; i++) {
        try { tizen.tvinputdevice.registerKey(keys[i]); } catch (e) {}
      }
    } catch (e) {}
  }

  function triggerServiceStart(doneCb) {
    function fallbackLaunch() {
      try {
        if (window.tizen && tizen.application) {
          tizen.application.launch(SERVICE_ID, doneCb, doneCb);
          return;
        }
      } catch (e3) { logDiag("tizen-shim.launch", e3); }
      doneCb();
    }

    function fallbackAppControl() {
      try {
        if (window.tizen && tizen.application) {
          tizen.application.launchAppControl(
            new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/service"),
            SERVICE_ID,
            doneCb,
            fallbackLaunch
          );
          return;
        }
      } catch (e2) { logDiag("tizen-shim.appControl", e2); }
      fallbackLaunch();
    }

    if (typeof window.__tizenWrtService === "function") {
      try {
        Promise.resolve(new window.__tizenWrtService(SERVICE_ID).start()).then(doneCb, fallbackAppControl);
        return;
      } catch (e1) { logDiag("tizen-shim.wrtService", e1); }
    }
    fallbackAppControl();
  }

  function launchTizenService() {
    if (serviceReady || serviceLaunching) return;
    serviceLaunching = true;

    // Start polling /health immediately so an already-running service resolves in milliseconds,
    // and never block polling on a slow/hanging wrt:service.start() Promise.
    pollHealth(0);

    if (typeof window.__tizenWrtService !== "function" && document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        if (!serviceReady) triggerServiceStart(function () {});
      }, { once: true });
      return;
    }
    triggerServiceStart(function () {});
  }

  function flushQueue() {
    var q = waitQueue.splice(0, waitQueue.length);
    for (var i = 0; i < q.length; i++) q[i]();
  }

  function pollHealth(attempt) {
    fetch(SHIM_BASE + "/health")
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) {
          serviceReady = true;
          serviceLaunching = false;
          flushQueue();
        } else {
          retryHealth(attempt);
        }
      })
      .catch(function () { retryHealth(attempt); });
  }

  function retryHealth(attempt) {
    if (attempt === 10 || attempt === 33) {
      triggerServiceStart(function () {});
    }
    if (attempt < 120) {
      setTimeout(function () { pollHealth(attempt + 1); }, 300);
    } else {
      serviceLaunching = false;
      flushQueue();
    }
  }

  function whenServiceReady(cb) {
    if (serviceReady) return cb();
    waitQueue.push(cb);
    launchTizenService();
  }

  function invokeServiceMethod(method, params, opts) {
    function done(res) {
      if (res && res.returnValue === false) {
        if (typeof opts.onFailure === "function") opts.onFailure(res);
      } else {
        if (typeof opts.onSuccess === "function") opts.onSuccess(res);
      }
      if (typeof opts.onComplete === "function") opts.onComplete(res);
    }

    if (method === "updateCheck" || method === "checkUpdate") {
      return setTimeout(function () {
        done({ returnValue: true, updateAvailable: false, disabledOnTizen: true });
      }, 10);
    }

    function sendRequest(retried) {
      whenServiceReady(function () {
        fetch(SHIM_BASE + "/luna/" + encodeURIComponent(method), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params || {})
        })
          .then(function (r) { return r.json(); })
          .then(done)
          .catch(function (err) {
            if (!retried) {
              serviceReady = false;
              launchTizenService();
              return sendRequest(true);
            }
            var failObj = { returnValue: false, errorText: (err && err.message) || "Service error" };
            if (typeof opts.onFailure === "function") opts.onFailure(failObj);
            if (typeof opts.onComplete === "function") opts.onComplete(failObj);
          });
      });
    }

    sendRequest(false);
  }

  function handleLunaRequest(uri, method, params, opts) {
    opts = opts || {};
    var cleanUri = String(uri || "").replace(/^luna:\/\//, "");
    var slash = cleanUri.indexOf("/");
    var serviceName = slash >= 0 ? cleanUri.slice(0, slash) : cleanUri;
    var resolvedMethod = method || (slash >= 0 ? cleanUri.slice(slash + 1) : "");

    if (serviceName === "com.webosflux.xuptertv.fidelity.service") {
      invokeServiceMethod(resolvedMethod, params || {}, opts);
      return { cancel: function () {} };
    }

    if (serviceName === "com.palm.connectionmanager" || serviceName === "com.webos.service.connectionmanager") {
      var netRes = {
        returnValue: true,
        isInternetConnectionAvailable: true,
        wifi: { state: "connected", onInternet: "yes" },
        wired: { state: "disconnected" }
      };
      setTimeout(function () {
        if (typeof opts.onSuccess === "function") opts.onSuccess(netRes);
        if (typeof opts.onComplete === "function") opts.onComplete(netRes);
      }, 5);
      return { cancel: function () {} };
    }

    if (serviceName === "com.webos.service.tv.systemproperty") {
      var detectedModel = "Samsung Tizen TV";
      var detectedVer = "9.0";
      try {
        if (window.webapis && webapis.productinfo && typeof webapis.productinfo.getModel === "function") {
          detectedModel = webapis.productinfo.getModel() || detectedModel;
        }
      } catch (e) {}
      try {
        if (window.tizen && tizen.systeminfo && typeof tizen.systeminfo.getCapability === "function") {
          detectedVer = String(tizen.systeminfo.getCapability("http://tizen.org/feature/platform.version") || detectedVer);
        }
      } catch (e) {}
      var sysRes = {
        returnValue: true,
        modelName: detectedModel,
        firmwareVersion: "Tizen " + detectedVer,
        sdkVersion: detectedVer,
        UHD: "true"
      };
      setTimeout(function () {
        if (typeof opts.onSuccess === "function") opts.onSuccess(sysRes);
        if (typeof opts.onComplete === "function") opts.onComplete(sysRes);
      }, 5);
      return { cancel: function () {} };
    }

    var okFallback = { returnValue: true };
    setTimeout(function () {
      if (typeof opts.onSuccess === "function") opts.onSuccess(okFallback);
      if (typeof opts.onComplete === "function") opts.onComplete(okFallback);
    }, 5);
    return { cancel: function () {} };
  }

  function patchWebOSBridge() {
    function TizenPalmServiceBridge() {
      this._cancelled = false;
      this.onservicecallback = null;
    }
    TizenPalmServiceBridge.prototype.call = function (uri, payloadJson) {
      var self = this;
      var params = {};
      if (payloadJson) {
        try { params = JSON.parse(payloadJson); } catch (e) { params = {}; }
      }
      handleLunaRequest(uri, "", params, {
        onSuccess: function (res) {
          if (!self._cancelled && typeof self.onservicecallback === "function") {
            self.onservicecallback(JSON.stringify(res || { returnValue: true }));
          }
        },
        onFailure: function (res) {
          if (!self._cancelled && typeof self.onservicecallback === "function") {
            self.onservicecallback(JSON.stringify(res || { returnValue: false }));
          }
        }
      });
    };
    TizenPalmServiceBridge.prototype.cancel = function () {
      this._cancelled = true;
    };
    window.PalmServiceBridge = TizenPalmServiceBridge;

    if (!window.webOS) window.webOS = {};
    if (window.webOS.service && typeof window.webOS.service === "object") {
      try {
        window.webOS.service.request = function (uri, opts) {
          opts = opts || {};
          return handleLunaRequest(uri, opts.method || "", opts.parameters || {}, opts);
        };
      } catch (e) {}
    }
  }

  // Translate Samsung remote keys (Return 10009 -> webOS Back 461, Exit 10182 -> exit app)
  window.addEventListener("keydown", function (e) {
    if (e.__tizenMapped) return;
    var k = e.keyCode || e.which;
    if (k === 10182) {
      e.preventDefault();
      e.stopPropagation();
      try { tizen.application.getCurrentApplication().exit(); } catch (err) {}
      return;
    }
    if (k === 10009) {
      e.preventDefault();
      e.stopPropagation();
      var ev = document.createEvent("Event");
      ev.initEvent("keydown", true, true);
      ev.keyCode = 461;
      ev.which = 461;
      ev.key = "Back";
      ev.__tizenMapped = true;
      (document.activeElement || document.body || window).dispatchEvent(ev);
    }
  }, true);

  function setupAutoRefresh() {
    var AUTO_INTERVAL_MS = 3600000;
    var RESUME_STALE_MS = 1800000;
    var lastAutoAt = 0;

    function runSilentSync(forceCheck) {
      var x = window.__xuper;
      if (!x || !x.state || x.state.screen === "player" || document.hidden) return;
      var now = Date.now();
      var lastSync = (x.portal && x.portal.lastSync) || 0;
      if (forceCheck && lastSync && now - lastSync < RESUME_STALE_MS) return;
      if (now - lastAutoAt < 60000) return;
      lastAutoAt = now;
      try {
        if (typeof x.service === "function") {
          x.service("refreshConfig", {}, function () {
            try { if (typeof x.refreshPortal === "function") x.refreshPortal(); } catch (e) { logDiag("tizen-shim.refreshPortal", e); }
          });
          return;
        }
      } catch (e) { logDiag("tizen-shim.refreshConfig", e); }
      try { if (typeof x.refreshPortal === "function") x.refreshPortal(); } catch (e) { logDiag("tizen-shim.refreshPortal", e); }
    }

    setInterval(function () {
      runSilentSync(false);
    }, AUTO_INTERVAL_MS);

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) runSilentSync(true);
    });
  }

  registerTizenKeys();
  patchWebOSBridge();
  launchTizenService();
  setupAutoRefresh();
})();
