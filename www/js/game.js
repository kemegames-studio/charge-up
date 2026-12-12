/* Gameplay: the board (canvas), cable dragging, the fill-every-square rule, battery drain and power-ups.
   A level is charged when every charger is wired to the phone AND every free square is covered by a cable. */
const Play = {
  idx: 0, level: null, w: 6, h: 6, n: 6, phones: [], phone: [], walls: [], optional: new Set(), paths: {}, loose: {}, drawing: null, emptyFlash: null,
  battery: 100, won: false, over: false, paused: true, started: false,
  frozenUntil: 0, bombMode: false, drainAcc: 0, drainMs: 400, last: 0,
  particles: [], flash: null,
  canvas: null, ctx: null, cell: 0, dpr: 1, bg: null, raf: 0, timer: 0, errAt: 0,
};
const SPR = {};
const MAX_CELLS_FULL = 5;   // boards smaller than this shrink instead of growing their squares
/* Palette colour of a cable: levels from 101 pick their colours from the whole palette (L.pal[id]); earlier levels
   use the cable id itself. */
const colIdx = (id) => (Play.level && Play.level.pal ? Play.level.pal[id] : +id);
const cableHex = (id) => CABLE_HEX[colIdx(id)];

function loadSprites() {
  const names = ["phone-low", "phone-mid", "phone-full", "blocker"];
  CABLE_COLORS.forEach((c) => names.push("charger-" + c, "charger-" + c + "-on", "phone-" + c + "-low", "phone-" + c + "-mid", "phone-" + c + "-full"));
  return Promise.all(names.map((n) => new Promise((done) => {
    const im = new Image();
    im.onload = im.onerror = done;
    im.src = "img/board/" + n + ".webp";
    SPR[n] = im;
  })));
}

/* ── level flow ── */
const phonesOf = (L) => L.phones || [L.phone];   // older level data had a single phone

function startLevel(i) {
  tickLives();
  if (G.lives <= 0) { UI.openNoLives(); return false; }
  const L = LEVELS[i];
  const phones = phonesOf(L).map((ph) => ph.map((c) => ({ x: c.x, y: c.y })));
  Object.assign(Play, {
    idx: i, level: L, w: L.w || L.n, h: L.h || L.n, n: Math.max(L.w || L.n, L.h || L.n), phones, phone: phones.flat(), pid: L.pid || null, walls: L.walls.map((w) => ({ x: w.x, y: w.y })),
    optional: new Set(), paths: {}, loose: {}, looseFrom: {}, drawing: null, emptyFlash: null, battery: 100, won: false, over: false, paused: false,
    started: false, frozenUntil: 0, bombMode: false, drainAcc: 0, drainMs: L.secs * 10 * (i < TUTORIAL_LEVELS ? 3 : 1),
    last: performance.now(), particles: [], flash: null,
  });
  document.getElementById("gameLevel").textContent = t("level", { n: i + 1 });
  GA.track("level_start", { level: i + 1 });
  const first = (test) => test(L) && !LEVELS.some((M, j) => j < i && test(M));
  const firstBig = first((M) => phonesOf(M).some((ph) => ph.length > 1));
  const firstPhones = first((M) => phonesOf(M).length > 1);
  setTip(i === 0 ? t("tip") : i === 1 ? t("tipFill") : firstPhones ? t("tipPhones") : firstBig ? t("tipBigPhone") : L.tier === "EXTREME" ? t("extremeLevel") : L.hard ? t("hardLevel") : "");
  updateFill();
  UI.show("game");
  requestAnimationFrame(() => { layoutBoard(); refreshTray(); updateBattery(); draw(); Tutorial.onLevelStart(i); });
  clearInterval(Play.timer);
  Play.timer = setInterval(tick, 100);
  return true;
}

function setTip(text, nudge) {
  const el = document.getElementById("gameTip");
  el.textContent = text || "";
  el.classList.remove("nudge");
  if (nudge) { void el.offsetWidth; el.classList.add("nudge"); }   // restart the shake
}

