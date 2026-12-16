// Contact sheets of the Craft House coloring pages (js/craftpages.js): how every new page is
// reviewed before it goes in. For each page one picture, <id>-sheet.png, with the page as it
// prints, the page colored by the tests' robot colorist (each part its own crayon, so a color
// in the wrong place shows), a fake photo of it on a cluttered table, the flattened and
// evened-out scan, looks A and B at four times size, the puppet standing, blinking, asleep and
// in its movement frames on a strip of grass (each as high off the ground as it is
// played), and a film: four seconds of the living animal at the game's size (js/craftlive.js,
// LIVE_LONG), a pose a cell, as the game plays it. What to look for: is it still the
// coloring that was made, is anything torn, smeared or holed when it moves, and does the
// movement read at a glance?
// Run: node test/smoke/craftpages-preview.mjs <outDir> [page.mjs ...]
// With no page files it does every page in js/craftpages.js. A page file is any module that
// exports one or more page templates (or lists of them) under any names, so a page can be
// looked at before it is added. It is checked first (checkTemplate) and what is wrong with it
// is printed; a page that cannot be drawn at all is skipped. No browser and no library: the
// pictures are made in typed arrays and written as PNG with node's own zlib.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { PAGES } from '../../js/craftpages.js';
import { PATCHES, WORK, checkTemplate, rasterSheet } from '../../js/craftpage.js';
import { scanPage, spriteRgba } from '../../js/pagescan.js';
import { puppetFrames } from '../../js/craftrig.js';
import { makeLive, drawLive, LiveBrain, RATE } from '../../js/craftlive.js';
import { LIVE_LONG } from '../../js/craftrules.js';
import { printPage, shoot } from '../helpers/fakephoto.js';

