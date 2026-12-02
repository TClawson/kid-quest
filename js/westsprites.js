// The Wild West's moving things, drawn as sprites (westlife.js moves them): the steam train
// (side views for the top and bottom runs, top views for the sides), the bison of the geyser in
// its moods, the old prospector, the runaway mine cart, bats, vultures, tumbleweeds.
// Each sprite comes back as a little canvas; the facing ones are drawn facing east (mirror for west).

import { mix, inEll, pixelBuffer, h2 } from './pixelkit.js';
import { WW, westSprite as spr, horseF } from './westart.js';

const WD = WW.wood; const ST = WW.steel; const INK = WW.ink;
const BOILER = ['#1e1c28', '#2e2c3c', '#44425a', '#62607a', '#8a88a2'];
const CAB = ['#5c1e2a', '#8a2a32', '#b83c3c', '#dc5a48', '#f08a6a'];
const BRASS = ['#7a4a14', '#b07a20', '#e0aa30', '#f8d860', '#fff4b0'];

/** Paints into a fresh w x h canvas. */
function sheet(w, h, paint) {
  const out = pixelBuffer(w, h);
  paint(out.px);
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return out;
  c.width = w; c.height = h;
  out.put(c.getContext('2d'));
  return c;
}

function wheel(b, cx, cy, r, c = CAB) {
  for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) {
    const d = Math.hypot(x, y);
    if (d > r + 0.3) continue;
    let col = d > r - 1 ? c[1] : d < 1.2 ? BRASS[3] : c[2];
    if (d < r - 1 && (Math.abs(x) < 0.6 || Math.abs(y) < 0.6 || Math.abs(Math.abs(x) - Math.abs(y)) < 0.6)) col = c[3];
    b.set(cx + x, cy + y, col, 'red');
  }
}

