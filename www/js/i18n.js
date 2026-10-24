/* UI strings. t("key", {n: 3}) fills {n}. Arabic falls back to English for any missing key. */
const STRINGS = {
  en: {
    level: "LEVEL {n}", allLevels: "ALL LEVELS", shop: "SHOP", home: "HOME", ranks: "RANKS",
    tip: "Connect every charger to Sparky AND fill every square",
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
    xp: "XP", worldRanks: "WORLD RANKS", retry: "RETRY",
    settings: "SETTINGS", music: "Music", sound: "Sound", language: "Language",
    profile: "PROFILE", yourName: "Your name", save: "SAVE", pickAvatar: "Pick your avatar",
    close: "Close", version: "Version {v}",
    pu_hint: "Hint", pu_reset: "Reset", pu_powerbank: "Power Bank", pu_freeze: "Freeze", pu_bomb: "Bomb",
    pud_hint: "Connects one cable for you", pud_reset: "Clears all cables (free)",
    pud_powerbank: "Adds 25% battery", pud_freeze: "Stops the battery and Sparky for 6 seconds",
    pud_bomb: "Blasts one blocker off the board",
    saved: "Progress saved", loaded: "Progress loaded",
    paused: "PAUSED", resume: "RESUME", quit: "QUIT", hard: "HARD",
    tipFill: "Fill every square with cables to charge Sparky", fillAll: "{n} squares still empty! Drag a cable through them", fillCount: "Squares {a}/{b}",
    tipBigPhone: "Big phone: plug cables into any side", hardLevel: "Hard level!",
    loseTip: "Tip: every square must be covered by a cable",
    tipPhones: "Two phones! Each one needs at least one cable", phoneNeeds: "Every phone needs a cable!",
    tut1: "Drag from the charger to Sparky. Cover every square on the way!", tut2: "Keep going! Fill every square",
    tut3: "Drag from the end of your cable to carry on", tutFill: "Almost! Fill every square, then plug into Sparky",
    coachL2: "Two chargers! Each one needs its own cable", newPu: "NEW POWER-UP!", gotIt: "GOT IT",
    pui_hint: "Stuck? A Hint connects one cable the right way.",
    pui_powerbank: "From now on the battery drains once you start. A Power Bank adds 25%.",
    pui_bomb: "A Bomb blasts one blocker off the board.", pui_freeze: "Freeze stops the battery for 6 seconds.",
    fullLives: "full lives", missions: "MISSIONS", daily: "DAILY", claim: "CLAIM", claimed: "CLAIMED",
    eventInfo: "Win levels to collect stars. Every goal pays out at once!", eventEnds: "Ends in {t}",
    nextEvent: "Next Charge Rush in {t}", eventGained: "Charge Rush", reward: "Reward",
    dailyRewards: "DAILY REWARDS", day: "DAY {n}", dailyBack: "Come back tomorrow for day {n}",
    dailyMissions: "DAILY MISSIONS", resetsIn: "New missions in {t}", bonusChest: "Finish all 3 for a bonus",
    m_win: "Win {n} levels", m_stars: "Earn {n} stars", m_cables: "Connect {n} cables", m_powerup: "Use {n} power-ups",
    m_perfect: "Win {n} levels with 3 stars", m_battery: "Win a level with 60% battery",
    limitedOffer: "LIMITED OFFER", offerEnds: "Offer ends in {t}", noAdsBundle: "NO ADS BUNDLE", noAdsItem: "No ads forever",
    world: "WORLD {n}",
  },
  ar: {
    level: "المستوى {n}", allLevels: "كل المستويات", shop: "المتجر", home: "الرئيسية", ranks: "الترتيب",
    tip: "وصّل كل شاحن بسباركي واملأ كل المربعات",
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
    xp: "XP", worldRanks: "الترتيب العالمي", retry: "إعادة المحاولة",
    settings: "الإعدادات", music: "الموسيقى", sound: "المؤثرات", language: "اللغة",
    profile: "الملف الشخصي", yourName: "اسمك", save: "حفظ", pickAvatar: "اختر صورتك",
    close: "إغلاق", version: "الإصدار {v}",
    pu_hint: "تلميح", pu_reset: "إعادة", pu_powerbank: "باور بانك", pu_freeze: "تجميد", pu_bomb: "قنبلة",
    pud_hint: "يوصّل سلكًا واحدًا لك", pud_reset: "يمسح كل الأسلاك (مجانًا)",
    pud_powerbank: "يضيف 25% للبطارية", pud_freeze: "يوقف البطارية وسباركي لمدة ٦ ثوانٍ",
    pud_bomb: "يفجّر حاجزًا واحدًا",
    saved: "تم حفظ التقدم", loaded: "تم تحميل التقدم",
    paused: "إيقاف مؤقت", resume: "استئناف", quit: "خروج", hard: "صعب",
    tipFill: "املأ كل المربعات بالأسلاك لشحن سباركي", fillAll: "باقي {n} مربعات فارغة! مرّر سلكًا خلالها", fillCount: "المربعات {a}/{b}",
    tipBigPhone: "هاتف كبير: وصّل الأسلاك من أي جانب", hardLevel: "مستوى صعب!",
    loseTip: "تلميح: لازم كل مربع يتغطى بسلك",
    tipPhones: "هاتفان! كل هاتف يحتاج سلكًا واحدًا على الأقل", phoneNeeds: "كل هاتف يحتاج سلكًا!",
    tut1: "اسحب من الشاحن إلى سباركي. غطِّ كل المربعات في طريقك!", tut2: "كمّل! املأ كل المربعات",
    tut3: "اسحب من طرف السلك لتكمل", tutFill: "قربت! املأ كل المربعات ثم وصّل بسباركي",
    coachL2: "شاحنان! كل شاحن يحتاج سلكه الخاص", newPu: "مساعدة جديدة!", gotIt: "فهمت",
    pui_hint: "واقف؟ التلميح يوصّل سلكًا واحدًا بالطريقة الصحيحة.",
    pui_powerbank: "من الآن البطارية تنقص بمجرد أن تبدأ. الباور بانك يضيف 25%.",
    pui_bomb: "القنبلة تفجّر حاجزًا واحدًا من اللوحة.", pui_freeze: "التجميد يوقف البطارية لمدة ٦ ثوانٍ.",
    fullLives: "أرواح كاملة", missions: "المهام", daily: "يومي", claim: "استلام", claimed: "تم الاستلام",
    eventInfo: "اربح المستويات لجمع النجوم. كل هدف يمنحك جائزة فورًا!", eventEnds: "ينتهي بعد {t}",
    nextEvent: "التحدي القادم بعد {t}", eventGained: "تشارج راش", reward: "الجائزة",
    dailyRewards: "المكافآت اليومية", day: "اليوم {n}", dailyBack: "عد غدًا لليوم {n}",
    dailyMissions: "المهام اليومية", resetsIn: "مهام جديدة بعد {t}", bonusChest: "أكمل المهام الثلاث للمكافأة",
    m_win: "اربح {n} مستويات", m_stars: "اجمع {n} نجوم", m_cables: "وصّل {n} سلكًا", m_powerup: "استخدم {n} مساعدات",
    m_perfect: "اربح {n} مستويات بثلاث نجوم", m_battery: "اربح مستوى ببطارية 60%",
    limitedOffer: "عرض محدود", offerEnds: "ينتهي العرض بعد {t}", noAdsBundle: "باقة بدون إعلانات", noAdsItem: "بدون إعلانات للأبد",
    world: "العالم {n}",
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
