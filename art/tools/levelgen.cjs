/* Charge Up level generator: original "fill every square" levels with a difficulty curve.

   Rules of a level: an n x n board, one or more phones (each 1 cell, or 2 vertically stacked cells = big phone),
   k chargers and some blockers. Every charger needs a cable that ends in a phone cell, every phone must get at
   least one cable, cables never cross or share a square, and every free square must be covered. Each phone cell
   side takes at most one cable. Phones never touch each other (there is always a square between two phones,
   diagonals included).

   How a level is made (no layouts copied from any game):
     1. place the m phones and random blockers;
     2. grow k cables outward from the phones' free sides, at least one per phone, as random walks (Warnsdorff:
        prefer the square with the fewest free neighbours, so the walk does not strand squares), extend cable ends
        and add 2-square detours into leftover squares, and turn the last stranded squares into blockers;
     3. put a charger at the far end of each cable; the phone cell the cable grew from is its `to`;
     4. count solutions with an exact solver (up to 6, with a node budget that grows with the board) and
        measure its search effort. When the budget runs out the candidate is kept anyway (step 2 built a solution,
        so it is solvable), treated as not unique and scored by the nodes searched; if such a candidate is the one
        kept, it is counted again with 8x the budget so its u is as exact as possible.
   For each level slot several candidates are generated and the one closest to the slot's target difficulty is kept
   (unique solutions are preferred; every 5th level takes the hardest candidate, the level after it an easier one).
   Every slot has its own random seed, so a slot comes out the same in a full run and with --only. Slots run in
   parallel worker threads; the result does not depend on the number of threads.

       node art/tools/levelgen.cjs              -> writes www/js/data.js (all 100 levels)
       node art/tools/levelgen.cjs --only 1,2   -> remakes just those levels and keeps the rest of data.js
       node art/tools/levelgen.cjs --jobs 4     -> worker threads (default: half the CPU threads, at most 10)
       node art/tools/levelgen.cjs --out f.js   -> read/write another file instead of www/js/data.js
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort } = require('worker_threads');

let seed = 20261024;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const slotSeed = (lv) => { seed = (20261024 ^ Math.imul(lv, 2654435761)) >>> 0; for (let i = 0; i < 8; i++) rand(); };
const pick = (a) => a[Math.floor(rand() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* ---------- progression: level number -> board size n, chargers k, phones m, blockers, big phones ---------- */
function slotSpec(lv) {
  const hard = lv % 5 === 0, easyAfter = lv % 5 === 1 && lv > 5;
  let s;
  if (lv === 1) s = { n: 3, k: 1, m: 1, b: [0, 0] };                       // tutorial: one cable fills the board
  else if (lv === 2) s = { n: 4, k: 2, m: 1, b: [0, 0], phone: 'edge' };
  else if (lv === 3) s = { n: 4, k: 2, m: 1, b: [1, 1] };
  else if (lv <= 8) s = { n: 5, k: 3, m: 1, b: [0, 2] };
  else if (lv <= 14) s = { n: 6, k: lv >= 12 ? 4 : 3, m: 1, b: [1, 3] };
  else if (lv <= 20) s = { n: 6, k: 4, m: 2, b: [1, 3] };                  // first two-phone levels
  else if (lv <= 30) s = { n: 7, k: lv <= 25 ? 4 : 5, m: 2, b: [2, 4] };
  else if (lv <= 42) s = { n: 8, k: 5, m: 2, b: [2, 5], tall: lv >= 36 };  // first big phones
  else if (lv <= 55) s = { n: 9, k: 6, m: lv >= 50 ? 3 : 2, b: [3, 6], tall: true };
  else if (lv <= 70) s = { n: 10, k: lv <= 62 ? 6 : 7, m: 3, b: [3, 7], tall: true };
  else if (lv <= 85) s = lv < 78 ? { n: 10, k: 7, m: 3, b: [3, 7], tall: true } : { n: 11, k: 7, m: 3, b: [4, 8], tall: true };
  else s = { n: 11, k: 8, m: lv >= 94 ? 4 : 3, b: [4, 8], tall: true };
  return { phone: 'any', tall: false, ...s, hard, easyAfter, lv };
}

/* Search effort per slot: candidates wanted and the solver's node budget per candidate (the solver does about
   1.5 million nodes a second). Few-cable boards with several phones rarely have a single solution, so the small
   and middle boards screen thousands of cheap candidates to find the unique ones; from 8x8 up unique boards are
   too rare to find and the candidates mostly differ in how many solutions they have and how hard they are. */
