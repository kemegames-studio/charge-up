/* Countries for the leaderboard: ISO 3166-1 alpha-2 codes, emoji flags, names, and a first-run guess of the
   player's country from the device time zone (then the language region). "UN" means unknown and shows a globe. */
const COUNTRY_EN = (() => {
  const out = {};
  ("AD Andorra|AE United Arab Emirates|AF Afghanistan|AG Antigua & Barbuda|AI Anguilla|AL Albania|AM Armenia|AO Angola|" +
  "AR Argentina|AS American Samoa|AT Austria|AU Australia|AW Aruba|AX Åland Islands|AZ Azerbaijan|BA Bosnia & Herzegovina|" +
  "BB Barbados|BD Bangladesh|BE Belgium|BF Burkina Faso|BG Bulgaria|BH Bahrain|BI Burundi|BJ Benin|BL St. Barthélemy|" +
  "BM Bermuda|BN Brunei|BO Bolivia|BQ Caribbean Netherlands|BR Brazil|BS Bahamas|BT Bhutan|BW Botswana|BY Belarus|BZ Belize|" +
  "CA Canada|CC Cocos Islands|CD Congo - Kinshasa|CF Central African Republic|CG Congo - Brazzaville|CH Switzerland|" +
  "CI Côte d’Ivoire|CK Cook Islands|CL Chile|CM Cameroon|CN China|CO Colombia|CR Costa Rica|CU Cuba|CV Cape Verde|" +
  "CW Curaçao|CX Christmas Island|CY Cyprus|CZ Czechia|DE Germany|DJ Djibouti|DK Denmark|DM Dominica|DO Dominican Republic|" +
  "DZ Algeria|EC Ecuador|EE Estonia|EG Egypt|EH Western Sahara|ER Eritrea|ES Spain|ET Ethiopia|FI Finland|FJ Fiji|" +
  "FK Falkland Islands|FM Micronesia|FO Faroe Islands|FR France|GA Gabon|GB United Kingdom|GD Grenada|GE Georgia|" +
  "GF French Guiana|GG Guernsey|GH Ghana|GI Gibraltar|GL Greenland|GM Gambia|GN Guinea|GP Guadeloupe|GQ Equatorial Guinea|" +
  "GR Greece|GT Guatemala|GU Guam|GW Guinea-Bissau|GY Guyana|HK Hong Kong|HN Honduras|HR Croatia|HT Haiti|HU Hungary|" +
  "ID Indonesia|IE Ireland|IL Israel|IM Isle of Man|IN India|IQ Iraq|IR Iran|IS Iceland|IT Italy|JE Jersey|JM Jamaica|" +
  "JO Jordan|JP Japan|KE Kenya|KG Kyrgyzstan|KH Cambodia|KI Kiribati|KM Comoros|KN St. Kitts & Nevis|KP North Korea|" +
  "KR South Korea|KW Kuwait|KY Cayman Islands|KZ Kazakhstan|LA Laos|LB Lebanon|LC St. Lucia|LI Liechtenstein|LK Sri Lanka|" +
  "LR Liberia|LS Lesotho|LT Lithuania|LU Luxembourg|LV Latvia|LY Libya|MA Morocco|MC Monaco|MD Moldova|ME Montenegro|" +
  "MF St. Martin|MG Madagascar|MH Marshall Islands|MK North Macedonia|ML Mali|MM Myanmar|MN Mongolia|MO Macao|" +
  "MP Northern Mariana Islands|MQ Martinique|MR Mauritania|MS Montserrat|MT Malta|MU Mauritius|MV Maldives|MW Malawi|" +
  "MX Mexico|MY Malaysia|MZ Mozambique|NA Namibia|NC New Caledonia|NE Niger|NF Norfolk Island|NG Nigeria|NI Nicaragua|" +
  "NL Netherlands|NO Norway|NP Nepal|NR Nauru|NU Niue|NZ New Zealand|OM Oman|PA Panama|PE Peru|PF French Polynesia|" +
  "PG Papua New Guinea|PH Philippines|PK Pakistan|PL Poland|PM St. Pierre & Miquelon|PN Pitcairn Islands|PR Puerto Rico|" +
  "PS Palestine|PT Portugal|PW Palau|PY Paraguay|QA Qatar|RE Réunion|RO Romania|RS Serbia|RU Russia|RW Rwanda|" +
  "SA Saudi Arabia|SB Solomon Islands|SC Seychelles|SD Sudan|SE Sweden|SG Singapore|SH St. Helena|SI Slovenia|" +
  "SJ Svalbard & Jan Mayen|SK Slovakia|SL Sierra Leone|SM San Marino|SN Senegal|SO Somalia|SR Suriname|SS South Sudan|" +
  "ST São Tomé & Príncipe|SV El Salvador|SX Sint Maarten|SY Syria|SZ Eswatini|TC Turks & Caicos Islands|TD Chad|TG Togo|" +
  "TH Thailand|TJ Tajikistan|TK Tokelau|TL Timor-Leste|TM Turkmenistan|TN Tunisia|TO Tonga|TR Turkey|TT Trinidad & Tobago|" +
  "TV Tuvalu|TW Taiwan|TZ Tanzania|UA Ukraine|UG Uganda|US United States|UY Uruguay|UZ Uzbekistan|VA Vatican City|" +
  "VC St. Vincent & Grenadines|VE Venezuela|VG British Virgin Islands|VI U.S. Virgin Islands|VN Vietnam|VU Vanuatu|" +
  "WF Wallis & Futuna|WS Samoa|XK Kosovo|YE Yemen|YT Mayotte|ZA South Africa|ZM Zambia|ZW Zimbabwe")
    .split("|").forEach((s) => { out[s.slice(0, 2)] = s.slice(3); });
  return out;
})();

