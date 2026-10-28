/* Charge Up in-browser playtest: plays every level through the REAL game code with synthetic finger drags.

   Paste this whole file into the page's console (or the browser tool's javascript_tool) on http://localhost:5650
   after the splash has finished (the dev server only serves www/, so this file cannot be fetched; paste its text).
   It only defines window.PT; nothing runs until you call it. Wins are saved like real wins (stars, coins, XP,
   missions): the save as it was when the file was first pasted after a page load is kept for PT.restoreSave().

     PT.start()            play every level in the background (about 1.6 s per level); progress in PT.status()
     PT.start(10, 19)      play levels index 10..19 (0-based, inclusive) in the background
     PT.status()           { running, done, pass, fail, failures: [...] } -- poll this until running is false
     await PT.run(0, 19)   play a range and wait for it (keep ranges <= ~20 levels if your eval call times out at 45 s)
     await PT.playLevel(0) play one level, returns its result
     await PT.playShortest(0)  play a level the naive way: every charger by its shortest free route to the phone
     PT.restoreSave()      put back the save that existed before the first run (wins add stars/coins) and reload

   For each level: lives = 5, startLevel(i), wait for layout, battery drain off (Play.drainMs = 1e9), then for each
   charger: pointerdown on the charger cell centre, a gliding pointermove through every cell of sol[id] and into its
   phone cell (L.to[id] when the level has it -- on colour-matched levels that is the phone of the charger's colour;
   older data without `to`: the phone cell next to the last cell), pointerup. Boards may be rectangular (Play.w
   columns x Play.h rows; older data: Play.n x Play.n). After ~1.2 s it expects Play.won === true and
   UI.popup === "win", then UI.close().
   A failure records Play.paths, the cable being drawn, #gameTip and #fillChip text, the empty-square count and popup. */
