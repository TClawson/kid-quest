// Pictures for the dino dig (dig.js): each map's dig site seen from above (ground, the cliff
// with its rock layers, scree, the creek, rocks, trees and landmarks), holes, the shovels,
// and every find (bones, skulls, treasures). Sites are painted with Z fine pixels per game
// pixel, like the fishing lake.
import { pixelBuffer, Buf, ramp, mix, vnoise, h2, bayer, clamp, keptCanvas } from './pixelkit.js';
import { findInfo, DINOS } from './digfinds.js';

const INK = '#1b1430';
const TIDE = 16; // how far the tide goes out on the beach (dig.js TIDE_OUT)
const doc = () => globalThis.document;
function canvas(w, h) { const c = doc().createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function bufCanvas(b) {
  const c = keptCanvas(b.W, b.H); const x = c.getContext('2d');
  b.each((px, py) => { const col = b.get(px, py); if (col) { x.fillStyle = col; x.fillRect(px + b.pad, py + b.pad, 1, 1); } });
  return c;
}

// ---------- each map's look ----------
// ground: 3 tones (dark, mid, light); cliff: the rock face's layers top to bottom; lip: the
// plateau on top; dirt: what a hole shows; layers: the 5 dig depths; rock; creek; bits: tiny
// things on the ground.
export const SITE_LOOKS = {
  'bg-meadow': {
    ground: ['#4f8f3f', '#5fa84a', '#76bd58'], lip: ['#5fa84a', '#86c766'], cliff: ['#c9956a', '#b07850', '#d9ad7c', '#9c6544', '#c08a5c', '#8a5638'],
    dirt: ['#5c3a1e', '#8b5a2b'], layers: ['#8b5a2b', '#7a4a26', '#a0662e', '#6e4a3a', '#594038'], rock: '#9a978e', creek: ['#d8c49a', '#c2ab7e', '#a78f63'],
    bits: ['#ffd43b', '#ffffff', '#f783ac', '#3d7a30'], soft: true,
  },
  'bg-castle': {
    ground: ['#46804a', '#559458', '#6aa968'], lip: ['#559458', '#7cb877'], cliff: ['#9aa0a6', '#868c94', '#adb3b8', '#787e86', '#9298a0', '#6a7078'],
    dirt: ['#4a3626', '#6e5038'], layers: ['#6e5038', '#5e4636', '#7a6a5a', '#545a60', '#44484e'], rock: '#8e9096', creek: ['#c9bfa8', '#b0a68e', '#958b74'],
    bits: ['#ffffff', '#ffd43b', '#9775fa', '#2f6a34'], wall: true,
  },
  'bg-sunset': {
    ground: ['#d9b57a', '#e8c98e', '#f4dcaa'], lip: ['#e8c98e', '#f4dcaa'], cliff: ['#e08850', '#c96a3a', '#eea468', '#b0552e', '#d97c48', '#9a4a2a'],
    dirt: ['#a8814a', '#c9a066'], layers: ['#c9a066', '#b88c56', '#a87a4a', '#966a40', '#7e5a38'], rock: '#b8a68e', creek: ['#c9a066', '#b88c56', '#a87a4a'],
    bits: ['#ffffff', '#ffa8a8', '#ffd8a8', '#e8590c'], soft: true, sea: ['#2b8fcf', '#4dabf7', '#a5d8ff'],
  },
  'bg-ocean': {
    ground: ['#256a7c', '#2f7f8f', '#3b97a3'], lip: ['#1e3352', '#2c4a70'], cliff: ['#3a5a80', '#274060', '#4a6e96', '#203654', '#ff8787', '#1a2c46'],
    dirt: ['#1e5464', '#2f7484'], layers: ['#c9b98a', '#a89c74', '#7e7458', '#6a6250', '#585446'], rock: '#ff8787', creek: ['#bfb48c', '#aaa078', '#948a66'],
    bits: ['#ff8787', '#ffffff', '#ffa94d', '#e599f7'], soft: true, tint: 'rgba(28,93,153,0.25)', under: true, coral: ['#ff8787', '#ffa94d', '#e599f7'],
  },
  'bg-volcano': {
    ground: ['#4a3e3c', '#5a4c48', '#6e605a'], lip: ['#3a8a3a', '#56a84a'], cliff: ['#3a3034', '#2a2226', '#4a3e42', '#c2410c', '#36292c', '#221a1e'],
    dirt: ['#2a2226', '#4a3a36'], layers: ['#4a3a36', '#5a3a30', '#7a3a24', '#a84420', '#d9531e'], rock: '#3e3638', creek: ['#ff922b', '#e8590c', '#ffd43b'],
    bits: ['#868e96', '#ff922b', '#adb5bd', '#2a2226'],
  },
  'bg-rainforest': {
    ground: ['#175530', '#1f6b3a', '#2b8a3e'], lip: ['#1f6b3a', '#2b8a3e'], ferns: true, cliff: ['#6a7a50', '#5a6a42', '#7e8e5e', '#4e5a38', '#3a7d38', '#40482e'],
    dirt: ['#4a2e1a', '#6e4428'], layers: ['#6e4428', '#7a3e22', '#8a4a26', '#6a3a2a', '#523026'], rock: '#7e8478', creek: ['#4aa3c9', '#3a8ab0', '#8ad0e8'],
    bits: ['#ff6b6b', '#ffd43b', '#da77f2', '#1e4a20'],
  },
  'bg-fjord': {
    ground: ['#c8d4d8', '#dde6ea', '#f1f5f7'], lip: ['#dde6ea', '#ffffff'], cliff: ['#7e8a94', '#6a7680', '#949ea8', '#5a646e', '#8a96a0', '#4e5862'],
    dirt: ['#5a4a3e', '#7a6656'], layers: ['#7a6656', '#6a5a4e', '#8aa4b4', '#5e6e7a', '#4a5660'], rock: '#7c848c', creek: ['#5aa8d8', '#3a88c0', '#b8e0f4'],
    bits: ['#ffffff', '#a5d8ff', '#6a7680', '#d0ebff'],
  },
  'bg-west': {
    ground: ['#c4845a', '#d39a68', '#e2b27e'], lip: ['#c4644a', '#d47a52'], cliff: ['#da8456', '#c4644a', '#eca870', '#a84a42', '#c98068', '#82343a'],
    dirt: ['#82343a', '#a84a42'], layers: ['#b0704e', '#a84a42', '#c4644a', '#82343a', '#5c2634'], rock: '#b8745a', creek: ['#ecd0a2', '#dcb888', '#b08a66'],
    bits: ['#9aac80', '#f4d6a4', '#7a9068', '#82343a'],
  },
  'bg-zion': {
    ground: ['#7c9e50', '#94b45a', '#b0c86a'], lip: ['#548c48', '#76ac50'], cliff: ['#f7e9ce', '#ebd6b6', '#e2a880', '#d07a58', '#b05745', '#8f403c'],
    dirt: ['#692c36', '#b05745'], layers: ['#c87152', '#b05745', '#dc9a78', '#8f403c', '#5c2634'], rock: '#cf9478', creek: ['#2f8e98', '#4cacaa', '#b4e6da'],
    bits: ['#fff2a8', '#e5484d', '#3a6e42', '#dc9a78'], soft: true, streaks: true,
  },
  'bg-keys': {
    ground: ['#d8c49c', '#eadab8', '#f8eed6'], lip: ['#3a9058', '#74c268'], cliff: ['#f2e4c6', '#dcc8a8', '#f8f0da', '#cbb29a', '#e8d6b4', '#a88e86'],
    dirt: ['#8a6a5a', '#b89a7a'], layers: ['#e0c89c', '#cbb088', '#b4987c', '#8e7a74', '#5e7f86'], rock: '#c8b6a0', creek: ['#4cc4d2', '#30aace', '#aceeda'],
    bits: ['#ffb4a8', '#ffffff', '#54aa5e', '#f0a02c'], reef: true, crystal: ['#f0b850', '#fff0b8', '#a8642a'], // (honey-gold calcite: real crystals from Florida's rock)
  },
  'bg-pirate': {
    ground: ['#d9ba88', '#eacb98', '#f7e2b6'], lip: ['#357c50', '#74b454'], cliff: ['#cfa27e', '#a87c74', '#38242e', '#8c7480', '#bc9478', '#4a3a48'],
    dirt: ['#7c5668', '#b08a70'], layers: ['#cfa27e', '#a87c74', '#7c6470', '#4a3a48', '#2e2438'], rock: '#a49eac', creek: ['#1f8eae', '#34aeb6', '#d8f8e4'],
    bits: ['#ea6650', '#fff6dc', '#4f9850', '#fbd04e'], soft: true, crystal: ['#8cc8e0', '#e0f8fc', '#3e74a4'], // (dark seams of coal in the cliff: Titanoboa came out of a coal mine; sky-blue larimar in the rocks)
  },
  'bg-space': {
    ground: ['#8a8e94', '#9ea3a8', '#b6babe'], lip: ['#9ea3a8', '#c6cacd'], cliff: ['#7a7e84', '#6a6e74', '#8e9298', '#5a5e64', '#80848a', '#4e5258'],
    dirt: ['#5a5e64', '#74787e'], layers: ['#74787e', '#686c72', '#5c6066', '#50545a', '#44484e'], rock: '#7a7e84', creek: ['#7a7e84', '#6a6e74', '#8e9298'],
    bits: ['#ced4da', '#6a6e74', '#ffffff', '#adb5bd'], sky: true,
  },
  'bg-rainbow': {
    ground: ['#d9b8e8', '#e8cdf4', '#f6e4fb'], lip: ['#a9e34b', '#c0eb75'], cliff: ['#ff8787', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'],
    dirt: ['#b07ac8', '#c99ad8'], layers: ['#ff8787', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7'], rock: '#c0a8d8', creek: ['#a5d8ff', '#ffc9c9', '#fff3bf'],
    bits: ['#ffffff', '#ffd43b', '#ff8787', '#66d9e8'], soft: true,
  },
  'bg-galaxy': {
    ground: ['#2a1d4a', '#36265e', '#46327a'], lip: ['#46327a', '#5e44a0'], cliff: ['#e0b23a', '#c8962a', '#f0cc5a', '#a87820', '#d8a634', '#8a6018'],
    dirt: ['#1a1230', '#2a1d4a'], layers: ['#2a1d4a', '#3a2466', '#4a2a80', '#5a3096', '#ffd43b'], rock: '#5e4a8a', creek: ['#ffd43b', '#f0b429', '#fff3bf'],
    bits: ['#ffffff', '#ffd43b', '#b197fc', '#fff3bf'],
  },
};

// ---------- the site ----------
/** Paint the flat part of a site (ground, cliff, creek, scree, decals) into a canvas. */
export function paintSite(look, L, W, H, Z, seed = 1) {
  const FW = W * Z; const FH = H * Z;
  const { px, put } = pixelBuffer(FW, FH);
  const g = look.ground;
  // the ground: soft patches of three tones, dithered where they meet
  for (let y = 0; y < FH; y += 1) {
    for (let x = 0; x < FW; x += 1) {
      const n = vnoise(x, y, 22, seed) * 0.7 + vnoise(x, y, 7, seed + 1) * 0.3;
      const k = n + (bayer(x, y) - 0.5) * 0.16;
      px(x, y, k < 0.38 ? g[0] : k < 0.68 ? g[1] : g[2]);
    }
  }
  // grass tufts and speckles
  for (let k = 0; k < (FW * FH) / 180; k += 1) {
    const x = Math.floor(h2(k, 1, seed) * FW); const y = Math.floor(h2(k, 2, seed) * FH);
    const c = h2(k, 3, seed) < 0.5 ? g[0] : g[2];
    px(x, y, c); px(x + 1, y - 1, c); if (h2(k, 4, seed) < 0.4) px(x - 1, y - 1, c);
  }
  // decals that lie under everything: the path, scree, pools, craters, vents
  for (const d of L.decals) paintDecal(px, look, L, d, Z, seed, W);
  // the creek (dry: a sandy wash with pebbles; water / lava: a running stream)
  if (L.creek) paintCreek(px, look, L, Z, seed);
  // the cliff along the top: plateau, then the rock face with its layers, then its shadow
  const C = look.cliff;
  for (let x = 0; x < FW; x += 1) {
    const foot = L.top(x / Z) * Z; const faceH = 22 * Z + Math.round(vnoise(x, 0, 30, seed) * 6 * Z);
    const lipY = foot - faceH;
    for (let y = 0; y < foot && y < FH; y += 1) {
      if (y < lipY) {
        // the plateau on top (space: the black sky, with stars)
        const n = vnoise(x, y, 10, seed + 3);
        if (look.sky) px(x, y, h2(x, y, seed) > 0.996 ? '#ffffff' : h2(x, y, seed + 1) > 0.996 ? '#a5d8ff' : '#0b0b1a');
        else px(x, y, n < 0.55 ? look.lip[0] : look.lip[1]);
      } else if (y < lipY + Z) {
        px(x, y, look.sky ? look.cliff[2] : mix(look.lip[1], '#ffffff', 0.25));
      } else {
        // the face: wavy horizontal rock layers (the layers bones come out of)
        const depth = (y - lipY) / faceH;
        const wav = Math.sin(x / (13 * Z) + seed) * 2 * Z + vnoise(x, y, 18, seed + 5) * 3 * Z;
        const band = Math.floor(((y - lipY + wav) / (faceH + 6 * Z)) * 6);
        let c = C[Math.max(0, Math.min(5, band))];
        if (look.wall) {
          // castle: stone blocks in rows
          const row = Math.floor((y - lipY) / (5 * Z)); const off = row % 2 ? 4 * Z : 0;
          if ((y - lipY) % (5 * Z) === 0 || ((x + off) % (9 * Z)) === 0) c = C[5];
        }
        if (look.reef) {
          // old reef rock: round brain corals and star corals still sit in the wall
          const cw = 15 * Z; const row = Math.floor((y - lipY) / (11 * Z)); const col = Math.floor((x + row * 7 * Z) / cw);
          if (h2(col, row, seed + 31) > 0.45) {
            const mx = (col + 0.3 + h2(col, row, seed + 32) * 0.4) * cw - row * 7 * Z; const my = lipY + (row + 0.5) * 11 * Z; const rr = (2.6 + h2(col, row, seed + 33) * 2.2) * Z;
            const e = Math.hypot(x - mx, (y - my) * 1.15);
            if (e < rr) c = e > rr - Z * 0.6 ? '#a88e86' : h2(col, row, 9) > 0.5 ? (Math.sin(e / (0.42 * Z) + Math.sin(Math.atan2(y - my, x - mx) * 5) * 1.2) > 0 ? '#fff8e6' : '#c4a692') : ((Math.round(x / Z) + Math.round(y / Z) * 2) % 3 ? '#f8ecd0' : '#b89a88');
          }
        }
        // cracks and lit tops of ledges
        if (vnoise(x, y, 5, seed + 7) > 0.82) c = mix(c, INK, 0.3);
        // Zion: dark streaks of desert varnish down the wall, and joints that split it
        if (look.streaks) { const v = vnoise(x, 0, 5, seed + 15); if (v > 0.7 && depth < 0.35 + v * 0.5) c = mix(c, '#5c3040', 0.28); if (vnoise(x, 3, 26, seed + 16) > 0.5 !== vnoise(x + 1, 3, 26, seed + 16) > 0.5) c = mix(c, '#43202e', 0.6); }
        if (depth > 0.86) c = mix(c, INK, 0.25 + (depth - 0.86) * 2);
        px(x, y, c);
      }
    }
    // a soft shadow on the ground at the foot of the cliff
    for (let y = foot; y < foot + 3 * Z; y += 1) if (bayer(x, y) < 0.6 - (y - foot) / (6 * Z)) px(x, y, mix(g[0], INK, 0.35));
  }
  if (look.sky) {
    // the Earth, low in the black sky
    const ex = Math.round(FW * 0.7); const ey = Math.round(7 * Z); const er = 5 * Z;
    for (let y = -er; y <= er; y += 1) for (let x = -er; x <= er; x += 1) {
      const e = (x * x + y * y) / (er * er); if (e > 1) continue;
      const land = vnoise(x + ex, y, 3 * Z, seed + 21) > 0.58; const night = x + y * 0.3 > er * 0.35;
      let c = land ? '#51cf66' : '#339af0'; if (vnoise(x + ex, y + 40, 2 * Z, seed + 22) > 0.72) c = '#ffffff';
      px(ex + x, ey + y, night ? mix(c, '#0b0b1a', 0.55) : c);
    }
  }
  if (look.ferns) {
    // ferns on the forest floor: little fans of fronds
    for (let k = 0; k < (W * H) / 900; k += 1) {
      const X = Math.round(h2(k, 31, seed) * W) * Z; const Y = Math.round(h2(k, 32, seed) * H) * Z;
      if (Y < (L.top(X / Z) + 6) * Z) continue;
      for (let q = -3; q <= 3; q += 1) for (let t = 0; t < 4 - Math.abs(q) * 0.6; t += 1) px(X + q * Z + Math.round(q * t * 0.3 * Z), Y - t * Z, t % 2 ? '#40c057' : '#2f9e44', Z, Z);
    }
  }
  // the sea along the bottom (the beach)
  if (L.bottom && look.sea) {
    for (let x = 0; x < FW; x += 1) {
      // wet sand where the tide will go out, then the sea for good
      const b0 = L.bottom(x / Z) * Z;
      for (let y = b0 - 10 * Z; y < b0 + TIDE * Z; y += 1) if (y >= b0 - 6 * Z || bayer(x, y) < 0.5) px(x, y, vnoise(x, y, 8, seed) > 0.62 ? mix(look.ground[0], '#7a5a30', 0.35) : mix(look.ground[0], '#7a5a30', 0.22));
      const b = b0 + TIDE * Z;
      for (let y = b; y < FH; y += 1) {
        const d = y - b;
        px(x, y, d < 2 * Z ? mix(look.ground[2], '#ffffff', 0.4) : d < 6 * Z ? look.sea[2] : d < 12 * Z ? look.sea[1] : look.sea[0]);
        if (d >= 6 * Z && vnoise(x, y, 9, seed + 9) > 0.78) px(x, y, look.sea[2]);
      }
      // wet sand
      for (let y = b - 4 * Z; y < b; y += 1) if (bayer(x, y) < 0.35) px(x, y, mix(look.ground[0], '#8a6a40', 0.25));
    }
  }
  // under the sea: everything a little blue, with light ripples
  if (look.tint) {
    for (let y = 0; y < FH; y += 1) for (let x = 0; x < FW; x += 1) {
      const rip = Math.abs(vnoise(x + y * 0.4, y, 18, seed + 11) - 0.5);
      px(x, y, rip < 0.025 ? 'rgba(155,231,255,0.28)' : look.tint);
    }
  }
  const c = keptCanvas(FW, FH); put(c.getContext('2d'));
  return c;
}

function paintCreek(px, look, L, Z, seed) {
  const cr = look.creek; const wet = L.kind.creek === 'water' || L.kind.creek === 'lava';
  const pts = L.creek;
  for (let k = 0; k < pts.length - 1; k += 1) {
    const [x0, y0] = pts[k]; const [x1, y1] = pts[k + 1];
    for (let s = 0; s <= 6; s += 1) {
      const x = (x0 + ((x1 - x0) * s) / 6) * Z; const y = (y0 + ((y1 - y0) * s) / 6) * Z;
      const w = (wet ? 5 : 6) * Z;
      for (let dx = -w - Z; dx <= w + Z; dx += 1) {
        const edge = Math.abs(dx) > w;
        const xx = Math.round(x + dx);
        for (let dy = 0; dy < Z * 1; dy += 1) {
          if (edge) { px(xx, y + dy, mix(look.ground[0], INK, 0.25)); continue; }
          const n = vnoise(xx, y + dy, 6, seed + 13);
          const flow = wet && Math.sin((y + dy) / (3 * Z) + xx / (5 * Z)) > 0.7;
          px(xx, y + dy, flow ? cr[2] : n < 0.5 ? cr[0] : cr[1]);
        }
      }
    }
  }
  // pebbles in a dry wash
  if (!wet) for (let k = 0; k < pts.length; k += 1) {
    const [x, y] = pts[k];
    for (let q = 0; q < 2; q += 1) {
      const ox = (h2(k, q, seed) - 0.5) * 9; const oy = h2(k, q + 5, seed) * 6;
      const X = Math.round((x + ox) * Z); const Y = Math.round((y + oy) * Z);
      px(X, Y, cr[2], 2, 1); px(X, Y - 1, mix(cr[0], '#ffffff', 0.4), 2, 1);
    }
  }
}

function paintDecal(px, look, L, d, Z, seed, W) {
  const g = look.ground;
  if (d.type === 'scree') {
    // a fan of loose stones fallen from the cliff, thick near the foot
    const lum = (h) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
    const [c1, c2] = [...look.cliff].sort((p, q) => lum(q) - lum(p));
    const top = L.top(d.x);
    for (let k = 0; k < 40; k += 1) {
      const rr = h2(k, 2, d.x) ** 0.8; // 0 at the cliff, 1 downhill
      const x = d.x + (h2(k, 1, d.x) - 0.5) * (8 + rr * d.w); const y = top + 1 + rr * d.h;
      const X = Math.round(x * Z); const Y = Math.round(y * Z);
      const c = k % 2 ? c1 : c2; const w = Math.round((3 + rr * 2) * Z); const hh = Math.round((2 + rr) * Z);
      px(X, Y + hh - Z, mix(c, INK, 0.45), w, Z); px(X, Y, c, w, hh - Z); px(X, Y, mix(c, '#ffffff', 0.35), Math.max(1, w - Z), Z);
    }
  } else if (d.type === 'path') {
    for (let x = 0; x < W * Z; x += 1) {
      const y = (d.y + 4 * Math.sin(x / Z / 31 + d.ph)) * Z;
      for (let dy = -3 * Z; dy <= 3 * Z; dy += 1) {
        const e = Math.abs(dy) > 2 * Z;
        if (e && bayer(x, y + dy) > 0.5) continue;
        px(x, y + dy, e ? mix(g[0], look.dirt[1], 0.5) : vnoise(x, y + dy, 4, seed) > 0.6 ? mix(look.dirt[1], '#ffffff', 0.3) : mix(look.dirt[1], g[1], 0.35));
      }
    }
  } else if (d.type === 'pool' || d.type === 'crater') {
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z;
    for (let y = -ry - Z; y <= ry + Z; y += 1) for (let x = -rx - Z; x <= rx + Z; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      if (d.type === 'pool') {
        if (e > 1.25) continue;
        px(X, Y, e > 1 ? look.rock : e > 0.75 ? '#4dabf7' : (vnoise(X, Y, 5, seed) > 0.7 ? '#a5d8ff' : '#339af0'));
      } else {
        if (e > 1.3) continue;
        // a crater: a raised lit rim, a shaded bowl
        const lit = y < 0;
        px(X, Y, e > 1 ? mix(g[2], '#ffffff', 0.25) : e > 0.8 ? (lit ? mix(g[0], INK, 0.3) : g[2]) : (lit ? mix(g[0], INK, 0.15) : g[1]));
      }
    }
  } else if (d.type === 'vent') {
    // a steaming crack in the ground, glowing inside
    for (let k = -6; k <= 6; k += 1) {
      const X = Math.round((d.x + k) * Z); const Y = Math.round((d.y + Math.sin(k * 1.3) * 1.2) * Z);
      px(X, Y, INK, Z, Z * 2); if (Math.abs(k) < 4) px(X, Y + Z * 0.5, '#ff922b', Z, Z);
    }
  } else if (d.type === 'fords') {
    for (const [x, y] of d.at) for (let q = -1; q <= 1; q += 1) {
      const X = Math.round((x + q * 4) * Z); const Y = Math.round((y + q) * Z);
      px(X - Z, Y, mix(look.rock, INK, 0.3), 4 * Z, 2 * Z); px(X - Z, Y - Z, look.rock, 4 * Z, Z * 1.5); px(X, Y - Z, mix(look.rock, '#ffffff', 0.35), Z, Z * 0.5);
    }
  } else if (d.type === 'molehill') {
    // a little heap of fresh dark crumbly dirt
    const rx = 6 * Z; const ry = 4 * Z;
    for (let y = -ry - Z; y <= ry; y += 1) for (let x = -rx - Z; x <= rx + Z; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      if (e > 1.25) continue;
      if (e > 1) { if (y > 0) px(X, Y, mix(look.ground[0], INK, 0.35)); continue; }
      const lit = (x + rx * 0.4) ** 2 / (rx * rx) + (y + ry * 0.5) ** 2 / (ry * ry) < 0.35;
      const crumb = h2(X >> 1, Y >> 1, 3) > 0.72;
      px(X, Y, lit ? mix(look.dirt[1], '#ffffff', crumb ? 0.35 : 0.15) : crumb ? look.dirt[0] : y > ry * 0.3 ? mix(look.dirt[1], INK, 0.25) : look.dirt[1]);
    }
  } else if (d.type === 'thaw') {
    // a sun-thawed dark patch in the frozen ground
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z;
    for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2 + (vnoise(x, y, 6, seed) - 0.5) * 0.5; if (e > 1) continue;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      px(X, Y, e > 0.82 ? '#4a3d30' : vnoise(X, Y, 4, seed + 2) > 0.7 ? '#7a6a52' : '#6b5a45');
    }
  } else if (d.type === 'caliche') {
    // caliche: a pale, crusty hardpan of desert ground, cracked into plates
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z;
    for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2 + (vnoise(x, y, 6, seed + 3) - 0.5) * 0.45; if (e > 1) continue;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      const crack = Math.abs(vnoise(X, Y, 7, seed + 8) - 0.5) < 0.03;
      px(X, Y, crack ? '#a8805e' : e > 0.82 ? '#dcc0a0' : vnoise(X, Y, 3, seed + 5) > 0.66 ? '#fff4e0' : '#f0dcbc');
    }
  } else if (d.type === 'slick') {
    // a bare slab of slickrock: an old dune's layers sweeping across it, a lit upper edge
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z; const S = ['#a45a4c', '#c47a60', '#dc9a78', '#ebb692', '#fce6cc'];
    for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2 + (vnoise(x, y, 9, seed + 3) - 0.5) * 0.3; if (e > 1) continue;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      const q = (((y + x * 0.28 + 5 * vnoise(x, y, 24, seed + d.v)) % (3 * Z)) + 3 * Z) % (3 * Z);
      px(X, Y, e > 0.86 ? (y < 0 ? S[4] : S[0]) : q < 1 ? S[1] : q < Z + 1 ? S[3] : S[2]);
    }
  } else if (d.type === 'caprock') {
    // bare coral rock where the sand has washed off: pale, pitted, with a few round fossil corals
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z;
    for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2 + (vnoise(x, y, 5, seed + 3) - 0.5) * 0.5; if (e > 1) continue;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y); const n = vnoise(X, Y, 4, seed + 5);
      const pit = h2(X >> 1, Y >> 1, seed + 6) > 0.9;
      px(X, Y, e > 0.86 ? (y > 0 ? '#9a8a88' : '#d8d2c4') : pit ? '#8e7e82' : n > 0.62 ? '#e2dcce' : n > 0.4 ? '#cec6b8' : '#bab0a6');
    }
    for (const [dx, dy, rr] of [[-0.4, -0.2, 2.6], [0.35, 0.2, 3.1]]) for (let y = -rr * Z; y <= rr * Z; y += 1) for (let x = -rr * Z; x <= rr * Z; x += 1) {
      const e = Math.hypot(x, y * 1.3); if (e > rr * Z) continue;
      px(Math.round(d.x * Z + dx * rx + x), Math.round(d.y * Z + dy * ry + y), e > rr * Z - 1.2 ? '#a08c84' : Math.sin(e * 1.7 + Math.sin(Math.atan2(y, x) * 4) * 1.4) > 0 ? '#fbf4e2' : '#b89e90');
    }
  } else if (d.type === 'hot') {
    // hot ground: dark crusted rock with glowing cracks
    const rx = (d.w / 2) * Z; const ry = (d.h / 2) * Z;
    for (let y = -ry; y <= ry; y += 1) for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2 + (vnoise(x, y, 7, seed) - 0.5) * 0.4; if (e > 1) continue;
      const X = Math.round(d.x * Z + x); const Y = Math.round(d.y * Z + y);
      const crack = Math.abs(vnoise(X, Y, 9, seed + 4) - 0.5) < 0.035;
      px(X, Y, crack ? (e < 0.6 ? '#ffd43b' : '#ff922b') : e > 0.8 ? mix(look.ground[0], '#7a2a10', 0.3) : mix(look.ground[0], '#a8401a', 0.22 + (1 - e) * 0.2));
    }
  } else if (d.type === 'flag') {
    // the castle path's one odd flagstone (a cellar under it)
    const X = Math.round((d.x - 6) * Z); const Y = Math.round((d.y - 4) * Z);
    px(X - Z, Y - Z, '#6b6b7a', 14 * Z, 10 * Z);
    px(X, Y, '#9a9aa8', 12 * Z, 8 * Z); px(X, Y, '#b4b4c0', 12 * Z, Z);
    for (let q = 0; q < 6; q += 1) px(X + (3 + q) * Z, Y + (2 + (q % 3 === 1 ? 1 : q > 3 ? 2 : 0)) * Z, '#6b6b7a', Z, Z); // a crack
  } else if (d.type === 'bit') {
    const X = Math.round(d.x * Z); const Y = Math.round(d.y * Z);
    const c = look.bits[d.v];
    if (d.v < 2) { px(X, Y, c); px(X + 1, Y, c); px(X, Y + 1, c); px(X + 1, Y + 1, c); px(X + Z, Y - 1, mix(c, '#ffffff', 0.5)); } else { px(X, Y, c, 2, 1); px(X + 1, Y - 1, c); }
  }
}

