/* Gameplay: the board (canvas), cable dragging, battery drain, the hopping phone and power-ups. */
const Play = {
  idx: 0, level: null, phone: { x: 0, y: 0 }, walls: [], paths: {}, drawing: null,
  battery: 100, won: false, over: false, paused: true,
  frozenUntil: 0, bombMode: false, drainAcc: 0, hopAcc: 0, last: 0,
  hop: null, particles: [], flash: null,
  canvas: null, ctx: null, cell: 0, dpr: 1, bg: null, raf: 0, timer: 0, errAt: 0,
};
const SPR = {};

function loadSprites() {
  const names = ["phone-low", "phone-mid", "phone-full", "blocker"];
  CABLE_COLORS.forEach((c) => names.push("charger-" + c, "charger-" + c + "-on"));
  return Promise.all(names.map((n) => new Promise((done) => {
    const im = new Image();
    im.onload = im.onerror = done;
    im.src = "img/board/" + n + ".webp";
    SPR[n] = im;
  })));
}

/* ── level flow ── */
function startLevel(i) {
  tickLives();
  if (G.lives <= 0) { UI.openNoLives(); return false; }
  const L = LEVELS[i];
  Object.assign(Play, {
    idx: i, level: L, phone: { x: L.phone.x, y: L.phone.y }, walls: L.walls.map((w) => ({ x: w.x, y: w.y })),
    paths: {}, drawing: null, battery: 100, won: false, over: false, paused: false,
    frozenUntil: 0, bombMode: false, drainAcc: 0, hopAcc: 0, last: performance.now(), hop: null, particles: [], flash: null,
  });
  document.getElementById("gameLevel").textContent = t("level", { n: i + 1 });
  const newToHops = L.moveEvery && !LEVELS.some((M, j) => M.moveEvery && G.stars[j]) && pickHop(L.outlets, L.phone, L.walls);
  setTip(i < 2 ? t(i === 0 ? "tip" : "tipCross") : newToHops ? t("movingTip") : "");
  UI.show("game");
  requestAnimationFrame(() => { layoutBoard(); refreshTray(); updateBattery(); draw(); });
  clearInterval(Play.timer);
  Play.timer = setInterval(tick, 100);
  return true;
}

function setTip(text) { document.getElementById("gameTip").textContent = text || ""; }

function tick() {
  const now = performance.now();
  const dt = Math.min(500, now - Play.last);
  Play.last = now;
  if (Play.paused || Play.won || Play.over) return;
  const frozen = Date.now() < Play.frozenUntil;
  document.getElementById("battery").classList.toggle("frozen", frozen);
  if (frozen) return;
  Play.drainAcc += dt;
  let changed = false;
  while (Play.drainAcc >= 400) { Play.drainAcc -= 400; Play.battery = Math.max(0, Play.battery - 1); changed = true; }
  if (changed) { updateBattery(); requestDraw(); }
  if (Play.battery <= 0) return outOfPower();
  if (Play.level.moveEvery) {
    Play.hopAcc += dt;
    if (Play.hopAcc >= Play.level.moveEvery) { Play.hopAcc = 0; hopPhone(); }
  }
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

function hopPhone() {
  const to = pickHop(Play.level.outlets, Play.phone, Play.walls);
  if (!to) return;
  Play.hop = { from: { ...Play.phone }, to, t0: performance.now() };
  Play.phone = to;
  Play.paths = {}; Play.drawing = null;
  setTip(t("phoneMoved"));
  sfx("hop");
  requestDraw();
}

function checkWin() {
  if (Object.keys(Play.paths).length < Play.level.outlets.length) return;
  Play.won = true;
  clearInterval(Play.timer);
  const reward = awardLevel(Play.idx, Play.battery);
  burst(Play.phone.x, Play.phone.y, ["#FFD23F", "#34D058", "#FFFFFF"], 36);
  requestDraw();
  if (typeof playWinSfx === "function") playWinSfx();
  setTimeout(() => UI.showWin(reward, Play.battery), 750);
}

function outOfPower() {
  Play.over = true;
  Play.drawing = null;
  requestDraw();
  sfx("fail");
  setTimeout(() => UI.showLose(), 450);
}

function keepCharging() {
  if (G.pu.powerbank > 0) G.pu.powerbank--;
  else if (!spend(KEEP_CHARGING_PRICE)) { UI.toast(t("notEnough")); return false; }
  save();
  Play.battery = 25; Play.over = false;
  pauseGame(false);
  updateBattery(); refreshTray(); requestDraw();
  return true;
}

/* ── board layout and input ── */
function layoutBoard() {
  const wrap = document.querySelector(".board-wrap");
  const frame = document.querySelector(".board-frame");
  const r = wrap.getBoundingClientRect();
  const size = Math.floor(Math.min(r.width, r.height));
  frame.style.width = frame.style.height = size + "px";
  const c = Play.canvas;
  const cr = c.getBoundingClientRect();
  Play.dpr = Math.min(window.devicePixelRatio || 1, 3);
  c.width = Math.round(cr.width * Play.dpr);
  c.height = Math.round(cr.height * Play.dpr);
  Play.cell = c.width / GRID;
  Play.bg = null;
}

function cellAt(e) {
  const r = Play.canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * GRID);
  const y = Math.floor((e.clientY - r.top) / r.height * GRID);
  return x < 0 || y < 0 || x >= GRID || y >= GRID ? null : { x, y };
}