function effort(spec) {
  const { n, k, m, lv } = spec;
  if (lv <= 3) return { want: 40, budget: 200000 };
  if (n === 5) return { want: 200, budget: 300000 };
  if (n === 6) return { want: m === 1 ? 600 : 1500, budget: 300000 };
  if (n === 7) return { want: k === 4 ? 4000 : 3000, budget: 500000 };
  if (n === 8) return { want: 1500, budget: 800000 };
  if (n === 9) return { want: 300, budget: 1000000 };
  if (n === 10) return { want: 150, budget: 1500000 };
  return { want: 120, budget: 2000000 };
}
const CAP = 6;

/* ---------- board helpers ---------- */
const key = (x, y) => y * 16 + x;
const adj = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

/* m phones, no two touching (not even diagonally); 'edge' = on the border but not in a corner. */
function placePhones(n, spec) {
  const talls = [];
  for (let p = 0; p < spec.m; p++) talls.push(spec.tall && rand() < 0.5);
  if (spec.tall && !talls.some(Boolean)) talls[0] = true;
  talls.sort((a, b) => b - a);                 // place the big phones first, they need more room
  const out = [];
  for (const tall of talls) {
    const h = tall ? 2 : 1;
    const opts = [];
    for (let y = 0; y <= n - h; y++) for (let x = 0; x < n; x++) {
      const edge = x === 0 || y === 0 || x === n - 1 || y + h - 1 === n - 1;
      const corner = (x === 0 || x === n - 1) && (y === 0 || y + h - 1 === n - 1);
      if (spec.phone === 'edge' && !(edge && !corner)) continue;
      const cells = tall ? [{ x, y }, { x, y: y + 1 }] : [{ x, y }];
      const gap = out.length ? Math.min(...out.flat().flatMap((a) => cells.map((b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))))) : 99;
      if (gap < 2) continue;
      opts.push({ cells, gap });
    }
    if (!opts.length) return null;
    const a = pick(opts), b = pick(opts);      // mild spread: the better of two random spots
    out.push((b.gap > a.gap ? b : a).cells);
  }
  return shuffle(out);
}

