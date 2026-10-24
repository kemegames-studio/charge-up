/* CHARGE RUSH: the timed event shown as a progress bar on Home. Port of Marble Sort's Star Rush
   (src/star-event.js), itself a port of Save the Cat's Honey Hunt schedule.

   Schedule, in the device's local time: 3 days of event from local 00:00 of the anchor date, then 1 rest day,
   repeating forever. Every level win during an event adds its stars (1-3) to the event; milestone targets are
   cumulative stars and each reward is granted the moment it is reached (closing the app never loses one).
   Home only replays the gain (shownStars -> stars). After the 10 fixed milestones (the 10th is the chest) a new
   goal comes every 36 stars with a rotating reward. Save field: G.event = { id, stars, claimed, shownStars, shownClaimed }. */
const EVENT_NAME = "CHARGE RUSH";
const EVENT_SCHEDULE = { anchor: { year: 2026, month: 10, day: 12 }, eventDays: 3, restDays: 1 };
const DAY_MS = 24 * 3600 * 1000;

const EVENT_MILESTONES = [
  [6, { coins: 100 }],
  [15, { pu: { hint: 2 } }],
  [27, { coins: 250 }],
  [42, { pu: { bomb: 2 } }],
  [60, { lives: MAX_LIVES }],
  [81, { coins: 200, pu: { powerbank: 1 } }],
  [105, { coins: 500 }],
  [132, { pu: { hint: 1, bomb: 1, freeze: 1 } }],
  [162, { coins: 300, pu: { powerbank: 2 } }],
  [195, { coins: 1000, pu: { hint: 1, powerbank: 1, freeze: 1, bomb: 1 }, chest: true }],
];
const ENDLESS_STEP = 36;
const ENDLESS_REWARDS = [{ coins: 300 }, { pu: { hint: 1, bomb: 1 } }, { coins: 400 }, { pu: { powerbank: 1 } }, { lives: MAX_LIVES }];

const dayNumber = (y, m0, d) => Math.round(Date.UTC(y, m0, d) / DAY_MS);
const anchorDay = (days) => new Date(EVENT_SCHEDULE.anchor.year, EVENT_SCHEDULE.anchor.month - 1, EVENT_SCHEDULE.anchor.day + days);
const dayKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

/* The event running now, or on a rest day the next one: { active, id, start, end, msLeft }. */
function eventPhase(now = Date.now()) {
  const { anchor, eventDays, restDays } = EVENT_SCHEDULE;
  const len = eventDays + restDays;
  const d = new Date(now);
  const day = dayNumber(d.getFullYear(), d.getMonth(), d.getDate()) - dayNumber(anchor.year, anchor.month - 1, anchor.day);
  let cycle = Math.floor(day / len);
  const active = day - cycle * len < eventDays;
  if (!active) cycle += 1;
  const start = anchorDay(cycle * len), end = anchorDay(cycle * len + eventDays);
  return { active, id: dayKey(start), start, end, msLeft: Math.max(0, (active ? end : start).getTime() - now) };
}

/* Milestone i (0-based): { index, target, reward }. Endless past the fixed list. */
function milestone(i) {
  if (i < EVENT_MILESTONES.length) return { index: i, target: EVENT_MILESTONES[i][0], reward: EVENT_MILESTONES[i][1] };
  const extra = i - (EVENT_MILESTONES.length - 1);
  return { index: i, target: EVENT_MILESTONES[EVENT_MILESTONES.length - 1][0] + extra * ENDLESS_STEP,
    reward: ENDLESS_REWARDS[(extra - 1) % ENDLESS_REWARDS.length] };
}

function reachedCount(stars) {
  const last = EVENT_MILESTONES[EVENT_MILESTONES.length - 1][0];
  if (stars >= last) return EVENT_MILESTONES.length + Math.floor((stars - last) / ENDLESS_STEP);
  return EVENT_MILESTONES.findIndex(([t]) => stars < t);
}

/* The save's record for event `id` (all zero when it belongs to an older event). */
function eventRecord(id) {
  const e = G.event;
  if (!e || e.id !== id) return { id, stars: 0, claimed: 0, shownStars: 0, shownClaimed: 0 };
  return e;
}

function grantReward(reward) {
  if (reward.coins) G.coins += reward.coins;
  for (const k in reward.pu || {}) G.pu[k] = (G.pu[k] || 0) + reward.pu[k];
  if (reward.lives) { G.lives = Math.min(MAX_LIVES, G.lives + reward.lives); if (G.lives >= MAX_LIVES) G.lifeAt = 0; }
}

/* A level win: adds its stars and grants every milestone reached. Returns { gained, granted: [milestones] }. */
function addEventStars(stars) {
  const phase = eventPhase();
  if (!phase.active || stars <= 0) return { gained: 0, granted: [] };
  const rec = eventRecord(phase.id);
  const total = rec.stars + stars;
  const reached = reachedCount(total);
  const granted = [];
  for (let i = rec.claimed; i < reached; i++) { const m = milestone(i); grantReward(m.reward); granted.push(m); }
  G.event = { id: phase.id, stars: total, claimed: Math.max(rec.claimed, reached), shownStars: rec.shownStars, shownClaimed: rec.shownClaimed };
  save();
  return { gained: stars, granted };
}

/* Bar state from the stars Home has already shown (shown = true) or the real total. */
function eventView(shown) {
  const phase = eventPhase();
  const rec = eventRecord(phase.id);
  const stars = shown ? rec.shownStars : rec.stars;
  const claimed = shown ? rec.shownClaimed : rec.claimed;
  const current = milestone(claimed);
  const prev = claimed ? milestone(claimed - 1).target : 0;
  return { phase, stars, claimed, current, prev, pct: Math.max(0, Math.min(100, ((stars - prev) / (current.target - prev)) * 100)) };
}

function markEventShown() {
  const phase = eventPhase();
  if (!phase.active || !G.event || G.event.id !== phase.id) return;
  G.event.shownStars = G.event.stars;
  G.event.shownClaimed = G.event.claimed;
  save();
}

function fmtCountdown(ms) {
  const s = Math.ceil(Math.max(0, ms) / 1000);
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  if (d > 0) return d + "d " + h + "h";
  if (h > 0) return h + "h " + m + "m";
  return m + "m " + String(s % 60).padStart(2, "0") + "s";
}

/* Short reward art + label for bars, rows and toasts. */
function rewardIcon(r) {
  if (r.chest) return "img/shop/coins-6.webp";
  if (r.lives) return "img/icons/heart.webp";
  const kinds = Object.keys(r.pu || {});
  if (kinds.length === 1 && !r.coins) return "img/pu/" + kinds[0] + ".webp";
  if (r.coins && !kinds.length) return "img/icons/coin.webp";
  return "img/icons/gift.webp";
}
function rewardTag(r) {
  if (r.chest) return "";
  if (r.lives) return "FULL";
  const kinds = Object.keys(r.pu || {});
  if (kinds.length === 1 && !r.coins) return "x" + r.pu[kinds[0]];
  if (r.coins && !kinds.length) return r.coins >= 1000 ? r.coins / 1000 + "K" : String(r.coins);
  return "";
}
function rewardText(r) {
  const parts = [];
  if (r.coins) parts.push(r.coins + " " + t("coins").toLowerCase());
  for (const k in r.pu || {}) parts.push(r.pu[k] + " " + t("pu_" + k));
  if (r.lives) parts.push(t("fullLives"));
  return parts.join(" + ");
}