/* IANA time zone -> country (zone.tab), grouped by area. Whole areas (Australia/, America/Argentina/, US/ ...) are
   handled by prefix in zoneCountry(). */
const TZ_COUNTRY = (() => {
  const out = {};
  const areas = {
    Africa: "Abidjan CI,Accra GH,Addis_Ababa ET,Algiers DZ,Asmara ER,Asmera ER,Bamako ML,Bangui CF,Banjul GM,Bissau GW," +
      "Blantyre MW,Brazzaville CG,Bujumbura BI,Cairo EG,Casablanca MA,Ceuta ES,Conakry GN,Dakar SN,Dar_es_Salaam TZ," +
      "Djibouti DJ,Douala CM,El_Aaiun EH,Freetown SL,Gaborone BW,Harare ZW,Johannesburg ZA,Juba SS,Kampala UG,Khartoum SD," +
      "Kigali RW,Kinshasa CD,Lagos NG,Libreville GA,Lome TG,Luanda AO,Lubumbashi CD,Lusaka ZM,Malabo GQ,Maputo MZ,Maseru LS," +
      "Mbabane SZ,Mogadishu SO,Monrovia LR,Nairobi KE,Ndjamena TD,Niamey NE,Nouakchott MR,Ouagadougou BF,Porto-Novo BJ," +
      "Sao_Tome ST,Timbuktu ML,Tripoli LY,Tunis TN,Windhoek NA",
    Asia: "Aden YE,Almaty KZ,Amman JO,Anadyr RU,Aqtau KZ,Aqtobe KZ,Ashgabat TM,Ashkhabad TM,Atyrau KZ,Baghdad IQ,Bahrain BH," +
      "Baku AZ,Bangkok TH,Barnaul RU,Beirut LB,Bishkek KG,Brunei BN,Calcutta IN,Chita RU,Choibalsan MN,Chongqing CN," +
      "Chungking CN,Colombo LK,Dacca BD,Damascus SY,Dhaka BD,Dili TL,Dubai AE,Dushanbe TJ,Famagusta CY,Gaza PS,Harbin CN," +
      "Hebron PS,Ho_Chi_Minh VN,Hong_Kong HK,Hovd MN,Irkutsk RU,Istanbul TR,Jakarta ID,Jayapura ID,Jerusalem IL,Kabul AF," +
      "Kamchatka RU,Karachi PK,Kashgar CN,Kathmandu NP,Katmandu NP,Khandyga RU,Kolkata IN,Krasnoyarsk RU,Kuala_Lumpur MY," +
      "Kuching MY,Kuwait KW,Macao MO,Macau MO,Magadan RU,Makassar ID,Manila PH,Muscat OM,Nicosia CY,Novokuznetsk RU," +
      "Novosibirsk RU,Omsk RU,Oral KZ,Phnom_Penh KH,Pontianak ID,Pyongyang KP,Qatar QA,Qostanay KZ,Qyzylorda KZ,Rangoon MM," +
      "Riyadh SA,Saigon VN,Sakhalin RU,Samarkand UZ,Seoul KR,Shanghai CN,Singapore SG,Srednekolymsk RU,Taipei TW,Tashkent UZ," +
      "Tbilisi GE,Tehran IR,Tel_Aviv IL,Thimbu BT,Thimphu BT,Tokyo JP,Tomsk RU,Ujung_Pandang ID,Ulaanbaatar MN,Ulan_Bator MN," +
      "Urumqi CN,Ust-Nera RU,Vientiane LA,Vladivostok RU,Yakutsk RU,Yangon MM,Yekaterinburg RU,Yerevan AM",
    Europe: "Amsterdam NL,Andorra AD,Astrakhan RU,Athens GR,Belfast GB,Belgrade RS,Berlin DE,Bratislava SK,Brussels BE," +
      "Bucharest RO,Budapest HU,Busingen DE,Chisinau MD,Copenhagen DK,Dublin IE,Gibraltar GI,Guernsey GG,Helsinki FI," +
      "Isle_of_Man IM,Istanbul TR,Jersey JE,Kaliningrad RU,Kiev UA,Kirov RU,Kyiv UA,Lisbon PT,Ljubljana SI,London GB," +
      "Luxembourg LU,Madrid ES,Malta MT,Mariehamn AX,Minsk BY,Monaco MC,Moscow RU,Nicosia CY,Oslo NO,Paris FR,Podgorica ME," +
      "Prague CZ,Riga LV,Rome IT,Samara RU,San_Marino SM,Sarajevo BA,Saratov RU,Simferopol UA,Skopje MK,Sofia BG,Stockholm SE," +
      "Tallinn EE,Tirane AL,Tiraspol MD,Ulyanovsk RU,Uzhgorod UA,Vaduz LI,Vatican VA,Vienna AT,Vilnius LT,Volgograd RU," +
      "Warsaw PL,Zagreb HR,Zaporozhye UA,Zurich CH",
    America: "Adak US,Anchorage US,Anguilla AI,Antigua AG,Araguaina BR,Aruba AW,Asuncion PY,Atikokan CA,Atka US,Bahia BR," +
      "Bahia_Banderas MX,Barbados BB,Belem BR,Belize BZ,Blanc-Sablon CA,Boa_Vista BR,Bogota CO,Boise US,Buenos_Aires AR," +
      "Cambridge_Bay CA,Campo_Grande BR,Cancun MX,Caracas VE,Catamarca AR,Cayenne GF,Cayman KY,Chicago US,Chihuahua MX," +
      "Ciudad_Juarez MX,Coral_Harbour CA,Cordoba AR,Costa_Rica CR,Creston CA,Cuiaba BR,Curacao CW,Danmarkshavn GL,Dawson CA," +
      "Dawson_Creek CA,Denver US,Detroit US,Dominica DM,Edmonton CA,Eirunepe BR,El_Salvador SV,Ensenada MX,Fort_Nelson CA," +
      "Fort_Wayne US,Fortaleza BR,Glace_Bay CA,Godthab GL,Goose_Bay CA,Grand_Turk TC,Grenada GD,Guadeloupe GP,Guatemala GT," +
      "Guayaquil EC,Guyana GY,Halifax CA,Havana CU,Hermosillo MX,Indianapolis US,Inuvik CA,Iqaluit CA,Jamaica JM,Jujuy AR," +
      "Juneau US,Knox_IN US,Kralendijk BQ,La_Paz BO,Lima PE,Los_Angeles US,Louisville US,Lower_Princes SX,Maceio BR," +
      "Managua NI,Manaus BR,Marigot MF,Martinique MQ,Matamoros MX,Mazatlan MX,Mendoza AR,Menominee US,Merida MX," +
      "Metlakatla US,Mexico_City MX,Miquelon PM,Moncton CA,Monterrey MX,Montevideo UY,Montreal CA,Montserrat MS,Nassau BS," +
      "New_York US,Nipigon CA,Nome US,Noronha BR,Nuuk GL,Ojinaga MX,Panama PA,Pangnirtung CA,Paramaribo SR,Phoenix US," +
      "Port-au-Prince HT,Port_of_Spain TT,Porto_Acre BR,Porto_Velho BR,Puerto_Rico PR,Punta_Arenas CL,Rainy_River CA," +
      "Rankin_Inlet CA,Recife BR,Regina CA,Resolute CA,Rio_Branco BR,Rosario AR,Santa_Isabel MX,Santarem BR,Santiago CL," +
      "Santo_Domingo DO,Sao_Paulo BR,Scoresbysund GL,Shiprock US,Sitka US,St_Barthelemy BL,St_Johns CA,St_Kitts KN," +
      "St_Lucia LC,St_Thomas VI,St_Vincent VC,Swift_Current CA,Tegucigalpa HN,Thule GL,Thunder_Bay CA,Tijuana MX,Toronto CA," +
      "Tortola VG,Vancouver CA,Virgin VI,Whitehorse CA,Winnipeg CA,Yakutat US,Yellowknife CA",
    Atlantic: "Azores PT,Bermuda BM,Canary ES,Cape_Verde CV,Faeroe FO,Faroe FO,Madeira PT,Reykjavik IS,St_Helena SH,Stanley FK",
    Indian: "Antananarivo MG,Christmas CX,Cocos CC,Comoro KM,Mahe SC,Maldives MV,Mauritius MU,Mayotte YT,Reunion RE",
    Pacific: "Apia WS,Auckland NZ,Bougainville PG,Chatham NZ,Chuuk FM,Easter CL,Efate VU,Fakaofo TK,Fiji FJ,Funafuti TV," +
      "Galapagos EC,Gambier PF,Guadalcanal SB,Guam GU,Honolulu US,Kanton KI,Enderbury KI,Kiritimati KI,Kosrae FM," +
      "Kwajalein MH,Majuro MH,Marquesas PF,Nauru NR,Niue NU,Norfolk NF,Noumea NC,Pago_Pago AS,Palau PW,Pitcairn PN," +
      "Pohnpei FM,Ponape FM,Port_Moresby PG,Rarotonga CK,Saipan MP,Samoa AS,Tahiti PF,Tarawa KI,Tongatapu TO,Truk FM," +
      "Wallis WF,Yap FM",
    "": "Egypt EG,Eire IE,GB GB,GB-Eire GB,Hongkong HK,Iceland IS,Iran IR,Israel IL,Jamaica JM,Japan JP,Kwajalein MH," +
      "Libya LY,Navajo US,NZ NZ,Poland PL,Portugal PT,PRC CN,ROC TW,ROK KR,Singapore SG,Turkey TR,W-SU RU,Cuba CU",
  };
  for (const area in areas) {
    areas[area].split(",").forEach((pair) => {
      const [city, cc] = pair.split(" ");
      out[(area ? area + "/" : "") + city] = cc;
    });
  }
  return out;
})();

