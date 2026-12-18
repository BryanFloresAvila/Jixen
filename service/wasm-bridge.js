"use strict";

var fs = require("fs");
var path = require("path");

var WASM_PATH = path.join(__dirname, "wasm", "jixen_core.wasm");
var modInstance = null;
var loadError = "";
var wasmBytes = 0;

(function initWasm() {
  try {
    if (typeof WebAssembly === "undefined") {
      loadError = "WebAssembly unsupported";
      return;
    }
    if (!fs.existsSync(WASM_PATH)) {
      loadError = "jixen_core.wasm not built yet";
      return;
    }
    var bin = fs.readFileSync(WASM_PATH);
    wasmBytes = bin.length;
    var compiled = new WebAssembly.Module(bin);
    modInstance = new WebAssembly.Instance(compiled, {});
  } catch (e) {
    modInstance = null;
    loadError = (e && e.message) || String(e);
  }
})();

function isReady() {
  return !!(
    modInstance &&
    modInstance.exports &&
    modInstance.exports.memory &&
    modInstance.exports.alloc &&
    modInstance.exports.dealloc
  );
}

function des3EcbFast(keyBuf, dataBuf, isDecrypt) {
  if (!isReady() || !Buffer.isBuffer(keyBuf) || keyBuf.length !== 24) return null;
  if (!Buffer.isBuffer(dataBuf) || dataBuf.length === 0 || (dataBuf.length % 8) !== 0) return null;

  var exp = modInstance.exports;
  var keyPtr = exp.alloc(24);
  var dataPtr = exp.alloc(dataBuf.length);
  if (!keyPtr || !dataPtr) {
    if (keyPtr) exp.dealloc(keyPtr, 24);
    if (dataPtr) exp.dealloc(dataPtr, dataBuf.length);
    return null;
  }

  try {
    var mem = new Uint8Array(exp.memory.buffer);
    mem.set(keyBuf, keyPtr);
    mem.set(dataBuf, dataPtr);
    var rc = exp.des3_ecb_process(keyPtr, dataPtr, dataBuf.length, isDecrypt ? 1 : 0);
    if (rc !== 0) return null;
    mem = new Uint8Array(exp.memory.buffer);
    var out = Buffer.allocUnsafe(dataBuf.length);
    out.set(mem.subarray(dataPtr, dataPtr + dataBuf.length));
    return out;
  } catch (e) {
    return null;
  } finally {
    exp.dealloc(keyPtr, 24);
    exp.dealloc(dataPtr, dataBuf.length);
  }
}

function parseM3u(text) {
  if (!isReady() || !modInstance.exports.parse_m3u_json) return null;
  var src = Buffer.from(String(text || ""), "utf8");
  if (!src.length) return [];

  var exp = modInstance.exports;
  var outCap = Math.max(4096, src.length * 2 + 1024);
  var srcPtr = exp.alloc(src.length);
  var outPtr = exp.alloc(outCap);
  if (!srcPtr || !outPtr) {
    if (srcPtr) exp.dealloc(srcPtr, src.length);
    if (outPtr) exp.dealloc(outPtr, outCap);
    return null;
  }

  try {
    var mem = new Uint8Array(exp.memory.buffer);
    mem.set(src, srcPtr);
    var written = exp.parse_m3u_json(srcPtr, src.length, outPtr, outCap);
    if (written < -1) {
      exp.dealloc(outPtr, outCap);
      outCap = -written + 256;
      outPtr = exp.alloc(outCap);
      if (!outPtr) return null;
      written = exp.parse_m3u_json(srcPtr, src.length, outPtr, outCap);
    }
    if (written <= 0) return null;
    mem = new Uint8Array(exp.memory.buffer);
    var jsonStr = Buffer.from(mem.subarray(outPtr, outPtr + written)).toString("utf8");
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  } finally {
    exp.dealloc(srcPtr, src.length);
    if (outPtr) exp.dealloc(outPtr, outCap);
  }
}

function searchScore(query, title) {
  if (!isReady() || !modInstance.exports.search_score) return 0;
  var qb = Buffer.from(String(query || ""), "utf8");
  var tb = Buffer.from(String(title || ""), "utf8");
  if (!qb.length || !tb.length) return 0;

  var exp = modInstance.exports;
  var qPtr = exp.alloc(qb.length);
  var tPtr = exp.alloc(tb.length);
  if (!qPtr || !tPtr) {
    if (qPtr) exp.dealloc(qPtr, qb.length);
    if (tPtr) exp.dealloc(tPtr, tb.length);
    return 0;
  }

  try {
    var mem = new Uint8Array(exp.memory.buffer);
    mem.set(qb, qPtr);
    mem.set(tb, tPtr);
    return exp.search_score(qPtr, qb.length, tPtr, tb.length) || 0;
  } catch (e) {
    return 0;
  } finally {
    exp.dealloc(qPtr, qb.length);
    exp.dealloc(tPtr, tb.length);
  }
}

module.exports = {
  ready: isReady(),
  des3EcbBlocks: des3EcbFast,
  parseM3u: parseM3u,
  searchScore: searchScore,
  status: function () {
    return {
      ready: isReady(),
      engine: isReady() ? "rust-wasm" : "js-fallback",
      wasmBytes: wasmBytes,
      error: loadError || ""
    };
  }
};
