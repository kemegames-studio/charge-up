/* Google Play Billing for Plug & Charge (1.2.0), via @capgo/native-purchases 8.9.2 (Capacitor.Plugins.NativePurchases).
   Ported from Brick Splash's billing.ts. Every product id below must exist in Play Console > Monetize with Play >
   One-time products with EXACTLY this id, purchase option "buy", and be active.

   Delivery order, so a crash can never consume a purchase that was not granted:
     1. purchaseProduct() resolves only for a PURCHASED transaction (pending / cancelled / failed reject),
     2. grant the items and save(),
     3. record the purchase token as delivered (never granted twice),
     4. consume (coin packs, the offer) or acknowledge (No Ads, No Ads bundle).
   Auto-finish is off. Anything left over (purchases completed later, a crash, an item not acknowledged) is delivered by
   reconcile() at start and whenever the app comes back to the front. Google refunds purchases left unacknowledged
   for 3 days; reconcile() prevents that. Purchases are trusted on the device (the plugin's PURCHASED state).
   Web / dev: no billing calls; buying shows the "info" popup as before. */

const PRODUCTS = [
  { id: "coins_100", price: "$0.99", consumable: true, reward: { coins: 100 } },
  { id: "coins_250", price: "$1.99", consumable: true, reward: { coins: 250 } },
  { id: "coins_600", price: "$3.99", consumable: true, reward: { coins: 650 } },        // 600 + 50 bonus
  { id: "coins_1400", price: "$7.99", consumable: true, reward: { coins: 1600 } },      // 1400 + 200 bonus
  { id: "coins_3000", price: "$14.99", consumable: true, reward: { coins: 3500 } },     // 3000 + 500 bonus
  { id: "coins_7000", price: "$29.99", consumable: true, reward: { coins: 9000 } },     // 7000 + 2000 bonus
  { id: "no_ads", price: "$1.99", consumable: false, reward: { noAds: true } },
  { id: "noads_bundle", price: "$4.99", consumable: false, reward: { noAds: true, coins: 1000, pu: { hint: 2, bomb: 2, powerbank: 2, freeze: 2 } } },
  { id: "special_offer", price: "$2.99", consumable: true, reward: { coins: 2000, pu: { hint: 3, bomb: 3, powerbank: 2, freeze: 2 } } },
];
/* the shop's coin packs, in COIN_PACKS order */
const COIN_PRODUCT_IDS = ["coins_100", "coins_250", "coins_600", "coins_1400", "coins_3000", "coins_7000"];

