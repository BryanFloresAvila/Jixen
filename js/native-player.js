(function () {
  "use strict";

  var ENGINE_KEY = "jixen_video_engine";
  var active = false;
  var paused = false;
  var currentUrl = "";
  var currentMode = "vod";
  var currentDurSec = 0;
  var currentPosSec = 0;
  var prepareTimer = null;
  var tickTimer = null;
  var seq = 0;
  var cbRef = null;
  var cachedRect = null;
  var androidSessionSeq = 0;
  var androidSettled = false;

  function logDiag(src, err) {
    try {
      if (window.JixenDiag && window.JixenDiag.log) window.JixenDiag.log(src, err);
    } catch (_e) {}
  }

  function getAvplay() {
    try {
      return window.webapis && window.webapis.avplay ? window.webapis.avplay : null;
    } catch (e) {
      return null;
    }
  }

  function getAndroidPlayer() {
    try {
      return window.JixenAndroidPlayer && typeof window.JixenAndroidPlayer.play === "function" ? window.JixenAndroidPlayer : null;
    } catch (e) {
      return null;
    }
  }

  function hasObjectEl() {
    return !!document.getElementById("av-player");
  }

  function isSupported() {
    return !!((getAvplay() && hasObjectEl()) || getAndroidPlayer());
  }

  function getMode() {
    try {
      var v = localStorage.getItem(ENGINE_KEY);
      if (v === "html5" || v === "avplay") return v;
    } catch (e) {}
    return getAndroidPlayer() ? "avplay" : "html5";
  }

  function setMode(mode) {
    var val = mode === "html5" ? "html5" : "avplay";
    try {
      localStorage.setItem(ENGINE_KEY, val);
    } catch (e) { logDiag("avplay.setMode", e); }
    if (val === "html5" && active) stop();
    return val;
  }

  function isEnabled() {
    return isSupported() && getMode() === "avplay";
  }

  function resolveDisplayRect() {
    if (cachedRect) return cachedRect;
    var w = 1920;
    var h = 1080;
    try {
      if (window.tizen && tizen.systeminfo) {
        tizen.systeminfo.getPropertyValue("DISPLAY", function (d) {
          if (d && d.resolutionWidth > 0 && d.resolutionHeight > 0) {
            cachedRect = { w: d.resolutionWidth, h: d.resolutionHeight };
          }
        });
      }
    } catch (e) {}
    try {
      var sw = window.screen && window.screen.width ? Number(window.screen.width) : 0;
      var sh = window.screen && window.screen.height ? Number(window.screen.height) : 0;
      if (sw >= 1280 && sh >= 720) {
        w = sw;
        h = sh;
      }
    } catch (e) {}
    return cachedRect || { w: w, h: h };
  }

  function clearTimers() {
    if (prepareTimer) {
      clearTimeout(prepareTimer);
      prepareTimer = null;
    }
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function setHtmlPlane(on) {
    try {
      document.documentElement.classList.toggle("is-native-player-active", !!on);
    } catch (e) {}
  }

  function safeClose() {
    var ap = getAndroidPlayer();
    if (ap) {
      try { ap.stop(); } catch (e) {}
    }
    var av = getAvplay();
    if (!av) return;
    try { av.stop(); } catch (e) {}
    try { av.close(); } catch (e) {}
  }

  function stop() {
    seq++;
    androidSessionSeq = 0;
    androidSettled = false;
    clearTimers();
    active = false;
    paused = false;
    currentUrl = "";
    currentPosSec = 0;
    currentDurSec = 0;
    cbRef = null;
    setHtmlPlane(false);
    safeClose();
  }

  window.__jixenAndroidPlayerEvent = function (type, arg1, arg2) {
    if (!androidSessionSeq || androidSessionSeq !== seq) return;
    var mySeq = androidSessionSeq;
    var ev = String(type || "");
    if (ev === "buffering") {
      if (cbRef && cbRef.onBuffering) cbRef.onBuffering(!!arg1);
      return;
    }
    if (ev === "playing") {
      androidSettled = true;
      clearTimers();
      active = true;
      paused = false;
      var dur = Number(arg1) || 0;
      if (dur > 0) currentDurSec = dur;
      if (cbRef && cbRef.onPlaying) cbRef.onPlaying(currentDurSec);
      return;
    }
    if (ev === "timeupdate") {
      var pos = Number(arg1);
      var total = Number(arg2);
      if (!isNaN(pos) && pos >= 0) currentPosSec = pos;
      if (!isNaN(total) && total > 0) currentDurSec = total;
      if (cbRef && cbRef.onTimeUpdate) cbRef.onTimeUpdate(currentPosSec, currentDurSec);
      return;
    }
    if (ev === "ended") {
      var endFn = cbRef && cbRef.onEnded;
      if (endFn) endFn();
      return;
    }
    if (ev === "error") {
      var reason = "android_player_" + String(arg1 || "");
      logDiag("androidPlayer.error", reason);
      if (!androidSettled) {
        var fb = cbRef && cbRef.onFallback;
        stop();
        if (fb) fb(reason);
      } else {
        var efn = cbRef && cbRef.onError;
        stop();
        if (efn && seq === mySeq + 1) efn(arg1);
      }
    }
  };

  function startTicker(mySeq) {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (!active || seq !== mySeq) return;
      var av = getAvplay();
      if (!av) return;
      try {
        var ms = Number(av.getCurrentTime()) || 0;
        var durMs = Number(av.getDuration()) || 0;
        if (ms >= 0) currentPosSec = ms / 1000;
        if (durMs > 0) currentDurSec = durMs / 1000;
        if (cbRef && cbRef.onTimeUpdate) {
          cbRef.onTimeUpdate(currentPosSec, currentDurSec);
        }
      } catch (e) { logDiag("avplay.timeUpdate", e); }
    }, 300);
  }

  function play(url, opts) {
    if (!url || !(isEnabled() || (opts && opts.forceAvplay && isSupported()))) return false;
    var ap = getAndroidPlayer();
    if (ap) {
      stop();
      var aSeq = ++seq;
      opts = opts || {};
      cbRef = opts;
      currentUrl = String(url);
      currentMode = opts.mode || "vod";
      currentPosSec = 0;
      currentDurSec = 0;
      paused = false;
      androidSessionSeq = aSeq;
      androidSettled = false;

      setHtmlPlane(true);

      var aTimeoutMs = currentMode === "vod" ? 12000 : 8000;
      prepareTimer = setTimeout(function () {
        if (!androidSettled && seq === aSeq) {
          var fb = cbRef && cbRef.onFallback;
          stop();
          if (fb) fb("android_prepare_timeout");
        }
      }, aTimeoutMs);

      try {
        ap.play(currentUrl, currentMode, Math.floor(Number(opts.startSec) || 0));
        return true;
      } catch (e) {
        logDiag("androidPlayer.play", e);
        var fbErr = cbRef && cbRef.onFallback;
        stop();
        if (fbErr) fbErr("android_play_throw");
        return false;
      }
    }

    var av = getAvplay();
    if (!av) return false;

    stop();
    var mySeq = ++seq;
    opts = opts || {};
    cbRef = opts;
    currentUrl = String(url);
    currentMode = opts.mode || "vod";
    currentPosSec = 0;
    currentDurSec = 0;
    paused = false;

    // Critical on Smart TV: <object type="application/avplayer"> must be display:block
    // and laid out BEFORE avplay.open() / prepareAsync(), otherwise prepareAsync stalls.
    setHtmlPlane(true);

    try {
      av.open(currentUrl);
    } catch (e) {
      console.warn("[avplay] open error:", e && e.message);
      stop();
      if (opts.onFallback) opts.onFallback("open_error");
      return false;
    }

    try {
      var rect = resolveDisplayRect();
      av.setDisplayRect(0, 0, rect.w, rect.h);
      av.setDisplayMethod("PLAYER_DISPLAY_MODE_LETTER_BOX");
    } catch (e) {
      console.warn("[avplay] setDisplayRect note:", e && e.message);
    }

    var settled = false;
    function fallbackNow(reason) {
      if (seq !== mySeq || settled) return;
      settled = true;
      var fn = cbRef && cbRef.onFallback;
      stop();
      if (fn) fn(reason);
    }

    try {
      av.setListener({
        onbufferingstart: function () {
          if (seq !== mySeq) return;
          if (cbRef && cbRef.onBuffering) cbRef.onBuffering(true);
        },
        onbufferingprogress: function () {},
        onbufferingcomplete: function () {
          if (seq !== mySeq) return;
          if (cbRef && cbRef.onBuffering) cbRef.onBuffering(false);
        },
        oncurrentplaytime: function (ms) {
          if (seq !== mySeq) return;
          currentPosSec = (Number(ms) || 0) / 1000;
        },
        onstreamcompleted: function () {
          if (seq !== mySeq) return;
          var fn = cbRef && cbRef.onEnded;
          if (fn) fn();
        },
        onevent: function () {},
        onerror: function (err) {
          if (seq !== mySeq) return;
          console.warn("[avplay] runtime error:", err);
          if (!settled) {
            fallbackNow("avplay_error_" + String(err || ""));
          } else {
            var efn = cbRef && cbRef.onError;
            stop();
            if (efn) efn(err);
          }
        },
        onsubtitlechange: function () {},
        ondrmevent: function () {}
      });
    } catch (e) {
      console.warn("[avplay] setListener error:", e && e.message);
      fallbackNow("listener_error");
      return false;
    }

    var prepareTimeoutMs = currentMode === "vod" ? 10000 : 4500;
    prepareTimer = setTimeout(function () {
      if (!settled && seq === mySeq) {
        console.warn("[avplay] prepareAsync timeout (" + (prepareTimeoutMs / 1000) + "s) -> falling back to HTML5");
        fallbackNow("prepare_timeout");
      }
    }, prepareTimeoutMs);

    try {
      av.prepareAsync(
        function () {
          if (seq !== mySeq || settled) return;
          settled = true;
          clearTimers();
          active = true;

          try {
            var durMs = Number(av.getDuration()) || 0;
            if (durMs > 0) currentDurSec = durMs / 1000;
          } catch (e) { logDiag("avplay.getDuration", e); }

          if (currentMode === "vod" && opts.startSec && opts.startSec > 3) {
            try {
              av.seekTo(Math.floor(opts.startSec * 1000));
              currentPosSec = Math.floor(opts.startSec);
            } catch (e) { logDiag("avplay.seekTo", e); }
          }

          try {
            av.play();
            paused = false;
            startTicker(mySeq);
            if (cbRef && cbRef.onPlaying) cbRef.onPlaying(currentDurSec);
          } catch (e) {
            console.warn("[avplay] play() failed:", e && e.message);
            var fn = cbRef && cbRef.onFallback;
            stop();
            if (fn) fn("play_error");
          }
        },
        function (err) {
          console.warn("[avplay] prepareAsync error:", err);
          fallbackNow("prepare_error");
        }
      );
      return true;
    } catch (e) {
      console.warn("[avplay] prepareAsync throw:", e && e.message);
      fallbackNow("prepare_throw");
      return false;
    }
  }

  function pause() {
    var ap = getAndroidPlayer();
    if (androidSessionSeq && ap) {
      if (!active) return false;
      try {
        ap.pause();
        paused = true;
        return true;
      } catch (e) { return false; }
    }
    var av = getAvplay();
    if (!active || !av) return false;
    try {
      av.pause();
      paused = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  function resume() {
    var ap = getAndroidPlayer();
    if (androidSessionSeq && ap) {
      if (!active) return false;
      try {
        ap.resume();
        paused = false;
        return true;
      } catch (e) { return false; }
    }
    var av = getAvplay();
    if (!active || !av) return false;
    try {
      av.play();
      paused = false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function togglePause() {
    return paused ? resume() : pause();
  }

  function seekTo(sec) {
    var target = Math.max(0, Math.floor(Number(sec) || 0));
    if (currentDurSec > 0 && target > currentDurSec - 2) {
      target = Math.max(0, Math.floor(currentDurSec - 2));
    }
    var ap = getAndroidPlayer();
    if (androidSessionSeq && ap) {
      if (!active) return false;
      try {
        ap.seekTo(target);
        currentPosSec = target;
        if (cbRef && cbRef.onTimeUpdate) cbRef.onTimeUpdate(currentPosSec, currentDurSec);
        return true;
      } catch (e) { return false; }
    }
    var av = getAvplay();
    if (!active || !av) return false;
    try {
      av.seekTo(target * 1000);
      currentPosSec = target;
      if (cbRef && cbRef.onTimeUpdate) cbRef.onTimeUpdate(currentPosSec, currentDurSec);
      return true;
    } catch (e) {
      return false;
    }
  }

  function seekBy(deltaSec) {
    return seekTo(currentPosSec + (Number(deltaSec) || 0));
  }

  function setAspect(mode) {
    var ap = getAndroidPlayer();
    if (androidSessionSeq && ap) {
      if (!active) return false;
      try {
        ap.setAspect(String(mode || "normal"));
        return true;
      } catch (e) { return false; }
    }
    var av = getAvplay();
    if (!active || !av) return false;
    try {
      var m =
        mode === "full" || mode === "16:9"
          ? "PLAYER_DISPLAY_MODE_FULL_SCREEN"
          : mode === "4:3"
            ? "PLAYER_DISPLAY_MODE_DST_ROI"
            : "PLAYER_DISPLAY_MODE_LETTER_BOX";
      av.setDisplayMethod(m);
      return true;
    } catch (e) {
      return false;
    }
  }

  window.addEventListener("pagehide", stop);
  window.addEventListener("unload", stop);

  window.JixenNativePlayer = {
    isSupported: isSupported,
    isEnabled: isEnabled,
    getMode: getMode,
    setMode: setMode,
    isActive: function () { return active; },
    isPaused: function () { return paused; },
    getCurrentTime: function () { return currentPosSec; },
    getDuration: function () { return currentDurSec; },
    getState: function () {
      var ap = getAndroidPlayer();
      if (androidSessionSeq && ap) {
        try { return String(ap.getState() || "NONE"); } catch (e) { return "NONE"; }
      }
      var av = getAvplay();
      try { return av ? av.getState() : "NONE"; } catch (e) { return "NONE"; }
    },
    play: play,
    pause: pause,
    resume: resume,
    togglePause: togglePause,
    seekTo: seekTo,
    seekBy: seekBy,
    setAspect: setAspect,
    stop: stop
  };
  try { resolveDisplayRect(); } catch (e) {}
})();
