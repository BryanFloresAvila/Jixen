"use strict";

var http = require("http");

var PORT = Number(process.env.JIXEN_BUS_PORT || 18560);
var HOST = "127.0.0.1";

function isAllowedOrigin(origin) {
  if (!origin) return true;
  var o = String(origin).trim().toLowerCase();
  if (o === "null" || o.indexOf("file://") === 0 || o.indexOf("widget://") === 0 || o.indexOf("app://") === 0) return true;
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin && isAllowedOrigin(origin) ? String(origin) : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "*",
    "Vary": "Origin"
  };
}

function LocalBus(serviceId) {
  this.serviceId = serviceId || "app.jixen.media.service";
  this.handlers = {};
  this.activityManager = {
    idleTimeout: 86400,
    create: function (_name, cb) {
      if (typeof cb === "function") setImmediate(function () { cb({}); });
    }
  };
  this._startHttpServer();
}

LocalBus.prototype.register = function (name, fn) {
  this.handlers[name] = fn;
};

LocalBus.prototype._startHttpServer = function () {
  var self = this;
  var server = http.createServer(function (req, res) {
    var origin = (req.headers && req.headers.origin) || "";
    var headers = corsHeaders(origin);

    if (origin && !isAllowedOrigin(origin)) {
      res.writeHead(403, Object.assign({ "Content-Type": "application/json" }, headers));
      return res.end(JSON.stringify({ returnValue: false, errorText: "Origin not allowed" }));
    }

    if (req.method === "OPTIONS") {
      res.writeHead(200, headers);
      return res.end();
    }

    var parsed;
    try {
      parsed = new URL(req.url || "/", "http://127.0.0.1");
    } catch (_e) {
      parsed = new URL("/", "http://127.0.0.1");
    }
    var pathname = parsed.pathname || "/";

    if (pathname === "/health") {
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, headers));
      return res.end(JSON.stringify({ ok: true, service: self.serviceId, commands: Object.keys(self.handlers) }));
    }

    var match = /^\/rpc\/([A-Za-z0-9_.-]+)$/.exec(pathname);
    if (!match) {
      res.writeHead(404, Object.assign({ "Content-Type": "application/json" }, headers));
      return res.end(JSON.stringify({ returnValue: false, errorText: "Unknown endpoint" }));
    }

    var method = match[1];
    var handler = self.handlers[method];
    if (typeof handler !== "function") {
      res.writeHead(404, Object.assign({ "Content-Type": "application/json" }, headers));
      return res.end(JSON.stringify({ returnValue: false, errorText: "Unknown method: " + method }));
    }

    var chunks = [];
    req.on("data", function (c) { chunks.push(c); });
    req.on("end", function () {
      var payload = {};
      var raw = Buffer.concat(chunks).toString("utf8").trim();
      if (raw) {
        try { payload = JSON.parse(raw); } catch (_e) { payload = {}; }
      }

      var responded = false;
      var msg = {
        payload: payload,
        respond: function (obj) {
          if (responded) return;
          responded = true;
          var body = JSON.stringify(obj == null ? { returnValue: true } : obj);
          res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, headers));
          res.end(body);
        },
        cancel: function () {}
      };

      try {
        handler(msg);
      } catch (err) {
        msg.respond({
          returnValue: false,
          errorText: (err && err.message) || String(err),
          errorCode: 500
        });
      }
    });
  });

  server.on("error", function (err) {
    console.error("[jixen-bus] HTTP server error:", err && err.message);
  });

  server.listen(PORT, HOST, function () {
    console.log("[jixen-bus] listening on http://" + HOST + ":" + PORT);
  });
};

var exportedBus = LocalBus;
if (process.env.JIXEN_FORCE_HTTP_BUS !== "1") {
  try {
    // Use host TV native service bus when available in system Node runtime
    exportedBus = require("webos-service");
  } catch (_e) {
    exportedBus = LocalBus;
  }
}

module.exports = exportedBus;
