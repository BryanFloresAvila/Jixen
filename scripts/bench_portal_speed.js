#!/usr/bin/env node
"use strict";

/*
 * Mide el arranque realista de Jixen:
 *   1) ensureSession() — activación anónima + reclamo de prueba (o sesión guardada)
 *   2) las 7 raíces del catálogo llamadas en paralelo, como hace js/app.js
 *
 * Uso:
 *   node scripts/bench_portal_speed.js [--data-dir DIR] [--label NOMBRE]
 *
 * Imprime un JSON por stdout y los logs del proveedor por stderr.
 * Para el arranque en caliente, pasar el mismo --data-dir dos veces.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const i = argv.indexOf("--" + name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : fallback;
}

const label = arg("label", "bench");
const dataDir = arg("data-dir", path.join(os.tmpdir(), "jixen-bench-" + process.pid));
fs.mkdirSync(dataDir, { recursive: true });
process.env.JIXEN_DATA_DIR = dataDir;

console.log = (...a) => console.error(...a);

const provider = require(path.join(__dirname, "..", "service", "provider.js"));
provider.applyRemoteConfig(
  JSON.parse(fs.readFileSync(path.join(__dirname, "..", "remote-config.json"), "utf8"))
);

const roots = Object.keys(provider.constants.ROOT_CODES);

function timed(promise) {
  const t0 = Date.now();
  return promise.then((value) => ({ value, ms: Date.now() - t0 }));
}

const ensureP = new Promise((resolve, reject) => {
  provider.ensureSession((err) => (err ? reject(err) : resolve()));
});

(async () => {
  const t0 = Date.now();
  await ensureP;
  const ensureMs = Date.now() - t0;

  const rootResults = await Promise.all(
    roots.map((root) =>
      timed(
        new Promise((resolve) => {
          provider.home(root, 1, (err, data) => resolve({ err: err ? err.message : null, items: data ? data.items.length : 0 }));
        })
      ).then((r) => ({
        root,
        ms: r.ms,
        items: r.value.items,
        error: r.value.err,
      }))
    )
  );

  const maxRootMs = Math.max(...rootResults.map((r) => r.ms));
  const out = {
    label,
    at: new Date().toISOString(),
    dataDir,
    userId: provider.session.userId || null,
    usesSeed: !!provider.session.usesSeed,
    ensureMs,
    roots: rootResults,
    rootsTotalMs: maxRootMs,
    firstDataAfterStartMs: ensureMs + Math.min(...rootResults.map((r) => r.ms)),
    allRootsAfterStartMs: ensureMs + maxRootMs,
  };
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  process.exit(0);
})().catch((e) => {
  console.error("[bench] error:", e && e.stack || e);
  process.exit(1);
});
