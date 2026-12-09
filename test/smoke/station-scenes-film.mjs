// Films of the buddy station's chore scenes (js/stationscenes.js), no browser: for each scene and
// buddy, one whole work cycle (the progress going from 0 to 0.95 across it), the finish, and the
// over and quiet phases, as lossless animated WebP at one art pixel per pixel and 12 frames a
// second; and a contact sheet per scene (key frames at 4x, each with its frame number).
// Run: node test/smoke/station-scenes-film.mjs <outDir> [species,species] [role,role] (needs ffmpeg)
import fs from 'node:fs';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';

globalThis.ImageData ??= class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
const { SCENE, paintScene, sceneCycle } = await import('../../js/stationscenes.js');

const out = (process.argv[2] || 'previews/station-scenes').replace(/\/$/, '');
const buddies = (process.argv[3] || 'puppy,fox').split(',');
const roles = (process.argv[4] || 'bed,teeth,dressed').split(',');
fs.mkdirSync(out, { recursive: true });
const N = SCENE.w; const FPS = 12; const MS = 1000 / FPS;
const kidOf = (species) => ({ color: '#e64980', owned: [], home: {}, buddy: { species, outfit: {} } });
const at = (f) => Math.round(f * MS) + 1; // a time inside frame f

// the clips: [name, frames, (frame) => paintScene input]
function clips(role) {
  const cycle = sceneCycle(role);
  return [
    ['work-cycle', cycle, (f) => ({ phase: 'work', t: at(f), part: (0.95 * f) / (cycle - 1) })],
    ['finish', 48, (f) => ({ phase: 'finish', t: at(cycle), part: 1, finishT: at(f) })],
    // over: six seconds of the song's extra time; then quiet, settling down from its start
    ['over-quiet', 168, (f) => (f < 72 ? { phase: 'over', t: at(cycle + f), part: 1 } : { phase: 'quiet', t: at(9000 + f), part: 1, phaseT: at(f - 72) })],
  ];
}

function webp(file, frames) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${N}x${N}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'libwebp_anim', '-lossless', '1', '-compression_level', '6', '-loop', '0', file], { input: Buffer.concat(frames.map((d) => Buffer.from(d.buffer))) });
  if (r.status) throw new Error(`ffmpeg: ${r.stderr}`);
}
// the frames' total time in an animated WebP (ffmpeg merges identical neighbours, so count time, not frames)
function webpMs(file) {
  const b = fs.readFileSync(file); let ms = 0; let n = 0;
  for (let i = 12; i + 8 <= b.length;) {
    const id = b.toString('ascii', i, i + 4); const size = b.readUInt32LE(i + 4);
    if (id === 'ANMF') { ms += b.readUIntLE(i + 8 + 12, 3); n += 1; }
    i += 8 + size + (size & 1);
  }
  return { ms, n };
}

// ---------- contact sheets: a tiny PNG writer and a 3 x 5 pixel font ----------
const FONT = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  A: '010101111101101', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  H: '101101111101101', I: '111010010010111', K: '101101110101101', L: '100100100100111', N: '111101101101101',
  O: '111101101101111', P: '111101111100100', Q: '111101101111001', R: '110101110101101', S: '011100111001110',
  T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101101111101', X: '101101010101101',
  Y: '101101010010010', ' ': '000000000000000', '-': '000000111000000',
};
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y += 1) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const v of buf) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(t)); return Buffer.concat([len, t, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// rows: [{ label, cells: [{ label, data }] }]: each frame at 4x in a round ring (as the station shows it)
function sheet(file, rows, cols = 8) {
  const S = 4; const C = N * S; const pad = 14; const cw = C + pad * 2; const ch = C + pad * 2 + 16; const head = 22;
  const lines = rows.reduce((s, r) => s + head + Math.ceil(r.cells.length / cols) * ch, 0);
  const W = cols * cw; const H = lines + 8;
  const img = Buffer.alloc(W * H * 3);
  const dot = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; };
  for (let i = 0; i < W * H; i += 1) { img[i * 3] = 16; img[i * 3 + 1] = 12; img[i * 3 + 2] = 24; }
  const text = (s, x, y, k, c) => { [...String(s).toUpperCase()].forEach((ch, n) => { const g = FONT[ch] || FONT[' ']; for (let j = 0; j < 15; j += 1) if (g[j] === '1') for (let a = 0; a < k; a += 1) for (let b = 0; b < k; b += 1) dot(x + n * 4 * k + (j % 3) * k + a, y + Math.floor(j / 3) * k + b, c); }); };
  let y0 = 4;
  for (const row of rows) {
    text(row.label, 8, y0 + 4, 3, [240, 200, 120]);
    y0 += head;
    row.cells.forEach((cell, i) => {
      const x = (i % cols) * cw + pad; const y = y0 + Math.floor(i / cols) * ch + pad;
      const r = C / 2;
      for (let py = 0; py < C; py += 1) for (let px = 0; px < C; px += 1) {
        const d = Math.hypot(px + 0.5 - r, py + 0.5 - r);
        if (d > r + 5) continue;
        if (d > r) { dot(x + px, y + py, [240, 160, 60]); continue; }
        const k = (Math.floor(py / S) * N + Math.floor(px / S)) * 4;
        dot(x + px, y + py, [cell.data[k], cell.data[k + 1], cell.data[k + 2]]);
      }
      text(cell.label, x, y + C + 8, 2, [255, 255, 255]);
    });
    y0 += Math.ceil(row.cells.length / cols) * ch;
  }
  fs.writeFileSync(file, png(W, H, img));
}

const report = [];
for (const role of roles) {
  const rows = [];
  for (const species of buddies) {
    const kid = kidOf(species);
    for (const [name, n, input] of clips(role)) {
      const frames = [];
      for (let f = 0; f < n; f += 1) frames.push(paintScene({ kid, role, seed: 1, ...input(f) }));
      const file = `${out}/${role}-${species}-${name}.webp`;
      webp(file, frames);
      const { ms, n: kept } = webpMs(file);
      report.push(`${file.split('/').pop()}: ${n} frames, ${(n / FPS).toFixed(1)} s (the file holds ${kept} after merging repeats, ${(ms / 1000).toFixed(1)} s in all)`);
      if (Math.abs(ms - n * MS) > n) throw new Error(`${file}: ${ms} ms, want ${n * MS}`);
      // key frames for the contact sheet
      const step = name === 'work-cycle' ? 12 : name === 'finish' ? 4 : 12;
      const tag = name === 'work-cycle' ? 'W' : name === 'finish' ? 'F' : '';
      const cells = [];
      for (let f = 0; f < n; f += step) cells.push({ label: tag ? `${tag}${f}` : f < 72 ? `O${f}` : `Q${f - 72}`, data: frames[f] });
      rows.push({ label: `${species} ${name === 'work-cycle' ? 'work' : name === 'finish' ? 'finish' : 'over - quiet'}`, cells });
    }
  }
  sheet(`${out}/${role}-contact.png`, rows, 10);
  report.push(`${role}-contact.png`);
}
console.log(report.join('\n'));
