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
    ...walkFiles(path.join(ROOT, "config"), ".js", skip)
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
  assert(
    parsed.roots && parsed.roots.masnew_explorar && parsed.roots.masnew_explorar.added > 0,
    "data/portal.json must include the masnew_explorar root"
  );
  pass(`Portal snapshot valid (${parsed.items.length} items, lazy JSON, data/portal.js removed)`);
}

function checkCatalogCoverage() {
  const providerSrc = fs.readFileSync(path.join(ROOT, "service/provider.js"), "utf8");
  assert(
    providerSrc.includes('explore: "masnew_explorar"') && providerSrc.includes('explore: "explorar"'),
    "provider must expose the explore root and its category"
  );
  const apiSrc = fs.readFileSync(path.join(ROOT, "config/api.js"), "utf8");
  assert(apiSrc.includes('"explore"'), "config/api.js roots must include explore");
  const appSrc = fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8");
  assert(
    appSrc.includes("Array.isArray(v.roots)") && appSrc.includes("scheduleRetry(8e3)"),
    "app catalog sync must use configured roots and retry missing roots"
  );
  assert(!appSrc.includes("setTimeout(finish, 6500)"), "app must not abandon catalog roots after 6.5s");
  pass("Catalog coverage checks passed (explore root + missing-root retry)");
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
  process.env.JIXEN_FORCE_HTTP_BUS = "1";
  process.env.JIXEN_BUS_PORT = String(freePort);
  const busPath = path.join(ROOT, "service/local-bus.js");
  delete require.cache[require.resolve(busPath)];
  const LocalBus = require(busPath);
  const svc = new LocalBus("test.ci.service");
  svc.register("ping", (m) => m.respond({ returnValue: true }));
  await new Promise((r) => setTimeout(r, 100));

  const evil = await httpGet(freePort, "/health", { Origin: "https://evil.com" });
  assert.strictEqual(evil.status, 403, `Expected 403 for evil Origin, got ${evil.status}`);

  for (const [label, hdrs] of [
    ["null", { Origin: "null" }],
    ["empty", {}],
    ["localhost", { Origin: "http://localhost:8080" }],
    ["widget", { Origin: "widget://JixenTV001" }],
    ["app", { Origin: "app://jixen" }]
  ]) {
    const ok = await httpGet(freePort, "/health", hdrs);
    assert.strictEqual(ok.status, 200, `Expected 200 for ${label} Origin, got ${ok.status}`);
  }
  pass("local-bus Origin allowlist passed (evil -> 403; null/empty/localhost/widget/app -> 200)");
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

function checkNoLegacyUrlRequire() {
  const files = walkFiles(path.join(ROOT, "service"), ".js", new Set(["node_modules"]));
  for (const f of files) {
    const txt = fs.readFileSync(f, "utf8");
    assert(!/require\(\s*["']url["']\s*\)/.test(txt), `${path.relative(ROOT, f)} still uses legacy require("url")`);
  }
  pass(`No legacy require("url") across ${files.length} service files`);
}

function checkBrandAndVersion() {
  const cfg = fs.readFileSync(path.join(ROOT, "config.xml"), "utf8");
  assert(cfg.includes('version="1.0.0"'), "config.xml version must be 1.0.0");
  assert(cfg.includes("<name>Jixen</name>"), "config.xml name must be Jixen");
  assert(fs.existsSync(path.join(ROOT, "service/wasm/jixen_core.wasm")), "service/wasm/jixen_core.wasm missing");
  assert(!fs.existsSync(path.join(ROOT, "js/webOSTV.js")), "legacy js/webOSTV.js should be deleted");

  const runtimeAdapters = new Set([
    "js/boot.js",
    "js/platform-bridge.js",
    "service/local-bus.js"
  ]);
  const alwaysForbidden = ["xuper", "magis"];
  const uiForbidden = ["webos", "palmsystem", "palmservice"];
  const targets = [
    path.join(ROOT, "index.html"),
    path.join(ROOT, "README.md"),
    path.join(ROOT, "config/api.js"),
    path.join(ROOT, "data/catalog.js"),
    ...walkFiles(path.join(ROOT, "css"), ".css", new Set()),
    ...walkFiles(path.join(ROOT, "js"), ".js", new Set()),
    ...walkFiles(path.join(ROOT, "service"), ".js", new Set(["node_modules"]))
  ];
  const violations = [];
  for (const f of targets) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    if (rel.endsWith(".min.js")) continue;
    // Strip allowed GitHub repository URL slug until repo rename
    const clean = fs.readFileSync(f, "utf8").replace(/BryanFloresAvila\/xuper-tizen-tv/g, "").toLowerCase();
    for (const term of alwaysForbidden) {
      if (clean.includes(term)) {
        violations.push(`${rel}: contains '${term}'`);
      }
    }
    if (!runtimeAdapters.has(rel)) {
      for (const term of uiForbidden) {
        if (clean.includes(term)) {
          violations.push(`${rel}: contains '${term}'`);
        }
      }
    }
  }
  assert.strictEqual(violations.length, 0, "Brand hygiene violations:\n  " + violations.join("\n  "));
  const appSrc = fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8");
  assert(
    appSrc.includes("function _isBackKey") && appSrc.includes("10009 === code") && appSrc.includes('"Return" === key'),
    "js/app.js must handle Back keyCode 10009 and key 'Return' in _isBackKey"
  );
  const bootSrc = fs.readFileSync(path.join(ROOT, "js/boot.js"), "utf8");
  assert(
    bootSrc.includes("isNativeMediaHost"),
    "js/boot.js must expose isNativeMediaHost on JixenDevice"
  );
  assert(
    appSrc.includes("isNativeMediaHost") && appSrc.includes("function openLiveSearch") && appSrc.includes("function _liveCatMeta") && appSrc.includes("pcat-tabs"),
    "js/app.js must use isNativeMediaHost, openLiveSearch, _liveCatMeta, and pcat-tabs"
  );
  const htmlSrc = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert(
    htmlSrc.includes('id="pcat-tabs"') && htmlSrc.includes('id="live-search-modal"'),
    "index.html must include #pcat-tabs and #live-search-modal"
  );
  pass(`Brand hygiene & v1.0.0 checks passed (${targets.length} files clean)`);
}

function checkUrlCompat() {
  const urlCompat = require(path.join(ROOT, "service/url-compat.js"));
  const abs = urlCompat.parse("https://example.com:8443/a/b?foo=bar");
  assert.strictEqual(abs.protocol, "https:");
  assert.strictEqual(abs.hostname, "example.com");
  assert.strictEqual(abs.port, "8443");
  assert.strictEqual(abs.host, "example.com:8443");
  assert.strictEqual(abs.path, "/a/b?foo=bar");
  abs.method = "GET"; // mutable plain object check

  const rel = urlCompat.parse("/rpc/ping?q=hello", true);
  assert.strictEqual(rel.protocol, null);
  assert.strictEqual(rel.hostname, null);
  assert.strictEqual(rel.pathname, "/rpc/ping");
  assert.strictEqual(rel.query.q, "hello");

  const v6 = urlCompat.parse("http://[::1]:8080/test");
  assert.strictEqual(v6.hostname, "::1");
  assert.strictEqual(v6.port, "8080");
  assert.strictEqual(v6.host, "[::1]:8080");

  assert.strictEqual(urlCompat.resolve("https://a.com/x/y", "../z"), "https://a.com/z");
  pass("url-compat unit tests passed (abs, rel+query, IPv6 brackets, resolve)");
}

function checkErrorRing() {
  const errorRing = require(path.join(ROOT, "service/error-ring.js"));
  errorRing.clear();
  for (let i = 0; i < 60; i++) {
    errorRing.record("test", `err-${i} token=secret123 auth=abc Bearer xyz.123`);
  }
  const items = errorRing.list();
  assert.strictEqual(items.length, 50, `Expected ring cap 50, got ${items.length}`);
  assert(!items[items.length - 1].msg.includes("secret123"), "token not redacted");
  assert(!items[items.length - 1].msg.includes("Bearer xyz.123"), "Bearer token not redacted");
  assert(items[items.length - 1].msg.includes("[redacted]"), "redacted marker missing");
  errorRing.clear();
  assert.strictEqual(errorRing.list().length, 0, "clear() did not empty ring");
  pass("error-ring unit tests passed (cap 50, secret redaction, clear)");
}

function checkZeroDeprecations() {
  const script = [
    `const http = require("http");`,
    `const urlCompat = require(${JSON.stringify(path.join(ROOT, "service/url-compat.js"))});`,
    `const errorRing = require(${JSON.stringify(path.join(ROOT, "service/error-ring.js"))});`,
    `const proxy = require(${JSON.stringify(path.join(ROOT, "service/proxy.js"))});`,
    `urlCompat.parse("https://example.com/a?b=1", true);`,
    `urlCompat.resolve("https://a.com/x/y", "../z");`,
    `errorRing.record("depcheck", "ok");`,
    `proxy.start(err => {`,
    `  if (err) { console.error(err); process.exit(1); }`,
    `  const b = Buffer.from("http://127.0.0.1:18550/health", "utf8").toString("base64").replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/g,"");`,
    `  http.get({ host: "127.0.0.1", port: proxy.port(), path: "/img/" + b }, res => {`,
    `    res.resume(); res.on("end", () => process.exit(res.statusCode === 403 ? 0 : 1));`,
    `  }).on("error", e => { console.error(e); process.exit(1); });`,
    `});`
  ].join("\n");
  execFileSync(process.execPath, ["--throw-deprecation", "-e", script], { stdio: "pipe", timeout: 10000 });
  pass("node --throw-deprecation passed (0 [DEP0169] / [DEP0005] warnings)");
}

function checkIpkBuild() {
  const os = require("os");
  const outIpk = path.join(os.tmpdir(), "Jixen-ci-" + process.pid + ".ipk");
  const pyCheck = `
import io, json, os, subprocess, sys, tarfile
out_ipk = sys.argv[1]
root = sys.argv[2]
subprocess.run(["python3", os.path.join(root, "scripts/build_ipk.py"), "--out", out_ipk], check=True, stdout=subprocess.PIPE)
raw = open(out_ipk, "rb").read()
assert raw.startswith(b"!<arch>\\n"), "invalid ar magic"
pos = 8
members = {}
while pos < len(raw):
    hdr = raw[pos:pos+60].decode("ascii")
    pos += 60
    name = hdr[:16].strip().rstrip("/")
    size = int(hdr[48:58].strip())
    members[name] = raw[pos:pos+size]
    pos += size + (size % 2)
assert set(["debian-binary", "control.tar.gz", "data.tar.gz"]).issubset(members), f"missing ar members: {members.keys()}"
assert members["debian-binary"] == b"2.0\\n"
with tarfile.open(fileobj=io.BytesIO(members["control.tar.gz"]), mode="r:gz") as ctf:
    ctrl = ctf.extractfile("./control").read().decode("utf-8")
    assert "Package: app.jixen.media" in ctrl and "Version: 1.0.0" in ctrl
with tarfile.open(fileobj=io.BytesIO(members["data.tar.gz"]), mode="r:gz") as dtf:
    names = set(dtf.getnames())
    must = [
        "./usr/palm/packages/app.jixen.media/packageinfo.json",
        "./usr/palm/applications/app.jixen.media/appinfo.json",
        "./usr/palm/applications/app.jixen.media/index.html",
        "./usr/palm/services/app.jixen.media.service/services.json",
        "./usr/palm/services/app.jixen.media.service/index.js",
        "./usr/palm/services/app.jixen.media.service/wasm/jixen_core.wasm",
    ]
    for m in must:
        assert m in names, f"missing in ipk: {m}"
    for j in must[:2] + [must[3]]:
        json.loads(dtf.extractfile(j).read().decode("utf-8"))
    html = dtf.extractfile("./usr/palm/applications/app.jixen.media/index.html").read().decode("utf-8")
    assert "$WEBAPIS" not in html and 'type="module"' not in html, "WGT-only script leaked into IPK index.html"
    assert "./usr/palm/services/app.jixen.media.service/entry.js" not in names
os.remove(out_ipk)
print("IPK OK", len(raw), len(names))
`;
  execFileSync("python3", ["-c", pyCheck, outIpk, ROOT], { stdio: "pipe", timeout: 20000 });
  pass("IPK build & POSIX ar/tar validation passed (appinfo, packageinfo, services, stripped HTML)");
}

function checkAndroidSupport() {
  const mustExist = [
    "android/settings.gradle.kts",
    "android/build.gradle.kts",
    "android/app/build.gradle.kts",
    "android/app/src/main/AndroidManifest.xml",
    "android/app/src/main/java/app/jixen/media/JixenApplication.kt",
    "android/app/src/main/java/app/jixen/media/di/AppContainer.kt",
    "android/app/src/main/java/app/jixen/media/domain/crypto/PortalCipher.kt",
    "android/app/src/main/java/app/jixen/media/domain/crypto/LiveStreamSigner.kt",
    "android/app/src/main/java/app/jixen/media/domain/parser/M3uParser.kt",
    "android/app/src/main/java/app/jixen/media/domain/security/SsrfGuard.kt",
    "android/app/src/main/java/app/jixen/media/domain/security/OriginValidator.kt",
    "android/app/src/main/java/app/jixen/media/domain/hls/HlsManifestRewriter.kt",
    "android/app/src/main/java/app/jixen/media/data/config/PortalConfigStore.kt",
    "android/app/src/main/java/app/jixen/media/data/config/SeedStore.kt",
    "android/app/src/main/java/app/jixen/media/data/network/DohDnsResolver.kt",
    "android/app/src/main/java/app/jixen/media/data/portal/PortalApiClient.kt",
    "android/app/src/main/java/app/jixen/media/data/portal/SessionManager.kt",
    "android/app/src/main/java/app/jixen/media/data/portal/PortalCatalogRepository.kt",
    "android/app/src/main/java/app/jixen/media/server/LocalAssetServer.kt",
    "android/app/src/main/java/app/jixen/media/server/MediaProxyServer.kt",
    "android/app/src/main/java/app/jixen/media/server/LocalRpcServer.kt",
    "android/app/src/main/java/app/jixen/media/player/ExoPlayerController.kt",
    "android/app/src/main/java/app/jixen/media/presentation/MainActivity.kt",
    "android/app/src/main/java/app/jixen/media/presentation/RemoteKeyMapper.kt",
    "android/app/src/main/java/app/jixen/media/presentation/WebViewBridge.kt",
    "android/app/src/main/res/drawable/tv_banner.xml",
    "android/app/src/main/res/xml/network_security_config.xml",
    "android/app/src/test/java/app/jixen/media/DomainCoreTest.kt",
    "android/README.md"
  ];
  for (const rel of mustExist) {
    assert(fs.existsSync(path.join(ROOT, rel)), `Missing Android file: ${rel}`);
  }
  assert(!fs.existsSync(path.join(ROOT, "android/app/src/main/cpp")), "Legacy nodejs-mobile cpp/ directory must be removed");

  const manifestXml = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert(manifestXml.includes('android:name=".JixenApplication"'), "AndroidManifest missing JixenApplication");
  assert(manifestXml.includes('android:name=".presentation.MainActivity"'), "AndroidManifest missing presentation.MainActivity");
  assert(manifestXml.includes("android.intent.category.LEANBACK_LAUNCHER"), "AndroidManifest missing LEANBACK_LAUNCHER");
  assert(manifestXml.includes("android.intent.category.LAUNCHER"), "AndroidManifest missing LAUNCHER");
  assert(manifestXml.includes("@drawable/tv_banner"), "AndroidManifest missing tv_banner");
  assert(manifestXml.includes("@xml/network_security_config"), "AndroidManifest missing network_security_config");

  const gradleSrc = fs.readFileSync(path.join(ROOT, "android/app/build.gradle.kts"), "utf8");
  assert(gradleSrc.includes('applicationId = "app.jixen.media"'), "app/build.gradle.kts applicationId mismatch");
  assert(!gradleSrc.includes("externalNativeBuild") && !gradleSrc.includes("libnode"), "app/build.gradle.kts must not bundle libnode/CMake");

  const bootSrc = fs.readFileSync(path.join(ROOT, "js/boot.js"), "utf8");
  assert(bootSrc.includes("JixenAndroid") && bootSrc.includes("isAndroid"), "js/boot.js missing Android host detection");

  const bridgeSrc = fs.readFileSync(path.join(ROOT, "js/platform-bridge.js"), "utf8");
  assert(bridgeSrc.includes("JixenAndroid") && bridgeSrc.includes("ensureService"), "js/platform-bridge.js missing Android ensureService hook");

  const playerSrc = fs.readFileSync(path.join(ROOT, "js/native-player.js"), "utf8");
  assert(playerSrc.includes("JixenAndroidPlayer") && playerSrc.includes("__jixenAndroidPlayerEvent"), "js/native-player.js missing Android ExoPlayer bridge");

  for (const svcFile of ["service/provider.js", "service/index.js", "service/remote-config.js"]) {
    const src = fs.readFileSync(path.join(ROOT, svcFile), "utf8");
    assert(src.includes("JIXEN_DATA_DIR"), `${svcFile} must honor JIXEN_DATA_DIR`);
  }

  // Enforce zero Android framework imports in pure domain/ layer.
  for (const f of walkFiles(path.join(ROOT, "android/app/src/main/java/app/jixen/media/domain"), ".kt", new Set())) {
    const src = fs.readFileSync(f, "utf8");
    assert(!src.includes("import android."), `Pure domain file must not import android.*: ${path.relative(ROOT, f)}`);
  }

  const assetsWeb = path.join(ROOT, "android/app/src/main/assets/web");
  const assetsCfg = path.join(ROOT, "android/app/src/main/assets/config");
  try {
    execFileSync("python3", [path.join(ROOT, "scripts/build_apk.py"), "--sync-assets-only"], { stdio: "pipe", timeout: 20000 });
    const webIndex = fs.readFileSync(path.join(assetsWeb, "index.html"), "utf8");
    assert(!webIndex.includes("$WEBAPIS") && !webIndex.includes('type="module"'), "WGT-only script leaked into Android assets/web/index.html");
    const fallbackRaw = fs.readFileSync(path.join(assetsCfg, "seeds-fallback.json"), "utf8");
    JSON.parse(fallbackRaw);
  } finally {
    fs.rmSync(assetsWeb, { recursive: true, force: true });
    fs.rmSync(assetsCfg, { recursive: true, force: true });
  }

  pass("Android Clean Architecture & asset sync check passed (pure domain, zero libnode/NDK, stripped HTML, seeds-fallback)");
}

(async () => {
  checkJsSyntax();
  checkCssAudit();
  checkSecurityInvariants();
  checkNoLegacyUrlRequire();
  checkBrandAndVersion();
  checkPortalSnapshot();
  checkCatalogCoverage();
  checkUrlCompat();
  checkErrorRing();
  checkZeroDeprecations();
  checkIpkBuild();
  checkAndroidSupport();
  await checkTsIndexer();
  await checkProxySsrf();
  await checkOriginAllowlist();
  console.log(`\nALL ${passed} CI CHECKS PASSED`);
  process.exit(0);
})().catch((err) => {
  console.error("[FAIL]", err && err.stack ? err.stack : err);
  process.exit(1);
});
