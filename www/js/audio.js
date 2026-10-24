/* Music and jingles: MP3 files in www/audio, decoded with Web Audio after the first tap.
   Short UI blips are synthesised in game.js (sfx). */
const BGM_FRAMES = 2247930;   // samples in the original music loop (44.1 kHz)
const MP3_DELAY = 1105;       // encoder delay: loop past it so the music repeats without a gap

let audioCtx = null, audioStarted = false;
let winAudioBuffer = null, unlockAudioBuffer = null, bgmBuffer = null, bgmSource = null, bgmGain = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function loadSound(url, done) {
  fetch(url)
    .then((r) => r.arrayBuffer())
    .then((bytes) => getAudioCtx().decodeAudioData(bytes))
    .then(done)
    .catch((e) => console.warn("Sound failed to load:", url, e));
}

function initAudio() {
  if (audioStarted) return;
  audioStarted = true;
  loadSound("audio/win.mp3", (b) => { winAudioBuffer = b; });
  loadSound("audio/unlock.mp3", (b) => { unlockAudioBuffer = b; });
  loadSound("audio/bgm.mp3", (b) => { bgmBuffer = b; });
}

function playBuf(buf) {
  if (!buf) return;
  const ctx = getAudioCtx();
  if (ctx.state === "suspended") ctx.resume();
  const s = ctx.createBufferSource();
  s.buffer = buf; s.connect(ctx.destination); s.start(0);
}

function playWinSfx() { if (soundSettings.sfx) playBuf(winAudioBuffer); }
function playUnlockSfx() { if (soundSettings.sfx) playBuf(unlockAudioBuffer); }

function startBgm() {
  if (!bgmBuffer || !soundSettings.bgm) return;
  stopBgm();
  const ctx = getAudioCtx();
  if (ctx.state === "suspended") ctx.resume();
  bgmGain = ctx.createGain();
  bgmGain.gain.value = soundSettings.volume;
  bgmGain.connect(ctx.destination);
  bgmSource = ctx.createBufferSource();
  bgmSource.buffer = bgmBuffer;
  bgmSource.loop = true;
  bgmSource.loopStart = MP3_DELAY / 44100;
  bgmSource.loopEnd = Math.min(bgmBuffer.duration, (MP3_DELAY + BGM_FRAMES) / 44100);
  bgmSource.connect(bgmGain);
  bgmSource.start(0, bgmSource.loopStart);
}

function stopBgm() {
  if (!bgmSource) return;
  try { bgmSource.stop(); } catch (e) { /* already stopped */ }
  bgmSource = null;
}