function tick() {
  const now = performance.now();
  const dt = Math.min(500, now - Play.last);
  Play.last = now;
  if (Play.paused || Play.won || Play.over) return;
  const frozen = Date.now() < Play.frozenUntil;
  document.getElementById("battery").classList.toggle("frozen", frozen);
  if (frozen || !Play.started) return;   // the battery waits for the first touch
  Play.drainAcc += dt;
  let changed = false;
  while (Play.drainAcc >= Play.drainMs) { Play.drainAcc -= Play.drainMs; Play.battery = Math.max(0, Play.battery - 1); changed = true; }
  if (changed) { updateBattery(); requestDraw(); }
  if (Play.battery <= 0) return outOfPower();
}

function pauseGame(on) {
  Play.paused = on;
  Play.last = performance.now();
}

function updateBattery() {
  const b = Play.battery;
  const el = document.getElementById("battery");
  document.getElementById("batteryFill").style.width = Math.max(b, 6) + "%";
  document.getElementById("batteryPct").textContent = b + "%";
  el.classList.toggle("mid", b < 50 && b >= 25);
  el.classList.toggle("low", b < 25);
}

/* Free squares no cable covers yet (blasted blockers are optional and never count). */
function emptySquares(withLoose) {
  const covered = new Set();
  const add = (path) => path.forEach((p) => covered.add(p.x + "," + p.y));
  for (const id in Play.paths) add(Play.paths[id]);
  if (withLoose) { for (const id in Play.loose) add(Play.loose[id]); if (Play.drawing) add(Play.drawing.path); }
  const empty = [];
  let total = 0;
  for (let y = 0; y < Play.h; y++) for (let x = 0; x < Play.w; x++) {
    const c = { x, y }, k = x + "," + y;
    if (isWall(c) || isPhone(c) || Play.optional.has(k)) continue;
    total++;
    if (!covered.has(k)) empty.push(c);
  }
  return { empty, total };
}

/* "Squares 10/14" next to the tip, so the fill rule is always visible. */
function updateFill() {
  const { empty, total } = emptySquares(true);
  const el = document.getElementById("fillChip");
  el.textContent = t("fillCount", { a: total - empty.length, b: total });
  el.classList.toggle("full", empty.length === 0);
}

/* A phone is charging once a cable ends in one of its cells. */
function phoneCharged(ph) {
  return Object.values(Play.paths).some((p) => ph.some((c) => same(c, p[p.length - 1])));
}

function checkWin() {
  if (Object.keys(Play.paths).length < Play.level.outlets.length) return;
  const { empty } = emptySquares(false);
  if (empty.length) {
    setTip(t("fillAll", { n: empty.length }), true);
    Play.emptyFlash = { cells: empty, t0: performance.now() };
    sfx("error");
    requestDraw();
    Tutorial.onNotYet();
    return;
  }
  const dark = Play.phones.filter((ph) => !phoneCharged(ph));
  if (dark.length) {   // every square filled, but a phone got no cable
    setTip(t("phoneNeeds"), true);
    Play.emptyFlash = { cells: dark.flat(), t0: performance.now() };
    sfx("error");
    requestDraw();
    Tutorial.onNotYet();
    return;
  }
  Tutorial.onWin();
  Play.won = true;
  clearInterval(Play.timer);
  const reward = awardLevel(Play.idx, Play.battery);
  reward.event = addEventStars(reward.stars);
  trackWin(reward, Play.battery, Play.level.outlets.length);
  GA.track("level_complete", { level: Play.idx + 1, stars: reward.stars || 0, battery: Math.round(Play.battery) });
  GA.highest(Play.idx + 1);
  Play.phones.forEach((ph) => burst(ph[0].x, ph[0].y, ["#FFD23F", "#34D058", "#FFFFFF"], Math.ceil(36 / Play.phones.length)));
  requestDraw();
  sfx("win");
  setTimeout(() => UI.showWin(reward, Play.battery), 750);
}

function outOfPower() {
  Play.over = true;
  GA.track("level_fail", { level: Play.idx + 1 });
  Play.drawing = null;
  requestDraw();
  sfx("fail");
  setTimeout(() => UI.showLose(), 450);
}

