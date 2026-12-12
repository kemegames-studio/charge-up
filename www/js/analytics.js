/* Firebase Analytics (GA4) through the native plugin @capacitor-firebase/analytics.
   Firebase project charge-up-61258 (android/app/google-services.json). No-op in a desktop browser.
   Firebase also logs first_open, session_start, user_engagement and ad_impression itself.
   Game events: level_start {level}, level_complete {level, stars, battery}, level_fail {level}.
   User property: highest_level. */
const GA = (() => {
  function plugin() {
    const C = window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.FirebaseAnalytics ? C.Plugins.FirebaseAnalytics : null;
  }
  let highest = 0;
  return {
    track(name, params) {
      const A = plugin();
      if (!A) return;
      try { A.logEvent({ name, params: params || {} }).catch(() => {}); } catch (e) { /* never break the game */ }
    },
    highest(level) {
      const A = plugin();
      if (!A || level <= highest) return;
      highest = level;
      try { A.setUserProperty({ key: "highest_level", value: String(level) }).catch(() => {}); } catch (e) { /* ignore */ }
    },
  };
})();
