/* UI strings. t("key", {n: 3}) fills {n}. Arabic falls back to English for any missing key. */
const STRINGS = {
  en: {
    level: "LEVEL {n}", allLevels: "ALL LEVELS", shop: "SHOP", home: "HOME", ranks: "RANKS",
    tip: "Drag a cable from every charger to Sparky",
    tipCross: "Cables can't cross or share a square",
    phoneMoved: "Sparky moved! Reconnect the cables.", noCross: "Cables can't cross",
    movingTip: "Sparky hops around on this level!",
    bombTap: "Tap a blocker to blast it", noBlockers: "No blockers on this level",
    freezeOn: "Battery frozen for 6 seconds", powerbankUsed: "+25% battery",
    hintUsed: "One cable connected for you", hintNone: "Every cable is already connected",
    locked: "Unlocks at level {n}",
    charged: "CHARGED!", cont: "CONTINUE", batteryLeft: "Battery left {n}%", best: "Best",
    outOfPower: "OUT OF POWER", keepCharging: "KEEP CHARGING", tryAgain: "TRY AGAIN",
    keepChargingSub: "+25% battery, keep your cables", lifeLost: "You lose a life if you quit",
    noLives: "NO LIVES", nextLife: "Next life in {t}", refill: "REFILL LIVES", ok: "OK",
    buy: "BUY", notEnough: "Not enough coins", owned: "You have {n}",
    specialOffer: "SPECIAL OFFER", noAds: "NO ADS", noAdsSub: "Remove ads forever",
    powerups: "POWER-UPS", coins: "COINS", bestValue: "BEST VALUE", popular: "POPULAR",
    comingSoon: "Purchases open when Charge Up launches on Google Play.",
    you: "YOU", offline: "Connect to the internet to see the world ranks.", loading: "Loading…",
    xp: "XP", worldRanks: "WORLD RANKS",
    settings: "SETTINGS", music: "Music", sound: "Sound", language: "Language",
    profile: "PROFILE", yourName: "Your name", save: "SAVE", pickAvatar: "Pick your avatar",
    close: "Close", version: "Version {v}",
    pu_hint: "Hint", pu_reset: "Reset", pu_powerbank: "Power Bank", pu_freeze: "Freeze", pu_bomb: "Bomb",
    pud_hint: "Connects one cable for you", pud_reset: "Clears all cables (free)",
    pud_powerbank: "Adds 25% battery", pud_freeze: "Stops the battery and Sparky for 6 seconds",
    pud_bomb: "Blasts one blocker off the board",
    saved: "Progress saved", loaded: "Progress loaded",
    paused: "PAUSED", resume: "RESUME", quit: "QUIT", hard: "HARD",
  },
  ar: {
    level: "المستوى {n}", allLevels: "كل المستويات", shop: "المتجر", home: "الرئيسية", ranks: "الترتيب",
    tip: "اسحب سلكًا من كل شاحن إلى سباركي",
    tipCross: "الأسلاك لا تتقاطع ولا تشترك في مربع",
    phoneMoved: "سباركي اتحرك! وصّل الأسلاك من جديد.", noCross: "الأسلاك لا تتقاطع",
    movingTip: "سباركي بيتنقل في المستوى ده!",
    bombTap: "اضغط على حاجز لتفجيره", noBlockers: "لا توجد حواجز في هذا المستوى",
    freezeOn: "البطارية متجمدة لمدة ٦ ثوانٍ", powerbankUsed: "+25% بطارية",
    hintUsed: "تم توصيل سلك لك", hintNone: "كل الأسلاك موصّلة بالفعل",
    locked: "يُفتح في المستوى {n}",
    charged: "تم الشحن!", cont: "استمرار", batteryLeft: "البطارية المتبقية {n}%", best: "الأفضل",
    outOfPower: "البطارية خلصت", keepCharging: "كمّل الشحن", tryAgain: "حاول مجددًا",
    keepChargingSub: "+25% بطارية مع الاحتفاظ بالأسلاك", lifeLost: "ستخسر روحًا إذا خرجت",
    noLives: "لا توجد أرواح", nextLife: "الروح التالية بعد {t}", refill: "املأ الأرواح", ok: "حسنًا",
    buy: "شراء", notEnough: "العملات لا تكفي", owned: "لديك {n}",
    specialOffer: "عرض خاص", noAds: "بدون إعلانات", noAdsSub: "إزالة الإعلانات للأبد",
    powerups: "المساعدات", coins: "العملات", bestValue: "أفضل قيمة", popular: "الأكثر شراءً",
    comingSoon: "الشراء متاح عند إطلاق اللعبة على Google Play.",
    you: "أنت", offline: "اتصل بالإنترنت لرؤية الترتيب العالمي.", loading: "جارٍ التحميل…",
    xp: "XP", worldRanks: "الترتيب العالمي",
    settings: "الإعدادات", music: "الموسيقى", sound: "المؤثرات", language: "اللغة",
    profile: "الملف الشخصي", yourName: "اسمك", save: "حفظ", pickAvatar: "اختر صورتك",
    close: "إغلاق", version: "الإصدار {v}",
    pu_hint: "تلميح", pu_reset: "إعادة", pu_powerbank: "باور بانك", pu_freeze: "تجميد", pu_bomb: "قنبلة",
    pud_hint: "يوصّل سلكًا واحدًا لك", pud_reset: "يمسح كل الأسلاك (مجانًا)",
    pud_powerbank: "يضيف 25% للبطارية", pud_freeze: "يوقف البطارية وسباركي لمدة ٦ ثوانٍ",
    pud_bomb: "يفجّر حاجزًا واحدًا",
    saved: "تم حفظ التقدم", loaded: "تم تحميل التقدم",
    paused: "إيقاف مؤقت", resume: "استئناف", quit: "خروج", hard: "صعب",
  },
};

function t(key, vars) {
  const lang = (typeof G !== "undefined" && G.lang) || "en";
  let s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
  if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
  return s;
}

/* Fill every [data-t] element with its string; [data-t-attr="placeholder"] targets an attribute instead. */
function applyStrings(root) {
  (root || document).querySelectorAll("[data-t]").forEach((el) => {
    const attr = el.getAttribute("data-t-attr");
    if (attr) el.setAttribute(attr, t(el.dataset.t));
    else el.textContent = t(el.dataset.t);
  });
  document.documentElement.lang = G.lang;
  document.documentElement.dir = G.lang === "ar" ? "rtl" : "ltr";
}
