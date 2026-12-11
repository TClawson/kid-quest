// The composing desk's sounds (composedesk.js): a piano, a chiptune square, a flute and three
// drums, each a few Web Audio nodes started at a time. They work on a live AudioContext (the
// desk plays as you write) and on an OfflineAudioContext (the turntable makes a kept song into
// one record, mixsound.js renderSong). Each takes (context, where to, ...) and schedules itself.

let noise = null; // a short burst of noise for the snare and hat, made once per sample rate

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
export function piano(a, out, m, t, dur, v) {
  const f = hz(m);
  const g = a.createGain();
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(6000, f * 5);
  const o1 = a.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
  const o2 = a.createOscillator(); o2.frequency.value = f * 2;
  const g2 = a.createGain(); g2.gain.value = 0.2;
  o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(out);
  const end = t + Math.max(0.08, dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.008);
  g.gain.setTargetAtTime(v * 0.22, t + 0.008, 0.8); g.gain.setTargetAtTime(0, end, 0.12);
  o1.start(t); o2.start(t); o1.stop(end + 0.8); o2.stop(end + 0.8);
}
export function chip(a, out, m, t, dur, v) {
  const o = a.createOscillator();
  const g = a.createGain();
  const lp = a.createBiquadFilter();
  o.type = 'square'; o.frequency.value = hz(m);
  lp.type = 'lowpass'; lp.frequency.value = 3200;
  o.connect(lp).connect(g).connect(out);
  const end = t + Math.max(0.06, dur * 0.92);
  const vv = v * 0.42;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vv, t + 0.005);
  g.gain.setTargetAtTime(vv * 0.7, t + 0.01, 0.1); g.gain.setTargetAtTime(0, end, 0.03);
  o.start(t); o.stop(end + 0.3);
}
export function flute(a, out, m, t, dur, v) {
  const f = hz(m);
  const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f;
  const o2 = a.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f;
  const g = a.createGain();
  const g2 = a.createGain(); g2.gain.value = 0.25;
  const lfo = a.createOscillator(); lfo.frequency.value = 5.2;
  const lg = a.createGain();
  lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.3);
  lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
  o.connect(g); o2.connect(g2).connect(g); g.connect(out);
  const end = t + Math.max(0.1, dur);
  const vv = v * 1.1;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vv, t + 0.05);
  g.gain.setTargetAtTime(vv * 0.8, t + 0.06, 0.3); g.gain.setTargetAtTime(0, end, 0.06);
  for (const x of [o, o2, lfo]) { x.start(t); x.stop(end + 0.4); }
}
export function drum(a, out, kind, t, v) {
  if (kind === 'kick') {
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.55 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
    return;
  }
  if (!noise || noise.sampleRate !== a.sampleRate) {
    noise = a.createBuffer(1, Math.floor(a.sampleRate * 0.3), a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  }
  const s = a.createBufferSource();
  const hp = a.createBiquadFilter();
  const g = a.createGain();
  s.buffer = noise; hp.type = 'highpass';
  hp.frequency.value = kind === 'snare' ? 1200 : 6500;
  const len = kind === 'snare' ? 0.13 : 0.035;
  g.gain.setValueAtTime((kind === 'snare' ? 0.32 : 0.09) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(hp).connect(g).connect(out); s.start(t); s.stop(t + len + 0.02);
}
export const SYNTH = { piano, chip, flute };
