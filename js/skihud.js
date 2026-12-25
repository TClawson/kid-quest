// The words and buttons over the ski race, on the sharp HUD canvas at the screen's own pixels
// (js/skirace.js drawHud): the race strip with the three shortcuts, the clock and the clean-skiing
// meter, the snow of the day, the boost button, the words that pop up over the buddies, the
// 3-2-1, the start card and the result card with the shortcut book's news, where the visitor is
// when it is behind you, and Super skis' arrow toward the next open way in. Icons (the snow kinds,
// the medals) are drawn in pixels: never an emoji on a canvas.
import { chaserWords } from './chasers.js';
import { PACE } from './skirules.js';
import { BADGE_NAMES } from './skibook.js';
import { laneX } from './skichase.js';

const TOP = 22;
/**
 * On the upright phone (a screen under 160 game px wide) the page's title and its Done button
 * (js/playground.js .play-top: 8 + 54 CSS px from the top; a game pixel is 2.86 to 3.33 CSS px
 * there) are over the top of the race: the top bar (the strip, the clock, the meter) starts this many
 * game px lower, under them.
 */
const PHONE_DROP = 9;
const barTop = (W) => TOP + (W < 160 ? PHONE_DROP : 0);
/** The top bar's lower edge (game px from the top) on a screen W game px wide: the clean-skiing meter's foot. A buddy's head is never drawn above it (skiview.js). */
export const barFloor = (W) => barTop(W) - 4 + 4 * 3.6 + 6;
const INK = '#1b1430';
/**
 * The sizes of the race's words (in u, 4 game px; [the upright phone, wider]): the words over the
 * buddies (big ones and the rest), the chase's banner, the chaser's word for its lunge, the steering
 * hint in the first seconds.
 */
export const WORD_PX = { big: [2.2, 2.2], pop: [1.6, 1.6], banner: [1.25, 1.4], lunge: [1.6, 1.8], hint: [1.2, 1.4] };
/** The race's font at px device pixels. */
export const hudFont = (px) => `${Math.round(px)}px "Jersey 10", monospace`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Boxes [x0, y0, x1, y1] meet. */
const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Where a word w x h goes beside a band down the screen (the tell's lane): its centre [x, y], on the
 * first of sides (-1 left, 1 right) and heights ys where, out from the band (spanAt(y): the band's
 * [left, right] across the word's rows, or null), it meets none of blocks (boxes; null ones left out)
 * and stays between lo and hi across; m clear round it. null when there is no such place.
 */
export function wordBeside(spanAt, sides, ys, w, h, m, blocks, lo, hi) {
  for (const side of sides) for (const y of ys) {
    const sp = spanAt(y); if (!sp) continue;
    let x = (side > 0 ? sp[1] : sp[0]) + side * (m + w / 2);
    for (let n = 0; n < 6; n += 1) {
      if (x - w / 2 < lo || x + w / 2 > hi) break;
      const box = [x - w / 2 - m, y - h / 2, x + w / 2 + m, y + h / 2];
      const hit = blocks.find((q) => q && meets(box, q));
      if (!hit) return [x, y];
      x = (side > 0 ? hit[2] : hit[0]) + side * (m + w / 2);
    }
  }
  return null;
}

/**
 * A new floating word starts clear of every word still showing: one line above the one it would meet
 * (box: its own place; shown: theirs; gap between them). Returns how far up it goes.
 */
export function liftClear(box, shown, gap) {
  let up = 0;
  for (let n = 0; n < 8; n += 1) {
    const b = [box[0], box[1] - up, box[2], box[3] - up];
    const hit = shown.find((q) => meets(b, q)); if (!hit) return up;
    up += b[3] - hit[1] + gap;
  }
  return up;
}
const lifts = new WeakMap(); // (each floating word's lift, fixed when it first shows)
const shownOn = new WeakMap(); // (what a HUD canvas shows while the 3-2-1 waits for the painting: not drawn again while that is the same)

/** The boost button, in game pixels: smaller on a narrow (upright phone) picture. */
export function boostAt(W, H) {
  const narrow = W < 160; const r = narrow ? 9 : 12; const inset = narrow ? 12 : 16;
  return { x: W - inset, y: H - inset, r };
}

// ---------- pixel icons (7 x 7 game pixels, an ink ring round them) ----------
const ICONS = {
  // the snow kinds by their place in SNOW_IDS: fast (a crystal), deep (a snowflake), sticky (a drop)
  icy: { rows: ['...a...', '..aba..', '.abbba.', 'abbbbba', '.abbba.', '..aba..', '...a...'], a: '#74c0fc', b: '#e7f5ff' },
  powder: { rows: ['...a...', '.a.a.a.', '..aaa..', 'aaaaaaa', '..aaa..', '.a.a.a.', '...a...'], a: '#ffffff' },
  slushy: { rows: ['...a...', '...a...', '..aaa..', '.aaaaa.', '.abaaa.', '.aaaaa.', '..aaa..'], a: '#4dabf7', b: '#d0ebff' },
  // the medals: a ribbon and a disc with a shine
  bronze: { rows: ['.r...r.', '..r.r..', '...r...', '..aaa..', '.abaaa.', '.aaaaa.', '..aaa..'], a: '#d08a5a', b: '#ffd8a8', r: '#e03131' },
  silver: { rows: ['.r...r.', '..r.r..', '...r...', '..aaa..', '.abaaa.', '.aaaaa.', '..aaa..'], a: '#ced4da', b: '#ffffff', r: '#1c7ed6' },
  gold: { rows: ['.r...r.', '..r.r..', '...r...', '..aaa..', '.abaaa.', '.aaaaa.', '..aaa..'], a: '#fcc419', b: '#fff3bf', r: '#e03131' },
};
/** Draws an icon with its left edge at x, centred on y; S: device px for each of its pixels. Returns its width. */
function icon(ctx, id, x, y, S) {
  const ic = ICONS[id]; if (!ic) return 0;
  const n = ic.rows.length; const x0 = Math.round(x); const y0 = Math.round(y - (n * S) / 2);
  ctx.fillStyle = INK;
  ic.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') ctx.fillRect(x0 + (i - 1) * S, y0 + (j - 1) * S, 3 * S, 3 * S); }));
  ic.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { ctx.fillStyle = ic[ch]; ctx.fillRect(x0 + i * S, y0 + j * S, S, S); } }));
  return (n + 1) * S;
}
/** The snow of the day's icon: by its kind (on any surface, its place: fast, deep, sticky). */
export const snowIcon = (kind) => (ICONS[kind] ? kind : 'powder');

