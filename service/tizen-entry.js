"use strict";

var fs = require("fs");
var path = require("path");

// Enable pure-JS des-ede3 fallback for OpenSSL 3.x on Tizen 9
require("./des3-shim").patchCrypto();

// Persist device identity and tunnel config in Tizen app data folder when writable
var dataDir = "/opt/usr/home/owner/apps_rw/XuperMHTV1/data";
try {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  var probe = path.join(dataDir, ".probe");
  fs.writeFileSync(probe, "1");
  fs.unlinkSync(probe);
  if (!process.env.XUPER_DATA_DIR) {
    process.env.XUPER_DATA_DIR = dataDir;
  }
  if (!process.env.XUPER_DEVICE_FILE) {
    process.env.XUPER_DEVICE_FILE = path.join(dataDir, "xuper-device.json");
  }
} catch (e) {
  // Fallback handled by device.js (/tmp/xuper-device.json)
}

var started = false;
function startOnce() {
  if (started) return;
  started = true;
  require("./index.js");
}

module.exports.onStart = function () {
  startOnce();
};

module.exports.onRequest = function () {
  startOnce();
};

module.exports.onExit = function () {};

// Start immediately on require() just like TV-Store so ports bind without waiting on onStart()
startOnce();

// Keep Tizen wrt-service event loop alive
setInterval(function () {}, 3600000);
