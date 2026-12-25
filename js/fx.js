// Sounds (synthesized with Web Audio, no files needed) and confetti.

let ctx = null;
let out = null; // every sound goes to the speaker through this (see holdSounds)
let enabled = true;
let held = false; // a test recording is under way (holdSounds)

export function setSound(on) {
  enabled = on;
}

function audio() {
  if (!enabled || held) return null;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Where a sound goes: the speaker, through one knob that holdSounds can turn off. */
function output(ac) {
  if (out?.context !== ac) {
    out = ac.createGain();
    out.connect(ac.destination);
  }
  return out;
}

function tone(ac, freq, start, dur, type = 'triangle', vol = 0.25) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(gain).connect(output(ac));
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function play(notes, step, dur, type, vol) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.02;
  notes.forEach((f, i) => {
    if (Array.isArray(f)) f.forEach((g) => tone(ac, g, t0 + i * step, dur, type, vol / f.length));
    else if (f) tone(ac, f, t0 + i * step, dur, type, vol);
  });
}

const N = { C4: 261.6, E4: 329.6, G4: 392, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };

/** Noise for rain and thunder: a couple of seconds, made once. */
let noise = null;
function noiseBuffer(ac) {
  if (noise && noise.sampleRate === ac.sampleRate) return noise;
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return noise;
}

/**
 * The rainforest's rain: a soft hiss that follows the shower (level 0 to 1). It stops itself a
 * little after the level drops to 0, and stays silent when sounds are off.
 */
let rain = null; // { src, gain, level, stopTimer }
export function setRain(level = 0) {
  const k = Math.max(0, Math.min(1, level));
  if (!rain && k <= 0) return;
  const ac = k > 0 ? audio() : ctx;
  if (!ac) return;
  if (!rain) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac);
    src.loop = true;
    // high, airy hiss for the drops, with a little low patter under it
    const hi = ac.createBiquadFilter(); hi.type = 'bandpass'; hi.frequency.value = 2400; hi.Q.value = 0.5;
    const lo = ac.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 500;
    const gain = ac.createGain();
    gain.gain.value = 0.0001;
    const loGain = ac.createGain(); loGain.gain.value = 0.6;
    src.connect(hi).connect(gain);
    src.connect(lo).connect(loGain).connect(gain);
    gain.connect(output(ac));
    src.start();
    rain = { src, gain, level: 0, stopTimer: 0 };
  }
  if (Math.abs(k - rain.level) < 0.02 && !(k === 0 && rain.level > 0)) return;
  rain.level = k;
  const t = ac.currentTime;
  rain.gain.gain.cancelScheduledValues(t);
  rain.gain.gain.setValueAtTime(Math.max(0.0001, rain.gain.gain.value), t);
  rain.gain.gain.linearRampToValueAtTime(Math.max(0.0001, 0.09 * k), t + 0.3);
  clearTimeout(rain.stopTimer);
  if (k === 0) {
    const r = rain;
    r.stopTimer = setTimeout(() => {
      if (rain !== r) return;
      try { r.src.stop(); } catch { /* already stopped */ }
      r.gain.disconnect();
      rain = null;
    }, 800);
  }
}

/**
 * Hold every sound (on), or let them play again (off). While a parent makes a test recording
 * (testrec.js) nothing of the game's may sound over it: a sound still ringing is cut at once and
 * stays cut, and one that comes due meanwhile (a celebration's fanfare a second after its pop-up,
 * a reminder's chime) is skipped, not saved for later.
 */
export function holdSounds(on) {
  held = Boolean(on);
  if (!held) return;
  if (rain) {
    clearTimeout(rain.stopTimer);
    try { rain.src.stop(); } catch { /* already stopped */ }
    rain = null;
  }
  if (!out) return;
  // what rings now goes out through this knob: turn it off for good (later sounds get a new one)
  const old = out;
  out = null;
  old.gain.setTargetAtTime(0, old.context.currentTime, 0.01);
  setTimeout(() => old.disconnect(), 200);
}

/** A low, rolling rumble of thunder (a few seconds). */
function thunder() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.05;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  src.loop = true;
  const lo = ac.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.setValueAtTime(260, t); lo.frequency.exponentialRampToValueAtTime(90, t + 3);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  // a crack, then rolls that fade away
  g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.6);
  g.gain.linearRampToValueAtTime(0.32, t + 1.0);
  g.gain.exponentialRampToValueAtTime(0.08, t + 1.9);
  g.gain.linearRampToValueAtTime(0.14, t + 2.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
  src.connect(lo).connect(g).connect(output(ac));
  src.start(t);
  src.stop(t + 3.8);
}