/** The locomotive, side view, facing east: black boiler with brass bands, red cab, big drivers, a funnel stack, a cowcatcher. */
export function locoSide(puff = 0) {
  return sheet(40, 30, (px) => spr(px, 4, 4, 32, 22, (b) => {
    // cab (west end)
    for (let y = 2; y < 15; y += 1) for (let x = 0; x < 10; x += 1) b.set(x, y, y === 2 ? CAB[4] : x === 0 ? CAB[3] : x === 9 ? CAB[1] : CAB[2], 'red');
    for (let x = -1; x < 11; x += 1) { b.set(x, 0, BOILER[3], 'dark'); b.set(x, 1, BOILER[2], 'dark'); }
    b.rect(2, 4, 6, 5, '#f8d880', 'gold'); b.rect(4, 4, 1, 5, CAB[1], 'red');
    // boiler
    for (let y = 6; y < 14; y += 1) for (let x = 10; x < 28; x += 1) { const k = y - 6; b.set(x, y, k < 2 ? BOILER[4] : k < 4 ? BOILER[3] : k < 6 ? BOILER[2] : BOILER[1], 'dark'); }
    for (const x of [14, 20, 25]) for (let y = 6; y < 14; y += 1) b.set(x, y, y < 9 ? BRASS[3] : BRASS[2], 'gold');
    // smokebox front, headlamp, stack, steam dome, bell
    for (let y = 5; y < 15; y += 1) { b.set(28, y, BOILER[2], 'dark'); b.set(29, y, BOILER[1], 'dark'); }
    b.rect(26, 2, 4, 4, BRASS[2], 'gold'); b.rect(27, 3, 2, 2, '#fff8c0', 'gold');
    for (let y = -4; y < 6; y += 1) { const w = y < -1 ? 3 : 1.5; for (let x = -w; x <= w; x += 1) b.set(Math.round(22 + x), y, y < -2 ? BOILER[3] : BOILER[2], 'dark'); }
    b.rect(16, 3, 4, 3, BRASS[2], 'gold'); b.rect(16, 3, 4, 1, BRASS[4], 'gold');
    b.rect(12, 4, 2, 2, BRASS[3], 'gold');
    // frame, cowcatcher, wheels, rods
    b.rect(0, 15, 30, 2, BOILER[0], 'dark');
    for (let k = 0; k < 5; k += 1) for (let x = 0; x <= k; x += 1) b.set(29 + x, 13 + k, k % 2 ? CAB[1] : CAB[3], 'red');
    wheel(b, 6, 17, 4); wheel(b, 15, 17, 4); wheel(b, 24, 19, 2);
    const rod = Math.round(Math.sin(puff * 6.28) * 1.5);
    b.rect(5, 17 + rod, 12, 1, ST[4], 'steel');
    // the cylinder
    b.rect(22, 14, 6, 3, BOILER[3], 'dark');
  }));
}
export function tenderSide() {
  return sheet(22, 22, (px) => spr(px, 4, 4, 14, 14, (b) => {
    for (let y = 3; y < 10; y += 1) for (let x = 0; x < 14; x += 1) b.set(x, y, y === 3 ? BOILER[4] : x === 0 ? BOILER[3] : BOILER[2], 'dark');
    for (let x = 1; x < 13; x += 1) for (let y = 0; y < 3; y += 1) if (h2(x, y, 3) < 0.8 - y * 0.2) b.set(x, y + 1, h2(x, y, 4) < 0.5 ? '#3a3a44' : '#1a1820', 'dark'); // coal
    b.rect(0, 6, 14, 1, BRASS[2], 'gold');
    b.rect(0, 10, 14, 1, BOILER[0], 'dark');
    wheel(b, 3, 12, 2); wheel(b, 10, 12, 2);
  }));
}
/** The open car where the buddy rides. */
export function gondolaSide() {
  return sheet(30, 20, (px) => spr(px, 4, 4, 22, 12, (b) => {
    for (let y = 2; y < 9; y += 1) for (let x = 0; x < 22; x += 1) b.set(x, y, y === 2 ? WD[6] : (x % 5 === 0 ? WD[2] : WD[4]), 'wood');
    b.rect(0, 9, 22, 1, BOILER[0], 'dark');
    wheel(b, 4, 10, 2); wheel(b, 17, 10, 2);
  }));
}
export function coachSide() {
  return sheet(34, 24, (px) => spr(px, 4, 4, 26, 16, (b) => {
    for (let x = -1; x < 27; x += 1) { b.set(x, 0, CAB[1], 'red'); b.set(x, 1, CAB[2], 'red'); }
    for (let y = 2; y < 11; y += 1) for (let x = 0; x < 26; x += 1) b.set(x, y, y === 2 ? '#f6d880' : y > 8 ? '#a07028' : '#e0b048', 'wood');
    for (let x = 3; x < 24; x += 5) b.rect(x, 4, 3, 3, '#7ab8d8', 'glass');
    b.rect(0, 11, 26, 1, BOILER[0], 'dark');
    wheel(b, 4, 13, 2); wheel(b, 21, 13, 2);
  }));
}
export function cabooseSide() {
  return sheet(28, 28, (px) => spr(px, 4, 4, 20, 20, (b) => {
    b.rect(6, 0, 8, 1, CAB[1], 'red'); b.rect(7, 1, 6, 4, CAB[2], 'red'); b.rect(8, 2, 4, 2, '#f8d880', 'gold');
    for (let x = -1; x < 21; x += 1) b.set(x, 5, CAB[1], 'red');
    for (let y = 6; y < 15; y += 1) for (let x = 0; x < 20; x += 1) b.set(x, y, x === 0 ? CAB[4] : x === 19 ? CAB[1] : CAB[3], 'red');
    b.rect(4, 8, 3, 3, '#f8d880', 'gold'); b.rect(13, 8, 3, 3, '#f8d880', 'gold');
    b.rect(0, 15, 20, 1, BOILER[0], 'dark');
    wheel(b, 4, 17, 2); wheel(b, 15, 17, 2);
  }));
}
/**
 * The cars on the north-south runs, in the village's 3/4 view: the roof foreshortened, and the
 * south face of each car (the loco's boiler front going south, its cab's back going north).
 */
