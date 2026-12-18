"use strict";

var MAX = 50;
var ring = [];

function redact(msg) {
  return String(msg == null ? "" : msg)
    .replace(/((?:token|userToken|password|pass|auth|authorization|cookie|key)=)[^&\s"'`;,)]+/gi, "$1[redacted]")
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, "$1[redacted]");
}

function toMessage(err) {
  if (err && typeof err === "object") {
    return err.message || err.errorText || err.code || String(err);
  }
  return String(err == null ? "" : err);
}

function record(source, err) {
  try {
    var msg = redact(toMessage(err)).slice(0, 240);
    if (!msg) return;
    ring.push({
      at: Date.now(),
      src: String(source || "service").slice(0, 40),
      msg: msg
    });
    if (ring.length > MAX) {
      ring.splice(0, ring.length - MAX);
    }
  } catch (_e) {}
}

function list() {
  return ring.slice();
}

function clear() {
  ring.length = 0;
}

module.exports = {
  MAX: MAX,
  record: record,
  list: list,
  clear: clear
};
