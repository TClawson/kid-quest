// Films of the Craft House animals alive (js/craftlive.js): each animal, colored by the tests'
// robot colorist in natural colors and scanned from fake photos, plays on a strip of sky and
// grass about four animals wide. A script asks its brain for each thing it can do in turn,
// pokes it once and lets night fall for a while, so one short film shows everything. Writes
// <id>-<long>.gif (12 pictures a second, pixels scaled up whole so they stay crisp) and
// poses-sheet.png: a labelled still of each act's key pose. What to look for: does it read as
// alive at a glance, and is anything torn, smeared, jittery or skating?
// Run: node test/smoke/craftlive-film.mjs <outDir> [--long=N] [--seconds=S] [--only=fox,owl,frog] [--no-sheet] [--keep]
// --seconds: a film at least that long (it goes on doing what it likes when the script is over).
// --keep: leave the PNG frames in <outDir>/<id>-<long>-frames. Needs ffmpeg for the GIFs.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PAGES } from '../../js/craftpages.js';
import { makeLive, drawLive, fxPixels, LiveBrain, ACTS, actsFor, RATE } from '../../js/craftlive.js';
import { png, runPage, robotPlan } from './craftpages-preview.mjs';

const NATURAL = {
  'oak-frog': { body: '#5aa648', head: '#74c254', 'eye-far': '#69b84e', thigh: '#4c9440', shin: '#4c9440', 'leg-bf': '#3f7d35', 'leg-fn': '#63b04a', 'leg-ff': '#4c9440' },
  'oak-owl': { head: '#f6f3ec', body: '#ece7db', wing: '#d6cebd', tail: '#c4baa6', foot: '#e6b955', 'foot-far': '#cfa44b' },
  'oak-fox': { body: '#e07b28', head: '#e8862e', tail: '#d0651c', 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a', ear: '#e07b28', 'ear-far': '#c9651c' },
};
/** A page colored the way the real animal looks and scanned: { t, look } (look A, the coloring itself). */
export function scanOf(id) {
  const t = PAGES.find((p) => p.id === id); const plan = robotPlan(t);
  for (const p of t.parts) { const c = NATURAL[id]?.[p.id]; if (c) plan.colors[p.id] = { c, kind: plan.colors[p.id].kind }; }
  const run = runPage(t, plan); if (!run.scan.ok) throw new Error(`${id}: ${run.scan.reason}`);
  return { t, look: run.scan.lookA };
}

const DAY = { sky: [215, 240, 255], grass: [79, 168, 58] }; const NIGHT = { sky: [38, 44, 84], grass: [36, 84, 52] }; const WORDS = [27, 20, 48];
const SCRIPT = {
  walk: ['walk', 'sniff', 'tilt', 'bow', 'trot', 'shake', 'pounce', 'poke', 'chase', 'sit', 'night'],
  hop: ['hop', 'croak', 'flycatch', 'leap', 'peer', 'poke', 'hop', 'slowblink', 'night'],
  perch: ['swivel', 'bob', 'wing', 'flap', 'poke', 'ruffle', 'wink', 'slowblink', 'night'],
};
const NIGHT_TICKS = 44;   // the night, and as long again awake after it
const DAWN = 16;

/** Draws a frame of a live puppet and its effects on a picture, its anchor at (x, y), each pixel s across. */
export function paint(cv, L, pose, x, y, s = 1) {
  const f = drawLive(L, pose); const ox = x - f.anchor[0]; const oy = y - f.anchor[1];
  const put = (u, v, r, g, b) => { for (let j = 0; j < s; j += 1) for (let i = 0; i < s; i += 1) { const X = (ox + u) * s + i; const Y = (oy + v) * s + j; if (X >= 0 && Y >= 0 && X < cv.w && Y < cv.h) { const o = 3 * (Y * cv.w + X); cv.rgb[o] = r; cv.rgb[o + 1] = g; cv.rgb[o + 2] = b; } } };
  for (let v = 0, j = 0; v < f.h; v += 1) for (let u = 0; u < f.w; u += 1, j += 4) if (f.data[j + 3]) put(u, v, f.data[j], f.data[j + 1], f.data[j + 2]);
  const fx = fxPixels(L, pose); for (let i = 0; i < fx.length; i += 5) put(fx[i], fx[i + 1], fx[i + 2], fx[i + 3], fx[i + 4]);
  return f;
}
const canvas = (w, h) => ({ w, h, rgb: new Uint8Array(w * h * 3) });
function backdrop(cv, groundY, s, c) { for (let y = 0; y < cv.h; y += 1) { const q = y >= groundY * s ? c.grass : c.sky; for (let x = 0; x < cv.w; x += 1) cv.rgb.set(q, 3 * (y * cv.w + x)); } }

/**
 * A film of one animal: a list of pictures { w, h, rgb }. The script (a list of act names, with
 * 'poke' and 'night') is followed, then it does as it likes until `seconds` have gone by.
 */
export function film({ t, look }, long, seconds = 0, seed = 5, script = SCRIPT[t.moves] || []) {
  const L = makeLive(look, t, long); const brain = new LiveBrain(L, seed); const k = L.k;
  const sw = L.w - 2 * L.pad; const sh = L.h - 2 * L.pad; const SW = sw * 4; const head = Math.round(70 * k); const SH = sh + head + Math.round(12 * k); const groundY = sh + head;
  const s = Math.max(1, Math.round(900 / SW)); const start = t.moves === 'walk' ? Math.round(sw * 0.7) : t.moves === 'hop' ? Math.round(sw * 0.8) : SW >> 1;
  const room = [Math.round(sw * 0.55) - start, SW - Math.round(sw * 0.55) - start];
  const frames = []; const todo = [...script]; let now = null; let seen = false; let night = 0; let ticks = 0; const log = [];
  const next = () => { now = todo.shift() || null; seen = false; if (now === 'night') night = NIGHT_TICKS; };
  next();
  while ((now || ticks < seconds * RATE) && ticks < 60 * RATE) {
    const inputs = { travels: t.moves !== 'perch', room, asleep: night > 0 };
    if (now === 'poke' && !seen) { inputs.poke = true; }
    else if (now && now !== 'night' && now !== 'poke' && !seen) inputs.want = now;
    else if (seen && todo[0] && todo[0] !== 'night' && todo[0] !== 'poke') inputs.want = todo[0];   // the next act follows straight on
    const o = brain.update(1 / RATE, inputs); ticks += 1;
    if (log[log.length - 1] !== o.act) log.push(o.act);
    if (now === 'night') { night -= 1; if (night <= -DAWN) next(); }
    else if (now === 'poke') { if (o.act === 'happy' || o.act === 'startle') seen = true; else if (seen) next(); }
    else if (now) { if (o.act === now) seen = true; else if (seen) next(); }
    const cv = canvas(SW * s, SH * s); backdrop(cv, groundY, s, night > 0 ? NIGHT : DAY);
    paint(cv, L, o.pose, start + o.x, groundY - 1 - o.lift, s);
    frames.push(cv);
  }
  return { frames, log, L };
}

const FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '-': '000000111000000' };
function words(cv, x, y, text, s = 3) {
  [...String(text).toUpperCase()].forEach((ch, i) => { const g = FONT[ch]; if (g) for (let j = 0; j < 15; j += 1) if (g[j] === '1') for (let b = 0; b < s; b += 1) for (let a = 0; a < s; a += 1) { const X = x + i * 4 * s + (j % 3) * s + a; const Y = y + Math.floor(j / 3) * s + b; if (X < cv.w && Y < cv.h) cv.rgb.set(WORDS, 3 * (Y * cv.w + X)); } });
}

