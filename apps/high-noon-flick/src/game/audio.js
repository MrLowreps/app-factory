// 効果音も音楽もすべてその場で合成する（音源ファイルなし）
let held = false, ctx, master, sfx, mus, rev, noiseBuf, windGain;
const vol = { sfx: .8, mus: .55 };
export function initAudio() {
  if (ctx) { if (ctx.state !== 'running' && !held) ctx.resume(); return; }   // iPhone は電話などのあと interrupted になる
  ctx = new AudioContext(); ctx.resume(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
  master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
  sfx = ctx.createGain(); mus = ctx.createGain(); sfx.connect(master); mus.connect(master); sfx.gain.value = vol.sfx; mus.gain.value = vol.mus;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const L = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, L, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < L; i++) { const t = i / ctx.sampleRate; q[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < .09 ? .15 : 1) * .5; } }
  rev = ctx.createConvolver(); rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .5; rev.connect(rg); rg.connect(master);
  const w = ctx.createBufferSource(); w.buffer = noiseBuf; w.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.1;
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .11; lg.gain.value = 190; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
  windGain = ctx.createGain(); windGain.gain.value = .05; w.connect(f); f.connect(windGain); windGain.connect(sfx); w.start();
  setInterval(tick, 60);
}
export function setVolume(s, m) { vol.sfx = s; vol.mus = m; if (ctx) { sfx.gain.setTargetAtTime(s, ctx.currentTime, .05); mus.gain.setTargetAtTime(m, ctx.currentTime, .05); } }
export const setWind = v => { if (ctx) windGain.gain.setTargetAtTime(v, ctx.currentTime, .6); };
export const pauseAudio = p => { held = p; if (ctx) p ? ctx.suspend() : ctx.resume(); };
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function noise(t, dur, type, f0, f1, peak, q = .7, wet = 0, out = sfx, a = .001) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, peak, dur); s.connect(f); f.connect(g); g.connect(out);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); } s.start(t, Math.random()); s.stop(t + dur + .1);
}
function tone(t, type, f0, f1, dur, peak, wet = 0, out = sfx, a = .002) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); env(g, t, a, peak, dur);
  o.connect(g); g.connect(out); if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(rev); } o.start(t); o.stop(t + dur + .1);
}
const S = {
  shot(p = 1) { const t = ctx.currentTime; noise(t, .05, 'highpass', 2500, 900, .9); noise(t, .34, 'lowpass', 5200 * p, 180, 1.1, .6, .8); tone(t, 'sine', 170 * p, 38, .24, 1); tone(t, 'square', 90 * p, 40, .07, .25); },
  step(v = 1) { const t = ctx.currentTime; tone(t, 'sine', 105, 48, .09, .5 * v); noise(t, .07, 'lowpass', 900, 260, .32 * v); noise(t + .03, .12, 'bandpass', 2600, 1700, .07 * v, .8); for (let i = 0; i < 4; i++) tone(t + .05 + i * .028 + Math.random() * .01, 'sine', 4300 + Math.random() * 1900, 4200 + Math.random() * 1500, .16, .030 * v, .5); },
  thud(v = 1) { const t = ctx.currentTime; tone(t, 'sine', 88, 34, .20, .8 * v); noise(t, .10, 'lowpass', 520, 140, .55 * v); noise(t + .03, .26, 'bandpass', 1500, 700, .10 * v, .7); },
  enemyShot() { const t = ctx.currentTime; noise(t, .28, 'lowpass', 2600, 160, .8, .6, 1.1); tone(t, 'sine', 130, 40, .2, .6); },
  hurt() { const t = ctx.currentTime; tone(t, 'sine', 95, 32, .5, .9); noise(t, .2, 'lowpass', 700, 90, .7); },
  ricochet() { const t = ctx.currentTime + .03; tone(t, 'sine', 2600 + Math.random() * 900, 700, .45, .11, .8); tone(t, 'triangle', 3900, 1100, .3, .04, .6); },
  key(n = 0) { const t = ctx.currentTime; noise(t, .022, 'bandpass', 3300, 2400, .32, 2.5); tone(t, 'square', 420 + n * 26, 300 + n * 20, .03, .05); },
  cock() { const t = ctx.currentTime; for (const [d, f] of [[0, 1900], [.07, 1300]]) { noise(t + d, .035, 'bandpass', f, f * .8, .6, 4); tone(t + d, 'square', f * .3, f * .2, .025, .08); } },
  miss() { const t = ctx.currentTime; tone(t, 'square', 150, 90, .09, .16); noise(t, .06, 'bandpass', 700, 400, .3, 2); },
  glass() { const t = ctx.currentTime; noise(t, .16, 'highpass', 4200, 6500, .5, .7, .4); for (let i = 0; i < 9; i++) tone(t + Math.random() * .16, 'sine', 2300 + Math.random() * 4200, 2000 + Math.random() * 3500, .08 + Math.random() * .22, .07, .4); },
  can() { const t = ctx.currentTime; for (const f of [830, 1370, 2210, 3170]) tone(t, 'triangle', f, f * .97, .28, .09, .3); noise(t, .05, 'bandpass', 2400, 1600, .5, 2); },
  bell() { const t = ctx.currentTime; for (const [r, g, d] of [[.5, .16, 3.4], [1, .22, 2.6], [1.19, .12, 1.9], [1.5, .08, 1.5], [2.01, .08, 1.2], [2.74, .04, .7]]) tone(t, 'sine', 330 * r, 330 * r * .998, d, g, .5); },
  draw() { const t = ctx.currentTime; noise(t, .13, 'bandpass', 900, 3800, .45, 1.2); for (const f of [220, 277, 330, 440]) tone(t, 'sawtooth', f, f * 1.003, .5, .07, .6); tone(t, 'sine', 90, 45, .3, .7); },
  coin() { const t = ctx.currentTime; tone(t, 'square', 1320, 1320, .06, .05); tone(t + .06, 'square', 1980, 1980, .22, .05, .3); },
  deadeye() { const t = ctx.currentTime; tone(t, 'sine', 320, 55, 1.1, .5, .7); noise(t, .9, 'lowpass', 2400, 120, .35, 1, .5); },
  gauge() { const t = ctx.currentTime; [523, 659, 784].forEach((f, i) => tone(t + i * .06, 'triangle', f, f, .2, .13, .4)); },
  fanfare() { const t = ctx.currentTime; [[0, 392], [.14, 523], [.28, 659], [.42, 784], [.72, 659], [.86, 784]].forEach(([d, f]) => { tone(t + d, 'sawtooth', f, f, d > .8 ? .9 : .2, .08, .5); tone(t + d, 'square', f / 2, f / 2, d > .8 ? .9 : .2, .04, .4); }); },
  lose() { const t = ctx.currentTime; [[0, 294], [.3, 277], [.6, 262], [.9, 220]].forEach(([d, f]) => tone(t + d, 'triangle', f, f * .985, d > .8 ? 1.4 : .32, .2, .6)); },
  ui() { const t = ctx.currentTime; noise(t, .03, 'bandpass', 1500, 900, .3, 2); tone(t, 'triangle', 330, 260, .05, .1); },
  stamp() { const t = ctx.currentTime; tone(t, 'sine', 120, 45, .18, .8); noise(t, .08, 'lowpass', 1400, 300, .6); },
  whistle() { const t = ctx.currentTime; for (const f of [311, 370, 466, 554]) { tone(t, 'sawtooth', f * .97, f, .5, .05, .7, sfx, .08); tone(t + .62, 'sawtooth', f * .97, f * .96, 1.2, .05, .8, sfx, .08); } noise(t, 1.7, 'bandpass', 2400, 2000, .09, .8, .5, sfx, .06); },
  hoof(v = 1) { const t = ctx.currentTime; tone(t, 'sine', 150 + Math.random() * 30, 60, .07, .3 * v); noise(t, .04, 'bandpass', 900, 500, .2 * v, 1.5); },
  chuff() { const t = ctx.currentTime; noise(t, .13, 'bandpass', 700, 320, .13, .9); },
  heart() { const t = ctx.currentTime; tone(t, 'sine', 62, 40, .16, .8); tone(t + .2, 'sine', 55, 36, .18, .55); },
  tick() { const t = ctx.currentTime; noise(t, .02, 'bandpass', 2800, 2500, .5, 6); },
};
export const play = (n, ...a) => { if (ctx && ctx.state === 'running' && vol.sfx > 0) S[n]?.(...a); };