const same = (a, b) => a.x === b.x && a.y === b.y;
const isWall = (c) => Play.walls.some((w) => same(w, c));
const outletAt = (c) => Play.level.outlets.find((o) => same(o, c));

function onDown(e) {
  if (Play.paused || Play.won || Play.over) return;
  const c = cellAt(e); if (!c) return;
  Play.canvas.setPointerCapture(e.pointerId);
  if (Play.bombMode) {
    if (isWall(c)) blast(c); else UI.toast(t("bombTap"));
    return;
  }
  const o = outletAt(c);
  if (!o) return;
  delete Play.paths[o.id];
  Play.drawing = { id: o.id, path: [{ x: o.x, y: o.y }] };
  sfx("pick");
  requestDraw();
}

function onMove(e) {
  if (!Play.drawing || Play.won || Play.over) return;
  const c = cellAt(e); if (!c) return;
  for (let guard = 0; guard < 12 && Play.drawing; guard++) {
    const path = Play.drawing.path, last = path[path.length - 1];
    if (same(last, c)) break;
    const dx = c.x - last.x, dy = c.y - last.y;
    const first = Math.abs(dx) >= Math.abs(dy) ? { x: last.x + Math.sign(dx), y: last.y } : { x: last.x, y: last.y + Math.sign(dy) };
    const second = Math.abs(dx) >= Math.abs(dy) ? { x: last.x, y: last.y + Math.sign(dy) } : { x: last.x + Math.sign(dx), y: last.y };
    if (step(first)) continue;
    if ((dx && dy) && step(second)) continue;
    break;
  }
  requestDraw();
}

function onUp() {
  if (!Play.drawing) return;
  Play.drawing = null;
  requestDraw();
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
  if (same(n, Play.phone)) {
    Play.paths[d.id] = path.concat([{ x: n.x, y: n.y }]);
    Play.drawing = null;
    onConnect(d.id);
    return false;
  }
  for (const id in Play.paths) {
    if (Play.paths[id].some((p) => same(p, n))) {
      if (performance.now() - Play.errAt > 900) { setTip(t("noCross")); sfx("error"); Play.errAt = performance.now(); }
      return false;
    }
  }
  path.push({ x: n.x, y: n.y });
  return true;
}