const TZ_AREA_COUNTRY = [
  ["America/Argentina/", "AR"], ["America/Indiana/", "US"], ["America/Kentucky/", "US"], ["America/North_Dakota/", "US"],
  ["Australia/", "AU"], ["US/", "US"], ["Canada/", "CA"], ["Brazil/", "BR"], ["Mexico/", "MX"], ["Chile/", "CL"],
];

const isCountry = (cc) => typeof cc === "string" && /^[A-Z]{2}$/.test(cc);

function zoneCountry(zone) {
  if (!zone) return "";
  if (TZ_COUNTRY[zone]) return TZ_COUNTRY[zone];
  const area = TZ_AREA_COUNTRY.find(([prefix]) => zone.startsWith(prefix));
  return area ? area[1] : "";
}

/* First run: time zone first (it follows the SIM / network), then the region of a preferred language ("ar-EG" -> EG). */
function detectCountry() {
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* old WebView */ }
  const fromZone = zoneCountry(zone);
  if (fromZone) return fromZone;
  const langs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""]);
  for (const tag of langs) {
    let region = "";
    try { region = (typeof Intl.Locale === "function" && new Intl.Locale(tag).region) || ""; } catch (e) { /* bad tag */ }
    if (!region) { const m = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(String(tag)); region = m ? m[1] : ""; }
    region = region.toUpperCase();
    if (isCountry(region) && COUNTRY_EN[region]) return region;
  }
  return "UN";
}

