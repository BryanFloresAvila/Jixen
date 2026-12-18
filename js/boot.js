(function () {
  "use strict";

  // Minimal fallback for older Smart TV engines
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

  window.JixenDiag = {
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

  // Generic device info object
  if (!window.JixenDevice) {
    var model = "Smart TV";
    var ver = "1.0";
    var tz = "America/Lima";
    try {
      var pi = window.webapis && window.webapis.productinfo;
      if (pi && typeof pi.getModel === "function") {
        model = pi.getModel() || model;
      }
    } catch (e) {
      diagLog("boot.model", e);
    }
    try {
      var si = window.tizen && window.tizen.systeminfo;
      if (si && typeof si.getCapability === "function") {
        ver = String(si.getCapability("http://tizen.org/feature/platform.version") || ver);
      }
    } catch (e) {
      diagLog("boot.version", e);
    }
    try {
      if (window.Intl && Intl.DateTimeFormat) {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
      }
    } catch (e) {
      diagLog("boot.tz", e);
    }
    window.JixenDevice = {
      identifier: "JixenTV001.Jixen 1",
      modelName: model,
      platformVersion: ver,
      timeZone: tz,
      screenWidth: 1920,
      screenHeight: 1080,
      country: '{"country":"PE","smartServiceCountry":"PE"}',
      deviceInfo: JSON.stringify({ modelName: model, platformVersion: ver, screenWidth: 1920, screenHeight: 1080 }),
      exit: function () {
        try {
          if (window.tizen && window.tizen.application) {
            window.tizen.application.getCurrentApplication().exit();
          }
        } catch (e) {
          diagLog("boot.exit", e);
        }
      }
    };
  }
})();
