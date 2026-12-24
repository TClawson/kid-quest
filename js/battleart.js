// The battle screen's stage (battle.js): a pixel-art picture 256 x 112, two worlds torn open by the
// portal between them. Each side's half is its squad's home (the moon for the Star Rangers, the
// volcano for the Ember Clan, a pier in the fog for the Tide Watch, the deep forest for the Wild Runners, a hall of
// stained glass for the Castle Guard), the figure up now stands on the left or right of the rift, and
// its target on the other. What the dice said happens here: rays or lava through the portal, a shield's
// flash for a save, a burst for a hit that sticks, a beam of light for a figure that goes home.
//
// The figures' pictures are the workshop's (icons/workshop/<squad>.png, 64 x 80 each). A new squad
// adds its world to WORLDS and its shot to SHOTS; without them it gets the plain ones.

import { bayer, vnoise, h2, hexRgb, keptCanvas, lostCanvas } from './pixelkit.js';
import { recipeById, picCell, sheetUrl, PIC_W, PIC_H } from './craftrecipes.js';

export const SW = 256;
export const SH = 112;
const FLOOR = 88; // where the ground begins
const FEET = 108; // where a figure's base ends
const CX = [62, 194]; // the middle of each side's figure

const css = (c) => { const [r, g, b] = Array.isArray(c) ? c : hexRgb(c); return [r, g, b]; };
/** The step of a ramp for a level 0..1, dithered. */
const step = (cols, v, x, y) => cols[Math.max(0, Math.min(cols.length - 1, Math.floor(v * (cols.length - 1) + bayer(x, y))))];

// ---------- the worlds: (x, y) -> color, painted once; live(put, t, x0, x1) moves ----------