// ---------- things that stand up (drawn in y order with the buddies) ----------
const propCache = new Map();
/** A prop's picture (fine pixels) and where its foot is in it: { pic, fx, fy }. */
export function propPic(look, p, Z = 2) {
  const key = `${look.cliff[0]}|${p.type}|${p.v}|${p.s.toFixed(2)}|${p.crystal ? 1 : 0}${p.awake ? 'a' : ''}`;
  if (propCache.has(key)) return propCache.get(key);
  const out = drawProp(look, p, Z);
  propCache.set(key, out);
  return out;
}

function drawProp(look, p, Z) {
  const s = p.s * Z;
  const b = new Buf(Math.ceil(60 * Z), Math.ceil(64 * Z), 2);
  let fx = 30 * Z; let fy = 60 * Z; // the foot
  const ell = (cx, cy, rx, ry, fn, t) => b.fill(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(rx * 2) + 1, Math.ceil(ry * 2) + 1, (x, y) => (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 ? fn(x, y) : null), t);
  if (p.type === 'rock') {
    const R = ramp(look.rock, 3, 2);
    const rx = 6 * s; const ry = 4.6 * s;
    ell(fx, fy - ry, rx, ry, (x, y) => {
      const lx = (x - (fx - rx * 0.3)) / rx; const ly = (y - (fy - ry * 1.5)) / ry;
      const l = 1 - Math.hypot(lx, ly);
      const n = vnoise(x, y, 3 * Z, p.v);
      return l > 0.55 ? R[4] : l > 0.2 ? (n > 0.6 ? R[2] : R[3]) : l > -0.2 ? R[2] : R[1];
    }, 'rock');
    if (p.crystal) {
      // crystals poking out of the outcrop's middle rock
      const cc = look.crystal || ['#b197fc', '#e5dbff', '#7950f2'];
      for (let q = -1; q <= 1; q += 1) {
        const x0 = fx + q * 2.5 * Z; const hh = (5 - Math.abs(q) * 1.5) * Z;
        for (let y = 0; y < hh; y += 1) for (let x = -Z; x < Z; x += 1) b.set(x0 + x, fy - ry * 1.6 - y, x < 0 ? cc[1] : cc[0], 'gem');
        b.set(x0, fy - ry * 1.6 - hh, cc[1], 'gem');
      }
    }
    b.outline((t) => (t === 'gem' ? look.crystal?.[2] || '#5f3dc4' : INK));
  } else if (p.type === 'oak' || p.type === 'pine' || p.type === 'spruce' || p.type === 'palm' || p.type === 'kapok' || p.type === 'lolly' || p.type === 'crystal' || p.type === 'kelp' || p.type === 'saguaro' || p.type === 'cottonwood' || p.type === 'palmetto' || p.type === 'seapalm') {
    drawTree(b, look, p, fx, fy, s, Z, ell);
  } else if (p.type === 'ruin') {
    // broken pillars and a bit of wall
    const R = ramp('#a8aeb4', 3, 2);
    const cols = p.v === 0 ? [[-9, 18], [0, 11], [9, 15]] : p.v === 1 ? [[-8, 9], [6, 20]] : [[-10, 14], [-2, 7], [8, 12]];
    for (const [dx, hh] of cols) {
      const x0 = fx + dx * Z; const top = fy - hh * Z;
      b.rect(x0 - 3 * Z, top, 6 * Z, hh * Z, R[2], 'stone');
      b.rect(x0 - 3 * Z, top, 2 * Z, hh * Z, R[3], 'stone');
      b.rect(x0 + 2 * Z, top, Z, hh * Z, R[1], 'stone');
      for (let y = top + 4 * Z; y < fy; y += 5 * Z) b.rect(x0 - 3 * Z, y, 6 * Z, Math.max(1, Z / 2), R[1], 'stone');
      b.rect(x0 - 4 * Z, fy - 2 * Z, 8 * Z, 2 * Z, R[1], 'stone');
      // moss
      b.rect(x0 - 3 * Z, top, 3 * Z, Z, '#5c940d', 'moss');
    }
    b.outline(() => INK);
  } else if (p.type === 'wreck') {
    // a sunken rowboat, half buried in sand
    const R = ramp('#8b5a2b', 3, 2);
    ell(fx, fy - 5 * Z, 16 * Z, 6 * Z, (x, y) => (y < fy - 7 * Z ? R[1] : y < fy - 4 * Z ? R[3] : R[2]), 'wood');
    for (let x = fx - 13 * Z; x < fx + 13 * Z; x += 5 * Z) b.rect(x, fy - 11 * Z, Z, 8 * Z, R[0], 'wood');
    b.rect(fx + 3 * Z, fy - 22 * Z, Z * 1.5, 14 * Z, R[2], 'wood');
    b.outline(() => INK);
  } else if (p.type === 'lander') {
    // an old moon lander's leg and base (people leave things on the Moon too)
    const R = ramp('#c9a227', 2, 2);
    b.rect(fx - 8 * Z, fy - 14 * Z, 16 * Z, 8 * Z, R[2], 'gold');
    b.rect(fx - 8 * Z, fy - 14 * Z, 16 * Z, 2 * Z, R[3], 'gold');
    for (const dx of [-9, 8]) for (let y = 0; y < 8 * Z; y += 1) b.set(fx + dx * Z + Math.round(y / 3) * Math.sign(dx), fy - 6 * Z + y, '#adb5bd', 'leg');
    b.rect(fx + 2 * Z, fy - 26 * Z, Z, 12 * Z, '#dee2e6', 'pole');
    b.rect(fx + 3 * Z, fy - 26 * Z, 8 * Z, 5 * Z, '#ffffff', 'flag');
    b.rect(fx + 3 * Z, fy - 26 * Z, 3 * Z, 3 * Z, '#1c7ed6', 'flag');
    for (let y = 0; y < 2; y += 1) b.rect(fx + 6 * Z, fy - (24 - y * 2) * Z, 5 * Z, Z / 2, '#e03131', 'flag');
    b.outline(() => INK);
  } else if (p.type === 'mine') {
    // an old mine in the cliff foot: a timber frame round a black tunnel, rails out of it, a cart and a heap of tailings
    const W = ramp('#906650', 3, 2);
    b.rect(fx - 9 * Z, fy - 17 * Z, 18 * Z, 17 * Z, '#1a1016', 'hole');
    b.rect(fx - 7 * Z, fy - 15 * Z, 14 * Z, 15 * Z, '#2a1a20', 'hole');
    for (const dx of [-11, 8]) { b.rect(fx + dx * Z, fy - 18 * Z, 3 * Z, 18 * Z, W[2], 'wood'); b.rect(fx + dx * Z, fy - 18 * Z, Z, 18 * Z, W[3], 'wood'); }
    b.rect(fx - 13 * Z, fy - 21 * Z, 26 * Z, 3 * Z, W[2], 'wood'); b.rect(fx - 13 * Z, fy - 21 * Z, 26 * Z, Z, W[4], 'wood');
    for (let x = -13; x < 13; x += 6) b.rect(fx + x * Z, fy - 20 * Z, Z, Z, W[0], 'wood');
    // rails and ties out of the mouth
    for (let y = 0; y < 6; y += 2) b.rect(fx - 6 * Z, fy - (y + 1) * Z, 12 * Z, Z, W[1], 'wood');
    for (const dx of [-4, 3]) b.rect(fx + dx * Z, fy - 7 * Z, Z, 7 * Z, '#8c8898', 'rail');
    // the cart, half out
    const C = ramp('#82343a', 2, 2);
    b.rect(fx - 6 * Z, fy - 10 * Z, 12 * Z, 6 * Z, C[2], 'cart'); b.rect(fx - 6 * Z, fy - 10 * Z, 12 * Z, Z, C[3], 'cart'); b.rect(fx - 6 * Z, fy - 7 * Z, 12 * Z, Z, '#625e6e', 'cart');
    for (const dx of [-4, 3]) { b.rect(fx + dx * Z, fy - 4 * Z, 2 * Z, 2 * Z, '#26222e', 'cart'); }
    b.rect(fx - 4 * Z, fy - 12 * Z, 3 * Z, 2 * Z, '#ffd43b', 'gold'); b.rect(fx, fy - 12 * Z, 3 * Z, 2 * Z, '#9a9498', 'ore');
    // tailings heap to one side
    ell(fx + 17 * Z, fy - 3 * Z, 7 * Z, 4 * Z, (x, y) => (y < fy - 5 * Z ? '#c0a080' : (x + y) % 3 ? '#a8846a' : '#8a6a56'), 'heap');
    b.outline((t) => (t === 'hole' ? null : INK));
  } else if (p.type === 'goblin') {
    // a goblin rock: a fat cap on a thin waist; asleep, or (awake) two round eyes and a grin
    const R = ['#692c36', '#a44e42', '#c4644a', '#db8f68', '#ecb088', '#f8d2ae']; const h = [17, 20, 15][p.v] * Z; const cr = [8, 7, 9][p.v] * Z;
    for (let y = 0; y < h; y += 1) { const t = y / h; const hw = (3.2 + 2.6 * (1 - t) ** 2 + 0.5 * Math.sin(y / Z + p.v)) * Z; for (let x = Math.round(-hw); x < hw; x += 1) b.set(fx + x, fy - y, Math.floor(y / Z) % 5 === 0 ? R[2] : x < -hw * 0.3 ? R[4] : x > hw * 0.45 ? R[2] : R[3], 'rock'); }
    ell(fx, fy - h, cr, 5.4 * Z, (x, y) => { const l = 1 - Math.hypot((x - (fx - cr * 0.35)) / cr, (y - (fy - h - 2.4 * Z)) / (5.4 * Z)); return l > 0.6 ? R[5] : l > 0.3 ? R[4] : l > -0.05 ? R[3] : l > -0.35 ? R[2] : R[1]; }, 'rock');
    for (const sx of [-1, 1]) {
      const ex = fx + sx * 3 * Z; const ey = fy - h + 0.5 * Z;
      if (p.awake) { ell(ex, ey, 2.2 * Z, 2.2 * Z, () => '#fffaea', 'eye'); b.rect(ex - Z / 2, ey - Z / 2, 1.5 * Z, 1.5 * Z, INK, 'eye'); } else b.rect(ex - 1.5 * Z, ey, 3 * Z, Math.max(1, Z / 2), '#692c36', 'eye');
    }
    if (p.awake) { b.rect(fx - 2 * Z, fy - h + 6.5 * Z, 4 * Z, Z, '#43202e', 'eye'); b.rect(fx - 2.5 * Z, fy - h + 6 * Z, Z / 2, Z / 2, '#43202e', 'eye'); b.rect(fx + 2 * Z, fy - h + 6 * Z, Z / 2, Z / 2, '#43202e', 'eye'); } else b.rect(fx - Z, fy - h + 7 * Z, 2 * Z, Z / 2, '#692c36', 'eye');
    b.outline(() => INK);
  } else if (p.type === 'galleon') {
    // the front of an old ship, run aground long ago: broken planks, bare ribs, a gun port, a figurehead, a torn flag on what is left of the mast
    const T = ['#22182c', '#38242e', '#543430', '#744a38', '#966444', '#b88458', '#d8a878']; const deck = (u) => fy - (11 + 7 * u * u + (u > 0.8 ? 3 : 0)) * Z; const X0 = -20; const X1 = 19;
    for (let x = X0 * Z; x <= X1 * Z; x += 1) {
      const u = (x / Z - X0) / (X1 - X0); const top = Math.round(deck(u)); const keel = fy - Math.round(Math.max(0, u - 0.72) * 34 * Z * 0.6); const gone = (1 - u) * 9 * Z + (h2(x >> 2, 3, 5) - 0.5) * 7 * Z; // (the back end has rotted away)
      const rib = ((x + 400) % (6 * Z)) < 1.6 * Z;
      for (let y = top; y <= keel; y += 1) {
        const plank = y >= top + Math.max(0, gone) && !(Math.hypot((x / Z - 1) / 3.4, (y - fy + 5 * Z) / Z / 2.6) < 1);
        if (!plank) { if (rib && y > top - 2) b.set(fx + x, y, (x + 400) % (6 * Z) < 0.6 * Z ? T[5] : T[3], 'wood'); else if (y > top + 5 * Z) b.set(fx + x, y, T[1], 'dark'); continue; }
        const row = Math.floor((y - top) / (2.4 * Z)); const seam = (y - top) % Math.round(2.4 * Z) === 0; const end = (x + row * 13 + 400) % (15 * Z) === 0;
        b.set(fx + x, y, seam || end ? T[2] : row === 0 ? T[6] : h2(x >> 2, row, 7) < 0.18 ? '#4f9850' : row === 2 ? (h2(x >> 3, 2, 9) < 0.3 ? T[4] : '#94283a') : u > 0.86 ? T[5] : y > fy - 3 * Z ? T[3] : T[4], 'wood');
      }
    }
    b.rect(fx + 8 * Z, fy - 9 * Z, 4 * Z, 4 * Z, T[1], 'wood'); b.rect(fx + 8.5 * Z, fy - 8.5 * Z, 3 * Z, 3 * Z, T[0], 'wood'); b.rect(fx + 9 * Z, fy - 8 * Z, 3 * Z, 2 * Z, '#54526c', 'wood'); b.rect(fx + 9 * Z, fy - 8 * Z, 3 * Z, 1, '#b0aec0', 'wood'); // the gun port, its cannon still looking out
    for (let q = 0; q < 9 * Z; q += 1) for (let w = 0; w < 1.6 * Z; w += 1) b.set(fx + 17 * Z + q, fy - 20 * Z - Math.round(q * 0.55) + w, w ? T[4] : T[6], 'wood'); // the bowsprit
    ell(fx + 21 * Z, fy - 15 * Z, 1.7 * Z, 2 * Z, (x) => (x < fx + 21 * Z ? '#fff0a0' : '#e0a52c'), 'gold'); ell(fx + 20 * Z, fy - 11 * Z, 1.8 * Z, 3.2 * Z, (x) => (x < fx + 20 * Z ? '#fbd04e' : '#b0741e'), 'gold'); // a golden lady under it
    const mx = fx - 1 * Z; b.rect(mx, fy - 36 * Z, 2.5 * Z, 25 * Z, T[4], 'wood'); b.rect(mx, fy - 36 * Z, Z, 25 * Z, T[6], 'wood'); b.set(mx + 1, fy - 37 * Z, T[5], 'wood'); b.rect(mx + 1.5 * Z, fy - 37 * Z, Z / 2, Z, T[5], 'wood');
    b.rect(mx - 9 * Z, fy - 31 * Z, 21 * Z, 1.5 * Z, T[4], 'wood'); b.rect(mx - 9 * Z, fy - 31 * Z, 21 * Z, Z / 2, T[6], 'wood');
    for (let x = -8 * Z; x < 11 * Z; x += 1) { const n = Math.round((8 + 3 * Math.sin(x / Z / 2.1) + (h2(x >> 2, 1, 3) - 0.5) * 7) * Z); for (let y = 0; y < n; y += 1) b.set(mx + x, fy - 29.5 * Z + y, y > n - 3 ? '#9a8492' : (x + 60) % (5 * Z) < 2 ? '#c4b0a8' : x < 2 * Z ? '#fffaea' : '#e4d4bc', 'cloth'); }
    ell(fx - 6 * Z, fy, 17 * Z, 2.2 * Z, (x, y) => (y < fy - Z ? '#f7e2b6' : '#eacb98'), 'sand'); ell(fx + 9 * Z, fy + Z, 7 * Z, 1.8 * Z, () => '#eacb98', 'sand');
    b.outline((t) => (t === 'sand' ? null : '#241a34'));
  } else if (p.type === 'oldgun') {
    // an old iron cannon on a broken carriage, half sunk in the sand, with a few cannonballs
    const N = ['#1c1a2e', '#34324a', '#54526c', '#7e7c94', '#b0aec0']; const f = p.v === 1 ? -1 : 1;
    for (let q = -8 * Z; q <= 9 * Z; q += 1) { const u = (q / Z + 8) / 17; const hw = (2.9 - u * 1.1 + (q > 7.6 * Z || Math.abs(q / Z + 3) < 0.7 || q < -7 * Z ? 0.7 : 0)) * Z; const cy = fy - (6 + u * 3.5) * Z; for (let w = -hw; w <= hw; w += 1) { const l = w / hw; b.set(fx + f * q, cy + w, l < -0.75 ? N[3] : l < -0.35 ? N[4] : l < 0.1 ? N[3] : l < 0.6 ? N[2] : N[1], 'iron'); } }
    ell(fx + f * 9 * Z, fy - 9.5 * Z, 1.1 * Z, 1.6 * Z, () => N[0], 'iron'); ell(fx - f * 9 * Z, fy - 6 * Z, 1.4 * Z, 1.4 * Z, (x, y) => (y < fy - 6 * Z ? N[4] : N[2]), 'iron');
    b.rect(fx - 6 * Z, fy - 4 * Z, 12 * Z, 3 * Z, '#966444', 'wood'); b.rect(fx - 6 * Z, fy - 4 * Z, 12 * Z, 1, '#d8a878', 'wood');
    for (const dx of [-4, 4]) { ell(fx + dx * Z, fy - 2 * Z, 2.6 * Z, 2.6 * Z, (x, y) => (x + y < fx + dx * Z + fy - 3 * Z ? '#b88458' : '#744a38'), 'wood'); b.rect(fx + dx * Z - 1, fy - 2 * Z - 1, 2, 2, N[1], 'wood'); }
    for (const [dx, dy] of [[11, 1.4], [14, 1.4], [12.5, 3.6]]) ell(fx - f * dx * Z, fy - dy * Z, 1.5 * Z, 1.5 * Z, (x, y) => (x + y < fx - f * dx * Z + fy - dy * Z - 1 ? N[4] : x + y > fx - f * dx * Z + fy - dy * Z + 2 ? N[1] : N[2]), 'iron');
    ell(fx, fy + Z / 2, 9 * Z, 1.4 * Z, (x, y) => (y < fy ? '#f7e2b6' : '#eacb98'), 'sand');
    b.outline((t) => (t === 'sand' ? null : '#241a34'));
  } else if (p.type === 'quarry') {
    // an old quarry in the coral rock: a square cut in the wall, sawn blocks full of fossil coral, and a wooden crane
    const K = ['#8e7a80', '#b8a296', '#dcc8a8', '#f0e2c4', '#fff8e6']; const W = ramp('#927062', 3, 2);
    b.rect(fx - 13 * Z, fy - 18 * Z, 21 * Z, 16 * Z, K[1], 'cut');
    for (let y = 0; y < 16 * Z; y += 1) for (let x = 0; x < 21 * Z; x += 1) { const g2 = y % (4 * Z) === 0 || (x + (Math.floor(y / (4 * Z)) % 2) * 3 * Z) % (7 * Z) === 0; b.set(fx - 13 * Z + x, fy - 18 * Z + y, y < 2 * Z || x < Z ? K[0] : g2 ? K[0] : h2(x >> 1, y >> 1, 3) > 0.84 ? K[2] : K[1], 'cut'); }
    const block = (bx, by, w, h) => { // a sawn block: a bright top, a lit face with brain coral swirls
      b.rect(fx + bx * Z, fy + by * Z, w * Z, h * Z, K[2], 'block'); b.rect(fx + bx * Z, fy + by * Z, w * Z, 1.5 * Z, K[4], 'block'); b.rect(fx + (bx + w - 1) * Z, fy + (by + 1) * Z, Z, (h - 1) * Z, K[1], 'block');
      const mx = fx + (bx + w * 0.45) * Z; const my = fy + (by + h * 0.62) * Z; for (let y = -2 * Z; y <= 2 * Z; y += 1) for (let x = -2.4 * Z; x <= 2.4 * Z; x += 1) { const e = Math.hypot(x * 0.85, y); if (e < 2 * Z) b.set(mx + x, my + y, Math.sin(e * 1.9) > 0 ? K[4] : K[1], 'block'); }
      for (let q = Z; q < h * Z; q += 2 * Z) b.rect(fx + bx * Z, fy + by * Z + q, 1, Z, K[1], 'block'); // drill marks
    };
    block(-14, -6, 10, 6); block(-3, -7, 11, 7); block(-9, -11, 9, 5.5);
    // the crane: a mast, a long boom and a hook with a small block
    b.rect(fx + 12 * Z, fy - 27 * Z, 2 * Z, 27 * Z, W[2], 'wood'); b.rect(fx + 12 * Z, fy - 27 * Z, Math.max(1, Z / 2), 27 * Z, W[4], 'wood');
    for (let q = 0; q <= 15 * Z; q += 1) { b.rect(fx + 12 * Z - q, fy - 12 * Z - q, 2, Z, W[3], 'wood'); b.set(fx + 12 * Z - q, fy - 27 * Z + Math.round(q * 0.02), W[0], 'wood'); }
    b.rect(fx - 3 * Z, fy - 27 * Z, 1, 9 * Z, W[0], 'rope'); b.rect(fx - 5 * Z, fy - 18 * Z, 5 * Z, 4 * Z, K[3], 'block'); b.rect(fx - 5 * Z, fy - 18 * Z, 5 * Z, Z, K[4], 'block');
    b.rect(fx + 9 * Z, fy - 2 * Z, 8 * Z, 2 * Z, W[1], 'wood');
    b.outline((t) => (t === 'cut' ? '#6e5c66' : t === 'rope' ? null : INK));
  } else if (p.type === 'glacier') {
    // the snout of a glacier spilling over the cliff: a blocky blue-white ice wall with cracks
    const R = ['#3a6a9a', '#5a90c0', '#8ec4ea', '#c4e4fa', '#f4fbff'];
    const hw = 26 * Z;
    for (let x = -hw; x <= hw; x += 1) {
      const top = fy - (24 * Z - Math.abs(x) * 0.25 - Math.round(Math.sin(x / (3 * Z)) * Z));
      const bot = fy - Math.round(Math.abs(Math.sin(x / (5 * Z))) * 2 * Z);
      for (let y = top; y <= bot; y += 1) {
        const d = (y - top) / Math.max(1, bot - top);
        const crack = ((x + Math.round(y * 0.35)) % (7 * Z) === 0 && d > 0.2) || (y - top) % (8 * Z) === 0;
        b.set(fx + x, y, crack ? R[1] : d < 0.12 ? R[4] : d < 0.45 ? R[3] : d < 0.8 ? R[2] : R[1], 'ice');
      }
    }
    // meltwater pooling at its foot
    for (let x = -hw + 4 * Z; x <= hw - 4 * Z; x += 1) b.set(fx + x, fy + Z, (x % (5 * Z)) < Z ? '#ffffff' : '#74c0fc', 'water');
    b.outline((t) => (t === 'water' ? null : '#1c3a5e'));
  }
  const pic = bufCanvas(b);
  return { pic, fx: fx + b.pad, fy: fy + b.pad };
}

