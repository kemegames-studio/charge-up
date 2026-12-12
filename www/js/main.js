/* Boot: load the save, show the splash, then open home (or the guided first level on a first launch). */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const SPLASH_MS = 4000;

/* Audio can only start after a tap (browser autoplay rules). */
function startMusic() {
  initAudio();
  setMusic(UI.current === "game" ? "game" : "home");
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

  /* The splash stays up for SPLASH_MS while the board art and fonts load behind it. */
  const fill = document.getElementById("loaderFill");
  fill.style.transition = "width " + (SPLASH_MS - 300) + "ms linear";
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = "100%"; }));
  await Promise.all([loadSprites(), document.fonts ? document.fonts.ready : null, wait(SPLASH_MS)]);
  if (G.seen.tutorial) UI.show("home");
  else if (!G.seen.intro) Intro.open();   // first launch: welcome cards, then the guided first level
  else if (startLevel(0) === false) UI.show("home");
  initAds();
  Billing.onChange(() => { if (UI.current === "shop") Shop.render(); UI.refreshFloats && UI.refreshFloats(); });   // prices loaded / items delivered
  Billing.init();
});
