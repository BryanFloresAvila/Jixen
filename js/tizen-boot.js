(function () {
  "use strict";

  // Minimal fallback for older Tizen 3.0 Chromium 47 engines
  if (!Array.prototype.includes) {
    Array.prototype.includes = function (search, start) {
      var len = this.length >>> 0;
      if (len === 0) return false;
      var i = Math.max((start | 0) >= 0 ? start | 0 : len + (start | 0), 0);
      while (i < len) {
        if (this[i] === search || (this[i] !== this[i] && search !== search)) return true;
        i++;
      }
      return false;
    };
  }

  // Lightweight diagnostic error ring buffer (max 50 entries)
  var DIAG_MAX = 50;
  var diagEntries = [];

  function diagLog(source, err) {
    try {
      var msg = "";
      if (err && typeof err === "object") {
        msg = err.message || err.reason || err.errorText || String(err);
      } else {
        msg = String(err == null ? "" : err);
      }
      diagEntries.push({
        t: Date.now(),
        src: String(source || "app"),
        msg: msg.slice(0, 300)
      });
      if (diagEntries.length > DIAG_MAX) {
        diagEntries.splice(0, diagEntries.length - DIAG_MAX);
      }
    } catch (_e) {}
  }

  window.XuperDiag = {
    max: DIAG_MAX,
    log: diagLog,
    get: function () {
      return diagEntries.slice();
    },
    clear: function () {
      diagEntries.length = 0;
    }
  };

  if (typeof window.addEventListener === "function") {
    window.addEventListener("error", function (ev) {
      diagLog("window.error", (ev && (ev.error || ev.message)) || "unknown error");
    });
    window.addEventListener("unhandledrejection", function (ev) {
      diagLog("unhandledrejection", (ev && ev.reason) || "unknown rejection");
    });
  }

  // Tizen compatibility bridge (PalmSystem shim)
  if (!window.PalmSystem) {
    var model = "Samsung Tizen TV";
    var ver = "9.0";
    var tz = "America/Lima";
    try {
      if (window.webapis && webapis.productinfo && typeof webapis.productinfo.getModel === "function") {
        model = webapis.productinfo.getModel() || model;
      }
    } catch (e) {
      diagLog("tizen-boot.model", e);
    }
    try {
      if (window.tizen && tizen.systeminfo && typeof tizen.systeminfo.getCapability === "function") {
        ver = String(tizen.systeminfo.getCapability("http://tizen.org/feature/platform.version") || ver);
      }
    } catch (e) {
      diagLog("tizen-boot.version", e);
    }
    try {
      if (window.Intl && Intl.DateTimeFormat) {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
      }
    } catch (e) {
      diagLog("tizen-boot.tz", e);
    }
    window.PalmSystem = {
      identifier: "XuperMHTV1.XuperMH 1",
      country: '{"country":"PE","smartServiceCountry":"PE"}',
      timeZone: tz,
      deviceInfo: JSON.stringify({ modelName: model, platformVersion: ver, screenWidth: 1920, screenHeight: 1080 }),
      isKeyboardVisible: false,
      platformBack: function () {
        try {
          if (window.tizen && tizen.application) tizen.application.getCurrentApplication().exit();
        } catch (e) {
          diagLog("tizen-boot.back", e);
        }
      }
    };
  }
})();