function drawTree(b, look, p, fx, fy, s, Z, ell) {
  const t = p.type;
  const trunk = (w, h, c) => { const R = ramp(c, 2, 1); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) b.set(fx - w / 2 + x, fy - y, x < w * 0.35 ? R[1] : x > w * 0.75 ? R[3] : R[2], 'trunk'); };
  const blob = (cx, cy, rx, ry, base, tag) => {
    const R = ramp(base, 3, 2);
    ell(cx, cy, rx, ry, (x, y) => {
      const l = 1 - Math.hypot((x - (cx - rx * 0.35)) / rx, (y - (cy - ry * 0.45)) / ry);
      const n = vnoise(x, y, 2.5 * Z, p.v * 7 + cx);
      const k = l + (n - 0.5) * 0.45;
      return k > 0.62 ? R[4] : k > 0.35 ? R[3] : k > 0.05 ? R[2] : R[1];
    }, tag);
  };
  if (t === 'oak') {
    trunk(4 * s, 10 * s, '#7a4a26');
    blob(fx, fy - 17 * s, 11 * s, 9 * s, ['#3e8a35', '#4a9a3a', '#2f7a2e'][p.v], 'leaf');
    blob(fx - 6 * s, fy - 13 * s, 6 * s, 5 * s, ['#3e8a35', '#4a9a3a', '#2f7a2e'][p.v], 'leaf');
    blob(fx + 6 * s, fy - 13 * s, 6 * s, 5 * s, ['#3e8a35', '#4a9a3a', '#2f7a2e'][p.v], 'leaf');
  } else if (t === 'cottonwood') {
    if (p.v === 2) { // a juniper: low and round, blue-green, a twisty trunk, dusty blue berries
      trunk(3 * s, 5 * s, '#8c6852');
      blob(fx - 4 * s, fy - 8 * s, 6 * s, 5.5 * s, '#46785e', 'leaf'); blob(fx + 4 * s, fy - 9 * s, 6 * s, 6 * s, '#4e8464', 'leaf'); blob(fx, fy - 12 * s, 6 * s, 5 * s, '#5a906c', 'leaf');
      for (let q = 0; q < 6; q += 1) b.rect(fx + ((q * 5) % 15 - 7) * s, fy - (6 + ((q * 7) % 9)) * s, Z / 2, Z / 2, '#b4c0e8', 'leaf');
    } else { // a cottonwood: a pale trunk that forks, a tall airy crown
      trunk(3.6 * s, 13 * s, '#ae8c6c'); const c = ['#6aa24c', '#7cb054'][p.v];
      blob(fx, fy - 24 * s, 9 * s, 8 * s, c, 'leaf'); blob(fx - 7 * s, fy - 17 * s, 7 * s, 6 * s, c, 'leaf'); blob(fx + 7 * s, fy - 18 * s, 7 * s, 6 * s, c, 'leaf'); blob(fx, fy - 16 * s, 6 * s, 4.5 * s, c, 'leaf');
    }
  } else if (t === 'pine' || t === 'spruce') {
    trunk(3 * s, 6 * s, '#6a4024');
    const base = t === 'pine' ? '#2b6a3a' : '#2a5a48';
    const R = ramp(base, 3, 2);
    for (let k = 0; k < 4; k += 1) {
      const w = (12 - k * 2.6) * s; const y0 = fy - (5 + k * 6) * s;
      for (let y = 0; y < 8 * s; y += 1) {
        const hw = (w * (y + 1)) / (8 * s);
        for (let x = -hw; x <= hw; x += 1) b.set(fx + x, y0 - 8 * s + y, x < -hw * 0.3 ? R[3] : x > hw * 0.5 ? R[1] : R[2], 'leaf');
      }
      if (t === 'spruce') for (let x = -w; x <= w; x += Z * 2) b.set(fx + x * 0.8, y0 - 8 * s + Z, '#ffffff', 'snow');
    }
  } else if (t === 'palm') {
    const R = ramp('#9a6a3a', 2, 1);
    for (let y = 0; y < 20 * s; y += 1) { const x = Math.round(Math.sin(y / (8 * s)) * 3 * s); for (let w = -1.5 * s; w < 1.5 * s; w += 1) b.set(fx + x + w, fy - y, (Math.floor(y / (2 * Z)) % 2 ? R[1] : R[2]), 'trunk'); }
    const top = [fx + Math.round(Math.sin(20 / 8) * 3 * s), fy - 20 * s];
    const G = ramp('#3a9a3a', 2, 2);
    for (const [ax, ay] of [[-1, 0.3], [1, 0.3], [-0.7, -0.5], [0.7, -0.5], [0, -0.8], [-1, 0.9], [1, 0.9]]) {
      for (let k = 0; k < 12 * s; k += 1) {
        const x = top[0] + ax * k; const y = top[1] + ay * k * 0.6 + (k * k) / (30 * s);
        b.set(x, y, G[3], 'leaf'); b.set(x, y + 1, G[2], 'leaf'); if (k % 3 === 0) b.set(x, y + 2, G[1], 'leaf');
      }
    }
    b.rect(top[0] - Z, top[1] + Z, 2 * Z, 2 * Z, '#6a4024', 'nut');
  } else if (t === 'seapalm') {
    // a coconut palm leaning in the sea wind: a thin ringed trunk, long arching leaves, coconuts (v picks the lean)
    const G = ['#1a5044', '#246c4a', '#388a4c', '#5cab50', '#90cc60', '#cdec90']; const hh = Math.round((19 + p.v * 3) * s); const lean = [7, -6, 4][p.v] * s; const at = (q) => fx + lean * q * q;
    for (let y = -Z; y < hh; y += 1) { const q = Math.max(0, y) / hh; const hw = (1.7 - q * 0.8 + (y < 2 * Z ? 0.8 : 0)) * s; for (let x = -hw; x < hw; x += 1) b.set(at(q) + x, fy - y, Math.floor(y / Z) % 3 === 0 ? '#84606c' : x < -hw * 0.2 ? '#d8b890' : x < hw * 0.5 ? '#b0906e' : '#8c6c64', 'trunk'); }
    const [tx, ty] = [at(1), fy - hh];
    const leaf = (a, len, drop, lift) => { // one long leaf: a rib that arches over, leaflets hanging from it
      for (let q = 0; q <= 1; q += 0.5 / len) { const x = tx + Math.cos(a) * len * q; const y = ty - lift * Math.sin(Math.min(1, q * 1.5) * 1.57) + drop * q * q; const n = Math.round((1 - Math.abs(q - 0.4) * 1.3) * 3.4 * s); for (let k = 0; k < n; k += 1) b.set(x - Math.cos(a) * k * 0.4, y + k, G[clamp(Math.round((Math.cos(a) < 0 ? 4 : 3) - (k / Math.max(1, n)) * 2.4 + (Math.round(x) % 3 === 0 ? -1 : 0)), 0, 5)], 'leaf'); b.set(x, y, G[Math.cos(a) < 0.3 ? 5 : 4], 'leaf'); }
    };
    for (const [a, len, drop, lift] of [[2.7, 10, 9, 4], [0.4, 10, 9, 4], [3.14, 13, 9, 5], [0, 13, 9, 5], [2.2, 9, 1, 7], [0.95, 9, 1, 7], [1.75, 11, 9, 2], [1.3, 11, 8, 2]]) leaf(a, len * s, drop * s, lift * s);
    for (const dx of [-1.6, 0.6]) ell(tx + dx * s, ty + 2 * s, 1.5 * s, 1.5 * s, (x, y) => (x < tx + dx * s && y < ty + 2 * s ? '#b88458' : '#744a38'), 'nut');
  } else if (t === 'kapok') {
    // a giant rainforest tree with buttress roots
    trunk(6 * s, 16 * s, '#8a6a4a');
    const R = ramp('#8a6a4a', 2, 1);
    for (const dir of [-1, 1]) for (let k = 0; k < 7 * s; k += 1) for (let y = 0; y < (7 * s - k) * 0.7; y += 1) b.set(fx + dir * (3 * s + k), fy - y, R[dir < 0 ? 2 : 1], 'trunk');
    blob(fx, fy - 26 * s, 15 * s, 10 * s, '#2b7a2b', 'leaf');
    blob(fx - 9 * s, fy - 20 * s, 8 * s, 6 * s, '#1e6a28', 'leaf');
    blob(fx + 9 * s, fy - 21 * s, 8 * s, 6 * s, '#368a30', 'leaf');
  } else if (t === 'lolly') {
    // a lollipop tree with a swirl
    const R = ramp('#ffffff', 1, 1);
    for (let y = 0; y < 12 * s; y += 1) for (let x = 0; x < 2 * Z; x += 1) b.set(fx - Z + x, fy - y, x ? R[0] : R[1], 'stick');
    const col = ['#ff8787', '#69db7c', '#4dabf7'][p.v];
    ell(fx, fy - 19 * s, 8 * s, 8 * s, (x, y) => {
      const a = Math.atan2(y - (fy - 19 * s), x - fx); const d = Math.hypot(x - fx, y - (fy - 19 * s));
      return Math.sin(a * 1 + d / (1.6 * Z)) > 0.2 ? col : '#ffffff';
    }, 'candy');
  } else if (t === 'crystal') {
    // a tree of golden crystal
    const cc = ['#ffd43b', '#fff3bf', '#f08c00', '#e599f7'];
    for (let k = -2; k <= 2; k += 1) {
      const hh = (16 - Math.abs(k) * 4) * s; const x0 = fx + k * 4 * s;
      for (let y = 0; y < hh; y += 1) {
        const w = Math.max(1, Math.round((2.4 * s * (hh - y)) / hh + Z));
        for (let x = -w; x <= w; x += 1) b.set(x0 + x, fy - y - Math.abs(k) * Z, x < 0 ? cc[1] : x > w / 2 ? cc[2] : cc[k === 0 ? 3 : 0], 'gem');
      }
    }
  } else if (t === 'saguaro') {
    // a saguaro: a tall ribbed column, two arms turned up, a few white flowers on top
    const G = ['#1a3e36', '#225640', '#2e704a', '#46905a', '#6aae68', '#9ccc80'];
    const col = (cx, y0, y1, w) => { for (let y = y0; y < y1; y += 1) for (let x = -w; x <= w; x += 1) { const u = (x + w) / (2 * w + 1); b.set(cx + x, y, u < 0.2 ? G[4] : u < 0.45 ? G[3] : u < 0.7 && (x + w) % (2 * Z) ? G[2] : u < 0.85 ? G[2] : G[1], 'leaf'); } };
    const w = Math.round(2.4 * s); const h = Math.round(26 * s);
    col(fx, fy - h, fy, w);
    for (let y = fy - h - Z; y < fy - h + w; y += 1) for (let x = -w + Z; x < w; x += 1) if ((x * x) / (w * w) + ((y - (fy - h + w)) ** 2) / (w * w) <= 1) b.set(fx + x, y, G[3], 'leaf');
    const arm = (dir, ay, up) => {
      const ax = fx + dir * (w + Math.round(4 * s));
      for (let x = Math.min(fx, ax); x <= Math.max(fx, ax); x += 1) for (let y = ay - Math.round(1.6 * s); y <= ay + Math.round(1.6 * s); y += 1) b.set(x, y, y < ay ? G[3] : G[2], 'leaf');
      col(ax, ay - up, ay + Math.round(1.6 * s), Math.round(1.6 * s));
    };
    arm(-1, fy - Math.round(11 * s), Math.round(9 * s)); arm(1, fy - Math.round(16 * s), Math.round(8 * s));
    for (const dx of [-1, 1]) b.rect(fx + dx * Z, fy - h - 2 * Z, Z, Z, '#fff9db', 'flower');
  } else if (t === 'palmetto') {
    // a cabbage palm, Florida's state tree: a trunk with crossed old leaf stubs and big fans (v 2: a low saw palmetto)
    const G = ['#17443c', '#1f5c44', '#2c7a4a', '#459850', '#6cb658', '#a0d468']; const low = p.v === 2; const hh = Math.round((low ? 4 : 18) * s);
    if (!low) for (let y = 0; y < hh; y += 1) for (let x = -1.8 * s; x < 1.8 * s; x += 1) { const cr = (Math.round(x + y) % (3 * Z) === 0) || (Math.round(x - y + 900) % (3 * Z) === 0); b.set(fx + x, fy - y, y > hh * 0.45 && cr ? '#5e4a48' : x < -0.6 * s ? '#c8b09a' : x > 0.9 * s ? '#7a6058' : '#a08674', 'trunk'); }
    const cx = fx; const cy = fy - hh; const fans = [[-1, 0.25, 2], [1, 0.25, 1], [-0.75, -0.55, 3], [0.75, -0.55, 2], [0, -0.95, 3], [-0.55, 0.7, 1], [0.55, 0.7, 1]];
    for (const [ax, ay, tone] of fans) {
      if (low && ay > 0.5) continue;
      const hx = cx + ax * 5 * s; const hy = cy + ay * 4.5 * s; const a0 = Math.atan2(ay, ax);
      for (let q = 0; q < 5 * s; q += 1) b.set(cx + (ax * q), cy + ay * q * 0.9, G[1], 'leaf');
      for (let q = -5; q <= 5; q += 1) { const a = a0 + q * 0.24; const L = (7.4 - Math.abs(q) * 0.45) * s; for (let k = 0; k < L; k += 0.5) { const x = hx + Math.cos(a) * k; const y = hy + Math.sin(a) * k * 0.85 + (k * k) / (34 * s); b.set(x, y, G[Math.min(5, Math.max(0, tone + (q % 2 ? 0 : 1) + (Math.sin(a) < -0.5 ? 1 : 0) - (k > L * 0.8 ? 1 : 0)))], 'leaf'); } }
    }
  } else if (t === 'kelp') {
    const G = ramp('#5c8a2a', 2, 2);
    for (let q = -1; q <= 1; q += 1) {
      const hh = (24 - Math.abs(q) * 6) * s;
      for (let y = 0; y < hh; y += 1) {
        const x = fx + q * 4 * s + Math.round(Math.sin(y / (5 * Z) + q) * 2 * Z);
        b.set(x, fy - y, G[2], 'leaf'); b.set(x + 1, fy - y, G[3], 'leaf');
        if (y % (6 * Z) === 0) { b.set(x + 2, fy - y, G[3], 'leaf'); b.set(x + 3, fy - y + 1, G[2], 'leaf'); b.set(x - 2, fy - y - 2, G[2], 'leaf'); }
      }
    }
  }
  b.outline((tag) => (tag === 'gem' ? '#8a5a00' : tag === 'candy' ? '#c92a6a' : INK));
}

