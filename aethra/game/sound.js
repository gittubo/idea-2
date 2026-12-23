// All sound is made live with WebAudio, so there are no audio files to load.
let ac = null, out, music, beatG, padG, noiseB, eng = null, next = 0, stepN = 0, muted = false, where = 'core';
const now = () => ac.currentTime;
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(f0, f1, d, { type = 'sine', v = 0.2, a = 0.005, t = now(), to = out } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  env(g, t, a, v, d); o.connect(g).connect(to); o.start(t); o.stop(t + a + d + 0.05);
}
function hiss(d, f, { type = 'bandpass', v = 0.2, f1 = f, q = 0.8, a = 0.004, t = now(), to = out } = {}) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
  env(g, t, a, v, d); s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + a + d + 0.05);
}
const note = (s, v, d, t, type = 'sine', base = 440) => { const f = base * 2 ** (s / 12); tone(f, f, d, { type, v, t }); };
const FX = {
  step: k => hiss(k ? 0.11 : 0.06, k ? 2600 : 900, { v: k ? 0.035 : 0.05, q: 0.6 }),
  jump: () => hiss(0.16, 500, { f1: 1200, v: 0.07 }),
  land: () => hiss(0.1, 300, { type: 'lowpass', v: 0.22 }),
  dash: () => hiss(0.32, 700, { f1: 3400, v: 0.16 }),
  fire: () => { hiss(0.4, 900, { f1: 240, v: 0.3 }); tone(210, 60, 0.3, { v: 0.2 }); },
  ice: () => { hiss(0.3, 5200, { f1: 2600, v: 0.13, q: 3 }); tone(1900, 900, 0.3, { v: 0.06 }); },
  bolt: () => { for (let i = 0; i < 5; i++) hiss(0.05, 1800 + Math.random() * 3500, { v: 0.24, t: now() + i * 0.028 }); tone(120, 50, 0.25, { type: 'sawtooth', v: 0.12 }); },
  boom: (k = 0.5) => { hiss(0.7 + k, 700, { type: 'lowpass', f1: 60, v: 0.35 + k * 0.4 }); tone(110, 28, 0.6 + k * 0.6, { v: 0.35 + k * 0.3 }); },
  zap: () => tone(900, 180, 0.16, { type: 'square', v: 0.035 }),
  hit: () => tone(1500, 1100, 0.05, { type: 'triangle', v: 0.09 }),
  hurt: () => { hiss(0.16, 420, { type: 'lowpass', v: 0.4 }); tone(150, 70, 0.18, { v: 0.2 }); },
  chime: (n = 1) => [0, 7, 12].forEach((s, i) => note(s + n * 2, 0.09, 0.9, now() + i * 0.08)),
  win: () => [0, 4, 7, 12, 16, 19].forEach((s, i) => note(s, 0.12, 1.1, now() + i * 0.11, 'triangle', 330)),
  gate: () => { hiss(1, 300, { f1: 2600, v: 0.22, a: 0.3 }); tone(90, 380, 1, { v: 0.14, a: 0.2 }); },
  alarm: () => [0, 0.35].forEach(d => tone(196, 174, 0.3, { type: 'sawtooth', v: 0.07, t: now() + d })),
  beep: () => tone(520, 520, 0.16, { v: 0.16 }),
  go: () => tone(1040, 1040, 0.5, { v: 0.18 })
};
const CH = {
  core: [[57, 64, 69, 72], [53, 60, 65, 72], [48, 55, 64, 67], [55, 62, 67, 71]], veladara: [[50, 57, 62, 66], [55, 59, 62, 69], [47, 54, 62, 66], [57, 61, 64, 69]],
  oblivion: [[38, 45, 50, 53], [36, 43, 50, 51]], velocity: [[45, 52, 57, 60], [41, 48, 57, 60]]
}, hz = n => 440 * 2 ** ((n - 69) / 12);
let bar = 0, barAt = 0;
function schedule() { // slow chords everywhere, and the dance beat on the plaza
  while (barAt < now() + 0.5) {
    const t = Math.max(now(), barAt), c = CH[where][bar++ % CH[where].length];
    for (const n of c) for (const d of [-3, 3]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz(n); o.detune.value = d; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.02, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 8.6); o.connect(g).connect(padG); o.start(t); o.stop(t + 8.8); }
    barAt = t + 7;
  }
  while (next < now() + 0.25) {
    if (next < now()) next = now() + 0.05;
    const s = stepN++ % 32, t = next, low = s > 15 ? -4 : 0, to = beatG; next += 60 / 118 / 4; if (beatG.gain.value < 0.01) continue;
    if (s % 4 === 0) tone(130, 42, 0.2, { v: 0.6, t, to });
    if (s % 4 === 2) hiss(0.05, 8000, { type: 'highpass', v: 0.12, t, to });
    if (s % 8 === 4) hiss(0.13, 1900, { v: 0.24, t, to });
    const b = [33, 33, 0, 36, 0, 33, 0, 40][s % 8]; if (b) tone(hz(b + low), hz(b + low), 0.14, { type: 'sawtooth', v: 0.13, t, to });
    if ([0, 3, 6, 10, 13].includes(s % 16)) for (const n of [57, 60, 64]) tone(hz(n + low), hz(n + low), 0.16, { type: 'triangle', v: 0.07, t, to });
  }
}
export const Sound = {
  start() {
    if (ac) { ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; return; } // no audio on this device: play silently
    const cmp = ac.createDynamicsCompressor(), lp = ac.createBiquadFilter(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(cmp).connect(ac.destination);
    music = ac.createGain(); music.gain.value = 0.9; music.connect(out); lp.type = 'lowpass'; lp.frequency.value = 1500; padG = ac.createGain(); padG.connect(lp).connect(music); beatG = ac.createGain(); beatG.gain.value = 0; beatG.connect(music);
    noiseB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    next = barAt = now() + 0.1; setInterval(schedule, 100); document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
  },
  mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : 0.8, now(), 0.05); },
  place(id) { where = id; if (ac) { beatG.gain.setTargetAtTime(0, now(), 0.2); barAt = Math.min(barAt, now() + 1); } },
  play(n, k) { if (ac && !muted && FX[n]) FX[n](k); },
  beat(v) { if (ac) beatG.gain.setTargetAtTime(v * v * 0.55, now(), 0.15); },
  engine(on) {
    if (!ac) return;
    if (on && !eng) { const g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.05; const o = ['sawtooth', 'square', 'sawtooth'].map((t, i) => { const x = ac.createOscillator(), y = ac.createGain(); x.type = t; x.detune.value = [0, 7, -9][i]; y.gain.value = [0.5, 0.2, 0.5][i]; x.connect(y).connect(f); x.start(); return x; }); f.connect(g).connect(out); eng = { g, f, o }; }
    else if (!on && eng) { const e = eng; eng = null; e.g.gain.setTargetAtTime(0, now(), 0.1); setTimeout(() => e.o.forEach(o => o.stop()), 600); }
  },
  rev(v, gas, boost) { // five gears: the note climbs, then drops at each change
    if (!eng) return; const gear = Math.min(5, Math.floor(v / 11)), r = 0.35 + 0.65 * ((v - gear * 11) / 11) * (gear ? 0.75 : 1) + (gear ? 0.2 : 0), f = 48 + Math.min(1.15, r) * 95;
    eng.o.forEach((o, i) => o.frequency.setTargetAtTime(f * [1, 2, 0.5][i], now(), 0.05)); eng.f.frequency.setTargetAtTime(350 + (gas ? 1100 : 250) + v * 14 + (boost ? 1400 : 0), now(), 0.08); eng.g.gain.setTargetAtTime(gas ? 0.13 : 0.07, now(), 0.1);
  }
};
