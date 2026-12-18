"use strict";

var fs = require("fs");
var path = require("path");

// Enable pure-JS des-ede3 fallback for OpenSSL 3.x runtimes
require("./des3-shim").patchCrypto();

// Persist device identity and tunnel config in app data folder when writable
var dataDir = "/opt/usr/home/owner/apps_rw/JixenTV001/data";
try {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  var probe = path.join(dataDir, ".probe");
  fs.writeFileSync(probe, "1");
  fs.unlinkSync(probe);
  if (!process.env.JIXEN_DATA_DIR) {
    process.env.JIXEN_DATA_DIR = dataDir;
  }
  if (!process.env.JIXEN_DEVICE_FILE) {
    process.env.JIXEN_DEVICE_FILE = path.join(dataDir, "jixen-device.json");
  }
} catch (_e) {
  // Fallback handled inside provider (/tmp/jixen-device.json)
}

var started = false;
function startOnce() {
  if (started) return;
  started = true;
  require("./index.js");
}

module.exports.onStart = function () { startOnce(); };
module.exports.onRequest = function () { startOnce(); };
module.exports.onExit = function () {};

// Start immediately on require() so local ports bind without waiting on onStart()
startOnce();

// Keep native service event loop alive
setInterval(function () {}, 3600000);