/** Draw a hole at x, y (game pixels; the context is in game pixels). */
export function drawHole(ctx, look, x, y, h, t, Z) {
  const d = Math.min(5, Math.ceil(h.d));
  if (h.d <= 0) return;
  const f = 1 / Z;
  if (h.d < 1) {
    // only cracked (ice): a little star of cracks
    ctx.fillStyle = '#5a7a94';
    ctx.fillRect(x - 3, y, 6, f); ctx.fillRect(x, y - 2, f, 4); ctx.fillRect(x - 2, y - 1.5, f, f); ctx.fillRect(x + 2, y + 1, f, f);
    return;
  }
  const rx = 5 + Math.min(d, 3) * 0.7; const ry = 3 + Math.min(d, 3) * 0.5;
  // the dirt pile thrown to one side: a rounded mound, with flecks of what's below
  const pile = look.dirt[1]; const px0 = Math.round(x + rx - 2); const py0 = Math.round(y + ry - 4);
  const PAL = { L: mix(pile, '#ffffff', 0.3), P: pile, p: mix(pile, INK, 0.3) };
  MOUND.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { ctx.fillStyle = PAL[r[i]]; ctx.fillRect(px0 + i, py0 + j, 1, 1); } });
  if (h.flecks) {
    const tw = Math.floor(t * 4) % 2;
    const two = h.flecks === 'made' ? ['#d9480f', '#2f9e44'] : h.flecks === 'gem' ? (tw ? ['#ffffff', '#74c0fc'] : ['#74c0fc', '#ffffff']) : h.flecks === 'bone' ? ['#ffffff', '#ffffff'] : [h.flecks, h.flecks];
    [[2, 1, 2], [5, 2, 1], [3, 3, 1], [6, 3, 1]].forEach(([i, j, w], q) => { ctx.fillStyle = two[q % 2]; ctx.fillRect(px0 + i, py0 + j, w, 1); });
    if (h.flecks === 'gem' && (t % 0.8) < 0.25) { ctx.fillStyle = '#ffffff'; ctx.fillRect(px0 + 4, py0 - 2, 1, 3); ctx.fillRect(px0 + 3, py0 - 1, 3, 1); }
  } else if (h.done) {
    ctx.fillStyle = mix(pile, INK, 0.5); ctx.fillRect(px0 + 3, py0 + 2, 1, 1); ctx.fillRect(px0 + 6, py0 + 3, 1, 1);
  }
  // the rim, then the hole: the color of the layer it reached, its far half in shadow
  for (let yy = -ry - 1; yy <= ry + 1; yy += f) {
    const w = (rx + 1) * Math.sqrt(Math.max(0, 1 - (yy / (ry + 1)) ** 2));
    if (w <= 0) continue;
    ctx.fillStyle = yy > ry * 0.6 ? mix(look.dirt[1], '#ffffff', 0.3) : yy > 0 ? look.dirt[1] : mix(look.dirt[0], INK, 0.4); ctx.fillRect(x - w, y + yy, w * 2, f);
  }
  for (let yy = -ry; yy <= ry; yy += f) {
    const w = rx * Math.sqrt(Math.max(0, 1 - (yy / ry) ** 2));
    if (w <= 0) continue;
    ctx.fillStyle = yy < -ry * 0.15 ? mix(look.layers[d - 1], INK, 0.55) : look.layers[d - 1];
    ctx.fillRect(x - w, y + yy, w * 2, f);
  }
  // a find's glow from deep down (after a rare clink)
  if (h.glow && !h.found) { ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 8); ctx.fillStyle = '#fff3bf'; ctx.fillRect(x - rx * 0.5, y - ry * 0.3, rx, ry * 0.8); ctx.globalAlpha = 1; }
  // a hole that gave a find gets a tiny flag in its rarity color
  if (h.found && h.flag) {
    const fx = Math.round(x - rx - 1); const fy = Math.round(y - 11);
    ctx.fillStyle = INK; ctx.fillRect(fx - f, fy - f, 1 + 2 * f, 12 + f); ctx.fillRect(fx + 1, fy - f, 6 + f, 4 + 2 * f);
    ctx.fillStyle = '#c9a97a'; ctx.fillRect(fx, fy, 1, 12);
    ctx.fillStyle = h.flag; ctx.fillRect(fx + 1, fy, 6, 4);
    ctx.fillStyle = INK; ctx.fillRect(fx + 5, fy + 1.5, 2, 1); // the notch
    ctx.fillStyle = mix(h.flag, '#ffffff', 0.4); ctx.fillRect(fx + 1, fy, 5, f * 2);
    if (h.flag === '#ffd43b') { ctx.fillStyle = '#ffffff'; ctx.fillRect(fx + 2, fy + 1, 1, 1); }
  }
}

