"use strict";

var fs = require("fs");
var os = require("os");
var path = require("path");
var https = require("https");
var urlmod = require("./url-compat");
var dnsx = require("./dnsx");

var REMOTE_URLS = [
  "https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/remote-config.json",
  "https://cdn.jsdelivr.net/gh/BryanFloresAvila/xuper-tizen-tv@main/remote-config.json"
];

var CACHE_PATHS = [
  process.env.JIXEN_DATA_DIR ? path.join(process.env.JIXEN_DATA_DIR, "jixen-remote-config.json") : "",
  "/opt/usr/home/owner/apps_rw/JixenTV001/data/jixen-remote-config.json",
  path.join((os.tmpdir && os.tmpdir()) || "/tmp", "jixen-remote-config.json")
].filter(Boolean);

var REFRESH_INTERVAL_MS = 6 * 3600 * 1000;
var REQUEST_TIMEOUT_MS = 6000;

var state = {
  loaded: false,
  source: "",
  updatedAt: "",
  version: "",
  apkVersion: "",
  hostsCount: 0,
  seedUrlsCount: 0,
  lastError: "",
  config: null,
  timer: null,
  onApply: null,
  inflight: false,
  waiters: []
};

function isValidConfig(cfg) {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return false;
  return Boolean(
    (Array.isArray(cfg.hosts) && cfg.hosts.length) ||
    cfg.apkVersion ||
    cfg.keyHex ||
    (Array.isArray(cfg.seedUrls) && cfg.seedUrls.length)
  );
}

function recordState(cfg, source) {
  state.config = cfg;
  state.loaded = true;
  state.source = source || "";
  state.updatedAt = String(cfg.updatedAt || "");
  state.version = String(cfg.upstreamVersion || cfg.version || "");
  state.apkVersion = String(cfg.apkVersion || "");
  state.hostsCount = Array.isArray(cfg.hosts) ? cfg.hosts.length : 0;
  state.seedUrlsCount = Array.isArray(cfg.seedUrls) ? cfg.seedUrls.length : 0;
  state.lastError = "";
}

function loadFromCache() {
  for (var i = 0; i < CACHE_PATHS.length; i++) {
    try {
      var raw = fs.readFileSync(CACHE_PATHS[i], "utf8");
      var cfg = JSON.parse(raw);
      if (isValidConfig(cfg)) {
        recordState(cfg, "cache:" + path.basename(CACHE_PATHS[i]));
        return cfg;
      }
    } catch (e) {}
  }
  return null;
}

function saveToCache(cfg) {
  var body = JSON.stringify(cfg, null, 2);
  for (var i = 0; i < CACHE_PATHS.length; i++) {
    try {
      var dir = path.dirname(CACHE_PATHS[i]);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(CACHE_PATHS[i], body, "utf8");
      return true;
    } catch (e) {}
  }
  return false;
}

function fetchJson(rawUrl, cb) {
  var sep = rawUrl.indexOf("?") === -1 ? "?" : "&";
  var fullUrl = rawUrl + sep + "_t=" + Date.now();
  var parsed;
  try {
    parsed = urlmod.parse(fullUrl);
  } catch (e) {
    return cb(e);
  }
  parsed.method = "GET";
  parsed.rejectUnauthorized = false;
  parsed.headers = {
    "User-Agent": "Jixen/1.0",
    "Accept": "application/json",
    "Cache-Control": "no-cache"
  };

  dnsx.prepare(parsed, function (err, opts) {
    if (err) return cb(err);
    opts.rejectUnauthorized = false;
    var done = false;
    function finish(e, res) {
      if (done) return;
      done = true;
      cb(e, res);
    }
    try {
      var req = https.request(opts, function (res) {
        if (res.statusCode !== 200) {
          res.resume();
          return finish(new Error("remote-config HTTP " + res.statusCode));
        }
        var chunks = [];
        res.on("data", function (c) { chunks.push(c); });
        res.on("error", finish);
        res.on("end", function () {
          try {
            var data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (!isValidConfig(data)) {
              return finish(new Error("remote-config JSON invalido"));
            }
            finish(null, data);
          } catch (parseErr) {
            finish(parseErr);
          }
        });
      });
      req.on("error", finish);
      req.setTimeout(REQUEST_TIMEOUT_MS, function () {
        try { req.abort(); } catch (e) {}
        finish(new Error("timeout remote-config"));
      });
      req.end();
    } catch (reqErr) {
      finish(reqErr);
    }
  });
}

function refresh(cb) {
  cb = typeof cb === "function" ? cb : function () {};
  if (state.inflight) {
    state.waiters.push(cb);
    return;
  }
  state.inflight = true;
  state.waiters.push(cb);

  function complete(err, cfg) {
    state.inflight = false;
    var waiters = state.waiters.splice(0, state.waiters.length);
    if (err) state.lastError = err.message || String(err);
    for (var i = 0; i < waiters.length; i++) {
      try { waiters[i](err || null, cfg || null); } catch (e) {}
    }
  }

  var idx = 0;
  var lastErr = null;
  function tryNext() {
    if (idx >= REMOTE_URLS.length) {
      return complete(lastErr || new Error("remote-config no disponible"));
    }
    var targetUrl = REMOTE_URLS[idx++];
    fetchJson(targetUrl, function (err, cfg) {
      if (!err && cfg) {
        recordState(cfg, targetUrl);
        saveToCache(cfg);
        if (typeof state.onApply === "function") {
          try { state.onApply(cfg); } catch (applyErr) {}
        }
        console.log("[remote-config] actualizado desde " + targetUrl + " (apk=" + state.apkVersion + ", hosts=" + state.hostsCount + ")");
        return complete(null, cfg);
      }
      lastErr = err;
      tryNext();
    });
  }

  tryNext();
}

function init(onApply) {
  if (typeof onApply === "function") state.onApply = onApply;
  var cachedCfg = loadFromCache();
  if (cachedCfg && typeof state.onApply === "function") {
    try { state.onApply(cachedCfg); } catch (e) {}
  }
  setTimeout(function () {
    refresh(function () {});
  }, 500);
  if (!state.timer) {
    state.timer = setInterval(function () {
      refresh(function () {});
    }, REFRESH_INTERVAL_MS);
    if (state.timer.unref) state.timer.unref();
  }
}

function get() {
  return state.config;
}

function status() {
  return {
    loaded: state.loaded,
    source: state.source,
    updatedAt: state.updatedAt,
    version: state.version,
    apkVersion: state.apkVersion,
    hostsCount: state.hostsCount,
    seedUrlsCount: state.seedUrlsCount,
    lastError: state.lastError
  };
}

module.exports = {
  init: init,
  refresh: refresh,
  get: get,
  status: status
};
