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

  // Generic device info object (auto-detects host runtime APIs when present)
  if (!window.JixenDevice) {
    var model = "Smart TV";
    var ver = "1.0";
    var tz = "America/Lima";
    var screenWidth = 1920;
    var screenHeight = 1080;
    var isTv = false;
    var hostPalm = window.PalmSystem || window.webOSSystem || null;
    var hostAndroid = window.JixenAndroid || null;
    var country = '{"country":"PE","smartServiceCountry":"PE"}';
    try {
      if (hostAndroid && typeof hostAndroid.getDeviceInfoJson === "function") {
        var adi = JSON.parse(hostAndroid.getDeviceInfoJson() || "{}");
        if (adi && adi.modelName) model = String(adi.modelName);
        if (adi && adi.platformVersion) ver = String(adi.platformVersion);
        if (adi && adi.screenWidth > 0) screenWidth = Number(adi.screenWidth);
        if (adi && adi.screenHeight > 0) screenHeight = Number(adi.screenHeight);
        if (adi && typeof adi.isTv === "boolean") isTv = adi.isTv;
      }
    } catch (e) {
      diagLog("boot.androidInfo", e);
    }
    try {
      if (hostPalm && hostPalm.deviceInfo) {
        var hdi = typeof hostPalm.deviceInfo === "string" ? JSON.parse(hostPalm.deviceInfo) : hostPalm.deviceInfo;
        if (hdi && hdi.modelName) model = String(hdi.modelName);
        if (hdi && (hdi.platformVersion || hdi.sdkVersion)) ver = String(hdi.platformVersion || hdi.sdkVersion);
      }
      if (hostPalm && hostPalm.timeZone) tz = String(hostPalm.timeZone);
      if (hostPalm && hostPalm.country) country = String(hostPalm.country);
    } catch (e) {
      diagLog("boot.hostInfo", e);
    }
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
      screenWidth: screenWidth,
      screenHeight: screenHeight,
      country: country,
      isAndroid: !!hostAndroid,
      isTv: isTv,
      isNativeMediaHost: !!hostPalm,
      deviceInfo: JSON.stringify({ modelName: model, platformVersion: ver, screenWidth: screenWidth, screenHeight: screenHeight, isAndroid: !!hostAndroid, isTv: isTv }),
      exit: function () {
        try {
          if (hostAndroid && typeof hostAndroid.exitApp === "function") {
            hostAndroid.exitApp();
            return;
          }
          if (hostPalm && typeof hostPalm.platformBack === "function") {
            hostPalm.platformBack();
            return;
          }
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