const MOUND = ['...LLL...', '.LPPPPP..', 'PPPPPPPP.', 'pPPPPPPPp', '.ppppppp.'];

// ---------- each map's twist, drawn over the ground ----------
export function drawTwistDecals(ctx, g, Z, layer = 'ground') {
  const f = 1 / Z;
  if (layer === 'sea') {
    // the sea, going out with the tide
    const L = g.layout; const look = g.look;
    const x0 = Math.max(0, Math.floor(g.camX)); const x1 = Math.min(g.W, Math.ceil(g.camX + g.fieldW));
    for (let x = x0; x < x1; x += f) {
      const top = g.sea(x); const end = L.bottom(x) + TIDE;
      if (top >= end) continue;
      const foam = Math.sin(x / 7 + g.t * 2.2) > 0.3;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x, top - (foam ? f : 0), f, 2 * f);
      ctx.fillStyle = look.sea[2]; ctx.fillRect(x, top + 2 * f, f, Math.min(4, end - top));
      if (end - top > 4) { ctx.fillStyle = look.sea[1]; ctx.fillRect(x, top + 4, f, end - top - 4); }
    }
    return;
  }
  if (g.twist === 'hot') {
    // heat shimmer over hot ground
    for (const d of g.layout.decals) {
      if (d.type !== 'hot') continue;
      for (let k = 0; k < 4; k += 1) {
        const ph = (g.t * 0.8 + k * 0.25) % 1;
        ctx.globalAlpha = 0.5 * (1 - ph);
        ctx.fillStyle = '#ffa94d';
        ctx.fillRect(d.x - 8 + k * 5, d.y - ph * 10, f * 2, f);
      }
    }
    ctx.globalAlpha = 1;
  }
  if (g.twist === 'xmarks') {
    // X marks the spot: two rough strokes of red paint, worn thin here and there, with a trail of dashes leading up to it
    for (const m of g.marks) {
      if (g.holes.get(m.cell)) continue;
      const c = g.cells[m.cell]; const v = m.cell % 7; const dir = v % 2 ? 1 : -1; const r2 = (q) => Math.round(q * Z) / Z;
      for (let q = 0; q < 4; q += 1) { const x = r2(c.x + dir * (10 + q * 4)); const y = r2(c.y + 2 + Math.sin(q * 1.3 + v) * 2 + q * 0.8); ctx.fillStyle = '#94283a'; ctx.fillRect(x, y, 2, 1); ctx.fillStyle = 'rgba(124,86,104,0.45)'; ctx.fillRect(x, y + 1, 2, f); }
      for (const s of [1, -1]) for (let q = -5.5; q <= 5.5; q += f) {
        const w = 1.3 + 0.4 * Math.sin(q * 1.9 + v + s); const y = c.y + s * q * 0.72;
        for (let e = -w; e <= w; e += f) { if (h2(Math.round(q * 2), Math.round(e * 2), m.cell + s) < 0.1) continue; ctx.fillStyle = e > w - f ? '#641c34' : e < -w + f ? '#ea6650' : '#c83e40'; ctx.fillRect(r2(c.x + q), r2(y + e), f, f); }
      }
    }
  }
  if (g.twist === 'falls' && g.falls) {
    // after the rain: waterfalls pouring off the cliff, as they do in Zion (thinner as the round goes on)
    const T = g.t - g.falls.at; const thin = Math.max(0.45, 1 - Math.max(0, T - 9) / 14);
    for (const [n, x] of g.falls.xs.entries()) {
      const foot = g.layout.top(x); const y0 = foot - 25; const y1 = Math.min(foot + 1, y0 + Math.max(0, T - 0.4 - n * 0.35) * 46); const hw = 3.4 * thin;
      if (y1 <= y0) continue;
      for (let y = y0; y < y1; y += f) { const w = hw * (0.7 + 0.45 * ((y - y0) / 26)); for (let k = -w; k < w; k += f) { const q = Math.sin(k * 5.1 + n) * 3 + y * 0.42 - g.t * 9; const v = ((q % 3) + 3) % 3; ctx.fillStyle = v < 0.9 ? '#ffffff' : v < 1.8 ? '#d8f4f0' : '#8fd4d4'; ctx.fillRect(Math.round((x + k) * Z) / Z, y, f, f); } }
      if (y1 < foot) continue;
      // the wet ground at its foot, spray bouncing up
      for (let yy = 0; yy < 7; yy += f) for (let xx = -9; xx <= 9; xx += f) if ((xx / 9) ** 2 + ((yy - 2) / 5) ** 2 < 1) { ctx.fillStyle = Math.sin(xx * 1.3 + yy * 2 - g.t * 4) > 0.75 ? '#d8f4f0' : 'rgba(47,142,152,0.62)'; ctx.fillRect(x + xx, foot + yy, f, f); }
      for (let k = 0; k < 9; k += 1) { const a = (g.t * 1.7 + k * 0.29 + n * 0.4) % 1; ctx.globalAlpha = 1 - a; ctx.fillStyle = '#ffffff'; ctx.fillRect(x + Math.sin(k * 2.4) * (3 + a * 8), foot + 1 - Math.sin(a * Math.PI) * 6, 1, 1); }
      ctx.globalAlpha = 1;
    }
  }
  if (g.twist === 'current') {
    // bubbles rising from the sea floor
    for (let k = 0; k < 18; k += 1) {
      const bx = (k * 97.3) % g.W; const ph = (g.t * 0.12 + k * 0.137) % 1;
      const by = g.H - ph * g.H;
      ctx.globalAlpha = 0.6 * (1 - ph);
      ctx.fillStyle = '#e7f5ff'; ctx.fillRect(bx + Math.sin(g.t * 2 + k) * 1.5, by, 1, 1);
      ctx.fillStyle = '#a5d8ff'; ctx.fillRect(bx + Math.sin(g.t * 2 + k) * 1.5 + f, by + f, f, f);
    }
    ctx.globalAlpha = 1;
  }
  if (g.twist === 'sinkhole' && g.sink) {
    // the ground cracks in a ring, then falls in: rings of pale rock round blue-green water
    const { c, at, open } = g.sink; const k = Math.min(1, (g.t - at) / 1.8);
    if (!open) {
      ctx.fillStyle = '#7a6258';
      for (let q = 0; q < 26; q += 1) if (q / 26 < k) { const a = q * 2.4; const w = 1 + 0.12 * Math.sin(q * 5); ctx.fillRect(Math.round((c.x + Math.cos(a) * 9 * w) / f) * f, Math.round((c.y + Math.sin(a) * 6 * w) / f) * f, 1.5, f); }
    } else {
      const grow = Math.min(1, (g.t - at - 1.8) / 0.4); const RX = 11 * grow; const RY = 7.4 * grow;
      for (let yy = -RY; yy <= RY; yy += f) for (let xx = -RX; xx <= RX; xx += f) {
        const e = (xx / RX) ** 2 + (yy / RY) ** 2 + (vnoise(xx * 2 + 60, yy * 2 + 60, 4, 5) - 0.5) * 0.22; if (e > 1) continue;
        const deep = ((xx / RX) ** 2 + ((yy - 1.2) / RY) ** 2);
        ctx.fillStyle = e > 0.86 ? '#fff8e6' : deep > 0.62 ? (yy < 0 ? '#8e7a74' : '#dcc8a8') : deep > 0.42 ? (yy < 0 ? '#6a5a62' : '#b8a296') : deep > 0.2 ? '#2a9ab0' : '#17607e';
        ctx.fillRect(c.x + xx, c.y + yy, f, f);
      }
      if (grow === 1) for (let q = 0; q < 3; q += 1) { const a = (g.t * 0.5 + q / 3) % 1; ctx.globalAlpha = 1 - a; ctx.fillStyle = '#c8f8ee'; ctx.fillRect(c.x - 2.5 + q * 2, c.y + 2.5 - a * 2.5, 1, f); }
      ctx.globalAlpha = 1;
    }
  }
  if (g.twist === 'meteor' && g.meteor && g.t - g.meteor.at > 1.15) {
    const c = g.meteor.c;
    for (let yy = -5; yy <= 5; yy += f) for (let xx = -8; xx <= 8; xx += f) {
      const e = (xx / 8) ** 2 + (yy / 5) ** 2; if (e > 1) continue;
      ctx.fillStyle = e > 0.75 ? '#ced4da' : yy < 0 ? '#5c6066' : '#74787e';
      ctx.fillRect(c.x + xx, c.y + yy, f, f);
    }
    if (g.t - g.meteor.at < 3) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(g.t * 10); ctx.fillStyle = '#ff922b'; ctx.fillRect(c.x - 1, c.y - 1, 2, 2); ctx.globalAlpha = 1; }
  }
}

