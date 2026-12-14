#!/usr/bin/env node
"use strict";

var assert = require("assert");
var crypto = require("crypto");
var wasmBridge = require("../service/wasm-bridge");
var des3Shim = require("../service/des3-shim");

console.log("=== Xuper Rust WASM Status ===");
console.log(JSON.stringify(wasmBridge.status(), null, 2));
assert.strictEqual(wasmBridge.ready, true, "Rust WASM module must be compiled and loaded");
assert.strictEqual(wasmBridge.status().engine, "rust-wasm");

// 1. Byte-for-byte parity test: Rust WASM 3DES vs Pure-JS des3-shim across 25 random vectors
for (var t = 0; t < 25; t++) {
  var key = crypto.randomBytes(24);
  var blocks = ((t % 12) + 1) * 8;
  var plain = crypto.randomBytes(blocks);

  // Pure JS reference (bypassing wasmBridge via _rawBlock)
  var jsEncCipher = des3Shim.createDes3Ecb(key, false);
  var jsDecCipher = des3Shim.createDes3Ecb(key, true);
  var jsEncChunks = [];
  for (var i = 0; i < plain.length; i += 8) {
    jsEncChunks.push(jsEncCipher._rawBlock(plain.slice(i, i + 8)));
  }
  var jsEnc = Buffer.concat(jsEncChunks);

  var wasmEnc = wasmBridge.des3EcbBlocks(key, plain, false);
  assert.ok(Buffer.isBuffer(wasmEnc), "WASM encrypt returned buffer");
  assert.strictEqual(
    wasmEnc.toString("hex"),
    jsEnc.toString("hex"),
    "3DES encrypt parity mismatch at vector " + t
  );

  var wasmDec = wasmBridge.des3EcbBlocks(key, wasmEnc, true);
  assert.strictEqual(
    wasmDec.toString("hex"),
    plain.toString("hex"),
    "3DES decrypt roundtrip mismatch at vector " + t
  );

  // Also test full PKCS#7 createDes3Ecb().update/final path
  var msg = "XuperTizen-9-WASM-Check-#" + t + "-" + "x".repeat(t * 3 + 5);
  var c1 = des3Shim.createDes3Ecb(key, false);
  var enc = Buffer.concat([c1.update(msg, "utf8"), c1.final()]);
  var d1 = des3Shim.createDes3Ecb(key, true);
  var dec = Buffer.concat([d1.update(enc), d1.final()]).toString("utf8");
  assert.strictEqual(dec, msg, "PKCS7 roundtrip mismatch at vector " + t);
}
console.log("[PASS] 25/25 3DES-ECB FIPS 46-3 Rust WASM <-> Pure-JS parity vectors");

// 2. M3U parser verification
var sampleM3u = [
  "#EXTM3U",
  '#EXTINF:-1 tvg-logo="https://img.example/1.png" group-title="Deportes", ESPN "HD" Perú',
  "https://cdn.example/espn/playlist.m3u8",
  '#EXTINF:-1 tvg-name="Canal Sin Título" group-title="",',
  "#EXTGRP:Cine & Series",
  "http://127.0.0.1:8080/live/2.ts",
  ""
].join("\n");

var parsed = wasmBridge.parseM3u(sampleM3u);
assert.ok(Array.isArray(parsed) && parsed.length === 2, "M3U count === 2");
assert.strictEqual(parsed[0].name, 'ESPN "HD" Perú');
assert.strictEqual(parsed[0].group, "Deportes");
assert.strictEqual(parsed[0].logo, "https://img.example/1.png");
assert.strictEqual(parsed[0].channelCode, "m3u_1");
assert.strictEqual(parsed[1].name, "Canal Sin Título");
assert.strictEqual(parsed[1].group, "Cine & Series");
console.log("[PASS] Rust WASM M3U parser verification");

// 3. Search scorer check
assert.strictEqual(wasmBridge.searchScore("Acción", "accion"), 1000);
assert.strictEqual(wasmBridge.searchScore("dragon", "Dragon Ball Z"), 750);
assert.strictEqual(wasmBridge.searchScore("z", "Dragon Ball Z"), 500);
console.log("[PASS] Rust WASM search scorer verification");

// 4. Micro-benchmark (10,000 DES3 blocks + 2,000 M3U channels)
var bKey = crypto.randomBytes(24);
var bData = crypto.randomBytes(10000 * 8);
var jsRef = des3Shim.createDes3Ecb(bKey, false);

var t0 = Date.now();
for (var k = 0; k < bData.length; k += 8) {
  jsRef._rawBlock(bData.subarray(k, k + 8));
}
var jsMs = Date.now() - t0;

var t1 = Date.now();
wasmBridge.des3EcbBlocks(bKey, bData, false);
var wasmMs = Date.now() - t1;

var bigM3u = "#EXTM3U\n";
for (var m = 1; m <= 2000; m++) {
  bigM3u += '#EXTINF:-1 tvg-logo="https://ex.com/' + m + '.png" group-title="HD",Canal ' + m + '\nhttp://ex.com/' + m + ".m3u8\n";
}
var t2 = Date.now();
var bigParsed = wasmBridge.parseM3u(bigM3u);
var m3uMs = Date.now() - t2;
assert.strictEqual(bigParsed.length, 2000);

console.log(
  "[BENCH] 3DES 10k blocks: pure-JS=" +
    jsMs +
    "ms vs Rust-WASM=" +
    wasmMs +
    "ms (speedup=" +
    (jsMs / Math.max(1, wasmMs)).toFixed(1) +
    "x) | 2k M3U parse=" +
    m3uMs +
    "ms"
);