const WORLDS = {
  // the moon: a black sky full of stars, the home planet low over gray ridges, crystals, craters
  rangers: {
    rim: '#dfe9ff',
    paint(x, y) {
      const far = 62 + Math.round(vnoise(x, 3, 34, 5) * 16);
      const near = 76 + Math.round(vnoise(x, 9, 20, 8) * 12);
      if (y >= FLOOR || y > near) {
        if (y < FLOOR) return step(['#6d7296', '#565b80', '#43486b'], (y - near) / 14, x, y);
        const e = ((x % 64) - 40) / 13; const q = (y - 101) / 4;
        const d = e * e + q * q;
        if (d < 0.7) return '#4b5076';
        if (d < 1.15) return q < 0 ? '#5d6288' : '#c3c8e6';
        if (h2(x, y, 4) > 0.985) return '#d5d9f2';
        return step(['#aab0d2', '#9298bd', '#7b81a8', '#666b92'], (y - FLOOR) / 24, x, y);
      }
      if (y > far) return step(['#4a4f76', '#3a3f63', '#2f3355'], (y - far) / 22, x, y);
      const px = x - 28; const py = y - 26; const pd = Math.hypot(px, py);
      if (pd < 15) {
        const lit = (px * -0.5 + py * -0.6) / 15 + 0.45;
        const land = vnoise(x, y, 7, 21) > 0.56;
        return step(land ? ['#1f5b46', '#2f8f5b', '#6fd08c'] : ['#1b3a7a', '#2f6bc4', '#7cc0f5'], lit, x, y);
      }
      if (pd < 17) return bayer(x, y) > 0.45 ? '#4f7fd0' : '#171a3a';
      const s = h2(x, y, 11);
      if (s > 0.992) return '#ffffff';
      if (s > 0.984) return '#8d93c9';
      const band = vnoise(x + y * 1.6, y, 26, 40);
      return step(['#0d0f26', '#141735', '#241f52', '#3a2b6b'], band * 0.75 * (1 - y / 90), x, y);
    },
    live(put, t, x0, x1) {
      for (let i = 0; i < 14; i += 1) {
        const x = Math.floor(h2(i, 1, 3) * SW); const y = Math.floor(h2(i, 2, 3) * 52);
        if (x < x0 || x >= x1 || Math.hypot(x - 28, y - 26) < 18) continue;
        if (Math.sin(t * 1.6 + i * 2) > 0.55) { put(x, y, '#ffffff'); if (i % 3 === 0) { put(x - 1, y, '#8d93c9'); put(x + 1, y, '#8d93c9'); put(x, y - 1, '#8d93c9'); put(x, y + 1, '#8d93c9'); } }
      }
    },
  },
  // the volcano: a red dusk, the mountain with lava down its side, black rock with glowing cracks
  ember: {
    rim: '#ffe8c2',
    // lava light behind a dark figure
    halo(put, X) {
      for (let y = 22; y < FLOOR + 6; y += 1) for (let x = -40; x <= 40; x += 1) { const d = Math.hypot(x / 40, (y - 62) / 44); if (d < 1 && (1 - d) * 0.9 > bayer(x + 64, y)) put(X + x, y, d < 0.45 ? '#f28a35' : '#a63a1f'); }
    },
    paint(x, y) {
      const m = (a) => { const d = Math.abs(a - 212); return 20 + Math.max(0, d - 9) * 0.82 + vnoise(a, 2, 9, 4) * 5; };
      const near = 74 + Math.round(vnoise(x, 5, 17, 31) * 13);
      if (y >= FLOOR || y > near) {
        if (y < FLOOR) return step(['#3b2430', '#2c1a26', '#20121d'], (y - near) / 14, x, y);
        const c = Math.abs(vnoise(x, y * 2.4, 15, 77) - 0.5);
        if (c < 0.018) return '#ffd166';
        if (c < 0.04) return '#f2711c';
        if (c < 0.062) return '#8f2f1e';
        return step(['#57404a', '#46323d', '#372630', '#2a1b26'], (y - FLOOR) / 24, x, y);
      }
      if (y > m(x)) {
        const l = Math.abs(x - 212 - Math.sin(y / 7) * 3 - (y - 20) * 0.16);
        if (l < 2.2) return l < 1 ? '#ffe08a' : '#ff8c2e';
        if (l < 4) return '#a63a1f';
        return step(['#6b3a3c', '#512b34', '#3d212d'], (x - 170) / 90 + vnoise(x, y, 6, 9) * 0.3, x, y);
      }
      const glow = Math.max(0, 1 - Math.hypot(x - 212, (y - 18) * 1.2) / 62);
      return step(['#2a1230', '#4d1a38', '#86283a', '#c8452f', '#f28a35', '#ffd27a'], y / 150 + glow * 0.75, x, y);
    },
    live(put, t, x0, x1) {
      for (let i = 0; i < 16; i += 1) {
        const p = (t * (0.09 + h2(i, 4, 8) * 0.1) + h2(i, 5, 8)) % 1;
        const x = Math.round(h2(i, 6, 8) * SW + Math.sin(t + i) * 4); const y = Math.round(FLOOR + 14 - p * 90);
        if (x < x0 || x >= x1 || y < 0) continue;
        put(x, y, p < 0.4 ? '#ffd166' : p < 0.75 ? '#f2711c' : '#8f2f1e');
      }
      const puff = (t * 0.25) % 1;
      for (let i = 0; i < 5; i += 1) { const x = Math.round(212 + Math.sin(i * 2 + t * 0.7) * 3 + i); const y = Math.round(19 - puff * 6 - i * 3); if (x >= x0 && x < x1 && y >= 0) { put(x, y, '#7a4450'); put(x + 1, y, '#7a4450'); put(x, y + 1, '#5d3342'); } }
    },
  },
  // the pier at night: fog on a dark sea, a lighthouse on its rock (left) whose beam sweeps, the mast
  // of a wreck with a lamp on it (right), wet planks with the water glowing between them
  tide: {
    rim: '#d5fff4',
    paint(x, y) {
      if (y >= FLOOR) {
        const row = Math.floor((y - FLOOR) / 6); const gap = (y - FLOOR) % 6;
        const cut = (x + row * 37) % 58;
        if (gap === 5 || cut === 0) return h2(x >> 1, row, 6) > 0.72 ? '#2bb3a3' : '#0d2b38';
        if ((cut === 3 || cut === 55) && gap === 2) return '#c9b79a';
        const grain = vnoise(x, y * 5 + row * 40, 11, 15);
        return step(['#94836d', '#7a6a59', '#5f5249', '#483f3c'], (y - FLOOR) / 34 + grain * 0.55 - (gap === 0 ? 0.25 : 0), x, y);
      }
      // the lighthouse: white and red bands, a lit lamp room, a red cap
      const lx = x - 22; const wide = 4 + (y - 30) * 0.09;
      if (y >= 30 && y < 72 && Math.abs(lx) <= wide) {
        const shade = (lx + wide) / (wide * 2);
        return Math.floor((y - 30) / 9) % 2 ? step(['#e0605a', '#b83d44', '#7d2838'], shade, x, y) : step(['#f7f3e4', '#cfd3d2', '#8fa0ad'], shade, x, y);
      }
      if (y >= 28 && y < 30 && Math.abs(lx) <= 7) return '#26364a';
      if (y >= 20 && y < 28 && Math.abs(lx) <= 4) return lx % 4 === 0 ? '#26364a' : '#fff3bf';
      if (y >= 14 && y < 20 && Math.abs(lx) <= (y - 13) * 0.9) return '#b83d44';
      if (Math.hypot(lx / 22, (y - 78) / 9) < 1 + vnoise(x, y, 5, 3) * 0.2) return step(['#4d5b6b', '#36434f', '#26303c'], (y - 68) / 18, x, y);
      // the wreck: a broken bow, a leaning mast with a torn sail, a crow's nest and its lamp
      const mast = 232 - (y - 18) * 0.12;
      if (y >= 18 && y < 74 && Math.abs(x - mast) < 1.6) return x < mast ? '#6f5a49' : '#46382f';
      if (y >= 27 && y < 33 && Math.abs(x - mast) < 6 - (y - 27) * 0.5) return y === 27 ? '#a08a70' : '#6f5a49';
      if (y >= 18 && y < 23 && x > mast && x < mast + 9 - Math.abs(y - 20) * 2) return '#b83d44';
      const spar = 64 - (252 - x) * 0.12;
      if (x > mast && x < 252 && Math.abs(y - spar) < 1) return '#5a483b';
      if (x > mast + 2 && y > 34 + (x - mast) * 1.2 && y < spar - 2 - [0, 4, 1, 6, 2, 3][x % 6]) return step(['#cfc8ae', '#a3a496', '#74808a'], (x - mast) / 20 + (y % 7 === 0 ? 0.3 : 0), x, y);
      if (y >= 38 && y < 40 && x > 221 && x < mast) return '#46382f';
      if (y >= 40 && y < 46 && x >= 220 && x < 224) return y === 40 ? '#26364a' : '#fff3bf';
      const hull = 82 - (x - 204) * 0.32;
      if (x > 204 && y > Math.max(60, hull) - ((x * 7) % 5) * 0.5 && y < 84) return y > 72 && (y + x) % 9 === 0 ? '#1d2a33' : step(['#6f5a49', '#574539', '#3b302c'], (y - 60) / 26, x, y);
      // the sea, with a path of light, then the sky
      if (y > 70) {
        const w = vnoise(x, y * 4, 13, 52);
        if (w > 0.73) return y > 80 ? '#5fd6c6' : '#3f9fa5';
        return step(['#2f6f80', '#1f5266', '#143c50', '#0f2f42'], (y - 70) / 20 + w * 0.3, x, y);
      }
      const fogBand = Math.exp(-(((y - 62) / 11) ** 2)) * (0.35 + vnoise(x, y * 2, 28, 71) * 0.7);
      const s = h2(x, y, 23);
      if (y < 44 && s > 0.993) return '#e8fbff';
      const lamp = Math.max(0, 1 - Math.hypot(lx, y - 24) / 34) * 0.5 + Math.max(0, 1 - Math.hypot(x - 222, y - 43) / 22) * 0.4;
      return step(['#0c1c30', '#12304a', '#1c4a63', '#34707f', '#6aa3a5', '#a9cfca'], y / 150 + fogBand * 0.62 + lamp, x, y);
    },
    live(put, t, x0, x1) {
      // the beam sweeps over the water (it starts at the lamp, so only this half's part is drawn)
      const a = Math.sin(t * 0.45) * 0.3 + 0.1;
      for (let x = Math.max(x0, 28); x < Math.min(x1, 150); x += 1) {
        const mid = 24 + (x - 24) * a; const half = 1 + (x - 24) * 0.09;
        for (let y = Math.max(0, Math.floor(mid - half)); y <= mid + half && y < FLOOR; y += 1) if (bayer(x, y) < 0.42 * (1 - (x - 24) / 150)) put(x, y, '#fff3bf');
      }
      // fog drifts by, and the water glints between the planks
      for (let i = 0; i < 9; i += 1) {
        const w = 26 + h2(i, 1, 33) * 34; const y = 56 + Math.floor(h2(i, 2, 33) * 26);
        const x = ((h2(i, 3, 33) * 320 + t * (3 + h2(i, 4, 33) * 5)) % (SW + 80)) - 60;
        for (let j = 0; j < w; j += 1) { const X = Math.round(x + j); if (X >= x0 && X < x1 && bayer(X, y) < Math.sin((j / w) * Math.PI) * 0.6) put(X, y, '#a9cfca', 1, 2); }
      }
      for (let i = 0; i < 12; i += 1) { const x = Math.floor(h2(i, 5, 33) * SW); const y = 73 + Math.floor(h2(i, 6, 33) * 13); if (x >= x0 && x < x1 && Math.sin(t * 2 + i * 1.7) > 0.4) put(x, y, '#b9fff0', 3); }
    },
  },
  // the deep forest: giant trunks in green mist with shafts of light, a waterfall (right), leaves
  // hanging in from above, and the great fallen tree to stand on, with moss and glowing seeds
  wild: {
    rim: '#e9ffb0',
    paint(x, y) {
      if (y >= FLOOR) {
        const moss = vnoise(x, 7, 15, 61);
        if (y < FLOOR + 2 + moss * 7 && bayer(x, y) < 1.5 - (y - FLOOR) / (1 + moss * 7)) return step(['#b4d455', '#7fae3c', '#4d7f33', '#2f5a2c'], (y - FLOOR) / 9 + vnoise(x, y, 4, 8) * 0.35, x, y);
        const g = vnoise(x + y * 0.7, y * 5.5, 21, 44); // ridges of bark, running along the log
        const crack = Math.abs(g - 0.5);
        if (crack < 0.035) return '#24150f';
        if (h2(x >> 1, y >> 1, 9) > 0.994) return '#d6f55a';
        return step(['#a3714a', '#7d5236', '#5c3a28', '#3f2720'], (y - FLOOR) / 34 + (g > 0.5 ? 0.05 : 0.3) + vnoise(x, y, 5, 3) * 0.2, x, y);
      }
      // leaves hanging in from above
      const top = 7 + vnoise(x, 2, 19, 12) * 17 + vnoise(x, 5, 5, 13) * 5 - Math.max(0, 14 - Math.abs(x - 62) * 0.5) - Math.max(0, 12 - Math.abs(x - 188) * 0.5);
      if (y < top) return step(['#5f9e3a', '#2f6b34', '#1d4a2d', '#123324'], 1 - y / (top + 1) + vnoise(x, y, 4, 71) * 0.5 - 0.25, x, y);
      for (const [vx, len, s] of [[20, 42, 1], [96, 30, 2], [158, 36, 3], [236, 48, 4]]) {
        const at = vx + Math.round(Math.sin(y / 9 + s) * 2);
        if (y < len && x === at) return '#3f7d35';
        if (y < len && (y + s) % 7 < 2 && Math.abs(x - at) === 1 + ((y + s) % 7) && (x > at) === ((Math.floor((y + s) / 7) % 2) === 0)) return '#7fbf45';
      }
      // the near trunks, wide at the root, with a lit edge; the far ones pale in the mist
      for (const [tx, w, s] of [[4, 11, 1], [118, 9, 2], [150, 8, 3], [250, 12, 4]]) {
        const half = w + Math.max(0, y - 66) ** 1.5 * 0.13; const d = x - tx - Math.sin(y / 23 + s) * 2;
        if (Math.abs(d) < half) {
          const g = vnoise(x * 2.4 + Math.sin(y / 8) * 2, y * 0.5, 7, 30 + s);
          if (vnoise(x, y, 8, 50 + s) > 0.69) return d < 0 ? '#6f9e3a' : '#3f6b30';
          return step(['#7a5a3c', '#553b2b', '#3a2822', '#241a1b'], (d + half) / (half * 2) * 0.75 + (g < 0.42 ? 0.35 : 0), x, y);
        }
      }
      const fern = 80 - vnoise(x, 9, 13, 21) * 12 - (((x * 5) % 7) * 0.6);
      if (y > fern) return step(['#5c9a3c', '#357337', '#1f5231', '#143a28'], (y - fern) / 15 + vnoise(x, y, 3, 22) * 0.35, x, y);
      // the waterfall, down a mossy rock
      const fx = x - 210 - Math.sin(y / 15) * 1.5;
      if (y > 24 && Math.abs(fx) < 5 + (y - 24) * 0.03) return step(['#ffffff', '#d8f6ee', '#9fdccf', '#6bb5ae'], Math.abs(fx) / 8 + vnoise(x * 3, y * 0.4, 5, 91) * 0.5, x, y);
      if (y > 22 + vnoise(x, 3, 8, 17) * 6 && Math.abs(fx) < 17 + vnoise(y, 1, 7, 19) * 7) return step(['#6f9a5a', '#4c7850', '#365c48', '#284a40'], (fx + 20) / 44 + vnoise(x, y, 6, 18) * 0.35, x, y);
      for (const [tx, w, s] of [[36, 5, 5], [84, 4, 6], [174, 4, 7], [232, 4, 8]]) if (Math.abs(x - tx - Math.sin(y / 30 + s) * 1.5) < w + Math.max(0, y - 62) * 0.12) return step(['#6f9d6c', '#56855f', '#437155'], (x - tx + w) / (w * 2) + y / 300, x, y);
      const shaft = ((x + y * 0.62) % 74) / 74; // the light comes down slanting
      const light = shaft > 0.35 && shaft < 0.62 ? 0.3 * (1 - y / 120) : 0;
      return step(['#2f6650', '#4a8a5f', '#7fb573', '#b9d98c', '#edf5b5'], 0.72 - y / 150 + light - Math.abs(x - 128) / 700 - (vnoise(x, y, 17, 25) - 0.5) * 0.2, x, y);
    },
    live(put, t, x0, x1) {
      // the waterfall falls, seeds of light drift up
      for (let i = 0; i < 16; i += 1) {
        const y = 26 + ((h2(i, 1, 41) * 50 + t * (26 + h2(i, 2, 41) * 14)) % 46);
        const x = Math.round(210 + Math.sin(y / 15) * 1.5 + (h2(i, 3, 41) - 0.5) * 8);
        if (x >= x0 && x < x1) put(x, y, '#ffffff', 1, 3);
      }
      for (let i = 0; i < 15; i += 1) {
        const p = (t * (0.035 + h2(i, 4, 41) * 0.04) + h2(i, 5, 41)) % 1;
        const x = Math.round(h2(i, 6, 41) * SW + Math.sin(t * 0.8 + i * 2) * 6); const y = Math.round(FLOOR + 6 - p * 74);
        if (x < x0 || x >= x1) continue;
        const on = Math.sin(t * 2.2 + i * 1.9);
        put(x, y, on > 0 ? '#f4ffb8' : '#b4e61e');
        if (on > 0.5) { put(x - 1, y, '#b4e61e'); put(x + 1, y, '#b4e61e'); put(x, y - 1, '#b4e61e'); put(x, y + 1, '#b4e61e'); }
      }
    },
  },
  // the great hall by night: two tall stained glass windows, one with its middle knocked out and the
  // stars behind it, pillars and torches, colored light lying on the worn flagstones
  castle: {
    rim: '#f1e6ff',
    paint(x, y) {
      const PANE = ['#8a4fe0', '#f5a623', '#e03a4e', '#36a9e1', '#5b3fc4', '#ffd166', '#c92a6b', '#2f7fd0'];
      const pane = (a, b, s) => { // the shard a spot lies in, and how near its edge it is
        let d1 = 1e9; let d2 = 1e9; let id = 0;
        const gx = Math.floor(a / 8); const gy = Math.floor(b / 9);
        for (let j = gy - 1; j <= gy + 1; j += 1) for (let i = gx - 1; i <= gx + 1; i += 1) {
          const d = Math.hypot((i + 0.15 + h2(i, j, s) * 0.7) * 8 - a, (j + 0.15 + h2(i, j, s + 1) * 0.7) * 9 - b);
          if (d < d1) { d2 = d1; d1 = d; id = Math.floor(h2(i, j, s + 2) * 97); } else if (d < d2) d2 = d;
        }
        return { c: PANE[id % PANE.length], edge: d2 - d1 };
      };
      if (y >= FLOOR) {
        const row = y < 93 ? 0 : y < 101 ? 1 : 2; const from = [FLOOR, 93, 101][row]; const wide = [22, 30, 40][row];
        const cut = (x + row * 13) % wide;
        if (y === from || cut === 0) return '#1b1a26';
        const pool = Math.min(Math.hypot((x - 54) / 27, (y - 99) / 9), Math.hypot((x - 204) / 27, (y - 99) / 9)); // light through the windows
        if (pool < 1 && bayer(x, y) < (1 - pool) * 0.8) return pane(x * 0.8, y * 1.7, 7).c;
        if (h2(x, y, 14) > 0.996) return PANE[(x * 7 + y) % 8];
        return step(['#8b899d', '#6d6b82', '#535169', '#3d3b52'], (y - FLOOR) / 40 + h2(Math.floor((x + row * 13) / wide), row, 5) * 0.4 + vnoise(x, y, 4, 6) * 0.2 - (y === from + 1 || cut === 1 ? 0.2 : 0), x, y);
      }
      for (const [cx, hole] of [[44, 1], [212, 0]]) {
        const d = Math.abs(x - cx);
        const top = 6 + (d / 19) ** 2 * 19; // a pointed arch
        const topOut = 1 + (d / 24) ** 2 * 21;
        if (d < 19 && y > top && y < 72) {
          const rx = x - cx - 3; const ry = y - 35;
          const gone = hole && Math.hypot(rx, ry * 0.75) < 9 + vnoise(Math.atan2(ry, rx) * 9 + 40, 1, 3, 31) * 9;
          if (gone) return h2(x, y, 33) > 0.975 ? '#ffffff' : step(['#0b1030', '#1a1f52', '#33357a'], (y - 14) / 55, x, y);
          if (d < 1 || Math.abs(y - 50) < 1) return '#15131f';
          const p = pane(x, y, 21);
          if (p.edge < 1.1) return '#15131f';
          return p.edge > 5.4 && bayer(x, y) > 0.6 ? '#fff0c9' : p.c;
        }
        if (d < 24 && y > topOut && y < 77) return y > 72 ? step(['#a3a0b8', '#7d7a94'], (y - 72) / 5, x, y) : step(['#8f8ca6', '#69667f', '#4a4860'], (x - cx + 24) / 48 + ((y % 8) === 0 ? 0.35 : 0), x, y);
      }
      for (const px of [6, 88, 168, 250]) {
        const d = x - px; const half = y < 10 || y > 80 ? 9 : 6;
        if (Math.abs(d) <= half) return y === 10 || y === 80 ? '#2a283a' : step(['#a19eb5', '#77748c', '#525066', '#363448'], (d + half) / (half * 2) + (Math.abs(d) % 4 === 0 && half === 6 ? 0.18 : 0), x, y);
      }
      // torches on the pillars' far sides, and an old banner
      for (const tx of [106, 150]) {
        if (Math.abs(x - tx) < 2 && y >= 46 && y < 56) return y === 46 ? '#8a5a2a' : '#3b2a22';
        if (Math.abs(x - tx) < 3 - (45 - y) * 0.3 && y > 37 && y < 46) return y > 42 ? '#ffe08a' : '#ff9a3c';
      }
      const row = Math.floor(y / 9); const joint = (x + (row % 2) * 9) % 18;
      const warm = Math.max(0, 1 - Math.hypot(x - 106, y - 42) / 26, 1 - Math.hypot(x - 150, y - 42) / 26);
      if (y % 9 === 0 || joint === 0) return warm > 0.35 ? '#3a2630' : '#1a1828';
      if (warm > 0.1 && bayer(x, y) < warm * 0.8) return warm > 0.55 ? '#b5734a' : '#7a4f4a';
      return step(['#565370', '#43405a', '#322f47', '#252338'], y / 130 + h2(Math.floor((x + (row % 2) * 9) / 18), row, 3) * 0.4, x, y);
    },
    live(put, t, x0, x1) {
      // the torches flicker; panes of the windows light up one after another; dust hangs in the light
      for (const tx of [106, 150]) for (let i = 0; i < 5; i += 1) {
        const x = Math.round(tx + Math.sin(t * 7 + i * 2 + tx) * 1.6); const y = 44 - i * 2 - Math.round((Math.sin(t * 9 + i) + 1) * 0.8);
        if (x >= x0 && x < x1) put(x, y, i < 2 ? '#fff3bf' : i < 4 ? '#ffb347' : '#e8590c', i < 3 ? 2 : 1, 2);
      }
      for (let i = 0; i < 12; i += 1) {
        const x = Math.round((i % 2 ? 212 : 44) + (h2(i, 1, 51) - 0.5) * 30); const y = Math.round(40 + h2(i, 2, 51) * 28);
        if (x >= x0 && x < x1 && Math.sin(t * 1.3 + i * 2.4) > 0.75) { put(x, y, '#ffffff'); put(x + 1, y - 1, '#ffffff'); }
      }
      for (let i = 0; i < 12; i += 1) {
        const x = Math.round((i % 2 ? 206 : 52) + (h2(i, 3, 51) - 0.5) * 44 + Math.sin(t * 0.4 + i) * 5); const y = Math.round(58 + h2(i, 4, 51) * 30 + Math.sin(t * 0.3 + i * 2) * 5);
        if (x >= x0 && x < x1) put(x, y, ['#c4a5ff', '#ffd98a', '#8fd6ff'][i % 3]);
      }
    },
  },
  // any squad without its own world yet: green hills under a blue sky
  plain: {
    paint(x, y) {
      const near = 74 + Math.round(vnoise(x, 5, 24, 31) * 12);
      if (y > near) return step(['#8fd67a', '#63b35c', '#3f8a4a', '#2f6b4f'], (y - near) / 40, x, y);
      return step(['#4aa3e0', '#7cc4ee', '#bfe6f7', '#eaf8fb'], y / 90, x, y);
    },
  },
};
const worldOf = (squad) => WORLDS[squad] || WORLDS.plain;