// ---------- critters ----------
const CRIT = {
  worm: [['..PPP...', '.P...P.P', 'P.....P.'], { P: '#f783ac' }],
  grub: [['.WWW.', 'WWWWW', 'BWWW.'], { W: '#fff4e6', B: '#c2410c' }],
  mole: [['.KKKK..', 'KKKKKKP', 'KKKKKK.', '.W..W..'], { K: '#5c4a5a', P: '#f783ac', W: '#fff4e6' }],
  crab: [['R.....R', '.RRRRR.', 'RRKRKRR', '.R.R.R.'], { R: '#fa5252', K: INK }],
  bluecrab: [['BB.....BB', 'B.B...B.B', '.BBLLLBB.', '..BKBKB..', '.BBBBBBB.', 'b.b...b.b'], { B: '#5a86d0', L: '#a8ccf4', b: '#3a5a9c', K: INK }],
  conch: [['...WW...', '..WPPW..', '.WPPPPW.', 'RRWPPWW.', 'KRRWW...', 'R.R.R...'], { W: '#fff0d8', P: '#f0a890', R: '#e8604e', K: INK }],
  duck: [['...YYY...', '..YYYKY..', '..YYYYOO.', 'Y..YYY...', 'YYYYYYYY.', 'YWYYYYYY.', '.yyyyyy..'], { Y: '#ffd43b', y: '#e0a52c', W: '#fff0a0', O: '#f07a2c', K: INK }],
  sock: [['.RRRR..', '.WWWW..', '.RRRR..', '.WWWW..', '.RRRRR.', '.WWWWWW', '..RRRRR'], { R: '#c83e40', W: '#f6ead0' }],
  note: [['.PPPPPP.', 'PPPPPPPp', 'PkkPkkPp', 'PPPPPPPp', 'PkkkPkPp', 'PPPPPPp.', '.pppppp.'], { P: '#f6ead0', p: '#c4b0a8', k: '#744a38' }],
  bolt: [['.GGG.', 'GGGGG', '.GGG.', '..G..', '..G..'], { G: '#adb5bd' }],
  twinkle: [['..Y..', '.YWY.', 'YWWWY', '.YWY.', '..Y..'], { Y: '#ffd43b', W: '#ffffff' }],
};
const critCache = new Map();
export function critterPic(id) {
  if (critCache.has(id)) return critCache.get(id);
  const [rows, pal] = CRIT[id] || CRIT.worm;
  const c = canvas(rows[0].length + 2, rows.length + 2); const x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = INK; x.fillRect(i, j, 3, 3); } });
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = pal[r[i]]; x.fillRect(i + 1, j + 1, 1, 1); } });
  critCache.set(id, c);
  return c;
}

// ---------- shovels ----------
const shovelCache = [];
/** The shovel for a tier (1-3), in game pixels, blade down: 7 x 16. */
export function shovelPic(tier) {
  if (shovelCache[tier]) return shovelCache[tier];
  const pal = [null,
    { H: '#b07850', h: '#7a4a26', B: '#adb5bd', b: '#6c757d', L: '#e9ecef', G: '#7a4a26' },
    { H: '#e03131', h: '#a61e1e', B: '#ced4da', b: '#868e96', L: '#ffffff', G: '#343a40' },
    { H: '#ffd43b', h: '#e67700', B: '#ffe066', b: '#f08c00', L: '#fff9db', G: '#ffd43b' },
  ][tier];
  const rows = [
    '.GGGGG.',
    '.G...G.',
    '..GHG..',
    '...Hh..',
    '...Hh..',
    '...Hh..',
    '...Hh..',
    '...Hh..',
    '...Hh..',
    '..bHhb.',
    '.bLBBBb',
    '.bLBBBb',
    '.bLBBBb',
    '.bLBBbb',
    '..bBBb.',
    '...bb..',
  ];
  const c = canvas(7, 16); const x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const col = pal[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } });
  shovelCache[tier] = c;
  return c;
}

// ---------- finds ----------
const findCache = new Map();
/** A find's picture in game pixels (about 12 x 12; skulls a bit bigger). */
export function findPic(key) {
  if (findCache.has(key)) return findCache.get(key);
  const info = findInfo(key);
  const c = info.kind === 'bone' ? bonePic(info) : info.kind === 'critter' ? critterPic(info.shape) : treasurePic(info);
  findCache.set(key, c);
  return c;
}

const BONE = { B: '#e9d8b4', b: '#c9a97a', d: '#8d6e63', W: '#ffffff', K: INK };
// Body bones by shape (6 rows of letters, scaled up from a little grid)
const BONE_SHAPES = {
  femur: ['.BB.........', 'BBBB......BB', '.BbBBBBBBBBB', '..bbbbbbbBbB', '.........bb.'],
  rib: ['..BBBB....', '.Bb..bB...', 'Bb....bB..', 'B......bB.', 'b.......bB', '.........b'],
  ribs: ['BBBBBBBBB.', 'B.B.B.B.Bb', 'B.B.B.B.b.', 'b.B.B.b...', '..b.b.....'],
  vert: ['...BB...', '.BBBBBB.', 'BBbBBbBB', '.bBBBBb.', '..bBBb..', '...bb...'],
  neck: ['BB.BB.BB.BB.', 'BbBBbBBbBBbB', '.bb.bb.bb.bb'],
  tail: ['BB.BB.B.B...', 'bBBbBBbBbBbB', '.bb.b..b..b.'],
  claw: ['..BBB...', '.BBbBB..', 'BBb..BB.', 'Bb....Bb', 'b......B', '.......b'],
  arm: ['BB......', 'BbB.....', '.bBB....', '..bBBB..', '....bBBB', '.....bBb', '......b.'],
  tooth: ['BBBBB', 'BbBbB', '.BBb.', '.Bb..', '..b..'],
  plate: ['....BB....', '...BBbB...', '..BBbbBB..', '.BBbbbbBB.', 'BBbbbbbbBB', 'bbbbbbbbbb'],
  sail: ['B.........', 'BB........', 'BbB.......', 'B.bB......', 'B..bBB....', 'BBBBBBBBBB'],
  horn: ['.......B', '......BB', '....BBBb', '..BBBbb.', 'BBBbb...', 'bbb.....'],
  frill: ['..BBBBBB..', '.BbBbbBbB.', 'BbB....BbB', 'Bb......bB', 'b........b'],
  flipper: ['BBB.......', 'BbBBB.....', '.bBbBBB...', '..bBbBbBB.', '...bbbbbBB', '.......bb.'],
  hip: ['.BBBBBB.', 'BBbBBbBB', 'Bb.BB.bB', 'b..bb..b'],
  jaw: ['BBBBBBBBB.', 'BWbWbWbWBB', '.bbbbbbbbB', '.......bb.'],
  wish: ['B.......B', 'Bb.....bB', '.Bb...bB.', '..BbbbB..', '...BBB...'],
  egg: ['.BBB.', 'BBbBB', 'BbbbB', 'BbbbB', '.bbb.'],
  // a snake's: the long jaw with teeth that lean back, pairs of ribs on their back bones, the tail tip
  snakejaw: ['W..W..W..W....', 'WW.WW.WW.WW..B', 'BWWBWWBWWBWWBB', 'BBBBBBBBBBBBBb', '.bbbbbbbbbbbb.'],
  snakeribs: ['.BB..BB..BB..', 'B...B...B....', 'B...B...B....', 'BB.BBB.BBB.BB', 'bBBbbBBbbBBbb', 'B...B...B....', 'B...B...B....', '.Bb..Bb..Bb..'],
  snaketail: ['.B..B........', 'BBBBBB.B.....', 'BWbBWbBBB.B..', 'bbbbbbbBbBBBB', '.b..b..b.bbb.'],
};

function bonePic(info) {
  if (info.part === 'skull') return skullPic(info.dino);
  const shape = BONE_SHAPES[info.shape] || BONE_SHAPES.femur;
  const w = Math.max(...shape.map((r) => r.length)); const h = shape.length;
  const c = canvas(w + 2, h + 2); const x = c.getContext('2d');
  const tint = BONE;
  // outline first, then fill
  shape.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = INK; x.fillRect(i, j, 3, 3); } });
  shape.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = tint[r[i]]; x.fillRect(i + 1, j + 1, 1, 1); } });
  return c;
}

// Each dinosaur's skull, facing right (the key piece, so each one is its own drawing).
// B bone, b shade, d deep shade, K holes (eye, nostril, window), W teeth.
const SKULLS = {
  trex: ['.....BBBBBBB........', '...BBBBBBBBBBBBB....', '..BBKKBBBBBBBBBBBB..', '.BBBKKBBKKKBBBBBBKB.', 'BBBBBBBBKKKBBBBBBBBB', 'BbBBBBBBBBBBBBBBBBBb', '.bbddddddddddddddddb', '..WWbWWbWWbWWbWWbWW.', '..bBBBBBBBBBBBBBBBb.', '...bbbbbbbbbbbbbbb..'],
  trike: ['BBB.........BB......', 'BBBB.......BBB......', 'BbBBB.....BBB...B...', 'BbbBBB...BBB...BB...', '.BbbBBBBBBBBBBBBB...', '..BbBBBKKBBBBBBBBBB.', '..BbBBBKKBBBBBBBBBBB', '...bBBBBBBBBBBBBBBBb', '....bbbBBBBBBbbbbbd.', '.......bbbbbbbb.....'],
  stego: ['....BBBBBB......', '.BBBBBBBBBBBB...', 'BBBKKBBBBBBBBBB.', 'BBBKKBBBBBKBBBBB', 'BbbbbbWbWbWbbBBd', '.bbbbbbbbbbb.bd.'],
  raptor: ['..BBBB.......', '.BBBBBBB..BB.', 'BBKKBBBBBBBBB', 'BBKKBBKBBBBBB', 'BbWbWbWbWbWbB', '.bbbbbbbbbbb.'],
  spino: ['....BB................', '..BBBBBBB.........BB..', '.BKKBBBBBBBBBBBBB.BBBB', 'BBKKBBBBBBBBBBBBBBBBBB', 'BbWbWbWbWbWbWbWbW.WbWb', '.bbbbbbbbbbbbbbbbbbbb.'],
  pachy: ['.B...B..............', '.BB.BB..............', 'BBBBBBB.....bBBb....', 'BBKKBBBB...BBBBBB...', 'BBKKBBBBBBBBbBbBBB..', 'BBBBBBBBKKBBBBBBBBB.', '.BbBBBBBKKBBBBBKBBBB', '..bbBBBBBBBBBBBBBBBd', '....bbbBBBBBbbbb.Bd.', '.......bbbbbb.......'],
  kosmo: ['BB.BB.BB.BB.........', '.BbBBbBBbBB.........', '.BBBBBBBBBB.........', 'BBdKdBBdKdB.........', 'BBdKdBBdKdBB...B....', '.BBBBBBBBBBBB.BB....', '.bBBBBBBBKKBBBBB....', '..bbBBBWWKKBBBBBBB..', '...bWWWWBBBBBBKBBBB.', '..WWW.bBBBBBBBBBBBBd', '.......bbWbWbbbb.Bd.', '.........bbbbbb.....'],
  mosa: ['..BBBBBB............', '.BBBBBBBBBBBB.......', 'BBKKBBBBBBBBBBBBB...', 'BBKKBBBBBBBBBBBBBBBB', 'BbWbWbWbWbWbWbWbWb..', '....................', '.bbbbbbbbbbbbbbbb...'],
  psitta: ['..BBBBBBB....', '.BBBBBBBBBB..', 'BBBBKKBBBBBB.', 'BBBBKKBBKBBBB', 'BBBBBBBBBBBBB', '.BBbBBBBBbBBd', 'BBbbbbbbb.bBd', 'Bb.bbbbb...bd'],
  compy: ['.BBBBB...', 'BKKKBBBB.', 'BKKKBBBBB', 'BKKKBBBBB', 'bWbWbWbW.', '.bbbbbb..'],
  allo: ['...B................', '..BBB...............', '.BBBBBBBBBBBBB......', 'BBKKBBKKKKBBBBBBB...', 'BBKKBBKKKKBBKKBBBBBB', 'BbBBBBBBBBBBBBBBBBBB', '.bdddddddddddddddddb', '..WWbWWbWWbWWbWWbWW.', '..bBBBBBBBBBBBBBBBb.', '...bbbbbbbbbbbbbbb..'],
  sloth: ['....BBBBBBB.........', '..BBBBBBBBBBBBB.....', '.BBBBBBBKKBBBBBBBB..', 'BBBBBKKBKKBBBBBBKKB.', 'BbBBBKKBBBBBBBBBKKBB', '.bBBBBBbWWbWWbBBBBB.', '..bBBBb.WWbWW..bbb..', '..BBBBbbBBBBBBBBBBBB', '..bBBBBBBBBBBBBBBBb.', '...bbBBBBBBBBbbbb...', '.....bbbbbbb........'],
  titanoboa: ['...BBBBBBB............', '.BBBBBBBBBBBBB........', 'BBBBKKKBBBBBBBBBBB....', 'BBBBKKKBBddBBBBBBKBB..', 'BbBBBBBBBBBBBBBBBBBBB.', 'dbbdddbWWbWWbWWbWWbWWb', '.bBd...W..W..W..W..W..', '.bBd..................', '.BBb..W..W..W..W..W...', '.bBBBWWBWWBWWBWWBWWB..', '..bBBBBBBBBBBBBBBBBBb.', '....bbbbbbbbbbbbbbb...'],
  edmonto: ['...BBBBBB...........', '.BBBBBBBBBBBB.......', 'BBBKKBBBBBBBBBBB....', 'BBBKKBBBKKKKBBBBBBB.', 'BBBBBBBBBKKKBBBBBBBB', 'BbbWWWWWbbBBBBBBBBBB', '.bbbbbbbbbb...bBBBBd', '..bbbbbbb.......bdd.'],
};

function skullPic(dino) {
  const rows = SKULLS[dino.id] || SKULLS.compy;
  const w = Math.max(...rows.map((r) => r.length)); const h = rows.length;
  const c = canvas(w + 2, h + 2); const x = c.getContext('2d');
  const pal = { B: '#efe2bf', b: '#c9a97a', d: '#7a6450', W: '#ffffff', K: '#2a2026' };
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = INK; x.fillRect(i, j, 3, 3); } });
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = pal[r[i]]; x.fillRect(i + 1, j + 1, 1, 1); } });
  return c;
}

