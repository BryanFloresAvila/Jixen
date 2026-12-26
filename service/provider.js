"use strict";
var crypto = require("crypto"), https = require("https"), http = require("http"), fs = require("fs"), os = require("os"), url = require("./url-compat"), errorRing = function() { try { return require("./error-ring") } catch (_e) { return null } }(), path = require("path"), dnsx = require("./dnsx"), upstream = require("./upstream"), wasmBridge = function() {
  try {
    return require("./wasm-bridge")
  } catch (e) {
    return null
  }
}(), moviezone = function() {
  try {
    return require("./moviezone")
  } catch (e) {
    return null
  }
}(), DATA_DIR = process.env.JIXEN_DATA_DIR || os.tmpdir && os.tmpdir() || "/tmp";
try {
  DATA_DIR && !fs.existsSync(DATA_DIR) && fs.mkdirSync(DATA_DIR, {
    recursive: !0
  })
} catch (_e) {}
var KEY_HEX = "db5ddfdb869cff5e1beffe1cd37fdadb4f7fdfcdde69dd5b", HOSTS = ["edastu.udigkkrc.com", "brkhzs.udigkkrc.com", "mptec.dhkrxuzcy.com", "ftmrmy.jdfey0cd.com", "fuxok.nguvmqhpk.com", "eajmnp.hcgv1dt8.com", "hinumz.a878kkoyc.com", "krdwvd.swcaw7qx.com", "osuhk.m3x8o50te.com", "oogoy.f30c96w8.com"], PORTAL_CODE = "masnew", APP_ID = "com.android.msandroid", APK_VERSION = "49920", SPKG_VER = "2024-12-06 10:43:45_33_13_", APK_VER_HEADER = "49920", CLIENT_META_SALT = "213f24ac-14b7-4c03-a209-383ead1b014f", USER_AGENT = "okhttp/3.12.12", CONTENT_TYPE = "application/json;charset=utf-8", SNTOKEN_SALT = "ntFT65w6itH!lHCPw7D=@qnsFC5adD28", FIXED_MAC = "02:00:00:00:00:00", FIXED_RESERVE1 = "583442714b345572434a4d5769637461545a735936413d3d", FIXED_DRM_ID = "0iSGEyv2EqiS/nqI/I3hqdu12irw5Q3/uqrWvRFx9bM=", UA_CDN = "Ranger/4.9.4-17294ac0", RATE_MS = 120, TREE_TTL = 6e5, SEARCH_TTL = 18e4, SLB_TTL = 3e5, KINO_SEED_URL = "https://x.xkplugins.site/seed", KINO_BEARER_DEFAULT = "UPdTgzYTsjit9K1MvT_KbCMnXOLOXeeWn3fYzluESfY", KINO_BEARER_FILE = path.join(DATA_DIR, "jixen-bearer.json"), SEED_URLS = ["https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/seeds.json", "https://cdn.jsdelivr.net/gh/BryanFloresAvila/xuper-tizen-tv@main/seeds.json", Buffer.from("aHR0cHM6Ly9yYXcuZ2l0aHVidXNlcmNvbnRlbnQuY29tL2NyaXN0aWFuY283L1hVUEVSLUhZRFJBLVBPUlQtV0VCT1Mvc2VlZHMvc2VlZHMuanNvbg==","base64").toString("utf8")], SEED_URL = SEED_URLS[0], SEED_FILE = path.join(DATA_DIR, "jixen-seeds.json"), SEED_DEAD_FILE = path.join(DATA_DIR, "jixen-seeds-dead.json"), SHARED_EMAIL = "kinoplayer@outlook.es", SHARED_PASSWORD_SALT = "cloudstream", SHARED_PASSWORD_RAW = "Cris2337677", SEED_MAX = 200, SEED_MIN_LIFE_MS = 3e5, SEED_RESCUE_ROUNDS = 3, SEED_LOW_POOL = 10, SEED_POOL_FRESH_MS = 6e5, SEED_REFRESH_COOLDOWN_MS = 1e4, SEED_FAILED_COOLDOWN_MS = 3e4, DEAD_SEED_MS = 216e5, GEO_BLOCKED = "portal100024", SESSION_DEAD = {
  aaa100027: 1, aaa100028: 1, aaa100080: 1, aaa100082: 1, aaa100083: 1, portal200001: 1
}, SESSION_MAX_AGE_MS = 216e5, ROOT_CODES = {
  featured: "masnew_featured", movies: "masnew_movies", series: "masnew_series", anime: "masnew_anime", kids: "masnew_kids", free: "masnew_free", explore: "masnew_explorar"
}, ROOT_CATEGORY = {
  featured: "destacado", movies: "pelicula", series: "serie", anime: "anime", kids: "infantil", free: "gratis", explore: "explorar"
}, DEVICE_FIXED = {
  loginType: "2", appLanguage: "en", hardwareInfo: "ranchu", model: "sdk_gphone64_arm64", product: "sdk_gphone64_arm64", cpu: "arm64-v8a", B29: "", reserve1: FIXED_RESERVE1, deviceToken: "", drmId: FIXED_DRM_ID, sdkVer: 33
}, FINGERPRINT_FIXED = {
  board: "goldfish_arm64", brand: "google", cpuAbi: "arm64-v8a", device: "emu64a", diskInfo: "8GB", display: "sdk_gphone64_arm64", fingerprint: "google/sdk_gphone64_arm64/emu64a:14/UE1A.230829.036/11228894:user/release-keys", hardware: "ranchu", host: "abfarm", manufacturer: "Google", ramSize: "4GB", romSize: "8GB", tags: "release-keys", verId: ""
};
function bufFrom(e, r) {
  return Buffer.from(e, r)
}
function bufAlloc(e) {
  return Buffer.alloc(e)
}
var EMPTY_IV = bufFrom("", "binary");
function encryptBody(e) {
  var r = crypto.createCipheriv("des-ede3", bufFrom(KEY_HEX, "hex"), EMPTY_IV), t = Buffer.concat([r.update(bufFrom(e, "utf8")), r.final()]);
  return bufFrom(t.toString("base64"), "ascii").toString("hex")
}
function decryptBlob(e) {
  var r = bufFrom(e, "hex").toString("ascii"), t = crypto.createDecipheriv("des-ede3", bufFrom(KEY_HEX, "hex"), EMPTY_IV);
  return Buffer.concat([t.update(bufFrom(r, "base64")), t.final()]).toString("utf8")
}
function randomHex(e) {
  return crypto.randomBytes(e).toString("hex")
}
function text(e) {
  return null == e ? "": String(e)
}
function trim(e) {
  return text(e).replace(/^\s+|\s+$/g, "")
}
function imageOf(e, r) {
  var t = e && e.posterList;
  if (t && t.length)for (var n = 0;n < t.length;n++)if (t[n] && t[n].fileType === r && "" !== trim(t[n].fileUrl))return trim(t[n].fileUrl);
  return"icon" === r ? trim(e.iconUrl || e.icon || e.coverUrl || e.cover || e.posterUrl || e.poster || e.imageUrl || e.image || ""): "poster" === r ? trim(e.posterUrl || e.poster || e.coverUrl || e.cover || e.iconUrl || e.icon || e.imageUrl || e.image || ""): "stage" === r ? trim(e.backdropUrl || e.backdrop || e.landscapeUrl || e.landscape || e.wideImage || e.bannerImage || ""): ""
}
function genresOf(e) {
  var r = text(e && e.tags);
  if (!r)return[];
  for (var t = r.split(","), n = [], s = 0;s < t.length;s++) {
    var o = trim(t[s]);
    o && n.push(o)
  }
  return n
}
var session = {
  sn: "", userId: "", userToken: "", snToken: "", ready: !1, busy: !1, seed: null, usesSeed: !1, isShared: !1, at: 0, lastError: ""
};
function resetSessionAfterLiveFailure() {
  session.ready = !1, session.userId = "", session.userToken = "", session.snToken = "", session.seed = null, session.usesSeed = !1, session.at = 0, session.lastError = "", liveResolveCache = {}, clearStoredSession()
}
var queue = [], fastQueue = [], lastCallAt = 0, queueToken = 0, QUEUE_WATCHDOG_MS = 12e3;
function enqueue(e, r) {
  (r ? fastQueue: queue).push(e), drain()
}
function nextJob() {
  return fastQueue.length ? fastQueue.shift(): queue.shift()
}
function releaseQueue(e) {
  e === queueToken && (session.busy = !1, drain())
}
function drain() {
  if (!session.busy && (queue.length || fastQueue.length)) {
    var e = lastCallAt+RATE_MS-Date.now();
    if (e > 0)return queueToken += 1, session.busy = !0, void setTimeout(function() {
      session.busy = !1, drain()
    }, e);
    var r = nextJob(), t = ++queueToken;
    session.busy = !0, lastCallAt = Date.now(), setTimeout(function() {
      t === queueToken && session.busy && (queueToken += 1, session.busy = !1, console.log("[jixen-provider] cola liberada por watchdog: una petición no respondió"), drain())
    }, QUEUE_WATCHDOG_MS), r(function() {
      releaseQueue(t)
    })
  }
}
function deviceDict() {
  var e = {};
  for (var r in DEVICE_FIXED)Object.prototype.hasOwnProperty.call(DEVICE_FIXED, r) && (e[r] = DEVICE_FIXED[r]);
  return e.apkVersion = APK_VERSION, e.sysVersion = SPKG_VER, e.appId = APP_ID, e.sn = session.sn, e
}
var preferredHost = "", HOST_TIMEOUT = 6e3, HOST_HEDGE = 1500, HTTP_FALLBACK_DELAY = 1200;
function hostOrder() {
  var e = [];
  preferredHost && e.push(preferredHost);
  for (var r = 0;r < HOSTS.length;r++)HOSTS[r] !== preferredHost && e.push(HOSTS[r]);
  return e
}
function post(e, r, t) {
  var n;
  try {
    n = encryptBody(JSON.stringify(r))
  } catch (r) {
    return t(new Error(e+": error cifrando cuerpo: "+r.message))
  }
  var s = hostOrder(), o = 0, i = 0, a = !1, u = null, l = null, d = [];
  function c(e, r) {
    if (!a) {
      a = !0, l && (clearTimeout(l), l = null);
      for (var n = 0;n < d.length;n++)try {
        d[n].abort()
      } catch (e) {}
      t(e, r)
    }
  }
  function f() {
    a || o < s.length || i <= 0 && c(u || new Error(e+": el portal no respondió"))
  }
  function m(r, t, s) {
    var o = "http" === t, l = function() {
      var e, r = crypto.randomBytes(16), t = [];
      for (r[6] = 15&r[6]|64, r[8] = 63&r[8]|128, e = 0;e < 16;e++)t.push((r[e] < 16 ? "0": "")+r[e].toString(16));
      return t.slice(0, 4).join("")+"-"+t.slice(4, 6).join("")+"-"+t.slice(6, 8).join("")+"-"+t.slice(8, 10).join("")+"-"+t.slice(10, 16).join("")
    }(), m = crypto.createHash("md5").update(l+CLIENT_META_SALT).digest("hex"), p = {
      hostname: r, servername: r, rejectUnauthorized: !1, protocol: o ? "http:": "https:", port: o ? 80: 443, agent: upstream.agentFor(!o, r, o ? 80: 443), path: "/api/portalCore/"+e, method: "POST", preferDoh: !0, headers: {
        apk: APP_ID, apkVer: APK_VER_HEADER, spkgVer: SPKG_VER, "X-Request-Trace": l, "X-Client-Meta": m, "User-Agent": USER_AGENT, "Content-Type": CONTENT_TYPE, "Content-Length": Buffer.byteLength(n)
      }
    };
    dnsx.prepare(p, function(t, l) {
      if (!a) {
        if (t)return u = t, i--, void f();var m = !1, p = !1, v = null;try {
          v = (o ? http: https).request(l, function(t) {
            p = !0;var n = [];t.on("data", function(e) {
              n.push(e)
            }), t.on("error", function(e) {
              h(e)
            }), t.on("end", function() {
              if (!m && !a) {
                m = !0;var s, i = Buffer.concat(n).toString("utf8");try {
                  s = JSON.parse(i)
                } catch (n) {
                  return S(new Error(e+": respuesta no JSON ("+t.statusCode+") en "+r))
                } preferredHost = r, o && console.log("[jixen-provider] portal respondió por HTTP plano en "+r+" (TLS/SNI filtrado por el operador)");var u = HOSTS.indexOf(r);u > 0 && (HOSTS.splice(u, 1), HOSTS.unshift(r));var l = void 0 === s.returnCode || null === s.returnCode ? "": String(s.returnCode);if ("" !== l && "0" !== l) {
                  var d = new Error(e+" -> "+l+" "+text(s.errorMessage));return d.portalCode = l, l === GEO_BLOCKED || SESSION_DEAD[l] ? (console.log("[jixen-provider] "+e+": el portal respondió "+l+" ("+(l === GEO_BLOCKED ? "bloqueo regional": "sesión muerta")+"). Rescatando de inmediato..."), c(d)): c(d)
                } if ("string" == typeof s.data && "" !== s.data) {
                  var f, p;try {
                    f = decryptBlob(s.data)
                  } catch (r) {
                    return S(new Error(e+": no se pudo descifrar la respuesta ("+r.message+")"))
                  } try {
                    p = JSON.parse(f)
                  } catch (r) {
                    return S(new Error(e+": respuesta descifrada no JSON"))
                  } return c(null, p)
                } c(null, void 0 !== s.data && null !== s.data ? s.data: s)
              }
            })
          })
        } catch (e) {
          return h(e)
        } d.push(v), v.setTimeout(HOST_TIMEOUT, function() {
          h(new Error(e+": timeout en "+r))
        }), v.on("timeout", function() {
          h(new Error(e+": timeout en "+r))
        }), v.on("error", function(e) {
          h(e)
        }), v.on("close", function() {
          p || h(new Error(e+": conexion cerrada en "+r))
        }), v.write(n), v.end()
      } function h(e) {
        if (!m && !a) {
          m = !0, u && u.portalCode || (u = e);try {
            v && v.abort()
          } catch (e) {} preferredHost === r && (preferredHost = "");var t = HOSTS.indexOf(r);t >= 0 && HOSTS.length > 1 && (HOSTS.splice(t, 1), HOSTS.push(r));try {
            dnsx.clearCache(r)
          } catch (e) {} if (!o && s)try {
            s()
          } catch (e) {} i--, f()
        }
      } function S(e) {
        u = e, preferredHost === r && (preferredHost = "");var t = HOSTS.indexOf(r);if (t >= 0 && HOSTS.length > 1 && (HOSTS.splice(t, 1), HOSTS.push(r)), !o && s)try {
          s()
        } catch (e) {} i--, f()
      }
    })
  }
  function p() {
    if (!(a || o >= s.length)) {
      var e = s[o++], r = !1, t = null;
      i += 2, t = setTimeout(n, HTTP_FALLBACK_DELAY), m(e, "https", n)
    }
    function n() {
      r || a || (r = !0, t && (clearTimeout(t), t = null), m(e, "http"))
    }
  }
  p(), function e() {
    a || o >= s.length || (l = setTimeout(function() {
      l = null, a || (p(), e())
    }, HOST_HEDGE))
  }()
}
function call(e, r, t, n) {
  "function" == typeof t && (n = t, t = {});
  var run = function(s) {
    var o, i = {}; !1 !== t.baseFields && (i.portalCode = PORTAL_CODE, i.userId = session.userId, i.userToken = session.userToken);var a = deviceDict();for (o in a)Object.prototype.hasOwnProperty.call(a, o) && (i[o] = a[o]);for (o in r)Object.prototype.hasOwnProperty.call(r, o) && (i[o] = r[o]);post(e, i, function(o, i) {
      s();var a = o && o.portalCode, u = a && SESSION_DEAD[a], l = "portal200001" === a || /200001|版本已停止使用/i.test(o && o.message || ""), d = o && /未登录|sesi[oó]n|login|token.*expir|invalid.*sn/i.test(o.message || "");if (o && !1 !== t.baseFields && !l && ("aaa100028" === a || "aaa100027" === a || u || d) && !t._sessionRetried)return console.log("[jixen-provider] sesión no iniciada ("+(a || o.message)+")."+(session.usesSeed ? " La semilla prestada caducó: reintentando activación real...": " Renovando sesión limpia...")), SESSION_DEAD[a] && session.usesSeed && session.seed && markSeedDead(session.seed), session.ready = !1, session.userId = "", session.userToken = "", session.snToken = "", session.seed = null, session.usesSeed = !1, session.at = 0, ensureSession(function(s) {
        if (s)return n(o);t._sessionRetried = !0, call(e, r, t, n)
      });if (o && !1 !== t.baseFields && (a === GEO_BLOCKED || l || u || d) && (t._seedTries || 0) < SEED_RESCUE_ROUNDS) {
        (SESSION_DEAD[a] || l) && session.usesSeed && session.seed && markSeedDead(session.seed);var c = t._seedTried || {};return session.usesSeed && session.seed && (c[seedIdentity(session.seed)] = !0), rescueSeed(c, function(s, i) {
          if (!i)return t._sharedRetried ? (session.ready = !1, session.userId = "", session.userToken = "", session.snToken = "", session.seed = null, session.usesSeed = !1, session.at = 0, clearStoredSession(), n(o)): (t._sharedRetried = !0, loginSharedAccount(function(s) {
            return s ? (session.ready = !1, session.userId = "", session.userToken = "", session.snToken = "", session.seed = null, session.usesSeed = !1, session.at = 0, clearStoredSession(), n(o)): call(e, r, t, n)
          }));t._seedTried = c, t._seedTries = (t._seedTries || 0)+1, t._sessionRetried = !1, console.log("[jixen-provider] "+(a || "sesión caída")+": probando otra semilla ("+t._seedTries+"/"+SEED_RESCUE_ROUNDS+")"), call(e, r, t, n)
        })
      } o && (l || u) && (session.usesSeed || session.ready) && (session.ready = !1, session.userId = "", session.userToken = "", session.snToken = "", session.seed = null, session.usesSeed = !1, session.at = 0, clearStoredSession()), n(o, i)
    })
  };
  if ((t = t || {}).parallel) return void run(function() {});
  enqueue(run, t.urgent);
}
var seedPool = [], seedsAt = 0, seedInflight = !1, seedWaiters = [], lastSeedFailure = 0, lastSeedError = "", deadSeeds = {};
function writeJsonSafe(e, r) {
  try {
    fs.writeFileSync(e, JSON.stringify(r))
  } catch (e) {}
}
var SESSION_FILE = path.join(DATA_DIR, "jixen-session.json"), SESSION_FILE_MS = 216e5;
function saveStoredSession() {
  session.userId && session.userToken && (session.usesSeed || writeJsonSafe(SESSION_FILE, {
    sn: session.sn, userId: session.userId, userToken: session.userToken, snToken: session.snToken, isShared: !!session.isShared, at: session.at || Date.now()
  }))
}
function loadStoredSession() {
  try {
    var e = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
    return!!(e && e.userId && e.userToken && e.at) && (!(Date.now()-Number(e.at) > SESSION_FILE_MS) && (!SESSION_DEAD[e.userId] && (session.sn = String(e.sn || ""), session.userId = String(e.userId), session.userToken = String(e.userToken), session.snToken = String(e.snToken || ""), session.seed = null, session.usesSeed = !1, session.isShared = !!e.isShared, session.at = Number(e.at) || Date.now(), session.ready = !0, !0)))
  } catch (e) {
    return!1
  }
}
function clearStoredSession() {
  try {
    fs.unlinkSync(SESSION_FILE)
  } catch (e) {}
}
function setManualSession(e) {
  return!!(e && e.userId && e.userToken) && (session.userId = String(e.userId).trim(), session.userToken = String(e.userToken).trim(), session.sn = String(e.sn || session.sn || "").toLowerCase(), session.snToken = "", session.seed = null, session.usesSeed = !1, session.isShared = !1, session.at = Date.now(), session.ready = !0, session.lastError = "", saveStoredSession(), console.log("[jixen-provider] sesión manual configurada: userId="+session.userId), !0)
}
function loginSharedAccount(e) {
  e = e || function() {};
  var r = crypto.createHash("md5").update(SHARED_PASSWORD_RAW+SHARED_PASSWORD_SALT).digest("hex");
  call("v8/login", {
    accountType: "2", userName: SHARED_EMAIL, password: r, type: "1", macAddr: FIXED_MAC, areaCode: "", verificationCode: "", verificationToken: "", matadata: "", signdata: "", channel: "default"
  }, {
    baseFields: !1, urgent: !0
  }, function(r, t) {
    if (r)return e(r);var n = trim(t && t.userId), s = trim(t && t.userToken);if (!n || !s)return e(new Error("login sin credenciales"));sessionActTries = 0, session.userId = n, session.userToken = s, session.jwtToken = trim(t && t.jwtToken || ""), session.sn = trim(t && t.sn || session.sn || "").toLowerCase(), session.ready = !0, session.seed = null, session.usesSeed = !1, session.isShared = !0, session.at = Date.now(), session.lastError = "", saveStoredSession(), console.log("[jixen-provider] sesión iniciada exitosamente con cuenta compartida de Kino (protección nocturna)"), e(null, session)
  })
}
function resetIdentity(e) {
  e = e || function() {}, console.log("[jixen-provider] ejecutando reseteo profundo de identidad (estilo Patch NF)..."), clearStoredSession(), deadSeeds = {};
  try {
    fs.unlinkSync(SEED_DEAD_FILE)
  } catch (e) {}
  session.ready = !1, session.userId = "", session.userToken = "", session.jwtToken = "", session.snToken = "", session.sn = "", session.seed = null, session.usesSeed = !1, session.isShared = !1, session.at = 0, session.lastError = "", sessionActTries = 0, liveResolveCache = {}, carriedLiveSeed = null, liveRotations = {}, ensureSession(function(r, t) {
    if (r)return e(r);e(null, {
      ok: !0, userId: t.userId, sn: t.sn, usesSeed: !!t.usesSeed, isShared: !!t.isShared
    })
  })
}
function seedIdentity(e) {
  var r = trim(e && e.userToken);
  return trim(e && e.sn)+"|"+r.slice(-6)
}
function seedIsDead(e) {
  var r = deadSeeds[seedIdentity(e)];
  return"number" == typeof r && Date.now()-r < DEAD_SEED_MS
}
function markSeedDead(e) {
  var r = seedIdentity(e);
  if (r && "|" !== r) {
    deadSeeds[r] = Date.now();
    var t, n = [];
    for (t in deadSeeds)Object.prototype.hasOwnProperty.call(deadSeeds, t) && n.push(t);
    n.sort(function(e, r) {
      return deadSeeds[r]-deadSeeds[e]
    });
    for (var s = {}, o = 0;o < n.length && o < SEED_MAX;o++)s[n[o]] = deadSeeds[n[o]];
    writeJsonSafe(SEED_DEAD_FILE, deadSeeds = s), console.log("[jixen-provider] semilla marcada como muerta: "+r.slice(0, 16))
  }
}
function usableSeeds(e) {
  for (var r = [], t = [], n = 0;n < seedPool.length;n++) {
    var s = seedPool[n];
    s && trim(s.userId) && trim(s.userToken) && !seedIsDead(s) && (t.push(s), "number" == typeof s.exp && s.exp > 0 && 1e3*s.exp-Date.now() < SEED_MIN_LIFE_MS || r.push(s))
  }
  return r.length ? r: e ? t: []
}
function storeSeeds(e) {
  for (var r = Date.now(), t = seedPool || [], n = (e || []).concat(t), s = {}, o = [], i = [], a = 0;a < n.length;a++) {
    var u = n[a];
    if (u && trim(u.userId) && trim(u.userToken)) {
      var l = trim(u.userId)+"|"+trim(u.userToken).slice(-6);
      if (s[l])continue;
      s[l] = !0;
      var d = "number" == typeof u.exp && u.exp > 0 ? u.exp: 0, c = {
        userId: trim(u.userId), userToken: trim(u.userToken), sn: trim(u.sn || "").toLowerCase()
      };
      u.customer && (c.customer = trim(u.customer)), u.jwtToken && (c.jwtToken = trim(u.jwtToken)), d && (c.exp = d), d && 1e3*d-r < SEED_MIN_LIFE_MS ? i.push(c): o.push(c)
    }
  }
  for (var f = o.length >= SEED_MAX ? o: o.concat(i), m = f.length-1;m > 0;m--) {
    var p = Math.floor(Math.random()*(m+1)), v = f[m];
    f[m] = f[p], f[p] = v
  }
  seedPool = f.slice(0, SEED_MAX), writeJsonSafe(SEED_FILE, {
    at: seedsAt = r, seeds: seedPool
  })
}
var kinoBearer = KINO_BEARER_DEFAULT;
try {
  var _kbf = JSON.parse(fs.readFileSync(KINO_BEARER_FILE, "utf8"));
  _kbf && _kbf.bearer && "string" == typeof _kbf.bearer && (kinoBearer = _kbf.bearer.trim())
} catch (e) {}
function setKinoBearer(e) {
  e && "string" == typeof e && (kinoBearer = e.trim(), writeJsonSafe(KINO_BEARER_FILE, {
    bearer: kinoBearer
  }), console.log("[jixen-provider] bearer actualizado"))
}
function fetchKinoSeed(e) {
  if (!kinoBearer)return e(new Error("sin bearer"));
  var r = url.parse(KINO_SEED_URL);
  r.method = "GET", r.rejectUnauthorized = !1, r.headers = {
    Authorization: "Bearer "+kinoBearer, "Content-Type": "application/json", "X-Plugin-Version": "3.1.1", "User-Agent": "okhttp/4.12.0"
  }, dnsx.prepare(r, function(r, t) {
    if (r)return e(r);var n;t.rejectUnauthorized = !1;try {
      n = https.request(t, function(r) {
        if (200 !== r.statusCode)return r.resume(), e(new Error("kino seed HTTP "+r.statusCode));var t = [];r.on("data", function(e) {
          t.push(e)
        }), r.on("error", function(r) {
          e(r)
        }), r.on("end", function() {
          var r;try {
            r = JSON.parse(Buffer.concat(t).toString("utf8"))
          } catch (r) {
            return e(r)
          } var n = r && r.seed;if (!n || !n.userId || !n.userToken)return e(new Error("kino seed inválido"));var s = r.expires_at ? Math.floor(r.expires_at/1e3): Math.floor(Date.now()/1e3+28800), o = {
            userId: String(n.userId).trim(), userToken: String(n.userToken).trim(), sn: String(n.sn || "").trim().toLowerCase(), customer: String(n.customer || "").trim(), jwtToken: String(n.jwtToken || "").trim(), exp: s
          };e(null, [o])
        })
      })
    } catch (r) {
      return e(r)
    } n.on("error", function(r) {
      e(r)
    }), n.setTimeout(6e3, function() {
      n.abort(), e(new Error("timeout kino seed"))
    }), n.end()
  })
}
function refreshSeeds(e) {
  if (e = e || function() {}, seedInflight)seedWaiters.push(e);
  else {
    var r = Date.now();
    if (seedPool.length && seedsAt && r-seedsAt < SEED_REFRESH_COOLDOWN_MS)return e(null, !1);
    if (lastSeedFailure && r-lastSeedFailure < SEED_FAILED_COOLDOWN_MS)return e(null, !1);
    seedInflight = !0;
    var t = function(r) {
      seedInflight = !1, lastSeedFailure = r ? Date.now(): 0, lastSeedError = r ? r.message || "error": "";
      var t = seedWaiters.slice();
      seedWaiters = [], e(r || null, !r);
      for (var n = 0;n < t.length;n++)try {
        t[n](r || null, !r)
      } catch (e) {}
    };
    fetchKinoSeed(function(e, r) {
      if (!e && r && r.length)return storeSeeds(r), console.log("[jixen-provider] semilla fresca obtenida vía backend oficial Kino (8h)"), t(null);e && console.log("[jixen-provider] kino seed no disponible ("+(e.message || e)+"), recurriendo a GitHub");var a = 0, o = null; !function l() {
        if (a >= SEED_URLS.length)return errorRing && errorRing.record("provider.seeds", o || "semillas no disponibles"), t(o || new Error("semillas no disponibles"));var n = SEED_URLS[a++], s;n = n+(-1 === n.indexOf("?") ? "?": "&")+"_t="+Date.now(), (s = url.parse(n)).method = "GET", s.rejectUnauthorized = !1, s.headers = {
          "User-Agent": "Jixen/1.0"
        }, dnsx.prepare(s, function(e, r) {
          if (e)return o = e, l();var n;r.rejectUnauthorized = !1;try {
            n = https.request(r, function(e) {
              if (200 !== e.statusCode)return e.resume(), o = new Error("semillas HTTP "+e.statusCode), l();var r = [];e.on("data", function(e) {
                r.push(e)
              }), e.on("error", function(e) {
                o = e, l()
              }), e.on("end", function() {
                var e;try {
                  e = JSON.parse(Buffer.concat(r).toString("utf8"))
                } catch (e) {
                  return o = e, l()
                } var n = e && e.seeds ? e.seeds: e;if (!n || !n.length)return o = new Error("lista de semillas vacía"), l();storeSeeds(n), console.log("[jixen-provider] semillas actualizadas ("+seedPool.length+")"), t(null)
              })
            })
          } catch (e) {
            return o = e, l()
          } n.on("error", function(e) {
            o = e, l()
          }), n.setTimeout(6e3, function() {
            n.abort(), o = new Error("timeout de semillas"), l()
          }), n.end()
        })
      }()
    })
  }
}
function pickSeed(e) {
  var r = usableSeeds();
  if (r.length || (r = usableSeeds(!0)), !r.length && seedPool && seedPool.length) {
    console.log("[jixen-provider] purgando deadSeeds: recuperando pool completo de semillas ("+seedPool.length+")"), deadSeeds = {};
    try {
      fs.unlinkSync(SEED_DEAD_FILE)
    } catch (e) {}
    r = usableSeeds(!0)
  }
  if (!r.length)return null;
  for (var t = r.length-1;t > 0;t--) {
    var n = Math.floor(Math.random()*(t+1)), s = r[t];
    r[t] = r[n], r[n] = s
  }
  for (var o = 0;o < r.length;o++)if (!e[seedIdentity(r[o])])return r[o];
  return null
}
function adoptSeed(e) {
  e = e || {}, session.userId = trim(e.userId), session.userToken = trim(e.userToken), session.sn = trim(e.sn).toLowerCase(), session.snToken = "", session.ready = !0, session.seed = e, session.usesSeed = !0, session.at = Date.now(), session.lastError || (session.lastError = "activación real no disponible: usando semilla"), saveStoredSession()
}
function rescueSeed(e, r) {
  e = e || {};
  var t = Date.now(), n = function() {
    var t = pickSeed(e);
    return t ? (e[seedIdentity(t)] = !0, adoptSeed(t), r(null, t)): r(new Error("sin semillas disponibles"))
  };
  if (seedPool.length && seedsAt && t-seedsAt < SEED_POOL_FRESH_MS && usableSeeds().length >= SEED_LOW_POOL)return n();
  refreshSeeds(function() {
    n()
  })
}
!function() {
  try {
    var e = JSON.parse(fs.readFileSync(SEED_FILE, "utf8")), r = e && e.seeds ? e.seeds: e;
    r && r.length && (seedPool = r), e && "number" == typeof e.at && (seedsAt = e.at)
  } catch (e) {}
  if (!seedPool || !seedPool.length)try {
    var t = path.join(__dirname, "seeds-fallback.json"), n = JSON.parse(fs.readFileSync(t, "utf8")), s = n && n.seeds ? n.seeds: n;
    s && s.length && (seedPool = s, seedsAt = 0, console.log("[jixen-provider] semillas iniciales cargadas desde fallback local: "+seedPool.length))
  } catch (e) {}
  try {
    var o = JSON.parse(fs.readFileSync(SEED_DEAD_FILE, "utf8"));
    o && "object" == typeof o && (deadSeeds = o)
  } catch (e) {}
  try {
    loadStoredSession() && console.log("[jixen-provider] sesión restaurada desde /tmp (arranque rápido)")
  } catch (e) {}
  setTimeout(function() {
    try {
      refreshSeeds(function(e, r) {
        !e && r && console.log("[jixen-provider] pool inicial de semillas descargado: "+seedPool.length)
      })
    } catch (e) {}
  }, 2e3);
  var i = setInterval(function() {
    (usableSeeds().length < SEED_LOW_POOL || Date.now()-seedsAt > 108e5) && refreshSeeds(function() {})
  }, 9e5);
  i && i.unref && i.unref()
}();
var sessionStarting = !1, sessionActTries = 0, sessionWaiters = [];
/* Tras una activación anónima nueva, reclamar la prueba gratuita de 3 días.
   El portal entrega una cuenta nueva por identidad; sin este paso la cuenta
   queda con "Membresía ha vencido" y remainingDays=0. */