export function carEnd(kind, dir = 's') {
  const L = { loco: 22, tender: 10, gondola: 14, coach: 18, caboose: 14 }[kind];
  const F = 12; // the south face's height
  return sheet(24, L + F + 14, (px) => spr(px, 4, 8, 16, L + F, (b) => {
    const top = (x, y, c) => b.set(x, y, c, 'dark');
    for (let y = 0; y < L; y += 1) for (let x = 0; x < 16; x += 1) {
      let c;
      if (kind === 'loco') {
        const cabFirst = dir === 'n'; const cab = cabFirst ? y >= L - 8 : y < 8;
        if (cab) c = x < 1 || x > 14 ? CAB[1] : y % 3 === 0 ? CAB[4] : CAB[3];
        else { if (x < 2 || x > 13) continue; const d = Math.abs(x - 7.5); c = d < 1.5 ? BOILER[4] : d < 3.5 ? BOILER[3] : d < 5 ? BOILER[2] : BOILER[1]; if ((y + 2) % 6 === 0) c = BRASS[2]; }
      } else if (kind === 'tender') c = x < 1 || x > 14 ? BOILER[2] : h2(x, y, 5) < 0.5 ? '#2a2a34' : '#14121a';
      else if (kind === 'gondola') c = x < 1 || x > 14 || y < 1 ? WD[5] : y < 3 ? WD[1] : WD[3];
      else if (kind === 'coach') c = x < 1 || x > 14 ? CAB[1] : x === 7 || x === 8 ? CAB[3] : CAB[2];
      else c = x < 1 || x > 14 ? CAB[1] : CAB[2];
      top(x, y, c);
    }
    if (kind === 'loco') {
      // the stack and the dome stick up out of the boiler
      const sy = dir === 'n' ? 2 : L - 6;
      for (let y = -3; y < 3; y += 1) for (let x = 5; x < 11; x += 1) if (inEll(x, y + sy, 8, sy + 0.5, 3.2, 2.6)) top(x, y + sy, y < 0 ? '#0e0c14' : BOILER[3]);
      b.rect(6, dir === 'n' ? 9 : L - 12, 4, 3, BRASS[3], 'gold');
    }
    if (kind === 'caboose') { b.rect(4, 2, 8, 6, CAB[4], 'red'); b.rect(5, 3, 6, 4, '#f8d880', 'gold'); }
    // the south face
    for (let y = L; y < L + F; y += 1) for (let x = 0; x < 16; x += 1) {
      let c;
      if (kind === 'loco' && dir === 's') {
        const d = Math.hypot(x - 7.5, y - (L + 5)); if (d > 6.6 && y < L + 9) continue;
        c = d < 1.6 ? '#fff8c0' : d < 2.6 ? BRASS[3] : d < 5.4 ? BOILER[2] : d < 6.6 ? BRASS[2] : null;
        if (y >= L + 9) { if (Math.abs(x - 7.5) > (y - L - 8) * 2.5 + 1) continue; c = (x + y) % 2 ? CAB[3] : CAB[1]; }
        if (!c) continue;
      } else if (kind === 'loco') c = (x > 4 && x < 11 && y > L + 2 && y < L + 7) ? '#f8d880' : y > L + 9 ? BOILER[0] : CAB[2];
      else if (kind === 'tender') c = y > L + 9 ? BOILER[0] : BOILER[2];
      else if (kind === 'gondola') c = y > L + 9 ? BOILER[0] : x % 5 === 0 ? WD[2] : WD[4];
      else if (kind === 'coach') c = y > L + 9 ? BOILER[0] : (x > 5 && x < 10 && y > L + 1) ? '#7a4a30' : '#e0b048';
      else c = y > L + 9 ? BOILER[0] : (x > 5 && x < 10 && y > L + 2 && y < L + 7) ? '#f8d880' : CAB[3];
      top(x, y, c);
    }
  }));
}