/* The player's country, detected once and kept in the save. No save() here: bumping savedAt at launch would make a
   newer cloud copy lose to a fresh local state. The next ordinary save stores it. */
function ensureCountry() {
  if (!isCountry(G.profile.country)) G.profile.country = detectCountry();
  return G.profile.country;
}
function myCountry() { return isCountry(G.profile.country) ? G.profile.country : ensureCountry(); }

/* Emoji flag from regional indicator symbols; a globe when the country is unknown. */
function flagOf(cc) {
  if (!isCountry(cc) || cc === "UN" || !COUNTRY_EN[cc]) return "🌐";
  return String.fromCodePoint(0x1F1E6 + cc.charCodeAt(0) - 65, 0x1F1E6 + cc.charCodeAt(1) - 65);
}

/* Country name in the UI language (Intl.DisplayNames where the WebView has it), English otherwise. */
const countryNamers = {};
function countryName(cc) {
  if (!isCountry(cc) || !COUNTRY_EN[cc]) return t("unknownCountry");
  const lang = G.lang || "en";
  if (lang !== "en" && typeof Intl.DisplayNames === "function") {
    try {
      const namer = countryNamers[lang] || (countryNamers[lang] = new Intl.DisplayNames([lang], { type: "region" }));
      const name = namer.of(cc);
      if (name && name !== cc) return name;
    } catch (e) { /* unsupported locale */ }
  }
  return COUNTRY_EN[cc];
}

/* Shorter names for the Ranks tab, where long official names would be cut off. */
const COUNTRY_SHORT = {
  en: { AE: "UAE", US: "USA", GB: "UK", BA: "Bosnia", CD: "DR Congo", CF: "Central Africa", DO: "Dominican Rep.", PG: "Papua N. Guinea" },
  ar: { SA: "السعودية", AE: "الإمارات", US: "أمريكا", GB: "بريطانيا", CD: "الكونغو الديمقراطية", CF: "أفريقيا الوسطى" },
};
function countryShortName(cc) {
  const short = COUNTRY_SHORT[G.lang] || COUNTRY_SHORT.en;
  return (isCountry(cc) && short[cc]) || countryName(cc);
}

/* <option> list for the profile picker: unknown first, then every country by name in the UI language. */
function countryOptionsHtml() {
  const lang = G.lang || "en";
  const list = Object.keys(COUNTRY_EN).map((cc) => ({ cc, name: countryName(cc) }));
  list.sort((a, b) => a.name.localeCompare(b.name, lang));
  const opt = (cc, name) => '<option value="' + cc + '">' + flagOf(cc) + " " + name.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</option>";
  return opt("UN", t("unknownCountry")) + list.map((c) => opt(c.cc, c.name)).join("");
}
