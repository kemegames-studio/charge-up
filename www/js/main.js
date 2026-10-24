/* Boot: load the save, play the two splash screens, then open home. */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/* Music can only start after a tap (browser autoplay rules) and once audio.js has decoded the loop. */
function startMusic() {
  if (!soundSettings.bgm || typeof initAudio !== "function") return;
  initAudio();
  let tries = 0;
  (function go() {
    if (bgmBuffer) startBgm();
    else if (tries++ < 40) setTimeout(go, 250);
  })();
}

window.addEventListener("load", async () => {
  loadLocal();
  applyStrings();
  initGame();
  UI.init();
  initCloud();
  document.addEventListener("pointerdown", function first() {
    document.removeEventListener("pointerdown", first);
    startMusic();
  });

  const sprites = loadSprites();
  await wait(1300);
  UI.show("splash");
  const fill = document.getElementById("loaderFill");
  requestAnimationFrame(() => { fill.style.width = "65%"; });
  await Promise.all([sprites, document.fonts ? document.fonts.ready : null, wait(900)]);
  fill.style.width = "100%";
  await wait(350);
  UI.show("home");
});
