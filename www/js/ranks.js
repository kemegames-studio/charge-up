/* World ranks: podium for the top three, then a list. Data comes from fetchLeaderboard() in cloud-save.js. */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const Ranks = {
  render() {
    const body = document.getElementById("ranksBody");
    body.innerHTML = '<p class="rank-note">' + t("loading") + "</p>";
    fetchLeaderboard((rows, myUid, online) => {
      if (UI.current !== "ranks") return;
      body.innerHTML = this.html(rows.slice(0, 50), myUid, online);
      const retry = body.querySelector(".rank-retry");
      if (retry) retry.addEventListener("click", () => this.render());
    });
  },

  html(rows, myUid, online) {
    const top = [rows[1], rows[0], rows[2]];
    let h = '<div class="podium">';
    top.forEach((p, i) => {
      const place = [2, 1, 3][i];
      h += '<div class="pod p' + place + (p ? "" : " empty") + '">' +
        (place === 1 ? '<svg class="crown" viewBox="0 0 24 24"><use href="#i-crown"/></svg>' : "") +
        '<div class="av-ring">' + (p ? avatarHtml(p.avatar) : "") + "</div>" +
        '<span class="pod-name">' + (p ? esc(p.uid === myUid ? t("you") : p.name) : "—") + "</span>" +
        '<span class="pod-xp">' + (p ? p.xp.toLocaleString() + " " + t("xp") : "0 " + t("xp")) + "</span>" +
        '<div class="pod-block">' + place + "</div></div>";
    });
    h += '</div><div class="rank-list">';
    rows.slice(3).forEach((p, i) => {
      h += '<div class="card rank-row' + (p.uid === myUid ? " me" : "") + '"><span class="n">' + (i + 4) + "</span>" +
        '<span class="rank-av">' + avatarHtml(p.avatar) + '</span><span class="nm">' + esc(p.name) + "</span>" +
        '<span class="xp">' + p.xp.toLocaleString() + " " + t("xp") + "</span></div>";
    });
    h += "</div>";
    if (!online) h += '<p class="rank-note">' + t("offline") + '</p><button class="pill blue rank-retry">' + t("retry") + "</button>";
    return h;
  },
};