/* free: paid for by a rewarded ad instead of a power bank or coins. */
function keepCharging(free) {
  if (free) { /* the ad was the price */ }
  else if (G.pu.powerbank > 0) G.pu.powerbank--;
  else if (!spend(KEEP_CHARGING_PRICE)) { UI.toast(t("notEnough")); return false; }
  save();
  Play.battery = 25; Play.over = false;
  pauseGame(false);
  updateBattery(); refreshTray(); requestDraw();
  return true;
}

/* ── board layout and input ── */
/* Boards are w columns by h rows. The frame is sized to the board's shape inside the space between the tip row and
   the tray; a square never gets bigger than on a full-width 5-column board, so small boards shrink instead. */
function layoutBoard() {
  const wrap = document.querySelector(".board-wrap");
  const frame = document.querySelector(".board-frame");
  const r = wrap.getBoundingClientRect();
  const c = Play.canvas;
  frame.style.width = frame.style.height = Math.floor(r.width) + "px";
  const chrome = Math.floor(r.width) - c.getBoundingClientRect().width;   // frame padding and borders
  const roomW = r.width - chrome, roomH = r.height - chrome;
  const s = Math.min(roomW / Play.w, roomH / Play.h, roomW / MAX_CELLS_FULL);
  frame.style.width = Math.floor(Play.w * s + chrome) + "px";
  frame.style.height = Math.floor(Play.h * s + chrome) + "px";
  const cr = c.getBoundingClientRect();
  Play.dpr = Math.min(window.devicePixelRatio || 1, 3);
  c.width = Math.round(cr.width * Play.dpr);
  c.height = Math.round(cr.height * Play.dpr);
  Play.cell = c.width / Play.w;
  Play.bg = null;
}

function cellAt(e) {
  const r = Play.canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * Play.w);
  const y = Math.floor((e.clientY - r.top) / r.height * Play.h);
  return x < 0 || y < 0 || x >= Play.w || y >= Play.h ? null : { x, y };
}

/* While dragging, a finger close to a corner where four squares meet counts as no square, so grazing a corner
   never turns the cable; it only moves once the finger is clearly inside a side neighbour. */
const CORNER_ZONE = 0.22;   // fraction of a square around each corner
function dragCellAt(e) {
  const r = Play.canvas.getBoundingClientRect();
  const fx = (e.clientX - r.left) / r.width * Play.w, fy = (e.clientY - r.top) / r.height * Play.h;
  const x = Math.floor(fx), y = Math.floor(fy);
  if (x < 0 || y < 0 || x >= Play.w || y >= Play.h) return null;
  const nearX = Math.min(fx - x, x + 1 - fx) < CORNER_ZONE, nearY = Math.min(fy - y, y + 1 - fy) < CORNER_ZONE;
  return nearX && nearY ? null : { x, y };
}

const same = (a, b) => a.x === b.x && a.y === b.y;
const isWall = (c) => Play.walls.some((w) => same(w, c));
const outletAt = (c) => Play.level.outlets.find((o) => same(o, c));
const isPhone = (c) => Play.phone.some((p) => same(p, c));
/* Colour-matched levels (L.pid = a colour per phone): a cable only plugs into the phone of its charger's colour. */
const phoneColorAt = (c) => { const i = Play.phones.findIndex((ph) => ph.some((p) => same(p, c))); return i < 0 || !Play.pid ? -1 : Play.pid[i]; };

function onDown(e) {
  if (Play.paused || Play.won || Play.over) return;
  const c = cellAt(e); if (!c) return;
  Play.canvas.setPointerCapture(e.pointerId);
  Play.started = true;
  Tutorial.onTouch();
  if (Play.bombMode) {
    if (isWall(c)) blast(c); else UI.toast(t("bombTap"));
    return;
  }
  const o = outletAt(c), phoneId = Play.pid && isPhone(c) ? phoneColorAt(c) : -1;
  if (o || phoneId >= 0) {   // a new cable from either end: the charger or the phone of the same colour
    const id = o ? o.id : phoneId;
    delete Play.paths[id];
    delete Play.loose[id];
    delete Play.looseFrom[id];
    Play.drawing = { id, path: [{ x: c.x, y: c.y }], fromPhone: !o };
  } else {   // grab any square of a cable: it is cut back to that square and the drag carries on from there
    const grab = (set) => Object.keys(set).find((k) => set[k].some((p, j) => same(p, c) && !(set === Play.paths && j === set[k].length - 1)));
    let id = grab(Play.loose), from = Play.loose;
    if (id === undefined) { id = grab(Play.paths); from = Play.paths; }
    if (id === undefined) return;
    const path = from[id];
    path.length = path.findIndex((p) => same(p, c)) + 1;
    const fromPhone = from === Play.loose && !!Play.looseFrom[id];
    delete from[id];
    delete Play.looseFrom[id];
    Play.drawing = { id: +id, path, fromPhone };
    updateFill();
  }
  sfx("pick");
  requestDraw();
}

