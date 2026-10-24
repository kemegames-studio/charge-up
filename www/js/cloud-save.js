/* Cloud save and leaderboard: Firebase anonymous auth + Firestore. The game is fully playable offline;
   localStorage (state.js) is the source of truth and the cloud copy wins only when it is newer. */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCbbZ1xntVWgD_61-pFZ4iIt2HnLCDtHCs",
  authDomain: "charge-up-61258.firebaseapp.com",
  projectId: "charge-up-61258",
  storageBucket: "charge-up-61258.firebasestorage.app",
  messagingSenderId: "1048134678058",
  appId: "1:1048134678058:web:d8ea2e6d120a7bf795b553",
};

const Cloud = { db: null, uid: null, ready: false, timer: 0 };

function initCloud() {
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

function cloudSaveNow() {
  if (!Cloud.ready) return;
  Cloud.db.collection("players").doc(Cloud.uid).set(snapshot())
    .catch((err) => console.warn("Cloud save failed:", err.message));
  /* One shared document holds every player's entry. A merge write touches only this player's key and creates
     the document if it is missing, so a failed or racing write can never replace the whole board. */
  const entry = {
    name: G.profile.name, avatar: G.profile.avatar, xp: G.xp, stars: totalStars(),
    playerLevel: playerLevel(), updatedAt: Date.now(),
  };
  Cloud.db.collection("meta").doc("leaderboard").set({ players: { [Cloud.uid]: entry } }, { merge: true })
    .catch((err) => console.warn("Leaderboard sync failed:", err.message));
}

/* callback(rows sorted by XP, myUid, online). Rows: {uid, name, avatar, xp, playerLevel}. */
function fetchLeaderboard(callback) {
  const me = { uid: Cloud.uid || "me", name: G.profile.name, avatar: G.profile.avatar, xp: G.xp, playerLevel: playerLevel() };
  if (!Cloud.ready) { callback([me], me.uid, false); return; }
  Cloud.db.collection("meta").doc("leaderboard").get().then((doc) => {
    const players = (doc.exists && doc.data().players) || {};
    const rows = Object.keys(players).map((uid) => {
      const p = players[uid] || {};
      return { uid, name: String(p.name || "Player").slice(0, 14), avatar: p.avatar, xp: num(p.xp, 0), playerLevel: num(p.playerLevel, 1) };
    });
    const mine = rows.find((r) => r.uid === Cloud.uid);
    if (mine) Object.assign(mine, me); else rows.push(me);
    rows.sort((a, b) => b.xp - a.xp);
    callback(rows, Cloud.uid, true);
  }).catch(() => callback([me], me.uid, false));
}
