/* Charge Up level generator: original colour-matched "connect the pairs and fill every square" levels.

   Rules of a level: a w x h board (portrait, h >= w), k colour pairs and maybe a few blockers. Each pair is one
   charger and one single-cell phone of the same colour; the charger's cable must end in the phone of its own colour.
   Cables move orthogonally, never cross or share a square, and every free square must be covered. A charger is never
   next to its own phone, and on boards 5+ wide every cable passes through at least 2 squares.

   How a level is made (no layouts copied from any game):
     1. place the planned blockers (if any) and cover the board with k cables: start from a snake through the rows,
        cut it into k pieces, then shuffle the cover with thousands of random end moves (a cable end steps onto a
        neighbouring square and takes over that part of whichever cable owns it) while slowly cooling a penalty for
        cables that touch themselves -- self-touching cables are what make a pair puzzle ambiguous;
     2. the two ends of each cable become a charger and a phone of one colour (colours shuffled per level);
     3. count solutions with an exact solver (up to 2, with a node budget) and measure its search effort.
   For each level slot many candidates are made and a unique one is kept: the one closest to the slot's target
   difficulty (solver effort + long, winding cables). Every 5th level takes the hardest candidate, the level after
   it (and level 1) an easy one. Every slot has its own random seed, so a slot comes out the same in a full run and
   with --only, and slots run in parallel worker threads (the result does not depend on the number of threads).

       node art/tools/levelgen.cjs              -> writes www/js/data.js (all 300 levels)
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
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- progression: level number -> board w x h, pairs k, blockers ---------- */
const TOTAL = 300, WORLD = 20;
/* Levels 101-300 keep getting harder: each 20-level world is one step up this ladder of bigger boards with more
   colour pairs (up to 14 colours). A world's first 6 levels sit one step lower so it eases in, and every 5th level
   (HARD/EXTREME) jumps one step higher. */
const LADDER = [
  { w: 9, h: 10, k: 10 }, { w: 10, h: 10, k: 10 }, { w: 10, h: 11, k: 11 }, { w: 10, h: 12, k: 11 }, { w: 11, h: 11, k: 12 },
  { w: 11, h: 12, k: 12 }, { w: 11, h: 12, k: 13 }, { w: 11, h: 13, k: 13 }, { w: 11, h: 13, k: 14 }, { w: 11, h: 14, k: 14 },
];
function lateSpec(lv) {
  const world = Math.floor((lv - 101) / WORLD), pos = (lv - 1) % WORLD;
  const step = Math.max(0, Math.min(LADDER.length - 1, world - (pos < 6 ? 1 : 0) + (lv % 5 === 0 ? 1 : 0)));
  return LADDER[step];
}
function slotSpec(lv) {
  const hard = lv % 5 === 0, easy = lv === 1 || (lv % 5 === 1 && lv > 5);
  let s;
  if (lv <= 4) s = { w: 4, h: 4, k: 3 };                                   // level 1 is the guided tutorial
  else if (lv <= 14) s = { w: 5, h: 5, k: lv >= 10 ? 5 : 4 };
  else if (lv <= 29) s = { w: 6, h: 6, k: lv >= 22 ? 6 : 5 };
  else if (lv <= 44) s = lv < 37 ? { w: 6, h: 7, k: 6 } : { w: 7, h: 7, k: 7 };
  else if (lv <= 59) s = { w: 7, h: 8, k: 7 };
  else if (lv <= 74) s = { w: 8, h: 8, k: 8 };
  else if (lv <= 89) s = lv < 82 ? { w: 8, h: 9, k: 8 } : { w: 9, h: 9, k: 9 };
  else if (lv <= 100) s = lv % 2 === 0 ? { w: 9, h: 10, k: 9 } : { w: 9, h: 9, k: 9 };   // alternate, ending on the biggest board
  else s = lateSpec(lv);
  const b = lv > 100 ? (lv % 3 === 0 ? [2, 5] : [0, 0])                          // from 101: blockers on every 3rd level
    : lv >= 20 && lv % 4 === 0 ? (s.w <= 6 ? [1, 2] : [1, 3]) : [0, 0];          // blockers only on every 4th level from 20
  const tier = hard ? (lv > 100 ? (s.w * s.h >= 132 ? 'EXTREME' : 'HARD') : lv >= 90 ? 'EXTREME' : 'HARD') : undefined;
  // minLen = squares per cable counting both ends: 3 on 4-wide boards (charger never next to its phone),
  // 4 from 5 wide (the cable passes through at least 2 squares)
  return { ...s, b, minLen: s.w >= 5 ? 4 : 3, hard, easy, tier, lv };
}