/* A cable only moves through a side of its end square (north, south, east or west), never across a corner:
   a finger on a diagonal square waits until it reaches a side neighbour. A fast drag along a row or column
   still fills the squares in between, one side at a time. */
function onMove(e) {
  if (!Play.drawing || Play.won || Play.over) return;
  const c = dragCellAt(e); if (!c) return;
  const path = Play.drawing.path;
  const own = path.findIndex((p) => same(p, c));
  if (own >= 0) {   // back on its own cable: shorten it to that square
    if (own < path.length - 1) { path.length = own + 1; updateFill(); requestDraw(); }
    return;
  }
  for (let guard = 0; guard < Play.w + Play.h && Play.drawing; guard++) {
    const last = Play.drawing.path[Play.drawing.path.length - 1];
    const dx = c.x - last.x, dy = c.y - last.y;
    if ((dx && dy) || (!dx && !dy)) break;   // diagonal, or already there
    if (!step({ x: last.x + Math.sign(dx), y: last.y + Math.sign(dy) })) break;
  }
  requestDraw();
}

/* Lifting the finger keeps an unfinished cable on the board; drag from its end to carry on. */
function onUp() {
  if (!Play.drawing) return;
  if (Play.drawing.path.length > 1) {
    Play.loose[Play.drawing.id] = Play.drawing.path;
    Play.looseFrom[Play.drawing.id] = !!Play.drawing.fromPhone;
  }
  Play.drawing = null;
  updateFill();
  requestDraw();
  Tutorial.onRelease();
}

/* One step of the cable being drawn. Returns true if the cable moved and dragging continues. */
function step(n) {
  const d = Play.drawing, path = d.path;
  if (isWall(n)) return false;
  const o = outletAt(n);
  if (o && o.id !== d.id) return false;
  if (path.length >= 2 && same(path[path.length - 2], n)) { path.pop(); return true; }
  const own = path.findIndex((p) => same(p, n));
  if (own >= 0) { path.length = own + 1; return true; }
  if (d.fromPhone) {   // drawn from the phone: it ends on its own charger and is stored charger -> phone like any cable
    if (o) {
      Play.paths[d.id] = path.concat([{ x: n.x, y: n.y }]).reverse();
      Play.drawing = null;
      onConnect(d.id);
      return false;
    }
    if (isPhone(n)) return false;
  } else if (isPhone(n)) {
    if (Play.pid && phoneColorAt(n) !== d.id) {
      if (performance.now() - Play.errAt > 900) { setTip(t("matchColor"), true); sfx("error"); Play.errAt = performance.now(); }
      return false;
    }
    Play.paths[d.id] = path.concat([{ x: n.x, y: n.y }]);
    Play.drawing = null;
    onConnect(d.id);
    return false;
  }
  for (const other of [...Object.values(Play.paths), ...Object.values(Play.loose)]) {
    if (other.some((p) => same(p, n))) {
      if (performance.now() - Play.errAt > 900) { setTip(t("noCross")); sfx("error"); Play.errAt = performance.now(); }
      return false;
    }
  }
  path.push({ x: n.x, y: n.y });
  sfx("step");
  updateFill();
  return true;
}

function onConnect(id) {
  delete Play.loose[id];
  delete Play.looseFrom[id];
  updateFill();
  sfx("connect");
  const end = Play.paths[id][Play.paths[id].length - 1];
  burst(end.x, end.y, [cableHex(id), "#FFFFFF"], 16);
  if (Play.idx < 2) setTip(Play.idx === 1 ? t("tipFill") : "");
  checkWin();
  Tutorial.onConnected();
}

