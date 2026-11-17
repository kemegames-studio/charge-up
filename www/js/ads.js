/* Ads: Google AdMob through @capacitor-community/admob (Android builds only), with Google UMP consent first.
   Rewarded ads pay out only when the SDK reports the reward as earned. One rewarded ad is kept loaded in the
   background (retry 30 s doubling to 10 min); if none loads, a rewarded interstitial is the fallback (unit ''
   = off). Interstitials show between levels, every INTERSTITIAL_EVERY level ends, never for No Ads owners and
   never right after a rewarded ad. A loaded ad older than AD_MAX_AGE_MS counts as expired and is reloaded.
   In the browser (dev server) no ads exist: showRewarded() resolves false and maybeInterstitial() does nothing.

   android/app/build.gradle reads the ADMOB_APP_ID line below into AndroidManifest.xml: keep it a one-line
   double-quoted literal. USE_TEST_ADS = true only for local testing (Google demo units); the store build
   must ship with false. Never tap your own live ads. */
const USE_TEST_ADS = false;
const ADMOB_APP_ID = "ca-app-pub-3469899798338883~1577621103"; // Plug & Charge (Keme AdMob, waleedgomma2012, 2026-10-24)
const AD_UNITS = USE_TEST_ADS
  ? { rewarded: "ca-app-pub-3940256099942544/5224354917", interstitial: "ca-app-pub-3940256099942544/1033173712",   // Google demo units
      rewardedInterstitialFallback: "ca-app-pub-3940256099942544/5354046379" }                                      // demo rewarded interstitial
  : { rewarded: "ca-app-pub-3469899798338883/2236222961", interstitial: "ca-app-pub-3469899798338883/9268535170",   // "PP Rewarded", "PP Interstitial - Level End"
      rewardedInterstitialFallback: "ca-app-pub-3469899798338883/8527479749" }; // Rewarded interstitial "PP Rewarded Interstitial - Fallback": created 2026-11-17
const INTERSTITIAL_EVERY = 3;
const AFTER_REWARDED_GAP_MS = 30000;
const REWARDED_LOAD_TIMEOUT_MS = 10000;
/* A loaded full-screen ad expires after 1 hour (Google); reload anything older than this instead of showing it. */
const AD_MAX_AGE_MS = 55 * 60000;

const Ads = {
  plugin: null, ready: false, interLoaded: false, interLoadedAt: 0, busy: false, levelEnds: 0, lastRewardedAt: 0, privacyRequired: false,
  rewardedReadyAt: 0, rewardedLoading: null, rewardedRetryMs: 30000, rewardedRetryTimer: null,
};
const adOpts = (adId) => ({ adId, isTesting: USE_TEST_ADS, immersiveMode: true });

function adMob() {
  const C = window.Capacitor;
  return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.AdMob ? C.Plugins.AdMob : null;
}

/* Consent (the form shows only where the law requires it), then the Mobile Ads SDK. main.js calls this once. */
async function initAds() {
  const A = adMob();
  if (!A || Ads.ready) return;
  Ads.plugin = A;
  try {   // no consent message published in AdMob yet (or offline): carry on without the form
    let info = await A.requestConsentInfo();
    if (info.status === "REQUIRED" && info.isConsentFormAvailable) info = await A.showConsentForm();
    Ads.privacyRequired = info.privacyOptionsRequirementStatus === "REQUIRED";
  } catch (e) {
    console.warn("[ads] consent info unavailable", e && e.message);
  }
  try {
    await A.initialize({ initializeForTesting: USE_TEST_ADS, maxAdContentRating: "Teen" }); // 13+ audience in Play; G/PG cut ~60% of revenue (2026-11-17)
    Ads.ready = true;
    A.addListener("interstitialAdDismissed", () => { Ads.interLoaded = false; preloadInterstitial(); });
    preloadRewarded();
    preloadInterstitial();
  } catch (e) {
    console.warn("[ads] init failed", e && e.message);
  }
}

function preloadInterstitial() {
  if (!Ads.ready || Ads.interLoaded || G.noAds) return;
  Ads.plugin.prepareInterstitial(adOpts(AD_UNITS.interstitial))
    .then(() => { Ads.interLoaded = true; Ads.interLoadedAt = Date.now(); })
    .catch(() => { Ads.interLoaded = false; });
}

/* Music fades out while a full-screen ad plays and comes back after it. */
async function duringAd(run) {
  Ads.busy = true;
  stopBgm(0.3);
  try { return await run(); } finally {
    Ads.busy = false;
    setMusic(UI.current === "game" ? "game" : "home");
  }
}

/* Counts a level end; every INTERSTITIAL_EVERY-th one shows an interstitial if one is already loaded. */
async function maybeInterstitial() {
  if (!Ads.ready || G.noAds || Ads.busy) return false;
  Ads.levelEnds++;
  if (Ads.levelEnds % INTERSTITIAL_EVERY !== 0 || Date.now() - Ads.lastRewardedAt < AFTER_REWARDED_GAP_MS) return false;
  // a loaded interstitial expires after an hour: drop a stale one and load a fresh one
  if (Ads.interLoaded && Date.now() - Ads.interLoadedAt >= AD_MAX_AGE_MS) Ads.interLoaded = false;
  if (!Ads.interLoaded) { preloadInterstitial(); return false; }
  return duringAd(async () => {
    try { await Ads.plugin.showInterstitial(); return true; } catch (e) { Ads.interLoaded = false; preloadInterstitial(); return false; }
  });
}

