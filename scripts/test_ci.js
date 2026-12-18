#!/usr/bin/env node
"use strict";

/**
 * XuperMH unified CI verification suite (zero external dependencies).
 * Checks syntax, CSS architecture, security invariants, lazy portal snapshot,
 * live SSRF guard, live Origin allowlist, and MPEG-TS indexer unit test.
 */

const assert = require("assert");
const fs = require("fs");
const http = require("http");
const net = require("net");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
let passed = 0;

function pass(msg) {
  passed++;
  console.log("[PASS] " + msg);
}

function walkFiles(dir, extFilter, skipDirs) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs && skipDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, extFilter, skipDirs));
    } else if (!extFilter || entry.name.endsWith(extFilter)) {
      out.push(full);
    }
  }
  return out;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

function httpGet(port, reqPath, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: reqPath, method: "GET", headers: headers || {} },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => resolve({ status: res.statusCode, body, headers: res.headers }));
      }
    );
    req.setTimeout(5000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

function b64u(s) {
  return Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function checkJsSyntax() {
  const skip = new Set(["node_modules"]);
  const files = [
    ...walkFiles(path.join(ROOT, "js"), ".js", skip),
    ...walkFiles(path.join(ROOT, "service"), ".js", skip),
    ...walkFiles(path.join(ROOT, "config"), ".js", skip),
    ...walkFiles(path.join(ROOT, "service/node_modules/webos-service"), ".js", new Set())
  ];
  for (const f of files) {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  }
  pass(`node --check passed on ${files.length} JS files`);
}

function checkCssAudit() {
  const cssDir = path.join(ROOT, "css");
  const files = walkFiles(cssDir, ".css", new Set());
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const txt = fs.readFileSync(f, "utf8");
    assert(!txt.includes("!important"), `${rel} contains !important`);
    const cleaned = txt.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    const opens = (cleaned.match(/\{/g) || []).length;
    const closes = (cleaned.match(/\}/g) || []).length;
    assert.strictEqual(opens, closes, `${rel} unbalanced braces (${opens} vs ${closes})`);
  }
  const mainCss = fs.readFileSync(path.join(cssDir, "main.css"), "utf8");
  const imports = [...mainCss.matchAll(/@import\s+url\(["']([^"']+)["']\)/g)].map((m) => m[1]);
  assert(imports.length > 0, "css/main.css has no @import rules");
  for (const imp of imports) {
    const target = path.join(cssDir, imp);
    assert(fs.existsSync(target), `css/main.css imports missing file: ${imp}`);
  }
  pass(`CSS audit passed (${files.length} files, 0 !important, balanced braces, ${imports.length} @imports valid)`);
}

function checkSecurityInvariants() {
  const skip = new Set(["node_modules"]);
  const files = [
    ...walkFiles(path.join(ROOT, "js"), ".js", skip),
    ...walkFiles(path.join(ROOT, "service"), ".js", skip)
  ];
  for (const f of files) {
    const txt = fs.readFileSync(f, "utf8");
    assert(!txt.includes("new Buffer("), `${path.relative(ROOT, f)} contains deprecated new Buffer(`);
  }
  const cfg = fs.readFileSync(path.join(ROOT, "config.xml"), "utf8");
  assert(!cfg.includes("unsafe-eval"), "config.xml contains unsafe-eval");
  pass("Security audit passed (0 new Buffer(, no unsafe-eval in config.xml)");
}

function checkPortalSnapshot() {
  const pJson = path.join(ROOT, "data/portal.json");
  const pJs = path.join(ROOT, "data/portal.js");
  assert(fs.existsSync(pJson), "data/portal.json missing");
  assert(!fs.existsSync(pJs), "deprecated data/portal.js should not exist");
  const parsed = JSON.parse(fs.readFileSync(pJson, "utf8"));
  assert(Array.isArray(parsed.items) && parsed.items.length > 0, "data/portal.json has empty items");
  pass(`Portal snapshot valid (${parsed.items.length} items, lazy JSON, data/portal.js removed)`);
}

async function checkProxySsrf() {
  const proxy = require(path.join(ROOT, "service/proxy.js"));
  await new Promise((res, rej) => proxy.start((e) => (e ? rej(e) : res())));
  const port = proxy.port();
  const blocked = [
    "http://127.0.0.1:18550/health",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost:8080/",
    "http://[::1]:8080/",
    "http://[::ffff:127.0.0.1]:18550/health"
  ];
  for (const target of blocked) {
    const r = await httpGet(port, "/img/" + b64u(target));
    assert.strictEqual(r.status, 403, `Expected 403 for ${target}, got ${r.status}`);
    assert(r.body.includes("url bloqueada"), `Expected 'url bloqueada' for ${target}, got ${r.body}`);
  }
  pass(`Proxy SSRF guard passed (${blocked.length}/${blocked.length} vectors blocked with 403)`);
}

async function checkOriginAllowlist() {
  const freePort = await getFreePort();
  process.env.XUPER_SHIM_PORT = String(freePort);
  const shimPath = path.join(ROOT, "service/node_modules/webos-service/index.js");
  delete require.cache[require.resolve(shimPath)];
  const Service = require(shimPath);
  const svc = new Service("test.ci.service");
  svc.register("ping", (m) => m.respond({ returnValue: true }));
  await new Promise((r) => setTimeout(r, 100));

  const evil = await httpGet(freePort, "/health", { Origin: "https://evil.com" });
  assert.strictEqual(evil.status, 403, `Expected 403 for evil Origin, got ${evil.status}`);

  for (const [label, hdrs] of [
    ["null", { Origin: "null" }],
    ["empty", {}],
    ["localhost", { Origin: "http://localhost:8080" }]
  ]) {
    const ok = await httpGet(freePort, "/health", hdrs);
    assert.strictEqual(ok.status, 200, `Expected 200 for ${label} Origin, got ${ok.status}`);
  }
  pass("webos-service Origin allowlist passed (evil -> 403; null/empty/localhost -> 200)");
}

function encodePts(pts) {
  // 5-byte PES PTS encoding (marker prefix 0010)
  const b0 = 0x20 | ((Math.floor(pts / 536870912) & 0x07) << 1) | 0x01;
  const b1 = Math.floor(pts / 4194304) & 0xff;
  const b2 = ((Math.floor(pts / 16384) & 0x7f) << 1) | 0x01;
  const b3 = Math.floor(pts / 128) & 0xff;
  const b4 = ((pts & 0x7f) << 1) | 0x01;
  return [b0, b1, b2, b3, b4];
}

function makeTsPacket(pid, pusi, payload) {
  const pkt = Buffer.alloc(188, 0xff);
  pkt[0] = 0x47;
  pkt[1] = (pusi ? 0x40 : 0x00) | ((pid >> 8) & 0x1f);
  pkt[2] = pid & 0xff;
  pkt[3] = 0x10; // payload only
  Buffer.from(payload).copy(pkt, 4);
  return pkt;
}

async function checkTsIndexer() {
  const indexer = require(path.join(ROOT, "service/ts-indexer.js"));
  const pmtPid = 0x0100;
  const vidPid = 0x0101;

  // PAT packet (PID 0) with pointer_field=0, program 1 -> PMT PID 0x0100
  const patPayload = [
    0x00, // pointer_field
    0x00, // table_id = PAT
    0xb0, 0x0d, // section_length = 13
    0x00, 0x01, 0xc1, 0x00, 0x00,
    0x00, 0x01, (pmtPid >> 8) & 0x1f, pmtPid & 0xff,
    0x00, 0x00, 0x00, 0x00 // CRC32 placeholder (not validated by ts-indexer)
  ];

  // PMT packet (PID 0x0100) with AVC stream_type = 27 (0x1b) on PID 0x0101
  const pmtPayload = [
    0x00, // pointer_field
    0x02, // table_id = PMT
    0xb0, 0x12, // section_length = 18
    0x00, 0x01, 0xc1, 0x00, 0x00,
    0xe1, 0x01, // PCR PID
    0xf0, 0x00, // program_info_length = 0
    0x1b, 0xe0 | ((vidPid >> 8) & 0x1f), vidPid & 0xff, 0xf0, 0x00,
    0x00, 0x00, 0x00, 0x00 // CRC32 placeholder
  ];

  // Two video PES packets with AVC IDR NAL (0x00 0x00 0x01 0x65) spaced 6s apart (6 * 90000 = 540000)
  function makeVideoPes(pts) {
    return [
      0x00, 0x00, 0x01, 0xe0, 0x00, 0x00,
      0x80, 0x80, 0x05,
      ...encodePts(pts),
      0x00, 0x00, 0x01, 0x65 // AVC IDR slice NAL unit
    ];
  }

  const stream = Buffer.concat([
    makeTsPacket(0x0000, true, patPayload),
    makeTsPacket(pmtPid, true, pmtPayload),
    makeTsPacket(vidPid, true, makeVideoPes(90000)),   // t = 1s
    makeTsPacket(vidPid, true, makeVideoPes(630000))   // t = 7s (delta = 6s)
  ]);

  await new Promise((resolve, reject) => {
    const idx = indexer.create(stream.length, (start, end, cb) => {
      cb(null, stream.slice(start, end + 1));
    });
    idx.when(() => {
      try {
        assert(idx.segments.length >= 1, `Expected >=1 segment, got ${idx.segments.length}`);
        assert(idx.segments[0].duration >= 5, `Expected duration >= 5s, got ${idx.segments[0].duration}`);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
    idx.start();
  });
  pass("ts-indexer synthetic MPEG-TS test passed (AVC PAT->PMT->IDR segments >= 5s)");
}

(async () => {
  checkJsSyntax();
  checkCssAudit();
  checkSecurityInvariants();
  checkPortalSnapshot();
  await checkTsIndexer();
  await checkProxySsrf();
  await checkOriginAllowlist();
  console.log(`\nALL ${passed} CI CHECKS PASSED`);
  process.exit(0);
})().catch((err) => {
  console.error("[FAIL]", err && err.stack ? err.stack : err);
  process.exit(1);
});
