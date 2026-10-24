/* Screens, popups, counters and the level grid. */
const NAV_SCREENS = ["home", "shop", "ranks"];
const AVATAR_KEYS = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "s1", "s2", "s3", "s4"];
const avatarKey = (key) => (AVATAR_KEYS.includes(key) ? key : "a1");   // "default" and 1.x emoji avatars show a1

const UI = {
  current: "keme",
  popup: null,
  pausedByPopup: false,
  toastTimer: 0,

  show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "scr-" + id));
    if (this.current === "game" && id !== "game") { clearInterval(Play.timer); Play.paused = true; }
    this.current = id;
    document.body.classList.toggle("nav-on", NAV_SCREENS.includes(id));
    document.querySelectorAll(".nav-tab").forEach((b) => b.classList.toggle("sel", b.dataset.tab === id));
    if (id === "home") this.refreshHome();
    if (id === "levels") this.buildLevels();
    if (id === "shop") Shop.render();
    if (id === "ranks") Ranks.render();
    this.refreshCounters();
  },

  /* ── popups ── */
  open(id) {
    if (this.popup) this.close(true);
    this.popup = id;
    document.getElementById("pop-" + id).classList.add("on");
    document.getElementById("scrim").classList.add("on");
    if (this.current === "game" && !Play.paused && !Play.won && !Play.over) { pauseGame(true); this.pausedByPopup = true; }
  },
  close(swapping) {
    if (!this.popup) return;
    document.getElementById("pop-" + this.popup).classList.remove("on");
    this.popup = null;
    if (swapping) return;
    document.getElementById("scrim").classList.remove("on");
    if (this.pausedByPopup) { this.pausedByPopup = false; if (this.current === "game") pauseGame(false); }
  },

  toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove("on"), 1900);
  },

  /* ── counters and home ── */
  refreshCounters() {
    tickLives();
    document.querySelectorAll(".coinsVal").forEach((el) => { el.textContent = G.coins; });
    document.getElementById("livesVal").textContent = G.lives;
    document.getElementById("livesTimer").textContent = G.lives < MAX_LIVES ? fmtTime(nextLifeMs()) : "";
    document.getElementById("starsVal").textContent = totalStars();
    document.getElementById("starsVal2").textContent = totalStars();
  },

  refreshHome() {
    document.getElementById("playLabel").textContent = t("level", { n: currentLevel() + 1 });
    setAvatar(document.querySelector("#homeAvatar"), G.profile.avatar);
  },

  buildLevels() {
    const grid = document.getElementById("levelGrid");
    const cur = currentLevel();
    grid.innerHTML = "";
    LEVELS.forEach((L, i) => {
      const b = document.createElement("button");
      const stars = G.stars[i] || 0;
      const open = isUnlocked(i);
      b.className = "lvl " + (stars ? "done" : open ? "current" : "locked");
      if (open) {
        b.innerHTML = '<span class="lvl-num">' + (i + 1) + "</span>" + (stars
          ? '<span class="lvl-stars">' + [1, 2, 3].map((s) => '<img src="img/icons/star.webp" class="' + (s <= stars ? "" : "off") + '" alt="">').join("") + "</span>"
          : "");
        b.onclick = () => startLevel(i);
      } else {
        b.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-lock"/></svg>';
        b.onclick = () => this.toast(t("level", { n: cur + 1 }));
      }
      if (L.moveEvery && open) b.insertAdjacentHTML("beforeend", '<i class="hard-dot"><svg viewBox="0 0 24 24"><use href="#i-bolt"/></svg></i>');
      grid.appendChild(b);
    });
    const curEl = grid.children[cur];
    if (curEl) requestAnimationFrame(() => curEl.scrollIntoView({ block: "center" }));
  },

  /* ── end of level ── */
  showWin(reward, battery) {
    const stars = document.querySelectorAll("#winStars img");
    stars.forEach((s, i) => {
      s.classList.remove("pop");
      s.classList.toggle("off", i >= reward.stars);
      if (i < reward.stars) setTimeout(() => { s.classList.add("pop"); sfx("connect"); }, 350 + i * 260);
    });
    document.getElementById("winBattery").textContent = t("batteryLeft", { n: battery });
    document.getElementById("winRewards").innerHTML =
      '<span class="reward-chip"><img src="img/icons/coin.webp" alt="">+' + reward.coins + "</span>" +
      '<span class="reward-chip xp">+' + reward.xp + " " + t("xp") + "</span>";
    this.refreshCounters();
    this.open("win");
    confetti();
  },

  showLose() {
    const cost = document.getElementById("keepCost");
    cost.innerHTML = G.pu.powerbank > 0
      ? '<img src="img/pu/powerbank.webp" alt="">1'
      : '<img src="img/icons/coin.webp" alt="">' + KEEP_CHARGING_PRICE;
    this.open("lose");
  },

  openNoLives() {
    const tickTimer = () => {
      tickLives();
      if (this.popup !== "nolives") return;
      if (G.lives > 0) { this.close(); this.refreshCounters(); return; }
      document.getElementById("noLivesTimer").textContent = t("nextLife", { t: fmtTime(nextLifeMs()) });
      setTimeout(tickTimer, 1000);
    };
    document.getElementById("refillPrice").textContent = REFILL_PRICE;
    this.open("nolives");
    tickTimer();
  },

  openBuy(type) {
    document.getElementById("buyTitle").textContent = t("pu_" + type).toUpperCase();
    document.getElementById("buyIcon").src = "img/pu/" + type + ".webp";
    document.getElementById("buyDesc").textContent = t("pud_" + type);
    document.getElementById("buyOwned").textContent = t("owned", { n: G.pu[type] });
    document.getElementById("buyPrice").textContent = PU_PRICE[type];
    document.getElementById("btnBuy").onclick = () => {
      if (!spend(PU_PRICE[type])) { this.toast(t("notEnough")); return; }
      G.pu[type]++; save();
      this.close();
      this.refreshCounters();
      if (this.current === "game") refreshTray();
      if (this.current === "shop") Shop.render();
      this.toast("+1 " + t("pu_" + type));
      sfx("charge");
    };
    this.open("buy");
  },

  /* ── settings and profile ── */
  openSettings() {
    document.getElementById("setMusic").checked = soundSettings.bgm;
    document.getElementById("setSound").checked = soundSettings.sfx;
    document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.lang === G.lang));
    document.getElementById("versionLine").textContent = t("version", { v: APP_VERSION });
    this.open("settings");
  },

  openProfile() {
    let pick = avatarKey(G.profile.avatar);
    const grid = document.getElementById("avatarGrid");
    grid.innerHTML = "";
    AVATAR_KEYS.forEach((key) => {
      const b = document.createElement("button");
      b.className = "av" + (key === pick ? " sel" : "");
      const img = new Image();
      img.alt = "";
      img.onerror = () => b.remove();
      img.src = "img/avatars/" + key + ".webp";
      b.appendChild(img);
      b.onclick = () => { pick = key; grid.querySelectorAll(".av").forEach((x) => x.classList.toggle("sel", x === b)); };
      grid.appendChild(b);
    });
    const input = document.getElementById("nameInput");
    input.value = G.profile.name === "Player" ? "" : G.profile.name;
    document.getElementById("btnSaveProfile").onclick = () => {
      G.profile.avatar = pick;
      G.profile.name = input.value.trim().slice(0, 14) || "Player";
      save();
      this.close();
      this.refreshHome();
    };
    this.open("profile");
  },

  setLang(lang) {
    G.lang = lang; save();
    applyStrings();
    document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
    if (this.current === "home") this.refreshHome();
    if (this.current === "shop") Shop.render();
    if (this.current === "ranks") Ranks.render();
  },

  init() {
    const on = (id, fn) => document.getElementById(id).addEventListener("click", fn);
    on("btnPlay", () => startLevel(currentLevel()));
    on("btnAllLevels", () => this.show("levels"));
    on("btnSettings", () => this.openSettings());
    on("homeAvatar", () => this.openProfile());
    on("coinsPill", () => this.show("shop"));
    on("btnPause", () => { if (Play.won || Play.over) return; pauseGame(true); this.open("pause"); });
    on("btnResume", () => { this.close(); pauseGame(false); });
    on("btnQuit", () => { this.close(); loseLife(); this.show("home"); });
    on("btnWinContinue", () => { this.close(); this.show("home"); });
    on("btnWinReplay", () => { this.close(); startLevel(Play.idx); });
    on("btnKeepCharging", () => { if (keepCharging()) this.close(); });
    on("btnLoseRetry", () => { this.close(); loseLife(); if (!startLevel(Play.idx)) this.show("home"); });
    on("btnLoseHome", () => { this.close(); loseLife(); this.show("home"); });
    on("btnRefill", () => {
      if (!spend(REFILL_PRICE)) { this.toast(t("notEnough")); return; }
      G.lives = MAX_LIVES; G.lifeAt = 0; save();
      this.close(); this.refreshCounters(); sfx("charge");
    });
    on("btnProfile", () => this.openProfile());
    on("setMusic", (e) => { soundSettings.bgm = e.target.checked; save(); soundSettings.bgm ? startMusic() : stopBgm(); });
    on("setSound", (e) => { soundSettings.sfx = e.target.checked; save(); });
    document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => this.setLang(b.dataset.lang)));
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => this.close()));
    document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => this.show("home")));
    document.querySelectorAll(".nav-tab").forEach((b) => b.addEventListener("click", () => this.show(b.dataset.tab)));
    document.getElementById("scrim").addEventListener("click", () => {
      if (["settings", "profile", "buy", "info", "nolives"].includes(this.popup)) this.close();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.current === "game" && !Play.paused && !Play.won && !Play.over) { pauseGame(true); this.open("pause"); }
    });
    setInterval(() => { if (NAV_SCREENS.includes(this.current) || this.current === "levels") this.refreshCounters(); }, 1000);
  },
};