/** A sheet with a labelled still of every act of every animal at its key tick: { w, h, rgb }. */
export function posesSheet(scans, long = 128, s = 2) {
  const tiles = [];
  for (const sc of scans) {
    const L = makeLive(sc.look, sc.t, long);
    for (const name of [...actsFor(sc.t.moves), 'happy', 'startle', 'sleep', 'wake']) {
      const brain = new LiveBrain(L, 3); let o = null; let at = 0; const key = ACTS[name].key ?? 4;
      for (let i = 0; i < 400; i += 1) {
        const inputs = { travels: true, asleep: name === 'sleep' || (name === 'wake' && at === 0 && i < 20) };
        if (name === 'happy' || name === 'startle') { if (i === 0) brain.r = () => (name === 'startle' ? 0.1 : 0.9); inputs.poke = i === 0; } else if (name !== 'sleep' && name !== 'wake') inputs.want = name;
        o = brain.update(1 / RATE, inputs);
        if (o.act === name) { if (at === key) break; at += 1; }
      }
      tiles.push({ L, o, name, id: sc.t.id });
    }
  }
  const tw = Math.max(...tiles.map((q) => q.L.w - 2 * q.L.pad)) + 64; const th = Math.max(...tiles.map((q) => q.L.h - 2 * q.L.pad)) + 96; const per = 6;
  const rows = []; for (const q of tiles) { const last = rows[rows.length - 1]; if (!last || last.length >= per || last[0].id !== q.id) rows.push([q]); else last.push(q); }
  const cv = canvas(per * tw * s, rows.length * th * s); for (let i = 0; i < cv.w * cv.h; i += 1) cv.rgb.set(DAY.sky, 3 * i);
  rows.forEach((row, ry) => row.forEach((q, rx) => {
    const x0 = rx * tw; const y0 = ry * th; const groundY = y0 + th - 14;
    for (let y = y0 * s; y < (y0 + th) * s; y += 1) for (let x = x0 * s; x < (x0 + tw) * s; x += 1) cv.rgb.set(y >= groundY * s ? DAY.grass : name2sky(q.name), 3 * (y * cv.w + x));
    paint(cv, q.L, q.o.pose, x0 + (tw >> 1) - 6, groundY - 1 - q.o.lift, s);
    words(cv, x0 * s + 8, (y0 + th - 10) * s, q.name);
  }));
  return cv;
}
const name2sky = (name) => (name === 'sleep' ? NIGHT.sky : DAY.sky);

