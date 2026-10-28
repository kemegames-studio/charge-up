/* Charge Up level checker: statically proves that every level's stored solution is a legal, winning board.

   It loads www/js/data.js in a sandbox (no game code runs) and checks the file (CABLE_COLORS has at most 14 colours,
   CABLE_HEX one #rrggbb colour per name) and every level. Three level formats are accepted:

   Colour-matched pairs (current; the level has `pid`):
     - w, h are the board columns and rows (2..16, portrait: h >= w) and n = max(w, h);
     - phones is a list of single-cell phones, pid gives each phone's colour (same length), phone = the same cells
       flattened; outlet ids are 0..k-1 and unique; each colour has exactly one charger and one phone; k is at most
       the number of colours; nothing overlaps or leaves the board;
     - no charger is next to its own phone; tier (if any) is "HARD" or "EXTREME" and only on hard levels;
     - sol[id] starts on its charger, moves orthogonally one square at a time, never revisits a square, never enters
       a wall, a charger or a phone, and ends next to to[id], which must be the phone whose pid is id; on boards 5+
       wide every cable passes through at least 2 squares;
     - no square is used by two cables and every free square (not wall, not phone) is covered.
   Several phones, any cable to any phone (`phones` + `to`, no `pid`; n x n board): phones are 1 cell or 2 vertically
     stacked cells (top first) and never touch each other, `phone` holds the same cells flattened, to[id] is a phone
     cell next to the cable end, every phone gets at least one cable, no two cables share a phone cell side.
   One phone (oldest data: `phone` only, no `to`; n x n board): 1 cell or 2 stacked cells, every cable ends next to it.
   Paths, outlet ids and the fill rule are checked the same way in all three formats.

       node art/tools/levelcheck.cjs                 -> checks www/js/data.js
       node art/tools/levelcheck.cjs path/to/data.js -> checks another file
       node art/tools/levelcheck.cjs --verbose       -> every problem per level, not just the first few

   Prints one line per failing level and a summary. Exit code 0 = all levels valid, 1 = something failed. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const args = process.argv.slice(2);
const verbose = args.includes('--verbose') || args.includes('-v');
const file = path.resolve(args.find((a) => !a.startsWith('-')) || path.join(__dirname, '..', '..', 'www', 'js', 'data.js'));

let data;
try {
  const src = fs.readFileSync(file, 'utf8');
  // top-level const declarations are not context properties, so return them as the script's completion value
  data = vm.runInNewContext(src + '\n;({ LEVELS: typeof LEVELS !== "undefined" ? LEVELS : undefined, ' +
    'CABLE_COLORS: typeof CABLE_COLORS !== "undefined" ? CABLE_COLORS : undefined, ' +
    'CABLE_HEX: typeof CABLE_HEX !== "undefined" ? CABLE_HEX : undefined })', {}, { filename: file });
} catch (e) {
  console.error('levelcheck: cannot load ' + file + ': ' + e.message);
  process.exit(1);
}
const { LEVELS, CABLE_COLORS, CABLE_HEX } = data;
if (!Array.isArray(LEVELS) || !LEVELS.length) {
  console.error('levelcheck: ' + file + ' defines no LEVELS array');
  process.exit(1);
}
const MAX_COLOURS = 14;
const fileErrs = [];
if (Array.isArray(CABLE_COLORS)) {
  if (CABLE_COLORS.length > MAX_COLOURS) fileErrs.push('CABLE_COLORS has ' + CABLE_COLORS.length + ' colours (at most ' + MAX_COLOURS + ')');
  if (Array.isArray(CABLE_HEX)) {
    if (CABLE_HEX.length !== CABLE_COLORS.length) fileErrs.push('CABLE_HEX has ' + CABLE_HEX.length + ' entries for ' + CABLE_COLORS.length + ' colours');
    CABLE_HEX.forEach((h, i) => { if (!/^#[0-9a-fA-F]{6}$/.test(h)) fileErrs.push('CABLE_HEX[' + i + '] is not a #rrggbb colour: ' + h); });
  }
}
const colours = Math.min(MAX_COLOURS, Array.isArray(CABLE_COLORS) ? CABLE_COLORS.length : 6);

const isInt = (v) => Number.isInteger(v);
const k = (x, y) => x + ',' + y;
const isCell = (c) => c && isInt(c.x) && isInt(c.y);
const isXY = (c) => Array.isArray(c) && c.length === 2 && isInt(c[0]) && isInt(c[1]);
const adj = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by) === 1;

function checkLevel(L) {
  const errs = [];
  if (!L || typeof L !== 'object') return ['not an object'];
  const n = L.n;
  if (!isInt(n) || n < 2 || n > 16) return ['bad board size n=' + n];
  const inb = (x, y) => x >= 0 && y >= 0 && x < n && y < n;
  if (!(typeof L.secs === 'number' && L.secs > 0)) errs.push('bad secs ' + L.secs);
  if ('u' in L && !(isInt(L.u) && L.u >= 1)) errs.push('bad u ' + L.u + ' (want an integer >= 1)');
  const current = 'phones' in L;      // current format: phones + phone + to; older data: phone only
  if (current && !('to' in L)) errs.push('has phones but no to');
  if (!current && 'to' in L) errs.push('has to but no phones');

  // ---- board pieces ----
  const what = new Map();   // cell key -> 'phone <p>' | 'wall' | 'outlet:<id>'
  const place = (c, label) => {
    if (!isCell(c)) { errs.push(label + ' has a bad cell ' + JSON.stringify(c)); return false; }
    if (!inb(c.x, c.y)) { errs.push(label + ' (' + c.x + ',' + c.y + ') out of bounds'); return false; }
    const key = k(c.x, c.y);
    if (what.has(key)) { errs.push(label + ' overlaps ' + what.get(key) + ' at (' + c.x + ',' + c.y + ')'); return false; }
    what.set(key, label);
    return true;
  };

  let phones;
  if (current) {
    phones = Array.isArray(L.phones) ? L.phones : [];
    if (!phones.length) errs.push('phones is empty or not a list');
    phones.forEach((ph, p) => {
      if (!Array.isArray(ph) || ph.length < 1 || ph.length > 2) { errs.push('phone ' + p + ' has ' + (Array.isArray(ph) ? ph.length : 'no') + ' cells (want 1 or 2)'); return; }
      if (ph.length === 2 && isCell(ph[0]) && isCell(ph[1]) && !(ph[0].x === ph[1].x && ph[1].y === ph[0].y + 1)) {
        errs.push('phone ' + p + ' is not two vertically stacked cells, top first');
      }
    });
    phones = phones.filter((ph) => Array.isArray(ph));
    const flat = phones.flat();
    const flatKeys = flat.filter(isCell).map((c) => k(c.x, c.y)).sort().join(' ');
    const oldKeys = (Array.isArray(L.phone) ? L.phone : []).filter(isCell).map((c) => k(c.x, c.y)).sort().join(' ');
    if (!Array.isArray(L.phone) || L.phone.length !== flat.length || flatKeys !== oldKeys) errs.push('phone is not the phones cells flattened');
    for (let a = 0; a < phones.length; a++) for (let b = a + 1; b < phones.length; b++) {
      if (phones[a].some((c) => phones[b].some((d) => isCell(c) && isCell(d) && adj(c.x, c.y, d.x, d.y)))) errs.push('phones ' + a + ' and ' + b + ' touch');
    }
  } else {
    const ph = Array.isArray(L.phone) ? L.phone : [];
    if (ph.length < 1 || ph.length > 2) errs.push('phone has ' + ph.length + ' cells (want 1 or 2)');
    if (ph.length === 2 && isCell(ph[0]) && isCell(ph[1]) && !(ph[0].x === ph[1].x && Math.abs(ph[0].y - ph[1].y) === 1)) {
      errs.push('2-cell phone is not two stacked cells');
    }
    phones = [ph];
  }
  phones.forEach((ph, p) => ph.forEach((c) => place(c, 'phone ' + p)));
  const phoneAt = new Map();   // cell key -> phone index
  phones.forEach((ph, p) => ph.filter(isCell).forEach((c) => phoneAt.set(k(c.x, c.y), p)));

  (Array.isArray(L.walls) ? L.walls : []).forEach((c) => place(c, 'wall'));
  if (!Array.isArray(L.walls)) errs.push('walls is not an array');

  const outlets = Array.isArray(L.outlets) ? L.outlets : [];
  if (!outlets.length) errs.push('no outlets');
  if (outlets.length > colours) errs.push(outlets.length + ' chargers but only ' + colours + ' cable colours');
  const ids = new Set();
  outlets.forEach((o) => {
    if (!isInt(o.id) || o.id < 0 || o.id >= colours) errs.push('outlet id ' + o.id + ' has no cable colour (0..' + (colours - 1) + ')');
    else if (o.id >= outlets.length) errs.push('outlet id ' + o.id + ' is not in 0..' + (outlets.length - 1));
    if (ids.has(o.id)) errs.push('duplicate outlet id ' + o.id);
    ids.add(o.id);
    place(o, 'outlet:' + o.id);
  });
  if (errs.length) return errs;   // the board itself is broken: path checks would only add noise

  // ---- solution paths ----
  const sol = L.sol;
  if (!sol || typeof sol !== 'object') return errs.concat('no sol');
  const to = current ? L.to : null;
  if (current && (!Array.isArray(to) || to.length !== outlets.length)) return errs.concat('to must list one phone cell per charger');
  const owner = new Map();       // cell key -> outlet id whose cable covers it
  const sides = new Map();       // "outside cell>phone cell" -> outlet id plugged in there
  const hits = phones.map(() => 0);
  outlets.forEach((o) => {
    const p = sol[o.id];
    const tag = 'sol[' + o.id + ']';
    if (!Array.isArray(p) || !p.length) { errs.push(tag + ' missing or empty'); return; }
    const bad = p.findIndex((c) => !isXY(c));
    if (bad >= 0) { errs.push(tag + ' step ' + bad + ' is not [x,y]: ' + JSON.stringify(p[bad])); return; }
    if (p[0][0] !== o.x || p[0][1] !== o.y) errs.push(tag + ' starts at (' + p[0] + ') not on its charger (' + o.x + ',' + o.y + ')');
    const seen = new Set();
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i], key = k(x, y);
      if (!inb(x, y)) { errs.push(tag + ' step ' + i + ' (' + x + ',' + y + ') out of bounds'); return; }
      if (i > 0 && !adj(p[i - 1][0], p[i - 1][1], x, y)) errs.push(tag + ' jumps (' + p[i - 1] + ')->(' + x + ',' + y + ') at step ' + i);
      if (seen.has(key)) errs.push(tag + ' visits (' + x + ',' + y + ') twice');
      seen.add(key);
      const here = what.get(key);
      if (i > 0 && here) errs.push(tag + ' enters ' + here + ' at (' + x + ',' + y + ')');
      if (owner.has(key) && owner.get(key) !== o.id) errs.push('cables ' + owner.get(key) + ' and ' + o.id + ' share (' + x + ',' + y + ')');
      else owner.set(key, o.id);
    }
    const [lx, ly] = p[p.length - 1];
    let plug = null;   // the phone cell this cable plugs into
    if (current) {
      const t = to[o.id];
      if (!isXY(t)) errs.push('to[' + o.id + '] is not [x,y]: ' + JSON.stringify(t));
      else if (!phoneAt.has(k(t[0], t[1]))) errs.push('to[' + o.id + '] (' + t + ') is not a phone cell');
      else if (!adj(t[0], t[1], lx, ly)) errs.push('to[' + o.id + '] (' + t + ') is not next to the cable end (' + lx + ',' + ly + ')');
      else plug = t;
    } else {
      const c = phones[0].find((q) => adj(q.x, q.y, lx, ly));
      if (!c) errs.push(tag + ' ends at (' + lx + ',' + ly + '), not next to the phone');
      else plug = [c.x, c.y];
    }
    if (plug) {
      const side = k(lx, ly) + '>' + k(plug[0], plug[1]);
      if (sides.has(side)) errs.push('cables ' + sides.get(side) + ' and ' + o.id + ' plug into the same side of phone cell (' + plug + ')');
      sides.set(side, o.id);
      hits[phoneAt.get(k(plug[0], plug[1]))]++;
    }
  });
  const extra = Object.keys(sol).filter((id) => !ids.has(Number(id)));
  if (extra.length) errs.push('sol has entries for missing outlets: ' + extra.join(','));
  if (errs.length) return errs;
  hits.forEach((h, p) => { if (!h) errs.push('phone ' + p + ' gets no cable'); });

  // ---- fill rule ----
  const empty = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const key = k(x, y), here = what.get(key);
    if (here === 'wall' || phoneAt.has(key)) continue;
    if (!owner.has(key)) empty.push('(' + x + ',' + y + ')');
  }
  if (empty.length) errs.push(empty.length + ' free cell(s) not covered: ' + empty.slice(0, 8).join(' ') + (empty.length > 8 ? ' ...' : ''));
  return errs;
}

/* ---------- colour-matched pairs: each charger plugs into the one phone of its own colour ---------- */
function checkMatched(L) {
  const errs = [];
  const { w, h } = L;
  if (!isInt(w) || !isInt(h) || w < 2 || h < 2 || w > 16 || h > 16) return ['bad board size ' + w + 'x' + h];
  if (h < w) errs.push('board ' + w + 'x' + h + ' is not portrait (want h >= w)');
  if (L.n !== Math.max(w, h)) errs.push('n is ' + L.n + ', want max(w, h) = ' + Math.max(w, h));
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  if (!(typeof L.secs === 'number' && L.secs > 0)) errs.push('bad secs ' + L.secs);
  if ('u' in L && !(isInt(L.u) && L.u >= 1)) errs.push('bad u ' + L.u + ' (want an integer >= 1)');
  if (L.tier !== undefined) {
    if (L.tier !== 'HARD' && L.tier !== 'EXTREME') errs.push('tier is ' + JSON.stringify(L.tier) + ' (want "HARD" or "EXTREME")');
    if (!L.hard) errs.push('tier on a level that is not hard');
  }

  const what = new Map();   // cell key -> label
  const place = (c, label) => {
    if (!isCell(c)) { errs.push(label + ' has a bad cell ' + JSON.stringify(c)); return false; }
    if (!inb(c.x, c.y)) { errs.push(label + ' (' + c.x + ',' + c.y + ') is outside the ' + w + 'x' + h + ' board'); return false; }
    const key = k(c.x, c.y);
    if (what.has(key)) { errs.push(label + ' overlaps ' + what.get(key) + ' at (' + c.x + ',' + c.y + ')'); return false; }
    what.set(key, label);
    return true;
  };

  const outlets = Array.isArray(L.outlets) ? L.outlets : [];
  const nk = outlets.length;
  if (!nk) errs.push('no outlets');
  if (nk > colours) errs.push(nk + ' chargers but only ' + colours + ' cable colours');
  const ids = new Set();
  outlets.forEach((o) => {
    if (!isInt(o.id) || o.id < 0 || o.id >= colours) errs.push('outlet id ' + o.id + ' has no cable colour (0..' + (colours - 1) + ')');
    else if (o.id >= nk) errs.push('outlet id ' + o.id + ' is not in 0..' + (nk - 1));
    if (ids.has(o.id)) errs.push('colour ' + o.id + ' has more than one charger');
    ids.add(o.id);
    place(o, 'charger ' + o.id);
  });

  const phones = Array.isArray(L.phones) ? L.phones : [];
  const pid = Array.isArray(L.pid) ? L.pid : null;
  if (!pid) errs.push('pid is not a list');
  else if (pid.length !== phones.length) errs.push('pid has ' + pid.length + ' entries for ' + phones.length + ' phones');
  const phoneOf = new Map();   // colour id -> phone cell
  phones.forEach((ph, j) => {
    if (!Array.isArray(ph) || ph.length !== 1) { errs.push('phone ' + j + ' has ' + (Array.isArray(ph) ? ph.length : 'no') + ' cells (want 1)'); return; }
    const c = pid ? pid[j] : undefined;
    if (!isInt(c) || !ids.has(c)) { errs.push('phone ' + j + ' has colour ' + c + ', which has no charger'); return; }
    if (phoneOf.has(c)) errs.push('colour ' + c + ' has more than one phone');
    phoneOf.set(c, ph[0]);
    place(ph[0], 'phone ' + j + ' (colour ' + c + ')');
  });
  ids.forEach((id) => { if (isInt(id) && !phoneOf.has(id)) errs.push('colour ' + id + ' has no phone'); });
  if ('pal' in L) {   // optional palette: cable id -> CABLE_COLORS index, all different
    const pal = L.pal;
    if (!Array.isArray(pal) || pal.length !== nk) errs.push('pal must list one palette colour per charger');
    else if (new Set(pal).size !== nk || pal.some((c) => !isInt(c) || c < 0 || c >= colours)) errs.push('pal has a repeated or unknown colour: ' + JSON.stringify(pal));
  }
  const flat = phones.filter((ph) => Array.isArray(ph)).flat();
  const keysOf = (a) => a.filter(isCell).map((c) => k(c.x, c.y)).sort().join(' ');
  if (!Array.isArray(L.phone) || L.phone.length !== flat.length || keysOf(L.phone) !== keysOf(flat)) errs.push('phone is not the phones cells flattened');
  if (!Array.isArray(L.walls)) errs.push('walls is not an array');
  else L.walls.forEach((c) => place(c, 'wall'));
  outlets.forEach((o) => {
    const p = phoneOf.get(o.id);
    if (p && isCell(o) && isCell(p) && adj(o.x, o.y, p.x, p.y)) errs.push('charger ' + o.id + ' is next to its own phone');
  });
  if (errs.length) return errs;   // the board itself is broken: path checks would only add noise

  const sol = L.sol, to = L.to;
  if (!sol || typeof sol !== 'object') return errs.concat('no sol');
  if (!Array.isArray(to) || to.length !== nk) return errs.concat('to must list one phone cell per colour');
  const owner = new Map();
  outlets.forEach((o) => {
    const p = sol[o.id], tag = 'sol[' + o.id + ']', ph = phoneOf.get(o.id), t = to[o.id];
    if (!isXY(t) || t[0] !== ph.x || t[1] !== ph.y) errs.push('to[' + o.id + '] is ' + JSON.stringify(t) + ', not the phone of colour ' + o.id + ' (' + ph.x + ',' + ph.y + ')');
    if (!Array.isArray(p) || !p.length) { errs.push(tag + ' missing or empty'); return; }
    const bad = p.findIndex((c) => !isXY(c));
    if (bad >= 0) { errs.push(tag + ' step ' + bad + ' is not [x,y]: ' + JSON.stringify(p[bad])); return; }
    if (p[0][0] !== o.x || p[0][1] !== o.y) errs.push(tag + ' starts at (' + p[0] + ') not on its charger (' + o.x + ',' + o.y + ')');
    if (w >= 5 && p.length < 3) errs.push(tag + ' passes through ' + (p.length - 1) + ' square(s) (want at least 2 on boards 5+ wide)');
    const seen = new Set();
    for (let i = 0; i < p.length; i++) {
      const [x, y] = p[i], key = k(x, y);
      if (!inb(x, y)) { errs.push(tag + ' step ' + i + ' (' + x + ',' + y + ') is outside the board'); return; }
      if (i > 0 && !adj(p[i - 1][0], p[i - 1][1], x, y)) errs.push(tag + ' jumps (' + p[i - 1] + ')->(' + x + ',' + y + ') at step ' + i);
      if (seen.has(key)) errs.push(tag + ' visits (' + x + ',' + y + ') twice');
      seen.add(key);
      if (i > 0 && what.has(key)) errs.push(tag + ' enters ' + what.get(key) + ' at (' + x + ',' + y + ')');
      if (owner.has(key) && owner.get(key) !== o.id) errs.push('cables ' + owner.get(key) + ' and ' + o.id + ' share (' + x + ',' + y + ')');
      else owner.set(key, o.id);
    }
    const [lx, ly] = p[p.length - 1];
    if (!adj(ph.x, ph.y, lx, ly)) errs.push(tag + ' ends at (' + lx + ',' + ly + '), not next to its phone (' + ph.x + ',' + ph.y + ')');
  });
  const extra = Object.keys(sol).filter((id) => !ids.has(Number(id)));
  if (extra.length) errs.push('sol has entries for missing chargers: ' + extra.join(','));
  if (errs.length) return errs;

  const empty = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const key = k(x, y), here = what.get(key);
    if (here === 'wall' || (here && here.startsWith('phone'))) continue;
    if (!owner.has(key)) empty.push('(' + x + ',' + y + ')');
  }
  if (empty.length) errs.push(empty.length + ' free cell(s) not covered: ' + empty.slice(0, 8).join(' ') + (empty.length > 8 ? ' ...' : ''));
  return errs;
}

let failed = 0;
fileErrs.forEach((e) => console.log('FAIL file: ' + e));
LEVELS.forEach((L, i) => {
  const errs = L && typeof L === 'object' && 'pid' in L ? checkMatched(L) : checkLevel(L);
  if (!errs.length) return;
  failed++;
  const shown = verbose ? errs : errs.slice(0, 3);
  console.log('FAIL level ' + (i + 1) + ' (index ' + i + ', ' + (L && (L.w || L.n)) + 'x' + (L && (L.h || L.n)) + '): ' + shown.join('; ') +
    (errs.length > shown.length ? '; +' + (errs.length - shown.length) + ' more (use --verbose)' : ''));
});
console.log('levelcheck: ' + LEVELS.length + ' levels in ' + path.relative(process.cwd(), file) + ': ' +
  (LEVELS.length - failed) + ' valid, ' + failed + ' failing' + (fileErrs.length ? ', ' + fileErrs.length + ' file problem(s)' : ''));
process.exit(failed || fileErrs.length ? 1 : 0);