/**
 * The clean-skiing meter under the clock: five blocks that fill over the five clean seconds
 * (PACE.clean), all gold with "TOP SPEED" beside them at 2x, empty again after a hit. In whole game
 * pixels (S device pixels each); narrower blocks on the upright phone.
 */
function speedMeter(ctx, kid, x, y, S, narrow, text) {
  const n = 5; const bw = (narrow ? 3 : 4) * S; const bh = 2 * S; const gap = S;
  const w = n * bw + (n - 1) * gap + 4 * S; const h = bh + 4 * S;
  const fill = clamp(kid.cleanT / PACE.clean, 0, 1); const top = fill >= 1;
  ctx.fillStyle = INK; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = top ? '#ffd43b' : '#a5d8ff'; // the 1-pixel frame
  ctx.fillRect(x, y, w, S); ctx.fillRect(x, y + h - S, w, S); ctx.fillRect(x, y, S, h); ctx.fillRect(x + w - S, y, S, h);
  for (let i = 0; i < n; i += 1) {
    const bx = x + 2 * S + i * (bw + gap); const by = y + 2 * S;
    ctx.fillStyle = '#3b3355'; ctx.fillRect(bx, by, bw, bh);
    const f = clamp(fill * n - i, 0, 1); // this block's share, in whole game pixels
    const fw = Math.floor((f * bw) / S) * S;
    if (fw > 0) { ctx.fillStyle = top ? '#ffd43b' : '#74c0fc'; ctx.fillRect(bx, by, fw, bh); }
  }
  if (top) text('TOP SPEED', x + w + 2 * S, y + h / 2, 4 * S * (narrow ? 1.1 : 1.3), '#ffd43b', 'left');
}

/**
 * The race strip (device px): its row sy, from sx0 to the flag at sx1; box: the pill and the flag
 * [x0, y0, x1, y1]. race: the SkiRace (its W in game px); S: device px for each game px.
 */