function claimTrialAfterActivation(e, r) {
  e && e.userId && e.userToken && !e.usesSeed && !e.isShared ? call("v2/getFree", {}, {
    _sessionRetried: !0, _seedTries: SEED_RESCUE_ROUNDS, _sharedRetried: !0
  }, function(t, n) {
    t ? console.log("[jixen-provider] prueba gratuita no reclamada: " + (t.message || t)): console.log("[jixen-provider] prueba gratuita reclamada: " + (n && n.authDays || 0) + " días (userId=" + e.userId + ")"), r()
  }) : r()
}
function ensureSession(e) {
  e = e || function() {};
  var r = Date.now();
  if (session.ready && session.userId && session.userToken) {
    if (!session.at || r-session.at < SESSION_MAX_AGE_MS)return e(null, session);
    console.log("[jixen-provider] sesión superó 6 horas en memoria. Renovando sesión preventiva..."), session.ready = !1
  }
  if (sessionWaiters.push(e), !sessionStarting) {
    sessionStarting = !0, session.ready = !1;
    var t, n = {};
    for (t in FINGERPRINT_FIXED)Object.prototype.hasOwnProperty.call(FINGERPRINT_FIXED, t) && (n[t] = FINGERPRINT_FIXED[t]);
    n.androidId = randomHex(8), n.cpuId = randomHex(8), n.serialNumber = randomHex(8), n.etheMac = randomHex(6).replace(/(..)(?=.)/g, "$1:"), n.gatewayMac = randomHex(6).replace(/(..)(?=.)/g, "$1:"), n.wifiMac = randomHex(6).replace(/(..)(?=.)/g, "$1:"), call("v3/snToken", n, {
      baseFields: !1, urgent: !0
    }, function(e, r) {
      if (e)return s(e, "v3/snToken");var t = trim(r && r.snToken);if (!t)return i(new Error("el portal no devolvió snToken"));var n = r && trim(r.sn);n || (n = crypto.createHash("md5").update(t+SNTOKEN_SALT).digest("hex")), session.snToken = t, session.sn = String(n).toLowerCase(), call("v8/active", {
        snToken: t, authVersion: "", authCode: "", preCode: "", macAddr: FIXED_MAC, reserve1: "", openNum: 4, channel: "default", matadata: "", signdata: ""
      }, {
        baseFields: !1, urgent: !0
      }, function(e, r) {
        return e ? s(e, "v8/active"): (sessionActTries = 0, session.userId = trim(r && r.userId), session.userToken = trim(r && r.userToken), session.userToken ? (session.ready = !0, session.seed = null, session.usesSeed = !1, session.at = Date.now(), session.lastError = "", saveStoredSession(), void claimTrialAfterActivation(session, function() { o(null, session) })): i(new Error("el portal no activó el dispositivo")))
      })
    })
  }
  function s(e, r) {
    if (session.lastError = r+": "+(e && e.message || "sin respuesta"), errorRing && errorRing.record("provider.session", session.lastError), e && e.portalCode)return i(e);
    if (sessionActTries >= 2)return console.log("[jixen-provider] "+r+" falló 2 veces por red ("+(e && e.message)+"). Pasando a rescate por semillas..."), i(e);
    sessionActTries++, console.log("[jixen-provider] "+r+" no respondió por red ("+(e && e.message)+"). Reintentando ("+sessionActTries+"/2) por otro host..."), HOSTS.length > 1 && HOSTS.push(HOSTS.shift());
    try {
      dnsx.clearCache()
    } catch (e) {}
    setTimeout(function() {
      sessionStarting = !1, ensureSession(function() {})
    }, 400)
  }
  function o(e, r) {
    sessionStarting = !1;
    var t = sessionWaiters.slice();
    sessionWaiters = [];
    for (var n = 0;n < t.length;n++)try {
      t[n](e, r)
    } catch (e) {}
  }
  function i(e) {
    var r = {};
    e && (session.lastError = e && e.message || session.lastError), session.usesSeed && session.seed && (r[seedIdentity(session.seed)] = !0), loginSharedAccount(function(t, n) {
      if (!t && n && n.userToken)return sessionActTries = 0, o(null, session);rescueSeed(r, function(r, t) {
        if (!t)return console.log("[jixen-provider] sin semilla utilizable: "+(e && e.message)), sessionActTries = 0, o(e);console.log("[jixen-provider] sesión por semilla "+seedIdentity(t).slice(0, 16)+" (bloqueo regional)"), o(null, session)
      })
    })
  }
}
function itemFromAsset(e, r, t) {
  if (!e || "" === trim(e.contentId))return null;
  var n = trim(e.programType) || "movie", s = "teleplay" === n || "series" === n || e.volumnCount && parseInt(e.volumnCount, 10) > 1;
  return {
    id: trim(e.contentId), title: text(e.name || e.title), category: r || "", kind: t || (s ? "serie": "película"), score: void 0 === e.score || null === e.score || "" === e.score ? "—": text(e.score), year: trim(e.releaseTime || e.releaseDate) ? trim(e.releaseTime || e.releaseDate).slice(0, 4): "—", duration: text(e.duration), genres: genresOf(e), director: text(e.director), actors: text(e.actorDisplay || e.actors), synopsis: text(e.description || e.synopsis), poster: imageOf(e, "icon") || imageOf(e, "poster"), landscape: imageOf(e, "poster") || imageOf(e, "stage"), backdrop: imageOf(e, "stage") || imageOf(e, "poster"), type: s ? "teleplay": n, alias: text(e.alias), country: trim(e.originalCountry || e.country), releaseDate: trim(e.releaseTime || e.releaseDate), tagline: trim(e.viewPoint || e.tagline), volumeCount: void 0 === e.volumnCount || null === e.volumnCount ? parseInt(e.volumeCount, 10) || 0: parseInt(e.volumnCount, 10) || 0, updateCount: void 0 === e.updateCount || null === e.updateCount ? 0: parseInt(e.updateCount, 10) || 0, moreAudio: void 0 !== e.moreAudio ? e.moreAudio: 0, moreSubtitle: void 0 !== e.moreSubtitle ? e.moreSubtitle: 0, row: "", streamUrl: "", portal: !0
  }
}
var treeCache = {}, itemCache = {}, searchCache = {}, slbCache = null;
function pruneCache(e, r, t) {
  if (e) {
    var n, s, o, i, a = Date.now(), u = Object.keys(e), l = [];
    for (n = 0;n < u.length;n++)i = (o = e[s = u[n]]) && "object" == typeof o && o.at ? o.at: o && o._at ? o._at: 0, t && i && a-i > t ? delete e[s]: l.push({
      key: s, at: i
    });
    if (r && l.length > r) {
      l.sort(function(e, r) {
        return e.at-r.at
      });
      var d = l.length-r;
      for (n = 0;n < d;n++)delete e[l[n].key]
    }
  }
}
function remember(e) {
  e && e.id && (e._at || (e._at = Date.now()), itemCache[e.id] = e, pruneCache(itemCache, 300, 0))
}
function itemsFromTree(e, r) {
  var t = e && e.recommendList, n = [], s = ROOT_CATEGORY[r] || "";
  if (!t || !t.length)return n;
  for (var o = 0;o < t.length;o++) {
    var i = t[o], a = i && i.assetList;
    if (a && a.length)for (var u = 0;u < a.length;u++) {
      var l = itemFromAsset(a[u], s, null);
      l && (l.row = text(i.name), "free" === r && /free\.kids/i.test(l.row) && -1 === l.category.indexOf("infantil") && (l.category += ",infantil"), n.push(l), remember(l))
    }
  }
  return n
}
var swrSaveTimer = null, SWR_STALE_TTL = 864e5, LIVE_FRESH_TTL = 3e5, treeRefreshing = {}, enrichRunning = {}, liveListCache = {}, liveListRefreshing = {}, swrStats = {
  homeHits: 0, homeBgRefreshes: 0, liveHits: 0, liveBgRefreshes: 0, savedAt: 0
};
function swrFilePath() {
  return path.join(DATA_DIR, "jixen-swr-cache.json")
}
function scheduleSwrSave() {
  swrSaveTimer || (swrSaveTimer = setTimeout(function() {
    swrSaveTimer = null;var e = {
      savedAt: Date.now(), tree: {}, live: {}
    }, r = Object.keys(treeCache), t = Date.now(), n = 0;for (n = 0;n < r.length;n++) {
      var s = r[n], o = treeCache[s];o && o.items && o.items.length && t-o.at < SWR_STALE_TTL && (e.tree[s] = o)
    } var i = Object.keys(liveListCache);for (n = 0;n < i.length;n++) {
      var a = i[n], u = liveListCache[a];u && u.channels && u.channels.length && t-u.at < SWR_STALE_TTL && (e.live[a] = u)
    } fs.writeFile(swrFilePath(), JSON.stringify(e), "utf8", function(r) {
      r || (swrStats.savedAt = e.savedAt)
    })
  }, 1200))
}
!function() {
  try {
    var e = JSON.parse(fs.readFileSync(swrFilePath(), "utf8")), r = Date.now(), t = 0;
    if (e && e.tree) {
      var n = Object.keys(e.tree);
      for (t = 0;t < n.length;t++) {
        var s = n[t], o = e.tree[s];
        o && o.items && o.items.length && r-(o.at || 0) < SWR_STALE_TTL && (treeCache[s] = o)
      }
    }
    if (e && e.live) {
      var i = Object.keys(e.live);
      for (t = 0;t < i.length;t++) {
        var a = i[t], u = e.live[a];
        if (u && u.channels && u.channels.length && r-(u.at || 0) < SWR_STALE_TTL) {
          liveListCache[a] = u;
          for (var l = 0;l < u.channels.length;l++) {
            var d = u.channels[l];
            d && d.channelCode && (liveChannelCache[d.channelCode] = {
              at: u.at || r, channel: d
            })
          }
        }
      }
    }
    e && e.savedAt && (swrStats.savedAt = e.savedAt)
  } catch (e) {}
}();
function fetchHomeFresh(e, r, t) {
  ensureSession(function(n) {
    if (n)return t(n);call("getNextColumns", {
      columnCode: ROOT_CODES[e], pageNum: r, pageSize: 60, version: ""
    }, {
      parallel: !0
    }, function(n, s) {
      if (n)return t(n);var o = itemsFromTree(s, e), key = e+":"+r;if (o && o.length) {
        treeCache[key] = {
          at: Date.now(), items: o
        }, pruneCache(treeCache, 32, SWR_STALE_TTL), scheduleSwrSave(), t(null, {
          root: e, pageNum: r, items: o, cached: !1
        });if (!enrichRunning[key]) {
          enrichRunning[key] = !0, enrichCatalog(e, o, function(t2) {
            enrichRunning[key] = !1, t2 && t2.length >= o.length && (treeCache[key] = {
              at: Date.now(), items: t2
            }, pruneCache(treeCache, 32, SWR_STALE_TTL), scheduleSwrSave())
          })
        } return
      } if (moviezone)return moviezone.home(e, r, function(n, s) {
        if (!n && s && s.items && s.items.length)return t(null, s);enrichCatalog(e, o, function(t2) {
          treeCache[key] = {
            at: Date.now(), items: t2
          }, pruneCache(treeCache, 32, SWR_STALE_TTL), scheduleSwrSave(), t(null, {
            root: e, pageNum: r, items: t2, cached: !1
          })
        })
      });enrichCatalog(e, o, function(t2) {
        treeCache[key] = {
          at: Date.now(), items: t2
        }, pruneCache(treeCache, 32, SWR_STALE_TTL), scheduleSwrSave(), t(null, {
          root: e, pageNum: r, items: t2, cached: !1
        })
      })
    })
  })
}
function home(e, r, t) {
  "function" == typeof e ? (t = e, e = "movies", r = 1): "function" == typeof r && (t = r, r = 1), e = ROOT_CODES[e] ? e: "movies", (r = parseInt(r, 10) || 1) < 1 && (r = 1), t = "function" == typeof t ? t: function() {};
  var n = e+":"+r, s = treeCache[n], now = Date.now();
  if (s && s.items && s.items.length && now-s.at < TREE_TTL)return t(null, {
    root: e, pageNum: r, items: s.items, cached: !0
  });
  if (s && s.items && s.items.length && now-s.at < SWR_STALE_TTL)return swrStats.homeHits++, t(null, {
    root: e, pageNum: r, items: s.items, cached: !0, stale: !0
  }), void (treeRefreshing[n] || (treeRefreshing[n] = !0, swrStats.homeBgRefreshes++, fetchHomeFresh(e, r, function() {
    treeRefreshing[n] = !1
  })));
  var o = !1, i = function(e2, r2) {
    o || (o = !0, l && (clearTimeout(l), l = null), r2 && r2.items && r2.items.length && (treeCache[n] = {
      at: Date.now(), items: r2.items
    }, pruneCache(treeCache, 32, SWR_STALE_TTL), scheduleSwrSave()), t(e2, r2))
  }, a = function(t2) {
    if (moviezone)return moviezone.home(e, r, function(r2, n2) {
      if (!r2 && n2 && n2.items && n2.items.length)return console.log("[jixen-provider] usando respaldo MovieZone para "+e), i(null, n2);i(t2)
    });
    i(t2)
  }, u = function() {
    o || (sessionStarting ? l = setTimeout(u, 4500): moviezone && (console.log("[jixen-provider] portal demoró >4.5s para "+e+", usando respaldo rápido"), moviezone.home(e, r, function(e2, r2) {
      if (!e2 && r2 && r2.items && r2.items.length)return i(null, r2)
    })))
  }, l = setTimeout(u, 4500);
  fetchHomeFresh(e, r, function(e2, r2) {
    return e2 ? a(e2): void i(null, r2)
  })
}
var ROOT_SEEDS = {
  movies: [{
    q: "2026", row: "Novedades 2026"
  }, {
    q: "2025", row: "Novedades 2025"
  }, {
    q: "disney", row: "Disney Movie"
  }, {
    q: "marvel", row: "Colección de Marvel"
  }], series: [{
    q: "disney", row: "Disney Series"
  }, {
    q: "netflix", row: "Netflix Series"
  }, {
    q: "hbo", row: "Series HBO"
  }], kids: [{
    q: "disney", row: "Disney Movie"
  }, {
    q: "animacion", row: "Película de Animación"
  }], anime: [{
    q: "anime", row: "Anime Asiático"
  }, {
    q: "naruto", row: "Serie de Anime"
  }], featured: [{
    q: "2026", row: "Novedades 2026"
  }, {
    q: "2025", row: "Novedades 2025"
  }]
};
function enrichCatalog(e, r, t) {
  var n = ROOT_SEEDS[e];
  if (!n || !n.length)return t(r || []);
  for (var s = {}, o = r ? r.slice(): [], i = ROOT_CATEGORY[e] || "", a = 0;a < o.length;a++)o[a] && o[a].id && (s[o[a].id] = !0);
  if (o.length >= 90)return t(o);
  var u = 0, l = function() {
    if (u >= n.length || o.length >= 90)return t(o);
    var r = n[u++];
    search(r.q, 1, function(t, n) {
      if (!t && n && n.items && n.items.length)for (var a = 0;a < n.items.length && !(o.length >= 90);a++) {
        var u = n.items[a];if (u && u.id && !s[u.id]) {
          if ("movies" === e && "teleplay" === u.type)continue;if ("series" === e && "movie" === u.type)continue; !i || u.category && -1 !== u.category.indexOf(i) || (u.category = i), u.row || (u.row = r.row), s[u.id] = !0, o.push(u)
        }
      } setTimeout(l, 30)
    })
  };
  l()
}
function search(e, r, t) {
  "function" == typeof r && (t = r, r = 1), t = "function" == typeof t ? t: function() {};
  var n = trim(e);
  if (!n)return t(null, {
    items: []
  });
  var s = Math.max(1, parseInt(r, 10) || 1), o = n.toLowerCase()+":p"+s, i = searchCache[o];
  if (i && Date.now()-i.at < SEARCH_TTL)return t(null, {
    items: i.items, cached: !0
  });
  var a = function(e) {
    if (moviezone)return moviezone.search(n, s, function(r, s) {
      if (!r && s && s.items && s.items.length)return console.log("[jixen-provider] usando búsqueda MovieZone para "+n), t(null, s);t(e)
    });
    t(e)
  };
  ensureSession(function(e) {
    if (e)return a(e);call("v3/searchByName", {
      value: n, type: "1", columnId: "", filter: "", pageNum: s, pageSize: 50
    }, function(e, r) {
      if (e)return a(e);var i = r && r.searchItemList, u = [], l = {};if (i && i.length)for (var d = 0;d < i.length;d++) {
        var c = i[d] && i[d].itemList;if (c && c.length)for (var f = 0;f < c.length;f++) {
          var m = itemFromAsset(c[f], "", null);m && !l[m.id] && (l[m.id] = !0, u.push(m), remember(m))
        }
      } if ((!u || !u.length) && moviezone)return moviezone.search(n, s, function(e, s) {
        if (!e && s && s.items && s.items.length)return console.log("[jixen-provider] portal sin resultados, usando búsqueda MovieZone para "+n), t(null, s);searchCache[o] = {
          at: Date.now(), items: u
        }, pruneCache(searchCache, 16, SEARCH_TTL), t(null, {
          items: u, total: r && r.totalSize, cached: !1
        })
      });searchCache[o] = {
        at: Date.now(), items: u
      }, pruneCache(searchCache, 16, SEARCH_TTL), t(null, {
        items: u, total: r && r.totalSize, cached: !1
      })
    })
  })
}
function detail(e, r, t) {
  var n = trim(e);
  return n ? moviezone && moviezone.isMovieZoneId(n) ? moviezone.detail(n, r): void ensureSession(function(e) {
    if (e)return r(e);var s = itemCache[n] || null, o = s && ("serie" === s.kind || "teleplay" === s.type || s.episodes && s.episodes.length) ? "0": "1", i = function(e, o) {
      call("v4/getItemData", {
        contentId: n, type: e, sortType: "0", language: "en", macAddr: FIXED_MAC
      }, function(a, u) {
        if (a && !o)return i("1" === e ? "0": "1", !0);var l = itemCache[n] || s || null;if (a)return t || a.portalCode || /portal\d+/i.test(a.message || "") ? a.portalCode || /portal/i.test(a.message) ? r(null, {
          item: l || {
            id: n, title: "", kind: "película", episodes: [], seasons: [], portal: !0
          }, episodes: [], seasons: []
        }): r(a): (console.log("[jixen-provider] reintentando detalle tras error temporal: "+a.message), setTimeout(function() {
          detail(n, r, !0)
        }, 900));var d = u && u.assetData;if (!d)return l ? r(null, {
          item: l, episodes: [], seasons: []
        }): r(new Error("el portal no devolvió datos del título"));var c = itemFromAsset(d, l ? l.category: "", null);l && (c.row = l.row, c.category = l.category), remember(c);var f = [], m = d.simpleProgramList;if (m && m.length)for (var p = 0;p < m.length;p++) {
          var v = m[p];v && f.push({
            id: trim(v.contentId), title: text(v.name), name: text(v.name), number: void 0 === v.seriesNumber || null === v.seriesNumber ? p+1: v.seriesNumber, duration: text(v.duration), quality: text(v.quality), picture: text(v.picture || v.pic || v.image || v.cover || v.posterUrl || v.poster), description: text(v.description || v.desc || v.synopsis || v.shortDescription || v.introduce)
          })
        } var h = [], S = d.sameSeasonSeriesList;if (S && S.length)for (var g = 0;g < S.length;g++)S[g] && trim(S[g].contentId) && h.push({
          id: trim(S[g].contentId), number: S[g].seasonNumber
        });r(null, {
          item: c, episodes: f, seasons: h
        })
      })
    };i(o, !1)
  }): r(new Error("falta contentId"))
}
function slbBean() {
  return {
    hasPay: "0", userIdentity: "1", type: "merge", appVer: APK_VERSION, lang: "es", encMediaSupported: 1, liveCodeList: ["masnew_live"], appParams: "", reserve1: FIXED_RESERVE1, pipFlag: "0"
  }
}
function isCfl(e) {
  for (var r = e.slice(e.lastIndexOf("?")+1).split("&"), t = 0;t < r.length;t++)if ("sign_type=cfl" === trim(r[t]))return!0;
  return!1
}
function withScheme(e) {
  var r = trim(e).replace(/\/+$/, "");
  return r = r.replace(/^http:\/\//i, "https://"), /^https:\/\//.test(r) ? r: "https://"+r
}
function vodCdns(e) {
  var r = [], t = e && e.cdn_list;
  if (!t || !t.length)return r;
  for (var n = 0;n < t.length;n++) {
    var s = t[n];
    if (s && "vod" === trim(s.tag))for (var o = s.url_list || [], i = 0;i < o.length;i++) {
      var a = o[i], u = trim(a && a.url);
      if ((isCfl(u) || "cfl" === trim(a && a.sign_type)) && "free" === trim(a && a.tag)) {
        var l = [withScheme(s.main_addr)], d = trim(s.spared_addr);
        d && -1 === l.indexOf(withScheme(d)) && l.push(withScheme(d)), r.push({
          bases: l, auth: u
        });
        break
      }
    }
  }
  if (!r.length)for (var c = 0;c < t.length;c++) {
    var f = t[c];
    if (f && "vod" === trim(f.tag))for (var m = f.url_list || [], p = 0;p < m.length;p++) {
      var v = m[p], h = trim(v && v.url);
      if (h && ("free" === trim(v && v.tag) || -1 !== h.indexOf("tag=free"))) {
        var S = [withScheme(f.main_addr)], g = trim(f.spared_addr);
        g && -1 === S.indexOf(withScheme(g)) && S.push(withScheme(g)), r.push({
          bases: S, auth: h
        });
        break
      }
    }
  }
  return r
}
function getSlb(e) {
  if (slbCache && Date.now() < slbCache.at+SLB_TTL)return e(null, slbCache.slb);
  firstCall([{
    path: "v15/getSlbInfo", bean: slbBean()
  }, {
    path: "v14/getSlbInfo", bean: slbBean()
  }], function(r, t) {
    return r ? e(r): vodCdns(t).length ? (slbCache = {
      at: Date.now(), slb: t
    }, void e(null, t)): e(new Error("el portal no expuso CDN de vod libre"))
  })
}
function fieldNumber(e) {
  var r = text(e).match(/(\d+(?:\.\d+)?)/);
  return r ? parseFloat(r[1]): 0
}
function trackHeight(e) {
  var r = fieldNumber(e && (e.videoHeight || e.height || e.pixelHeight));
  if (r)return r;
  var t = text(e && (e.resolution || e.videoResolution || e.quality)).toLowerCase(), n = t.match(/\d{3,4}\s*[x×]\s*(\d{3,4})/);
  return n ? parseInt(n[1], 10): /\b(4k|uhd|2160)\b/.test(t) ? 2160: /\b1440\b/.test(t) ? 1440: /\b1080\b|\bfhd\b/.test(t) ? 1080: /\b720\b|\bhd\b/.test(t) ? 720: /\b480\b|\bsd\b/.test(t) ? 480: 0
}
function trackBitrateKbps(e) {
  var r = e && (e.videoBitrate || e.videoBitRate || e.bitrate || e.bitRate || e.rate || ""), t = fieldNumber(r), n = text(r).toLowerCase();
  return /mbps|m\b/.test(n) ? 1e3*t: t > 1e4 ? t/1e3: t
}
function trackFrameRate(e) {
  return fieldNumber(e && (e.frameRate || e.fps || e.videoFps))
}
function trackSummary(e) {
  return {
    codec: trim(e && e.encodeFormat).toUpperCase(), format: trim(e && e.videoFormat).toLowerCase(), quality: trim(e && e.quality), height: trackHeight(e), bitrateKbps: trackBitrateKbps(e), frameRate: trackFrameRate(e)
  }
}
function durationSeconds(e) {
  var r = trim(e);
  if (!r)return 0;
  if (/^\d{1,2}:\d{2}:\d{2}$/.test(r)) {
    var t = r.split(":");
    return 3600*parseInt(t[0], 10)+60*parseInt(t[1], 10)+parseInt(t[2], 10)
  }
  var n = fieldNumber(r);
  return n > 1e5 ? n/1e3: n
}
function mediaScore(e) {
  var r = trim(e && e.encodeFormat).toLowerCase().replace(/[^a-z0-9]/g, ""), t = trim(e && e.videoFormat).toLowerCase(), n = -1 !== r.indexOf("h264") || -1 !== r.indexOf("avc"), s = -1 !== r.indexOf("h265") || -1 !== r.indexOf("hevc"), o = "mp4" === t, i = trackSummary(e), a = 0;
  return a += n ? 0: s ? 80: 160, /av1|vp9|10bit|hdr/.test(r) && (a += 500), o || (a += 2e3), i.frameRate > 30 && (a += 300+i.frameRate), i.bitrateKbps > 9e3 ? a += 250: i.bitrateKbps > 6500 && (a += 80), a
}
var xQualityPref = "auto", xHevcOk = !0, xUhdOk = !1;
function xTier(e) {
  return"2160" === xQualityPref || "auto" === xQualityPref && xUhdOk ? e >= 2e3 ? 1: e >= 1e3 ? 2: e >= 700 ? 3: 4: "720" === xQualityPref ? e >= 700 && e < 2e3 ? e < 1e3 ? 1: 3: e < 700 ? 2: 4: e >= 1e3 && e < 2e3 ? 1: e >= 700 && e < 1e3 ? 2: e < 700 ? 3: 4
}
function audioTrackPenalty(e) {
  var r = trim(e && (e.audioInfo || e.audio || e.language) || "").toLowerCase();
  return r ? /latino|latam|419|\b(?:mx|co|ar|cl|pe|ve|ec|uy|py|bo|do|pr)\b|am[eé]rica latina/.test(r) ? 0: /^(?:es|spa|esp)\b|español|spanish/.test(r) ? /españa|espana|castellano|\bes\b/.test(r) ? 400: 50: /^(?:en|eng|ing)\b|english|ingl[eé]s/.test(r) ? 250: /^(?:pt|por|bra)\b|portugu[eé]s|brasil|brazil/.test(r) ? 1500: 300: 0
}
function xQScore(e) {
  var r = trackHeight(e), t = mediaScore(e)+1e3*xTier(r)+audioTrackPenalty(e), n = trim(e && e.encodeFormat).toLowerCase().replace(/[^a-z0-9]/g, "");
  return!xUhdOk && r >= 2e3 && (t += 8e3), xHevcOk || !/h265|hevc|av1|vp9|10bit|hdr/.test(n) || (t += 4e3), t
}
function rankTracks(e) {
  return e.slice().sort(function(e, r) {
    return xQScore(e)-xQScore(r)
  })
}
function collectTracks(e) {
  for (var r = [], t = e && e.totalMovieList || [], n = 0;n < t.length;n++)for (var s = t[n] && t[n].movieList || [], o = 0;o < s.length;o++)s[o] && trim(s[o].contentId) && r.push(s[o]);
  return r.sort(function(e, r) {
    return mediaScore(e)+audioTrackPenalty(e)-(mediaScore(r)+audioTrackPenalty(r))
  }), r
}
function subtitleList(e) {
  for (var r = [], t = e && e.subtitleList || [], n = 0;n < t.length && r.length < 30;n++) {
    var s = t[n] && t[n].file && t[n].file[0];
    s && trim(s.url) && r.push({
      lang: trim(t[n].language), url: trim(s.url), format: trim(s.fileType) || "srt"
    })
  }
  return r
}
var PLAY_TTL = 6e4, playCache = {}, playWaiters = {};
function playRetryable(e) {
  var r = String(e && e.message || e || "");
  return /no respondi[oó]|timeout|cerrada|ECONN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|socket|no JSON|descifrar/i.test(r)
}
function loadPlay(e, r, t) {
  var n = trim(e);
  if (!n)return t(new Error("falta contentId"));
  var s = n+":"+trim(r);
  if (playCache[s] && Date.now() < playCache[s].at+PLAY_TTL)return t(null, playCache[s].data);
  function o(e, r) {
    var t = playWaiters[s] || [];
    delete playWaiters[s];
    for (var n = 0;n < t.length;n++)try {
      t[n](e, r)
    } catch (e) {}
  }
  if (playWaiters[s])playWaiters[s].push(t);
  else {
    playWaiters[s] = [t];
    var i = 0, a = function() {
      i++, ensureSession(function(e) {
        if (e)return o(e);call("v10/startPlayVOD", {
          contentId: n, seriesContentId: trim(r), startTime: 0, type: "1", columnId: 0, authType: ""
        }, {
          urgent: !0
        }, function(e, r) {
          if (e)return i < 3 && playRetryable(e) ? void setTimeout(a, 600*i): o(e);var t = r && r.episodeList && r.episodeList[0], n = t ? collectTracks(t): [];if (!t || !n.length)return i < 2 ? void setTimeout(a, 600): o(new Error("el portal no devolvió pistas de vídeo"));var u = {
            play: r, episode: t, tracks: n
          };playCache[s] = {
            at: Date.now(), data: u
          }, pruneCache(playCache, 12, PLAY_TTL), o(null, u)
        })
      })
    };
    a()
  }
}
function mediaInfo(e, r, t) {
  if (moviezone && (moviezone.isMovieZoneId(e) || moviezone.isMovieZoneId(r)))return t(null, {
    name: "MovieZone", audio: "Español Latino", subtitles: [], tracks: [{
      index: 0, quality: "HD", videoCodec: "h264", audioCodec: "aac", audio: "Español Latino"
    }], selected: {
      index: 0, quality: "HD", videoCodec: "h264", audioCodec: "aac", audio: "Español Latino"
    }, duration: 0
  });
  loadPlay(e, r, function(e, r) {
    if (e)return t(e);var n = r.tracks[0];t(null, {
      name: text(r.play && r.play.name), audio: trim(n.audioInfo), subtitles: subtitleList(r.episode), tracks: r.tracks.map(trackSummary), selected: trackSummary(n), duration: durationSeconds(n.duration || r.episode.duration || r.play && r.play.duration)
    })
  })
}
var rescueResolveWithMovieZone = function(e, r, t, n, s) {
  if (!moviezone)return s(n);
  var o = itemCache[e] || (r ? itemCache[r]: null), i = (o && (o.title || o.name || o.alias) || t && (t.title || t.name) || "").replace(/\s*\(\d{4}\)\s*/g, "").trim();
  if (!i)return s(n);
  console.log("[jixen-provider] rescatando reproducción con MovieZone para: "+i), moviezone.search(i, 1, function(e, r) {
    if (e || !r || !r.items || !r.items.length)return console.log("[jixen-provider] MovieZone no encontró coincidencias para: "+i), s(n);var a = r.items[0];if (console.log("[jixen-provider] MovieZone coincidencia encontrada: "+a.id+" ("+a.title+")"), "teleplay" === a.type || "serie" === a.kind)return moviezone.detail(a.id, function(e, r) {
      if (e || !r || !r.episodes || !r.episodes.length)return moviezone.resolve(a.id, null, t, function(e, r) {
        if (!e && r && r.url)return s(null, r);s(n)
      });var i = 1;o && o.number ? i = parseInt(o.number, 10) || 1: t && t.episodeNumber && (i = parseInt(t.episodeNumber, 10) || 1);for (var u = null, l = 0;l < r.episodes.length;l++)if (r.episodes[l].number === i) {
        u = r.episodes[l];break
      } u || (u = r.episodes[0]), moviezone.resolve(u.id, a.id, t, function(e, r) {
        if (!e && r && r.url)return s(null, r);s(n)
      })
    });moviezone.resolve(a.id, null, t, function(e, r) {
      if (!e && r && r.url)return s(null, r);s(n)
    })
  })
};
function resolve(e, r, t, n) {
  if ("function" == typeof t && (n = t, t = {}), t = t || {}, moviezone && (moviezone.isMovieZoneId(e) || moviezone.isMovieZoneId(r)))return moviezone.resolve(e, r, t, n);
  xQualityPref = "720" === trim(t.quality).toLowerCase() || "save" === trim(t.quality).toLowerCase() ? "720": "1080" === trim(t.quality).toLowerCase() ? "1080": "2160" === trim(t.quality).toLowerCase() ? "2160": "auto", xHevcOk = !(!1 === t.hevc || "false" === String(t.hevc) || "0" === String(t.hevc)), xUhdOk = !(!t.uhd || "false" === String(t.uhd) || "0" === String(t.uhd)), loadPlay(e, r, function(s, o) {
    if (s)return rescueResolveWithMovieZone(e, r, t, s, n);var i = o.play, a = o.episode, u = rankTracks(o.tracks), l = parseInt(t.trackIndex, 10);l >= 0 && l < u.length || (l = 0);for (var d = u[l], c = [], f = 0;f < u.length;f++)c.push(trackSummary(u[f]));var m = trim(d.licenseList && d.licenseList[0] && d.licenseList[0].license || "");if (!m)return rescueResolveWithMovieZone(e, r, t, new Error("el portal no devolvió licencia de reproducción"), n);getSlb(function(s, o) {
      if (s)return rescueResolveWithMovieZone(e, r, t, s, n);var u = vodCdns(o);if (!u.length)return rescueResolveWithMovieZone(e, r, t, new Error("el portal no expuso CDN de vod libre"), n);for (var f = u[0], p = "ts" === trim(d.videoFormat).toLowerCase() ? "ts": "mp4", v = "/vod/"+trim(d.contentId)+"_media."+p, h = function(e) {
        return {
          "Content-Auth": e, "Content-License": m, "User-Agent": UA_CDN, App: APP_ID, "App-Version": APK_VERSION
        }
      }, S = f.bases[0]+v, g = [], E = 0;E < t.length;E++)for (var _ = 0;_ < t[E].bases.length;_++)0 === E && 0 === _ || g.push({
        url: t[E].bases[_]+v, headers: h(t[E].auth)
      });var T = "ts" === p ? "video/mp2t": "video/mp4", y = trim(d.encodeFormat).toUpperCase();n(null, {
        url: S, mime: T, codec: y, quality: trim(d.quality), duration: durationSeconds(d.duration || a.duration || i && i.duration), selectedTrack: trackSummary(d), availableTracks: c, trackIndex: l, audio: trim(d.audioInfo), headers: h(f.auth), backupUrls: g, subtitles: subtitleList(a), name: text(i && i.name)
      })
    })
  })
}
for (var LIVE_K = [3614090360, 3905402710, 606105819, 3250441966, 4118548399, 1200080426, 2821735955, 4249261313, 1770035416, 2336552879, 4294925233, 2304563134, 1804603682, 4254626195, 2792965006, 1236535329, 4129170786, 3225465664, 643717713, 3921069994, 3593408605, 38016083, 3634488961, 3889429448, 568446438, 3275163606, 4107603335, 1163531501, 2850285829, 4243563512, 1735328473, 2368359562, 4294588738, 2272392833, 1839030562, 4259657740, 2763975236, 1272893353, 4139469664, 3200236656, 681279174, 3936430074, 3564056709, 76029189, 3654602809, 3871185381, 530742520, 3299628645, 4096336452, 1126891415, 2878612391, 4237533241, 1700485571, 2399980690, 4293706877, 2240044497, 1873313359, 4264355552, 2734768916, 1309151649, 4149444226, 3174756917, 765973179, 3951481745], LIVE_S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21], LIVE_ROUND1 = [10, 11, 12, 13, 14, 15, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5], LIVE_G = [], iG = 0;iG < 64;iG++)LIVE_G.push(iG < 16 ? LIVE_ROUND1[iG]: iG < 32 ? (5*iG+1)%16: iG < 48 ? (3*iG+5)%16: 7*iG%16);
var LIVE_SALT = bufFrom([115, 97, 108, 116, 51, 51, 51, 51, 61, 52, 152, 13, 10, 21, 50, 201, 195, 130, 23, 8, 192]);
function rotl(e, r) {
  return (e<<r|e>>>32-r)>>>0
}
function liveCompress(e, r, t) {
  for (var n = new Array(16), s = 0;s < 16;s++) {
    var o = t+4*s;
    n[s] = (r[o]|r[o+1]<<8|r[o+2]<<16|r[o+3]<<24)>>>0
  }
  for (var i = e[0], a = e[1], u = e[2], l = e[3], d = 0;d < 64;d++) {
    var c = (d < 16 ? a&u|~a&l: d < 32 ? l&a|~l&u: d < 48 ? a^u^l: u^(a|~l))+i+LIVE_K[d]+n[LIVE_G[d]]>>>0;
    i = l, l = u, u = a, a = a+rotl(c, LIVE_S[d])>>>0
  }
  e[0] = e[0]+i>>>0, e[1] = e[1]+a>>>0, e[2] = e[2]+u>>>0, e[3] = e[3]+l>>>0
}
function liveDigestHex(e) {
  var r = [1732584193, 4023233417, 2562383102, 271733878], t = e.length, n = (56-(t+1)%64+64)%64, s = bufAlloc(t+1+n+8);
  e.copy(s, 0), s[t] = 128;
  for (var o = t%536870912*8, i = Math.floor(t/536870912), a = 0;a < 4;a++)s[t+1+n+a] = o>>>8*a&255, s[t+5+n+a] = i>>>8*a&255;
  for (var u = 0;u < s.length;u += 64)liveCompress(r, s, u);
  for (var l = "", d = 0;d < 4;d++)for (var c = 0;c < 4;c++) {
    var f = (r[d]>>>8*c&255).toString(16);
    f.length < 2 && (f = "0"+f), l += f
  }
  return l
}
function signO3(e, r) {
  var t = bufFrom("token="+e+"&sign2_method=sign_o3&instance=0&start_moment="+r, "utf8");
  return liveDigestHex(Buffer.concat([t, LIVE_SALT]))
}
function bareHost(e) {
  var r = "string" == typeof e ? e: "";
  0 === r.indexOf("https://") && (r = r.slice(8)), 0 === r.indexOf("http://") && (r = r.slice(7));
  var t = r.indexOf("/");
  return t >= 0 ? r.slice(0, t): r
}
function fetchLiveFresh(e, r, t, n) {
  ensureSession(function(s) {
    if (s)return n(s);var o = [], i = {};call("v6/getLiveData", {
      columnId: e || 76182, dataVersion: "", pageSize: t, pageNum: r, expireTimeStr: ""
    }, function(e2, r2) {
      if (e2)return n(e2);for (var s2 = r2 && r2.channelList || [], a = 0;a < s2.length;a++) {
        var u = s2[a];if (u && u.channelCode && !i[u.channelCode]) {
          i[u.channelCode] = !0;var l = text(u.posterUrl); !l && u.posterList && u.posterList.length && (l = text(u.posterList[0].fileUrl));var d = {
            channelCode: u.channelCode, index: u.channelNumber || o.length+1, name: text(u.name || u.alias || "Canal "+(o.length+1)), logo: l, uhd: "3" === u.quality, fav: u.isFav || !1, now: "En vivo", next: "", time: "", liveAddressList: u.liveAddressList || []
          };o.push(d), liveChannelCache[u.channelCode] = {
            at: Date.now(), channel: d
          }
        } pruneCache(liveChannelCache, 600, 0)
      } var hm = s2.length >= t, lk = (e || 76182)+":"+r+":"+t;o.length && (liveListCache[lk] = {
        at: Date.now(), channels: o, hasMore: hm
      }, pruneCache(liveListCache, 30, SWR_STALE_TTL), scheduleSwrSave()), n(null, o, hm)
    })
  })
}
function getLiveChannels(e, r, t, n) {
  "function" == typeof e ? (n = e, e = null, r = 1, t = 20): "function" == typeof r ? (n = r, r = 1, t = 20): "function" == typeof t && (n = t, t = 20), r = Math.max(1, parseInt(r, 10) || 1), t = Math.max(1, Math.min(250, parseInt(t, 10) || 20));
  var lk = (e || 76182)+":"+r+":"+t, c = liveListCache[lk], now = Date.now();
  if (c && c.channels && c.channels.length && now-c.at < LIVE_FRESH_TTL)return n(null, c.channels, !!c.hasMore);
  if (c && c.channels && c.channels.length && now-c.at < SWR_STALE_TTL)return swrStats.liveHits++, n(null, c.channels, !!c.hasMore), void (liveListRefreshing[lk] || (liveListRefreshing[lk] = !0, swrStats.liveBgRefreshes++, fetchLiveFresh(e, r, t, function() {
    liveListRefreshing[lk] = !1
  })));
  fetchLiveFresh(e, r, t, n)
}
var liveChannelCache = {}, liveCategoriesCache = null;
function getLiveCategories(e) {
  if (liveCategoriesCache && liveCategoriesCache.length)return e(null, liveCategoriesCache);
  ensureSession(function(r) {
    if (r)return e(r);call("getNextColumns", {
      columnCode: "masnew_live", pageNum: 1, pageSize: 200, version: ""
    }, function(r, t) {
      if (r)return e(r);for (var n = t && t.recommendList || [], s = [], o = 0;o < n.length;o++) {
        var i = n[o];i && i.columnId && s.push({
          id: i.columnId, name: text(i.name || i.title || i.alias || "Categoría "+(o+1)), code: i.code || ""
        })
      } liveCategoriesCache = s, e(null, s)
    })
  })
}
function parseM3u(e) {
  if (wasmBridge && wasmBridge.ready && "function" == typeof wasmBridge.parseM3u) {
    var w = wasmBridge.parseM3u(e);
    if (w)return w
  }
  for (var r = (e || "").split(/\r?\n/), t = [], n = null, s = 0;s < r.length;s++) {
    var o = r[s].trim();
    if (0 === o.indexOf("#EXTINF:")) {
      var i = o.indexOf(","), a = o.slice(8, i > 0 ? i: void 0), u = i > 0 ? o.slice(i+1).trim(): "", l = /tvg-logo=["']([^"']+)["']/i.exec(a), d = /group-title=["']([^"']+)["']/i.exec(a), c = /tvg-name=["']([^"']+)["']/i.exec(a);
      !u && c && (u = c[1]), u || (u = "Canal "+(t.length+1)), n = {
        name: u, logo: l ? l[1]: "", group: d ? d[1]: "Addon", isAddon: !0, now: "En vivo", fav: !1
      }
    } else 0 === o.indexOf("#EXTGRP:") && n && "Addon" === n.group ? n.group = o.slice(8).trim() || "Addon": o && 0 !== o.indexOf("#") && n && (n.url = o, n.streamUrl = o, n.channelCode = "m3u_"+(t.length+1), n.index = t.length+1, t.push(n), n = null)
  }
  return t
}
var m3uCache = {}, M3U_CACHE_TTL = 36e5;
function fetchM3u(e, r) {
  if (!e)return r(new Error("URL de addon requerida"));
  var t = m3uCache[e];
  if (t && Date.now()-t.at < M3U_CACHE_TTL)return r(null, t.data);
  var n = 0 === e.indexOf("https://") ? https: http, s = url.parse(e);
  s.rejectUnauthorized = !1, s.method = "GET", s.headers = {
    "User-Agent": "Mozilla/5.0 (SmartHub; SMART-TV; U; Linux/SmartTV) AppleWebKit/538.1+ (KHTML, like Gecko) Safari/538.1+"
  }, dnsx.prepare(s, function(t, s) {
    if (t)return r(t);var o = n.get(s, function(t) {
      if (t.statusCode >= 300 && t.statusCode < 400 && t.headers.location)return t.resume(), fetchM3u(url.resolve(e, t.headers.location), r);if (200 !== t.statusCode)return r(new Error("HTTP "+t.statusCode+" al descargar addon"));var n = [];t.on("data", function(e) {
        n.push(e)
      }), t.on("end", function() {
        var t = parseM3u(Buffer.concat(n).toString("utf8"));m3uCache[e] = {
          at: Date.now(), data: t
        }, pruneCache(m3uCache, 3, M3U_CACHE_TTL), r(null, t)
      })
    });o.on("error", function(e) {
      r(e)
    }), o.setTimeout(2e4, function() {
      o.abort(), r(new Error("Tiempo de espera agotado al descargar addon"))
    })
  })
}
var liveResolveCache = {}, LIVE_RESOLVE_CACHE_MS = 12e4, liveRotations = {}, carriedLiveSeed = null;
function firstCall(e, r) {
  var t = 0;
  !function n(s) {
    if (t >= e.length)return r(s || new Error("el portal no respondió"));
    var o = e[t++];
    call(o.path, o.bean, {
      urgent: !0
    }, function(e, t) {
      if (e)return"portal200001" === e.portalCode || /200001|版本已停止使用/i.test(e && e.message || "") ? r(e): n(e);r(null, t)
    })
  }(null)
}
function liveCdnsOf(e) {
  var r = e && e.cdn_list || [], t = [], n = {};
  function s(e, r) {
    var s = bareHost(e);
    s && !n[s] && (n[s] = !0, t.push({
      cflHost: s, authBase: r
    }))
  }
  for (var o = 0;o < r.length;o++) {
    var i = r[o];
    if (i && "live" === i.tag)for (var a = i.url_list || [], u = 0;u < a.length;u++) {
      var l = a[u], d = l && l.url || "";
      "cfl" !== l.sign_type && -1 === d.indexOf("sign_type=cfl") || (s(i.main_addr, d), i.spared_addr && s(i.spared_addr, d))
    }
  }
  for (var c = 0;c < r.length;c++) {
    var f = r[c];
    if (f && "live" === f.tag)for (var m = f.url_list || [], p = 0;p < m.length;p++) {
      var v = m[p], h = v && v.url || "";
      h && -1 !== h.indexOf("token=") && (s(f.main_addr, h), f.spared_addr && s(f.spared_addr, h))
    }
  }
  return t
}
function resolveLive(e, r, t) {
  var n = liveResolveCache[e];
  if (!t && n && Date.now()-n.at < LIVE_RESOLVE_CACHE_MS)return setTimeout(function() {
    r(null, n.stream)
  }, 0);
  carriedLiveSeed && carriedLiveSeed.seed && (Date.now()-(carriedLiveSeed.at || 0) < 36e5 && (!session.usesSeed || session.seed && seedIdentity(session.seed) !== seedIdentity(carriedLiveSeed.seed)) && adoptSeed(carriedLiveSeed.seed));
  var s = String(e);
  liveRotations[s] || (liveRotations[s] = {
    attempt: 0, tried: {}
  });
  var o = liveRotations[s];
  session.usesSeed && session.seed && (o.tried[seedIdentity(session.seed)] = !0), ensureSession(function(t) {
    if (t)return r(t);var n = function(r, t) {
      t = t || 0, firstCall([{
        path: "v4/startPlayLive", bean: {
          channelCode: e, type: "1"
        }
      }, {
        path: "v4/startPlayLive", bean: {
          channelCode: e, columnId: "76182", type: "1"
        }
      }, {
        path: "v4/startPlayLive", bean: {
          channelCode: e, columnId: 0, type: "1"
        }
      }], function(i, a) {
        if (i) {
          var u = i && i.message || "";if (("portal200001" === i.portalCode || /200001|版本已停止使用/i.test(u)) && ((i = new Error("Señal temporalmente no disponible en el servidor. Reconectando...")).portalCode = "portal200001"), o.attempt < 3) {
            o.attempt++;var l = pickSeed(o.tried);if (l)return o.tried[seedIdentity(l)] = !0, adoptSeed(l), console.log("[jixen-provider] Live rotación de semilla para canal "+e+" (intento "+o.attempt+"/3)"), n(r, t+1)
          } if (!session.isShared) {
            console.log("[jixen-provider] Live rotación de semillas agotada; probando cuenta compartida");return loginSharedAccount(function(e, s) {
              if (!e && s)return n(r, t+1);r(i)
            })
          } return t >= 2 ? r(i): (resetSessionAfterLiveFailure(), ensureSession(function(e) {
            if (e)return r(i);n(r, t+1)
          }))
        } for (var d = a && a.liveAddressList || [], c = null, f = 0;f < d.length;f++)if (d[f] && d[f].playCode && d[f].license) {
          c = d[f];break
        } if (!c && d[0] && (c = d[0]), !c || !c.license)return r(new Error("el portal no devolvió licencia para el canal"));session.usesSeed && session.seed && (carriedLiveSeed = {
          seed: session.seed, at: Date.now()
        }), delete liveRotations[s], r(null, c)
      })
    };n(function(t, n) {
      if (t)return r(t);var s = n.playCode || e, o = n.license, i = slbBean();i.liveCodeList = ["masnew_live"];var a = ["v15/getSlbInfo", "v14/getSlbInfo"], u = 0; !function t(l) {
        if (u >= a.length)return r(new Error("el portal no expuso CDN de vivo"));call(a[u++], i, {
          urgent: !0
        }, function(i, a) {
          if (i)return t(i);var u = liveCdnsOf(a);if (!u.length)return t(new Error("CDN de vivo vacía")); !function(t) {
            for (var i = t[0], a = "http://"+i.cflHost+"/live/"+s+".m3u8", u = i.authBase.match(/token=([0-9a-fA-F]{32})/), l = u ? u[1]: "", d = Math.floor(Date.now()), c = signO3(l, d), f = i.authBase+"&sign2_method=sign_o3&instance=0&start_moment="+d+"&sign2="+c, m = [], p = 1;p < t.length;p++)m.push("http://"+t[p].cflHost+"/live/"+s+".m3u8");var v = {
              url: a, backupUrls: m, mime: "application/x-mpegurl", headers: {
                "Content-Auth": f, "Content-License": o, "User-Agent": "Ranger/4.9.4-17294ac0", App: "com.android.msandroid", "App-Version": "49902", "X-Buffer": "0"
              }, name: text(n && n.name || liveChannelCache[e] && liveChannelCache[e].channel && liveChannelCache[e].channel.name || e)
            };liveResolveCache[e] = {
              at: Date.now(), stream: v
            }, pruneCache(liveResolveCache, 40, LIVE_RESOLVE_CACHE_MS), r(null, v)
          }(u)
        })
      }()
    })
  })
}
function applyRemoteConfig(e) {
  if (e && "object" == typeof e) {
    var r = !1;
    if (e.keyHex && /^[0-9a-fA-F]{48}$/.test(String(e.keyHex)) && String(e.keyHex) !== KEY_HEX && (KEY_HEX = String(e.keyHex), r = !0), Array.isArray(e.hosts) && e.hosts.length) {
      for (var t = [], n = 0;n < e.hosts.length;n++)"string" == typeof e.hosts[n] && e.hosts[n].trim() && t.push(e.hosts[n].trim());
      t.length && HOSTS.splice.apply(HOSTS, [0, HOSTS.length].concat(t))
    }
    e.portalCode && "string" == typeof e.portalCode && (PORTAL_CODE = e.portalCode.trim()), e.appId && "string" == typeof e.appId && (APP_ID = e.appId.trim(), module.exports.constants.APP_ID = APP_ID), e.apkVersion && /^\d+$/.test(String(e.apkVersion)) && String(e.apkVersion) !== APK_VERSION && (APK_VERSION = String(e.apkVersion), APK_VER_HEADER = String(e.apkVerHeader || APK_VERSION), module.exports.constants.APK_VERSION = APK_VERSION, r = !0), e.apkVerHeader && "string" == typeof e.apkVerHeader && (APK_VER_HEADER = e.apkVerHeader.trim()), e.spkgVer && "string" == typeof e.spkgVer && (SPKG_VER = e.spkgVer), e.clientMetaSalt && "string" == typeof e.clientMetaSalt && (CLIENT_META_SALT = e.clientMetaSalt), e.sntokenSalt && "string" == typeof e.sntokenSalt && (SNTOKEN_SALT = e.sntokenSalt), e.uaCdn && "string" == typeof e.uaCdn && (UA_CDN = e.uaCdn, module.exports.constants.UA_CDN = UA_CDN), e.kinoSeedUrl && "string" == typeof e.kinoSeedUrl && (KINO_SEED_URL = e.kinoSeedUrl), e.kinoBearer && "string" == typeof e.kinoBearer && (KINO_BEARER_DEFAULT = e.kinoBearer);
    if (Array.isArray(e.seedUrls) && e.seedUrls.length) {
      for (var s = [], o = 0;o < e.seedUrls.length;o++)"string" == typeof e.seedUrls[o] && /^https?:\/\//i.test(e.seedUrls[o].trim()) && s.push(e.seedUrls[o].trim());
      s.length && (SEED_URLS.splice.apply(SEED_URLS, [0, SEED_URLS.length].concat(s)), SEED_URL = SEED_URLS[0])
    }
    if (e.rootCodes && "object" == typeof e.rootCodes)for (var a in e.rootCodes)Object.prototype.hasOwnProperty.call(e.rootCodes, a) && "string" == typeof e.rootCodes[a] && (ROOT_CODES[a] = e.rootCodes[a]);
    r && (session.ready = !1, session.at = 0)
  }
}
module.exports = {
  home: home, search: search, detail: detail, mediaInfo: mediaInfo, resolve: resolve, getLiveChannels: getLiveChannels, getLiveCategories: getLiveCategories, resolveLive: resolveLive, fetchM3u: fetchM3u, parseM3u: parseM3u, call: call, post: post, ensureSession: ensureSession, setManualSession: setManualSession, resetSessionAfterLiveFailure: resetSessionAfterLiveFailure, loginSharedAccount: loginSharedAccount, resetIdentity: resetIdentity, setKinoBearer: setKinoBearer, applyRemoteConfig: applyRemoteConfig, session: session, swrStatus: function() {
    return {
      file: swrFilePath(), treeEntries: Object.keys(treeCache).length, liveEntries: Object.keys(liveListCache).length, homeHits: swrStats.homeHits, homeBgRefreshes: swrStats.homeBgRefreshes, liveHits: swrStats.liveHits, liveBgRefreshes: swrStats.liveBgRefreshes, savedAt: swrStats.savedAt
    }
  }, seedStatus: function() {
    var e, r = 0;
    for (e in deadSeeds)Object.prototype.hasOwnProperty.call(deadSeeds, e) && Date.now()-deadSeeds[e] < DEAD_SEED_MS && r++;
    return {
      pool: usableSeeds().length, total: seedPool.length, freshAt: seedsAt, usingSeed: !!session.usesSeed, isShared: !!session.isShared, dead: r, url: SEED_URL, urls: SEED_URLS.slice(), lastError: lastSeedError
    }
  }, constants: {
    APP_ID: APP_ID, APK_VERSION: APK_VERSION, UA_CDN: UA_CDN, FIXED_MAC: FIXED_MAC, ROOT_CODES: ROOT_CODES, HOSTS: HOSTS
  }
};
