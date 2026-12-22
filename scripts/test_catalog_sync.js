#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
const a = src.indexOf('  function j() {');
const b = src.indexOf('\n  function W(e, t) {', a);
if (a < 0 || b < 0) throw new Error('j() no encontrada');
const code = src.slice(a, b);
function makeJ() {
  const state = { u: [], m: { refreshing: false, error: null, roots: 0, lastSync: 0, retryTimer: null }, commits: 0, timers: [] };
  const b = {};
  const F = () => [];
  const C = (x) => Array.isArray(x) ? x : (x && Array.isArray(x.items) ? x.items : []);
  const q = (arr) => { state.commits++; state.u = arr.slice(); };
  const $ = () => {};
  const en = () => {};
  const _loadPortalSnapshot = (cb) => cb(new Error('none'), null);
  const z = (name, payload, cb) => { state.calls = (state.calls || []); state.calls.push(payload.root); state.handler(payload.root, cb); };
  const j = new Function('m', 'y', 'u', 'z', '$', 'F', 'q', 'C', '_loadPortalSnapshot', 'en', 'b', code + '\nreturn j;')(
    state.m, ['a', 'b', 'c'], state.u, z, $, F, q, C, _loadPortalSnapshot, en, b
  );
  return { j, state, setHandler: (h) => { state.handler = h; } };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  // 1) all roots succeed
  {
    const { j, state, setHandler } = makeJ();
    setHandler((root, cb) => cb(null, { items: [{ id: root, category: root }] }));
    j();
    await sleep(1);
    if (state.m.roots !== 3 || state.u.length !== 3 || state.m.retryTimer) throw new Error('all-success failed: ' + JSON.stringify(state.m));
    console.log('PASS all roots complete');
  }
  // 2) one root fails twice; must be retried after settle and eventually included
  {
    const { j, state, setHandler } = makeJ();
    let nb = 0;
    setHandler((root, cb) => {
      if (root === 'b' && nb++ < 2) return cb(new Error('boom'));
      cb(null, { items: [{ id: root, category: root }] });
    });
    const oldST = global.setTimeout;
    global.setTimeout = (fn, ms) => oldST(fn, Math.min(ms, 10));
    j();
    await new Promise(r => oldST(r, 120));
    global.setTimeout = oldST;
    if (state.m.roots !== 3 || state.u.length !== 3) throw new Error('failed-root retry did not complete: roots=' + state.m.roots + ' u=' + state.u.map(x=>x.id).join(',') + ' retryTimer=' + !!state.m.retryTimer + ' calls=' + JSON.stringify(state.calls||[]));
    if (state.m.retryTimer) throw new Error('retry timer should be cleared');
    console.log('PASS failed root retried and content included; calls=' + JSON.stringify(state.calls));
  }
  // 3) slow roots: must not drop content even beyond a 6.5s-equivalent deadline
  {
    const { j, state, setHandler } = makeJ();
    setHandler((root, cb) => setTimeout(() => cb(null, { items: [{ id: root, category: root }] }), 100));
    j();
    await sleep(250);
    if (state.m.roots !== 3 || state.u.length !== 3) throw new Error('slow roots lost: ' + JSON.stringify(state.m));
    if (state.commits < 3) throw new Error('expected progressive commits, got ' + state.commits);
    console.log('PASS slow roots all included, commits=' + state.commits);
  }
  console.log('ALL J-SYNC HARNESS CHECKS PASSED');
})().catch(e => { console.error('[FAIL]', e.stack || e); process.exit(1); });
