/* Shop: power-ups bought with coins, plus the real-money offers sold through Google Play Billing (billing.js). */
const COIN_PACKS = [
  { coins: 100, price: "$0.99" },
  { coins: 250, price: "$1.99" },
  { coins: 600, price: "$3.99", bonus: 50 },
  { coins: 1400, price: "$7.99", bonus: 200, tag: "popular" },
  { coins: 3000, price: "$14.99", bonus: 500 },
  { coins: 7000, price: "$29.99", bonus: 2000, tag: "bestValue" },
];
const NO_ADS_PRICE = "$1.99";

/* No pack art yet? Stack coin icons: more coins for bigger packs. */
const PILE_LAYOUT = [
  [[4.5, 2.5]],
  [[1.5, 3.5], [7.5, 2]],
  [[0, 4], [4.5, 1.5], [9, 4]],
  [[0, 5], [4.5, 2], [9, 5], [4.5, 5.5]],
  [[0, 5], [3, 1], [6, 1], [9, 5], [4.5, 5]],
  [[0, 5], [3, 1.5], [6, 1.5], [9, 5], [2, 4.5], [7, 4.5]],
];

const Shop = {
  render() {
    const body = document.getElementById("shopBody");
    const coin = '<img src="img/icons/coin.webp" alt="">';
    let html = '<h2 class="sec-title">' + t("specialOffer") + "</h2>" +
      '<div class="card offer-card">' + noAdsBadge() +
      '<div class="txt"><b>' + t("noAds") + "</b><small>" + t("noAdsSub") + "</small></div>" +
      (Billing.owned("no_ads") || G.noAds ? '<button class="pill green sm" disabled>' + t("owned2") + "</button></div>"
        : '<button class="pill green sm" data-product="no_ads">' + Billing.price("no_ads") + "</button></div>");

    html += '<h2 class="sec-title">' + t("powerups") + '</h2><div class="shop-grid2">';
    ["hint", "powerbank", "freeze", "bomb"].forEach((type) => {
      html += '<div class="card pu-card"><div class="disc"><img src="img/pu/' + type + '.webp" alt=""></div>' +
        "<b>" + t("pu_" + type) + "</b><small>" + t("owned", { n: G.pu[type] }) + "</small>" +
        '<button class="pill green sm coin-price" data-buy="' + type + '"><i>' + coin + "<b>" + PU_PRICE[type] + "</b></i></button></div>";
    });
    html += "</div>";

    html += '<h2 class="sec-title">' + t("coins") + '</h2><div class="shop-grid3">';
    COIN_PACKS.forEach((p, i) => {
      const art = '<img class="art" src="img/shop/coins-' + (i + 1) + '.webp" alt="" onerror="this.replaceWith(Shop.pile(' + i + '))">';
      html += '<div class="card pack' + (p.tag === "bestValue" ? " best" : "") + '">' +
        (p.tag ? '<span class="tag">' + t(p.tag) + "</span>" : "") +
        '<div class="pile">' + art + "</div>" +
        "<b>" + p.coins.toLocaleString() + '</b><span class="bonus">' + (p.bonus ? "+" + p.bonus + " bonus" : "") + "</span>" +
        '<button class="pill green sm" data-product="' + COIN_PRODUCT_IDS[i] + '">' + Billing.price(COIN_PRODUCT_IDS[i]) + "</button></div>";
    });
    html += "</div>";
    body.innerHTML = html;

    body.querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => UI.openBuy(b.dataset.buy)));
    body.querySelectorAll("[data-product]").forEach((b) => b.addEventListener("click", () => Billing.buy(b.dataset.product)));
  },

  pile(i) {
    const frag = document.createDocumentFragment();
    PILE_LAYOUT[i].forEach(([x, y]) => {
      const im = new Image();
      im.src = "img/icons/coin.webp"; im.alt = "";
      im.style.left = x + "cqw"; im.style.top = y + "cqw";
      frag.appendChild(im);
    });
    return frag;
  },
};

function noAdsBadge() {
  return '<svg class="noads-badge" viewBox="0 0 64 64" aria-hidden="true">' +
    '<circle cx="32" cy="32" r="29" fill="#fff" stroke="#1A2456" stroke-width="3"/>' +
    '<circle cx="32" cy="32" r="23" fill="none" stroke="#FF4757" stroke-width="7"/>' +
    '<text x="32" y="40" text-anchor="middle" font-family="Lilita One, sans-serif" font-size="22" fill="#1A2456">AD</text>' +
    '<line x1="16" y1="48" x2="48" y2="16" stroke="#FF4757" stroke-width="7" stroke-linecap="round"/></svg>';
}