function gif(dir, file) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(RATE), '-i', `${dir}/%03d.png`, '-filter_complex', 'split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none', '-loop', '0', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr || r.error?.message}`);
}

if (process.argv[1] && process.argv[1].endsWith('craftlive-film.mjs')) {
  const args = process.argv.slice(2); const dir = args.find((a) => !a.startsWith('--'));
  if (!dir) { console.error('Run: node test/smoke/craftlive-film.mjs <outDir> [--long=N] [--seconds=S] [--only=fox,owl,frog] [--no-sheet] [--keep]'); process.exit(2); }
  const opt = (name, d) => { const a = args.find((q) => q.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : d; };
  const out = dir.replace(/\/$/, ''); fs.mkdirSync(out, { recursive: true });
  const long = +opt('long', 128); const seconds = +opt('seconds', 0); const only = opt('only', 'fox,owl,frog').split(',');
  const scans = only.map((n) => scanOf(`oak-${n}`));
  for (const sc of scans) {
    const name = `${sc.t.id.replace(/^oak-/, '')}-${long}`; const frames = `${out}/${name}-frames`; fs.mkdirSync(frames, { recursive: true });
    const t0 = performance.now(); const f = film(sc, long, seconds); const ms = performance.now() - t0;
    f.frames.forEach((cv, i) => fs.writeFileSync(`${frames}/${String(i).padStart(3, '0')}.png`, png(cv)));
    gif(frames, `${out}/${name}.gif`);
    if (!args.includes('--keep')) fs.rmSync(frames, { recursive: true });
    console.log(`${name}.gif: ${f.frames.length} pictures, ${(f.frames.length / RATE).toFixed(1)} s, ${(fs.statSync(`${out}/${name}.gif`).size / 1e6).toFixed(2)} MB, ${(ms / f.frames.length).toFixed(2)} ms a picture with the strip; ${f.log.join(' ')}`);
  }
  if (!args.includes('--no-sheet')) { fs.writeFileSync(`${out}/poses-sheet.png`, png(posesSheet(scans, long))); console.log('poses-sheet.png'); }
}