/* ---------- 2. grow cables ---------- */
function growLevel(spec) {
  const { n, k } = spec;
  const phones = placePhones(n, spec);
  if (!phones) return null;
  const pk = new Set(phones.flat().map((c) => key(c.x, c.y)));
  const blocked = new Set();
  const nb = spec.b[0] + Math.floor(rand() * (spec.b[1] - spec.b[0] + 1));
  let guard = 0;
  while (blocked.size < nb && guard++ < 200) {
    const x = Math.floor(rand() * n), y = Math.floor(rand() * n);
    if (pk.has(key(x, y))) continue;
    blocked.add(key(x, y));
  }
  // free sides of every phone: the outside square and the phone cell a cable from there plugs into
  const sides = phones.map((ph) => {
    const out = [];
    for (const c of ph) for (const [dx, dy] of DIRS) {
      const x = c.x + dx, y = c.y + dy;
      if (x < 0 || y < 0 || x >= n || y >= n || pk.has(key(x, y)) || blocked.has(key(x, y))) continue;
      out.push({ x, y, to: c });
    }
    return out;
  });
  // one cable per phone first, the rest from any free side (distinct squares)
  const taken = new Set(), starts = [];
  for (let p = 0; p < phones.length; p++) {
    const opts = sides[p].filter((s) => !taken.has(key(s.x, s.y)));
    if (!opts.length) return null;
    const s = pick(opts); taken.add(key(s.x, s.y)); starts.push(s);
  }
  const all = sides.flat();
  while (starts.length < k) {
    const opts = all.filter((s) => !taken.has(key(s.x, s.y)));
    if (!opts.length) return null;
    const s = pick(opts); taken.add(key(s.x, s.y)); starts.push(s);
  }
  const used = new Set([...pk, ...blocked]);
  const paths = starts.map((c) => { used.add(key(c.x, c.y)); return [{ x: c.x, y: c.y }]; });
  const freeN = (x, y) => DIRS.reduce((a, [dx, dy]) => {
    const u = x + dx, v = y + dy;
    return a + (u >= 0 && v >= 0 && u < n && v < n && !used.has(key(u, v)) ? 1 : 0);
  }, 0);
  for (;;) {
    const live = paths.filter((p) => { const h = p[p.length - 1]; return freeN(h.x, h.y) > 0; });
    if (!live.length) break;
    live.sort((a, b) => a.length - b.length);
    const p = rand() < 0.7 ? live[0] : pick(live);
    const h = p[p.length - 1];
    const opts = DIRS.map(([dx, dy]) => ({ x: h.x + dx, y: h.y + dy }))
      .filter((c) => c.x >= 0 && c.y >= 0 && c.x < n && c.y < n && !used.has(key(c.x, c.y)));
    opts.sort((a, b) => freeN(a.x, a.y) - freeN(b.x, b.y) + (rand() - 0.5) * 0.9);
    const c = opts[0];
    used.add(key(c.x, c.y)); p.push(c);
  }
  // leftovers: extend ends, then 2-square detours
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of paths) {
      const h = p[p.length - 1];
      for (const [dx, dy] of DIRS) {
        const c = { x: h.x + dx, y: h.y + dy };
        if (c.x >= 0 && c.y >= 0 && c.x < n && c.y < n && !used.has(key(c.x, c.y))) { used.add(key(c.x, c.y)); p.push(c); changed = true; break; }
      }
    }
    for (const p of paths) {
      for (let i = 0; i + 1 < p.length && !changed; i++) {
        const a = p[i], b = p[i + 1];
        const ox = b.y - a.y, oy = b.x - a.x;   // perpendicular offsets
        for (const s of [1, -1]) {
          const c1 = { x: a.x + ox * s, y: a.y + oy * s }, c2 = { x: b.x + ox * s, y: b.y + oy * s };
          const ok = (c) => c.x >= 0 && c.y >= 0 && c.x < n && c.y < n && !used.has(key(c.x, c.y));
          if (ok(c1) && ok(c2)) { used.add(key(c1.x, c1.y)); used.add(key(c2.x, c2.y)); p.splice(i + 1, 0, c1, c2); changed = true; break; }
        }
      }
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!used.has(key(x, y))) blocked.add(key(x, y));
  if (blocked.size > spec.b[1] + (spec.lv === 1 || spec.lv === 3 ? 0 : 2)) return null;   // levels 1 and 3: exactly the planned blockers
  if (paths.some((p) => p.length < 3)) return null;
  const walls = [...blocked].map((v) => ({ x: v % 16, y: Math.floor(v / 16) }));
  // shuffle the cables so a colour is not tied to a phone; charger at the far end of each cable
  const order = shuffle(paths.map((_, i) => i));
  const outlets = order.map((i, id) => { const p = paths[i]; return { x: p[p.length - 1].x, y: p[p.length - 1].y, id }; });
  const solution = order.map((i) => paths[i].slice().reverse().map((c) => [c.x, c.y]));   // charger -> square next to the phone
  const to = order.map((i) => [starts[i].to.x, starts[i].to.y]);
  return { n, phones, walls, outlets, solution, to };
}

/* ---------- 4. exact solver: counts solutions up to `cap`, with a node budget ----------
   All cables grow at once: each node picks the unfinished cable with the fewest moves (a free square, or plugging
   into an adjacent phone cell) and branches over its moves, so every solution is counted exactly once. Pruning
   (all necessary conditions): every free square still has room to be passed through, every cable end can move,
   every free region touches a cable end and a phone, every phone without a cable can still be reached and there
   are enough unfinished cables for those phones. */
