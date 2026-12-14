(function () {
  "use strict";

  function isSupported() {
    return !!(window.Hls && typeof window.Hls.isSupported === "function" && window.Hls.isSupported());
  }

  function isHlsUrl(url) {
    if (typeof url !== "string" || !url) return false;
    return /\.m3u8(\?|#|$)/i.test(url) || url.indexOf("/stream.m3u8") !== -1;
  }

  function detach(videoEl) {
    if (!videoEl) return;
    var hls = videoEl.__xuperHls;
    videoEl.__xuperHls = null;
    videoEl.__xuperHlsUrl = "";
    if (hls) {
      try { hls.destroy(); } catch (e) {}
    }
  }

  function attach(videoEl, url, opts) {
    if (!videoEl || !url || !isSupported()) return false;
    opts = opts || {};
    detach(videoEl);

    var HlsCtor = window.Hls;
    var hls = new HlsCtor({
      enableWorker: false,
      lowLatencyMode: false,
      maxBufferLength: 15,
      maxMaxBufferLength: 30,
      backBufferLength: 10,
      startFragPrefetch: true,
      manifestLoadingTimeOut: 12000,
      fragLoadingTimeOut: 15000
    });

    var netRetries = 0;
    var mediaRecovered = false;

    videoEl.__xuperHls = hls;
    videoEl.__xuperHlsUrl = url;

    hls.on(HlsCtor.Events.MANIFEST_PARSED, function () {
      if (videoEl.__xuperHls !== hls) return;
      try {
        var p = videoEl.play();
        if (p && typeof p.catch === "function") p.catch(function () {});
      } catch (e) {}
    });

    hls.on(HlsCtor.Events.ERROR, function (_ev, data) {
      if (videoEl.__xuperHls !== hls || !data || !data.fatal) return;
      if (data.type === HlsCtor.ErrorTypes.NETWORK_ERROR && netRetries < 2) {
        netRetries++;
        try { hls.startLoad(); } catch (e) {}
        return;
      }
      if (data.type === HlsCtor.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
        mediaRecovered = true;
        try { hls.recoverMediaError(); } catch (e) {}
        return;
      }
      detach(videoEl);
      if (typeof opts.onError === "function") {
        try { opts.onError(data); } catch (e) {}
      }
    });

    try {
      hls.loadSource(url);
      hls.attachMedia(videoEl);
      return true;
    } catch (e) {
      detach(videoEl);
      return false;
    }
  }

  window.XuperHLS = {
    isSupported: isSupported,
    isHlsUrl: isHlsUrl,
    attach: attach,
    detach: detach
  };
})();