// Treasures by shape: a little grid; letters A (main), a (shade), L (light), D (dark)
const T_SHAPES = {
  crystal: ['....L.....', '.L..LA....', '.LA.LAa.L.', '.LAaLAa.La', 'LAAaLAAaLa', 'LAAaLAAaAa', '.DDDDDDDD.'],
  gem: ['.LLLLL.', 'LAAAAAa', 'LAAAAaa', '.AAAaa.', '..Aaa..', '...a...'],
  coin: ['..LLLLL..', '.LAAAAAa.', 'LAADDDAAa', 'LAAAAAAAa', '.aAAAAAa.', '..aaaaa..'],
  ring: ['..LAL..', '..AaA..', '.DD.DD.', 'D.....D', 'D.....D', '.D...D.', '..DDD..'],
  arrow: ['...L...', '..LAa..', '..LAa..', '.LAAAa.', '.LAAAa.', 'LAAAAAa', 'a.AAa.a', '...a...'],
  egg: ['...L...', '..LAa..', '.LAAAa.', '.LADAa.', 'LAAAAAa', 'LADAAAa', 'LAAADAa', '.aAAAa.', '..aaa..'],
  poop: ['....L....', '...LAa...', '..LAAAa..', '...aaa...', '.LAAAAAa.', '.aaaaaaa.', 'LAAAAAAAa', '.aaaaaaa.'],
  trilo: ['..LAL..', '.LAAAa.', 'LADADAa', '.LAAAa.', 'LADADAa', '.LAAAa.', '..AaA..', '...a...'],
  rib: ['..LLLLL....', '.LAAAAAAL..', 'LAAa..aAAL.', 'LAa.....AAL', 'Aa.......AA', 'D........aA', '..........D'],
  brain: ['...LLLL...', '.LLAaALAL.', 'LAaLAaLAaA', 'LaLAaLAaLa', 'AaLaLAaLAa', 'aLAaLaLAaD', '.DDDDDDDD.'],
  scute: ['..LLLLL..', '.LAaAaAa.', 'LAaDDDaAa', 'LADLLLDAa', 'LADLALDAa', 'LAaDDDaAa', '.aAaAaAa.', '..DDDDD..'],
  cob: ['..LLLLL..', '.LAADAAa.', 'LAAADAAAa', 'LADDDDDAa', 'LAAADAAa.', '.LADDDAAa', '..aaaaa..'],
  saber: ['LLLL.....', 'LAAAa....', 'LAAAAa...', '.LAAAa...', '..LAAAa..', '...LAAa..', '....LAAa.', '.....LAa.', '......LAa', '.......La', '........a'],
  wood: ['.LLLLLLL.', 'LAAaAAaAa', 'LADDaDDAa', 'LAAaAAaAa', '.aaaaaaa.'],
  nugget: ['.LL......', 'LAAa.LL..', 'LAAALAAa.', '.LAAAAAAa', 'LAAaAAaa.', '.aa.aaa..'],
  bell: ['...LA....', '..LAAa...', '..LAAa...', '.LAAAAa..', '.LAAAAa..', 'LAAAAAAa.', 'aaaaaaaaa', '....D....'],
  shell: ['...L...', '..LAa..', '.LADAa.', 'LADADAa', 'LADADAa', '.aaaaa.'],
  claw: ['LL.....', 'LAa....', '.LAa...', '.LAAa..', '..LAAa.', '...aAAa', '....aaa'],
  tooth: ['LLLLL', 'LAAAa', '.LAa.', '.LAa.', '..a..'],
  statue: ['..LA...', '.LAAa..', '..Aa...', '.LAAAa.', '.LAAAa.', '..A.a..', '.aaaaa.'],
  orb: ['..LLLL...', '.LLLAAa..', 'LLLAAAAa.', 'DDDDDDDDD', 'LAAAAAAaa', '.AAAAAaa.', '..aaaa...'],
  star: ['...L...', '...A...', '.LLAAa.', 'LAAAAAa', '.LAAAa.', '.La.Aa.', 'a.....a'],
  rock: ['..DLLD...', '.DAAADa..', 'DAaAAAAD.', 'DAAAaAAaD', '.DAAAAaD.', '..DDDDD..'],
  bone: ['LL...LL', 'LAAAAAa', '.aaaaa.', 'LL...La', 'aa...aa'],
  spike: ['LLLLLLA', 'aAAAAAD', '...LA..', '...LA..', '...LA..', '...LA..', '...Aa..', '....a..'],
  dune: ['...LLL....', '..LAAALL..', '.LAaaAAAL.', 'LAAAAaaAAa', 'LaaAAAAaaa', 'AAAaaAAAAa', '.aaaaaaaa.'],
  chain: ['.LLA.......', 'LA.Aa......', 'LA..aLLA...', '.AaaLA.Aa..', '...aLA..LLA', '....AaaLA.A', '.......LA.a', '........Aaa'],
  scale: ['...L...', '..LAa..', '.LALAa.', 'LAAAAaa', '.AAAaa.', '..Aaa..', '...a...'],
  bolt: ['.LLLLL...', 'LAAAAAa..', 'DaaaaaD..', '..LAa....', '..LAa....', '..DaD....', '..LAa....', '..LAa.LL.', '..DaDLAAa', '..LAaLD.a', '..LAaaaa.', '...a.....'],
  turtle: ['....LLLL....', '..LLADAAAa..', '.LAADAAADAa.', 'LADDDAAADDDa', 'LAAADDDDDAAa', 'LAAADAAADAAa', 'LDDDDAAADDDa', '.aAADDDDDAa.', '..aaADAAaa..', '....aaaa....'],
  snout: ['LLLL...........', 'LAAALLLLLLL.LL.', 'LADAAAAAAAALAAa', 'aAAaaaaaaaaaaaa', '..L.L.L.L.L.L..', '..L.L.L.L.L.L..', 'LAAAAAAAAAAAAa.', '.aaaaaaaaaaaa..'],
  drop: ['...DDDD...', '.DDLLAADD.', 'DLLLAAAAAD', 'DLAAAALAAD', 'DAAADDAAAD', 'DAADaDDAaD', '.DAAAAAaD.', '..DDaaDD..', '....DD....'],
  shipbell: ['....DD....', '...D..D...', '...LAAa...', '..LAAAAa..', '..LAAAAa..', '..LADDAa..', '.LAAAAAAa.', '.LAAAAAAa.', 'LLAAAAAAaa', 'DDDDDDDDDD', '....AD....'],
  shoe: ['..LLLL..', '.LAAAAa.', 'LAa..aAa', 'LA....Aa', 'LA....Aa', 'LD....Da', 'aA....Aa', 'aa....aa'],
};

function treasurePic(info) {
  const rows = T_SHAPES[info.shape] || T_SHAPES.rock;
  const [A, D, L] = info.colors || ['#ffd43b', '#e67700', '#fff3bf'];
  const pal = { A, a: mix(A, D, 0.55), D, L };
  const w = Math.max(...rows.map((r) => r.length)); const h = rows.length;
  const c = canvas(w + 2, h + 2); const x = c.getContext('2d');
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = INK; x.fillRect(i, j, 3, 3); } });
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') { x.fillStyle = pal[r[i]]; x.fillRect(i + 1, j + 1, 1, 1); } });
  return c;
}

