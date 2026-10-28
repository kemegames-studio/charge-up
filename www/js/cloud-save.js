/* Cloud save and leaderboard: Firebase anonymous auth + Firestore. The game is fully playable offline;
   localStorage (state.js) is the source of truth and the cloud copy wins only when it is newer.
   Firestore (rules and indexes live in firestore.rules / firestore.indexes.json at the repo root):
     players/{uid}      the full save copy, readable and writable by its owner only
     leaderboard/{uid}  one public entry per player: {name, avatar, country, xp, stars, playerLevel, updatedAt}
     meta/leaderboard   the old shared board (read only), shown until the new collection has other players */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCbbZ1xntVWgD_61-pFZ4iIt2HnLCDtHCs",
  authDomain: "charge-up-61258.firebaseapp.com",
  projectId: "charge-up-61258",
  storageBucket: "charge-up-61258.firebasestorage.app",
  messagingSenderId: "1048134678058",
  appId: "1:1048134678058:web:d8ea2e6d120a7bf795b553",
};

const LB_LIMIT = 50;              // rows per board
const LB_CACHE_MS = 60 * 1000;    // switching tabs within a minute reuses the last answer

const Cloud = { db: null, uid: null, ready: false, timer: 0, lastEntry: "", cache: {} };

function initCloud() {
  ensureCountry();                               // first run: guess the country (countries.js) before anything is saved
  if (typeof firebase === "undefined") return;   // offline launch: the SDK did not load
  if (location.port) return;                     // dev server: keep test sessions off the live leaderboard
  try {
    firebase.initializeApp(FIREBASE_CONFIG);
    firebase.auth().signInAnonymously().then((res) => {
      Cloud.uid = res.user.uid;
      Cloud.db = firebase.firestore();
      Cloud.ready = true;
      return Cloud.db.collection("players").doc(Cloud.uid).get();
    }).then((doc) => {
      if (!doc) return;
      const remote = doc.exists ? doc.data() : null;
      if (remote && num(remote.savedAt, 0) > G.savedAt) {
        applySaved(remote);
        save();
        UI.refreshCounters();
        if (UI.current === "home") UI.refreshHome();
      } else {
        cloudSaveNow();
      }
    }).catch((err) => console.warn("Cloud save unavailable:", err && err.message));
  } catch (e) {
    console.warn("Firebase init failed:", e.message);
  }
}

/* Debounced: many saves in a row become one write. */
function cloudSaveSoon() {
  if (!Cloud.ready) return;
  clearTimeout(Cloud.timer);
  Cloud.timer = setTimeout(cloudSaveNow, 2000);
}

/* The public entry. It must pass the leaderboard rules: name 1-14 characters (cut without splitting an emoji),
   avatar up to 4, a 2-letter country, whole numbers. */
function leaderboardEntry() {
  const name = Array.from(String(G.profile.name || ""))
    .filter((c) => c.length === 2 || !/[\u0000-\u001f\ud800-\udfff]/.test(c))
    .slice(0, 14).join("").trim();
  return {
    name: name || "Player",
    avatar: String(G.profile.avatar || "a1").slice(0, 4),
    country: myCountry(),
    xp: Math.max(0, Math.floor(num(G.xp, 0))),
    stars: Math.max(0, Math.floor(totalStars())),
    playerLevel: playerLevel(),
    updatedAt: Date.now(),
  };
}

function cloudSaveNow() {
  if (!Cloud.ready) return;
  Cloud.db.collection("players").doc(Cloud.uid).set(snapshot())
    .catch((err) => console.warn("Cloud save failed:", err.message));
  const entry = leaderboardEntry();
  const key = JSON.stringify({ ...entry, updatedAt: 0 });
  if (key === Cloud.lastEntry) return;           // nothing on the board changed since the last write
  Cloud.db.collection("leaderboard").doc(Cloud.uid).set(entry)
    .then(() => { Cloud.lastEntry = key; })
    .catch((err) => console.warn("Leaderboard sync failed:", err.message));
}

function leaderboardRow(uid, p) {
  p = p || {};
  const cc = String(p.country || "").toUpperCase();
  return {
    uid, name: String(p.name || "Player").slice(0, 14), avatar: p.avatar, country: isCountry(cc) ? cc : "UN",
    xp: Math.max(0, num(p.xp, 0)), playerLevel: num(p.playerLevel, 1),
  };
}

/* The old single-document board (2.0 and earlier), used only while the new collection has nobody else. */
function legacyLeaderboard() {
  return Cloud.db.collection("meta").doc("leaderboard").get().then((doc) => {
    const players = (doc.exists && doc.data().players) || {};
    return Object.keys(players).map((uid) => leaderboardRow(uid, players[uid]));
  }).catch(() => []);
}

/* callback(rows, myUid, online, info) for scope "world" or "country" (the player's country).
   rows: [{uid, name, avatar, country, xp, playerLevel}], best first, at most LB_LIMIT. The player's own row always
   shows the local values. info = {scope, country, pinned}: pinned is the player's row when they fall outside the
   top LB_LIMIT (the compat SDK 9.23 has no count(), so there is no exact rank to show). */
function fetchLeaderboard(scope, callback, fresh) {
  if (typeof scope === "function") { fresh = callback; callback = scope; scope = "world"; }
  const country = myCountry();
  const info = { scope, country, pinned: null };
  const me = { uid: Cloud.uid || "me", name: G.profile.name, avatar: G.profile.avatar, country, xp: G.xp, playerLevel: playerLevel() };
  if (!Cloud.ready) { callback([me], me.uid, false, info); return; }

  const finish = (raw, online) => {
    let rows = raw.filter((r) => r.uid !== me.uid);
    rows.push(me);
    rows.sort((a, b) => b.xp - a.xp);
    if (rows.length > LB_LIMIT) {
      if (rows.indexOf(me) >= LB_LIMIT) info.pinned = me;   // below the page: "YOU" is pinned under the list
      rows = rows.filter((r) => r !== info.pinned).slice(0, LB_LIMIT);
    }
    callback(rows, me.uid, online, info);
  };

  const key = scope === "country" ? "country:" + country : "world";
  const hit = Cloud.cache[key];
  if (!fresh && hit && Date.now() - hit.at < LB_CACHE_MS) { finish(hit.rows, true); return; }

  let q = Cloud.db.collection("leaderboard");
  if (scope === "country") q = q.where("country", "==", country);
  q.orderBy("xp", "desc").limit(LB_LIMIT).get().then((snap) => {
    const rows = snap.docs.map((d) => leaderboardRow(d.id, d.data()));
    const res = { rows, online: !snap.metadata.fromCache };
    if (scope === "world" && !rows.some((r) => r.uid !== Cloud.uid)) {
      return legacyLeaderboard().then((old) => {
        res.rows = rows.concat(old.filter((o) => !rows.some((r) => r.uid === o.uid)));
        return res;
      });
    }
    return res;
  }).then((res) => {
    if (res.online) Cloud.cache[key] = { at: Date.now(), rows: res.rows };
    finish(res.rows, res.online);
  }, (err) => {
    console.warn("Leaderboard unavailable:", err && err.message);
    callback([me], me.uid, false, info);
  });
}
