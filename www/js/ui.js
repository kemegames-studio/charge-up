/* Screens, popups, counters and the level grid. */
const NAV_SCREENS = ["home", "shop", "ranks"];
const AVATAR_KEYS = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "s1", "s2", "s3", "s4"];
const avatarKey = (key) => (AVATAR_KEYS.includes(key) ? key : "a1");   // "default" and 1.x emoji avatars show a1

const UI = {
  current: "splash",
  popup: null,
  pausedByPopup: false,
  toastTimer: 0,

  show(id) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === "scr-" + id));
    if (this.current === "game" && id !== "game") { clearInterval(Play.timer); Play.paused = true; }
    this.current = id;
    if (id !== "splash") setMusic(id === "game" ? "game" : "home");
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
    if (!["win", "lose"].includes(id)) sfx("open");
    if (this.current === "game" && !Play.paused && !Play.won && !Play.over) { pauseGame(true); this.pausedByPopup = true; }
  },
  close(swapping) {
    if (!this.popup) return;
    document.getElementById("pop-" + this.popup).classList.remove("on");
    this.popup = null;
    if (swapping) return;
    sfx("close");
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
    const coins = G.coins >= 10000 ? Math.floor(G.coins / 100) / 10 + "K" : String(G.coins);   // 12.3K keeps the pill short
    document.querySelectorAll(".coinsVal").forEach((el) => { el.textContent = coins; el.parentElement.classList.toggle("long", coins.length >= 4); });
    document.getElementById("livesVal").textContent = G.lives;
    document.getElementById("livesTimer").textContent = G.lives < MAX_LIVES ? fmtTime(nextLifeMs()) : "";
    document.getElementById("starsVal").textContent = totalStars();
    document.getElementById("starsVal2").textContent = totalStars();
  },

  refreshHome() {
    document.getElementById("playLabel").textContent = t("level", { n: currentLevel() + 1 });
    setAvatar(document.querySelector("#homeAvatar"), G.profile.avatar);
    this.paintEvent(eventView(true), true);
    this.refreshFloats();
    setTimeout(() => this.revealEvent(), 450);
    if (dailyState().canClaim && !this.dailyShown) { this.dailyShown = true; setTimeout(() => { if (this.current === "home" && !this.popup) this.openDaily(); }, 900); }
  },

  /* ── Charge Rush bar ── */
  paintEvent(v, instant) {
    const bar = document.getElementById("eventBar"), fill = document.getElementById("evFill");
    bar.classList.toggle("rest", !v.phase.active);
    if (instant) fill.style.transition = "none";
    fill.style.width = (v.phase.active ? v.pct : 0) + "%";
    if (instant) { void fill.offsetWidth; fill.style.transition = ""; }
    document.getElementById("evCount").textContent = v.phase.active ? Math.min(v.stars, v.current.target) + "/" + v.current.target : "";
    document.getElementById("evTimer").textContent = v.phase.active ? fmtCountdown(v.phase.msLeft) : t("nextEvent", { t: fmtCountdown(v.phase.msLeft) });
  },
  /* Replays stars won since Home was last shown: fill, pop each prize reached (already granted), next goal. */
  revealEvent() {
    if (this.current !== "home") return;
    const shown = eventView(true), real = eventView(false);
    if (!real.phase.active || real.stars <= shown.stars) return;
    const steps = [];
    for (let i = shown.claimed; i < real.claimed; i++) steps.push(milestone(i));
    const track = document.getElementById("evTrack");
    let k = 0;
    const next = () => {
      if (this.current !== "home") { markEventShown(); return; }
      if (k < steps.length) {
        document.getElementById("evFill").style.width = "100%";
        document.getElementById("evCount").textContent = steps[k].target + "/" + steps[k].target;
        setTimeout(() => {
          track.classList.remove("pop"); void track.offsetWidth; track.classList.add("pop");
          sfx("chest");
          this.toast(t("eventGained") + ": " + rewardText(steps[k].reward));
          flyReward(steps[k].reward, track);
          k++;
          G.event.shownClaimed = steps[k - 1].index + 1;
          setTimeout(() => { this.paintEvent(eventView(true), true); next(); }, 1100);
        }, 750);
        return;
      }
      markEventShown();
      this.paintEvent(eventView(false), false);
      this.refreshCounters();
    };
    // the stars just won fly from the middle of the screen into the bar, then it fills
    const app = document.getElementById("app").getBoundingClientRect();
    flyIcons("img/icons/star.webp", { x: app.left + app.width / 2, y: app.top + app.height * 0.55 }, track,
      Math.min(8, real.stars - shown.stars), () => sfx("coin", 1.2), next);
  },
  openEvent() {
    const v = eventView(false);
    document.getElementById("evPopTimer").textContent = v.phase.active ? t("eventEnds", { t: fmtCountdown(v.phase.msLeft) }) : t("nextEvent", { t: fmtCountdown(v.phase.msLeft) });
    let h = "";
    for (let i = 0; i < Math.max(10, v.claimed + 2); i++) {
      const m = milestone(i), cls = i < v.claimed ? "done" : i === v.claimed ? "cur" : "";
      h += '<div class="ev-item ' + cls + '"><span class="tg"><img src="img/icons/star.webp" alt="">' + m.target + "</span>" +
        '<span class="chips">' + rewardChips(m.reward) + '</span><span class="st">' + (i < v.claimed ? "✓" : "") + "</span></div>";
    }
    const list = document.getElementById("evList");
    list.innerHTML = h;
    this.open("event");
    const cur = list.querySelector(".cur");
    if (cur) cur.scrollIntoView({ block: "center" });
  },

  /* ── floating buttons ── */
  refreshFloats() {
    document.getElementById("fMissions").classList.toggle("badge", missionsBadge());
    document.getElementById("fDaily").classList.toggle("badge", dailyState().canClaim);
    const offer = offerPhase();
    document.getElementById("fOffer").hidden = !offer.active;
    document.getElementById("offerTimer").textContent = fmtCountdown(offer.msLeft);
    document.getElementById("fNoAds").hidden = G.noAds;
  },
  openDaily() {
    const st = dailyState();
    document.getElementById("dailyGrid").innerHTML = DAILY_REWARDS.map((r, i) => {
      const got = i < st.day || (!st.canClaim && i === st.day), today = st.canClaim && i === st.day;
      return '<div class="dday' + (i === 6 ? " d7" : "") + (got ? " got" : "") + (today ? " today" : "") + '"><b>' + t("day", { n: i + 1 }) + "</b>" +
        '<img src="' + rewardIcon(r) + '" alt=""><span>' + (rewardTag(r) || (r.chest ? "" : "+")) + "</span></div>";
    }).join("");
    const btn = document.getElementById("btnClaimDaily");
    btn.disabled = !st.canClaim;
    btn.textContent = st.canClaim ? t("claim") : t("claimed");
    document.getElementById("dailyNote").textContent = st.canClaim ? "" : t("dailyBack", { n: (st.day + 1) % 7 + 1 });
    this.open("daily");
  },
  openMissions() {
    const list = todaysMissions();
    document.getElementById("missionList").innerHTML = list.map((m) => {
      const n = Math.min(G.missions.prog[m.id] || 0, m.n), claimed = G.missions.claimed[m.id];
      const btn = claimed ? '<button class="pill blue sm mgo" disabled>✓</button>'
        : n >= m.n ? '<button class="pill green sm mgo" data-claim="' + m.id + '">' + t("claim") + "</button>"
        : '<span class="chip mgo"><img src="img/icons/coin.webp" alt="">' + m.coins + "</span>";
      return '<div class="mrow"><span class="mt">' + t("m_" + m.id, { n: m.n }) + " (" + n + "/" + m.n + ")</span>" + btn +
        '<span class="mbar"><i style="width:' + (n / m.n) * 100 + '%"></i></span></div>';
    }).join("");
    const all = list.every((m) => G.missions.claimed[m.id]);
    document.getElementById("missionBonus").innerHTML = G.missions.bonus ? ""
      : '<button class="pill ' + (all ? "green" : "blue") + ' md" id="btnMissionBonus"' + (all ? "" : " disabled") + ">" +
        '<img src="img/icons/gift.webp" alt="" style="width:7cqw;height:7cqw">' + (all ? t("claim") : t("bonusChest")) + "</button>";
    document.getElementById("missionTimer").textContent = t("resetsIn", { t: fmtCountdown(msToMidnight()) });
    document.querySelectorAll("[data-claim]").forEach((b) => b.addEventListener("click", () => {
      const m = claimMission(b.dataset.claim);
      if (m) { sfx("reward"); flyReward({ coins: m.coins }, b); this.toast("+" + m.coins + " " + t("coins").toLowerCase()); this.refreshFloats(); this.openMissions(); }
    }));
    const bonus = document.getElementById("btnMissionBonus");
    if (bonus) bonus.addEventListener("click", () => {
      const r = claimMissionBonus();
      if (r) { sfx("chest"); flyReward(r, bonus); this.toast(t("reward") + ": " + rewardText(r)); this.refreshFloats(); this.openMissions(); }
    });
    if (this.popup !== "missions") this.open("missions");
  },
  openOffer() {
    const offer = offerPhase();
    document.getElementById("offerContents").innerHTML = rewardChips({ coins: 2000, pu: { hint: 3, bomb: 3, powerbank: 2, freeze: 2 } });
    document.getElementById("offerPopTimer").textContent = t("offerEnds", { t: fmtCountdown(offer.msLeft) });
    document.getElementById("offerBuy").innerHTML = "<s>$9.99</s> " + Billing.price("special_offer");
    this.open("offer");
  },
  openNoAds() {
    document.getElementById("noAdsContents").innerHTML = '<span class="chip"><img src="img/meta/noads.webp" alt="">' + t("noAdsItem") + "</span>" +
      rewardChips({ coins: 1000, pu: { hint: 2, bomb: 2, powerbank: 2, freeze: 2 } });
    const b = document.getElementById("noAdsBuy");
    const have = Billing.owned("noads_bundle");
    b.disabled = have;
    b.textContent = have ? t("owned2") : Billing.price("noads_bundle");
    this.open("noads");
  },

  /* All levels as a map: one illustrated section per world, levels on a snake path (3 per row). */
  buildLevels() {
    const map = document.getElementById("levelGrid");
    const cur = currentLevel();
    const ROW = 25, TOP = 34, X = [22, 50, 78];   // cqw: row height, room for the banner, column centres
    let html = "";
    for (let w = 0; w < WORLDS.length; w++) {
      const first = w * WORLD_SIZE, count = Math.min(WORLD_SIZE, LEVELS.length - first);
      const rows = Math.ceil(count / 3), height = TOP + rows * ROW + 6;
      const pos = (j) => { const r = Math.floor(j / 3), c = j % 3; return { x: X[r % 2 ? 2 - c : c], y: TOP + r * ROW + ROW / 2 }; };
      let inner = '<div class="world-banner"><small>' + t("world", { n: w + 1 }) + "</small><b>" + WORLDS[w] + "</b></div>";
      for (let j = 0; j + 1 < count; j++) {           // dotted path to the next level
        const p = pos(j), q = pos(j + 1), lit = isUnlocked(first + j + 1);
        for (const f of [0.3, 0.5, 0.7]) inner += '<i class="mdot' + (lit ? "" : " off") + '" style="left:' + (p.x + (q.x - p.x) * f) + "cqw;top:" + (p.y + (q.y - p.y) * f) + 'cqw"></i>';
      }
      for (let j = 0; j < count; j++) {
        const i = first + j, L = LEVELS[i], p = pos(j), stars = G.stars[i] || 0, open = isUnlocked(i);
        const cls = (stars ? "done" : open ? "current" : "locked") + (L.hard ? " hard" : "");
        let body = open ? '<span class="num">' + (i + 1) + "</span>" : '<svg viewBox="0 0 24 24"><use href="#i-lock"/></svg>';
        if (stars) body += '<span class="mstars">' + [1, 2, 3].map((k) => '<img src="img/icons/star.webp" class="' + (k <= stars ? "" : "off") + '" alt="">').join("") + "</span>";
        if (i === cur && !stars) body += '<img class="pin" src="img/board/phone-full.webp" alt="">';
        if (L.hard && !stars) body += '<span class="hard-tag">' + t("hard") + "</span>";
        inner += '<button class="mnode ' + cls + '" data-level="' + i + '" style="left:' + p.x + "cqw;top:" + p.y + 'cqw">' + body + "</button>";
      }
      const locked = !isUnlocked(first);
      html += '<section class="world' + (locked ? " locked-world" : "") + '" style="height:' + height + "cqw;background-image:url(img/worlds/world-" + ((w % 5) + 1) + '.webp)">' + inner + "</section>";
    }
    map.innerHTML = html;
    map.querySelectorAll("[data-level]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.level;
      if (isUnlocked(i)) startLevel(i); else this.toast(t("level", { n: cur + 1 }));
    }));
    const node = map.querySelector('[data-level="' + cur + '"]');
    if (node) requestAnimationFrame(() => node.scrollIntoView({ block: "center" }));
  },

  /* ── end of level ── */
  showWin(reward, battery) {
    const stars = document.querySelectorAll("#winStars img");
    stars.forEach((s, i) => {
      s.classList.remove("pop");
      s.classList.toggle("off", i >= reward.stars);
      if (i < reward.stars) setTimeout(() => { s.classList.add("pop"); sfx("star", 1 + i * 0.12); }, 350 + i * 260);
    });
    document.getElementById("winBattery").textContent = t("batteryLeft", { n: battery });
    document.getElementById("winRewards").innerHTML =
      '<span class="reward-chip"><img src="img/icons/coin.webp" alt="">+' + reward.coins + "</span>" +
      '<span class="reward-chip xp">+' + reward.xp + " " + t("xp") + "</span>" +
      (reward.event && reward.event.gained ? '<span class="reward-chip"><img src="img/meta/token.webp" alt="">+' + reward.event.gained + "</span>" : "");
    this.refreshCounters();
    this.open("win");
    confetti();
    setTimeout(() => sfx("coins"), 1300);
  },

  showLose() {
    const cost = document.getElementById("keepCost");
    cost.innerHTML = G.pu.powerbank > 0
      ? '<img src="img/pu/powerbank.webp" alt="">1'
      : '<img src="img/icons/coin.webp" alt="">' + KEEP_CHARGING_PRICE;
    document.getElementById("loseTip").textContent = Play.idx < 10 ? t("loseTip") : "";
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
      sfx("purchase");
    };
    this.open("buy");
  },

  /* ── settings and profile ── */
  openSettings() {
    document.getElementById("setMusic").checked = soundSettings.bgm;
    document.getElementById("setSound").checked = soundSettings.sfx;
    document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.lang === G.lang));
    document.getElementById("versionLine").textContent = t("version", { v: APP_VERSION });
    document.getElementById("btnPrivacy").hidden = !Ads.privacyRequired;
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
    const country = document.getElementById("countrySelect");   // flag + name for every country (countries.js)
    country.innerHTML = countryOptionsHtml();
    country.value = myCountry();
    if (!country.value) country.value = "UN";
    document.getElementById("btnSaveProfile").onclick = () => {
      G.profile.avatar = pick;
      G.profile.name = input.value.trim().slice(0, 14) || "Player";
      if (isCountry(country.value)) G.profile.country = country.value;
      save();
      this.close();
      if (this.current === "home") this.refreshHome();
      if (this.current === "ranks") Ranks.render();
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
    on("btnWinHome", async () => { this.close(); await maybeInterstitial(); this.show("home"); });
    on("btnWinNext", async () => {
      this.close(); await maybeInterstitial();
      if (Play.idx + 1 >= LEVELS.length || startLevel(Play.idx + 1) === false) this.show("home");
    });
    on("btnKeepCharging", () => { if (keepCharging()) this.close(); });
    on("btnKeepAd", async () => { if (await showRewarded() && keepCharging(true)) { this.close(); sfx("charge"); } });
    on("btnLifeAd", async () => {
      if (!(await showRewarded())) return;
      G.lives = Math.min(MAX_LIVES, G.lives + 1); if (G.lives >= MAX_LIVES) G.lifeAt = 0; save();
      this.close(); this.refreshCounters(); sfx("heart");
    });
    on("btnPrivacy", () => showPrivacyOptions());
    on("btnPolicy", () => { window.location.href = PRIVACY_URL; });   // Capacitor hands outside links to the phone's browser
    on("btnIntroNext", () => Intro.next());
    on("btnIntroSkip", () => Intro.finish());
    on("btnLoseRetry", () => { this.close(); loseLife(); if (!startLevel(Play.idx)) this.show("home"); });
    on("btnLoseHome", () => { this.close(); loseLife(); this.show("home"); });
    on("btnRefill", () => {
      if (!spend(REFILL_PRICE)) { this.toast(t("notEnough")); return; }
      G.lives = MAX_LIVES; G.lifeAt = 0; save();
      this.close(); this.refreshCounters(); sfx("purchase");
    });
    on("btnProfile", () => this.openProfile());
    on("eventBar", () => this.openEvent());
    on("fMissions", () => this.openMissions());
    on("fDaily", () => this.openDaily());
    on("fOffer", () => this.openOffer());
    on("fNoAds", () => this.openNoAds());
    on("btnClaimDaily", () => {
      const r = claimDaily();
      if (!r) return;
      sfx(r.chest ? "chest" : "reward");
      flyReward(r, document.getElementById("btnClaimDaily"));
      this.toast(t("reward") + ": " + rewardText(r));
      this.refreshFloats(); this.openDaily();
    });
    document.querySelectorAll("#pop-offer [data-product], #pop-noads [data-product]").forEach((b) => b.addEventListener("click", () => Billing.buy(b.dataset.product)));
    on("setMusic", (e) => { soundSettings.bgm = e.target.checked; save(); soundSettings.bgm ? startMusic() : stopBgm(0.3); });
    on("setSound", (e) => { soundSettings.sfx = e.target.checked; save(); });
    document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => this.setLang(b.dataset.lang)));
    document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => this.close()));
    document.querySelectorAll("[data-back]").forEach((b) => b.addEventListener("click", () => this.show("home")));
    document.querySelectorAll(".nav-tab").forEach((b) => b.addEventListener("click", () => this.show(b.dataset.tab)));
    document.getElementById("scrim").addEventListener("click", () => {
      if (["settings", "profile", "buy", "info", "nolives", "event", "daily", "missions", "offer", "noads"].includes(this.popup)) this.close();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.current === "game" && !Play.paused && !Play.won && !Play.over) { pauseGame(true); this.open("pause"); }
    });
    document.addEventListener("click", (e) => { if (e.target.closest("button, .pill-counter[id], [data-open-shop]")) sfx("tap"); }, true);
    setInterval(() => {
      if (NAV_SCREENS.includes(this.current) || this.current === "levels") this.refreshCounters();
      if (this.current === "home") { const v = eventView(true); document.getElementById("evTimer").textContent = v.phase.active ? fmtCountdown(v.phase.msLeft) : t("nextEvent", { t: fmtCountdown(v.phase.msLeft) }); this.refreshFloats(); }
    }, 1000);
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