/** Top views for the north-south runs: a car seen from above, its front to the south. */
export function carTop(kind) {
  const L = { loco: 30, tender: 14, gondola: 22, coach: 26, caboose: 20 }[kind];
  return sheet(22, L + 8, (px) => spr(px, 4, 4, 14, L, (b) => {
    for (let y = 0; y < L; y += 1) for (let x = 0; x < 14; x += 1) {
      let c;
      if (kind === 'loco') {
        if (y < 10) c = x < 2 || x > 11 ? CAB[1] : CAB[3]; // cab roof
        else { const d = Math.abs(x - 6.5); c = d < 2 ? BOILER[4] : d < 4 ? BOILER[3] : d < 5.5 ? BOILER[2] : BOILER[1]; if (x < 1 || x > 12) continue; }
      } else if (kind === 'tender') c = x < 1 || x > 12 || y < 1 ? BOILER[2] : h2(x, y, 5) < 0.5 ? '#2a2a34' : '#14121a';
      else if (kind === 'gondola') c = x < 1 || x > 12 || y < 1 || y > L - 2 ? WD[5] : WD[2];
      else c = x < 2 || x > 11 ? CAB[1] : CAB[2];
      b.set(x, y, c, 'dark');
    }
    if (kind === 'loco') {
      for (const yy of [14, 21]) for (let x = 1; x < 13; x += 1) b.set(x, yy, BRASS[2], 'gold');
      for (let y = 22; y < 27; y += 1) for (let x = 4; x < 10; x += 1) if (inEll(x, y, 7, 24.5, 3, 2.5)) b.set(x, y, y < 24 ? '#3a3848' : '#0e0c14', 'dark');
      b.rect(5, L - 2, 4, 2, '#fff8c0', 'gold');
      b.rect(5, 15, 4, 3, BRASS[3], 'gold');
    }
    if (kind === 'caboose') { b.rect(4, 6, 6, 8, CAB[4], 'red'); b.rect(5, 7, 4, 6, '#f8d880', 'gold'); }
    if (kind === 'coach') for (let y = 2; y < L - 2; y += 4) b.rect(6, y, 2, 2, CAB[4], 'red');
  }));
}

// ---------- the bison of the geyser ----------

/**
 * A bison, facing east. mood: 'graze' (head down), 'shock' (stiff, eyes wide, fur on end),
 * 'fly' (legs splayed, eyes wide), 'run' (frame 0 or 1).
 */
