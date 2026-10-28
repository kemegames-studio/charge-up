/* First-time help: the guided first level (opened straight after the splash on a first launch), coach bubbles
   the first time a new idea appears, and a popup for each power-up as it unlocks. G.seen remembers what was shown. */
const PU_INTRO_ORDER = ["hint", "powerbank", "bomb", "freeze"];

/* The welcome cards on a first launch, before the guided first level: how to play, then the player's name. */
const Intro = {
  step: 0,
  open() {
    this.step = 0;
    document.getElementById("introName").value = G.profile.name === "Player" ? "" : G.profile.name;
    this.paint();
    UI.open("intro");
  },
  paint() {
    document.querySelectorAll("#pop-intro .intro-slide").forEach((s, i) => s.classList.toggle("on", i === this.step));
    document.querySelectorAll("#pop-intro .intro-dots i").forEach((d, i) => d.classList.toggle("on", i === this.step));
    document.getElementById("btnIntroNext").textContent = t(this.step === 2 ? "letsPlay" : "next");
  },
  next() {
    if (this.step < 2) { this.step++; this.paint(); sfx("swoosh"); return; }
    this.finish();
  },
  finish() {
    const name = document.getElementById("introName").value.trim().slice(0, 14);
    if (name) G.profile.name = name;
    G.seen.intro = true;
    save();
    UI.close();
    if (startLevel(0) === false) UI.show("home");
  },
};

const Tutorial = {
  demo: null,       // { id, path, t0 } while the finger shows the way on the guided level
  idleTimer: 0,
  autoHide: false,  // coach bubbles outside the guided level close on the first touch

  get guided() { return Play.idx === 0 && !G.seen.tutorial; },

  /* startLevel calls this once the board is laid out. */
  onLevelStart(i) {
    this.stopDemo();
    clearTimeout(this.idleTimer);
    document.getElementById("scr-game").classList.toggle("guided", this.guided);
    if (this.guided) { setTip(""); this.coach(t("tut1")); this.startDemo(); return; }
    this.coach("");
    const L = LEVELS[i], first = (test) => test(L) && !LEVELS.some((M, j) => j < i && test(M));
    const key = i === 1 ? "l2"
      : first((M) => phonesOf(M).length > 1) ? "phones"
      : first((M) => phonesOf(M).some((ph) => ph.length > 1)) ? "tall" : null;
    if (key && !G.seen[key]) { this.coach(t({ l2: L.pid ? "coachMatch" : "coachL2", phones: "tipPhones", tall: "tipBigPhone" }[key]), true); this.mark(key); }
    const pu = PU_INTRO_ORDER.find((p) => i > 0 && i + 1 >= PU_UNLOCK[p] && !G.seen["pu-" + p] && (p !== "bomb" || L.walls.length));
    if (pu) setTimeout(() => { if (UI.current === "game" && Play.idx === i && !UI.popup) this.introPowerup(pu); }, 450);
  },

  mark(key) { G.seen[key] = true; save(); },

  coach(text, autoHide) {
    const el = document.getElementById("coach");
    document.getElementById("coachText").textContent = text || "";
    el.classList.toggle("on", !!text);
    this.autoHide = !!autoHide;
  },

  onTouch() {
    if (this.autoHide) this.coach("");
    if (!this.guided) return;
    clearTimeout(this.idleTimer);
    if (this.demo) { this.stopDemo(); this.coach(t("tut2")); }
  },

  /* The finger came off without finishing: point at the cable end, then replay the demo if nothing happens. */
  onRelease() {
    if (!this.guided || Play.won) return;
    if (Object.keys(Play.loose).length) this.coach(t("tut3"));
    this.idleSoon(3200);
  },

  onNotYet() {
    if (!this.guided) return;
    this.coach(t("tutFill"));
    this.idleSoon(2600);
  },

  /* One colour done on the guided level: show the way for the next one. */
  onConnected() {
    if (!this.guided || Play.won) return;
    if (Play.level.outlets.some((o) => !Play.paths[o.id])) { this.coach(t("tutNext")); this.idleSoon(1100); }
  },

  onWin() {
    if (!this.guided) return;
    this.stopDemo();
    this.coach("");
    this.mark("tutorial");
    document.getElementById("scr-game").classList.remove("guided");
  },

  idleSoon(ms) {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (!this.guided || Play.won || Play.drawing || UI.current !== "game") return;
      this.coach(t("tut1"));
      this.startDemo();
    }, ms);
  },

  startDemo() {
    const L = Play.level, o = L.outlets.find((q) => !Play.paths[q.id]) || L.outlets[0];
    const path = L.sol[o.id].map(([x, y]) => ({ x, y }));
    const last = path[path.length - 1], to = L.to && L.to[o.id];
    path.push(to ? { x: to[0], y: to[1] } : Play.phone.find((p) => Math.abs(p.x - last.x) + Math.abs(p.y - last.y) === 1));
    this.demo = { id: o.id, path, t0: performance.now() };
    requestDraw();
  },

  stopDemo() { this.demo = null; requestDraw(); },

  /* A ghost cable grows behind a finger that walks the solution, then fades and starts over. */
  drawDemo(ctx, c, now) {
    const d = this.demo;
    if (!d) return false;
    const STEP = 340, HOLD = 450, REST = 900;
    const run = (d.path.length - 1) * STEP;
    const t = (now - d.t0) % (HOLD + run + REST);
    const k = Math.max(0, Math.min(run, t - HOLD)) / STEP;
    const i = Math.min(Math.floor(k), d.path.length - 2), f = k - i;
    const a = d.path[i], b = d.path[i + 1];
    const tip = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    const fade = t > HOLD + run ? 1 - (t - HOLD - run) / REST : Math.min(1, t / 200);
    ctx.save();
    ctx.globalAlpha = 0.5 * fade;
    drawCable(ctx, d.path.slice(0, i + 1).concat([tip]), CABLE_HEX[d.id], true);
    const fx = (tip.x + 0.5) * c, fy = (tip.y + 0.5) * c;
    const press = t < HOLD ? t / HOLD : 1;
    ctx.globalAlpha = fade;
    ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = c * 0.03;
    ctx.beginPath(); ctx.arc(fx, fy, c * (0.22 + 0.16 * (1 - press)), 0, Math.PI * 2); ctx.stroke();
    ctx.shadowColor = "rgba(0,0,30,.45)"; ctx.shadowBlur = c * 0.12; ctx.shadowOffsetY = c * 0.04;
    ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.strokeStyle = "#1A2456"; ctx.lineWidth = c * 0.04;
    ctx.beginPath(); ctx.arc(fx, fy, c * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.shadowColor = "transparent"; ctx.stroke();
    ctx.restore();
    return true;
  },

  introPowerup(type) {
    this.mark("pu-" + type);
    document.getElementById("newPuIcon").src = "img/pu/" + type + ".webp";
    document.getElementById("newPuName").textContent = t("pu_" + type);
    document.getElementById("newPuDesc").textContent = t("pui_" + type);
    document.getElementById("newPuOwned").textContent = t("owned", { n: G.pu[type] });
    document.getElementById("btnNewPu").onclick = () => {
      UI.close();
      const btn = document.querySelector('#puTray .pu[data-pu="' + type + '"]');
      btn.classList.remove("spot"); void btn.offsetWidth; btn.classList.add("spot");
    };
    UI.open("newpu");
  },
};