/* Search effort per slot: unique candidates wanted and the solver's node budget per candidate. About half the
   candidates are unique and even a 9x10 board solves in ~50 ms, so the budgets are rarely touched. */
function effort(spec) {
  const cells = spec.w * spec.h;
  if (cells <= 16) return { want: 60, budget: 200000 };
  if (cells <= 25) return { want: 150, budget: 300000 };
  // levels 101+: on 11-wide boards only ~1 in 10 candidates is unique and the solver is slow, so fewer are wanted
  if (cells > 110) return { want: 6, budget: 600000 };
  if (cells > 90) return { want: 25, budget: 1000000 };
  return { want: 400, budget: cells <= 49 ? 600000 : 2000000 };
}
const CAP = 2;   // solutions counted: 1 = unique, 2 = two or more

/* ---------- 1. cover the board with k cables ---------- */
function makeCover(spec) {
  const { w, h, k, minLen } = spec;
  const N = w * h;
  const wall = new Uint8Array(N);
  const nb = spec.b[0] + Math.floor(rand() * (spec.b[1] - spec.b[0] + 1));
  for (let placed = 0, guard = 0; placed < nb && guard < 100; guard++) {
    const i = Math.floor(rand() * N);
    if (!wall[i]) { wall[i] = 1; placed++; }
  }
  const nbr = [];
  for (let i = 0; i < N; i++) {
    const x = i % w, y = (i / w) | 0, out = [];
    if (!wall[i]) {
      if (x > 0 && !wall[i - 1]) out.push(i - 1);
      if (x < w - 1 && !wall[i + 1]) out.push(i + 1);
      if (y > 0 && !wall[i - w]) out.push(i - w);
      if (y < h - 1 && !wall[i + w]) out.push(i + w);
      if (!out.length) return null;
    }
    nbr.push(out);
  }
  const isAdj = (a, b) => nbr[a].includes(b);
  // start: a snake through the rows, broken where a blocker interrupts it
  const paths = [];
  let cur = [];
  for (let y = 0; y < h; y++) for (let j = 0; j < w; j++) {
    const i = y * w + (y % 2 ? w - 1 - j : j);
    if (wall[i]) { if (cur.length) paths.push(cur); cur = []; continue; }
    if (cur.length && !isAdj(cur[cur.length - 1], i)) { paths.push(cur); cur = []; }
    cur.push(i);
  }
  if (cur.length) paths.push(cur);
  const owner = new Int32Array(N).fill(-1), pos = new Int32Array(N);
  const reindex = (a) => { const P = paths[a]; for (let t = 0; t < P.length; t++) { owner[P[t]] = a; pos[P[t]] = t; } };
  paths.forEach((_, a) => reindex(a));

  // penalty: squares of a cable that touch the same cable away from their neighbours on it; short cables;
  // a cable whose two ends touch (its charger would sit next to its phone)
  const mark = new Int32Array(N), tpos = new Int32Array(N);
  let stamp = 0;
  const energy = (P) => {
    stamp++;
    for (let t = 0; t < P.length; t++) { mark[P[t]] = stamp; tpos[P[t]] = t; }
    let e = 0;
    for (let t = 0; t < P.length; t++) for (const c of nbr[P[t]]) if (mark[c] === stamp && tpos[c] > t + 1) e++;
    if (P.length < minLen) e += 3 * (minLen - P.length);
    if (P.length > 1 && isAdj(P[0], P[P.length - 1])) e += 6;
    return e;
  };
  const split = () => {
    const opts = paths.map((P, a) => a).filter((a) => paths[a].length >= 2 * minLen);
    if (!opts.length) return false;
    const a = opts[Math.floor(rand() * opts.length)], P = paths[a];
    const t = minLen + Math.floor(rand() * (P.length - 2 * minLen + 1));
    paths[a] = P.slice(0, t); paths.push(P.slice(t));
    reindex(a); reindex(paths.length - 1);
    return true;
  };
  const remove = (b) => {   // swap-remove path b
    const last = paths.length - 1;
    if (b !== last) { paths[b] = paths[last]; reindex(b); }
    paths.pop();
  };

  const steps = 70 * N, T0 = 2.5;
  for (let s = 0; s < steps; s++) {
    if (paths.length < k) { if (!split()) return null; continue; }
    const T = T0 * (1 - s / steps) + 0.02;
    const a = Math.floor(rand() * paths.length);
    let P = paths[a];
    if (rand() < 0.5) P = P.slice().reverse();
    const opts = nbr[P[0]];
    const c = opts[Math.floor(rand() * opts.length)];
    if (P.length > 1 && c === P[1]) continue;
    const b = owner[c];
    if (b === a) {                                  // backbite: reverse the part of this cable before c
      const t = P.indexOf(c);
      if (t < 2) continue;
      const NP = P.slice(0, t).reverse().concat(P.slice(t));
      const dE = energy(NP) - energy(P);
      if (dE <= 0 || rand() < Math.exp(-dE / T)) { paths[a] = NP; reindex(a); }
      continue;
    }
    // take over the part of cable Q on one side of c (all of Q when c is its end and there are too many cables)
    const Q = paths[b], t = pos[c];
    let NP, NQ;
    if (rand() < 0.5) { NP = Q.slice(0, t + 1).concat(P); NQ = Q.slice(t + 1); }
    else { NP = Q.slice(t).reverse().concat(P); NQ = Q.slice(0, t); }
    if (NQ.length === 0 ? paths.length <= k : NQ.length < minLen) continue;
    const dE = energy(NP) + (NQ.length ? energy(NQ) : 0) - energy(P) - energy(Q);
    if (dE <= 0 || rand() < Math.exp(-dE / T)) {
      paths[a] = NP; paths[b] = NQ; reindex(a);
      if (NQ.length) reindex(b); else remove(b);
    }
  }
  if (paths.length !== k) return null;
  if (paths.some((P) => P.length < minLen || isAdj(P[0], P[P.length - 1]))) return null;
  const touch = paths.reduce((s, P) => s + energy(P), 0);
  const walls = [];
  for (let i = 0; i < N; i++) if (wall[i]) walls.push(i);
  return { paths, walls, touch };
}