export function bisonSprite(mood = 'graze', frame = 0) {
  return sheet(38, 34, (px) => spr(px, 5, 9, 28, 20, (b) => {
    const s = (x, y, c, t = 'horse') => b.set(x, y, c, t);
    const fur = ['#2a1a1a', '#3e2822', '#5a3a2a', '#7a5236', '#a4744a'];
    const puff = mood === 'shock' || mood === 'fly';
    // body
    for (let y = 4; y < 13; y += 1) for (let x = 2; x < 19; x += 1) if (inEll(x, y, 10, 8.5, 8.5 + (puff ? 0.8 : 0), 4.8 + (puff ? 0.6 : 0))) s(x, y, y < 6 ? fur[3] : y > 11 ? fur[1] : fur[2]);
    // the hump and shaggy front
    for (let y = 0; y < 13; y += 1) for (let x = 12; x < 24; x += 1) if (inEll(x, y, 17.5, 7, 5.5, 6.5)) s(x, y, y < 3 ? fur[4] : y < 6 ? fur[3] : fur[1]);
    if (puff) for (let x = 2; x < 23; x += 2) { const top = x < 12 ? 4 : 1; for (let k = 1; k <= 3; k += 1) s(x + (k === 3 ? (x < 12 ? -1 : 1) : 0), top - k, k === 1 ? fur[3] : fur[4]); } // fur standing on end
    // head: low when grazing, up when shocked
    const hy = mood === 'graze' ? 12 : 7; const hx = 23;
    for (let y = -3; y <= 3; y += 1) for (let x = -3; x <= 3; x += 1) if (inEll(hx + x, hy + y, hx + 0.5, hy + 0.5, 3.4, 3.6)) s(hx + x, hy + y, y < -1 ? fur[2] : fur[1]);
    s(hx + 3, hy + 2, '#1a1010'); s(hx + 4, hy + 1, fur[0]);
    // horns
    s(hx - 1, hy - 4, '#f0e6d4', 'bone'); s(hx, hy - 4, '#f0e6d4', 'bone'); s(hx - 2, hy - 3, '#e0d4c0', 'bone');
    // the eye: a calm dot, or a big round shocked eye
    if (puff) { for (let y = -2; y <= 1; y += 1) for (let x = -1; x <= 2; x += 1) s(hx + 1 + x, hy - 1 + y, '#ffffff', 'white'); s(hx + 2, hy - 1, '#1a1010', 'dark'); s(hx + 2, hy - 2, '#1a1010', 'dark'); s(hx + 3, hy - 2, '#ffffff', 'white'); }
    else s(hx + 1, hy - 1, '#f0e0c0', 'bone');
    // beard
    for (let y = 0; y < 3; y += 1) s(hx, hy + 3 + y, fur[1]);
    // legs
    const legs = (pos) => pos.forEach(([x, dx]) => { for (let y = 12; y < 18; y += 1) s(x + Math.round(((y - 12) / 6) * dx), y, y > 16 ? '#1a1010' : fur[1]); });
    if (mood === 'fly') legs([[5, -3], [8, -1], [15, 2], [18, 4]]);
    else if (mood === 'run') legs(frame ? [[5, 2], [8, -2], [15, 2], [18, -2]] : [[5, -2], [8, 2], [15, -2], [18, 2]]);
    else if (mood === 'shock') legs([[4, -2], [8, 0], [15, 0], [19, 2]]);
    else legs([[5, 0], [8, 0], [15, 0], [18, 0]]);
    // the tail: up like a flag when shocked or running
    if (mood === 'graze') { s(1, 6, fur[1]); s(1, 7, fur[1]); s(0, 8, fur[0]); }
    else { s(1, 4, fur[1]); s(0, 3, fur[1]); s(0, 2, fur[0]); s(-1, 1, fur[0]); }
  }));
}