function countSolutions(L, cap, budget) {
  const n = L.n, W = n + 2, N = W * W;
  const NB = [1, -1, W, -W];
  const at = (x, y) => (y + 1) * W + x + 1;
  const st = new Int8Array(N);              // 0 free, 1 blocked (edge, wall, cable), 2 cable end, 3 phone
  const phoneOf = new Int8Array(N).fill(-1);
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === W - 1) st[i] = 1; }
  for (const w of L.walls) st[at(w.x, w.y)] = 1;
  const phones = L.phones || [L.phone];
  const m = phones.length;
  phones.forEach((ph, p) => ph.forEach((c) => { st[at(c.x, c.y)] = 3; phoneOf[at(c.x, c.y)] = p; }));
  const k = L.outlets.length;
  const head = new Int32Array(k);
  L.outlets.forEach((o, i) => { head[i] = at(o.x, o.y); st[head[i]] = 2; });
  const phoneNb = phones.map((ph) => {
    const s = new Set();
    for (const c of ph) for (const d of NB) { const v = at(c.x, c.y) + d; if (st[v] !== 3) s.add(v); }
    return Int32Array.from(s);
  });
  const cells = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) cells.push(at(x, y));
  let free = 0;
  for (const c of cells) if (st[c] === 0) free++;
  const hits = new Int32Array(m), done = new Uint8Array(k);
  const stamp = new Int32Array(N), stack = new Int32Array(N);
  let gen = 0, active = k, nodes = 0, found = 0, aborted = false;

  function cellOk(c) {
    let F = 0, S = 0, P = 0;
    for (let j = 0; j < 4; j++) { const v = st[c + NB[j]]; if (v === 0) F++; else if (v === 2) S++; else if (v === 3) P++; }
    return F >= 2 || (F === 1 ? S + P >= 1 : S >= 1 && P >= 1);
  }
  function headOk(c) {
    for (let j = 0; j < 4; j++) { const v = st[c + NB[j]]; if (v === 0 || v === 3) return true; }
    return false;
  }
  function regionsOk() {
    gen++;
    for (let i = 0; i < cells.length; i++) {
      const c0 = cells[i];
      if (st[c0] !== 0 || stamp[c0] === gen) continue;
      let sp = 0, src = false, ph = false;
      stack[sp++] = c0; stamp[c0] = gen;
      while (sp) {
        const c = stack[--sp];
        for (let j = 0; j < 4; j++) {
          const u = c + NB[j], v = st[u];
          if (v === 0) { if (stamp[u] !== gen) { stamp[u] = gen; stack[sp++] = u; } }
          else if (v === 2) src = true;
          else if (v === 3) ph = true;
        }
      }
      if (!src || !ph) return false;
    }
    return true;
  }
  function phonesOk() {
    let z = 0;
    for (let p = 0; p < m; p++) {
      if (hits[p]) continue;
      z++;
      const nb = phoneNb[p];
      let ok = false;
      for (let j = 0; j < nb.length; j++) { const v = st[nb[j]]; if (v === 0 || v === 2) { ok = true; break; } }
      if (!ok) return false;
    }
    return z <= active;
  }
  function aroundOk(c, skip) {
    for (let j = 0; j < 4; j++) {
      const u = c + NB[j], v = st[u];
      if (v === 0) { if (!cellOk(u)) return false; }
      else if (v === 2 && u !== skip && !headOk(u)) return false;
    }
    return true;
  }

  function search() {
    if (aborted || found >= cap) return;
    if (++nodes > budget) { aborted = true; return; }
    if (active === 0) { found++; return; }       // only reached with every square covered and every phone charged
    let best = -1, bestN = 9;
    for (let i = 0; i < k; i++) {
      if (done[i]) continue;
      const h = head[i];
      let o = 0;
      for (let j = 0; j < 4; j++) { const v = st[h + NB[j]]; if (v === 0 || v === 3) o++; }
      if (o === 0) return;
      if (o < bestN) { bestN = o; best = i; if (o === 1) break; }
    }
    const i = best, h = head[i];
    for (let j = 0; j < 4; j++) {
      const c = h + NB[j], v = st[c];
      if (v === 3) {                            // plug into this phone cell
        const p = phoneOf[c];
        st[h] = 1; done[i] = 1; active--; hits[p]++;
        if (aroundOk(h, -1) && phonesOk() && (active === 0 ? free === 0 : regionsOk())) search();
        hits[p]--; active++; done[i] = 0; st[h] = 2;
      } else if (v === 0) {                     // extend into this free square
        st[h] = 1; st[c] = 2; head[i] = c; free--;
        if (headOk(c) && aroundOk(h, c) && aroundOk(c, c) && phonesOk() && regionsOk()) search();
        free++; head[i] = h; st[c] = 0; st[h] = 2;
      }
      if (aborted || found >= cap) return;
    }
  }
  search();
  return { count: found, nodes, aborted };
}

