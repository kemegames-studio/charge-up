/* Ranks: WORLD and COUNTRY tabs, a podium for the top three, then a list. Data comes from fetchLeaderboard()
   in cloud-save.js; flags and country names from countries.js. */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const Ranks = {
  tab: "world",          // "world" or "country", remembered while the app is open
  bound: false,

  render(fresh) {
    this.paintTabs();
    const body = document.getElementById("ranksBody");
    const tab = this.tab;
    if (tab === "country" && myCountry() === "UN") {   // no country yet: ask for one instead of a board
      body.innerHTML = '<p class="rank-note">' + t("pickCountryNote") + "</p>" +
        '<button class="pill blue rank-retry rank-pick">' + t("chooseCountry") + "</button>";
      body.querySelector(".rank-pick").addEventListener("click", () => UI.openProfile());
      return;
    }
    body.innerHTML = '<p class="rank-note">' + t("loading") + "</p>";
    fetchLeaderboard(tab, (rows, myUid, online, info) => {
      if (UI.current !== "ranks" || this.tab !== tab) return;
      body.innerHTML = this.html(rows, myUid, online, info);
      const retry = body.querySelector(".rank-retry");
      if (retry) retry.addEventListener("click", () => this.render(true));
    }, fresh);
  },

  paintTabs() {
    const box = document.getElementById("rankTabs");
    if (!this.bound) {
      this.bound = true;
      box.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", () => {
        if (this.tab === b.dataset.scope) return;
        this.tab = b.dataset.scope;
        this.render();
      }));
    }
    const cc = myCountry();
    const label = (flag, text) => '<i class="flag">' + flag + '</i><span class="lbl">' + esc(text) + "</span>";
    const texts = { world: t("rankWorld"), country: cc === "UN" ? t("rankCountry") : countryShortName(cc).toUpperCase() };
    box.querySelector('[data-scope="world"]').innerHTML = label(flagOf("UN"), texts.world);
    box.querySelector('[data-scope="country"]').innerHTML = label(flagOf(cc), texts.country);
    box.querySelectorAll("[data-scope]").forEach((b) => {
      const on = b.dataset.scope === this.tab, len = texts[b.dataset.scope].length;
      b.classList.toggle("long", len > 10 && len <= 14);   // long country names get a smaller font before the ellipsis
      b.classList.toggle("xlong", len > 14);
      b.classList.toggle("sel", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
  },

  /* rows: [{uid, name, avatar, country, xp}], best first. info.pinned: the player's row when outside the top 50. */
  html(rows, myUid, online, info) {
    const pinned = info && info.pinned;
    const flag = (p) => '<i class="flag">' + flagOf(p.country) + "</i>";
    const top = [rows[1], rows[0], rows[2]];
    let h = '<div class="podium">';
    top.forEach((p, i) => {
      const place = [2, 1, 3][i];
      h += '<div class="pod p' + place + (p ? "" : " empty") + '">' +
        (place === 1 ? '<svg class="crown" viewBox="0 0 24 24"><use href="#i-crown"/></svg>' : "") +
        '<div class="av-ring">' + (p ? avatarHtml(p.avatar) : "") + "</div>" +
        '<span class="pod-name">' + (p ? flag(p) + '<span class="nm-txt">' + esc(p.uid === myUid ? t("you") : p.name) + "</span>" : "—") + "</span>" +
        '<span class="pod-xp">' + (p ? p.xp.toLocaleString() + " " + t("xp") : "0 " + t("xp")) + "</span>" +
        '<div class="pod-block">' + place + "</div></div>";
    });
    const row = (p, n, extra, name) => '<div class="card rank-row' + extra + '"><span class="n">' + n + "</span>" +
      '<span class="rank-av">' + avatarHtml(p.avatar) + '</span><span class="nm">' + flag(p) + esc(name) + "</span>" +
      '<span class="xp">' + p.xp.toLocaleString() + " " + t("xp") + "</span></div>";
    h += '</div><div class="rank-list">';
    rows.slice(3, 50).forEach((p, i) => { h += row(p, i + 4, p.uid === myUid ? " me" : "", p.name); });
    if (pinned) h += '<div class="rank-gap" aria-hidden="true"><i></i><i></i><i></i></div>' + row(pinned, "50+", " me pinned", t("you"));
    h += "</div>";
    if (!online) h += '<p class="rank-note">' + t("offline") + '</p><button class="pill blue rank-retry">' + t("retry") + "</button>";
    return h;
  },
};