/* ── power-ups ── */
function refreshTray() {
  const lvl = Play.idx + 1;
  document.querySelectorAll("#puTray .pu").forEach((btn) => {
    const type = btn.dataset.pu;
    const badge = btn.querySelector(".pu-badge");
    const locked = lvl < PU_UNLOCK[type];
    btn.classList.toggle("locked", locked);
    btn.classList.toggle("active", type === "bomb" && Play.bombMode);
    btn.classList.toggle("empty", !locked && type !== "reset" && !G.pu[type]);
    if (locked) badge.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-lock"/></svg>';
    else if (type === "reset") badge.textContent = "";
    else badge.textContent = G.pu[type] ? G.pu[type] : "+";
  });
}

function usePowerup(type) {
  if (Play.won || Play.over || Play.paused) return;
  if (Play.idx + 1 < PU_UNLOCK[type]) { UI.toast(t("locked", { n: PU_UNLOCK[type] })); return; }
  if (type === "reset") { Play.paths = {}; Play.loose = {}; Play.looseFrom = {}; Play.drawing = null; updateFill(); sfx("swoosh"); requestDraw(); return; }
  if (type === "bomb" && Play.bombMode) { Play.bombMode = false; refreshTray(); requestDraw(); return; }
  if (!G.pu[type]) { UI.openBuy(type); return; }

  if (type === "hint") {
    const open = Play.level.outlets.filter((o) => !Play.paths[o.id]);
    if (!open.length) { UI.toast(t("hintNone")); return; }
    // the level's own solution: wire the first open charger the right way, clearing cables in its way
    const o = open[0];
    const path = Play.level.sol[o.id].map(([x, y]) => ({ x, y }));
    const last = path[path.length - 1], to = Play.level.to && Play.level.to[o.id];
    path.push(to ? { x: to[0], y: to[1] } : Play.phone.find((p) => Math.abs(p.x - last.x) + Math.abs(p.y - last.y) === 1));
    const inPath = new Set(path.slice(1, -1).map((p) => p.x + "," + p.y));
    for (const id in Play.paths) {
      if (Play.paths[id].some((p) => inPath.has(p.x + "," + p.y))) delete Play.paths[id];
    }
    for (const id in Play.loose) {
      if (+id === o.id || Play.loose[id].some((p) => inPath.has(p.x + "," + p.y))) delete Play.loose[id];
    }
    Play.paths[o.id] = path;
    Play.flash = { path, t0: performance.now() };
    G.pu.hint--;
    UI.toast(t("hintUsed"));
    onConnect(o.id);
  } else if (type === "powerbank") {
    G.pu.powerbank--;
    Play.battery = Math.min(100, Play.battery + 25);
    updateBattery();
    UI.toast(t("powerbankUsed"));
    sfx("charge");
  } else if (type === "freeze") {
    if (Date.now() < Play.frozenUntil) return;
    G.pu.freeze--;
    Play.frozenUntil = Date.now() + 6000;
    document.getElementById("battery").classList.add("frozen");
    UI.toast(t("freezeOn"));
    sfx("freeze");
  } else if (type === "bomb") {
    if (!Play.walls.length) { UI.toast(t("noBlockers")); return; }
    Play.bombMode = true;
    UI.toast(t("bombTap"));
  }
  missionProgress("powerup", 1);
  save();
  refreshTray();
  requestDraw();
}

/* A blasted blocker leaves an optional square: cables may use it, the board counts as full without it. */
function blast(c) {
  Play.walls = Play.walls.filter((w) => !same(w, c));
  Play.optional.add(c.x + "," + c.y);
  Play.bombMode = false;
  G.pu.bomb--;
  save();
  burst(c.x, c.y, ["#FFD23F", "#FF9E1B", "#9AA4B8", "#FFFFFF"], 30);
  sfx("blast");
  refreshTray();
  requestDraw();
}