/* ---------- 2. cables -> chargers and phones ---------- */
function growLevel(spec) {
  const C = makeCover(spec);
  if (!C) return null;
  const { w, h, k } = spec;
  const xy = (i) => [i % w, (i / w) | 0];
  const ids = shuffle([...Array(k).keys()]);           // colour of each cable
  const sol = [], to = [], outlets = [];
  C.paths.forEach((P0, a) => {
    const P = rand() < 0.5 ? P0.slice().reverse() : P0;   // which end is the charger
    const id = ids[a];
    sol[id] = P.slice(0, -1).map(xy);
    to[id] = xy(P[P.length - 1]);
    outlets[id] = { x: sol[id][0][0], y: sol[id][0][1], id };
  });
  const order = shuffle([...Array(k).keys()]);         // phones listed in a shuffled order, pid says the colour
  const phones = order.map((id) => [{ x: to[id][0], y: to[id][1] }]);
  const walls = C.walls.map((i) => ({ x: i % w, y: (i / w) | 0 }));
  return { w, h, outlets, phones, pid: order, walls, sol, to, touch: C.touch };
}

/* ---------- 3. exact solver: counts solutions up to `cap`, with a node budget ----------
   All cables grow from their chargers at once: each node picks the unfinished cable with the fewest moves (a free
   square, or plugging into its own phone) and branches over them, so every solution is counted exactly once.
   Pruning (all necessary conditions): every free square still has room to be passed through, every cable end can
   move, every free region can be crossed by some colour whose cable end and phone both touch it, and every
   unfinished cable can still reach its phone. */