function withTimeout(p, ms) {
  return new Promise((res, rej) => {
    const tm = setTimeout(() => rej(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(tm); res(v); }, (e) => { clearTimeout(tm); rej(e); });
  });
}

const rewardedFresh = () => Ads.rewardedReadyAt && Date.now() - Ads.rewardedReadyAt < AD_MAX_AGE_MS;

/* Loads a rewarded ad in the background so the next rewarded button plays it at once. Retries 30 s, doubling to 10 min. */
function preloadRewarded() {
  if (!Ads.ready) return Promise.resolve(false);
  if (rewardedFresh()) return Promise.resolve(true);
  if (Ads.rewardedLoading) return Ads.rewardedLoading;
  if (Ads.rewardedRetryTimer) { clearTimeout(Ads.rewardedRetryTimer); Ads.rewardedRetryTimer = null; }
  Ads.rewardedReadyAt = 0;
  Ads.rewardedLoading = Ads.plugin.prepareRewardVideoAd(adOpts(AD_UNITS.rewarded))
    .then(() => { Ads.rewardedReadyAt = Date.now(); Ads.rewardedRetryMs = 30000; return true; })
    .catch((e) => {
      console.warn("[ads] rewarded preload failed", e && e.message);
      Ads.rewardedRetryTimer = setTimeout(() => { Ads.rewardedRetryTimer = null; preloadRewarded(); }, Ads.rewardedRetryMs);
      Ads.rewardedRetryMs = Math.min(Ads.rewardedRetryMs * 2, 10 * 60000);
      return false;
    })
    .finally(() => { Ads.rewardedLoading = null; });
  return Ads.rewardedLoading;
}

/* Waits (up to the load timeout) for a usable rewarded ad: the background one, or a fresh load. */
async function ensureRewardedLoaded() {
  if (rewardedFresh()) return true;
  try { return await withTimeout(Ads.rewardedLoading || preloadRewarded(), REWARDED_LOAD_TIMEOUT_MS); } catch (e) { return false; }
}

/* Fallback when no rewarded ad loads: a rewarded interstitial (same opt-in reward). Off while its unit ID is "". */
async function loadRewardedInterstitialFallback() {
  const adId = AD_UNITS.rewardedInterstitialFallback;
  if (!adId) return false;
  try {
    await withTimeout(Ads.plugin.prepareRewardInterstitialAd(adOpts(adId)), REWARDED_LOAD_TIMEOUT_MS);
    return true;
  } catch (e) {
    console.warn("[ads] rewarded interstitial fallback failed", e && e.message);
    return false;
  }
}

/* Resolves true only when the player earned the reward. Plays the preloaded rewarded ad when there is one;
   falls back to a rewarded interstitial when no rewarded ad loads. */
async function showRewarded() {
  if (!Ads.ready || Ads.busy) { UI.toast(t("noAdNow")); return false; }
  const A = Ads.plugin;
  let earned = false;
  const handles = [];
  Ads.busy = true;   // block a second tap while loading (duringAd sets it again and clears it)
  try {
    let fmt = "rewarded";
    if (!rewardedFresh()) UI.toast(t("loadingAd"));
    if (!(await ensureRewardedLoaded())) {
      fmt = "rewarded_interstitial";
      if (!(await loadRewardedInterstitialFallback())) throw new Error("no rewarded ad");
    }
    if (fmt === "rewarded") Ads.rewardedReadyAt = 0; // consumed
    const ev = fmt === "rewarded"
      ? { reward: "onRewardedVideoAdReward", dismissed: "onRewardedVideoAdDismissed", failed: "onRewardedVideoAdFailedToShow" }
      : { reward: "onRewardedInterstitialAdReward", dismissed: "onRewardedInterstitialAdDismissed", failed: "onRewardedInterstitialAdFailedToShow" };
    handles.push(await A.addListener(ev.reward, () => { earned = true; }));
    const closed = new Promise((done) => {
      A.addListener(ev.dismissed, done).then((h) => handles.push(h));
      A.addListener(ev.failed, done).then((h) => handles.push(h));
      setTimeout(done, 120000);
    });
    await duringAd(async () => {
      await (fmt === "rewarded" ? A.showRewardVideoAd() : A.showRewardInterstitialAd());
      await closed;
    });
  } catch (e) {
    UI.toast(t("noAdNow"));
  } finally {
    Ads.busy = false;
    handles.forEach((h) => h && h.remove && h.remove());
    preloadRewarded();
  }
  if (earned) Ads.lastRewardedAt = Date.now();
  return earned;
}

/* The "Privacy options" entry UMP asks for in the EEA/UK (Settings shows it only when required). */
function showPrivacyOptions() {
  if (Ads.plugin) Ads.plugin.showPrivacyOptionsForm().catch(() => {});
}