/* ── fly-in: reward icons travel from where they were won to the counter they add to ── */
function flyIcons(src, from, toEl, n, onEach, done) {
  const app = document.getElementById("app"), a = app.getBoundingClientRect(), to = toEl.getBoundingClientRect();
  const start = from instanceof Element ? (() => { const r = from.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })() : from;
  const tx = to.left + to.width / 2 - a.left, ty = to.top + to.height / 2 - a.top;
  if (n <= 0) { if (done) done(); return; }
  for (let i = 0; i < n; i++) {
    const im = document.createElement("img");
    im.src = src; im.className = "fly"; im.alt = "";
    const sx = start.x - a.left + (Math.random() - 0.5) * a.width * 0.16, sy = start.y - a.top + (Math.random() - 0.5) * a.width * 0.12;
    im.style.left = sx + "px"; im.style.top = sy + "px";
    app.appendChild(im);
    setTimeout(() => { im.classList.add("go"); im.style.transform = "translate(" + (tx - sx) + "px," + (ty - sy) + "px) scale(.55)"; }, 40 + i * 80);
    setTimeout(() => { im.remove(); if (onEach) onEach(i); if (i === n - 1 && done) done(); }, 40 + i * 80 + 680);
  }
}

/* A reward granted on Home: coins fly to the coin counter, lives to the hearts, power-ups to the Shop tab. */
function flyReward(r, fromEl) {
  const coins = document.getElementById("coinsPill"), lives = document.getElementById("livesPill");
  const shop = document.querySelector('.nav-tab[data-tab="shop"]') || coins;
  const done = () => UI.refreshCounters();
  if (r.coins || r.chest) flyIcons("img/icons/coin.webp", fromEl, coins, r.chest ? 10 : 6, (i) => { if (i % 2 === 0) sfx("coin"); }, done);
  if (r.lives) flyIcons("img/icons/heart.webp", fromEl, lives, 3, null, done);
  for (const k in r.pu || {}) flyIcons("img/pu/" + k + ".webp", fromEl, shop, Math.min(3, r.pu[k]), null, done);
  if (!r.coins && !r.chest && !r.lives && !Object.keys(r.pu || {}).length) done();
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

/* Reward items as small icon chips (event track, offers). */
function rewardChips(r) {
  let h = "";
  if (r.coins) h += '<span class="chip"><img src="img/icons/coin.webp" alt="">' + r.coins + "</span>";
  for (const k in r.pu || {}) h += '<span class="chip"><img src="img/pu/' + k + '.webp" alt="">x' + r.pu[k] + "</span>";
  if (r.lives) h += '<span class="chip"><img src="img/icons/heart.webp" alt="">' + t("fullLives") + "</span>";
  return h;
}