function setAvatar(holder, key) {
  const img = holder.querySelector("img") || holder.appendChild(new Image());
  img.src = "img/avatars/" + avatarKey(key) + ".webp";
}

/* Avatar markup for leaderboard rows (other players may still have 1.x emoji avatars). */
function avatarHtml(key) {
  if (AVATAR_KEYS.includes(key) || key === "default") return '<img src="img/avatars/' + avatarKey(key) + '.webp" alt="">';
  const safe = String(key || "").slice(0, 4).replace(/[<>&"']/g, "");
  return '<span class="emoji">' + (safe || "⚡") + "</span>";
}

/* ── confetti on the fx canvas ── */
function confetti() {
  const cv = document.getElementById("fx");
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const ctx = cv.getContext("2d");
  const colors = ["#FFD23F", "#FF4757", "#2E9BFF", "#2ED573", "#FFFFFF", "#FF9E1B"];
  const bits = Array.from({ length: 90 }, () => ({
    x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.5, w: (6 + Math.random() * 6) * dpr, h: (10 + Math.random() * 8) * dpr,
    vy: (2 + Math.random() * 3) * dpr, vx: (Math.random() - 0.5) * 2 * dpr, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  (function frame(now) {
    const k = (now - t0) / 2600;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (k >= 1) return;
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
    bits.forEach((b) => {
      b.x += b.vx; b.y += b.vy; b.a += b.va;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.a)));
      ctx.restore();
    });
    requestAnimationFrame(frame);
  })(t0);
}