/** The bison tumbling through the air: the fly pose turned a quarter at a time (crisp pixels). */
export function bisonTumble(q) {
  const src = bisonSprite('fly');
  const c = document.createElement('canvas'); c.width = src.height; c.height = src.width;
  if (q % 2 === 0) { c.width = src.width; c.height = src.height; }
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.translate(c.width / 2, c.height / 2); g.rotate((q * Math.PI) / 2); g.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

// ---------- the mine ----------

/** The old prospector: big white beard, floppy hat, red shirt, a pickaxe up. frame 0/1 runs. */
export function prospector(frame = 0) {
  return sheet(26, 30, (px) => spr(px, 4, 4, 18, 22, (b) => {
    const s = (x, y, c, t = 'cloth') => b.set(x, y, c, t);
    // hat
    for (let x = 3; x < 14; x += 1) s(x, 4, '#6a4a3a', 'wood'); for (let y = 1; y < 4; y += 1) for (let x = 5; x < 12; x += 1) s(x, y, y === 1 ? '#9a7458' : '#7a5a44', 'wood');
    // face, eyes angry, nose
    for (let y = 5; y < 9; y += 1) for (let x = 6; x < 12; x += 1) s(x, y, '#f0b890', 'bone');
    s(7, 6, '#1a1010', 'dark'); s(10, 6, '#1a1010', 'dark'); s(6, 5, '#ffffff', 'white'); s(11, 5, '#ffffff', 'white'); s(8, 7, '#d88870', 'bone');
    // beard
    for (let y = 8; y < 13; y += 1) for (let x = 5; x < 13; x += 1) if (inEll(x, y, 9, 9, 4.4, 4.5)) s(x, y, y < 10 ? '#f4f0e8' : '#d8d4cc', 'white');
    // shirt, suspenders, trousers
    for (let y = 12; y < 17; y += 1) for (let x = 5; x < 13; x += 1) s(x, y, x === 7 || x === 10 ? '#3a2a2a' : '#c84a3a', 'red');
    for (let y = 17; y < 20; y += 1) for (let x = 5; x < 13; x += 1) s(x, y, '#4a5a7a', 'blue');
    const L = frame ? [[6, -1], [11, 1]] : [[6, 1], [11, -1]];
    for (const [x, d] of L) for (let y = 20; y < 23; y += 1) s(x + (y - 20) * d, y, '#3a2a2a', 'dark');
    // arm and the pickaxe raised
    s(13, 12, '#f0b890', 'bone'); s(14, 11, '#f0b890', 'bone');
    for (let k = 0; k < 9; k += 1) s(15 - Math.round(k * 0.3), 10 - k, WD[3], 'wood');
    for (let x = 9; x < 18; x += 1) s(x, 1 + Math.round(Math.abs(x - 13) * 0.35), '#a8a8b8', 'steel');
  }));
}
export function mineCart(frame = 0) {
  return sheet(24, 18, (px) => spr(px, 4, 4, 16, 11, (b) => {
    for (let y = 2; y < 8; y += 1) for (let x = 0; x < 16; x += 1) b.set(x, y, y === 2 ? ST[4] : x < 2 ? ST[3] : ST[2], 'steel');
    for (let x = 1; x < 15; x += 1) b.set(x, 1, h2(x, frame, 2) < 0.5 ? '#f6d04a' : '#6a5a5a', 'gold');
    for (const cx of [3, 12]) { for (let y = 8; y < 11; y += 1) for (let x = cx - 1; x <= cx + 1; x += 1) b.set(x, y, ST[1], 'steel'); b.set(cx + (frame ? 1 : -1), 9, ST[4], 'steel'); }
  }));
}
export function bat(frame = 0) {
  return sheet(22, 14, (px) => spr(px, 2, 2, 18, 10, (b) => {
    const body = '#2e1e3a'; const wing = '#4a2e5e'; const wing2 = '#3a2450';
    b.rect(7, 3, 4, 5, body, 'dark'); b.set(7, 2, body, 'dark'); b.set(10, 2, body, 'dark');
    b.set(8, 4, '#ffe04a', 'gold'); b.set(9, 4, '#ffe04a', 'gold');
    const up = frame === 1;
    for (let k = 0; k < 7; k += 1) {
      const y = up ? 4 - Math.round(k * 0.6) : 4 + Math.round(k * 0.3);
      for (const [x, d] of [[6 - k, -1], [11 + k, 1]]) { b.set(x, y, wing, 'dark'); b.set(x, y + 1, k % 2 ? wing2 : wing, 'dark'); if (k > 1 && k % 2 === 0) b.set(x, y + 2, wing2, 'dark'); }
    }
  }, { outline: (t, side) => (side === 'top' || side === 'left' ? '#b89ad0' : '#120a18') }));
}
// ---------- the sky and the plain ----------

/** A vulture gliding, seen from below: long dark wings with pale fingers, a red head. */
export function vultureFly(frame = 0) {
  return sheet(36, 16, (px) => spr(px, 2, 2, 32, 12, (b) => {
    const bank = frame ? 1 : 0;
    for (let x = 0; x < 32; x += 1) {
      const d = Math.abs(x - 15.5); const lift = Math.round(d * 0.15) * (x < 16 ? 1 : -1) * bank;
      const y = 5 + (d > 3 ? Math.round((d - 3) * 0.12) : 0) + lift;
      const th = d < 4 ? 4 : d < 11 ? 3 : 2;
      for (let k = 0; k < th; k += 1) b.set(x, y + k, k === th - 1 && d > 6 ? '#c0b8c8' : d > 12 ? '#3e3848' : '#2a2430', 'dark');
      if (d > 12 && x % 2 === 0) b.set(x, y + th, '#2a2430', 'dark'); // fingered tips
    }
    b.rect(14, 3, 4, 7, '#2a2430', 'dark'); b.rect(15, 1, 2, 2, '#d85050', 'red'); b.set(15, 0, '#d85050', 'red');
    b.rect(14, 10, 4, 2, '#2a2430', 'dark');
  }, { outline: (t, side) => (side === 'bottom' || side === 'right' ? '#120e18' : '#5a5066') }));
}
export function tumbleweed(frame = 0) {
  return sheet(16, 15, (px) => spr(px, 1, 1, 14, 13, (b) => {
    for (let a = 0; a < 90; a += 1) { const t = a * 2.39996 + frame * 0.6; const r = 1 + (a % 6) * 1.05; b.set(Math.round(7 + Math.cos(t) * r), Math.round(6.5 + Math.sin(t) * r * 0.92), a % 4 === 0 ? '#e8c890' : a % 3 ? '#b08850' : '#7a5a34', 'hay'); }
  }, { outline: (t, side) => (side === 'bottom' ? 'rgba(60,24,40,0.5)' : null) }));
}
export function nugget() {
  return sheet(10, 9, (px) => spr(px, 2, 2, 6, 5, (b) => { for (let y = 0; y < 5; y += 1) for (let x = 0; x < 6; x += 1) if (inEll(x, y, 3, 2.5, 3.2, 2.6)) b.set(x, y, x + y < 3 ? '#fff4a0' : x + y < 6 ? '#f6c83a' : '#b8801e', 'gold'); }));
}
/** A prairie dog standing up on its hind legs, paws together. */
export function prairieDog() {
  return sheet(12, 14, (px) => spr(px, 2, 2, 8, 10, (b) => {
    for (let y = 0; y < 10; y += 1) for (let x = 0; x < 8; x += 1) if (inEll(x, y, 4, y < 4 ? 2.5 : 6, y < 4 ? 2.6 : 3.2, y < 4 ? 2.6 : 4.2)) b.set(x, y, x < 3 ? '#d8a868' : x > 5 ? '#946234' : '#b8844e', 'horse');
    b.rect(3, 6, 2, 3, '#f0d0a0', 'bone'); b.set(5, 1, '#1a1010', 'dark'); b.set(7, 2, '#3a2020', 'dark'); b.set(3, 5, '#7a4a2a', 'horse'); b.set(4, 5, '#7a4a2a', 'horse');
  }));
}
export function horseSprite(coat, frame = 0) {
  return sheet(32, 28, (px) => horseF(px, 3, 4 - (frame ? 1 : 0), coat, 1, frame));
}
/** A dairy cow, facing east: black and white patches, pink nose, a bell. */
export function cow(frame = 0) {
  return sheet(32, 26, (px) => spr(px, 4, 4, 24, 18, (b) => {
    const s2 = (x, y, c, t = 'white') => b.set(x, y, c, t);
    for (let y = 4; y < 12; y += 1) for (let x = 2; x < 18; x += 1) if (inEll(x, y, 10, 8, 8.5, 4.5)) s2(x, y, h2(x >> 2, y >> 2, 11) > 0.55 ? '#2a2430' : y < 6 ? '#ffffff' : '#ece6e0', h2(x >> 2, y >> 2, 11) > 0.55 ? 'dark' : 'white');
    for (let y = 2; y < 10; y += 1) for (let x = 17; x < 24; x += 1) if (inEll(x, y, 20.5, 6, 3.6, 4)) s2(x, y, '#ffffff');
    b.rect(20, 7, 4, 3, '#f4a8b0', 'red'); s2(21, 4, '#1a1010', 'dark'); s2(17, 2, '#2a2430', 'dark'); s2(23, 2, '#2a2430', 'dark'); s2(18, 1, '#e8dcc4', 'bone'); s2(22, 1, '#e8dcc4', 'bone');
    s2(18, 11, '#e0b040', 'gold');
    const L = frame ? [[5, 1], [8, -1], [14, 1], [16, -1]] : [[5, 0], [8, 0], [14, 0], [16, 0]];
    for (const [x, d] of L) for (let y = 11; y < 17; y += 1) s2(x + (y > 14 ? d : 0), y, y > 15 ? '#3a2a2a' : '#ece6e0', y > 15 ? 'dark' : 'white');
    s2(2, 6, '#ece6e0'); s2(1, 7, '#ece6e0'); s2(1, 8, '#2a2430', 'dark');
  }));
}
/** The roadrunner, facing east, legs a blur when it runs. */
export function roadrunner(frame = 0) {
  return sheet(26, 20, (px) => spr(px, 3, 3, 20, 14, (b) => {
    const s2 = (x, y, c, t = 'horse') => b.set(x, y, c, t);
    for (let y = 4; y < 9; y += 1) for (let x = 3; x < 13; x += 1) if (inEll(x, y, 8, 6.5, 5, 2.6)) s2(x, y, (x + y) % 3 ? '#6a5a4a' : '#ece0c8');
    for (let k = 0; k < 7; k += 1) s2(2 - Math.round(k * 0.4), 5 - k, k % 2 ? '#3a3040' : '#5a4a3a'); // the long tail, up
    for (let y = 1; y < 6; y += 1) s2(13 + Math.round((5 - y) * 0.3), y, '#6a5a4a');
    b.rect(13, 0, 4, 3, '#5a4a3a', 'horse'); s2(15, 1, '#ffffff', 'white'); s2(16, 1, '#1a1010', 'dark'); b.rect(17, 1, 4, 1, '#3a3040', 'dark');
    s2(12, -1, '#3a3a6a', 'dark'); s2(13, -2, '#3a3a6a', 'dark'); s2(14, -1, '#e85a3a', 'red');
    if (frame) for (let a = 0; a < 10; a += 1) s2(6 + Math.round(Math.cos(a) * 3), 11 + Math.round(Math.sin(a) * 2), '#4a4050', 'dark');
    else { for (let y = 9; y < 13; y += 1) { s2(7 - (y - 9), y, '#4a4050', 'dark'); s2(9 + (y - 9), y, '#4a4050', 'dark'); } }
  }));
}
/** The coyote, facing east: scruffy, big ears; frame 0/1 run, 2 sits panting with its tongue out. */
export function coyote(frame = 0) {
  return sheet(32, 24, (px) => spr(px, 4, 4, 24, 16, (b) => {
    const s2 = (x, y, c, t = 'horse') => b.set(x, y, c, t);
    const fur = ['#5a4436', '#8a6a4e', '#b08a62', '#d8b88a'];
    const sit = frame === 2;
    for (let y = 4; y < 11; y += 1) for (let x = 3; x < 17; x += 1) if (inEll(x, y, 10, sit ? 8 : 7.5, sit ? 5 : 7, sit ? 4 : 3)) s2(x + (sit ? 2 : 0), y, y < 6 ? fur[2] : y > 9 ? fur[0] : fur[1]);
    const hx = sit ? 18 : 18; const hy = sit ? 3 : 5;
    for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 4; x += 1) if (inEll(hx + x, hy + y, hx + 1, hy + 0.5, 3.4 - (x > 1 ? 1 : 0), 2.4)) s2(hx + x, hy + y, y < 0 ? fur[2] : fur[1]);
    s2(hx - 1, hy - 3, fur[1]); s2(hx - 1, hy - 4, fur[0]); s2(hx + 1, hy - 3, fur[1]); s2(hx + 1, hy - 4, fur[0]); // ears
    s2(hx + 1, hy - 1, '#1a1010', 'dark'); s2(hx + 5, hy, '#1a1010', 'dark'); s2(hx + 3, hy + 1, fur[3]);
    if (sit) { s2(hx + 3, hy + 2, '#f07a8a', 'red'); s2(hx + 3, hy + 3, '#f07a8a', 'red'); }
    for (let k = 0; k < 6; k += 1) s2(3 - k, (sit ? 11 : 6) + (k > 2 ? 1 : 0), k > 3 ? '#3a2a2a' : fur[1]); // tail
    const legs = sit ? [[8, 0], [14, 0]] : frame ? [[5, 2], [8, -2], [13, 2], [15, -2]] : [[5, -2], [8, 2], [13, -2], [15, 2]];
    for (const [x, d] of legs) for (let y = 10; y < 15; y += 1) s2(x + Math.round(((y - 10) / 4) * d) + (sit ? 2 : 0), y, fur[0]);
  }));
}
export { horseF };
