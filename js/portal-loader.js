(function () {
  "use strict";

  var waiters = null;

  function notify(err, data) {
    var q = waiters || [];
    waiters = null;
    for (var i = 0; i < q.length; i++) {
      try {
        q[i](err, data);
      } catch (e) {
        if (window.XuperDiag && window.XuperDiag.log) {
          window.XuperDiag.log("portal-loader", e);
        }
      }
    }
  }

  function load(cb) {
    cb = typeof cb === "function" ? cb : function () {};
    if (window.XUPERTV_PORTAL) {
      return cb(null, window.XUPERTV_PORTAL);
    }
    if (waiters) {
      waiters.push(cb);
      return;
    }
    waiters = [cb];

    var xhr;
    try {
      xhr = new XMLHttpRequest();
      xhr.open("GET", "data/portal.json", true);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var ok = xhr.status === 200 || (xhr.status === 0 && !!xhr.responseText);
        if (!ok) {
          return notify(new Error("portal.json HTTP " + xhr.status), null);
        }
        try {
          var parsed = JSON.parse(xhr.responseText);
          window.XUPERTV_PORTAL = parsed;
          notify(null, parsed);
        } catch (err) {
          if (window.XuperDiag && window.XuperDiag.log) {
            window.XuperDiag.log("portal-loader", err);
          }
          notify(err, null);
        }
      };
      xhr.onerror = function () {
        notify(new Error("portal.json network error"), null);
      };
      xhr.send(null);
    } catch (err) {
      if (window.XuperDiag && window.XuperDiag.log) {
        window.XuperDiag.log("portal-loader", err);
      }
      notify(err, null);
    }
  }

  window.XuperPortalLoader = { load: load };
})();
