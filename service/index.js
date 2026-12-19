"use strict";
try {
  require("./des3-shim").patchCrypto()
} catch (_e) {}
var Service = require("./local-bus"), pkg = require("./package.json"), fs = require("fs"), os = require("os"), path = require("path"), urlmod = require("./url-compat"), loadErrors = {};
var DATA_DIR = process.env.JIXEN_DATA_DIR || os.tmpdir && os.tmpdir() || "/tmp", PROXY_FILE = path.join(DATA_DIR, "jixen-proxy.json");
try {
  DATA_DIR && !fs.existsSync(DATA_DIR) && fs.mkdirSync(DATA_DIR, {
    recursive: !0
  })
} catch (_e) {}
var errorRing = function() { try { return require("./error-ring") } catch (_e) { return null } }();
function loadModule(e) {
  try {
    return require(e)
  } catch (r) {
    loadErrors[e] = r && r.message || String(r);
    errorRing && errorRing.record("load:" + e, r);
    try {
      console.error("[jixen-service] no se pudo cargar "+e+": "+loadErrors[e])
    } catch (e) {}
    return null
  }
}
var provider = loadModule("./provider"), proxy = loadModule("./proxy"), relay = loadModule("./ffmpeg-relay"), dnsx = loadModule("./dnsx"), netdiag = loadModule("./netdiag"), upstream = loadModule("./upstream"), updater = null, tvplus = loadModule("./tvplus"), devmode = null, remoteConfig = loadModule("./remote-config"), wasmBridge = loadModule("./wasm-bridge"), liveLogRing = [];
remoteConfig && remoteConfig.init && remoteConfig.init(function(e) {
  provider && provider.applyRemoteConfig && provider.applyRemoteConfig(e)
});
try {
  var savedProxy = JSON.parse(fs.readFileSync(PROXY_FILE, "utf8"));
  savedProxy && savedProxy.url && upstream && upstream.configure(savedProxy.url)
} catch (e) {}
try {
  var httpsMod = require("https"), httpMod = require("http");
  httpsMod.globalAgent && (httpsMod.globalAgent.maxSockets = 32), httpMod.globalAgent && (httpMod.globalAgent.maxSockets = 32)
} catch (e) {}
var service = new Service(pkg.name);
updater && updater.init && updater.init(service), devmode && devmode.init && devmode.init(), process.on("uncaughtException", function(e) {
  errorRing && errorRing.record("uncaughtException", e);
  console.error("[jixen-service] uncaughtException:", e && e.stack || e)
});
process.on("unhandledRejection", function(e) {
  errorRing && errorRing.record("unhandledRejection", e);
  console.error("[jixen-service] unhandledRejection:", e && e.stack || e)
});
try {
  process.exit = function(e) {
    console.log("[jixen-service] blocked process.exit("+e+") to keep streaming alive")
  }
} catch (e) {}
if (service.activityManager)try {
  service.activityManager.idleTimeout = 86400, service.activityManager.create("keepAlive", function(e) {
    console.log("[jixen-service] persistent activity created")
  })
} catch (e) {
  console.log("[jixen-service] activityManager init note: "+(e && e.message))
}
function fail(e, r, s) {
  errorRing && errorRing.record("rpc", r && r.message || r || "error");
  e.respond({
    returnValue: !1, errorText: r && r.message || r || "error", errorCode: s || r && r.portalCode || 1
  })
}
function respond(e, r, s) {
  if (r)return fail(e, r);
  var t = s || {};
  t.returnValue = !0, e.respond(t)
}
function safeValue(e, r) {
  try {
    var s = e();
    return void 0 === s ? r: s
  } catch (e) {
    return r
  }
}
function needModule(e, r, s) {
  return!!r || (fail(e, new Error("módulo "+s+" no cargó en esta TV: "+(loadErrors[s] || "desconocido"))), !1)
}
function attachSubtitles(e) {
  return e && e.subtitles && e.subtitles.length ? (e.subtitles = e.subtitles.map(function(e) {
    return {
      lang: e.lang, format: e.format, url: proxy.addSubtitle(e.url)
    }
  }), e): e
}
function audioPreferenceKind(e) {
  var r = String(e || "").toLowerCase().replace(/^\s+|\s+$/g, "");
  return /^(?:es|spa|esp)(?:[-_ ]?(?:419|lat|latam|la|mx|us|co|ar|cl|pe|ve|ec|uy|py|bo|do|pr))\b/.test(r) || /(?:latino|latam|américa latina|america latina)/.test(r) ? "es-lat": /^(?:es|spa|esp)(?:[-_ ]?(?:es|españa|espana|castellano))\b/.test(r) || /(?:españa|espana|castellano)/.test(r) ? "es-es": /^(?:es|spa|esp)\b|español|spanish/.test(r) ? "es": /^(?:pt|por|bra)\b|portugu[eé]s|brasil|brazil/.test(r) ? "pt": /^(?:en|eng|ing)\b|english|ingl[eé]s/.test(r) ? "en": r
}
function preferredAudioTrack(e, r, s) {
  var t = String(e || "").split(/[,\/]/), a = String(r || "es-lat"), n = 0;
  for (n = 0;n < t.length;n++)if (audioPreferenceKind(t[n]) === a)return n;
  if ("es-lat" === a) {
    for (n = 0;n < t.length;n++)if ("es" === audioPreferenceKind(t[n]))return n;
    for (n = 0;n < t.length;n++)if ("en" === audioPreferenceKind(t[n]))return n;
    for (n = 0;n < t.length;n++)if ("es-es" === audioPreferenceKind(t[n]))return n
  }
  return s >= 0 && s < t.length ? s: 0
}
function resolveStream(e, r) {
  if (needModule(e, provider, "./provider") && needModule(e, proxy, "./proxy") && needModule(e, relay, "./ffmpeg-relay") && needModule(e, dnsx, "./dnsx")) {
    var s = e.payload || {}, t = {
      trackIndex: s.trackIndex, quality: s.quality, hevc: s.hevc, uhd: s.uhd, title: s.title || s.name || "", episodeNumber: s.episodeNumber || s.episodeIndex || 0
    };
    provider.resolve(s.contentId, s.seriesContentId, t, function(t, a) {
      if (t)return fail(e, t);var n = /hevc|h\.?265/i.test(a.codec || "") || /hevc|h\.?265/i.test(a.mime || ""), o = r || !0 === s.forceRelay || "true" === s.forceRelay || "smooth" === s.playbackMode || "relay" === s.playbackMode;if (o && !relay.available())return fail(e, new Error("Modo Fluido no disponible: ffmpeg no es ejecutable en esta TV"));if (o) {
        var i = preferredAudioTrack(a.audio, s.audioPreference || "es-lat", Number(s.audioTrack) || 0);proxy.start(function(r) {
          if (r)return fail(e, r);var t = urlmod.parse(a.url || "").hostname || "";dnsx.resolve(t, function(r, t) {
            var o = t && t.ips && t.ips[0] || "", l = proxy.add(a.url, a.headers, a.duration, o, a.backupUrls), u = proxy.baseUrl()+"/media/"+l+"/stream.ts", d = "ts" === s.container ? "ts": "mp4", c = relay.register(a, {
              hevc: n, audio: i, proxyUrl: u, container: d
            });console.log("[jixen-service] routing stream via ffmpeg relay ("+d+", proxy local + fallback directo): "+c), a.proxyPath = c, a.mime = "ts" === d ? "video/mp2t": "video/mp4", a.container = d, a.isRelay = !0, a.isHls = !1, respond(e, null, attachSubtitles(a))
          })
        })
      } else {
        var l = urlmod.parse(a.url || "").hostname || "";dnsx.resolve(l, function(r, s) {
          var t = s && s.ips && s.ips[0] || "";proxy.start(function(r, s) {
            if (r)return fail(e, r);var n = /\.m3u8($|[?#])/i.test(a.url || "") || /mpegurl/i.test(a.mime || ""), o = n ? "m3u8": "video/mp4" === a.mime ? "mp4": "ts", i = proxy.add(a.url, a.headers, a.duration, t, a.backupUrls);a.proxyPath = proxy.baseUrl()+"/media/"+i+"/stream."+o, a.isHls = n, n && !a.mime && (a.mime = "application/x-mpegurl"), attachSubtitles(a), respond(e, null, a)
          })
        })
      }
    })
  }
}
var httpMethods = {}, httpApiStarted = !1, lunaRegister = service.register;
function isAllowedOrigin(o) {
  if (!o)return!0;
  var s = String(o).trim().toLowerCase();
  return"null" === s || 0 === s.indexOf("file://") || 0 === s.indexOf("widget://") || 0 === s.indexOf("app://") || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(s)
}
function startHttpApi() {
  if (!httpApiStarted) {
    httpApiStarted = !0;
    var e = require("http"), r = e.createServer(function(e, r) {
      var orig = e.headers && e.headers.origin || "", allowOrig = orig && isAllowedOrigin(orig) ? String(orig): "null";function s(e, s) {
        var t;try {
          t = JSON.stringify(s)
        } catch (e) {
          e = {}, t = '{"returnValue":false,"errorText":"respuesta no serializable"}'
        } try {
          r.writeHead(e, {
            "Content-Type": "application/json;charset=utf-8", "Content-Length": Buffer.byteLength(t), "Access-Control-Allow-Origin": allowOrig, "Access-Control-Allow-Headers": "*", "Vary": "Origin", "Cache-Control": "no-store"
          }), r.end(t)
        } catch (e) {}
      } if (orig && !isAllowedOrigin(orig))return s(403, {
        returnValue: !1, errorText: "origin bloqueado"
      });if ("OPTIONS" === e.method)return r.writeHead(200, {
        "Access-Control-Allow-Origin": allowOrig, "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Vary": "Origin"
      }), void r.end("");var t;try {
        t = urlmod.parse(e.url, !0)
      } catch (e) {
        return s(400, {
          returnValue: !1, errorText: "url invalida"
        })
      } var a = String(t && t.pathname || "").replace(/^\/+/, "").replace(/\/+$/, ""), n = {};if (t && t.query && t.query.q)try {
        n = JSON.parse(String(t.query.q)) || {}
      } catch (e) {
        n = {}
      } else if (t && t.query)n = t.query;var o = httpMethods[a];if (!o)return s(404, {
        returnValue: !1, errorText: 'Unknown method "'+a+'"'
      });var i = !1, l = setTimeout(function() {
        i || (i = !0, s(504, {
          returnValue: !1, errorText: "el servicio no respondió a "+a+" a tiempo"
        }))
      }, 3e4), u = {
        payload: n, isSubscription: !1, subscribe: function() {}, respond: function(e) {
          i || (i = !0, clearTimeout(l), s(200, e && "object" == typeof e ? e: {
            returnValue: !0, value: e
          }))
        }
      };try {
        o(u)
      } catch (e) {
        i || (i = !0, clearTimeout(l), s(500, {
          returnValue: !1, errorText: e && e.message || String(e)
        }))
      }
    });
    r.on("error", function(e) {
      console.log("[jixen-service] api local: "+(e && e.message || e))
    }), r.listen(8920, "127.0.0.1", function() {
      console.log("[jixen-service] api local escuchando en 127.0.0.1:8920")
    })
  }
}
service.register = function(e, r) {
  return httpMethods[String(e)] = r, lunaRegister.apply(service, arguments)
}, service.register("ping", function(e) {
  e.respond({
    returnValue: !0, service: pkg.name, version: pkg.version, node: process.version, platform: process.platform+"/"+process.arch, uptime: safeValue(function() {
      return Math.round(process.uptime())
    }, 0), loadErrors: loadErrors, portalHosts: safeValue(function() {
      return provider.constants.ROOT_CODES ? "provider": "none"
    }, "none"), proxyPort: safeValue(function() {
      return proxy.port()
    }, 0), relayAvailable: safeValue(function() {
      return relay.available()
    }, !1), ffmpegPath: safeValue(function() {
      return relay.path()
    }, ""), relayState: safeValue(function() {
      return relay.state ? relay.state(): null
    }, null), upstreamProxy: safeValue(function() {
      return upstream.describe()
    }, null), relayPort: safeValue(function() {
      return relay.port()
    }, 0), seeds: safeValue(function() {
      return provider.seedStatus ? provider.seedStatus(): null
    }, null), remoteConfig: safeValue(function() {
      return remoteConfig && remoteConfig.status ? remoteConfig.status(): null
    }, null), session: safeValue(function() {
      return {
        ready: !!provider.session.ready, usingSeed: !!provider.session.usesSeed, userId: provider.session.userId ? "ok": "", token: provider.session.userToken ? "ok": "", lastError: provider.session.lastError || ""
      }
    }, null), devMode: safeValue(function() {
      return devmode ? devmode.status(): null
    }, null), wasm: safeValue(function() {
      return wasmBridge && wasmBridge.status ? wasmBridge.status(): {
        ready: !1
      }
    }, {
      ready: !1
    }), swrCache: safeValue(function() {
      return provider && provider.swrStatus ? provider.swrStatus(): null
    }, null), proxyStats: safeValue(function() {
      return proxy.stats ? proxy.stats(): null
    }, null), errorLog: safeValue(function() {
      return errorRing ? errorRing.list(): []
    }, [])
  })
}), service.register("setProxy", function(e) {
  if (needModule(e, upstream, "./upstream")) {
    var r = e.payload || {}, s = String(null == r.url ? "": r.url).replace(/^\s+|\s+$/g, "");if (s && !upstream.parse(s))return fail(e, new Error("Dirección de proxy inválida. Usa http://usuario:clave@host:puerto"));upstream.configure(s);try {
      fs.writeFileSync(PROXY_FILE, JSON.stringify({
        url: s
      }))
    } catch (e) {} console.log("[jixen-service] upstream proxy "+(s ? "enabled: "+upstream.describe().host+":"+upstream.describe().port: "cleared")), e.respond({
      returnValue: !0, proxy: upstream.describe()
    })
  }
}), service.register("keepAlive", function(e) {
  e.respond({
    returnValue: !0, subscribed: !!e.isSubscription
  })
}), service.register("heartbeat", function(e) {
  e.respond({
    returnValue: !0, alive: !0, proxyPort: safeValue(function() {
      return proxy.port()
    }, 0), timestamp: Date.now()
  })
}), service.register("liveLog", function(e) {
  var r, s, t = e.payload && e.payload.events || [];for (r = 0;r < t.length && r < 40;r++)try {
    s = t[r] || {}, liveLogRing.push({
      at: Date.now(), ev: String(s.ev || "").slice(0, 24), t: Number(s.t) || 0, rs: Number(s.rs) || 0, err: Number(s.err) || 0, buf: Number(s.buf) || 0, ch: String(s.ch || "").slice(0, 40)
    })
  } catch (e) {} for (;liveLogRing.length > 60; )liveLogRing.shift();e.respond({
    returnValue: !0, events: liveLogRing, proxyStats: safeValue(function() {
      return proxy.stats ? proxy.stats(): null
    }, null), errorLog: safeValue(function() {
      return errorRing ? errorRing.list(): []
    }, [])
  })
}), service.register("home", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload && e.payload.root || "movies", s = e.payload && e.payload.pageNum;provider.home(r, s, function(r, s) {
      respond(e, r, s)
    })
  }
}), service.register("search", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload && e.payload.value || "", s = e.payload && e.payload.pageNum || 1;provider.search(r, s, function(r, s) {
      respond(e, r, s)
    })
  }
}), service.register("detail", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload && e.payload.contentId;provider.detail(r, function(r, s) {
      respond(e, r, s)
    })
  }
}), service.register("resolve", function(e) {
  resolveStream(e, !1)
}), service.register("resolveSmooth", function(e) {
  resolveStream(e, !0)
}), service.register("mediaInfo", function(e) {
  if (needModule(e, provider, "./provider") && needModule(e, proxy, "./proxy")) {
    var r = e.payload || {};provider.mediaInfo(r.contentId, r.seriesContentId, function(r, s) {
      if (r)return fail(e, r);proxy.start(function(r) {
        if (r)return fail(e, r);respond(e, null, attachSubtitles(s))
      })
    })
  }
}), service.register("imageProxy", function(e) {
  var r = e && e.payload || {}, s = String(r.url || "");if (!/^https?:\/\//i.test(s))return fail(e, "URL de imagen invalida");needModule(e, proxy, "./proxy") && proxy.start(function(r) {
    if (r)return fail(e, r);respond(e, null, {
      url: proxy.baseUrl()+"/img/"+proxy.base64Url(s)
    })
  })
}), service.register("liveChannels", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload || {};provider.getLiveChannels(r.columnId, r.pageNum, r.pageSize, function(s, t, a) {
      if (s)return fail(e, s);respond(e, null, {
        channels: t || [], pageNum: Math.max(1, parseInt(r.pageNum, 10) || 1), hasMore: !!a
      })
    })
  }
}), service.register("liveCategories", function(e) {
  needModule(e, provider, "./provider") && provider.getLiveCategories(function(r, s) {
    if (r)return fail(e, r);respond(e, null, {
      categories: s || []
    })
  })
}), service.register("fetchM3u", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload || {};if (!r.url)return fail(e, new Error("url requerida"));provider.fetchM3u(r.url, function(r, s) {
      if (r)return fail(e, r);respond(e, null, {
        channels: s || []
      })
    })
  }
}), service.register("resolveLive", function(e) {
  if (needModule(e, provider, "./provider") && needModule(e, proxy, "./proxy") && needModule(e, dnsx, "./dnsx")) {
    var r = e.payload || {}, s = r.streamUrl || "", t = r.channelCode || "", a = null;/^tvplus:/i.test(s) ? a = s.replace(/^tvplus:/i, ""): /^tvplus:/i.test(t) && (a = t.replace(/^tvplus:/i, ""));var n = function(s) {
      provider.resolveLive(s, function(s, t) {
        if (s)return fail(e, s);var a = urlmod.parse(t.url || "").hostname || "";dnsx.resolve(a, function(s, a) {
          var n = a && a.ips && a.ips[0] || "";proxy.start(function(s) {
            if (s)return fail(e, s);var a = String(t && t.name || r && r.name || ""), o = /24[\s\/-]?7/i.test(a), i = proxy.add(t.url, t.headers, 0, n, t.backupUrls, !0, o);t.proxyPath = proxy.baseUrl()+"/media/"+i+"/stream.m3u8", t.isHls = !0, respond(e, null, t)
          })
        })
      }, !!r.force)
    };if (a) {
      if (!needModule(e, tvplus, "./tvplus"))return;return tvplus.resolve(a, function(s, o) {
        if (s || !o || !o.url)return t && !/^tvplus:/i.test(t) ? n(t): fail(e, s || new Error("Señal TvPlus no disponible: "+a));var i = urlmod.parse(o.url || "").hostname || "", l = function(s) {
          proxy.start(function(t) {
            if (t)return fail(e, t);var n = String(r.name || a || ""), i = /24[\s\/-]?7/i.test(n), l = proxy.add(o.url, o.headers || {}, 0, s, null, !0, i);respond(e, null, {
              url: o.url, proxyPath: proxy.baseUrl()+"/media/"+l+"/stream.m3u8", isHls: !0
            })
          })
        };return i ? dnsx.resolve(i, function(e, r) {
          var s = r && r.ips && r.ips[0] || "";l(s)
        }): l("")
      }, {
        force: !!r.force
      })
    } if (r.streamUrl) {
      var o = r.streamUrl, i = urlmod.parse(o || "").hostname || "", l = function(r) {
        proxy.start(function(s) {
          if (s)return respond(e, null, {
            url: o, proxyPath: o, isHls: !0
          });var t = String(r && r.name || ""), a = /24[\s\/-]?7/i.test(t), n = proxy.add(o, {}, 0, r, null, !0, a);respond(e, null, {
            url: o, proxyPath: proxy.baseUrl()+"/media/"+n+"/stream.m3u8", isHls: !0
          })
        })
      };return i ? dnsx.resolve(i, function(e, r) {
        var s = r && r.ips && r.ips[0] || "";l(s)
      }): l("")
    } if (!r.channelCode)return fail(e, new Error("channelCode requerido"));n(r.channelCode)
  }
}), service.register("abortMedia", function(e) {
  try {
    relay.stop()
  } catch (e) {} try {
    proxy.killActiveStreams()
  } catch (e) {} e.respond({
    returnValue: !0
  })
}), service.register("prewarm", function(e) {
  needModule(e, provider, "./provider") && ((e.payload || {}).force && (provider.session.ready = !1, provider.session.userId = "", provider.session.userToken = "", provider.session.snToken = "", provider.session.seed = null, provider.session.usesSeed = !1, provider.session.at = 0, provider.session.lastError = ""), provider.ensureSession(function(r) {
    if (r)return fail(e, r);e.respond({
      returnValue: !0, sn: provider.session.sn, userId: provider.session.userId, usingSeed: !!provider.session.usesSeed, lastError: provider.session.lastError || ""
    })
  }))
}), service.register("netdiag", function(e) {
  if (needModule(e, provider, "./provider") && needModule(e, netdiag, "./netdiag") && needModule(e, dnsx, "./dnsx")) {
    var r = e.payload || {}, s = [], t = provider.constants || {};t.HOSTS && t.HOSTS.length && (s = t.HOSTS.slice(0));for (var a = dnsx.summary(), n = 0;n < a.length;n++)a[n] && a[n].host && a[n].ageMs < 12e4 && -1 === s.indexOf(a[n].host) && s.push(a[n].host);r.hosts && r.hosts.length && (s = r.hosts.concat(s));var o = null;Number(r.screenW) > 0 && Number(r.screenH) > 0 && (o = {
      w: Number(r.screenW), h: Number(r.screenH), scale: Number(r.screenScale) || 0, panelW: Number(r.panelW) || 0, panelH: Number(r.panelH) || 0
    });var i = null, l = null, u = !1;netdiag.run({
      hosts: s, screen: o
    }, function(e, r) {
      i = e || !r ? {
        verdict: "incompleto", hosts: [], providers: []
      }: r, c()
    });var d = setTimeout(function() {
      if (!l) {
        var e = provider.session || {};l = {
          portal: {
            ok: !1, error: "sin respuesta del portal"
          }, session: {
            userId: e.userId ? "✓": "?", token: e.userToken ? "✓": "?", ready: !!e.ready, error: "sin sesión: el portal no respondió"
          }
        }, c()
      }
    }, 24e3);provider.ensureSession(function(e) {
      var s = provider.session || {}, t = provider.constants && provider.constants.HOSTS && provider.constants.HOSTS[0] || "", a = {
        portalUrl: t ? "https://"+t+"/api/portalCore/v8/active": "", session: {
          userId: s.userId || "", userToken: s.userToken || "", ready: !!s.ready, usingSeed: !!s.usesSeed, lastError: s.lastError || "", error: e ? e.message || "error": ""
        }, liveUrl: r.liveUrl || "", liveHeaders: r.liveHeaders || {}, vodUrl: r.vodUrl || "", vodHeaders: r.vodHeaders || {}
      };netdiag.runLayers(a, function(e, r) {
        clearTimeout(d), l = r || {}, c()
      })
    })
  } function c() {
    !u && i && l && (u = !0, i.version = pkg.version, i.layers = l, i.relay = relay.state ? relay.state(): null, i.liveLog = liveLogRing.slice(-24), i.proxyStats = safeValue(function() {
      return proxy.stats ? proxy.stats(): null
    }, null), i.errorLog = safeValue(function() {
      return errorRing ? errorRing.list(): []
    }, []), i.codec = {
      h264: r.codecH264 || "", hevc: r.codecHEVC || "", hls: r.codecHLS || ""
    }, respond(e, null, i))
  }
}), service.register("checkUpdate", function(e) {
  if (!updater)return respond(e, null, {
    hasUpdate: !1, version: pkg.version
  });
  var r = pkg.version;updater.checkUpdate(r, function(r, s) {
    if (r)return fail(e, r);respond(e, null, s)
  })
}), service.register("applyUpdate", function(e) {
  if (needModule(e, updater, "./updater")) {
    var r = (e.payload || {}).ipkUrl;if (!r)return fail(e, new Error("URL de actualizacion no especificada"));var s = (e.payload || {}).targetVersion || (e.payload || {}).version || "";updater.applyUpdate(r, function(r, s, t) {
      try {
        e.respond({
          returnValue: !0, state: r, percent: s, message: t
        })
      } catch (e) {}
    }, function(r, s) {
      if (r)return fail(e, r);respond(e, null, {
        success: !0, finished: !0
      })
    }, s)
  }
}), service.register("setSession", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload || {};if ("reset" === r.action || r.reset) {
      return provider.resetIdentity(function(r, s) {
        if (r)return respond(e, r, null);respond(e, null, {
          ok: !0, reset: !0, identity: s
        })
      })
    } if ("shared" === r.action || r.useShared) {
      return provider.loginSharedAccount(function(r, s) {
        if (r)return respond(e, r, null);respond(e, null, {
          ok: !0, shared: !0, session: s
        })
      })
    } var s = r.userId && String(r.userId).trim(), t = r.userToken && String(r.userToken).trim(), a = r.sn && String(r.sn).trim() || "";if (!s || !t)return respond(e, new Error("Faltan userId o userToken"), null);var n = provider.setManualSession({
      userId: s, userToken: t, sn: a
    });respond(e, null, {
      ok: n, userId: s
    })
  }
}), service.register("setBearer", function(e) {
  if (needModule(e, provider, "./provider")) {
    var r = e.payload || {}, s = r.bearer && String(r.bearer).trim();if (!s)return respond(e, new Error("Falta bearer"), null);provider.setKinoBearer(s), respond(e, null, {
      ok: !0, bearer: s.slice(0, 8)+"..."
    })
  }
}), service.register("refreshConfig", function(e) {
  if (!remoteConfig || !remoteConfig.refresh)return fail(e, new Error("remote-config no disponible"));remoteConfig.refresh(function(r) {
    e.respond({
      returnValue: !r, status: remoteConfig.status ? remoteConfig.status(): null, errorText: r ? r.message || String(r): ""
    })
  })
}), service.register("devModeStatus", function(e) {
  needModule(e, devmode, "./devmode") && respond(e, null, devmode.status())
}), service.register("devModeRenew", function(e) {
  needModule(e, devmode, "./devmode") && devmode.checkAndRenew(function(r, s) {
    if (r)return fail(e, r);respond(e, null, s || devmode.status())
  })
}), console.log("[jixen-service] started "+pkg.name+" v"+pkg.version);
try {
  startHttpApi()
} catch (e) {
  console.log("[jixen-service] no se pudo arrancar la api local: "+(e && e.message || e))
}
