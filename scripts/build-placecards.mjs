// Make the place cards' postcards (js/placecards.js): every map's village painted as the game
// paints it (summer, by day, its landmark's still first frame), the 224 x 224 square round the
// map's focus saved as icons/places/<id>.png at one picture pixel per village pixel, in a headless
// Chromium; plus icons/places/manifest.json (each picture's square of the village and the
// fingerprint of its pixels, which the smoke test test/smoke/placecards.mjs checks the villages
// against). Run it after a village's painting, its landmark or a focus changes:
//   npm run build:placecards
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { serve } from '../test/helpers/serve.mjs';
import { PLACE_CARDS, PLACE_DIR, PLACE_SIZE, placeCut, placeFile } from '../js/placecards.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, PLACE_DIR);
fs.mkdirSync(dir, { recursive: true });
const ids = Object.keys(PLACE_CARDS);

// ---- a PNG of opaque pixels: 8-bit RGB, each row with the filter that packs it best ----
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};
function pngRGB(rgba, w, h) {
  const line = w * 3;
  const rows = [];
  let prev = Buffer.alloc(line);
  for (let y = 0; y < h; y += 1) {
    const cur = Buffer.alloc(line);
    for (let x = 0; x < w; x += 1) {
      const a = rgba[(y * w + x) * 4 + 3];
      if (a !== 255) throw new Error(`a postcard pixel is not opaque (${x}, ${y})`);
      for (let k = 0; k < 3; k += 1) cur[x * 3 + k] = rgba[(y * w + x) * 4 + k];
    }
    const paeth = (l, u, ul) => { const p = l + u - ul; const pl = Math.abs(p - l); const pu = Math.abs(p - u); const pul = Math.abs(p - ul); return pl <= pu && pl <= pul ? l : pu <= pul ? u : ul; };
    let best = null;
    for (let f = 0; f < 5; f += 1) {
      const out = Buffer.alloc(line + 1); out[0] = f;
      let cost = 0;
      for (let i = 0; i < line; i += 1) {
        const l = i >= 3 ? cur[i - 3] : 0; const u = prev[i]; const ul = i >= 3 ? prev[i - 3] : 0;
        const v = (cur[i] - [0, l, u, (l + u) >> 1, paeth(l, u, ul)][f]) & 0xff;
        out[i + 1] = v; cost += v < 128 ? v : 256 - v;
      }
      if (!best || cost < best.cost) best = { out, cost };
    }
    rows.push(best.out);
    prev = cur;
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const site = await serve(root);
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// an empty page from the server, so the painters load as the app loads them
await page.goto(`${site.url}blank`);
await page.setContent('<!doctype html><meta charset="utf-8"><title>place cards</title>');
const painted = await page.evaluate(async (list) => {
  const P = await import('/scripts/placecards-paint.mjs');
  const out = {};
  for (const id of list) {
    const card = await P.paintPostcard(id);
    const { data } = card.getContext('2d').getImageData(0, 0, card.width, card.height);
    let bin = ''; for (let i = 0; i < data.length; i += 1) bin += String.fromCharCode(data[i]);
    out[id] = { rgba: btoa(bin), print: await P.pixelPrint(card) };
  }
  return out;
}, ids);

const manifest = { size: PLACE_SIZE, places: {} };
for (const id of ids) {
  const file = placeFile(id);
  fs.writeFileSync(path.join(root, file), pngRGB(Buffer.from(painted[id].rgba, 'base64'), PLACE_SIZE, PLACE_SIZE));
  manifest.places[id] = { file, cut: placeCut(id), fingerprint: painted[id].print };
}
// each file read back as the app reads it: the same pixels
const back = await page.evaluate(async (list) => {
  const P = await import('/scripts/placecards-paint.mjs');
  const out = {};
  for (const [id, file] of list) out[id] = await P.pixelPrint(await P.loadPicture(`/${file}?${Date.now()}`));
  return out;
}, ids.map((id) => [id, placeFile(id)]));
await browser.close();
site.close();
if (errors.length) throw new Error(errors.join('\n'));
for (const id of ids) {
  if (back[id] !== manifest.places[id].fingerprint) throw new Error(`${placeFile(id)} does not read back as painted`);
  console.log(`made ${placeFile(id)} ${manifest.places[id].fingerprint} ${fs.statSync(path.join(root, placeFile(id))).size} bytes`);
}
fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 1).replace(/\[\s+([\d,\s]+?)\s+\]/g, (m, a) => `[${a.split(/,\s*/).join(', ')}]`)}\n`);
// pictures no map makes any more
const keep = new Set(ids.map((id) => `${id}.png`));
for (const f of fs.readdirSync(dir)) if (f.endsWith('.png') && !keep.has(f)) { fs.rmSync(path.join(dir, f)); console.log(`removed ${f}`); }
