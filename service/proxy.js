"use strict";
var http = require("http"), https = require("https"), crypto = require("crypto"), urlmod = require("./url-compat"), errorRing = function() { try { return require("./error-ring") } catch (_e) { return null } }(), tsIndexer = require("./ts-indexer"), dnsx = require("./dnsx"), upstream = require("./upstream"), MAX_TOKENS = 6, tokens = {}, order = [], subtitleTokens = {}, subtitleOrder = [], MAX_SUBTITLES = 12, server = null, port = 0, httpAgent = new http.Agent({
  keepAlive: !0, maxSockets: 4, keepAliveMsecs: 15e3
}), httpsAgent = new https.Agent({
  keepAlive: !0, maxSockets: 4, keepAliveMsecs: 15e3, rejectUnauthorized: !1
}), activeToken = null, activeUpstreams = [], TS_PACKET_BYTES = 188, HLS_SEGMENT_SECONDS = 10, stats = {
  reqs: 0, errors: 0, timeouts: 0, badStatus: 0, lastError: "", lastStatus: 0, lastAt: 0, hls: [], seg: []
};
function destroyConnection(e) {
  if (e) {
    if (e.up) {
      try {
        e.up.unpipe()
      } catch (e) {}
      try {
        "function" == typeof e.up.destroy && e.up.destroy()
      } catch (e) {}
      try {
        e.up.socket && e.up.socket.destroy()
      } catch (e) {}
      e.up = null
    }
    try {
      e.upstream && e.upstream.abort()
    } catch (e) {}
    try {
      e.upstream && e.upstream.socket && e.upstream.socket.destroy()
    } catch (e) {}
    try {
      e.res && !e.res.finished && e.res.destroy()
    } catch (e) {}
    e.upstream = null, e.res = null, e.req = null
  }
}
function killActiveStreams() {
  for (;activeUpstreams.length > 0; )destroyConnection(activeUpstreams.shift())
}
function remember(e, t) {
  for (tokens[e] = t, order.push(e);order.length > MAX_TOKENS; ) {
    var r = order.shift();
    r && delete tokens[r]
  }
}
function isCacheFlyIp(e) {
  return!!e && (/^66\.225\./.test(e) || /^205\.234\./.test(e) || /^167\.99\./.test(e))
}
function resolveHostIp(e, t) {
  if (!e)return t("");
  if (e.resolvedIp && dnsx.isIpv4(e.resolvedIp))return t(e.resolvedIp);
  var r = urlmod.parse(e.url || "").hostname;
  if (!r || dnsx.isIpv4(r))return e.resolvedIp = r || "", t(e.resolvedIp);
  var n = dnsx.cached(r);
  if (n && n.ips && n.ips.length)return e.resolvedIp = dnsx.dial(r, n.ips), t(e.resolvedIp);
  dnsx.resolve(r, function(n, s) {
    !n && s && s.ips && s.ips.length ? e.resolvedIp = dnsx.dial(r, s.ips): e.resolvedIp = r, t(e.resolvedIp)
  })
}
function normalizeBackups(e) {
  var t = [];
  if (!Array.isArray(e))return t;
  for (var r = 0;r < e.length;r++) {
    var n = e[r];
    n && ("string" == typeof n ? t.push({
      url: n, headers: null
    }): n.url && t.push({
      url: n.url, headers: n.headers || null
    }))
  }
  return t
}
function add(e, t, r, n, s, o, a) {
  var i = crypto.randomBytes(12).toString("hex"), l = {
    url: e, backupUrls: normalizeBackups(s), backupIndex: 0, headers: t || {}, duration: Number(r) || 0, contentLength: 0, lengthWaiters: null, resolvedIp: n || "", isLive: !!o, is247: !!a, manifestCount: 0, at: Date.now()
  };
  remember(i, l);
  var c = urlmod.parse(e || "");
  if (c.hostname && !dnsx.isIpv4(c.hostname) && !l.resolvedIp) {
    var u = dnsx.cached(c.hostname);
    u && u.ips && u.ips.length && (l.resolvedIp = dnsx.dial(c.hostname, u.ips)), dnsx.resolve(c.hostname, function(e, t) {
      !e && t && t.ips && t.ips.length && (l.resolvedIp = dnsx.dial(c.hostname, t.ips))
    })
  }
  return i
}
function addSubtitle(e) {
  var t = crypto.randomBytes(12).toString("hex");
  for (subtitleTokens[t] = {
    url: e, at: Date.now()
  }, subtitleOrder.push(t);subtitleOrder.length > MAX_SUBTITLES; ) {
    var r = subtitleOrder.shift();
    r && delete subtitleTokens[r]
  }
  return baseUrl()+"/sub/"+t+".srt"
}
function sendSubtitle(e, t, r) {
  resolveHostIp(r, function(e) {
    var n = urlmod.parse(r.url || ""), s = "https:" === n.protocol, o = n.hostname, a = e || o, i = s ? 443: 80, l = n.port || i, c = {
      hostname: a, host: a, servername: o, rejectUnauthorized: !1, port: l, path: n.path, method: "GET", headers: {
        "User-Agent": "Ranger/4.9.4-17294ac0", Accept: "*/*", Host: n.host || o+(l !== i ? ":"+l: "")
      }, agent: upstream.agentFor(s, a, l) || (s ? httpsAgent: httpAgent)
    }, u = !1, d = (s ? https: http).request(c, function(e) {
      var r = [];e.on("data", function(e) {
        r.push(e)
      }), e.on("end", function() {
        if (!u) {
          var n = Buffer.concat(r), s = e.statusCode >= 200 && e.statusCode < 300;t.writeHead(s ? 200: 502, {
            "Content-Type": "text/plain; charset=utf-8", "Content-Length": n.length, "Access-Control-Allow-Origin": "*", "Cache-Control": "private, max-age=300"
          }), t.end(n)
        }
      })
    });d.setTimeout(2e4, function() {
      try {
        d.abort()
      } catch (e) {}
    }), d.on("error", function() {
      if (!u) {
        u = !0;try {
          t.writeHead(502, {
            "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
          }), t.end("subtitle upstream error")
        } catch (e) {}
      }
    }), d.end()
  })
}
function isCacheFlyHost(e, t) {
  return!!isCacheFlyIp(t) || /swzablvpm|kyalbhxgw|m3x8o50te|qnrgmzpcw|faolmbghu/i.test(String(e || ""))
}
function imageError(e, t, r) {
  try {
    e.writeHead(t, {
      "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"
    }), e.end(r || "image error")
  } catch (e) {}
}
function isPrivateHostOrIp(h) {
  if (!h)return!0;
  var s = String(h).trim().toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
  if (!s || "localhost" === s || /\.(local|internal|localhost)$/.test(s))return!0;
  if (s.indexOf(":") >= 0) {
    if ("::1" === s || "::" === s || /^f[cd][0-9a-f]{2}:/.test(s) || /^fe[89ab][0-9a-f]:/.test(s))return!0;
    var m6 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (m6)return isPrivateHostOrIp(m6[1]);
    var m6h = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
    if (m6h) {
      var hi = parseInt(m6h[1], 16), lo = parseInt(m6h[2], 16);
      return isPrivateHostOrIp(((hi >> 8) & 255)+"."+(hi & 255)+"."+((lo >> 8) & 255)+"."+(lo & 255))
    }
    return!1
  }
  var m4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (m4) {
    var a = +m4[1], b = +m4[2];
    return 0 === a || 10 === a || 127 === a || a >= 224 || (100 === a && b >= 64 && b <= 127) || (169 === a && 254 === b) || (172 === a && b >= 16 && b <= 31) || (192 === a && 168 === b)
  }
  return!1
}
function serveImage(e, t, r, n) {
  var s = fromBase64Url(r || "");
  if (!/^https?:\/\//i.test(s))return imageError(t, 400, "url invalida");
  var pHost = "";
  try {
    pHost = urlmod.parse(s).hostname || ""
  } catch (e) {}
  if (isPrivateHostOrIp(pHost))return imageError(t, 403, "url bloqueada");
  if ((n || 0) > 2)return imageError(t, 502, "demasiadas redirecciones");
  var o = {
    url: s, headers: {
      "User-Agent": "Ranger/4.9.4-17294ac0", Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
    }, resolvedIp: ""
  };
  resolveHostIp(o, function(r) {
    if (r && isPrivateHostOrIp(r))return imageError(t, 403, "url bloqueada");var a = mediaRequest(o, "GET", {}, r), i = !1, l = (a.secure ? https: http).request(a.options, function(r) {
      var o = r.statusCode || 0;if (o >= 300 && o < 400 && r.headers.location) {
        r.resume(), i = !0;try {
          l.abort()
        } catch (e) {} var a = "";try {
          a = urlmod.resolve(s, String(r.headers.location))
        } catch (e) {} return a ? serveImage(e, t, base64Url(a), (n || 0)+1): imageError(t, 502, "redireccion invalida")
      } var c = String(r.headers["content-type"] || "").toLowerCase();if (o >= 400 || 0 !== c.indexOf("image/"))return r.resume(), i = !0, imageError(t, o >= 400 ? 502: 415, "sin imagen");var u = {
        "Content-Type": c, "Access-Control-Allow-Origin": "*", "Cache-Control": "private, max-age=86400"
      };r.headers["content-length"] && (u["Content-Length"] = r.headers["content-length"]), t.writeHead(200, u), r.pipe(t)
    });l.setTimeout(15e3, function() {
      if (!i) {
        i = !0;try {
          l.abort()
        } catch (e) {} imageError(t, 504, "timeout de imagen")
      }
    }), l.on("error", function() {
      i || (i = !0, imageError(t, 502, "fallo de red"))
    }), l.end()
  })
}
function mediaRequest(e, t, r, n) {
  var s = urlmod.parse(e.url || ""), o = s.hostname, a = n || e.resolvedIp;
  if (!a && o) {
    var i = dnsx.cached(o);
    i && i.ips && i.ips.length && (a = dnsx.dial(o, i.ips), e.resolvedIp = a)
  }
  a || (a = o);
  var l = "https:" === s.protocol, c = !(!e._maskSni || !isCacheFlyHost(o, a));
  c && (l = !0);
  var u, d = {};
  for (u in e.headers)Object.prototype.hasOwnProperty.call(e.headers, u) && (d[u] = e.headers[u]);
  for (u in r || {})Object.prototype.hasOwnProperty.call(r, u) && (d[u] = r[u]);
  var p = l ? 443: 80, h = c && "80" === s.port ? 443: s.port || p;
  d.Host = s.host || o+(h !== p ? ":"+h: "");
  var f = upstream.agentFor(l, a, h);
  return f || (f = l ? httpsAgent: httpAgent), {
    secure: l, options: {
      hostname: a, host: a, servername: c ? "cachefly.net": o, rejectUnauthorized: !1, port: h, path: s.path, method: t, headers: d, agent: f
    }
  }
}
function sourceLength(e, t) {
  if (e.contentLength > 0)return t(null, e.contentLength);
  e.lengthWaiters ? e.lengthWaiters.push(t): (e.lengthWaiters = [t], resolveHostIp(e, function(t) {
    var r = mediaRequest(e, "GET", {
      Range: "bytes=0-0"
    }, t), n = (r.secure ? https: http).request(r.options, function(t) {
      var r = /\/(\d+)$/.exec(String(t.headers["content-range"] || "")), n = r ? parseInt(r[1], 10): parseInt(t.headers["content-length"], 10);t.resume();var s = e.lengthWaiters || [];e.lengthWaiters = null, n > 0 && (e.contentLength = n);for (var o = 0;o < s.length;o++)s[o](n > 0 ? null: new Error("el CDN no informó el tamaño"), n)
    });n.setTimeout(15e3, function() {
      try {
        n.abort()
      } catch (e) {}
    }), n.on("error", function(t) {
      var r = e.lengthWaiters || [];e.lengthWaiters = null;for (var n = 0;n < r.length;n++)r[n](t)
    }), n.end()
  }))
}
function readRange(e, t, r, n) {
  resolveHostIp(e, function(s) {
    var o = mediaRequest(e, "GET", {
      Range: "bytes="+t+"-"+r
    }, s), a = (o.secure ? https: http).request(o.options, function(e) {
      var t = [];e.on("data", function(e) {
        t.push(e)
      }), e.on("end", function() {
        n(e.statusCode >= 200 && e.statusCode < 300 ? null: new Error("rango rechazado"), Buffer.concat(t))
      })
    });a.setTimeout(25e3, function() {
      try {
        a.abort()
      } catch (e) {}
    }), a.on("error", function(e) {
      n(e)
    }), a.end()
  })
}
function sendVirtualHls(e, t, r, n) {
  sourceLength(n, function(s, o) {
    if (s)return t.writeHead(502, {
      "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
    }), void t.end("no se pudo crear el manifiesto HLS");n.indexer || (n.indexer = tsIndexer.create(o, function(e, t, r) {
      readRange(n, e, t, r)
    }), n.indexer.start());var a = n.indexer;if (a.segments.length >= 2 || a.complete) {
      for (var m = HLS_SEGMENT_SECONDS, l = 0;l < a.segments.length;l++) {
        var g = Math.ceil(a.segments[l].duration || 0);g > m && (m = g)
      } for (var i = ["#EXTM3U", "#EXT-X-VERSION:4", "#EXT-X-PLAYLIST-TYPE:"+(a.complete ? "VOD": "EVENT"), "#EXT-X-TARGETDURATION:"+m, "#EXT-X-MEDIA-SEQUENCE:0"], l = 0;l < a.segments.length;l++) {
        var c = a.segments[l];i.push("#EXTINF:"+c.duration.toFixed(3)+","), i.push("#EXT-X-BYTERANGE:"+(c.end-c.start+1)+"@"+c.start), i.push("stream.ts")
      } a.complete && i.push("#EXT-X-ENDLIST");var u = i.join("\n")+"\n";t.writeHead(200, {
        "Content-Type": "application/vnd.apple.mpegurl", "Content-Length": Buffer.byteLength(u), "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"
      }), t.end(u)
    } else a.when(function() {
      sendVirtualHls(e, t, r, n)
    })
  })
}
function base64Url(e) {
  return Buffer.from(String(e), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}
function fromBase64Url(e) {
  for (var t = String(e).replace(/-/g, "+").replace(/_/g, "/");t.length%4; )t += "=";
  return Buffer.from(t, "base64").toString("utf8")
}
function hlsChildUrl(e, t, r) {
  return r && 0 !== r.indexOf("data:") ? baseUrl()+"/hls/"+e+"/"+base64Url(urlmod.resolve(t, r)): r
}
function noteHls(e, t, r) {
  var n, s, o, a, i, l, c, u = 0, d = "LIVE", p = 0, h = "", f = 0, g = "";
  for (i = 0;i < e.length;i++)(l = e[i] || "") && "#" !== l.charAt(0) ? u++: (0 === l.indexOf("#EXT-X-PLAYLIST-TYPE:") && (d = l.slice(22).trim()), 0 === l.indexOf("#EXT-X-ENDLIST") && (f = 1), (c = /^#EXT-X-TARGETDURATION:\s*([\d.]+)/.exec(l)) && (p = parseFloat(c[1]) || 0), 0 === l.indexOf("#EXT-X-MEDIA-SEQUENCE:") && (h = l.slice(22).trim()), 0 === l.indexOf("#EXT-X-START:") && (g = l.slice(13).trim()));
  if (n = u, s = h, r)for (o = String(r || "").split(/\r?\n/), n = 0, a = 0;a < o.length;a++)o[a] && "#" !== o[a].charAt(0) && n++, 0 === (o[a] || "").indexOf("#EXT-X-MEDIA-SEQUENCE:") && (s = o[a].slice(22).trim());
  for (stats.hls.push({
    at: Date.now(), segs: u, out: n, type: String(d || "LIVE").slice(0, 8), end: f, tgt: p, ms: String(h || "").slice(0, 14), oms: String(s || "").slice(0, 14), st: String(g || "").slice(0, 22), l247: t ? 1: 0
  });stats.hls.length > 6; )stats.hls.shift()
}
function rewriteHlsManifest(e, t, r, n, s, o) {
  for (var a = String(e || "").replace(/^\uFEFF/, "").split(/\r?\n/), i = 0;i < a.length;i++) {
    var l = a[i];
    l && ("#" !== l.charAt(0) ? a[i] = hlsChildUrl(t, r, l): -1 !== l.indexOf("URI=") && (a[i] = l.replace(/URI=("|')([^"']+)\1/g, function(e, n, s) {
      return"URI="+n+hlsChildUrl(t, r, s)+n
    })))
  }
  var c, u, d, p = !1, h = 0, f = [], g = !1;
  for (c = 0;c < a.length;c++)0 !== (u = a[c] || "").indexOf("#EXT-X-PLAYLIST-TYPE:VOD") && 0 !== u.indexOf("#EXT-X-ENDLIST") || (p = !0), -1 === u.indexOf("-STREAM-INF") && 0 !== u.indexOf("#EXT-X-MEDIA:") || (g = !0), (d = /^#EXT-X-TARGETDURATION:\s*([\d.]+)/.exec(u)) && (h = parseFloat(d[1]) || 0), 0 === u.indexOf("#EXTINF") && f.push(c);
  if (n && !p) {
    if (f.length >= 5) {
      var m, v, E = Math.ceil(10/(h || 5)), T = "", S = "";
      if (E < 1 && (E = 1), E > 3 && (E = 3), E > f.length-3 && (E = f.length-3), E > 0) {
        m = f[E], v = a.slice(0, f[0]);
        var y = 0;
        for (c = f[0];c < m;c++)0 === (u = a[c] || "").indexOf("#EXT-X-KEY:") && (T = u), 0 === u.indexOf("#EXT-X-MAP:") && (S = u), 0 === u.indexOf("#EXT-X-DISCONTINUITY") && y++;
        for (c = 0;c < v.length;c++)0 === (u = v[c] || "").indexOf("#EXT-X-MEDIA-SEQUENCE:") && (v[c] = "#EXT-X-MEDIA-SEQUENCE:"+((parseInt(u.slice(22), 10) || 0)+E)), 0 === u.indexOf("#EXT-X-DISCONTINUITY-SEQUENCE:") && (v[c] = "#EXT-X-DISCONTINUITY-SEQUENCE:"+((parseInt(u.slice(30), 10) || 0)+y));
        T && v.push(T), S && v.push(S), a = v.concat(a.slice(m))
      }
    }
    if (!p) {
      var I = -1, A = 0;
      for (c = 0;c < a.length;c++)0 === (u = a[c] || "").indexOf("#EXT-X-START:") && (I = c), 0 !== u.indexOf("#EXT-X-VERSION:") && 0 !== u.indexOf("#EXT-X-TARGETDURATION:") && 0 !== u.indexOf("#EXT-X-MEDIA-SEQUENCE:") && 0 !== u.indexOf("#EXT-X-PLAYLIST-TYPE:") || (A = c);
      I >= 0 && (a.splice(I, 1), I < A && A--), a.splice(A+1, 0, "#EXT-X-START:TIME-OFFSET=-15")
    }
  }
  if (!p && !g && o && o.isLive) {
    var C, x, b, O, w, X = [], k = -1, U = {};
    for (c = 0;c < a.length;c++)(u = a[c] || "") && "#" !== u.charAt(0) && (Object.prototype.hasOwnProperty.call(U, u) || (U[u] = 0), U[u]++, X.push(U[u] > 1 ? u+"#"+U[u]: u)), 0 === u.indexOf("#EXT-X-MEDIA-SEQUENCE:") && (k = c);
    if (X.length) {
      var H = o || {};
      for (H.hlsSeqMap || (H.hlsSeqMap = {}, H.hlsSeqNext = k >= 0 && parseInt(a[k].slice(22), 10) || 0), C = 0;C < X.length;C++)x = X[C], Object.prototype.hasOwnProperty.call(H.hlsSeqMap, x) || (H.hlsSeqMap[x] = H.hlsSeqNext++);
      for (w in b = X[0], O = H.hlsSeqMap[b], k >= 0 ? a[k] = "#EXT-X-MEDIA-SEQUENCE:"+O: a.splice(1, 0, "#EXT-X-MEDIA-SEQUENCE:"+O), H.hlsSeqMap)Object.prototype.hasOwnProperty.call(H.hlsSeqMap, w) && H.hlsSeqMap[w] < O-60 && delete H.hlsSeqMap[w]
    }
  }
  return a.join("\n")
}
function forward(e, t, r, n) {
  activeToken !== n && (killActiveStreams(), activeToken = n);
  var s = {};
  e.headers.range && (s.Range = e.headers.range), e.headers["if-range"] && (s["If-Range"] = e.headers["if-range"]), resolveHostIp(r, function(o) {
    if (!t.finished) {
      var a = mediaRequest(r, "HEAD" === e.method ? "HEAD": "GET", s, o), i = a.secure, l = a.options;if (t.socket)try {
        t.socket.setNoDelay(!0)
      } catch (e) {} var c = {
        upstream: null, res: t, req: e, up: null
      };activeUpstreams.push(c), e.on("close", p), e.on("aborted", p), t.on("close", p), t.on("finish", p), t.on("error", p);var u = null, d = (i ? https: http).request(l, function(s) {
        if (c.up = s, s.socket)try {
          s.socket.setNoDelay(!0)
        } catch (e) {} if (stats.reqs++, stats.lastStatus = s.statusCode || 0, stats.lastAt = Date.now(), s.statusCode >= 400 && stats.badStatus++, d.setTimeout(0), d.socket)try {
          d.socket.setTimeout(0)
        } catch (e) {} if (!r._maskSni && isCacheFlyHost(urlmod.parse(r.url || "").hostname, o) && (403 === s.statusCode || 451 === s.statusCode))return s.resume(), console.log("[proxy] CDN CacheFly respondió "+s.statusCode+", reintentando con SNI camuflado..."), r._maskSni = !0, r.resolvedIp = "", p(), forward(e, t, r, n);var a = (s.headers["content-type"] || "").toLowerCase(), i = "video/mp2t"; -1 !== a.indexOf("mp4") ? i = "video/mp4": (-1 !== a.indexOf("mpegurl") || r.url && -1 !== r.url.indexOf(".m3u8")) && (i = "application/vnd.apple.mpegurl");var l = "application/vnd.apple.mpegurl" === i, u = {
          "Content-Type": i, "Accept-Ranges": s.headers["accept-ranges"] || "bytes", "Access-Control-Allow-Origin": "*", "Cache-Control": l ? "no-cache, no-store": "private, max-age=120", Connection: "keep-alive"
        };if (s.headers["content-length"] && (u["Content-Length"] = s.headers["content-length"]), s.headers["content-range"] && (u["Content-Range"] = s.headers["content-range"]), "HEAD" === e.method)return t.writeHead(s.statusCode || 200, u), t.end(), void s.resume();if (l) {
          var h = [];return s.on("data", function(e) {
            h.push(e)
          }), s.on("error", function() {
            p()
          }), void s.on("end", function() {
            var e = !r.manifestCount;r.manifestCount = (r.manifestCount || 0)+1;var o = Buffer.concat(h).toString("utf8"), a = rewriteHlsManifest(o, n, r.url, r.isLive && r.is247, e, r.hlsState || r);noteHls(String(o || "").replace(/^\uFEFF/, "").split(/\r?\n/), r.isLive && r.is247, a), delete u["Content-Length"], delete u["Content-Range"], u["Content-Length"] = Buffer.byteLength(a);try {
              t.writeHead(s.statusCode || 200, u), t.end(a)
            } catch (a) {
              p()
            }
          })
        } t.writeHead(s.statusCode || 200, u), s.on("error", function() {
          p()
        }), s.pipe(t)
      });if (c.upstream = d, d.socket)try {
        d.socket.setNoDelay(!0)
      } catch (e) {} d.setTimeout(15e3, function() {
        if (stats.timeouts++, stats.lastError = "tiempo agotado", errorRing && errorRing.record("proxy.timeout", "tiempo agotado"), u)return u(new Error("tiempo agotado"));try {
          d.abort()
        } catch (e) {} p()
      }), u = function(s) {
        if (stats.errors++, stats.lastError = String(s && (s.code || s.message) || "error"), stats.lastAt = Date.now(), errorRing && errorRing.record("proxy.upstream", stats.lastError), r && r.url) {
          var o = urlmod.parse(r.url).hostname, a = dnsx.cached(o);a && a.ips && a.ips.length > 1 && (r.resolvedIp = dnsx.dial(o, a.ips))
        } if (!t.headersSent && r && !r._maskSni && isCacheFlyHost(urlmod.parse(r.url || "").hostname, r.resolvedIp))return console.log("[proxy] upstream CacheFly falló ("+(s && (s.code || s.message))+"), reintentando con SNI camuflado cachefly.net..."), r._maskSni = !0, r.resolvedIp = "", p(), forward(e, t, r, n);if (!t.headersSent && r && !r._retriedProtocol && /^https?:\/\//i.test(r.url || ""))return r._retriedProtocol = !0, r._dnsRetry = !1, /^https:\/\//i.test(r.url) ? (console.log("[proxy] upstream HTTPS falló ("+(s && (s.code || s.message))+"), reintentando con HTTP compatible..."), r.url = r.url.replace(/^https:\/\//i, "http://"), r.resolvedIp = "", p(), forward(e, t, r, n)): (console.log("[proxy] upstream HTTP falló ("+(s && (s.code || s.message))+"), reintentando con HTTPS por posible bloqueo DPI..."), r.url = r.url.replace(/^http:\/\//i, "https://"), r.resolvedIp = "", p(), forward(e, t, r, n));if (!t.headersSent && r && !r._dnsRetry && r.url && /^https?:\/\//i.test(r.url)) {
          var i = urlmod.parse(r.url).hostname;if (i && !dnsx.isIpv4(i))return r._dnsRetry = !0, dnsx.clearCache(i), r.resolvedIp = "", console.log("[proxy] upstream falló en "+i+" ("+(s && (s.code || s.message))+"), renovando DNS por DoH..."), p(), forward(e, t, r, n)
        } if (!t.headersSent && r && r.backupUrls && r.backupIndex < r.backupUrls.length) {
          var l = r.backupUrls[r.backupIndex++], c = l && "string" == typeof l ? l: l && l.url;if (c)return console.log("[proxy] upstream falló ("+(s && (s.code || s.message))+"), reintentando con CDN alternativa: "+c), r.url = c, l && l.headers && (r.headers = l.headers), r.resolvedIp = "", r._retriedProtocol = !1, r._maskSni = !1, r._dnsRetry = !1, p(), forward(e, t, r, n)
        } if (t.headersSent)try {
          t.destroy()
        } catch (e) {} else try {
          t.writeHead(502, {
            "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
          }), t.end("upstream error")
        } catch (e) {} p()
      }, d.on("error", u), d.end()
    } function p() {
      var e;if (-1 !== (e = activeUpstreams.indexOf(c)) && activeUpstreams.splice(e, 1), c.up) {
        try {
          c.up.unpipe()
        } catch (e) {} try {
          "function" == typeof c.up.destroy && c.up.destroy()
        } catch (e) {} try {
          c.up.socket && c.up.socket.destroy()
        } catch (e) {} c.up = null
      } try {
        c.upstream && c.upstream.abort()
      } catch (e) {} try {
        c.upstream && c.upstream.socket && c.upstream.socket.destroy()
      } catch (e) {} c.upstream = null, c.res = null, c.req = null
    }
  })
}
function noteSegBegin(e, t) {
  var r = 0;
  try {
    r = t && t.socket && t.socket.bytesWritten || 0
  } catch (e) {}
  var n = {
    at: Date.now(), p: String(e || "").slice(-26), code: 0, len: 0, ms: 0, err: ""
  };
  for (stats.seg.push(n);stats.seg.length > 12; )stats.seg.shift();
  return {
    rec: n, t0: n.at, bw0: r, res: t
  }
}
function noteSegEnd(e, t, r) {
  if (e && e.rec) {
    e.rec.ms = Date.now()-e.t0, e.rec.code = t && t.statusCode || e.rec.code || 0;
    try {
      var n = t && t.getHeader ? t.getHeader("content-length"): 0;
      e.rec.len = parseInt(n, 10) || 0
    } catch (e) {}
    if (!e.rec.len)try {
      var s = t && t.socket && t.socket.bytesWritten || 0;
      e.rec.len = s > e.bw0 ? s-e.bw0: 0
    } catch (e) {}
    e.rec.err = r ? String(r).slice(0, 24): ""
  }
}
function handler(e, t) {
  try {
    e.setTimeout(0)
  } catch (e) {}
  try {
    t.setTimeout(0)
  } catch (e) {}
  if ("OPTIONS" === e.method)return t.writeHead(204, {
    "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "Range"
  }), void t.end();
  if ("/media/abort" === e.url)return killActiveStreams(), activeToken = null, t.writeHead(200, {
    "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
  }), void t.end("aborted");
  var r = /^\/img\/([A-Za-z0-9_-]+)$/.exec((e.url || "").split("?")[0]);
  if (r)serveImage(e, t, r[1]);
  else {
    var n = /^\/sub\/([a-f0-9]{24})\.srt$/.exec(e.url || "");
    if (n) {
      var s = subtitleTokens[n[1]];
      return s ? void sendSubtitle(e, t, s): (t.writeHead(410, {
        "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
      }), void t.end("expired"))
    }
    var o = /^\/hls\/([a-f0-9]{24})\/([A-Za-z0-9_-]+)$/.exec((e.url || "").split("?")[0]);
    if (o) {
      var a = tokens[o[1]];
      if (!a)return t.writeHead(410, {
        "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
      }), void t.end("expired");
      var i = fromBase64Url(o[2]);
      if (!/^https?:\/\//i.test(i))return t.writeHead(400, {
        "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
      }), void t.end("invalid hls child");
      var l = urlmod.parse(i).hostname, c = "";
      if (a.childIps || (a.childIps = {}), a.childIps[l])c = a.childIps[l];
      else {
        var u = dnsx.cached(l);
        u && u.ips && u.ips.length && (c = u.ips[0], a.childIps[l] = c)
      }
      var d = noteSegBegin(i, t);
      return t.on("finish", function() {
        noteSegEnd(d, t, "")
      }), t.on("close", function() {
        t.writableFinished || noteSegEnd(d, t, "cortado")
      }), void forward(e, t, {
        url: i, headers: a.headers, duration: 0, resolvedIp: c, backupUrls: a.backupUrls, backupIndex: a.backupIndex, isLive: a.isLive, is247: a.is247, hlsState: a
      }, o[1])
    }
    var p = /^\/media\/([a-f0-9]{24})(?:\/([^\?#]*))?(?:[?#].*)?$/.exec(e.url || "");
    if (!p)return t.writeHead(404, {
      "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
    }), void t.end("not found");
    var h = p[1], f = p[2] || "", g = tokens[h];
    if (!g)return t.writeHead(410, {
      "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*"
    }), void t.end("expired");
    -1 !== g.url.indexOf(".m3u8") || -1 === f.indexOf(".m3u8") ? forward(e, t, g, h): sendVirtualHls(e, t, h, g)
  }
}
function start(e) {
  if (server && port)return e(null, port);
  (server = http.createServer(handler)).timeout = 0, "function" == typeof server.setTimeout && server.setTimeout(0), server.on("error", function(t) {
    e(t)
  }), server.listen(0, "127.0.0.1", function() {
    port = server.address().port, e(null, port)
  })
}
function baseUrl() {
  return port ? "http://127.0.0.1:"+port: ""
}
module.exports = {
  start: start, add: add, addSubtitle: addSubtitle, base64Url: base64Url, baseUrl: baseUrl, port: function() {
    return port
  }, killActiveStreams: killActiveStreams, stats: function() {
    return {
      reqs: stats.reqs, errors: stats.errors, timeouts: stats.timeouts, badStatus: stats.badStatus, lastError: stats.lastError, lastStatus: stats.lastStatus, lastAt: stats.lastAt, hls: stats.hls.slice(), seg: stats.seg.slice()
    }
  }
};