/* The stored solution must be a legal, winning board (same rules as art/tools/levelcheck.cjs). */
function validate(L) {
  const n = L.n, owner = new Map(), what = new Map();
  const inb = (x, y) => x >= 0 && y >= 0 && x < n && y < n;
  for (const c of L.phones.flat()) what.set(key(c.x, c.y), 'phone');
  for (const w of L.walls) what.set(key(w.x, w.y), 'wall');
  for (const o of L.outlets) what.set(key(o.x, o.y), 'outlet');
  const hit = new Array(L.phones.length).fill(0);
  for (const o of L.outlets) {
    const p = L.solution[o.id], to = L.to[o.id];
    if (!p || p[0][0] !== o.x || p[0][1] !== o.y) return 'sol ' + o.id + ' does not start on its charger';
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i], kk = key(x, y);
      if (!inb(x, y) || owner.has(kk) || (i > 0 && (what.has(kk) || !adj({ x, y }, { x: p[i - 1][0], y: p[i - 1][1] })))) return 'sol ' + o.id + ' illegal at step ' + i;
      owner.set(kk, o.id);
    }
    const last = { x: p[p.length - 1][0], y: p[p.length - 1][1] };
    const pi = L.phones.findIndex((ph) => ph.some((c) => c.x === to[0] && c.y === to[1]));
    if (pi < 0 || !adj(last, { x: to[0], y: to[1] })) return 'to ' + o.id + ' is not a phone cell next to the cable end';
    hit[pi]++;
  }
  if (hit.some((h) => !h)) return 'a phone gets no cable';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = what.get(key(x, y));
    if (w !== 'phone' && w !== 'wall' && !owner.has(key(x, y))) return 'square ' + x + ',' + y + ' not covered';
  }
  return null;
}

/* ---------- pick levels along the curve ---------- */
function makeLevel(lv) {
  slotSeed(lv);
  const spec = slotSpec(lv);
  const { want, budget } = effort(spec);
  const cands = [];
  let grown = 0;
  for (let tries = 0; tries < 20000 && cands.length < want; tries++) {
    const L = growLevel(spec);
    if (!L) continue;
    grown++;
    // first levels: no charger right next to a phone, or the shortest cable looks like the answer
    if (spec.lv <= 3 && L.outlets.some((o) => L.phones.flat().some((p) => adj(p, o)))) continue;
    const bad = validate(L);
    if (bad) throw new Error('slot ' + lv + ': generator built a broken level: ' + bad);
    const r = countSolutions(L, CAP, budget);
    if (!r.aborted && r.count === 0) throw new Error('slot ' + lv + ': solver found no solution for a solvable level');
    const cells = spec.n * spec.n - L.walls.length - L.phones.flat().length;
    // budget ran out: not proven unique, and with a bigger budget such boards nearly always show many solutions
    const count = r.aborted ? CAP : r.count;
    // difficulty: search effort, long cables, few solutions
    const score = Math.log10(r.nodes + 1) * 2 + (cells / spec.k) / 6 - Math.log2(count) * 0.8;
    cands.push({ L, r, score, count });
  }
  if (!cands.length) throw new Error('no level for slot ' + lv);
  cands.sort((a, b) => a.score - b.score);
  // prefer proven one-solution levels; otherwise the candidates with the fewest solutions
  const unique = cands.filter((c) => c.count === 1);
  const fewest = Math.min(...cands.map((c) => c.count));
  const pool = unique.length ? unique : cands.filter((c) => c.count <= Math.max(2, fewest));
  const pickC = spec.hard ? pool[pool.length - 1] : spec.easyAfter ? pool[0] : pool[Math.floor(pool.length * 0.55)];
  const stats = { cands: cands.length, unique: unique.length, aborted: cands.filter((c) => c.r.aborted).length, grown, recheck: '' };
  // the kept level's search ran out of budget: count again with 8x the budget so u says what is known
  let r = pickC.r;
  if (r.aborted) {
    r = countSolutions(pickC.L, CAP, budget * 8);
    stats.recheck = r.aborted ? 'recheck ran out too' : 'recheck: ' + r.count + ' solution(s)';
  }
  return { lv, spec, L: pickC.L, r, score: pickC.score, stats };
}

module.exports = { slotSpec, effort, growLevel, countSolutions, validate, makeLevel };

/* ---------- worker thread: makes the slots it is sent ---------- */
if (!isMainThread) {
  parentPort.on('message', (lv) => {
    const t = Date.now();
    try { parentPort.postMessage({ lv, t, ...makeLevel(lv) }); }
    catch (e) { parentPort.postMessage({ lv, error: e.stack || String(e) }); }
  });
}