/** Monkeys singing in the rain: ooh, ooh, aah, aah (little sliding hoots). */
function monkeys() {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + 0.02;
  [[520, 700, 0], [520, 700, 0.24], [700, 950, 0.48], [700, 950, 0.72]].forEach(([a, b, at], i) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = i < 2 ? 'triangle' : 'square';
    const t = t0 + at;
    osc.frequency.setValueAtTime(a, t);
    osc.frequency.exponentialRampToValueAtTime(b, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(a * 0.9, t + 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(i < 2 ? 0.07 : 0.04, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(g).connect(output(ac));
    osc.start(t);
    osc.stop(t + 0.25);
  });
}

/** A burst of filtered noise: a whale's blow, a splash (pitch: where the hiss sits, dur in seconds). */
function hiss(from, to, dur, vol, type = 'bandpass') {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  src.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(output(ac));
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** One note that slides from one pitch to another (a plop, an otter's eep). */
function slide(from, to, dur, type, vol) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(output(ac));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sounds = {
  thunder,
  monkeys,
  tap: () => play([N.E5], 0, 0.08, 'sine', 0.12),
  task: () => play([N.C6, N.E6, N.G6], 0.07, 0.25, 'triangle', 0.22),
  pending: () => play([N.G5, N.E5], 0.1, 0.2, 'sine', 0.15),
  day: () => play([N.C5, N.E5, N.G5, N.C6, null, [N.C5, N.E5, N.G5, N.C6]], 0.12, 0.45, 'square', 0.12),
  week: () => play(
    [N.G4, N.C5, N.E5, N.G5, null, N.E5, [N.G5, N.C6], null, [N.C5, N.E5, N.G5, N.C6], null, null, [N.C4, N.G4, N.C5, N.E5, N.G5, N.C6]],
    0.13, 0.6, 'sawtooth', 0.09,
  ),
  reminder: () => play([N.G5, N.C6, N.G5, N.C6], 0.18, 0.3, 'sine', 0.25),
  error: () => play([N.E4, N.C4], 0.12, 0.2, 'square', 0.08),
  // playing with a visitor: a kick climbs a little with the count, a tag, the end of a game
  kick: (n = 0) => play([[N.C5, N.E5, N.G5, N.C6][n % 4]], 0, 0.07, 'square', 0.06),
  tag: () => play([N.G5, N.C6], 0.06, 0.12, 'square', 0.08),
  shot: () => play([N.C6, N.G5], 0.03, 0.08, 'square', 0.07),
  steal: () => play([N.E5, N.A5], 0.05, 0.1, 'square', 0.07),
  board: () => play([N.C4], 0, 0.05, 'triangle', 0.08),
  catch: () => play([N.E5, N.G5, N.C6], 0.06, 0.12, 'square', 0.08),
  // the rainforest toucan, startled into dropping the banana
  squeak: () => play([N.G6, N.C6 * 2, N.G6], 0.045, 0.07, 'square', 0.07),
  drop: () => play([N.E4, N.C4], 0.08, 0.12, 'triangle', 0.1),
  // the fjord: a whale's blow (k: how big), something small dropping into the water, a tail
  // slapping down, and a sea otter fumbling its oyster
  spout: (k = 1) => hiss(900 + 500 * k, 2600, 0.25 + 0.45 * k, 0.05 + 0.09 * k),
  plop: () => slide(620, 180, 0.11, 'sine', 0.14),
  splash: () => hiss(1800, 500, 0.5, 0.12, 'lowpass'),
  eep: () => { slide(1100, 1700, 0.07, 'square', 0.05); setTimeout(() => slide(1500, 900, 0.1, 'square', 0.05), 90); },
  // the Forest Village: the mother duck (quack, quack) and a songbird taking off
  quack: () => { slide(560, 400, 0.09, 'sawtooth', 0.06); setTimeout(() => slide(520, 360, 0.12, 'sawtooth', 0.06), 150); },
  chirp: () => { slide(2500, 3300, 0.05, 'sine', 0.05); setTimeout(() => slide(2900, 3700, 0.06, 'sine', 0.05), 95); },
  hoot: () => { slide(430, 400, 0.2, 'sine', 0.09); setTimeout(() => slide(410, 350, 0.42, 'sine', 0.09), 300); },
  // trick jumps on the bike (js/bike.js)
  bikeGo: () => play([N.C5, N.G5], 0.1, 0.15, 'square', 0.08),
  bikeRise: () => slide(330, 900, 0.45, 'triangle', 0.06),
  bikePop: () => slide(440, 660, 0.08, 'square', 0.06),
  bikePopBig: () => slide(520, 1000, 0.12, 'square', 0.08),
  bikeWhoosh: () => hiss(600, 2400, 0.25, 0.05),
  bikeBoost: () => { slide(300, 1100, 0.3, 'sawtooth', 0.05); hiss(800, 3000, 0.3, 0.05); },
  bikeLand: () => play([N.C4], 0, 0.08, 'triangle', 0.1),
  bikeStomp: () => { play([N.C4], 0, 0.1, 'square', 0.1); play([N.E5, N.C6], 0.06, 0.1, 'square', 0.06); },
  bikeCrash: () => { slide(220, 90, 0.35, 'sawtooth', 0.07); hiss(1200, 300, 0.35, 0.08, 'lowpass'); },
  bikeBonk: () => play([N.C4], 0, 0.1, 'square', 0.07),
  bikeCard: () => play([N.E5, N.G5, N.C6, N.E6], 0.08, 0.14, 'square', 0.07),
  bikeRing: () => slide(1046, 1568, 0.1, 'triangle', 0.07),
  bikeRip: () => { hiss(3200, 500, 0.32, 0.12); slide(700, 180, 0.24, 'sawtooth', 0.04); }, // a ship's sail tears
  goal: () => play([N.C5, N.E5, N.G5, N.C6, N.G5, N.C6], 0.08, 0.16, 'square', 0.1),
  // the photo train: a shutter click, focus lock, an animal's pose, a bush rustling
  snap: () => { hiss(4000, 1200, 0.06, 0.12, 'highpass'); setTimeout(() => hiss(3000, 900, 0.05, 0.09, 'highpass'), 70); },
  lock: () => play([N.C6, N.G6], 0.04, 0.06, 'square', 0.05),
  chime: () => play([N.E6, N.G6], 0.06, 0.18, 'sine', 0.09),
  rustle: () => hiss(2500, 1500, 0.25, 0.05),
  over: (best) => (best ? play([N.C5, N.E5, N.G5, N.C6], 0.09, 0.2, 'square', 0.1) : play([N.G5, N.E5, N.C5], 0.1, 0.18, 'triangle', 0.12)),
  // the dino dig: a scoop of dirt, the clink of the shovel on bone, gem or metal, a big find's
  // heave and fanfare, a critter's squeak, and each map's twist (current, rain, meteor)
  dig: () => hiss(700, 300, 0.12, 0.08, 'lowpass'),
  'clink-tok': () => play([N.G4], 0, 0.06, 'triangle', 0.14),
  'clink-ting': () => play([N.E6], 0, 0.12, 'sine', 0.12),
  'clink-clank': () => play([N.C5, N.C5 * 1.06], 0, 0.08, 'square', 0.06),
  tok: () => play([N.G4], 0, 0.05, 'triangle', 0.1),
  thud: () => play([N.C4 / 2], 0, 0.06, 'triangle', 0.1),
  big: () => play([N.C5, N.G5], 0.05, 0.12, 'square', 0.07),
  heave: () => slide(140, 320, 0.25, 'triangle', 0.1),
  find: () => play([N.E5, N.G5, N.C6], 0.06, 0.12, 'square', 0.08),
  fanfare: () => play([N.C5, N.E5, N.G5, N.C6, null, [N.C5, N.E5, N.G5, N.C6]], 0.08, 0.3, 'square', 0.08),
  critter: () => slide(1200, 1600, 0.06, 'sine', 0.06),
  whoosh: () => hiss(400, 1600, 0.4, 0.06),
  rain: () => hiss(3000, 2000, 0.6, 0.04),
  meteor: () => slide(900, 120, 1.1, 'sawtooth', 0.04),
  // the Wild West (js/westlife.js): the train's whistle and bell, a cow, the geyser's rumble and
  // blast, a fizzle, the roadrunner, the prospector, the mine cart, bats, a vulture, mustangs
  whistle: () => { play([[N.A5 * 0.8, N.C6 * 0.8, N.E6 * 0.8]], 0, 0.9, 'triangle', 0.05); },
  bell: () => play([N.E6, null, null, N.E6], 0.11, 0.4, 'sine', 0.07),
  moo: () => slide(170, 120, 0.7, 'sawtooth', 0.04),
  rumble: () => hiss(160, 90, 1.6, 0.08, 'lowpass'),
  geyser: () => hiss(900, 2600, 1.8, 0.12),
  cannon: () => { hiss(700, 60, 1.1, 0.16, 'lowpass'); slide(120, 34, 0.5, 'triangle', 0.16); }, // Buccaneer Bay's ship
  fizz: () => hiss(1200, 700, 0.4, 0.05),
  meep: () => { play([N.C6 * 1.4], 0, 0.06, 'square', 0.04); setTimeout(() => play([N.C6 * 1.4], 0, 0.06, 'square', 0.04), 140); },
  grumble: () => play([220, 174.6], 0.22, 0.25, 'square', 0.05),
  rattle: () => hiss(500, 300, 1.4, 0.07, 'lowpass'),
  clang: () => { play([N.C6, N.C6 * 1.06], 0, 0.3, 'square', 0.06); hiss(2400, 1200, 0.4, 0.08, 'highpass'); },
  bats: () => { for (let i = 0; i < 6; i += 1) setTimeout(() => slide(2600, 3400, 0.05, 'square', 0.02), i * 70); },
  // the Florida Keys: the two notes of a fin, the conch shell's horn, a rooster, a hen, a cat, an outboard motor starting
  dundun: () => play([82.4, 87.3], 0.34, 0.3, 'sawtooth', 0.07),
  conch: () => { slide(150, 233, 0.35, 'sawtooth', 0.05); setTimeout(() => slide(233, 228, 1.3, 'sawtooth', 0.06), 320); },
  crow: () => { slide(700, 900, 0.14, 'sawtooth', 0.04); setTimeout(() => slide(900, 880, 0.12, 'sawtooth', 0.04), 170); setTimeout(() => slide(1150, 700, 0.6, 'sawtooth', 0.05), 320); },
  cluck: () => { slide(620, 480, 0.06, 'square', 0.03); setTimeout(() => slide(700, 520, 0.08, 'square', 0.03), 120); },
  meow: () => { slide(620, 900, 0.14, 'triangle', 0.07); setTimeout(() => slide(900, 560, 0.28, 'triangle', 0.07), 140); },
  motor: () => { for (let i = 0; i < 7; i += 1) setTimeout(() => slide(110 + i * 6, 70, 0.06, 'square', 0.04), i * 75); },
  squawk: () => slide(420, 260, 0.2, 'sawtooth', 0.04),
  gallop: () => { for (let i = 0; i < 10; i += 1) setTimeout(() => play([N.C4 / 2], 0, 0.05, 'triangle', 0.06), i * 120 + (i % 2) * 50); },
  // the tabletop battle screen (js/battle.js): dice, a ray, a lava ball, a save, a hit, beamed home
  dice: () => { for (let i = 0; i < 5; i += 1) setTimeout(() => play([N.G4 * (1 + (i % 3) * 0.12)], 0, 0.04, 'square', 0.05), i * 85); },
  ray: () => slide(1900, 320, 0.2, 'square', 0.06),
  lava: () => { slide(260, 90, 0.4, 'sawtooth', 0.06); hiss(500, 1800, 0.35, 0.06); },
  block: () => play([N.E6, N.C6 * 2], 0.03, 0.14, 'triangle', 0.09),
  zap: () => { slide(300, 60, 0.25, 'square', 0.08); hiss(1600, 300, 0.25, 0.1, 'lowpass'); },
  beam: () => { slide(300, 1800, 1.1, 'sine', 0.08); setTimeout(() => slide(600, 2400, 0.8, 'triangle', 0.04), 250); },
  // a quick rising whoosh for a buddy's sports move; fishing gets a plip
  move: (kind) => (kind === 'rod'
    ? play([N.G5, null, N.C6, N.E6], 0.09, 0.15, 'sine', 0.16)
    : play([N.C5, N.E5, N.G5, N.C6, N.E6], 0.05, 0.14, 'square', 0.08)),
};

export function confetti(amount = 120, duration = 2600) {
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  document.body.appendChild(canvas);
  const c = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = (canvas.width = window.innerWidth * dpr);
  const h = (canvas.height = window.innerHeight * dpr);
  const colors = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c'];
  const parts = Array.from({ length: amount }, () => ({
    x: w / 2 + (Math.random() - 0.5) * w * 0.3,
    y: h * 0.45,
    vx: (Math.random() - 0.5) * 22 * dpr,
    vy: (-Math.random() * 22 - 8) * dpr,
    s: (6 + Math.random() * 8) * dpr,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  function frame(now) {
    const t = now - start;
    c.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.vy += 0.6 * dpr;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.globalAlpha = Math.max(0, 1 - t / duration);
      c.fillStyle = p.color;
      c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      c.restore();
    }
    if (t < duration) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
