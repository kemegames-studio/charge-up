/* Home meta features behind the floating buttons: the 7-day daily reward streak, three daily missions with a bonus,
   and the limited-time offer schedule. Days are local calendar days (dayKey from event.js).
   Save fields: G.daily = { last: "YYYY-MM-DD", streak }, G.missions = { day, prog: {id: n}, claimed: {id: true}, bonus }. */
const DAILY_REWARDS = [
  { coins: 50 }, { pu: { hint: 1 } }, { coins: 100 }, { pu: { bomb: 1 } }, { coins: 150 },
  { pu: { powerbank: 1, freeze: 1 } }, { coins: 300, pu: { hint: 1, powerbank: 1, freeze: 1, bomb: 1 }, chest: true },
];
const MISSION_POOL = [
  { id: "win", n: 3, coins: 60 },        // win 3 levels
  { id: "stars", n: 6, coins: 60 },      // earn 6 stars
  { id: "cables", n: 20, coins: 50 },    // connect 20 cables
  { id: "powerup", n: 2, coins: 50 },    // use 2 power-ups
  { id: "perfect", n: 2, coins: 80 },    // win 2 levels with 3 stars
  { id: "battery", n: 1, coins: 70 },    // win a level with 60% battery or more
];
const MISSION_BONUS = { coins: 150, pu: { hint: 1, powerbank: 1 } };
const OFFER = { anchor: { year: 2026, month: 10, day: 12 }, onDays: 2, offDays: 1 };   // 2 days on, 1 day off

const todayKey = () => dayKey(new Date());
function yesterdayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }
const msToMidnight = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return d - Date.now(); };

/* ── daily rewards ── */
function dailyState() {
  const d = G.daily || { last: "", streak: 0 };
  if (d.last === todayKey()) return { canClaim: false, day: (d.streak - 1) % 7, streak: d.streak };
  const continued = d.last === yesterdayKey();
  return { canClaim: true, day: continued ? d.streak % 7 : 0, streak: continued ? d.streak : 0 };
}
function claimDaily() {
  const st = dailyState();
  if (!st.canClaim) return null;
  const reward = DAILY_REWARDS[st.day];
  grantReward(reward);
  G.daily = { last: todayKey(), streak: st.day + 1 };
  save();
  return reward;
}

/* ── daily missions: three from the pool, chosen by the date ── */
function todaysMissions() {
  const day = todayKey();
  if (!G.missions || G.missions.day !== day) G.missions = { day, prog: {}, claimed: {}, bonus: false };
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = MISSION_POOL.slice(), picked = [];
  while (picked.length < 3) { picked.push(pool.splice(h % pool.length, 1)[0]); h = (h * 1103515245 + 12345) >>> 0; }
  return picked;
}
function missionProgress(id, amount) {
  const list = todaysMissions();
  if (!list.some((m) => m.id === id)) return;
  G.missions.prog[id] = (G.missions.prog[id] || 0) + amount;
}
function missionDone(m) { return (G.missions.prog[m.id] || 0) >= m.n; }
function claimMission(id) {
  const m = todaysMissions().find((x) => x.id === id);
  if (!m || !missionDone(m) || G.missions.claimed[id]) return null;
  G.missions.claimed[id] = true;
  G.coins += m.coins;
  save();
  return m;
}
function claimMissionBonus() {
  const list = todaysMissions();
  if (G.missions.bonus || !list.every((m) => G.missions.claimed[m.id])) return null;
  G.missions.bonus = true;
  grantReward(MISSION_BONUS);
  save();
  return MISSION_BONUS;
}
function missionsBadge() {
  const list = todaysMissions();
  return list.some((m) => missionDone(m) && !G.missions.claimed[m.id]) ||
    (!G.missions.bonus && list.every((m) => G.missions.claimed[m.id]));
}

/* Called after every level win (see UI.showWin). */
function trackWin(reward, battery, cables) {
  missionProgress("win", 1);
  missionProgress("stars", reward.stars);
  missionProgress("cables", cables);
  if (reward.stars === 3) missionProgress("perfect", 1);
  if (battery >= 60) missionProgress("battery", 1);
  save();
}

/* ── limited-time offer: on for 2 local days, off for 1 ── */
function offerPhase(now = Date.now()) {
  const len = OFFER.onDays + OFFER.offDays;
  const d = new Date(now);
  const day = dayNumber(d.getFullYear(), d.getMonth(), d.getDate()) - dayNumber(OFFER.anchor.year, OFFER.anchor.month - 1, OFFER.anchor.day);
  const cycle = Math.floor(day / len), active = day - cycle * len < OFFER.onDays;
  const end = new Date(OFFER.anchor.year, OFFER.anchor.month - 1, OFFER.anchor.day + cycle * len + OFFER.onDays);
  return { active, msLeft: Math.max(0, end - now) };
}
