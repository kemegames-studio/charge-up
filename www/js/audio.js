/* Music and sound effects (MP3 files in www/audio, built by art/tools/audio_build.cjs).
   Two music loops crossfade: "home" on the menus, "game" while a level is open. */
const MP3_DELAY = 1105;   // encoder delay: loop past it so the music repeats without a gap
const MUSIC = {
  home: { url: "audio/music-home.mp3", frames: 4233600 },
  game: { url: "audio/music-game.mp3", frames: 3763847 },
};
const MUSIC_GAIN = 0.4, SFX_GAIN = 0.8;
const SFX_FILES = ["tap", "open", "close", "connect", "star", "win", "fail", "heart", "coins", "coin", "purchase",
  "reward", "chest", "unlock", "charge", "freeze", "blast", "hop", "error", "swoosh"];

let audioCtx = null, audioStarted = false;
const buffers = {};                       // name -> AudioBuffer (music tracks and effects)
const music = { want: null, playing: null, source: null, gain: null };

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function loadSound(name, url) {
  return fetch(url)
    .then((r) => r.arrayBuffer())
    .then((bytes) => getAudioCtx().decodeAudioData(bytes))
    .then((b) => { buffers[name] = b; })
    .catch((e) => console.warn("Sound failed to load:", url, e));
}

/* Called on the first tap (browsers only allow audio after a user gesture). */
function initAudio() {
  if (audioStarted) return;
  audioStarted = true;
  for (const k in MUSIC) loadSound("music-" + k, MUSIC[k].url).then(() => { if (music.want === k) setMusic(k); });
  SFX_FILES.forEach((n) => loadSound(n, "audio/sfx/" + n + ".mp3"));
}

/* Switch the music loop ("home" or "game"), fading the old one out. */
function setMusic(track) {
  music.want = track;
  if (!soundSettings.bgm || !audioStarted) return;
  const buf = buffers["music-" + track];
  if (!buf || (music.playing === track && music.source)) return;
  const ac = getAudioCtx(), now = ac.currentTime;
  stopBgm(0.6);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(MUSIC_GAIN, now + 0.8);
  gain.connect(ac.destination);
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.loopStart = MP3_DELAY / 44100;
  src.loopEnd = Math.min(buf.duration, (MP3_DELAY + MUSIC[track].frames) / 44100);
  src.connect(gain);
  src.start(0, src.loopStart);
  Object.assign(music, { playing: track, source: src, gain });
}

function stopBgm(fade) {
  if (!music.source) return;
  const ac = getAudioCtx(), now = ac.currentTime, src = music.source, g = music.gain;
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(g.gain.value, now);
  g.gain.linearRampToValueAtTime(0, now + (fade || 0.05));
  try { src.stop(now + (fade || 0.05) + 0.05); } catch (e) { /* already stopped */ }
  Object.assign(music, { playing: null, source: null, gain: null });
}

/* One-shot effect: a sample if it is loaded, otherwise a short synthesised blip. */
function sfx(name, rate) {
  if (!soundSettings.sfx || !audioStarted) return;
  try {
    const ac = getAudioCtx();
    const buf = buffers[name];
    if (buf) {
      const s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = buf;
      if (rate) s.playbackRate.value = rate;
      g.gain.value = SFX_GAIN;
      s.connect(g); g.connect(ac.destination); s.start(0);
      return;
    }
    const blip = { pick: ["sine", 520, 700, 0.06, 0.07], step: ["sine", 700, 760, 0.025, 0.04] }[name];
    if (!blip) return;
    const [type, f0, f1, vol, dur] = blip, now = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.connect(g); g.connect(ac.destination);
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.start(now); o.stop(now + dur + 0.02);
  } catch (e) { /* audio unavailable */ }
}