export function stripAt(race, S) {
  const W = race.W * S; const u = S * 4;
  const sy = (barTop(race.W) - 4) * S; const sx0 = W * 0.2; const sx1 = W * 0.8;
  return { sy, sx0, sx1, box: [sx0 - u * 1.2, sy - u * 0.9, sx1 + u * 1.4, sy + u * 0.9] };
}

/**
 * race: the SkiRace (its rules' state, names, words, book); view: the SkiView (where things are on
 * the screen); S: device pixels for each game pixel.
 */
export function drawHud(ctx, race, view, S) {
  const W = race.W * S; const H = race.H * S;
  // (before "Go", while the pictures are painted, nothing moves but the 3-2-1 and its bar: the same HUD is
  // not drawn again)
  if (race.phase === 'count' && view && !view.done) {
    const el = race.t - race.countAt; const words = race.pops.some((p) => race.t - p.at <= 1.1);
    const now = words ? null : `${ctx.canvas.width}x${ctx.canvas.height}|${S}|${el < 2.4 ? 3 - Math.floor(el / 0.8) : `bar ${Math.round((S * 4 * 12 * view.progress) / S)}`}`; // (the bar's width as drawn below)
    if (now && shownOn.get(ctx) === now) return;
    shownOn.set(ctx, now);
  } else shownOn.delete(ctx);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.textBaseline = 'middle';
  const font = hudFont;
  const text = (s, x, y, px, color = '#ffffff', align = 'center') => {
    ctx.textAlign = align; ctx.font = font(px);
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, px / 7); ctx.strokeStyle = INK;
    ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
  };
  const width = (s, px) => { ctx.font = font(px); return ctx.measureText(s).width; };
  const u = S * 4; const sl = race.S; const kid = race.kid; const vis = race.vis;
  const narrow = race.W < 160; const wp = (k) => WORD_PX[k][narrow ? 0 : 1];
  const pill = (x, y, w, h) => { ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = Math.max(1, S * 0.5); ctx.stroke(); };
  const disc = (x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  // the race strip: both buddies on the way to the finish flag, the three shortcuts marked
  const { sy, sx0, sx1 } = stripAt(race, S);
  pill(sx0 - u * 1.2, sy - u * 0.9, sx1 - sx0 + u * 2.6, u * 1.8);
  ctx.fillStyle = '#e9ecef'; ctx.fillRect(sx0, sy - S * 0.5, sx1 - sx0, S);
  for (const s of sl.sections) { ctx.fillStyle = 'rgba(255,212,59,0.4)'; ctx.fillRect(sx0 + (s.z0 / sl.len) * (sx1 - sx0), sy - S, (s.len / sl.len) * (sx1 - sx0), S * 2); }
  for (let i = 0; i < 4; i += 1) for (let j = 0; j < 2; j += 1) { ctx.fillStyle = (i + j) % 2 ? '#ffffff' : '#495057'; ctx.fillRect(sx1 + j * u * 0.35, sy - u * 0.7 + i * u * 0.35, u * 0.35, u * 0.35); }
  for (const [p, col] of [[vis, '#ffa94d'], [kid, '#69db7c']]) {
    const k = clamp(p.z / sl.len, 0, 1);
    disc(sx0 + k * (sx1 - sx0), sy, u * 0.65, INK); disc(sx0 + k * (sx1 - sx0), sy, u * 0.48, col);
  }
  const seen = view?.P?.pats && view.camZ != null; // (the picture has been drawn: things have places on it)
  // where a rider is on the screen, in device pixels: [x, top of its head]
  const at = (p) => {
    if (!seen) return null;
    const pr = view.project(p.z, p.x, race.camX); if (!pr) return null;
    return [pr.x * (S / 2), (pr.y - view.liftOf(p, pr, 44 * pr.sig) - 44 * pr.sig) * (S / 2), pr];
  };
  const words = race.words;
  if (race.phase === 'play' || race.phase === 'finish') {
    // (the clock counts what the chaser added or took off: pink while it has cost time; while chased it
    // runs slow and says so: a tag in the chase's pink, "1/2" at half speed)
    const clock = `${race.kidTime().toFixed(1)} s`; const cw = width(clock, u * 2);
    const Ch = race.chase; const slow = Ch && race.rule.clock > 0 && (Ch.phase === 'appear' || Ch.phase === 'chase') && !kid.done;
    const tag = slow ? (race.rule.clock === 0.5 ? '1/2' : `x${(1 - race.rule.clock).toFixed(1)}`) : null; const tgw = tag ? width(tag, u * 1.3) + u * 1.1 : 0;
    pill(u * 0.6, sy + u * 1.1, Math.max(u * 6.6, cw + u * 1.5 + (tag ? tgw + u * 0.4 : 0)), u * 2.2);
    text(clock, u * 1.3, sy + u * 2.2, u * 2, race.penalty > 0 ? '#ffc9c9' : '#ffffff', 'left');
    if (tag) {
      const tx = u * 1.3 + cw + u * 0.5; ctx.fillStyle = Math.floor(race.t * 4) % 2 ? '#ff8787' : '#e8590c';
      ctx.beginPath(); ctx.roundRect(tx, sy + u * 1.5, tgw, u * 1.4, u * 0.7); ctx.fill();
      text(tag, tx + tgw / 2, sy + u * 2.2, u * 1.3, '#ffffff');
    }
    if (!kid.done) speedMeter(ctx, kid, Math.round(u * 0.75), Math.round(sy + u * 3.6), S, narrow, text);
    if (kid.chain > 1) text(`Gates x${kid.chain}`, u * 1.2, sy + u * 6, u * 1.3, '#ffe066', 'left');
    // the snow of the day, top right
    if (!narrow) { const px = u * 1.4; const tw = width(words.name, px); text(words.name, W - u, sy + u * 2.2, px, '#e9ecef', 'right'); icon(ctx, snowIcon(words.kind), W - u - tw - 10 * S, sy + u * 2.2, S); }
    // the boost button (the skis that have boosts)
    const bg = boostAt(race.W, race.H); const b = { x: bg.x * S, y: bg.y * S, r: bg.r * S };
    if (kid.gear.boosts) {
      disc(b.x, b.y, b.r, kid.boosts > 0 ? 'rgba(28,126,214,0.85)' : 'rgba(80,80,90,0.6)');
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = S; ctx.stroke();
      const bu = u * (bg.r / 12);
      text('BOOST', b.x, b.y - bu * 0.4, bu * 1.1);
      // one dot for each boost left (a dash when none)
      const dy = b.y + bu * 0.9; const r = Math.max(S, Math.round(bu * 0.28));
      if (kid.boosts > 0) for (let i = 0; i < kid.boosts; i += 1) { const x = b.x + (i - (kid.boosts - 1) / 2) * r * 3; disc(x, dy, r + S * 0.6, INK); disc(x, dy, r, '#ffd43b'); }
      else { ctx.fillStyle = INK; ctx.fillRect(b.x - 2 * r - S, dy - S, 4 * r + 2 * S, 2 * S + S); ctx.fillStyle = '#ffd43b'; ctx.fillRect(b.x - 2 * r, dy - S / 2, 4 * r, S * 1.5); }
    }
    // where the visitor's marker goes (drawn below), when it is behind you: along the bottom edge, clear of the boost button
    const gap = kid.z - vis.z; let mk = null;
    if (gap > 25 && !vis.done) {
      const pv = at(vis);
      const right = kid.gear.boosts ? b.x - b.r - u * 3.5 : W - u * 3.5;
      const vx = clamp(pv ? pv[0] : W / 2 + (vis.x - race.camX) * S, u * 3.5, right);
      const hint = race.phase === 'play' && race.raceT >= 0.7 && race.raceT < 3.5; // (above the steering hint while it shows)
      const y = H - u * (hint ? 3.4 : 1.15); const label = `${race.visName} ${Math.round(gap / 10)} m`; const px = u * 1.2;
      const w = width(label, px) + u * 2.6;
      mk = [vx - w / 2, y - u * 0.9, vx + w / 2, y + u * 0.9]; mk.at = { vx, y, w, label, px };
    }
    // the map's chaser: its name while it is after you; its word for its lunge beside the lane's foot,
    // on the side away from the buddy: never on the lane, the buddy, the visitor's marker or the boost button
    const C = race.chase;
    if (C && race.phase === 'play' && (C.phase === 'appear' || C.phase === 'chase')) {
      const pulse = Math.floor(race.t * 4) % 2;
      text(`${C.c.name} chase! 2x speed`, W / 2, sy + u * (narrow ? 6.2 : 2.6), u * wp('banner'), pulse ? '#ff8787' : '#ffc9c9');
      if (C.attack === 'tell' && seen) {
        const px = u * wp('lunge'); const tw = width(C.c.lunge, px) + px * 0.15; const k2 = S / 2; // (its ink stroke both sides)
        const kb = view.kidBox(race).map((v) => v * k2);
        const sp = view.chaserSpot(race); const cb = sp && [sp.x * k2, sp.y * k2, (sp.x + sp.q.w) * k2, H];
        const bb = kid.gear.boosts ? [b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r] : null;
        // (the lane across the word's rows; over the lane's far tip, the lane just below it)
        const spanAt = (y) => { const q = view.laneSpan(race, (y - px / 2) / k2, (y + px / 2) / k2) || view.laneSpan(race, (y + px / 2) / k2, (y + px / 2 + u * 3) / k2); return q && [q[0] * k2, q[1] * k2]; };
        const away = kid.x >= laneX(race, kid.z) ? -1 : 1;
        const ys = [H - u * 2.4, ...(mk ? [mk[1] - px / 2 - S] : []), H - u * 4.6, ...(bb ? [bb[1] - px / 2 - S] : [])]; // (at its foot; else up beside it, over the boost button)
        const place = wordBeside(spanAt, [away, -away], ys, tw, px, u * 0.4, [kb, mk, bb, cb], u * 0.5, W - u * 0.5)
          || wordBeside(spanAt, [away, -away], ys, tw, px, u * 0.4, [kb, mk, bb], u * 0.5, W - u * 0.5);
        if (place) text(C.c.lunge, place[0], place[1], px, pulse ? '#ffffff' : '#ffe066');
      }
    }
    if (race.phase === 'play' && race.raceT < 0.7) text('Go!', W / 2, H / 2, u * 5, '#ffd43b');
    else if (race.phase === 'play' && race.raceT < 3.5) text(narrow ? 'Slide to steer. Hold still to tuck!' : 'Slide left or right to steer. Hold still to tuck!', W / 2, H - u * 1.4, u * wp('hint'));
    // Super skis: an arrow at the edge toward the next open way in, while it is about 3 s away
    if (kid.gear.arrow && !kid.lane && race.phase === 'play') {
      const s = sl.sections.find((q) => q.gate > kid.z);
      const secs = s ? (s.gate - kid.z) / Math.max(30, kid.v) : Infinity;
      if (s && secs < 3 && Math.floor(race.t * 4) % 4) {
        const pr = seen ? view.project(s.gate, s.line(s.gate), race.camX) : null;
        const ay = clamp(pr ? pr.y * (S / 2) - u * 3 : H * 0.45, u * 8, H - u * 5);
        const tip = s.side > 0 ? W - u * 0.5 : u * 0.5; const back = tip - s.side * u * 1.6;
        const tri = (g) => { ctx.beginPath(); ctx.moveTo(tip + s.side * g, ay); ctx.lineTo(back - s.side * g * 0.5, ay - u * 1.1 - g); ctx.lineTo(back - s.side * g * 0.5, ay + u * 1.1 + g); ctx.closePath(); ctx.fill(); };
        ctx.fillStyle = INK; tri(S * 1.2); ctx.fillStyle = '#ffd43b'; tri(0);
      }
    }
    // the visitor, when it is behind you: a marker along the bottom edge, clear of the boost button
    if (mk) {
      const { vx, y, w, label, px } = mk.at;
      ctx.fillStyle = 'rgba(27,20,48,0.75)'; ctx.beginPath(); ctx.roundRect(vx - w / 2, y - u * 0.9, w, u * 1.8, u * 0.9); ctx.fill();
      // a small arrow pointing down (behind you), then the name and how far
      const ax = vx - w / 2 + u * 0.9; ctx.fillStyle = '#ffc078';
      ctx.beginPath(); ctx.moveTo(ax - u * 0.45, y - u * 0.3); ctx.lineTo(ax + u * 0.45, y - u * 0.3); ctx.lineTo(ax, y + u * 0.35); ctx.closePath(); ctx.fill();
      text(label, vx + u * 0.5, y, px, '#ffc078');
    }
  }
  // the words over the buddies (and any other in its place): a new one starts clear of those still showing
  const shown = [];
  for (const p of race.pops) {
    const age = (race.t - p.at) / 1.1;
    if (age > 1) continue;
    let x; let y;
    if (p.who === 'chaser') {
      const c = view?.chAt; if (!c) continue;
      x = c[0] * (S / 2); y = c[1] * (S / 2);
    } else if (p.who) {
      const r = p.who === 'kid' ? kid : vis; const pos = at(r); if (!pos) continue;
      if (r === vis && r.z < kid.z) continue; // (behind you: off the picture)
      x = pos[0]; y = pos[1];
    } else { x = p.x * S; y = p.y * S; }
    // (the whole word on the screen: over a buddy at the edge it moves in, and one wider than the screen,
    // were there such a word, would be drawn smaller)
    let px = u * wp(p.big ? 'big' : 'pop'); let tw = width(p.text, px) + px * 0.3;
    if (tw > W - u) { px *= (W - u) / tw; tw = W - u; }
    const cx = clamp(x, Math.max(u * 6, tw / 2 + u * 0.5), Math.min(W - u * 6, W - tw / 2 - u * 0.5)); const base = y - age * 10 * S;
    let up = lifts.get(p);
    if (up == null) { up = liftClear([cx - tw / 2, base - px / 2, cx + tw / 2, base + px / 2], shown, S * 2); lifts.set(p, up); }
    const cy = Math.max(u * 7.5, base - up);
    shown.push([cx - tw / 2, cy - px / 2, cx + tw / 2, cy + px / 2]);
    ctx.globalAlpha = Math.min(1, (1 - age) * 3);
    text(p.text, cx, cy, px, p.color);
    ctx.globalAlpha = 1;
  }
  // 3-2-1, honestly: if the pictures are not all painted when "Go" is due, it says so and waits
  if (race.phase === 'count') {
    const el = race.t - race.countAt;
    if (el < 2.4) text(String(3 - Math.floor(el / 0.8)), W / 2, H / 2, u * 5, '#ffd43b');
    else {
      text('Get set...', W / 2, H / 2 - u * 1.2, u * 3, '#ffd43b');
      const bw = u * 12; const p = view ? view.progress : 1;
      ctx.fillStyle = INK; ctx.fillRect(W / 2 - bw / 2 - S, H / 2 + u * 1.2 - S, bw + 2 * S, u * 0.8 + 2 * S);
      ctx.fillStyle = '#ffd43b'; ctx.fillRect(W / 2 - bw / 2, H / 2 + u * 1.2, Math.round((bw * p) / S) * S, u * 0.8);
    }
  }
  // the cards: lines of [text, size, color, icon after it]
  const card = (lines0) => {
    const bw = Math.min(W * (narrow ? 0.94 : 0.86), u * 46);
    const is = Math.max(1, Math.round(S * 0.75)); // (the icons a little smaller than the text's game pixels)
    // a line too long even at the smallest size goes on two, split at the space nearest its middle
    const lines = [];
    for (const ln of lines0) {
      const [s, px, col, ic] = ln; const spaces = [...s].flatMap((c, i) => (c === ' ' ? [i] : []));
      if (!spaces.length || width(s, u * 0.9) + (ic ? 9 * is : 0) <= bw - u * 1.5) { lines.push(ln); continue; }
      const at = spaces.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
      lines.push([s.slice(0, at), px, col], [s.slice(at + 1), px, col, ic]);
    }
    const bh = u * (2.4 + lines.reduce((a, [, px]) => a + px * 1.05 + 0.3, 0));
    const cy = (TOP + 8) * S + bh / 2;
    const mid = W / 2;
    ctx.fillStyle = 'rgba(27,20,48,0.9)'; ctx.fillRect(mid - bw / 2, cy - bh / 2, bw, bh);
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = S; ctx.strokeRect(mid - bw / 2, cy - bh / 2, bw, bh);
    let y = cy - bh / 2 + u * 1.2 + u * lines[0][1] * 0.5;
    for (const [s, px, col, ic] of lines) {
      let size = u * px; while (width(s, size) + (ic ? 9 * is : 0) > bw - u * 1.5 && size > u * 0.9) size *= 0.92; // (long names fit)
      const tw = width(s, size); const iw = ic ? 9 * is : 0;
      text(s, mid - iw / 2, y, size, col);
      if (ic) icon(ctx, ic, mid - iw / 2 + tw / 2 + 2 * is, y, is);
      y += u * px * 1.05 + u * 0.3;
    }
  };
  if (race.phase === 'ready') {
    const n = race.counts; const best = race.hillBestTime;
    const lines = [
      [`${sl.hill.name}: race ${race.visName}!`, narrow ? 1.8 : 2.2, '#ffd43b'],
      [`Today: ${words.name}`, 1.6, '#ffffff', snowIcon(words.kind)],
      [sl.course.twist, 1.3, '#e9ecef'], ...(sl.full ? [] : [['Stay on the snow!', 1.3, '#e9ecef']]),
      ...(narrow ? [['Slide to steer. Hold still to tuck.', 1.3, '#e9ecef'], ['Lift your finger to slow down.', 1.3, '#e9ecef']] : [['Slide your finger to steer. Hold still to tuck. Lift it to slow down.', 1.3, '#e9ecef']]),
      [narrow ? 'In the air: flick to spin or flip!' : 'In the air: flick sideways to spin, flick up to backflip!', 1.3, '#ffe066'],
      [`Shortcuts found: ${n.found} of ${n.total}${best ? `   Best ${best.toFixed(1)} s` : ''}`, 1.3, '#b2f2bb'],
    ];
    if (race.rare) lines.push(['Something rare is hiding on the hill today...', 1.3, '#ffd43b']);
    card(lines);
    if (Math.floor(race.t * 2) % 3) text(race.locked ? "That's all our games today!" : 'Tap to start!', W / 2, H - u * 1.6, u * 1.9);
  }
  if (race.phase === 'over' && race.t - race.overAt > 0.3 && race.result) {
    const r = race.result;
    const lines = [[r.won ? `You won! ${r.time.toFixed(1)} s` : `${race.visName} won by ${r.by.toFixed(1)} s`, 2.4, r.won ? '#ffd43b' : '#ffc9c9']];
    lines.push([r.bestTime ? `Fastest on ${words.name.toLowerCase()} yet!` : `Your time ${r.time.toFixed(1)} s`, 1.5, r.bestTime ? '#b2f2bb' : '#e9ecef', r.bestTime ? snowIcon(words.kind) : null]);
    for (const nw of (r.news || []).slice(0, 3)) {
      if (nw.first) lines.push([`New shortcut! ${nw.name}`, 1.4, '#ffd43b', nw.badge]);
      else if (nw.up) lines.push([`${nw.name}: ${BADGE_NAMES[nw.badge]}`, 1.4, '#d0ebff', nw.badge]);
      else lines.push([`${nw.name}: new snow stamp`, 1.4, '#d0ebff', snowIcon(nw.stamp)]);
    }
    // the chase's lines, with the rule's true numbers: they add up to the time on the card
    const C = race.chase; const R = race.rule; const secs = (v) => String(Math.round(v * 10) / 10);
    if (C) lines.push([C.hits ? `${C.c.name} bonk: +${secs(R.hit)} s${C.escaped ? `, got away -${secs(R.escape)} s` : ''}` : `Outran ${chaserWords(C.c)}! -${secs(R.escape)} s`, 1.3, C.hits ? '#ffc9c9' : '#b2f2bb']);
    if (race.tricks) lines.push([`Tricks landed: ${race.tricks}`, 1.3, '#ffe066']);
    if (C && race.chaseSaved() > 0) lines.push([`Chased ${secs(race.chasedT)} s: -${secs(race.chaseSaved())} s`, 1.3, '#b2f2bb']);
    if (!(r.news || []).length && !kid.runs.length) lines.push([`Look for clues at the edge of the ${sl.look.woods}!`, 1.3, '#e9ecef']);
    card(lines);
    if (race.t - race.overAt > 1.2) text('Tap to race again', W / 2, H - u * 1.6, u * 1.6);
  }
}