(() => {
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const SAVE = typeof SAVE_KEY === "string" ? SAVE_KEY : "cu2_save";
  if (!("backup" in (window.PT || {}))) {
    try { window.__ptBackup = localStorage.getItem(SAVE); } catch (e) { window.__ptBackup = null; }
  }

  function centre(x, y) {
    const r = Play.canvas.getBoundingClientRect();
    const w = Play.w || Play.n, h = Play.h || Play.n;   // rectangular boards: w columns, h rows
    return { clientX: r.left + (x + 0.5) * r.width / w, clientY: r.top + (y + 0.5) * r.height / h };
  }
  /* Like a real finger: glide from one square centre to the next in small moves (cables only move through sides). */
  function glide(from, to, steps = 6) {
    for (let k = 1; k <= steps; k++) fire("pointermove", from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps);
  }
  function fire(type, x, y) {
    const at = centre(x, y);
    Play.canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: 1, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true,
      button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: at.clientX, clientY: at.clientY,
    }));
  }
  const text = (id) => { const el = document.getElementById(id); return el ? el.textContent.trim() : null; };
  const fmt = (p) => p.map((c) => (Array.isArray(c) ? c : [c.x, c.y]).join(",")).join(" ");
  const phoneNext = (L, x, y) => L.phone.find((p) => Math.abs(p.x - x) + Math.abs(p.y - y) === 1);

  /* Drag one cable along cells [[x,y],...] (first = charger), then into its phone cell: `into` when given, else
     L.to[id] when the level has it (with several phones the last cell can touch more than one; on colour-matched
     levels it is the phone of the cable's colour), otherwise the phone cell next to the last cell. */
  function drag(id, cells, L, into) {
    const [lx, ly] = cells[cells.length - 1];
    const to = into ? [into.x, into.y] : L.to && L.to[id];
    const ph = to ? { x: to[0], y: to[1] } : phoneNext(L, lx, ly);
    fire("pointerdown", cells[0][0], cells[0][1]);
    const started = !!(Play.drawing && Play.drawing.id === id);
    for (let i = 1; i < cells.length; i++) glide(cells[i - 1], cells[i]);
    if (ph) glide([lx, ly], [ph.x, ph.y]);
    const stuck = Play.drawing ? fmt(Play.drawing.path) : null;
    fire("pointerup", ph ? ph.x : lx, ph ? ph.y : ly);
    const got = Play.paths[id];
    const end = got && got[got.length - 1];
    const ok = !!end && (to ? end.x === ph.x && end.y === ph.y : L.phone.some((p) => end.x === p.x && end.y === p.y));
    return ok ? null : "cable " + id + (started ? "" : " (pointerdown did not start a cable)") +
      " not connected" + (stuck ? "; drawing stopped at [" + stuck + "]" : "");
  }

  function snapshotState() {
    const paths = {};
    for (const id in Play.paths) paths[id] = fmt(Play.paths[id]);
    let empty = null;
    try { const e = emptySquares(); empty = typeof e === "number" ? e : (e && e.empty ? e.empty.length : e); } catch (err) { empty = "n/a"; }
    return { won: Play.won, popup: UI.popup, paths, drawing: Play.drawing ? fmt(Play.drawing.path) : null,
      tip: text("gameTip"), fillChip: text("fillChip"), empty, battery: Play.battery, over: Play.over };
  }

  async function begin(i) {
    if (UI.popup) UI.close();
    G.lives = 5;
    if (startLevel(i) === false) throw new Error("startLevel(" + i + ") refused (no lives?)");
    await sleep(300);
    Play.drainMs = 1e9;
    return LEVELS[i];
  }

  async function finish(i, L, problems, t0) {
    await sleep(1200);
    const s = snapshotState();
    if (!s.won) problems.push("Play.won is " + s.won);
    if (s.popup !== "win") problems.push('UI.popup is "' + s.popup + '"');
    if (UI.popup) UI.close();
    return { level: i + 1, index: i, board: (L.w || L.n) + "x" + (L.h || L.n), chargers: L.outlets.length, pass: problems.length === 0, problems,
      state: problems.length ? s : undefined, ms: Math.round(performance.now() - t0) };
  }

  async function playLevel(i) {
    const t0 = performance.now();
    const L = await begin(i);
    const problems = [];
    for (const o of L.outlets) {
      const cells = L.sol[o.id];
      if (!cells || !cells.length) { problems.push("no sol for cable " + o.id); continue; }
      const err = drag(o.id, cells, L);
      if (err) problems.push(err);
    }
    return finish(i, L, problems, t0);
  }

  /* The phone a charger may plug into from (x,y): on colour-matched levels (L.pid) only the phone of its own colour,
     otherwise any phone cell next to it. */
  function targetNext(L, o, x, y) {
    if (!L.pid) return phoneNext(L, x, y);
    const t = L.to[o.id];
    return Math.abs(t[0] - x) + Math.abs(t[1] - y) === 1 ? { x: t[0], y: t[1] } : null;
  }

  /* Naive play: each charger in order takes its shortest route (BFS) through cells nobody uses yet. */
  function shortestRoute(L, o, used) {
    const w = L.w || L.n, h = L.h || L.n, key = (x, y) => x + "," + y;
    const blocked = new Set(L.walls.map((w) => key(w.x, w.y)));
    L.outlets.forEach((p) => { if (p.id !== o.id) blocked.add(key(p.x, p.y)); });
    L.phone.forEach((p) => blocked.add(key(p.x, p.y)));
    used.forEach((k) => blocked.add(k));
    const prev = new Map([[key(o.x, o.y), null]]);
    const q = [[o.x, o.y]];
    while (q.length) {
      const [x, y] = q.shift();
      if (targetNext(L, o, x, y)) {
        const out = [];
        for (let k = key(x, y); k; k = prev.get(k)) out.unshift(k.split(",").map(Number));
        return out;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || blocked.has(k) || prev.has(k)) continue;
        prev.set(k, key(x, y));
        q.push([nx, ny]);
      }
    }
    return null;
  }

  async function playShortest(i) {
    const t0 = performance.now();
    const L = await begin(i);
    const problems = [], routes = {}, used = new Set();
    for (const o of L.outlets) {
      const cells = shortestRoute(L, o, used);
      if (!cells) { problems.push("no free route for cable " + o.id); continue; }
      routes[o.id] = fmt(cells);
      cells.forEach(([x, y]) => used.add(x + "," + y));
      const [lx, ly] = cells[cells.length - 1];
      const err = drag(o.id, cells, L, targetNext(L, o, lx, ly));   // the phone this route reached, not sol's
      if (err) problems.push(err);
    }
    await sleep(1200);
    const s = snapshotState();   // left on screen (no UI.close) so it can be inspected or screenshotted
    return { level: i + 1, routes, won: s.won, state: s, problems, ms: Math.round(performance.now() - t0) };
  }

  async function run(from = 0, to = LEVELS.length - 1) {
    const results = [];
    for (let i = from; i <= to && i < LEVELS.length; i++) {
      let r;
      try { r = await playLevel(i); } catch (e) { r = { level: i + 1, index: i, pass: false, problems: ["exception: " + e.message] }; }
      results.push(r);
      PT.results[i] = r;
    }
    const failures = results.filter((r) => !r.pass);
    return { tested: results.length, pass: results.length - failures.length, fail: failures.length, failures };
  }

  window.PT = {
    results: {}, running: false, backup: window.__ptBackup,
    playLevel, playShortest, run,
    start(from = 0, to = LEVELS.length - 1) {
      if (this.running) return "already running";
      this.results = {}; this.running = true; this.range = [from, to]; this.t0 = performance.now();
      run(from, to).catch((e) => { this.error = e.message; }).finally(() => { this.running = false; this.secs = Math.round((performance.now() - this.t0) / 1000); });
      return "started levels index " + from + ".." + to;
    },
    status() {
      const all = Object.values(this.results);
      const failures = all.filter((r) => !r.pass);
      return { running: this.running, range: this.range, done: all.length, pass: all.length - failures.length,
        fail: failures.length, secs: this.secs, error: this.error, failures };
    },
    restoreSave() {
      if (this.backup == null) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, this.backup);
      location.reload();
      return "save restored, reloading";
    },
  };
  return "PT ready: " + LEVELS.length + " levels. PT.start() then poll PT.status()";
})();