/* ── drawing ── */
function requestDraw() {
  if (!Play.raf) Play.raf = requestAnimationFrame(() => { Play.raf = 0; draw(); });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* The empty cells never change during a level: draw them once into an offscreen canvas. */
function boardBackground() {
  const c = Play.cell;
  const bg = document.createElement("canvas");
  bg.width = Play.canvas.width; bg.height = Play.canvas.height;
  const g = bg.getContext("2d");
  const gap = c * 0.06, r = c * 0.2;
  for (let y = 0; y < Play.h; y++) {
    for (let x = 0; x < Play.w; x++) {
      const px = x * c + gap, py = y * c + gap, s = c - gap * 2;
      g.fillStyle = "#161D57";
      roundRect(g, px, py + c * 0.035, s, s, r); g.fill();
      const grad = g.createLinearGradient(0, py, 0, py + s);
      grad.addColorStop(0, "#3443A0"); grad.addColorStop(1, "#28337F");
      g.fillStyle = grad;
      roundRect(g, px, py, s, s - c * 0.02, r); g.fill();
      g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = c * 0.02;
      roundRect(g, px + c * 0.02, py + c * 0.02, s - c * 0.04, s - c * 0.06, r * 0.85); g.stroke();
    }
  }
  return bg;
}

function strokePath(ctx, pts, radius) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) ctx.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], radius);
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  ctx.stroke();
}

function mix(hex, to, k) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return "rgb(" + ch(16) + "," + ch(8) + "," + ch(0) + ")";
}

function drawCable(ctx, path, hex, live) {
  if (path.length < 2) return;
  const c = Play.cell;
  const pts = path.map((p) => [p.x * c + c / 2, p.y * c + c / 2]);
  const rad = c * 0.2;   // tight corners: the cable reads as straight runs through square centres
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = hex; ctx.shadowBlur = c * (live ? 0.25 : 0.5);
  ctx.strokeStyle = mix(hex, "#000000", 0.25); ctx.lineWidth = c * 0.24;
  strokePath(ctx, pts, rad);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = hex; ctx.lineWidth = c * 0.18;
  strokePath(ctx, pts, rad);
  ctx.strokeStyle = mix(hex, "#FFFFFF", 0.5); ctx.lineWidth = c * 0.08;
  strokePath(ctx, pts, rad);
  ctx.translate(-c * 0.02, -c * 0.03);
  ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = c * 0.035;
  strokePath(ctx, pts, rad);
  ctx.restore();
}

/* dy shifts the sprite down by a fraction of a cell (the chargers' bodies sit high in their frames). */
function sprite(ctx, name, x, y, scale, dy) {
  const im = SPR[name];
  if (!im || !im.complete || !im.naturalWidth) return;
  const c = Play.cell, s = c * (scale || 1);
  ctx.drawImage(im, x * c + (c - s) / 2, y * c + (c - s) / 2 + (dy || 0) * c, s, s);
}

