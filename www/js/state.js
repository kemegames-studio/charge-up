/* Player state. Saved to localStorage on every change and mirrored to Firestore by cloud-save.js. */
const APP_VERSION = "1.0.0";
const PRIVACY_URL = "https://kemegames.com/legal/plug-and-charge/privacy-policy";   // also the Google Play listing's privacy URL
const SAVE_KEY = "cu2_save";
const MAX_LIVES = 5;
const LIFE_MS = 20 * 60 * 1000;            // one life back every 20 minutes
const REFILL_PRICE = 300;                   // coins to refill all lives
const KEEP_CHARGING_PRICE = 100;            // coins for +25% battery after running out
const TUTORIAL_LEVELS = 2;                  // the first levels teach the rules: their battery drains 3x slower
const PU_TYPES = ["hint", "reset", "powerbank", "freeze", "bomb"];
const PU_UNLOCK = { hint: 1, reset: 1, powerbank: 3, bomb: 4, freeze: 6 };   // level number that unlocks it
const PU_PRICE = { hint: 120, powerbank: 100, freeze: 150, bomb: 100 };      // reset is free

const soundSettings = { sfx: true, bgm: true, volume: 0.08 };  // audio.js reads this object directly

const G = {
  coins: 200,
  lives: MAX_LIVES,
  lifeAt: 0,                 // when the countdown to the next life started (0 = lives full)
  xp: 0,
  stars: {},                 // level index -> best stars (1..3)
  pu: { hint: 3, powerbank: 2, freeze: 2, bomb: 2 },
  lang: "en",
  noAds: false,
  profile: { name: "Player", avatar: "a1", country: "" },   // country: ISO code, "" until detected (countries.js), "UN" unknown
  settings: soundSettings,
  event: null,               // Charge Rush progress (event.js)
  daily: { last: "", streak: 0 },
  missions: null,            // today's mission progress (meta.js)
  seen: {},                  // first-time help already shown (tutorial.js): tutorial, l2, phones, tall, pu-<type>
  savedAt: 0,
};
const LEVEL_SET = 5;         // bump when LEVELS is regenerated: star progress from another set is dropped

/* ── derived values ── */
function totalStars() { return Object.values(G.stars).reduce((a, b) => a + b, 0); }
function playerLevel() { return Math.floor(G.xp / 500) + 1; }
function isUnlocked(i) { return i === 0 || G.stars[i - 1] > 0; }
function currentLevel() {
  for (let i = 0; i < LEVELS.length; i++) if (!G.stars[i]) return i;
  return LEVELS.length - 1;
}
function starsFor(battery) { return battery >= 50 ? 3 : battery >= 25 ? 2 : 1; }

/* ── lives ── */
function tickLives() {
  if (G.lives >= MAX_LIVES) { G.lives = MAX_LIVES; G.lifeAt = 0; return; }
  if (!G.lifeAt) G.lifeAt = Date.now();
  const gained = Math.floor((Date.now() - G.lifeAt) / LIFE_MS);
  if (gained > 0) {
    G.lives = Math.min(MAX_LIVES, G.lives + gained);
    G.lifeAt = G.lives >= MAX_LIVES ? 0 : G.lifeAt + gained * LIFE_MS;
    save();
  }
}
function loseLife() {
  sfx("heart");
  if (G.lives >= MAX_LIVES) G.lifeAt = Date.now();
  G.lives = Math.max(0, G.lives - 1);
  save();
}
function nextLifeMs() { return G.lives >= MAX_LIVES ? 0 : Math.max(0, G.lifeAt + LIFE_MS - Date.now()); }
function fmtTime(ms) {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

/* ── coins ── */
function spend(n) {
  if (G.coins < n) return false;
  G.coins -= n; save(); return true;
}
function earn(n) { G.coins += n; save(); }

/* ── level rewards: first clear pays most; replays pay for extra stars ── */
function awardLevel(i, battery) {
  const stars = starsFor(battery);
  const prev = G.stars[i] || 0;
  const first = prev === 0;
  const coins = first ? 20 + stars * 10 : 5 + Math.max(0, stars - prev) * 10;
  const xp = first ? (i < 3 ? 50 : i < 8 ? 100 : 150) : 50;
  if (stars > prev) G.stars[i] = stars;
  G.coins += coins; G.xp += xp;
  save();
  return { stars, coins, xp, first };
}

/* ── persistence ── */
function snapshot() {
  return {
    v: 2, coins: G.coins, lives: G.lives, lifeAt: G.lifeAt, xp: G.xp, stars: G.stars, pu: G.pu,
    lang: G.lang, noAds: G.noAds, profile: G.profile, event: G.event, daily: G.daily, missions: G.missions, seen: G.seen, lvset: LEVEL_SET,
    settings: { sfx: soundSettings.sfx, bgm: soundSettings.bgm, volume: soundSettings.volume },
    savedAt: Date.now(),
  };
}

function save() {
  G.savedAt = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) { /* storage full or blocked */ }
  if (typeof cloudSaveSoon === "function") cloudSaveSoon();
}

