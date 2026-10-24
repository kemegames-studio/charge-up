/* Build the game's audio from WAVs in Desktop\Audio: music as stereo MP3, effects trimmed, faded and mono.
   Uses lamejs from the Save the Cat project (pure JS, no ffmpeg on this machine).

       node art/tools/audio_build.cjs
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = 'C:/Users/walee/Desktop/Audio';
const OUT = path.resolve(__dirname, '../../www/audio');
const sandbox = {};
vm.runInNewContext(fs.readFileSync('C:/Users/walee/Documents/save-the-cat/game/node_modules/lamejs/lame.all.js', 'utf8') + '\n;this.lamejs = lamejs;', sandbox);
const lamejs = sandbox.lamejs;

// out name -> [source file, start s, max length s (0 = all), fade-out s, gain, kbps]
const JOBS = {
  'music-home': ['medieval fantasy casual game loop”, “kingdom happy loop”.wav', 0, 0, 0, 0.8, 128],   // 96 s at 120 BPM, loops on the bar
  'music-game': ['Game play music.wav', 0, 0, 0, 1, 128],
  'sfx/tap': ['ui button click wood”, “game tap”.wav', 0, 0.35, 0.05, 0.9, 64],
  'sfx/open': ['ui pop open whoosh.wav', 0, 0.6, 0.15, 0.8, 64],
  'sfx/close': ['Pop-up UI Close.wav', 0, 0.8, 0.2, 0.8, 64],
  'sfx/connect': ['star collect chime” (pick 1, I can pitch it.wav', 0, 1.0, 0.3, 0.9, 64],
  'sfx/star': ['star collect chime” (pick 1, I can pitch it.wav', 0, 1.0, 0.3, 1, 64],
  'sfx/win': ['victory fanfare short game”, “level complete jingle”.wav', 0, 4.4, 0.5, 1, 96],
  'sfx/fail': ['game over short fail jingle”, “lose trombone cartoon.wav', 0, 4.2, 0.6, 1, 96],
  'sfx/heart': ['lose life heart break.wav', 0, 2.2, 0.6, 0.9, 64],
  'sfx/coins': ['coins pile reward.wav', 0, 2.0, 0.5, 0.9, 64],
  'sfx/coin': ['Collect Coin.wav', 0, 1.2, 0.3, 0.9, 64],
  'sfx/purchase': ['Purchase Cash Sound.wav', 0, 1.8, 0.5, 0.9, 64],
  'sfx/reward': ['reward claim sparkle.wav', 0, 2.5, 0.8, 0.9, 64],
  'sfx/chest': ['treasure chest open.wav', 0, 2.6, 0.8, 0.9, 64],
  'sfx/unlock': ['magic unlock reward fanfare.wav', 0, 3.1, 0.6, 0.9, 64],
  'sfx/charge': ['power up charge.wav', 0, 2.0, 0.5, 0.85, 64],
  'sfx/freeze': ['ice glass shatter game.wav', 0, 1.6, 0.5, 0.85, 64],
  'sfx/blast': ['cartoon explosion game.wav', 0, 1.6, 0.6, 0.8, 64],
  'sfx/hop': ['whoosh fall cartoon”.wav', 0, 1.0, 0.3, 0.8, 64],
  'sfx/error': ['warning buzz cartoon.wav', 0, 0.55, 0.15, 0.6, 64],
  'sfx/swoosh': ['Transition Swoosh.wav', 0, 1.2, 0.4, 0.7, 64],
};

function readWav(file) {
  const buf = fs.readFileSync(file);
  let off = 12, ch = 2, rate = 44100, bits = 16, data = null;
  while (off < buf.length) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') { ch = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); bits = buf.readUInt16LE(off + 22); }
    if (id === 'data') { data = buf.subarray(off + 8, Math.min(buf.length, off + 8 + size)); break; }
    off += 8 + size + (size & 1);
  }
  const bps = bits / 8, frames = Math.floor(data.length / (bps * ch));
  const read = (i) => (bits === 24 ? data.readIntLE(i, 3) / 8388608 : data.readInt16LE(i) / 32768);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const b = f * bps * ch;
    L[f] = read(b); R[f] = ch > 1 ? read(b + bps) : L[f];
  }
  return { L, R, rate };
}

function encode(channels, rate, kbps) {
  const toI16 = (a) => Int16Array.from(a, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
  const pcm = channels.map(toI16);
  const enc = new lamejs.Mp3Encoder(pcm.length, rate, kbps);
  const chunks = [];
  for (let i = 0; i < pcm[0].length; i += 1152) {
    const parts = pcm.map((c) => c.subarray(i, i + 1152));
    const out = pcm.length === 2 ? enc.encodeBuffer(parts[0], parts[1]) : enc.encodeBuffer(parts[0]);
    if (out.length) chunks.push(Buffer.from(out));
  }
  chunks.push(Buffer.from(enc.flush()));
  return Buffer.concat(chunks);
}

fs.mkdirSync(path.join(OUT, 'sfx'), { recursive: true });
const info = {};
for (const [name, [file, start, len, fade, gain, kbps]] of Object.entries(JOBS)) {
  const { L, R, rate } = readWav(path.join(SRC, file));
  const a = Math.floor(start * rate);
  const b = len ? Math.min(L.length, a + Math.floor(len * rate)) : L.length;
  const fadeN = Math.floor(fade * rate);
  const isMusic = name.startsWith('music');
  const left = L.slice(a, b), right = R.slice(a, b);
  for (let i = 0; i < left.length; i++) {
    const k = fadeN && i > left.length - fadeN ? (left.length - i) / fadeN : 1;
    left[i] *= gain * k; right[i] *= gain * k;
  }
  const channels = isMusic ? [left, right] : [Float32Array.from(left, (v, i) => (v + right[i]) / 2)];
  const mp3 = encode(channels, rate, kbps);
  fs.writeFileSync(path.join(OUT, name + '.mp3'), mp3);
  info[name] = { frames: left.length, rate };
  console.log(name.padEnd(16), (left.length / rate).toFixed(2) + 's', (mp3.length / 1024).toFixed(0) + ' KB');
}
fs.writeFileSync(path.join(__dirname, 'audio_frames.json'), JSON.stringify(info, null, 1));