// how each squad's shot looks: a straight ray, or a lobbed ball with a trail; arrows for the archer
const SHOTS = {
  rangers: { kind: 'ray', core: '#ffffff', mid: '#7df3ff', edge: '#2a8bf2', sound: 'ray' },
  ember: { kind: 'lob', core: '#fff3bf', mid: '#ff9f1c', edge: '#d9480f', sound: 'lava' },
  tide: { kind: 'lob', core: '#f4fffb', mid: '#5eead4', edge: '#0b7285', sound: 'splash' },
  wild: { kind: 'lob', core: '#fbffe0', mid: '#c0eb3a', edge: '#5c940d', sound: 'lava' },
  castle: { kind: 'ray', core: '#ffffff', mid: '#ffc34d', edge: '#7a3fd0', sound: 'ray' },
  plain: { kind: 'ray', core: '#ffffff', mid: '#ffe066', edge: '#f08c00', sound: 'ray' },
};
export const shotOf = (squad) => SHOTS[squad] || SHOTS.plain;

// ---------- the pictures ----------

// Where each figure's shot leaves its picture, by its pose's number: [x, y] in the 64 x 80 cell, and
// 'left' for a picture that faces left (they are turned to face the portal). Others: the plain place.
const AIM = {
  'ranger-rifleman': [[60, 33], [62, 28], [62, 30]],
  'ranger-veteran': [[8, 28, 'left'], [58, 12], [62, 37]],
  'ranger-heavy': [[62, 37], [59, 50], [54, 13]],
  'ranger-sharpshooter': [[62, 27], [62, 25], [62, 34]],
  'ranger-engineer': [[9, 23, 'left'], [62, 27], [40, 8]],
  'ranger-hero': [[18, 4, 'left']],
  'ember-warrior': [[47, 5], [2, 61, 'left']],
  'ember-flamecaller': [[15, 5, 'left'], [41, 18], [50, 28]],
  'ember-hauler': [[12, 8, 'left'], [38, 25], [10, 22, 'left']],
  'ember-stalker': [[55, 18], [62, 28], [57, 36]],
  'ember-shaper': [null, [16, 8, 'left'], [9, 13, 'left']],
  'ember-hero': [[53, 45]],
  'tide-harpooner': [[9, 2, 'left'], [62, 41], null],
  'tide-captain': [[2, 61, 'left'], [62, 20], [1, 62, 'left']],
  'tide-diver': [[46, 64], [61, 41], [57, 48]],
  'tide-lookout': [[59, 28], [62, 45], [62, 27]],
  'tide-wavewright': [[62, 27], [60, 27], [62, 46]],
  'tide-hero': [[55, 8]],
  'wild-outrunner': [[62, 39], [62, 33], [2, 35, 'left']],
  'wild-trailbreaker': [[20, 4], [3, 27, 'left'], [4, 28, 'left']],
  'wild-deadfall': [[50, 24], [9, 26, 'left'], [8, 47, 'left']],
  'wild-hush': [[62, 32], [62, 28], [15, 55, 'left']],
  'wild-seedkeeper': [[36, 30], [11, 16, 'left'], [42, 34]],
  'castle-shieldbearer': [[62, 36], [1, 28, 'left'], [60, 14]],
  'castle-gatewarden': [[50, 13], [1, 17, 'left'], [13, 58, 'left']],
  'castle-bellringer': [[26, 62, 'left'], [59, 52], [50, 10]],
  'castle-wingbow': [[60, 33], [2, 43, 'left'], [44, 47]],
  'castle-glassbinder': [[43, 32], [62, 24], [2, 48, 'left']],
  'wild-hero': [[14, 42, 'left']],
  'castle-hero': [[58, 52]],
};
/** A figure's muzzle, as steps toward the portal from its middle and up from its feet; and whether its picture is turned round. */
function aimOf(f) {
  const [x, y, left] = AIM[f?.r]?.[f.p] || [56, 34];
  return { dx: left ? PIC_W / 2 - x : x - PIC_W / 2, up: PIC_H - y, left: Boolean(left) };
}