/* ---------- main: farm the slots out to worker threads, write data.js ---------- */
function main() {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
  const DATA = path.resolve(arg('--out') || path.join(__dirname, '../../www/js/data.js'));
  const only = arg('--only') ? new Set(arg('--only').split(',').map(Number)) : null;
  const jobs = Math.max(1, Number(arg('--jobs')) || Math.min(10, Math.floor(os.cpus().length / 2)));
  const kept = only ? eval(fs.readFileSync(DATA, 'utf8').match(/const LEVELS = (\[[\s\S]*\]);/)[1]) : null;

  const todo = [];
  for (let lv = 100; lv >= 1; lv--) if (!only || only.has(lv)) todo.push(lv);   // biggest boards first
  const results = new Map();
  const t0 = Date.now();
  const secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  const nw = Math.min(jobs, todo.length);
  console.log(`making ${todo.length} level(s) with ${nw} worker thread(s)`);

  let running = 0, failed = false, finished = false;
  const workers = [];
  const finish = () => {
    if (finished) return;
    finished = true;
    workers.forEach((w) => w.terminate());
    if (failed) { process.exitCode = 1; console.error('nothing written'); return; }
    writeData(DATA, kept, results, t0);
  };
  const feed = (w) => {
    if (failed || !todo.length) { if (running === 0) finish(); return; }
    running++;
    w.postMessage(todo.shift());
  };
  for (let j = 0; j < nw; j++) {
    const w = new Worker(__filename);
    workers.push(w);
    w.on('message', (msg) => {
      running--;
      if (msg.error) { console.error(`slot ${msg.lv} failed: ${msg.error}`); failed = true; feed(w); return; }
      results.set(msg.lv, msg);
      const { spec, L, r, score, stats } = msg;
      const tall = L.phones.some((p) => p.length > 1) ? ' tall' : '';
      console.log(`level ${String(msg.lv).padStart(3)}: ${spec.n}x${spec.n} k=${spec.k} m=${spec.m}${tall} walls=${L.walls.length} ` +
        `sols=${r.count}${r.aborted ? '+ (budget)' : ''} nodes=${r.nodes} score=${score.toFixed(2)} ` +
        `cands=${stats.cands} unique=${stats.unique} aborted=${stats.aborted}${stats.recheck ? ' ' + stats.recheck : ''} (${((Date.now() - msg.t) / 1000).toFixed(1)}s, total ${secs()}s)`);
      feed(w);
    });
    w.on('error', (e) => { console.error('worker error: ' + (e.stack || e)); failed = true; running--; if (running === 0) finish(); });
    feed(w);
  }
}

function writeData(DATA, kept, results, t0) {
  const lines = [];
  for (let lv = 1; lv <= 100; lv++) {
    const m = results.get(lv);
    if (!m) { lines.push('  ' + JSON.stringify(kept[lv - 1])); continue; }
    const { spec, L, r, score } = m;
    const secs = Math.round(14 + spec.n * spec.n * 0.85 + (spec.hard ? 10 : 0)) + 6 * (L.phones.length - 1);
    lines.push('  ' + JSON.stringify({
      n: L.n, phones: L.phones, phone: L.phones.flat(), outlets: L.outlets, walls: L.walls, secs, hard: spec.hard || undefined,
      sol: L.solution, to: L.to, d: +score.toFixed(2), u: Math.max(1, r.count),
    }));
  }
  const header = `/* Levels: 100 original "fill every square" puzzles made by art/tools/levelgen.cjs (do not edit by hand).
   n = board size; phones = the phones, each 1 cell or 2 vertically stacked cells (top first); every phone must get at
   least one cable; phone = all phone cells flattened (for older tools); outlets = chargers (id = cable colour);
   walls = blockers; secs = battery time; hard = difficulty spike; sol = the solution per charger (charger -> square
   next to its phone, used by the Hint); to = the phone cell [x,y] each charger's cable plugs into (next to the last
   sol square); d = difficulty score; u = number of solutions found, counted up to 6 (1 = unique; when the solver ran
   out of budget it is the number found so far, at least 1). Worlds are 20 levels each. */
const CABLE_COLORS = ["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"];
const CABLE_HEX = ["#FF4757", "#2E9BFF", "#2ED573", "#FFC312", "#A55EEA", "#FF7F27", "#FF6FB5", "#22D3EE"];
const WORLD_SIZE = 20;
const WORLDS = ["Cozy Room", "Coffee Café", "Neon City", "Power Plant", "Space Station"];
const LEVELS = [
`;
  fs.writeFileSync(DATA, header + lines.join(',\n') + '\n];\n');
  const made = [...results.values()];
  const uniq = made.filter((m) => m.r.count === 1 && !m.r.aborted).length;
  const abort = made.filter((m) => m.r.aborted).length;
  console.log(`wrote ${lines.length} levels (${made.length} made: ${uniq} proven unique, ${abort} not proven because the solver budget ran out) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

if (isMainThread && require.main === module) main();