const Billing = (() => {
  const STATE_PURCHASED = "1";           // Android Purchase.PurchaseState: 1 PURCHASED, 2 PENDING
  const INAPP = "inapp";                 // PURCHASE_TYPE.INAPP
  const DELIVERED_KEY = "plugcharge.billing.delivered.v1";
  const OWNED_KEY = "plugcharge.billing.owned.v1";
  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  let initPromise = null, ok = false, busy = false, reconciling = null;
  const onChange = [];                   // shop / popups re-render when prices load or something is delivered

  function plugin() {
    const C = window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.NativePurchases ? C.Plugins.NativePurchases : null;
  }
  function readList(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return []; }
  }
  function addToList(key, value, max) {
    const l = readList(key).filter((x) => x !== value);
    l.push(value);
    try { localStorage.setItem(key, JSON.stringify(l.slice(-(max || 200)))); } catch (e) { /* storage unavailable */ }
  }
  const changed = () => onChange.forEach((fn) => { try { fn(); } catch (e) { console.warn("[billing] listener", e); } });

  function owned(id) {
    const p = byId(id);
    if (!p || p.consumable) return false;
    return readList(OWNED_KEY).includes(id) || (id === "no_ads" && G.noAds);
  }

  function grant(p, tr) {
    const r = p.reward;
    if (r.coins) G.coins += r.coins;
    if (r.pu) Object.keys(r.pu).forEach((k) => { G.pu[k] = (G.pu[k] || 0) + r.pu[k]; });
    if (r.noAds) G.noAds = true;
    save();
    if (!p.consumable) addToList(OWNED_KEY, p.id, 50);
    const params = { item_id: p.id, value: p.value || 0, currency: p.currency || "USD", transaction_id: (tr && tr.transactionId) || "" };
    GA.track("purchase", params);
    GA.track("in_app_purchase", params);
    UI.toast(t("purchaseThanks"));
    if (typeof UI.refreshFloats === "function") UI.refreshFloats();
    changed();
  }

  /* A non-consumable delivered before (reinstall / another phone): the entitlement only, no items again. */
  function restoreEntitlement(p) {
    if (p.consumable) return;
    addToList(OWNED_KEY, p.id, 50);
    if (p.reward.noAds && !G.noAds) { G.noAds = true; save(); changed(); }
  }

  async function finish(p, tr) {
    const P = plugin(), token = tr.purchaseToken || tr.transactionId;
    if (p.consumable) await P.consumePurchase({ purchaseToken: token });
    else if (!tr.isAcknowledged) await P.acknowledgePurchase({ purchaseToken: token });
  }

  async function process(tr) {
    if (tr.purchaseState !== undefined && String(tr.purchaseState) !== STATE_PURCHASED) return false;   // pending: later
    const p = byId(tr.productIdentifier);
    if (!p) return false;
    const token = tr.purchaseToken || tr.transactionId;
    let granted = false;
    if (!readList(DELIVERED_KEY).includes(token)) {
      if (!p.consumable && tr.isAcknowledged) restoreEntitlement(p);
      else { grant(p, tr); granted = true; }
      addToList(DELIVERED_KEY, token);
    } else restoreEntitlement(p);
    try { await finish(p, tr); } catch (e) { console.warn("[billing] consume/ack failed; retried on next reconcile", e); }
    return granted;
  }

  function reconcile() {
    const P = plugin();
    if (!P || !ok) return Promise.resolve(0);
    if (reconciling) return reconciling;
    reconciling = (async () => {
      let n = 0;
      try {
        const { purchases } = await P.getPurchases({ productType: INAPP });
        for (const tr of purchases || []) if (await process(tr)) n++;
      } catch (e) { console.warn("[billing] getPurchases failed", e); }
      finally { reconciling = null; }
      return n;
    })();
    return reconciling;
  }

  async function loadPrices() {
    try {
      const { products } = await plugin().getProducts({ productIdentifiers: PRODUCTS.map((p) => p.id), productType: INAPP });
      (products || []).forEach((pr) => {
        const p = byId(pr.identifier);
        if (!p) return;
        if (pr.priceString) p.price = pr.priceString;
        if (typeof pr.price === "number" && pr.price > 0) p.value = pr.price;
        if (pr.currencyCode) p.currency = pr.currencyCode;
      });
      changed();
    } catch (e) { console.warn("[billing] getProducts failed; USD fallback prices", e); }
  }

  function init() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const P = plugin();
      if (!P) return;
      try {
        await P.configure({ autoFinishTransactions: false });
        ok = (await P.isBillingSupported()).isBillingSupported;
      } catch (e) { console.warn("[billing] not supported", e); ok = false; }
      if (!ok) return;
      await loadPrices();
      await reconcile();
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !busy) reconcile(); });
    })();
    return initPromise;
  }

  /* Buy a product: the store sheet, then the items. Says what happened in a toast. */
  async function buy(id) {
    const p = byId(id), P = plugin();
    if (!p) return;
    if (!P) { UI.open("info"); return; }                     // browser preview: no store here
    if (owned(id)) { UI.toast(t("alreadyOwned")); return; }
    await init();
    if (!ok) { UI.toast(t("storeUnavailable")); return; }
    if (busy) return;
    busy = true;
    try {
      const tr = await P.purchaseProduct({ productIdentifier: id, productType: INAPP, quantity: 1, isConsumable: p.consumable, autoAcknowledgePurchases: false });
      if (tr.purchaseState !== undefined && String(tr.purchaseState) !== STATE_PURCHASED) { UI.toast(t("purchasePending")); return; }
      if (!(await process(tr))) UI.toast(t("alreadyOwned"));
    } catch (e) {
      const code = String((e && e.code) || ""), msg = String((e && e.message) || e || "");
      if (code === "USER_CANCELED" || /cancel/i.test(msg)) return;
      if (/pending/i.test(msg)) UI.toast(t("purchasePending"));
      else if (code === "ITEM_ALREADY_OWNED" || /already owned/i.test(msg)) { await reconcile(); restoreEntitlement(p); UI.toast(t("alreadyOwned")); }
      else if (code === "ITEM_UNAVAILABLE" || /not found|unavailable/i.test(msg)) UI.toast(t("storeUnavailable"));
      else { console.warn("[billing] purchase failed", code, msg); UI.toast(t("purchaseFailed")); }
    } finally { busy = false; }
  }

  return {
    init, buy, owned,
    price: (id) => (byId(id) || {}).price || "",
    onChange: (fn) => onChange.push(fn),
  };
})();