function draw() {
  const ctx = Play.ctx, c = Play.cell;
  if (!c || !Play.level) return;
  const now = performance.now();
  let animating = false;
  ctx.clearRect(0, 0, Play.canvas.width, Play.canvas.height);
  if (!Play.bg) Play.bg = boardBackground();
  ctx.drawImage(Play.bg, 0, 0);

  if (Play.emptyFlash) {   // unfilled squares pulse yellow after "all connected but not full"
    const k = (now - Play.emptyFlash.t0) / 2600;
    if (k < 1) {
      ctx.save();
      ctx.globalAlpha = (0.55 + 0.45 * Math.sin(now / 110)) * (1 - k * k);
      ctx.fillStyle = "rgba(255,210,63,.35)"; ctx.strokeStyle = "#FFD23F"; ctx.lineWidth = c * 0.07;
      Play.emptyFlash.cells.forEach((e) => { roundRect(ctx, e.x * c + c * 0.1, e.y * c + c * 0.1, c * 0.8, c * 0.8, c * 0.18); ctx.fill(); ctx.stroke(); });
      ctx.restore(); animating = true;
    } else Play.emptyFlash = null;
  }
  for (const id in Play.paths) drawCable(ctx, Play.paths[id], cableHex(id), false);
  for (const id in Play.loose) drawCable(ctx, Play.loose[id], cableHex(id), true);
  if (Play.drawing) drawCable(ctx, Play.drawing.path, cableHex(Play.drawing.id), true);

  if (Play.flash) {   // hint: a white pulse travels along the new cable
    const k = (now - Play.flash.t0) / 900;
    if (k < 1) {
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = "#fff"; ctx.lineWidth = c * 0.3; ctx.lineCap = "round";
      strokePath(ctx, Play.flash.path.map((p) => [p.x * c + c / 2, p.y * c + c / 2]), c * 0.2);
      ctx.restore(); animating = true;
    } else Play.flash = null;
  }

  const pulse = 1 + Math.sin(now / 120) * 0.06;
  Play.walls.forEach((w) => {
    if (Play.bombMode) {
      ctx.save(); ctx.strokeStyle = "#FF4757"; ctx.lineWidth = c * 0.06; ctx.shadowColor = "#FF4757"; ctx.shadowBlur = c * 0.3;
      roundRect(ctx, w.x * c + c * 0.08, w.y * c + c * 0.08, c * 0.84, c * 0.84, c * 0.18); ctx.stroke(); ctx.restore();
      animating = true;
    }
    sprite(ctx, "blocker", w.x, w.y, Play.bombMode ? 1.16 * pulse : 1.16);
  });

  Play.level.outlets.forEach((o) => {
    sprite(ctx, "charger-" + CABLE_COLORS[colIdx(o.id)] + (Play.paths[o.id] ? "-on" : ""), o.x, o.y, 1.25);
  });

  if (Play.pid) {   // colour-matched levels: each phone's square glows in its colour so pairs read at a glance
    ctx.save();
    Play.phones.forEach((ph, k) => ph.forEach((p) => {
      ctx.fillStyle = cableHex(Play.pid[k]); ctx.globalAlpha = 0.34;
      roundRect(ctx, p.x * c + c * 0.08, p.y * c + c * 0.08, c * 0.84, c * 0.84, c * 0.2); ctx.fill();
    }));
    ctx.restore();
  }
  Play.phones.forEach((ph, k) => {
    const look = Play.won || phoneCharged(ph) ? "full" : Play.battery < 30 ? "low" : "mid";
    const face = Play.pid ? "phone-" + CABLE_COLORS[colIdx(Play.pid[k])] + "-" + look : "phone-" + look;
    if (ph.length === 1) { sprite(ctx, face, ph[0].x, ph[0].y, 1.02); return; }
    const im = SPR[face], top = Math.min(ph[0].y, ph[1].y), s = c * 2.1;   // the big phone spans two stacked squares
    if (im && im.naturalWidth) ctx.drawImage(im, ph[0].x * c + (c - s) / 2, top * c + (2 * c - s) / 2, s, s);
  });

  if (Tutorial.drawDemo(ctx, c, now)) animating = true;
  if (Play.particles.length) { drawParticles(ctx, now); animating = true; }
  if (animating) requestDraw();
}

/* ── particles (sparks on connect, win and blast) ── */
function burst(cx, cy, colors, n) {
  const c = Play.cell, now = performance.now();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = c * (0.02 + Math.random() * 0.06);
    Play.particles.push({ x: cx * c + c / 2, y: cy * c + c / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - c * 0.02,
      t0: now, life: 500 + Math.random() * 500, size: c * (0.04 + Math.random() * 0.06), color: colors[i % colors.length] });
  }
  requestDraw();
}

function drawParticles(ctx, now) {
  const g = Play.cell * 0.0025;
  Play.particles = Play.particles.filter((p) => now - p.t0 < p.life);
  Play.particles.forEach((p) => {
    p.x += p.vx; p.y += p.vy; p.vy += g;
    ctx.globalAlpha = 1 - (now - p.t0) / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function initGame() {
  Play.canvas = document.getElementById("board");
  Play.ctx = Play.canvas.getContext("2d");
  Play.canvas.addEventListener("pointerdown", onDown);
  Play.canvas.addEventListener("pointermove", onMove);
  Play.canvas.addEventListener("pointerup", onUp);
  Play.canvas.addEventListener("pointercancel", onUp);
  document.querySelectorAll("#puTray .pu").forEach((b) => b.addEventListener("click", () => usePowerup(b.dataset.pu)));
  window.addEventListener("resize", () => { if (Play.level && UI.current === "game") { layoutBoard(); draw(); } });
}