function onConnect(id) {
  sfx("connect");
  burst(Play.phone.x, Play.phone.y, [CABLE_HEX[id], "#FFFFFF"], 16);
  if (Play.idx < 2) setTip("");
  checkWin();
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
  if (type === "reset") { Play.paths = {}; Play.drawing = null; sfx("pick"); requestDraw(); return; }
  if (type === "bomb" && Play.bombMode) { Play.bombMode = false; refreshTray(); requestDraw(); return; }
  if (!G.pu[type]) { UI.openBuy(type); return; }

  if (type === "hint") {
    const open = Play.level.outlets.filter((o) => !Play.paths[o.id]);
    if (!open.length) { UI.toast(t("hintNone")); return; }
    const sol = solveBoard(Play.level.outlets, Play.phone, Play.walls, Play.paths) ||
                solveBoard(Play.level.outlets, Play.phone, Play.walls, null);
    if (!sol) return;
    const o = open[0], path = sol[o.id];
    const inPath = new Set(path.slice(1, -1).map((p) => cellKey(p.x, p.y)));
    for (const id in Play.paths) {
      if (Play.paths[id].some((p) => inPath.has(cellKey(p.x, p.y)))) delete Play.paths[id];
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
  save();
  refreshTray();
  requestDraw();
}

function blast(c) {
  Play.walls = Play.walls.filter((w) => !same(w, c));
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
  const c = Play.cell, W = Play.canvas.width;
  const bg = document.createElement("canvas");
  bg.width = bg.height = W;
  const g = bg.getContext("2d");
  const gap = c * 0.06, r = c * 0.2;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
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
  const rad = c * 0.32;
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

  for (const id in Play.paths) drawCable(ctx, Play.paths[id], CABLE_HEX[id], false);
  if (Play.drawing) drawCable(ctx, Play.drawing.path, CABLE_HEX[Play.drawing.id], true);

  if (Play.flash) {   // hint: a white pulse travels along the new cable
    const k = (now - Play.flash.t0) / 900;
    if (k < 1) {
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = "#fff"; ctx.lineWidth = c * 0.3; ctx.lineCap = "round";
      strokePath(ctx, Play.flash.path.map((p) => [p.x * c + c / 2, p.y * c + c / 2]), c * 0.32);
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
    sprite(ctx, "blocker", w.x, w.y, Play.bombMode ? 1.32 * pulse : 1.32);
  });

  Play.level.outlets.forEach((o) => {
    sprite(ctx, "charger-" + CABLE_COLORS[o.id] + (Play.paths[o.id] ? "-on" : ""), o.x, o.y, 1.42, 0.07);
  });

  let px = Play.phone.x, py = Play.phone.y, lift = 0;
  if (Play.hop) {
    const k = Math.min(1, (now - Play.hop.t0) / 320);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    px = Play.hop.from.x + (Play.hop.to.x - Play.hop.from.x) * e;
    py = Play.hop.from.y + (Play.hop.to.y - Play.hop.from.y) * e;
    lift = Math.sin(Math.PI * k) * 0.35;
    if (k >= 1) Play.hop = null; else animating = true;
  }
  const face = Play.won ? "phone-full" : Play.battery < 30 ? "phone-low" : "phone-mid";
  sprite(ctx, face, px, py - lift, 1.26);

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

/* ── short synth effects (music and win jingles live in audio.js) ── */
function sfx(kind) {
  if (!soundSettings.sfx || typeof getAudioCtx !== "function") return;
  try {
    const ac = getAudioCtx();
    if (ac.state === "suspended") ac.resume();
    const now = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.connect(g); g.connect(ac.destination);
    const set = {
      pick: ["sine", 520, 700, 0.06, 0.07], connect: ["triangle", 520, 1180, 0.12, 0.16],
      error: ["square", 180, 120, 0.05, 0.14], hop: ["sine", 380, 760, 0.07, 0.14],
      fail: ["sawtooth", 300, 90, 0.06, 0.5], charge: ["triangle", 400, 1000, 0.1, 0.3],
      freeze: ["sine", 1400, 900, 0.07, 0.35], blast: ["sawtooth", 160, 40, 0.12, 0.35],
    }[kind] || ["sine", 600, 400, 0.05, 0.08];
    const [type, f0, f1, vol, dur] = set;
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.start(now); o.stop(now + dur + 0.02);
  } catch (e) { /* audio unavailable */ }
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