function countSolutions(L, cap, budget) {
  const w = L.w || L.n, h = L.h || L.n, W = w + 2, N = W * (h + 2);
  const NB = [1, -1, W, -W];
  const at = (x, y) => (y + 1) * W + x + 1;
  const st = new Int8Array(N);              // 0 free, 1 blocked (edge, wall, cable, used phone), 2 cable end, 3 phone
  const col = new Int8Array(N).fill(-1);    // colour of a cable end or phone
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === h + 1) st[i] = 1; }
  for (const c of L.walls) st[at(c.x, c.y)] = 1;
  const k = L.outlets.length;
  const head = new Int32Array(k), goal = new Int32Array(k);
  L.outlets.forEach((o) => { head[o.id] = at(o.x, o.y); st[head[o.id]] = 2; col[head[o.id]] = o.id; });
  L.phones.forEach((ph, j) => { const g = at(ph[0].x, ph[0].y); goal[L.pid[j]] = g; st[g] = 3; col[g] = L.pid[j]; });
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(at(x, y));
  let free = 0;
  for (const c of cells) if (st[c] === 0) free++;
  const done = new Uint8Array(k);
  const stamp = new Int32Array(N), stack = new Int32Array(N);
  let gen = 0, active = k, nodes = 0, found = 0, aborted = false;
  const adjTo = (a, b) => a - b === 1 || b - a === 1 || a - b === W || b - a === W;

  function cellOk(c) {
    let F = 0, hm = 0, pm = 0;
    for (let j = 0; j < 4; j++) {
      const u = c + NB[j], v = st[u];
      if (v === 0) F++; else if (v === 2) hm |= 1 << col[u]; else if (v === 3) pm |= 1 << col[u];
    }
    return F >= 2 || (F === 1 ? (hm | pm) !== 0 : (hm & pm) !== 0);
  }
  function headOk(i) {
    const hd = head[i];
    for (let j = 0; j < 4; j++) { const u = hd + NB[j]; if (st[u] === 0 || u === goal[i]) return true; }
    return false;
  }
  function aroundOk(c, skip) {
    for (let j = 0; j < 4; j++) {
      const u = c + NB[j], v = st[u];
      if (v === 0) { if (!cellOk(u)) return false; }
      else if (v === 2 && u !== skip && !headOk(col[u])) return false;
    }
    return true;
  }
  function regionsOk() {
    gen++;
    let reach = 0;
    for (let i = 0; i < cells.length; i++) {
      const c0 = cells[i];
      if (st[c0] !== 0 || stamp[c0] === gen) continue;
      let sp = 0, hm = 0, pm = 0;
      stack[sp++] = c0; stamp[c0] = gen;
      while (sp) {
        const c = stack[--sp];
        for (let j = 0; j < 4; j++) {
          const u = c + NB[j], v = st[u];
          if (v === 0) { if (stamp[u] !== gen) { stamp[u] = gen; stack[sp++] = u; } }
          else if (v === 2) hm |= 1 << col[u];
          else if (v === 3) pm |= 1 << col[u];
        }
      }
      if ((hm & pm) === 0) return false;     // no colour can cross this region
      reach |= hm & pm;
    }
    for (let i = 0; i < k; i++) if (!done[i] && !(reach >> i & 1) && !adjTo(head[i], goal[i])) return false;
    return true;
  }

  function search() {
    if (aborted || found >= cap) return;
    if (++nodes > budget) { aborted = true; return; }
    if (active === 0) { found++; return; }       // only reached with every square covered
    let best = -1, bestN = 9;
    for (let i = 0; i < k; i++) {
      if (done[i]) continue;
      const hd = head[i];
      let o = 0;
      for (let j = 0; j < 4; j++) { const u = hd + NB[j]; if (st[u] === 0 || u === goal[i]) o++; }
      if (o === 0) return;
      if (o < bestN) { bestN = o; best = i; if (o === 1) break; }
    }
    const i = best, hd = head[i], g = goal[i];
    for (let j = 0; j < 4; j++) {
      const c = hd + NB[j];
      if (c === g) {                              // plug into its own phone
        st[hd] = 1; st[g] = 1; done[i] = 1; active--;
        if (aroundOk(hd, -1) && aroundOk(g, -1) && (active === 0 ? free === 0 : regionsOk())) search();
        active++; done[i] = 0; st[g] = 3; st[hd] = 2;
      } else if (st[c] === 0) {                   // extend into this free square
        st[hd] = 1; st[c] = 2; col[c] = i; head[i] = c; free--;
        if (headOk(i) && aroundOk(hd, c) && aroundOk(c, c) && regionsOk()) search();
        free++; head[i] = hd; st[c] = 0; col[c] = -1; st[hd] = 2;
      }
      if (aborted || found >= cap) return;
    }
  }
  search();
  return { count: found, nodes, aborted };
}