// ---------- skeletons: the book page and the display stand ----------
// Each skeleton is drawn from a side-view body plan (game pixels, facing right, ground at
// y 38). Six regions light up as the kid finds the bones that build them; missing parts are a
// dark blue-gray outline.
const POSES = {
  'big-biped': { spine: [[2, 21], [10, 18], [20, 16], [30, 15], [40, 15], [47, 16], [52, 13], [55, 10]], hip: 3, sh: 5, ribs: [3, 5, 8],
    legs: [[[30, 16], [35, 26], [31, 33], [37, 37]]], arms: [[[47, 18], [49, 22], [52, 22]]], skull: [55, 6], sk: 1 },
  'small-biped': { spine: [[6, 20], [14, 19], [22, 18], [30, 18], [37, 18], [42, 16], [45, 13]], hip: 3, sh: 4, ribs: [3, 4, 6],
    legs: [[[30, 19], [33, 27], [30, 33], [35, 37]]], arms: [[[37, 20], [40, 24], [43, 24]]], skull: [45, 9], sk: 1 },
  duckbill: { spine: [[2, 24], [12, 20], [22, 17], [32, 16], [42, 18], [48, 20], [52, 16], [55, 12]], hip: 3, sh: 5, ribs: [3, 5, 9],
    legs: [[[32, 17], [37, 27], [33, 33], [38, 37]]], arms: [[[48, 22], [49, 30], [51, 37]]], skull: [55, 8], sk: 1 },
  horned: { spine: [[4, 22], [12, 20], [20, 18], [30, 17], [40, 18], [47, 21], [50, 22]], hip: 3, sh: 5, ribs: [3, 5, 10],
    legs: [[[30, 18], [32, 28], [30, 37]]], arms: [[[45, 22], [43, 30], [45, 37]]], skull: [48, 14], sk: 1 },
  plated: { spine: [[2, 28], [10, 22], [20, 16], [28, 13], [36, 15], [44, 20], [50, 24], [53, 26]], hip: 3, sh: 5, ribs: [3, 5, 11],
    legs: [[[28, 14], [31, 26], [29, 37]]], arms: [[[44, 21], [43, 30], [45, 37]]], skull: [52, 21], sk: 1 },
  sail: { spine: [[2, 18], [12, 17], [22, 17], [30, 17], [38, 17], [46, 17], [52, 15], [56, 12]], hip: 3, sh: 5, ribs: [3, 5, 8],
    legs: [[[30, 18], [33, 27], [30, 33], [34, 37]]], arms: [[[46, 19], [48, 24], [51, 25]]], skull: [56, 8], sk: 1 },
  // no arms, no legs: a snake winding across the sand (seen from above, its path worked out in snakeBones)
  snake: { spine: [], skull: [0, 0], sk: 1 },
  // standing up, leaning back on its tail: the giant ground sloth
  standing: { spine: [[3, 37], [10, 35], [17, 31], [22, 25], [26, 18], [30, 11], [34, 7], [38, 5]], hip: 3, sh: 5, ribs: [3, 5, 11], rib: [0.9, 0.45],
    legs: [[[22, 25], [30, 28], [27, 35], [33, 37]]], arms: [[[31, 12], [39, 17], [46, 13]]], skull: [40, 5], sk: 1 },
  swimmer: { spine: [[2, 26], [10, 22], [18, 18], [28, 16], [38, 16], [46, 17], [52, 16]], hip: 2, sh: 5, ribs: [2, 5, 7],
    legs: [[[20, 19], [24, 24], [29, 26]]], arms: [[[44, 19], [48, 24], [53, 27]]], skull: [52, 11], sk: 1 },
};
// which parts light which region (anything not listed lights with the ribs)
const REGIONS = {
  psitta: { skull: ['skull', 'neck'], horn: ['horns'], arm: ['arm'], ribs: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  compy: { skull: ['skull'], neck: ['neck'], hand: ['arm'], ribs: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  edmonto: { skull: ['skull', 'neck'], jaw: ['jaw'], hand: ['arm'], ribs: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  trike: { skull: ['skull', 'neck'], horn: ['horns'], frill: ['frill'], arm: ['arm', 'leg'], ribs: ['ribs', 'back'], tail: ['tail'] },
  trex: { skull: ['skull', 'neck'], tooth: ['teeth'], arm: ['arm'], ribs: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  stego: { skull: ['skull', 'neck'], plate: ['plates'], spike: ['tail', 'spikes'], arm: ['arm'], leg: ['leg'], hip: ['ribs', 'back'] },
  raptor: { skull: ['skull', 'neck'], claw: ['claw'], arm: ['arm'], wish: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  spino: { skull: ['skull', 'neck'], tooth: ['teeth'], sail: ['sail', 'back', 'ribs'], claw: ['arm'], leg: ['leg'], tail: ['tail'] },
  pachy: { skull: ['skull', 'neck'], horn: ['horns'], jaw: ['jaw'], ribs: ['ribs', 'back'], leg: ['leg', 'arm'], tail: ['tail'] },
  allo: { skull: ['skull', 'neck'], tooth: ['teeth'], claw: ['arm'], wish: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  kosmo: { skull: ['skull', 'neck'], horn: ['horns'], frill: ['frill'], arm: ['arm', 'leg'], ribs: ['ribs', 'back'], tail: ['tail'] },
  sloth: { skull: ['skull', 'neck'], claw: ['claw'], arm: ['arm'], ribs: ['ribs', 'back'], leg: ['leg'], tail: ['tail'] },
  titanoboa: { skull: ['skull'], jaw: ['jaw'], neck: ['neck'], ribs: ['ribs'], back: ['back'], tail: ['tail'] },
  mosa: { skull: ['skull', 'neck'], jaw: ['jaw'], teeth: ['teeth'], flipper: ['arm', 'leg'], back: ['ribs', 'back'], tail: ['tail'] },
};
const SCALE = { psitta: 0.8, compy: 0.65, raptor: 0.75, edmonto: 1, trike: 1, trex: 1, stego: 1, spino: 1, pachy: 0.9, mosa: 1, allo: 0.95, kosmo: 0.85, sloth: 1, titanoboa: 1 };

/**
 * Titanoboa, as a museum lays it out: winding back and forth, every back bone its own little bone with
 * a pair of curved ribs, longest in the middle; no ribs right behind the head or on the thin tail.
 * Paints into b and returns where the back of the skull goes.
 */
function snakeBones(b, lit, small) {
  const ON = ['#fffaec', '#ecdcb4', '#c9a97a', '#8d6e63']; const OFF = ['#e6ebf1', '#d3dae3', '#c0cad6', '#aab6c4'];
  // the path, from the tail tip to the head: straight runs joined by round bends, then over to the right
  const f = small ? 0.64 : 1; const raw = []; const at = (x, y) => raw.push([x * f + 1, y * f + (small ? 0 : 1)]);
  const run = (x0, y0, x1, y1) => { const d = Math.hypot(x1 - x0, y1 - y0); for (let q = 0; q < d; q += 0.1) at(x0 + ((x1 - x0) * q) / d, y0 + ((y1 - y0) * q) / d); };
  const bend = (x, y, r, a0, a1) => { const len = Math.abs(a1 - a0) * r; for (let q = 0; q < len; q += 0.1) { const a = a0 + ((a1 - a0) * q) / len; at(x + Math.cos(a) * r, y + Math.sin(a) * r); } };
  const pi = Math.PI;
  run(1, 25, 5, 38); bend(15, 38, 10, pi, 0); run(25, 38, 25, 17); bend(35, 17, 10, pi, pi * 2); run(45, 17, 45, 38); bend(54.5, 38, 9.5, pi, 0); run(64, 38, 64, 25); bend(71, 25, 7, pi, pi * 1.5);
  const step = (small ? 30 : 40); const pts = raw.filter((p, i) => i % step === 0);
  const n = pts.length; const set = (x, y, c, on) => b.set(Math.round(x), Math.round(y), c, on ? 'on' : 'off');
  const dir = (i) => { const [ax, ay] = pts[Math.max(0, i - 1)]; const [bx, by] = pts[Math.min(n - 1, i + 1)]; const d = Math.hypot(bx - ax, by - ay) || 1; return [(bx - ax) / d, (by - ay) / d]; };
  for (let i = 0; i < n; i += 1) { // ribs first, under the back bones
    const u = i / n; if (u < 0.17 || u > 0.93) continue;
    const on = lit.has('ribs'); const c = on ? ON : OFF; const len = (small ? 3.2 : 6) * Math.sin(((u - 0.12) / 0.86) * Math.PI) ** 0.45; const [dx, dy] = dir(i);
    for (const s of [-1, 1]) for (let q = 1; q <= len; q += 0.5) { const back = (q / len) ** 2 * (small ? 0.8 : 1.8); set(pts[i][0] - dy * s * q - dx * back, pts[i][1] + dx * s * q - dy * back, q > len - 1 ? c[2] : s * dx < 0 || (dx < 0.2 && s * dy > 0) ? c[0] : c[1], on); }
  }
  for (let i = 0; i < n; i += 1) {
    const u = i / n; const on = lit.has(u < 0.17 ? 'tail' : u > 0.93 ? 'neck' : 'back'); const c = on ? ON : OFF; const [x, y] = pts[i];
    // one back bone: a little block, a dark joint before the next one
    const [dx, dy] = dir(i); const big = !small && u > 0.1;
    for (let q = -(small ? 1 : 1.5); q <= (small ? 0.5 : 1); q += 0.5) for (let e = big ? -1 : 0; e <= (u < 0.05 ? 0 : 1); e += 0.5) set(x + dx * q - dy * e, y + dy * q + dx * e, e < 0.5 ? c[0] : c[1], on);
    if (i < n - 1) for (let e = big ? -1 : 0; e <= (u < 0.05 ? 0 : 1); e += 0.5) set(x + dx * step * 0.05 - dy * e, y + dy * step * 0.05 + dx * e, e > 0.5 ? c[3] : c[2], on);
  }
  return pts[n - 1];
}

/** A skeleton picture (96 x 56): bones = the kid's bones ({ key: ... }); all: draw it complete. */
export function skeletonPic(dinoId, bones = {}, all = false, small = false) {
  const dino = DINO_POSE[dinoId];
  const P = POSES[dino.pose]; const k = (SCALE[dinoId] || 1) * (small ? 0.8 : 1.3);
  const lit = new Set();
  for (const [part, regs] of Object.entries(REGIONS[dinoId])) if (all || bones[`${dinoId}-${part}`]) regs.forEach((r) => lit.add(r));
  const Wc = small ? 60 : 96; const Hc = small ? 36 : 56;
  const b = new Buf(Wc, Hc, 0);
  const ox = Math.round((Wc - 66 * k) / 2); const oy = Math.round(Hc - 3 - 38 * k);
  const T = ([a, c]) => [ox + a * k, oy + c * k];
  const ON = ['#f4ead0', '#d9c49a']; const OFF = ['#dfe5ec', '#c8d0da']; const FAR = ['#c9a97a', '#b0905e'];
  // a bone: a line of the given thickness, light on its top side
  const bone = (A, B, on, th = 2, far = false) => {
    const [x0, y0] = T(A); const [x1, y1] = T(B);
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    const col = on ? (far ? FAR : ON) : OFF;
    for (let i = 0; i <= n; i += 1) {
      const px = Math.round(x0 + ((x1 - x0) * i) / n); const py = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let t = 0; t < th; t += 1) b.set(px, py + t, t === 0 ? col[0] : col[1], on ? 'on' : 'off');
    }
  };
  const knob = (A, on) => { const [px, py] = T(A); b.rect(Math.round(px) - 1, Math.round(py) - 1, 3, 3, on ? ON[0] : OFF[0], on ? 'on' : 'off'); };
  const winds = P === POSES.snake ? snakeBones(b, lit, small) : null;
  const S = P.spine;
  const region = (i) => (i < P.hip ? 'tail' : i >= P.sh ? 'neck' : 'back');
  const th = small ? 1 : 2;
  // the sail and the plates stand behind
  if (dinoId === 'spino') {
    const on = lit.has('sail'); const a0 = S[P.hip - 1][0]; const a1 = S[P.sh][0]; const tops = [];
    for (let q = 0; q < 10; q += 1) {
      const a = a0 + ((a1 - a0) * q) / 9; const c = 17; const hh = 4 + 10 * Math.sin((Math.PI * (q + 0.5)) / 10);
      const [px0, py0] = T([a, c]); const [, pyT] = T([a, c - hh]);
      for (let py = Math.round(pyT); py < py0; py += 1) for (let w = 0; w < ((a1 - a0) / 9) * k; w += 1) b.set(Math.round(px0 + w), py, on ? '#e8dcc0' : '#edf1f5', 'fill');
      tops.push([a, c - hh]);
      bone([a, c], [a, c - hh], on, 1);
    }
    for (let q = 0; q < tops.length - 1; q += 1) bone(tops[q], tops[q + 1], on, 1);
  }
  if (dinoId === 'stego') for (let i = 1; i < S.length - 2; i += 1) {
    const [a, c] = S[i]; const on = lit.has('plates'); const hh = 7 - Math.abs(i - 3) * 1.2;
    for (let q = 0; q < hh * k; q += 1) { const w = Math.round(((hh * k - q) / 2.6)); for (let x = -w; x <= w; x += 1) { const [px, py] = T([a, c - 1.5]); b.set(Math.round(px + x), Math.round(py - q), on ? (x < 0 ? ON[1] : ON[0]) : OFF[x < 0 ? 1 : 0], on ? 'on' : 'off'); } }
  }
  // the backbone, with a knob for each vertebra group
  for (let i = 0; i < S.length - 1; i += 1) bone(S[i], S[i + 1], lit.has(region(i)), th);
  for (let i = 1; i < S.length - 1; i += 1) { const [px, py] = T(S[i]); b.set(Math.round(px), Math.round(py) - 1, lit.has(region(Math.min(i, S.length - 2))) ? ON[0] : OFF[0], lit.has(region(Math.min(i, S.length - 2))) ? 'on' : 'off'); }
  if (dinoId === 'stego') { const [a, c] = S[1]; for (const [dx, dy] of [[-4, -5], [-1, -6], [1, -6], [4, -5]]) bone([a + (dx > 0 ? 1 : -1), c], [a + dx, c + dy], lit.has('spikes'), 1); }
  // ribs hanging from the back
  const [r0, r1, rl] = P.ribs || [0, 0, 0];
  for (let i = r0; i < r1; i += 1) for (const f of [0, 0.34, 0.67]) {
    const a = S[i][0] + (S[i + 1][0] - S[i][0]) * f; const c = S[i][1] + (S[i + 1][1] - S[i][1]) * f;
    const mid = (r0 + r1) / 2; const len = rl * (1 - (Math.abs(i + f - mid) / ((r1 - r0) / 2 + 1)) ** 2);
    if (P.rib) bone([a, c], [a + P.rib[0] * len, c + P.rib[1] * len], lit.has('ribs'), 1);
    else bone([a, c + 1], [a - 1.2, c + 1 + len], lit.has('ribs'), 1);
  }
  // legs (the far one a step behind), and arms
  const paddle = (A, dx, on, far) => {
    // a paddle fin: an 8 x 4 lozenge sloping back from the shoulder or hip
    const [a, c] = A;
    for (let q = 0; q < 8; q += 1) { const w = q < 4 ? q * 0.5 + 0.5 : (8 - q) * 0.5; bone([a + dx - q * 0.6, c + 1 + q * 0.7 - w], [a + dx - q * 0.6, c + 1 + q * 0.7 + w], on, 1, far); }
  };
  if (dinoId === 'mosa') {
    for (const far of [true, false]) { paddle(P.legs[0][0], far ? -2 : 0, lit.has('leg'), far); paddle(P.arms[0][0], far ? -2 : 0, lit.has('arm'), far); }
    // the tail kinks down into a fluke
    bone(S[0], [S[0][0] - 3, S[0][1] - 4], lit.has('tail'), 1); bone(S[0], [S[0][0] - 3, S[0][1] + 3], lit.has('tail'), 1);
  } else if (!winds) {
    for (const L of P.legs) for (const back of [true, false]) {
      const on = lit.has('leg'); const dx = back ? -3 : 0;
      for (let i = 0; i < L.length - 1; i += 1) bone([L[i][0] + dx, L[i][1]], [L[i + 1][0] + dx, L[i + 1][1]], on, i < 2 ? th : 1, back);
      knob([L[0][0] + dx, L[0][1]], on);
      if (dinoId === 'raptor' && !back) { const t = L[L.length - 2]; bone([t[0] + 0.5, t[1] + 1], [t[0] + 2.5, t[1] - 1.5], lit.has('claw'), 1); }
    }
    for (const A of P.arms) {
      const walks = A[A.length - 1][1] >= 36; // a four-legged walker: draw the far front leg too
      for (const back of walks ? [true, false] : [false]) for (let i = 0; i < A.length - 1; i += 1) bone([A[i][0] - (back ? 3 : 0), A[i][1]], [A[i + 1][0] - (back ? 3 : 0), A[i + 1][1]], lit.has('arm'), walks && i === 0 ? th : 1, back);
    }
  }
  if (dinoId === 'sloth') { // heavy bones: a second line along the thighs and the tail, and three long claws on each hand
    bone([22.4, 26.4], [30, 29.4], lit.has('leg'), th); bone([4, 38], [12, 36], lit.has('tail'), 1);
    const [hx, hy] = P.arms[0][2]; bone([31, 13], [36, 19], lit.has('arm'), 1, true); bone([36, 19], [43, 18], lit.has('arm'), 1, true);
    for (const [dx, dy] of [[-0.5, 0], [1.5, 0.6], [3.4, 1.6]]) { bone([hx + dx, hy + dy], [hx + dx + 3, hy + dy + 1], lit.has('claw'), 1); bone([hx + dx + 3, hy + dy + 1], [hx + dx + 3.8, hy + dy + 5], lit.has('claw'), 1); }
  }
  // horns and frills on the head
  const H0 = P.skull;
  if (dinoId === 'trike' || dinoId === 'pachy' || dinoId === 'kosmo') {
    const fon = lit.has(dinoId === 'pachy' ? 'horns' : 'frill');
    for (let q = 0; q < 9; q += 1) { const [px, py] = T([H0[0] - 3 + q * 0.25, H0[1] - 6 + q * 1.1]); b.rect(Math.round(px) - 2, Math.round(py), 3, 1, fon ? ON[q % 3 ? 0 : 1] : OFF[0], fon ? 'on' : 'off'); }
    if (dinoId === 'kosmo') for (let q = 0; q < 4; q += 1) bone([H0[0] - 6 + q * 1.8, H0[1] - 7.5], [H0[0] - 4.8 + q * 1.8, H0[1] - 5.6], fon, 1); // the little horns folded over it, like bangs
    if (dinoId === 'pachy') for (let q = 0; q < 3; q += 1) bone([H0[0] - 4 + q * 1.5, H0[1] - 6], [H0[0] - 6 + q * 1.5, H0[1] - 10], lit.has('horns'), 1);
  }
  b.outline((tag) => (String(tag).startsWith('on') ? INK : String(tag).startsWith('off') ? '#9aa7b8' : null));
  const c = canvas(Wc, Hc); const x = c.getContext('2d');
  b.each((px, py) => { const col = b.get(px, py); if (col) { x.fillStyle = col; x.fillRect(px, py, 1, 1); } });
  // the skull, from its find picture (a dark silhouette when missing), and its brow horns
  const sk = findPic(`${dinoId}-skull`);
  const [sx, sy] = winds ? [winds[0] + (small ? 5 : 3), winds[1] + 1] : T(H0);
  const sc = (dinoId === 'stego' ? 0.7 : 1) * (small ? 0.6 : 1);
  const s2 = canvas(Math.round(sk.width * sc), Math.round(sk.height * sc)); const sx2 = s2.getContext('2d');
  sx2.imageSmoothingEnabled = false; sx2.drawImage(sk, 0, 0, s2.width, s2.height);
  const hinge = winds ? Math.round(s2.height * 0.6) * s2.width * 4 : Infinity; // (a snake's jaw hangs loose under its skull: found or missing on its own)
  if (!lit.has('skull') || (winds && !lit.has('jaw'))) {
    const im = sx2.getImageData(0, 0, s2.width, s2.height); const D = im.data;
    for (let i = 0; i < D.length; i += 4) if (D[i + 3] && !lit.has(i < hinge ? 'skull' : 'jaw')) { const dark = D[i] + D[i + 1] + D[i + 2] < 200; D[i] = dark ? 0x9a : 0xdf; D[i + 1] = dark ? 0xa7 : 0xe5; D[i + 2] = dark ? 0xb8 : 0xec; }
    sx2.putImageData(im, 0, 0);
  }
  x.drawImage(s2, Math.round(sx - 4), Math.round(sy - s2.height / 2 + (dinoId === 'stego' ? 2 : 0)));
  if (REGIONS[dinoId].jaw && !lit.has('jaw') && !winds) { x.fillStyle = '#9aa7b8'; x.fillRect(Math.round(sx - 1), Math.round(sy + sk.height / 2 - 2), Math.round(sk.width * 0.8), 2); }
  if ((REGIONS[dinoId].tooth || REGIONS[dinoId].teeth) && !lit.has('teeth')) { x.fillStyle = '#9aa7b8'; for (let q = 1; q < sk.width - 3; q += 2) x.fillRect(Math.round(sx - 2 + q), Math.round(sy + sk.height / 2 - 3), 1, 1); }
  return c;
}
let DINO_POSE = {};
export function setDinoPoses(dinos) { DINO_POSE = Object.fromEntries(dinos.map((d) => [d.id, d])); }

/** The house displays: 'stand' with a finished skeleton (id), or 'pedestal' with a treasure (key).
 * Drawn like the room's furniture: 3/4 view, warm brown outlines, a lit top face. */
export function displayPic(kind, id) {
  const OL = '#5c3a1e';
  if (kind === 'stand') {
    const c = canvas(96, 70); const x = c.getContext('2d');
    const X = 8; const Wb = 80;
    x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(X + 1, 67, Wb, 2); // floor shadow
    x.fillStyle = OL; x.fillRect(X - 1, 54, Wb + 2, 13); x.fillRect(X + 2, 66, 6, 3); x.fillRect(X + Wb - 8, 66, 6, 3);
    x.fillStyle = '#c68f53'; x.fillRect(X, 55, Wb, 4); // top face
    x.fillStyle = '#d9a46a'; x.fillRect(X, 55, Wb, 1);
    x.fillStyle = '#8b5a2b'; x.fillRect(X, 59, Wb, 7); // front face
    x.fillStyle = '#a8703a'; x.fillRect(X, 59, Wb, 1);
    x.fillStyle = '#7a4a26'; x.fillRect(X + 3, 67, 4, 1); x.fillRect(X + Wb - 7, 67, 4, 1); // feet
    x.fillStyle = OL; x.fillRect(X + 31, 60, 18, 6); x.fillStyle = '#e0b23a'; x.fillRect(X + 32, 61, 16, 4); x.fillStyle = '#fff3bf'; x.fillRect(X + 32, 61, 5, 1);
    if (!id) return c;
    // brass posts with a little Y cradle
    for (const px of [36, 58]) {
      x.fillStyle = OL; x.fillRect(px - 1, 33, 4, 23);
      x.fillStyle = '#b8860b'; x.fillRect(px, 34, 2, 22); x.fillStyle = '#e0b23a'; x.fillRect(px, 34, 1, 22);
      x.fillStyle = '#e0b23a'; x.fillRect(px - 2, 32, 2, 2); x.fillRect(px + 2, 32, 2, 2);
    }
    x.drawImage(skeletonPic(id, {}, true), 0, 2);
    return c;
  }
  if (kind === 'stand-room') {
    // the stand in the buddy's room: the same wood and brass, sized for the room's furniture
    const c = canvas(60, 46); const x = c.getContext('2d');
    const X = 4; const Wb = 52;
    x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(X + 1, 44, Wb, 2);
    x.fillStyle = OL; x.fillRect(X - 1, 34, Wb + 2, 10); x.fillRect(X + 2, 43, 4, 3); x.fillRect(X + Wb - 6, 43, 4, 3);
    x.fillStyle = '#c68f53'; x.fillRect(X, 35, Wb, 3); x.fillStyle = '#d9a46a'; x.fillRect(X, 35, Wb, 1);
    x.fillStyle = '#8b5a2b'; x.fillRect(X, 38, Wb, 5); x.fillStyle = '#a8703a'; x.fillRect(X, 38, Wb, 1);
    x.fillStyle = OL; x.fillRect(X + 19, 39, 14, 4); x.fillStyle = '#e0b23a'; x.fillRect(X + 20, 40, 12, 2);
    if (!id) return c;
    for (const px of [24, 37]) { x.fillStyle = OL; x.fillRect(px - 1, 22, 3, 14); x.fillStyle = '#e0b23a'; x.fillRect(px, 23, 1, 13); }
    x.drawImage(skeletonPic(id, {}, true, true), 0, 2);
    return c;
  }
  const c = canvas(24, 40); const x = c.getContext('2d');
  // a wood plinth like the bookshelf, a velvet cushion, a full glass dome
  x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(4, 38, 18, 2);
  x.fillStyle = OL; x.fillRect(3, 21, 18, 18);
  x.fillStyle = '#c68f53'; x.fillRect(4, 22, 16, 2); // cap
  x.fillStyle = '#8b5a2b'; x.fillRect(5, 24, 14, 12); x.fillStyle = '#a8703a'; x.fillRect(5, 24, 2, 12); x.fillStyle = '#7a4a26'; x.fillRect(16, 24, 3, 12);
  x.fillStyle = OL; x.fillRect(5, 29, 14, 1);
  x.fillStyle = '#a8703a'; x.fillRect(4, 36, 16, 2); // base
  x.fillStyle = '#c92a2a'; x.fillRect(7, 19, 10, 3); x.fillStyle = '#e03131'; x.fillRect(8, 19, 8, 1);
  if (id) { const p = findPic(id); const s = Math.min(1, 12 / Math.max(p.width, p.height)); x.imageSmoothingEnabled = false; x.drawImage(p, Math.round(12 - (p.width * s) / 2), Math.round(19 - p.height * s), p.width * s, p.height * s); }
  // the dome: 16 wide, 14 tall, faint glass, a base ring and one highlight
  x.fillStyle = 'rgba(207,232,245,0.22)';
  for (let yy = 0; yy < 14; yy += 1) { const w = Math.round(8 * Math.sqrt(1 - ((13 - yy) / 14) ** 2)); x.fillRect(12 - w, 7 + yy, w * 2, 1); }
  x.fillStyle = '#cfe8f5';
  for (let a = 0; a <= Math.PI; a += 0.04) x.fillRect(Math.round(12 + Math.cos(a) * 7.5 - 0.5), Math.round(21 - Math.sin(a) * 13.5), 1, 1);
  x.fillStyle = '#ffffff'; x.fillRect(7, 11, 1, 5);
  x.fillStyle = '#868e96'; x.fillRect(3, 20, 18, 2);
  return c;
}

setDinoPoses(DINOS);