const sheets = new Map();
/** A squad's sheet of pictures, loading it the first time (null until it is here). */
export function sheet(squad) {
  let s = sheets.get(squad);
  if (!s) { s = new Image(); s.src = sheetUrl(squad); sheets.set(squad, s); }
  return s.complete && s.naturalWidth ? s : null;
}
/** A figure's picture as CSS (a cell of its squad's sheet), k screen pixels per art pixel. */
export function spriteCss(recipeId, pose, k = 1) {
  const r = recipeById(recipeId);
  const cell = r && (picCell(r, pose) || picCell(r, 0));
  if (!cell) return '';
  return `width:${PIC_W * k}px;height:${PIC_H * k}px;background:url(${sheetUrl(r.squad)}) -${cell[0] * k}px -${cell[1] * k}px / ${3 * PIC_W * k}px auto no-repeat;image-rendering:pixelated`;
}

// ---------- the stage ----------

/**
 * A stage on a canvas. Its scene: { squads: [left, right] }; its figures: set(side, { r, p } or null).
 * say(sound) plays a sound. All the effects return a promise that resolves when they are over.
 */
export function makeStage(canvas, { squads, sound = () => {}, still = false }) {
  canvas.width = SW; canvas.height = SH;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  let back = null;
  const paintBack = () => {
    const c = keptCanvas(SW, SH);
    const x = c.getContext('2d');
    const im = x.createImageData(SW, SH);
    for (let j = 0; j < SH; j += 1) {
      for (let i = 0; i < SW; i += 1) {
        const [r, gg, b] = css(worldOf(squads[i < SW / 2 ? 0 : 1]).paint(i, j));
        const o = (j * SW + i) * 4;
        im.data[o] = r; im.data[o + 1] = gg; im.data[o + 2] = b; im.data[o + 3] = 255;
      }
    }
    x.putImageData(im, 0, 0);
    return c;
  };
  const put = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

  const figs = [null, null]; // { r, p, at (when it came), flash, gone }
  let fx = [];
  let shake = 0;
  let party = null; // the winners' scene
  let alive = true;
  let raf = 0;
  const now = () => performance.now() / 1000;
  const spare = document.createElement('canvas'); spare.width = PIC_W; spare.height = PIC_H;
  const sg = spare.getContext('2d', { willReadFrequently: true });

  /** A figure's picture at x (its middle), feet at y; o: { flip, tint, amount, cut (0..1 dissolved upward), dark }. */
  function drawFig(f, x, y, o = {}) {
    const r = recipeById(f.r);
    const im = r && sheet(r.squad);
    const cell = r && (picCell(r, f.p) || picCell(r, 0));
    if (!im || !cell) return;
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, PIC_W, PIC_H);
    sg.drawImage(im, cell[0], cell[1], PIC_W, PIC_H, 0, 0, PIC_W, PIC_H);
    if (o.tint) { sg.globalCompositeOperation = 'source-atop'; sg.globalAlpha = o.amount ?? 0.7; sg.fillStyle = o.tint; sg.fillRect(0, 0, PIC_W, PIC_H); sg.globalAlpha = 1; }
    g.save();
    g.translate(Math.round(x), Math.round(y - PIC_H));
    if (Boolean(o.flip) !== aimOf(f).left) g.scale(-1, 1);
    if (o.cut == null) {
      if (o.rim && !o.tint) rim(o.rim);
      g.drawImage(spare, -PIC_W / 2, 0);
    }
    else {
      // beamed home: its rows of pixels fly up, the lowest last
      for (let j = 0; j < PIC_H; j += 1) {
        const p = o.cut * 1.7 - (j / PIC_H) * 0.7;
        if (p >= 1) continue;
        const lift = p > 0 ? p * p * 70 : 0;
        g.globalAlpha = p > 0 ? 1 - p : 1;
        g.drawImage(spare, 0, j, PIC_W, 1, -PIC_W / 2, Math.round(j - lift), PIC_W, 1);
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }

  // a thin edge of light round the figure in spare, so a dark one stands out from a dark world
  const edge = document.createElement('canvas'); edge.width = PIC_W; edge.height = PIC_H;
  const eg = edge.getContext('2d', { willReadFrequently: true });
  function rim(color) {
    eg.globalCompositeOperation = 'source-over';
    eg.clearRect(0, 0, PIC_W, PIC_H);
    eg.drawImage(spare, 0, 0);
    eg.globalCompositeOperation = 'source-in';
    eg.fillStyle = color; eg.fillRect(0, 0, PIC_W, PIC_H);
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1]]) g.drawImage(edge, i - PIC_W / 2, j);
  }

  const riftX = (y, t) => SW / 2 + Math.sin(y / 9 + t * 1.7) * 3 + Math.sin(y / 4.3 - t * 2.3) * 1.4;
  function drawRift(t) {
    for (let y = 0; y < SH; y += 1) {
      const x = riftX(y, t);
      const w = 4 + Math.sin(y / 13 + t) * 1.5 + 3 * Math.exp(-(((y - 56) / 30) ** 2));
      put(x - w - 2, y, '#3b1f7a', 2);
      put(x + w, y, '#3b1f7a', 2);
      put(x - w, y, '#7048e8', Math.round(w * 2));
      put(x - w * 0.6, y, '#b197fc', Math.round(w * 1.2));
      put(x - w * 0.25, y, '#ffffff', Math.max(1, Math.round(w * 0.5)));
    }
    for (let i = 0; i < 10; i += 1) {
      const p = (t * 0.35 + h2(i, 1, 60)) % 1;
      const a = h2(i, 2, 60) * 6.28;
      put(SW / 2 + Math.cos(a) * (6 + p * 22), 56 + Math.sin(a) * (10 + p * 46), p < 0.5 ? '#e5dbff' : '#9775fa');
    }
  }

  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!canvas.isConnected) return;
    if (!still || fx.length || party) draw(now());
  }
  function draw(t) {
    if (!back || lostCanvas(back)) back = paintBack();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (party) { drawParty(t); return; }
    const s = shake > t ? Math.round(Math.sin(t * 70) * 3 * Math.min(1, (shake - t) * 4)) : 0;
    if (s) g.setTransform(1, 0, 0, 1, s, 0);
    g.drawImage(back, 0, 0);
    [0, 1].forEach((side) => worldOf(squads[side]).live?.(put, t, side ? SW / 2 : 0, side ? SW : SW / 2));
    drawRift(t);
    [0, 1].forEach((side) => {
      const f = figs[side];
      if (!f) return;
      const x = CX[side]; const age = t - f.at;
      // it steps in from its edge with a hop
      const inn = Math.min(1, age / 0.28);
      const dx = (1 - inn) * (side ? 60 : -60);
      const joy = f.joy > t ? Math.abs(Math.sin((f.joy - t) * 9)) * 9 : 0;
      const hop = Math.sin(inn * Math.PI) * 10 + joy;
      worldOf(squads[side]).halo?.(put, x + dx);
      put(x + dx - 24, FEET - 4, 'rgba(0,0,0,0.35)', 48, 4);
      const fl = f.flash && f.flash.until > t ? f.flash : null;
      drawFig(f, x + dx, FEET - hop, { flip: side === 1, rim: worldOf(squads[side]).rim, tint: fl && Math.floor(t * 16) % 2 ? fl.color : null, cut: f.gone ? Math.min(1, (t - f.gone) / 1.3) : null });
    });
    if (held && figs[held.side]) drawHeld(t);
    for (const e of fx) if (t >= e.t0) e.draw(Math.min(1, (t - e.t0) / e.len), t);
    const over = fx.filter((e) => t >= e.t0 + e.len);
    if (over.length) { fx = fx.filter((e) => !over.includes(e)); over.forEach((e) => e.done()); }
  }

  /** A curved shield of light in front of a figure. */
  function shield(x, y, side, color, a) {
    g.globalAlpha = Math.max(0, a);
    for (let j = -26; j <= 26; j += 1) {
      const bend = Math.round(7 * (1 - (j / 26) ** 2));
      put(x + (side ? -bend : bend - 2), y + j, color, 3);
      put(x + (side ? -bend : bend), y + j, '#ffffff', 1);
    }
    g.globalAlpha = 1;
  }
  const effect = (len, drawIt, wait = 0) => new Promise((done) => { fx.push({ t0: now() + wait, len, draw: drawIt, done }); });

  /** How the figure standing on a side shoots: like its own clan, also in a mixed squad. */
  const lookOf = (side) => shotOf(recipeById(figs[side]?.r)?.squad || squads[side]);

  /**
   * One die's shot from side to the other. how: 'miss', 'save' or 'hit'; big: a heavy's.
   */
  function shoot(side, how, { big = false, wait = 0, n = 0, from = null } = {}) {
    const look = lookOf(side);
    const dir = side ? -1 : 1;
    const gun = aimOf(figs[side]);
    const [x0, y0] = from || [CX[side] + dir * gun.dx, FEET - gun.up];
    const miss = how === 'miss';
    const x1 = miss ? (side ? -20 : SW + 20) : how === 'save' ? CX[1 - side] - dir * 34 : CX[1 - side] - dir * 8;
    const y1 = miss ? [6, 14, 24, 2][n % 4] : 60 + ((n * 7) % 13) - 4;
    const w = big ? 5 : 3;
    if (!from) setTimeout(() => sound(look.sound), wait * 1000);
    const fly = effect(from ? 0.1 : look.kind === 'ray' ? 0.3 : 0.5, (p) => {
      const at = (q) => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - (look.kind === 'lob' && !from ? Math.sin(q * Math.PI) * 26 : 0)];
      const ray = look.kind === 'ray';
      const tail = ray ? 0.45 : 0.3;
      const steps = 70;
      // the edge first, then the middle, then the bright heart, so none cuts into the next
      for (const [color, more, part] of [[look.edge, 2, 1], [look.mid, 0, 1], [look.core, ray ? -2 : -1, ray ? 1 : 0.4]]) {
        for (let i = 0; i <= steps * part; i += 1) {
          const q = p - (i / steps) * tail;
          if (q < 0) break;
          const [x, y] = at(q);
          const d = Math.round((ray ? w : (w + 5) * (1 - i / steps)) + more);
          if (d > 0) put(x - d / 2, y - d / 2, color, d, d);
        }
      }
    }, wait);
    return fly.then(() => {
      if (miss) return null;
      const X = CX[1 - side];
      if (how === 'save') {
        sound('block');
        return effect(0.35, (p) => { shield(X - dir * 30, 60, 1 - side, '#ffe066', 1 - p); burst(x1, y1, p, ['#ffffff', '#ffe066', '#74c0fc'], 12, n); });
      }
      sound('zap');
      shake = now() + 0.3;
      if (figs[1 - side]) figs[1 - side].flash = { color: '#ffffff', until: now() + 0.45 };
      return effect(0.45, (p) => burst(X - dir * 6, y1, p, [look.core, look.mid, look.edge, '#ffffff'], big ? 34 : 22, n));
    });
  }
  // the hits that hang in the air before the target, until its saves are rolled
  let held = null; // { side, n, big, t0 }
  const heldAt = (i, t) => { const dir = held.side ? -1 : 1; return [CX[1 - held.side] - dir * (40 + (i % 2) * 7), 44 + ((i * 13) % 36) + Math.sin(t * 7 + i * 2) * 1.5]; };
  function drawHeld(t) {
    const look = lookOf(held.side);
    const gun = aimOf(figs[held.side]);
    const x0 = CX[held.side] + (held.side ? -1 : 1) * gun.dx; const y0 = FEET - gun.up;
    for (let i = 0; i < held.n; i += 1) {
      const p = Math.min(1, (t - held.t0 - i * 0.1) / 0.3);
      if (p <= 0) continue;
      const [x1, y1] = heldAt(i, t);
      for (let k = p < 1 ? 5 : 3; k >= 0; k -= 1) { // a short tail, longer while it flies
        const q = p - k * (p < 1 ? 0.06 : 0.02);
        const x = x0 + (x1 - x0) * q; const y = y0 + (y1 - y0) * q;
        const r = (held.big ? 10 : 7) - k + Math.round(Math.sin(t * 20 + i));
        put(x - r / 2 - 1, y - r / 2 - 1, look.edge, r + 2, r + 2);
        put(x - r / 2, y - r / 2, look.mid, r, r);
        if (!k) put(x - r / 4, y - r / 4, look.core, Math.ceil(r / 2), Math.ceil(r / 2));
      }
    }
  }
  function hold(side, n, big) {
    held = { side, n, big, t0: now() };
    for (let i = 0; i < n; i += 1) setTimeout(() => sound(lookOf(side).sound), i * 100);
  }
  /** The held hits strike, one after another: 'save' or 'hit' each. */
  async function strike(side, hows, big) {
    for (let i = 0; i < hows.length; i += 1) {
      const from = held ? heldAt(held.n - 1, now()) : null;
      if (held) { held.n -= 1; if (!held.n) held = null; }
      shoot(side, hows[i], { n: i, big, from });
      await new Promise((r) => { setTimeout(r, i < hows.length - 1 ? 320 : 650); });
      if (!alive) return;
    }
  }

  function burst(x, y, p, cols, n, seed) {
    if (p < 0.25) { const r = 4 + p * 40; put(x - r / 2, y - r / 2, cols[0], r, r); }
    for (let i = 0; i < n; i += 1) {
      const a = h2(i, seed, 90) * 6.28; const v = 10 + h2(i, seed, 91) * 30;
      const s = p < 0.5 ? 3 : 2;
      put(x + Math.cos(a) * v * p, y + Math.sin(a) * v * p + 18 * p * p, cols[i % cols.length], s, s);
    }
  }

  /** The figure on a side is beamed home: a column of light takes it up. */
  function home(side) {
    const f = figs[side];
    if (!f) return Promise.resolve();
    sound('beam');
    f.gone = now();
    const x = CX[side];
    return effect(1.5, (p, t) => {
      const w = Math.round(30 * Math.sin(Math.min(1, p * 1.05) * Math.PI));
      g.globalAlpha = 0.35; put(x - w, 0, '#a5d8ff', w * 2, FEET);
      g.globalAlpha = 0.6; put(x - w * 0.6, 0, '#e7f5ff', Math.round(w * 1.2), FEET);
      g.globalAlpha = 1;
      for (let i = 0; i < 18; i += 1) { const q = (t * 1.2 + h2(i, 3, 70)) % 1; put(x - w + h2(i, 4, 70) * w * 2, FEET - q * FEET, i % 2 ? '#ffffff' : '#74c0fc', 1, 4); }
    }).then(() => { if (figs[side] === f) figs[side] = null; });
  }

  /** A ring of light round a figure (a rally, an order, cover taken). */
  const glow = (side, color) => effect(0.6, (p) => {
    for (let i = 0; i < 26; i += 1) { const a = (i / 26) * 6.28; put(CX[side] + Math.cos(a) * (14 + p * 26), FEET - 6 - p * 60 + Math.sin(a) * 6, color, 2, 3); }
  });

  // ---- the winners: their world over the whole stage, the squad lined up, sparks in the sky ----
  function celebrate(side, list) {
    const c = keptCanvas(SW, SH);
    const x = c.getContext('2d');
    const w = worldOf(squads[side]);
    for (let j = 0; j < SH; j += 1) for (let i = 0; i < SW; i += 1) { x.fillStyle = w.paint(i, j); x.fillRect(i, j, 1, 1); }
    party = { side, list, back: c, t0: now(), world: w };
  }
  function drawParty(t) {
    const age = t - party.t0;
    g.drawImage(party.back, 0, 0);
    put(0, 0, 'rgba(20,10,45,0.45)', SW, SH);
    party.world.live?.(put, t, 0, SW);
    // fireworks of Sparks
    for (let i = 0; i < 6; i += 1) {
      const q = (age * 0.55 + i / 6) % 1; const k = Math.floor(age * 0.55 + i / 6);
      const x = 20 + h2(i, k, 50) * (SW - 40); const y = 10 + h2(i, k, 51) * 34;
      if (q < 0.7) for (let j = 0; j < 14; j += 1) { const a = (j / 14) * 6.28; const r = q * 26; put(x + Math.cos(a) * r, y + Math.sin(a) * r + q * q * 14, ['#ffd43b', '#ffffff', '#b197fc', '#63e6be'][(i + j) % 4], q < 0.4 ? 2 : 1, q < 0.4 ? 2 : 1); }
    }
    // the squad behind in the shade, the star of the battle in front on a gold step
    const star = party.list.find((f) => f.star) || party.list[0];
    const rest = party.list.filter((f) => f !== star);
    const half = Math.ceil(rest.length / 2);
    const show = (f, i, x, y, tint) => {
      const come = Math.max(0, Math.min(1, (age - i * 0.14) / 0.35));
      if (come <= 0) return;
      const hop = age > 1.2 ? Math.max(0, Math.sin(age * 5 - i * 0.8)) * 5 : 0;
      drawFig(f, x, y - (1 - come) * 110 - hop, { flip: party.side === 1, rim: tint ? null : party.world.rim, tint, amount: 0.28 });
    };
    rest.forEach((f, i) => {
      const left = i < half;
      const k = left ? i : i - half;
      show(f, i, SW / 2 + (left ? -1 : 1) * (48 + k * 29), FEET - 8 + (k % 2) * 6, '#1a1040');
    });
    put(SW / 2 - 34, FEET - 8, '#a86b00', 68, 12); put(SW / 2 - 34, FEET - 8, '#ffd43b', 68, 6); put(SW / 2 - 34, FEET - 8, '#fff3bf', 68, 1);
    if (star) show(star, rest.length + 1, SW / 2, FEET - 5, null);
  }

  frame();
  return {
    /** Puts a figure on a side (it steps in when it is a new one), or takes it off. */
    set(side, f) {
      const was = figs[side];
      if (!f) { if (!was?.gone) figs[side] = null; return; }
      if (was && was.id === f.id && !was.gone) return;
      figs[side] = { id: f.id, r: f.r, p: f.p, at: now() - (still ? 1 : 0) };
    },
    shoot, hold, strike, home, glow, celebrate,
    /** The whole stage shakes; a figure hops for joy; everything still going is put away (Undo). */
    quake() { shake = now() + 0.6; },
    hop(side) { if (figs[side]) figs[side].joy = now() + 1; },
    calm() { party = null; held = null; },
    redraw() { draw(now()); },
    stop() { alive = false; cancelAnimationFrame(raf); fx.forEach((e) => e.done()); fx = []; },
  };
}