/* The stored solution must be a legal, winning board (same rules as art/tools/levelcheck.cjs). */
function validate(L, spec) {
  const { w, h } = L, key = (x, y) => y * 16 + x, owner = new Map(), what = new Map();
  const adj = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  L.phones.forEach((ph, j) => what.set(key(ph[0].x, ph[0].y), 'phone' + L.pid[j]));
  L.walls.forEach((c) => what.set(key(c.x, c.y), 'wall'));
  L.outlets.forEach((o) => what.set(key(o.x, o.y), 'outlet'));
  for (const o of L.outlets) {
    const p = L.sol[o.id], to = L.to[o.id];
    if (!p || p[0][0] !== o.x || p[0][1] !== o.y) return 'sol ' + o.id + ' does not start on its charger';
    if (what.get(key(to[0], to[1])) !== 'phone' + o.id) return 'to ' + o.id + ' is not its own phone';
    if (adj([o.x, o.y], to)) return 'charger ' + o.id + ' is next to its own phone';
    if (p.length + 1 < spec.minLen) return 'cable ' + o.id + ' is too short';
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i], kk = key(x, y);
      if (x < 0 || y < 0 || x >= w || y >= h || owner.has(kk) || (i > 0 && (what.has(kk) || !adj(p[i], p[i - 1])))) return 'sol ' + o.id + ' illegal at step ' + i;
      owner.set(kk, o.id);
    }
    if (!adj(p[p.length - 1], to)) return 'sol ' + o.id + ' does not end next to its phone';
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = what.get(key(x, y));
    if ((!t || t === 'outlet') && !owner.has(key(x, y))) return 'square ' + x + ',' + y + ' not covered';
  }
  return null;
}

const turnsOf = (p) => { let t = 0; for (let i = 2; i < p.length; i++) if (p[i][0] - p[i - 1][0] !== p[i - 1][0] - p[i - 2][0]) t++; return t; };