const CRAYONS = ['#e07b28', '#3568c9', '#3f9a4c', '#c9403a', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a', '#d9589a'];
const KINDS = ['crayon', 'marker', 'crayon', 'pencil'];
const ZOOM = 4; const GAP = 16; const LABEL = 22;
const BACK = [58, 58, 64]; const SKY = [215, 240, 255]; const GRASS = [79, 168, 58]; const WORDS = [240, 240, 240];

// ---------- a picture to draw on ----------

const canvas = (w, h, back = BACK) => { const rgb = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i += 1) rgb.set(back, 3 * i); return { w, h, rgb }; };
const put = (cv, x, y, c) => { if (x >= 0 && y >= 0 && x < cv.w && y < cv.h) cv.rgb.set(c, 3 * (y * cv.w + x)); };
/** Draws src (w x h, `get(i)` giving [r, g, b] or null for clear) on cv at x, y, each pixel k across. */
function blit(cv, x, y, w, h, get, k = 1) {
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { const c = get(v * w + u); if (c) for (let b = 0; b < k; b += 1) for (let a = 0; a < k; a += 1) put(cv, x + u * k + a, y + v * k + b, c); }
}
const FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '-': '000000111000000', '.': '000000000000010', ':': '000010000010000', ',': '000000000010100' };
/** Words in a three by five letter face, three pixels a dot. */
function words(cv, x, y, text) {
  [...String(text).toUpperCase()].forEach((ch, i) => { const g = FONT[ch]; if (g) blit(cv, x + i * 12, y, 3, 5, (j) => (g[j] === '1' ? WORDS : null), 3); });
}
const CRC = (buf) => zlib.crc32(buf);
/** A picture { w, h, rgb } as the bytes of a PNG file. */
export function png({ w, h, rgb }) {
  const raw = Buffer.alloc((3 * w + 1) * h);
  for (let y = 0; y < h; y += 1) Buffer.from(rgb.buffer, rgb.byteOffset + 3 * w * y, 3 * w).copy(raw, (3 * w + 1) * y + 1);
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(body) >>> 0); return Buffer.concat([len, body, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- one page ----------

/** How the robot colors a page: every part its own crayon, marker or pencil, a little over the lines. */
export function robotPlan(t) {
  const colors = {}; t.parts.forEach((p, k) => { colors[p.id] = { c: CRAYONS[k % CRAYONS.length], kind: KINDS[k % KINDS.length] }; });
  return { seed: 6, over: 1, colors, name: true, snack: true };
}

/**
 * Everything the sheet shows for one page: { t, printed, colored, shot, scan, frames }. frames
 * is { A, B } with craftrig's puppetFrames for each look, or null when the scan failed.
 */
export function runPage(t, plan = robotPlan(t)) {
  const page = printPage(t, plan);
  const shots = [0, 1, 2, 3].map((k) => shoot(page, { fill: 0.85, tilt: 12 - 2 * k, rot: -5 + 3 * k, tiltDir: 70 * k, seed: 100 + k, glare: { x: 70 + 25 * k, y: 100 + 20 * k, r: 7 } }));
  const scan = scanPage(shots, [t, PATCHES], { expect: t.id, keep: true });
  const frames = scan.ok && scan.lookA ? { A: puppetFrames(scan.lookA, t), B: puppetFrames(scan.lookB, t) } : null;
  return { t, printed: rasterSheet(t, 2), colored: page.levels[1], shot: shots[0], scan, frames };
}

const srgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, Math.min(1, v)) ** (1 / 2.4) - 0.055));
// A frame of the puppet on sky, with grass from the row under the standing feet down: `lift`
// pixels off the ground, under `head` rows of sky, `at` pixels along a strip `wide` across.
function stage(cv, x, y, f, feet, k, lift = 0, head = 0, at = 0, wide = f.w) {
  blit(cv, x, y, wide, f.h + 4 + head, (j) => (Math.floor(j / wide) > feet + head ? GRASS : SKY), k);
  blit(cv, x + at * k, y + (head - lift) * k, f.w, f.h, (j) => (f.data[4 * j + 3] ? [f.data[4 * j], f.data[4 * j + 1], f.data[4 * j + 2]] : null), k);
}
const FILM = 48;   // beats in the film
const lowest = (f) => { for (let y = f.h - 1; y >= 0; y -= 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return f.h - 1; };

/** The contact sheet of one run (runPage) as a picture { w, h, rgb }. */
export function contactSheet(run) {
  const { t, printed, colored, shot, scan, frames } = run;
  const sw = Math.round(WORK.w * 0.72); const sh = Math.round(WORK.h * 0.72);
  const top = [['page', printed.w, printed.h], ['colored by the robot', colored.w, colored.h], ['fake photo, 1 of 4', shot.width >> 1, shot.height >> 1], ['scan, flattened', sw, sh]];
  const look = scan.ok && scan.lookA; const fw = frames ? frames.A.stand.w : 0;
  const head = frames ? Math.max(0, ...frames.A.lift) : 0; const fh = frames ? frames.A.stand.h + 4 + head : 0;
  const rowW = (cells) => cells.reduce((s, c) => s + c + GAP, GAP);
  const W = Math.max(rowW(top.map((c) => c[1])), look ? rowW([look.w * ZOOM, look.w * ZOOM, fw * ZOOM, fw * ZOOM, fw * ZOOM]) : 0, frames ? rowW(frames.A.walk.map(() => fw * ZOOM)) : 0, 900);
  const topH = Math.max(...top.map((c) => c[2]));
  // the film: a strip one and a half animals wide a beat, as many beats a row as fit
  const live = look ? makeLive(scan.lookA, t, LIVE_LONG) : null; const LK = 2; const cellW = live ? live.w * LK + 4 : 0; const cellH = live ? (live.h + 8) * LK + 4 : 0;
  const perRow = Math.max(1, Math.floor((W - GAP) / Math.max(1, cellW))); const filmRows = Math.ceil(FILM / perRow);
  const H = GAP + LABEL + LABEL + topH + (look ? GAP + LABEL + Math.max(look.h, fh) * ZOOM + 2 * (GAP + LABEL + fh * ZOOM) + GAP + LABEL + filmRows * cellH : GAP + LABEL) + GAP;
  const cv = canvas(W, H); let x = GAP; let y = GAP;
  words(cv, x, y, `${t.id}  ${t.name}  ${t.kind}${t.moves ? `, moves: ${t.moves}` : ''}`); y += LABEL;
  top.forEach((c) => words(cv, (c.x = x, x += c[1] + GAP, c.x), y, c[0])); y += LABEL;
  blit(cv, top[0].x, y, printed.w, printed.h, (j) => (printed.ink[j] === 1 ? [0, 0, 0] : printed.ink[j] === 2 ? [166, 166, 166] : printed.ink[j] === 3 ? [200, 200, 200] : [255, 255, 255]));
  blit(cv, top[1].x, y, colored.w, colored.h, (j) => [srgb(colored.px[3 * j]), srgb(colored.px[3 * j + 1]), srgb(colored.px[3 * j + 2])]);
  blit(cv, top[2].x, y, shot.width >> 1, shot.height >> 1, (j) => { const i = 4 * (2 * Math.floor(j / (shot.width >> 1)) * shot.width + 2 * (j % (shot.width >> 1))); return [shot.data[i], shot.data[i + 1], shot.data[i + 2]]; });
  if (scan.ok && scan.sheet) blit(cv, top[3].x, y, sw, sh, (j) => { const i = 3 * (Math.min(WORK.h - 1, Math.floor(Math.floor(j / sw) / 0.72)) * WORK.w + Math.min(WORK.w - 1, Math.floor((j % sw) / 0.72))); return [0, 1, 2].map((c) => Math.min(255, Math.round((scan.sheet.rgb[i + c] * 255) / 240))); });
  y += topH + GAP;
  if (!look) { words(cv, GAP, y, scan.ok ? 'no looks: not an animal or a home' : `the scan failed: ${scan.reason}`); return cv; }
  x = GAP;
  for (const [name, lk] of [['look A: the real coloring', scan.lookA], ['look B: one color a part', scan.lookB]]) {
    const rgba = spriteRgba(lk); words(cv, x, y, name);
    blit(cv, x, y + LABEL, lk.w, lk.h, () => SKY, ZOOM);
    blit(cv, x, y + LABEL, lk.w, lk.h, (j) => (rgba[4 * j + 3] ? [rgba[4 * j], rgba[4 * j + 1], rgba[4 * j + 2]] : null), ZOOM);
    x += lk.w * ZOOM + GAP;
  }
  const feet = lowest(frames.A.stand);
  for (const [name, f] of [['A standing', frames.A.stand], ['A blinking', frames.A.blink], ['A asleep', frames.A.sleep]]) { words(cv, x, y, name); stage(cv, x, y + LABEL, f, feet, ZOOM, 0, head); x += fw * ZOOM + GAP; }
  y += LABEL + Math.max(look.h, fh) * ZOOM + GAP;
  for (const which of ['A', 'B']) {
    x = GAP;
    frames[which].walk.forEach((f, i) => { words(cv, x, y, `${which} moving ${i + 1}, ${frames[which].hold[i]} beat${frames[which].hold[i] === 1 ? '' : 's'}`); stage(cv, x, y + LABEL, f, feet, ZOOM, frames[which].lift[i], head); x += fw * ZOOM + GAP; });
    y += LABEL + fh * ZOOM + GAP;
  }
  // the film: the living animal at the game's size, its brain choosing what to do, a pose a cell
  const brain = new LiveBrain(live, 4);
  words(cv, GAP, y, `alive at ${LIVE_LONG} pixels long, ${FILM} poses of a twelfth of a second`); y += LABEL;
  for (let b = 0; b < FILM; b += 1) {
    const out = brain.update(1 / RATE, { travels: false }); const f = drawLive(live, out.pose);
    const x0 = GAP + (b % perRow) * cellW; const y0 = y + Math.floor(b / perRow) * cellH; const gy = f.anchor[1] + 8 + 1;
    blit(cv, x0, y0, live.w, live.h + 8, (j) => (Math.floor(j / live.w) >= gy ? GRASS : SKY), LK);
    blit(cv, x0, y0 + (8 - out.lift) * LK, f.w, f.h, (j) => (f.data[4 * j + 3] ? [f.data[4 * j], f.data[4 * j + 1], f.data[4 * j + 2]] : null), LK);
  }
  return cv;
}

// ---------- the command line ----------

const looksLikePage = (v) => v && typeof v === 'object' && typeof v.id === 'string' && Array.isArray(v.parts);
/** The page templates a module exports, under any names, alone or in lists. */
export async function pagesIn(file) {
  const mod = await import(pathToFileURL(path.resolve(file)).href); const found = [];
  const take = (v, deep) => { if (looksLikePage(v)) { if (!found.includes(v)) found.push(v); } else if (Array.isArray(v)) v.forEach((q) => take(q, 0)); else if (deep && v && typeof v === 'object') Object.values(v).forEach((q) => take(q, deep - 1)); };
  Object.values(mod).forEach((v) => take(v, 1));
  return found;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [dir, ...files] = process.argv.slice(2);
  if (!dir) { console.error('Run: node test/smoke/craftpages-preview.mjs <outDir> [page.mjs ...]'); process.exit(2); }
  const out = dir.replace(/\/$/, ''); fs.mkdirSync(out, { recursive: true });
  const pages = [];
  for (const f of files) {
    try { const got = await pagesIn(f); if (!got.length) console.error(`${f}: exports no page template`); pages.push(...got); } catch (e) { console.error(`${f}: could not be loaded: ${e?.message || e}`); }
  }
  if (!files.length) pages.push(...PAGES);
  let failed = 0;
  for (const t of pages) {
    const bad = checkTemplate(t);
    for (const b of bad) console.log(`${t.id}: checkTemplate: ${b}`);
    try {
      const run = runPage(t); const file = `${out}/${t.id}-sheet.png`;
      fs.writeFileSync(file, png(contactSheet(run)));
      const s = run.scan;
      console.log(`${t.id}: ${file}  ${s.ok ? `scanned, ${s.lookA ? `${s.lookA.pal.length} colors, ${s.bytes} bytes` : 'no looks'}${s.warnings?.length ? `, warnings: ${s.warnings.map((w) => w.code).join(' ')}` : ''}` : `the scan failed: ${s.reason}`}${bad.length ? `, ${bad.length} rule${bad.length > 1 ? 's' : ''} broken` : ''}`);
      if (!s.ok) failed += 1;
    } catch (e) { failed += 1; console.error(`${t.id}: could not be drawn: ${e?.message || e}`); }
  }
  if (!pages.length || failed) process.exit(1);
}
