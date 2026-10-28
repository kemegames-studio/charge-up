/* Ads: Google AdMob through @capacitor-community/admob (Android builds only), with Google UMP consent first.
   Rewarded ads pay out only when the SDK reports the reward as earned. Interstitials show between levels,
   every INTERSTITIAL_EVERY level ends, never for No Ads owners and never right after a rewarded ad.
   In the browser (dev server) no ads exist: showRewarded() resolves false and maybeInterstitial() does nothing.

   android/app/build.gradle reads the ADMOB_APP_ID line below into AndroidManifest.xml: keep it a one-line
   double-quoted literal. Store release: set USE_TEST_ADS = false (Google demo units until then; never tap
   your own live ads). */
const USE_TEST_ADS = true;
const ADMOB_APP_ID = "ca-app-pub-3469899798338883~1577621103"; // Plug & Charge (Keme AdMob, waleedgomma2012, 2026-10-24)
const AD_UNITS = USE_TEST_ADS
  ? { rewarded: "ca-app-pub-3940256099942544/5224354917", interstitial: "ca-app-pub-3940256099942544/1033173712" }   // Google demo units
  : { rewarded: "ca-app-pub-3469899798338883/2236222961", interstitial: "ca-app-pub-3469899798338883/9268535170" }; // "PP Rewarded", "PP Interstitial - Level End"
const INTERSTITIAL_EVERY = 3;
const AFTER_REWARDED_GAP_MS = 30000;

const Ads = { plugin: null, ready: false, interLoaded: false, busy: false, levelEnds: 0, lastRewardedAt: 0, privacyRequired: false };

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
    await A.initialize({ initializeForTesting: USE_TEST_ADS, maxAdContentRating: "ParentalGuidance" });
    Ads.ready = true;
    A.addListener("interstitialAdDismissed", () => { Ads.interLoaded = false; preloadInterstitial(); });
    preloadInterstitial();
  } catch (e) {
    console.warn("[ads] init failed", e && e.message);
  }
}

function preloadInterstitial() {
  if (!Ads.ready || Ads.interLoaded || G.noAds) return;
  Ads.plugin.prepareInterstitial({ adId: AD_UNITS.interstitial, isTesting: USE_TEST_ADS, immersiveMode: true })
    .then(() => { Ads.interLoaded = true; })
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
  if (!Ads.interLoaded) { preloadInterstitial(); return false; }
  return duringAd(async () => {
    try { await Ads.plugin.showInterstitial(); return true; } catch (e) { Ads.interLoaded = false; preloadInterstitial(); return false; }
  });
}

/* Resolves true only when the player earned the reward. */
async function showRewarded() {
  if (!Ads.ready || Ads.busy) { UI.toast(t("noAdNow")); return false; }
  const A = Ads.plugin;
  let earned = false;
  const handles = [];
  try {
    UI.toast(t("loadingAd"));
    await A.prepareRewardVideoAd({ adId: AD_UNITS.rewarded, isTesting: USE_TEST_ADS, immersiveMode: true });
    handles.push(await A.addListener("onRewardedVideoAdReward", () => { earned = true; }));
    const closed = new Promise((done) => {
      A.addListener("onRewardedVideoAdDismissed", done).then((h) => handles.push(h));
      A.addListener("onRewardedVideoAdFailedToShow", done).then((h) => handles.push(h));
      setTimeout(done, 120000);
    });
    await duringAd(async () => { await A.showRewardVideoAd(); await closed; });
  } catch (e) {
    UI.toast(t("noAdNow"));
  } finally {
    handles.forEach((h) => h && h.remove && h.remove());
  }
  if (earned) Ads.lastRewardedAt = Date.now();
  return earned;
}

/* The "Privacy options" entry UMP asks for in the EEA/UK (Settings shows it only when required). */
function showPrivacyOptions() {
  if (Ads.plugin) Ads.plugin.showPrivacyOptionsForm().catch(() => {});
}