/* ---------- pick levels along the curve ---------- */
function makeLevel(lv) {
  slotSeed(lv);
  const spec = slotSpec(lv);
  const { want, budget } = effort(spec);
  const cands = [];
  let grown = 0, tries = 0, unique = 0;
  const cells = spec.w * spec.h;
  // keep making candidates until `want` unique ones exist (or the attempt limit is hit)
  for (; tries < want * 60 && unique < want; tries++) {
    const L = growLevel(spec);
    if (!L) continue;
    grown++;
    const bad = validate(L, spec);
    if (bad) throw new Error('slot ' + lv + ': generator built a broken level: ' + bad);
    const r = countSolutions(L, CAP, budget);
    if (!r.aborted && r.count === 0) throw new Error('slot ' + lv + ': solver found no solution for a solvable level');
    const count = r.aborted ? CAP : r.count;
    if (count === 1) unique++;
    else if (cands.length - unique > 4 * want) continue;     // enough fallbacks kept already
    // difficulty: search effort, long cables, winding cables
    const free = cells - L.walls.length;
    const turns = L.sol.reduce((s, p, id) => s + turnsOf(p.concat([L.to[id]])), 0);
    const score = Math.log10(r.nodes + 1) * 2 + (free / spec.k) / 6 + (turns / spec.k) / 4;
    cands.push({ L, r, score, count });
  }
  if (!cands.length) throw new Error('no level for slot ' + lv);
  cands.sort((a, b) => a.score - b.score);
  // preference order: unique candidates first (fallback: the non-unique ones), nearest to the slot's target
  // difficulty first; the main thread takes the first one that does not repeat an earlier level
  const rank = (list) => {
    const target = spec.hard ? list.length - 1 : spec.easy ? 0 : Math.floor(list.length * 0.55);
    return list.map((c, i) => ({ c, d: Math.abs(i - target) + (spec.hard ? 0 : i > target ? 0.5 : 0) }))
      .sort((a, b) => a.d - b.d).map((e) => e.c);
  };
  const uniq = cands.filter((c) => c.count === 1);
  const alts = rank(uniq).concat(rank(cands.filter((c) => c.count !== 1))).slice(0, 12)
    .map(({ L, r, score }) => ({ L, r, score, key: canonKey(L) }));
  const stats = { cands: cands.length, unique: uniq.length, aborted: cands.filter((c) => c.r.aborted).length, grown, tries, fallback: !uniq.length };
  return { lv, spec, ...alts[0], alts, stats };
}

/* The same puzzle up to mirroring/rotation, ignoring colours: used to keep levels from repeating. */
function canonKey(L) {
  const w = L.w || L.n, h = L.h || L.n;
  const T = [(x, y) => [x, y], (x, y) => [w - 1 - x, y], (x, y) => [x, h - 1 - y], (x, y) => [w - 1 - x, h - 1 - y]];
  if (w === h) T.push((x, y) => [y, x], (x, y) => [w - 1 - y, x], (x, y) => [y, h - 1 - x], (x, y) => [w - 1 - y, h - 1 - x]);
  return T.map((t) => {
    const pairs = L.outlets.map((o) => [t(o.x, o.y).join(','), t(L.to[o.id][0], L.to[o.id][1]).join(',')].sort().join('-')).sort().join('|');
    return w + 'x' + h + ':' + pairs + '/' + L.walls.map((c) => t(c.x, c.y).join(',')).sort().join('|');
  }).sort()[0];
}

module.exports = { slotSpec, effort, makeCover, growLevel, countSolutions, validate, makeLevel, canonKey };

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
  for (let lv = TOTAL; lv >= 1; lv--) if (!only || only.has(lv)) todo.push(lv);   // biggest boards first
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
      console.log(`level ${String(msg.lv).padStart(3)}: ${spec.w}x${spec.h} k=${spec.k} walls=${L.walls.length} ` +
        `sols=${r.count}${r.aborted ? '+ (budget)' : ''} nodes=${r.nodes} score=${score.toFixed(2)} ` +
        `cands=${stats.cands} unique=${stats.unique} tries=${stats.tries}${stats.fallback ? ' FALLBACK (no unique candidate)' : ''} ` +
        `(${((Date.now() - msg.t) / 1000).toFixed(1)}s, total ${secs()}s)`);
      feed(w);
    });
    w.on('error', (e) => { console.error('worker error: ' + (e.stack || e)); failed = true; running--; if (running === 0) finish(); });
    feed(w);
  }
}

/* 15 worlds; the five backgrounds repeat in this order, so each name fits its picture */
const WORLD_NAMES = [
  "Cozy Room", "Coffee Café", "Neon City", "Power Plant", "Space Station",
  "Bedroom Den", "Bakery Corner", "Night Market", "Wind Farm", "Moon Base",
  "Living Room", "Tea House", "Arcade Street", "Solar Station", "Star Harbor",
];

/* Cable colours: levels 1-100 use the first k colours (ids 0..k-1); from 101 every level draws its k colours from
   the whole palette, so neighbouring levels look different. pal[id] = CABLE_COLORS index of cable id. */