// ---- 音楽 ----  1小節8拍（8分音符）。数字は半音（D4=0）
const hz = n => 293.66 * 2 ** (n / 12);
const plucks = {};
function pluckBuf(n) {
  if (plucks[n]) return plucks[n]; const sr = ctx.sampleRate, N = Math.round(sr / hz(n)), len = sr * 1.6 | 0, b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), r = new Float32Array(N);
  for (let i = 0; i < N; i++) r[i] = (Math.random() * 2 - 1) * (.6 + .4 * Math.sin(i / N * Math.PI));
  for (let i = 0, p = 0; i < len; i++) { const q = (p + 1) % N; d[i] = r[p]; r[p] = (r[p] * .5 + r[q] * .5) * .9965; p = q; } return plucks[n] = b;
}
function pluck(t, n, g) { const s = ctx.createBufferSource(), a = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = pluckBuf(n); f.type = 'lowpass'; f.frequency.value = 3200; a.gain.value = g; s.connect(f); f.connect(a); a.connect(mus); const w = ctx.createGain(); w.gain.value = .35 * vol.mus; a.connect(w); w.connect(rev); s.start(t); s.stop(t + 1.6); }
function whistle(t, n, dur, g) {
  const o = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain(), a = ctx.createGain(), f = hz(n + 12); o.type = 'sine'; o.frequency.setValueAtTime(f * .965, t); o.frequency.exponentialRampToValueAtTime(f, t + .07);
  v.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * .012, t + Math.min(.4, dur)); v.connect(vg); vg.connect(o.frequency);
  a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(g, t + .06); a.gain.setValueAtTime(g, t + Math.max(.07, dur - .1)); a.gain.linearRampToValueAtTime(.0001, t + dur); o.connect(a); a.connect(mus);
  const w = ctx.createGain(); w.gain.value = .7 * vol.mus; a.connect(w); w.connect(rev); o.start(t); v.start(t); o.stop(t + dur + .05); v.stop(t + dur + .05);
}
const Dm = [-12, -5, 0, 3], C = [-14, -7, -2, 2], Bb = [-16, -9, -4, 0], Am = [-17, -10, -5, -1], F = [-9, -5, 3, 7], Gm = [-7, 0, 3, 7];
const SONGS = {
  title: { bpm: 92, chords: [Dm, Dm, C, Dm, Bb, F, Am, Dm], gallop: .5, mel: [[0, 7, 3], [3, 5, 1], [4, 3, 4], [8, 0, 2], [10, 3, 2], [12, 5, 4], [16, 2, 3], [19, 0, 1], [20, -2, 4], [24, 0, 7], [32, 12, 3], [35, 10, 1], [36, 8, 4], [40, 7, 2], [42, 3, 2], [44, 7, 4], [48, 5, 2], [50, 4, 2], [52, 1, 4], [56, 0, 7]] },
  duel: { bpm: 60, chords: [Dm, Dm, Bb, Am], sparse: true, mel: [[4, 0, 3], [12, 1, 3], [20, -4, 3], [28, 1, 3]] },
  fight: { bpm: 126, chords: [Dm, Dm, C, C, Bb, Bb, Am, Am], gallop: 1, mel: [[0, 0, 2], [2, 3, 2], [4, 7, 4], [16, 5, 2], [18, 2, 2], [20, -2, 4], [32, 0, 2], [34, 3, 2], [36, 8, 4], [48, 7, 2], [50, 4, 2], [52, 1, 4]] },
  range: { bpm: 112, chords: [F, F, C, F, Gm, F, C, F], gallop: .7, mel: [[0, 7, 1], [1, 10, 1], [2, 12, 2], [4, 10, 2], [6, 7, 2], [16, 5, 1], [17, 7, 1], [18, 10, 2], [20, 7, 4], [32, 12, 1], [33, 15, 1], [34, 12, 2], [36, 10, 2], [38, 8, 2], [48, 5, 1], [49, 7, 1], [50, 5, 2], [52, 3, 4]] },
  chase: { bpm: 150, chords: [Dm, Dm, F, C, Dm, Dm, Bb, Am], gallop: 1.2, mel: [[0, 12, 3], [3, 10, 1], [4, 7, 4], [16, 7, 3], [19, 10, 1], [20, 10, 4], [32, 12, 3], [35, 15, 1], [36, 12, 4], [48, 8, 3], [51, 7, 1], [52, 4, 4]] },
  calm: { bpm: 80, chords: [F, C, Dm, Bb], mel: [[0, 7, 4], [12, 5, 3], [16, 3, 6], [26, 0, 4]] },
};
let song = null, step = 0, nextT = 0;
export function music(name) { if (song === (SONGS[name] || null)) return; song = SONGS[name] || null; step = 0; nextT = ctx ? ctx.currentTime + .15 : 0; }
function tick() {
  if (!song || ctx.state !== 'running') return; const d8 = 60 / song.bpm / 2; if (nextT < ctx.currentTime - .3) nextT = ctx.currentTime + .05;
  while (nextT < ctx.currentTime + .22) {
    const L = song.chords.length * 8, s = step % L, ch = song.chords[s >> 3], b = s & 7, t = nextT;
    if (song.sparse) { if (b === 0) { pluck(t, ch[0], .5); tone(t, 'sine', 55, 40, .5, .35, .3, mus); } if (b === 3) pluck(t, ch[2], .2); if (b === 6) pluck(t, ch[1], .22); }
    else {
      const pat = [0, 2, 3, 2, 1, 2, 3, 2]; pluck(t, ch[pat[b]], b % 4 === 0 ? .42 : .22); if (b % 2 === 0 && song.gallop) pluck(t + d8 / 2, ch[3], .09);
      if (song.gallop) { const g = song.gallop; if (b % 4 === 0) tone(t, 'sine', 100, 42, .13, .42 * g, 0, mus); noise(t, .03, 'highpass', 6000, 7000, (b % 2 ? .045 : .08) * g, .7, 0, mus); if (b % 2) noise(t + d8 / 2, .025, 'highpass', 6000, 7000, .05 * g, .7, 0, mus); if (b % 4 === 2) noise(t, .09, 'bandpass', 1700, 1000, .17 * g, .8, .2, mus); }
    }
    const loop = Math.floor(step / L); if (loop % 3 !== 2) for (const [at, n, len] of song.mel) if (at === s) whistle(t, n, len * d8 * .96, .115);
    step++; nextT += d8;
  }
}