const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);

/* Merge a saved object (local, cloud or the old v1 format) into G. */
function applySaved(d) {
  if (!d || typeof d !== "object") return;
  if (d.v !== 2) d = migrateV1(d);
  G.coins = Math.max(0, num(d.coins, G.coins));
  G.lives = Math.min(MAX_LIVES, Math.max(0, num(d.lives, G.lives)));
  G.lifeAt = num(d.lifeAt, 0);
  G.xp = Math.max(0, num(d.xp, G.xp));
  if (d.stars && typeof d.stars === "object") {
    G.stars = {};
    for (const k in d.stars) { const s = num(d.stars[k], 0); if (s > 0) G.stars[k] = Math.min(3, s); }
  }
  if (d.lvset !== LEVEL_SET) G.stars = {};   // a different level set: start the new levels from 1
  if (d.pu) for (const k in G.pu) G.pu[k] = Math.max(0, num(d.pu[k], G.pu[k]));
  if (d.event && typeof d.event.id === "string") G.event = d.event;
  if (d.daily && typeof d.daily.last === "string") G.daily = { last: d.daily.last, streak: num(d.daily.streak, 0) };
  if (d.missions && typeof d.missions.day === "string") G.missions = d.missions;
  if (d.seen && typeof d.seen === "object") G.seen = { ...G.seen, ...d.seen };
  if (d.lang === "en" || d.lang === "ar") G.lang = d.lang;
  G.noAds = !!d.noAds;
  if (d.profile) {
    G.profile.name = String(d.profile.name || "Player").slice(0, 14);
    const av = String(d.profile.avatar || "");
    G.profile.avatar = /^(a[1-8]|s[1-4])$/.test(av) ? av : "a1";   // "default" and 1.x emoji avatars become a1
    const cc = String(d.profile.country || "").toUpperCase();
    if (/^[A-Z]{2}$/.test(cc)) G.profile.country = cc;                 // older saves have none: keep the detected one
  }
  if (d.settings) {
    soundSettings.sfx = d.settings.sfx !== false;
    soundSettings.bgm = d.settings.bgm !== false;
    soundSettings.volume = num(d.settings.volume, soundSettings.volume);
  }
  G.savedAt = num(d.savedAt, 0);
}

/* The 1.x save ("cu_save"): completedLevels list, flat sound and profile fields. */
function migrateV1(o) {
  const stars = {};
  (o.completedLevels || []).forEach((i) => { stars[i] = 3; });
  return {
    v: 2, coins: o.coins, lives: o.lives, xp: o.xp, stars, lang: o.lang,
    profile: { name: o.profileName, avatar: o.profileAvatar },
    settings: { sfx: o.soundSfx, bgm: o.soundBgm, volume: o.soundVol },
    savedAt: o.savedAt,
  };
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem("cu_save");
    if (raw) applySaved(JSON.parse(raw));
  } catch (e) { /* corrupt or blocked storage: start fresh */ }
  tickLives();
}