const PALETTE = [
  ["red", "#FF4757"], ["blue", "#2E9BFF"], ["green", "#2ED573"], ["yellow", "#FFC312"], ["purple", "#A55EEA"],
  ["orange", "#FF7F27"], ["pink", "#FF6FB5"], ["cyan", "#22D3EE"], ["white", "#F1F5F9"],
  ["lime", "#8BD82B"], ["magenta", "#D61FC4"], ["brown", "#9A5B2E"], ["navy", "#2F3FB0"], ["black", "#30343F"],
];
function levelPalette(lv, k) {
  slotSeed(lv + 100000);
  return shuffle([...PALETTE.keys()]).slice(0, k);
}

function writeData(DATA, kept, results, t0) {
  // no two levels may be the same puzzle: kept levels first, then each made slot in order takes its first
  // alternative that is new
  const used = new Set();
  if (kept) kept.forEach((K, i) => { if (!results.has(i + 1) && K && K.pid && K.to) used.add(canonKey(K)); });
  for (let lv = 1; lv <= TOTAL; lv++) {
    const m = results.get(lv);
    if (!m) continue;
    const alt = m.alts.find((a) => !used.has(a.key));
    if (!alt) console.log(`level ${lv}: all ${m.alts.length} alternatives repeat an earlier level; keeping the first`);
    else if (alt !== m.alts[0]) console.log(`level ${lv}: alternative ${m.alts.indexOf(alt) + 1} taken (the first repeats an earlier level)`);
    Object.assign(m, alt || m.alts[0]);
    used.add(m.key);
  }
  const lines = [];
  for (let lv = 1; lv <= TOTAL; lv++) {
    const m = results.get(lv);
    if (!m) { lines.push('  ' + JSON.stringify(kept[lv - 1])); continue; }
    const { spec, L, r, score } = m;
    const secs = Math.round(14 + L.w * L.h * 0.85 + (spec.hard ? 10 : 0));
    lines.push('  ' + JSON.stringify({
      w: L.w, h: L.h, n: Math.max(L.w, L.h), outlets: L.outlets, phones: L.phones, pid: L.pid, phone: L.phones.flat(),
      walls: L.walls, secs, hard: spec.hard || undefined, tier: spec.tier, sol: L.sol, to: L.to, d: +score.toFixed(2), u: Math.max(1, r.count),
      pal: lv > 100 ? levelPalette(lv, spec.k) : undefined,
    }));
  }
  const header = `/* Levels: ${TOTAL} original colour-matched "connect the pairs and fill every square" puzzles made by
   art/tools/levelgen.cjs (do not edit by hand).
   w, h = board columns and rows (n = the larger, for older tools); outlets = chargers, one per colour id (id = index
   into CABLE_COLORS); phones = one single-cell phone per colour, pid = the colour id of each phone (same order);
   phone = all phone cells flattened; walls = blockers; secs = battery time; hard = difficulty spike; tier = its label
   ("HARD", or "EXTREME" from level 90); sol = the solution per charger (charger -> square next to its own phone, used
   by the Hint); to = that colour's phone cell [x,y]; d = difficulty score; u = solutions found, counted up to 2
   (1 = unique); pal = from level 101, the CABLE_COLORS index of each cable id (otherwise the id itself). Worlds are ${WORLD} levels each; world n uses background ((n - 1) % 5) + 1. */
const CABLE_COLORS = ${JSON.stringify(PALETTE.map((p) => p[0]))};
const CABLE_HEX = ${JSON.stringify(PALETTE.map((p) => p[1]))};
const WORLD_SIZE = ${WORLD};
const WORLDS = ${JSON.stringify(WORLD_NAMES)};
const LEVELS = [
`;
  fs.writeFileSync(DATA, header + lines.join(',\n') + '\n];\n');
  const made = [...results.values()];
  const uniq = made.filter((m) => m.r.count === 1 && !m.r.aborted).length;
  const fb = made.filter((m) => m.r.count !== 1 || m.r.aborted).map((m) => m.lv);
  console.log(`wrote ${lines.length} levels (${made.length} made: ${uniq} proven unique` +
    (fb.length ? `; NOT unique: ${fb.sort((a, b) => a - b).join(',')}` : '') + `) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

if (isMainThread && require.main === module) main();
