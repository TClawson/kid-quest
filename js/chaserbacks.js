// The map chasers seen from behind, for the ski race from behind (js/skichase.js, js/skiview.js).
// Everything on the hill goes downhill, so the chaser never turns round: it comes from behind the
// camera, passes the buddy and drops back. Here it is drawn from behind, at every size its lunge passes
// through (painted at each size, never a scaled picture): from the screen's bottom edge, big, to just
// past the buddy's row, a little smaller than life.
//
// Frames: run0, run1 (its run, by turns), lunge (its attack, low and long), rise (the fright: it rears
// up behind the buddy) and tired (puffing, before it sinks away). After a bonk it stands beside the
// tumbling buddy, turned sideways, and laughs, then runs off: those are today's side-view frames
// (js/chaserart.js), grown to the fine pixels as the buddies are (chaserSide).
//
// Each chaser is its own from behind: Bigfoot's cone head, brown shag and the big pale soles of its
// feet as it runs; the Yeti's white fur, its curling horns and its tuft, blue soles; the gorilla's
// silver saddle and crest, hunched on its knuckles; the gummy bear's round ears, its shine and its
// wobble; the dragons' wings beating over their backs, spikes down the spine, a spade on the tail; the
// shark a fin and a back cutting through, its tail swishing; the bison a rump, a hump and horns, and
// dust for the herd; the turkey the back of its great fan, its cross head looking round it; the saucer by its underside, its lights and its beam (every other fine pixel);
// the Lava flow a glowing mound with a crest of dark crust, cracks of yellow fire, embers popping off
// it and smoke; the wave, the comet and the avalanche each a moving front with a crest as it is (foam
// and spray; a glowing crest, streaks and stars; billows of snow with rocks and sticks in them).
// Shading as the buddies': flat fills, an ink outline, a fill next to the ink lighter on the upper
// left and darker on the lower right; fur strokes and crust plates drawn at each size in game pixels.
// Each chaser's colours are its side view's (js/chaserart.js, CHASERS[id].pal).
//
// Pure: Pics (js/lakekit.js), no DOM. The view makes canvases of them before "Go".
import { Pic, C } from './lakekit.js';
import { ramp, mix } from './pixelkit.js';
import { CHASERS } from './chasers.js';
import { SIZES, LIFE, TOP } from './skiart.js';
import { chaserBuf } from './chaserart.js';

export const BACK_FRAMES = ['run0', 'run1', 'lunge', 'rise', 'tired'];
/** The ladder's sizes a chaser from behind is painted at: a little under life size to twice it. */
export const BACK_KS = Array.from({ length: TOP - LIFE + 2 }, (_, i) => LIFE - 1 + i);
const span = (a, b) => BACK_KS.filter((k) => k >= a && k <= b);
/**
 * The sizes of each frame a race draws (js/skiview.js chaserSpot), the only ones painted before "Go":
 * it runs from just ahead of the buddy (a little under life size) to falling back past its place at
 * the bottom edge (TOP - 2, HOME_S) by half as far again; it lunges from that place up the lane; it
 * rears up at the fright at twice life size and the size under it; tired, it puffs at its place.
 */
export const BACK_USE = { run0: span(LIFE - 1, TOP - 1), run1: span(LIFE - 1, TOP - 1), lunge: span(LIFE - 1, TOP - 2), rise: span(TOP - 1, TOP), tired: [TOP - 2] };
/** The chasers drawn from behind: every one. */
export const BACK_IDS = ['yeti', 'bigfoot', 'gorilla', 'gummy', 'dragon', 'icedragon', 'wave', 'lava', 'comet', 'snowball', 'shark', 'bison', 'turkey', 'ufo'];
/** The lane its tell marks on the snow: its own colour (the edge is dark). */
export const LANE = {
  yeti: '#4c6ef5', bigfoot: '#b5651d', lava: '#ff6a00', gorilla: '#7950f2', gummy: '#40c057', dragon: '#e8590c', icedragon: '#4263eb',
  wave: '#1c7ed6', comet: '#9775fa', snowball: '#3b8fd9', shark: '#5c7389', bison: '#8f4b25', turkey: '#c2255c', ufo: '#fab005',
};
/**
 * What the tell marked is what comes: a lunge (its frame, sparks, spray and ink included) reaches at most
 * this far either side of its middle at the buddy's row (world px): its lane's half width (9) and a ski
 * (CHASE.hit, 12), and 2 more. So a buddy a buddy's width out of the lane is clear of it. For every chaser.
 */
export const LUNGE_HW = 14;
const INK = '#1b1430';

// ---------- a little painter: parts in game pixels, rasterised at f fine pixels each ----------
class Paint {
  constructor(f, w, h, ax, ay) {
    this.f = f; this.w = Math.ceil(w * f); this.h = Math.ceil(h * f);
    this.ax = Math.round(ax * f); this.ay = Math.round(ay * f);
    this.tag = new Uint8Array(this.w * this.h); this.grp = new Uint8Array(this.w * this.h);
    this.tags = [null]; this.ids = new Map(); this.g = 1; this.fx = [];
  }

  id(tag) { let i = this.ids.get(tag); if (i == null) { i = this.tags.length; this.tags.push(tag); this.ids.set(tag, i); } return i; }
  /** A new group: its edge against what is under it is inked (a limb over the body). */
  group() { this.g += 1; return this; }
  X(x) { return this.ax + x * this.f; }
  Y(y) { return this.ay + y * this.f; }
  put(x, y, t) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const o = y * this.w + x; this.tag[o] = t; this.grp[o] = this.g; }
  /** An ellipse, centre and radii in game px. */
  ell(cx, cy, rx, ry, tag) {
    const t = this.id(tag); const X = this.X(cx); const Y = this.Y(cy); const RX = rx * this.f; const RY = ry * this.f;
    for (let y = Math.floor(Y - RY); y <= Math.ceil(Y + RY); y += 1) for (let x = Math.floor(X - RX); x <= Math.ceil(X + RX); x += 1) {
      if (((x + 0.5 - X) / RX) ** 2 + ((y + 0.5 - Y) / RY) ** 2 <= 1) this.put(x, y, t);
    }
    return this;
  }
  /** A limb: round ends, radius r0 at (x0, y0) to r1 at (x1, y1). */
  limb(x0, y0, x1, y1, r0, r1, tag) {
    const t = this.id(tag); const A = [this.X(x0), this.Y(y0)]; const B = [this.X(x1), this.Y(y1)]; const R0 = r0 * this.f; const R1 = r1 * this.f;
    const dx = B[0] - A[0]; const dy = B[1] - A[1]; const L2 = dx * dx + dy * dy || 1; const m = Math.max(R0, R1);
    for (let y = Math.floor(Math.min(A[1], B[1]) - m); y <= Math.ceil(Math.max(A[1], B[1]) + m); y += 1) for (let x = Math.floor(Math.min(A[0], B[0]) - m); x <= Math.ceil(Math.max(A[0], B[0]) + m); x += 1) {
      const u = Math.max(0, Math.min(1, ((x + 0.5 - A[0]) * dx + (y + 0.5 - A[1]) * dy) / L2));
      const ex = x + 0.5 - (A[0] + dx * u); const ey = y + 0.5 - (A[1] + dy * u); const r = R0 + (R1 - R0) * u;
      if (ex * ex + ey * ey <= r * r) this.put(x, y, t);
    }
    return this;
  }
  /** A filled polygon (game px points). */
  poly(pts, tag) {
    const t = this.id(tag); const P = pts.map(([x, y]) => [this.X(x), this.Y(y)]);
    const ys = P.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
      const yc = y + 0.5; const xs = [];
      for (let i = 0; i < P.length; i += 1) { const a = P[i]; const b = P[(i + 1) % P.length]; if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x += 1) this.put(x, y, t);
    }
    return this;
  }
  /** A shape standing on the ground: from game x a to b, h(x) game px high. */
  column(a, b, h, tag) {
    const t = this.id(tag);
    for (let x = Math.floor(this.X(a)); x <= Math.ceil(this.X(b)); x += 1) {
      const hh = h((x + 0.5 - this.ax) / this.f) * this.f; if (hh <= 0) continue;
      for (let y = Math.round(this.ay - hh); y < this.ay; y += 1) this.put(x, y, t);
    }
    return this;
  }
  /** Each drawn pixel of the group just drawn re-tagged by fn(game x, game y, game px under its column's top, its column's height). */
  retag(fn) {
    const { w, h, tag, grp, f } = this;
    for (let x = 0; x < w; x += 1) {
      let top = -1; for (let y = 0; y < h; y += 1) if (tag[y * w + x] && grp[y * w + x] === this.g) { top = y; break; }
      if (top < 0) continue; const H = (this.ay - top) / f;
      for (let y = top; y < h; y += 1) {
        const o = y * w + x; if (!tag[o] || grp[o] !== this.g) continue;
        const nt = fn((x + 0.5 - this.ax) / f, (y + 0.5 - this.ay) / f, (y - top) / f, H); if (nt) tag[o] = this.id(nt);
      }
    }
    return this;
  }
  /** An ellipse only where something is drawn (on: those tags). */
  blob(cx, cy, rx, ry, tag, on) {
    const t = this.id(tag); const X = this.X(cx); const Y = this.Y(cy); const RX = Math.max(0.8, rx * this.f); const RY = Math.max(0.8, ry * this.f);
    for (let y = Math.floor(Y - RY); y <= Math.ceil(Y + RY); y += 1) for (let x = Math.floor(X - RX); x <= Math.ceil(X + RX); x += 1) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h || ((x + 0.5 - X) / RX) ** 2 + ((y + 0.5 - Y) / RY) ** 2 > 1) continue;
      const o = y * this.w + x; if (this.tag[o] && on.includes(this.tags[this.tag[o]])) this.tag[o] = t;
    }
    return this;
  }
  /** A stroke on what is there (fur, a crack): only where something is already drawn. */
  stroke(x0, y0, x1, y1, w, tag, on = null) {
    const t = this.id(tag); const W = Math.max(1, Math.round(w * this.f)); const A = [this.X(x0), this.Y(y0)]; const B = [this.X(x1), this.Y(y1)];
    const n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) * 1.5));
    for (let i = 0; i <= n; i += 1) {
      const x = Math.round(A[0] + ((B[0] - A[0]) * i) / n - W / 2); const y = Math.round(A[1] + ((B[1] - A[1]) * i) / n - W / 2);
      for (let j = 0; j < W; j += 1) for (let k = 0; k < W; k += 1) {
        const X = x + k; const Y = y + j; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue;
        const o = Y * this.w + X; if (!this.tag[o] || (on && !on.includes(this.tags[this.tag[o]]))) continue;
        this.tag[o] = t;
      }
    }
    return this;
  }
  /** Something floating free (a puff, an ember, spray): drawn after the ink, without it. */
  float(x, y, r, col) { this.fx.push([this.X(x), this.Y(y), Math.max(1, r * this.f), col]); return this; }
  /** One fine pixel floating free (a mote of light). */
  dot(x, y, col) { this.fx.push([Math.floor(this.X(x)) + 0.5, Math.floor(this.Y(y)) + 0.5, 0.6, col]); return this; }
  /** A twinkle (a star): a dot and four short rays, floating free. */
  spark(x, y, r, col) {
    this.float(x, y, r * 0.7, col);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.float(x + dx * r * 1.45, y + dy * r * 1.45, r * 0.38, col);
    return this;
  }
  /** A turned ellipse: centre and radii in game px, turned by a (radians; clockwise on the screen). */
  rell(cx, cy, rx, ry, a, tag) { return this.rfill(cx, cy, rx, ry, a, tag, null); }
  /** A turned ellipse only where something is drawn (on: those tags). */
  rblob(cx, cy, rx, ry, a, tag, on) { return this.rfill(cx, cy, rx, ry, a, tag, on); }
  rfill(cx, cy, rx, ry, a, tag, on) {
    const t = this.id(tag); const X = this.X(cx); const Y = this.Y(cy); const RX = Math.max(0.8, rx * this.f); const RY = Math.max(0.8, ry * this.f);
    const c = Math.cos(a); const s = Math.sin(a); const m = Math.max(RX, RY);
    for (let y = Math.floor(Y - m); y <= Math.ceil(Y + m); y += 1) for (let x = Math.floor(X - m); x <= Math.ceil(X + m); x += 1) {
      const dx = x + 0.5 - X; const dy = y + 0.5 - Y; const u = dx * c + dy * s; const v = -dx * s + dy * c;
      if ((u / RX) ** 2 + (v / RY) ** 2 > 1) continue;
      if (!on) { this.put(x, y, t); continue; }
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
      const o = y * this.w + x; if (this.tag[o] && on.includes(this.tags[this.tag[o]])) this.tag[o] = t;
    }
    return this;
  }
  /** Light (a beam): a polygon of every other fine pixel in col, put in after everything else and only where nothing is (no ink). */
  glow(pts, col) { (this.gl || (this.gl = [])).push([pts.map(([x, y]) => [this.X(x), this.Y(y)]), col]); return this; }
  /** Light (a streak of it): a polygon in col, without ink, put in after the body and only where it is not; a later one over an earlier one. */
  lite(pts, col) { (this.lt || (this.lt = [])).push([pts.map(([x, y]) => [this.X(x), this.Y(y)]), col]); return this; }
  /** Dust behind it: a round puff put in after everything else and only where nothing is (no ink); the first put in wins. */
  under(x, y, r, col) { (this.ux || (this.ux = [])).push([this.X(x), this.Y(y), Math.max(1, r * this.f), col]); return this; }

  /** Colours: each tag's base, the ink round the outside and between groups, the lit and the shaded rims. */
  pic(cols, keep = 0) {
    const { w, h, tag, grp, f } = this;
    const iw = Math.max(1, Math.round(f * 0.6)); const rim = Math.max(1, Math.round(f * 0.5));
    // trim to what is drawn (with room for the outline), the foot kept
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (tag[y * w + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const body = y0 - iw; // (the top of its body and its ink, under any spray, stars or puffs)
    for (const [x, y, r] of [...this.fx, ...(this.ux || [])]) { x0 = Math.min(x0, Math.floor(x - r)); y0 = Math.min(y0, Math.floor(y - r)); x1 = Math.max(x1, Math.ceil(x + r)); y1 = Math.max(y1, Math.ceil(y + r)); }
    for (const [pts] of [...(this.gl || []), ...(this.lt || [])]) for (const [x, y] of pts) { x0 = Math.min(x0, Math.floor(x)); y0 = Math.min(y0, Math.floor(y)); x1 = Math.max(x1, Math.ceil(x)); y1 = Math.max(y1, Math.ceil(y)); }
    x0 -= iw; y0 -= iw; x1 += iw; y1 += iw;
    y1 = Math.max(y1, this.ay + keep);
    const W = x1 - x0 + 1; const H = y1 - y0 + 1; const p = new Pic(W, H);
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : tag[y * w + x]);
    const gat = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : grp[y * w + x]);
    const ink = C(INK); const R = new Map();
    const tones = (t) => { let r = R.get(t); if (!r) { const c = cols[this.tags[t]]; r = c ? (Array.isArray(c) ? c.map(C) : ramp(c, 3, 2).map(C)) : null; R.set(t, r); } return r; };
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const t = at(x, y);
      if (!t) {
        // the outline: within iw of something drawn
        let near = false;
        for (let d = 1; d <= iw && !near; d += 1) near = !!(at(x - d, y) || at(x + d, y) || at(x, y - d) || at(x, y + d) || (d === 1 && iw > 1 && (at(x - 1, y - 1) || at(x + 1, y + 1) || at(x + 1, y - 1) || at(x - 1, y + 1))));
        if (near) p.set(x - x0, y - y0, ink);
        continue;
      }
      const tn = tones(t); if (!tn) continue;
      // ink where this group lies over an earlier one (a limb on the body), 1 px (2 when big)
      const g = gat(x, y); let line = false;
      for (let d = 1; d <= Math.max(1, iw - 1) && !line; d += 1) for (const [a, b] of [[x - d, y], [x + d, y], [x, y - d], [x, y + d]]) { const gg = gat(a, b); if (gg && gg < g && at(a, b)) { line = true; break; } }
      if (line) { p.set(x - x0, y - y0, ink); continue; }
      // lit on the upper left, shaded on the lower right, next to the outside
      let c = tn[3];
      if (tn.length === 6) {
        let lo = false; let hi = false;
        for (let d = 1; d <= rim; d += 1) { if (!at(x + d, y) || !at(x, y + d) || gat(x + d, y) < g || gat(x, y + d) < g) lo = true; if (!at(x - d, y) || !at(x, y - d)) hi = true; }
        if (lo) c = tn[2]; else if (hi) c = tn[4];
      }
      p.set(x - x0, y - y0, c);
    }
    // light without ink, where the body is not (a later streak over an earlier one)
    const scan = (P, fn) => {
      const ys = P.map((q) => q[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) {
        const yc = y + 0.5; const xs = [];
        for (let i = 0; i < P.length; i += 1) { const a = P[i]; const b = P[(i + 1) % P.length]; if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
        xs.sort((q, r) => q - r);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x += 1) fn(x, y);
      }
    };
    if (this.lt) {
      const lm = new Uint8Array(W * H);
      for (const [P, col] of this.lt) {
        const cc = C(col);
        scan(P, (x, y) => { if (x < x0 || y < y0 || x > x1 || y > y1) return; const o = (y - y0) * W + (x - x0); if (p.d[o * 4 + 3] && !lm[o]) return; lm[o] = 1; p.set(x - x0, y - y0, cc); });
      }
    }
    for (const [fx, fy, r, col] of this.fx) {
      const cc = C(col); const R2 = r * r;
      for (let y = Math.floor(fy - r); y <= Math.ceil(fy + r); y += 1) for (let x = Math.floor(fx - r); x <= Math.ceil(fx + r); x += 1) if ((x + 0.5 - fx) ** 2 + (y + 0.5 - fy) ** 2 <= R2) p.set(x - x0, y - y0, cc);
    }
    // behind everything: dust, and light every other fine pixel (where nothing is drawn)
    const free = (x, y) => x >= x0 && y >= y0 && x <= x1 && y <= y1 && !p.d[((y - y0) * W + (x - x0)) * 4 + 3];
    for (const [ux, uy, r, col] of this.ux || []) {
      const cc = C(col); const R2 = r * r;
      for (let y = Math.floor(uy - r); y <= Math.ceil(uy + r); y += 1) for (let x = Math.floor(ux - r); x <= Math.ceil(ux + r); x += 1) if ((x + 0.5 - ux) ** 2 + (y + 0.5 - uy) ** 2 <= R2 && free(x, y)) p.set(x - x0, y - y0, cc);
    }
    for (const [P, col] of this.gl || []) { const cc = C(col); scan(P, (x, y) => { if (!((x + y) & 1) && free(x, y)) p.set(x - x0, y - y0, cc); }); }
    return { pic: p, ax: this.ax - x0, ay: this.ay - y0, top: Math.max(0, body - y0) };
  }
}

// ---------- the bipeds: Bigfoot and the Yeti ----------
function biped(id, frame, f) {
  const c = CHASERS[id]; const pal = c.pal; const yeti = id === 'yeti';
  const P = new Paint(f, 60, 64, 30, 56);
  const fur = 'fur'; const dark = 'dark'; const sole = 'sole'; const palm = 'palm';
  const cols = { fur: pal.fur, dark: pal.dark, sole: yeti ? '#9fb3ee' : '#e0b48a', palm: pal.face, horn: pal.horn || '#e9d8b4', tuft: pal.fur, streak: mix(pal.fur, pal.dark, 0.55), toe: yeti ? '#7f95dd' : '#b48058' };
  const run = frame === 'run0' || frame === 'run1'; const st = frame === 'run1' ? -1 : 1;
  // the head from behind: round (the yeti, with horns and a tuft) or a cone (Bigfoot)
  const head = (hx, hy, s = 1) => {
    P.group();
    if (yeti) {
      for (const sd of [-1, 1]) { P.limb(hx + sd * 4.5 * s, hy - 3.5 * s, hx + sd * 8.5 * s, hy - 7 * s, 1.5 * s, 1.1 * s, 'horn'); P.limb(hx + sd * 8.5 * s, hy - 7 * s, hx + sd * 8.8 * s, hy - 10.5 * s, 1.1 * s, 0.6 * s, 'horn'); }
      P.group();
    }
    if (!yeti) P.ell(hx, hy - 4.2 * s, 4.2 * s, 4.8 * s, fur);
    P.ell(hx, hy, 7 * s, 6.6 * s, fur);
    if (yeti) for (const [dx, h] of [[-1.6, 2.2], [0, 3], [1.6, 2]]) P.limb(hx + dx * s, hy - 5.6 * s, hx + dx * 1.4 * s, hy - (5.6 + h) * s, 1 * s, 0.4 * s, 'tuft');
    // ears just showing (Bigfoot), the fur's lie on the back of the head
    if (!yeti) { P.group(); for (const sd of [-1, 1]) P.ell(hx + sd * 6.8 * s, hy + 0.6 * s, 1.3 * s, 1.7 * s, fur); }
    P.stroke(hx - 2.5 * s, hy + 1 * s, hx - 1.5 * s, hy + 4 * s, 0.5, 'streak', [fur]).stroke(hx + 2.5 * s, hy + 1 * s, hx + 1.5 * s, hy + 4 * s, 0.5, 'streak', [fur]);
  };
  // the body: a big shaggy back, a darker stripe of fur down it, tufts at the sides
  const body = (bx, by, rx, ry) => {
    P.group();
    P.ell(bx, by, rx, ry, fur);
    for (let a = 0.15; a < Math.PI - 0.1; a += 0.42) for (const sd of [-1, 1]) P.ell(bx + sd * Math.cos(a - 0.2) * rx * 0.98, by + Math.sin(a) * ry * 0.92 - 1, 1.8, 1.5, fur);
    for (let k = 0; k < 7; k += 1) {
      const u = (k + 0.5) / 7; const yy = by - ry * 0.75 + u * ry * 1.5; const xx = bx + Math.sin(k * 2.1) * rx * 0.55;
      P.stroke(xx, yy, xx + (k % 2 ? 1 : -1) * 1.2, yy + 2.6, 0.55, 'streak', [fur]);
    }
  };
  // a leg with its foot: planted (the heel) or kicked back (the big sole toward you)
  const leg = (hx, hy, fx, fy, up) => {
    P.group();
    P.limb(hx, hy, fx, fy - (up ? 1 : 2), 3.6, 3.2, fur);
    if (up) { P.group(); P.ell(fx, fy, 4, 3, sole); for (let k = -1; k <= 1; k += 1) P.ell(fx + k * 2.2, fy - 2.4, 1.1, 0.9, 'toe'); } else P.ell(fx, fy - 1.2, 3.6, 1.6, dark);
  };
  // an arm and its big hand (the back of the hand: fur; a palm when it is up and open)
  const arm = (sx, sy, hx, hy, open = false) => {
    P.group(); P.limb(sx, sy, hx, hy, 3.2, 2.8, fur);
    P.group(); P.ell(hx, hy + 0.6, 3.1, 2.8, open ? palm : fur);
    if (open) for (let k = -1; k <= 1; k += 1) P.limb(hx + k * 1.8, hy - 1.5, hx + k * 2.6, hy - 4, 0.9, 0.7, palm);
  };
  if (run) {
    // the far arm swings forward behind the body, the near one back toward you; the legs by turns
    arm(-9 * st, -27, -12.5 * st, -21, false);
    leg(-5 * st, -12, -6 * st, -1, false);
    leg(5 * st, -12, 6.5 * st, -5, true);
    body(0, -21, 12, 12.5);
    head(0, -34);
    arm(9 * st, -28, 14 * st, -15, false);
  } else if (frame === 'lunge') {
    // the belly slide: flat out up the lane, arms out in front, the soles kicking toward you, spray;
    // all of it within LUNGE_HW of its middle (as wide as its lane and a ski each side)
    for (const sd of [-1, 1]) arm(sd * 6, -13, sd * 5, -25, false);
    head(0, -15, 0.85);
    P.group(); P.ell(0, -7, 12.5, 7.5, fur);
    for (let k = 0; k < 6; k += 1) P.stroke(-9 + k * 3.6, -11 + (k % 2), -8 + k * 3.6, -7 + (k % 2), 0.55, 'streak', [fur]);
    for (const sd of [-1, 1]) { P.group(); P.ell(sd * 6, -2.5, 4.4, 3.2, sole); for (let k = -1; k <= 1; k += 1) P.ell(sd * 6 + k * 2.3, -5.2, 1.1, 0.9, 'toe'); }
    for (const [dx, dy, r] of [[-12.6, -1, 0.8], [-13, -3.6, 0.6], [-12.4, 1, 0.5], [12.6, -1, 0.8], [13, -3.6, 0.6], [12.4, 1, 0.5]]) P.float(dx, dy, r, '#ffffff');
  } else if (frame === 'rise') {
    // it rears up behind the buddy: tall, arms up and wide, hands open
    for (const sd of [-1, 1]) leg(sd * 6, -13, sd * 8, -1, false);
    body(0, -23, 13, 13.5);
    head(0, -37, 1.05);
    for (const sd of [-1, 1]) arm(sd * 10, -30, sd * 20, -44, true);
  } else {
    // tired: bent over, arms hanging, its head drooping in front of its shoulders; puffs of breath
    head(0, -25, 0.9);
    for (const sd of [-1, 1]) leg(sd * 6, -10, sd * 7.5, -1, false);
    body(0, -16, 13, 10.5);
    for (const sd of [-1, 1]) arm(sd * 11, -21, sd * 15, -5, false);
    for (const [dx, dy, r] of [[-9, -37, 1.6], [-11.5, -40, 1.1], [8, -38, 1.3], [10, -41.5, 0.9]]) P.float(dx, dy, r, '#ffffff').float(dx + r * 0.3, dy + r * 0.3, r * 0.55, '#dbe4ff');
  }
  return P.pic(cols);
}

// ---------- the Lava flow: a moving front with a crest ----------
function lava(frame, f) {
  const P = new Paint(f, 64, 52, 32, 44);
  const one = (c) => [c, c, c, c, c, c];
  const cols = { main: '#f76707', low: '#c92a2a', crest: one('#ffd43b'), lip: one('#ff922b'), crust: '#55585e', crack: one('#ffe066'), hot: one('#fff3bf'), cool: '#7a4a3a' };
  const ph = frame === 'run1' ? 1 : 0; const tired = frame === 'tired'; const lunge = frame === 'lunge'; const rise = frame === 'rise';
  // its peaks across the hill (the side view's lumps, seen from behind): [x, height, half width]. Its
  // lunge is a tongue of it shooting up the lane: as wide as the lane and a ski each side (LUNGE_HW),
  // crest, drips, embers and heat included
  const k = rise ? 1.35 : tired ? 0.55 : 1;
  const peaks = lunge ? [[-5.5, 10, 5.5], [0.5, 14, 6.5], [6.5, 9.5, 5]] : [[-14 - ph, 12 + ph * 1.5, 8], [-1, 18 - ph, 9], [12 + ph, 14 + ph, 8], [21, 7, 5], [-22, 6, 4.5]];
  const half = lunge ? 11.5 : 25;
  const hAt = (x) => {
    let h = Math.abs(x) < half - 2 ? (lunge ? 4 : 5) : 0;
    for (const [c, hh, hw] of peaks) { const d = (x - c) / hw; if (Math.abs(d) < 1) h = Math.max(h, hh * k * (1 - d * d) ** (tired ? 0.9 : 0.6)); }
    return h > 0 ? h + Math.sin(x * 1.3 + ph * 2) * 0.35 : 0;
  };
  P.group();
  P.column(-half, half, hAt, 'main');
  // the colours by depth under the top: the crest's glowing rim, the hot body, the darker foot
  P.retag((gx, gy, d, h) => {
    if (tired) return d < 0.9 ? 'lip' : gy > -h * 0.45 ? 'low' : null;
    if (d < 0.9) return 'crest';
    if (d < 1.9) return 'lip';
    return gy > -Math.min(4, h * 0.4) ? 'low' : null;
  });
  // crust: dark plates riding the slopes below the crest (tired: nearly all of it)
  const plates = tired ? [[-17, 2.6, 4], [-9, 3.4, 4.5], [0, 4.6, 5], [9, 3.6, 4.5], [17, 2.4, 4]] : lunge ? [[-6, 4.5, 2.2], [2.5, 7.5, 2.4], [7, 3.5, 1.8], [-1.5, 2.2, 1.5]] : [[-17 + ph, 5, 2.6], [-6, 8 - ph, 3], [5 + ph, 9, 2.8], [15, 6 + ph, 2.4], [-11, 2.6, 2], [9, 3, 2.2]];
  for (const [x, y, w] of plates) P.blob(x, -y * (rise ? 1.25 : 1), w, w * 0.55, 'crust', ['main', 'low', 'lip']);
  // cracks of fire, branching up from the foot; its hottest hearts
  const cracks = lunge ? [[-8.5, -7, -6], [-3.5, -3, -9], [1, 2, -12], [5, 4.5, -8], [9, 8, -5]] : [[-18, -15, -8], [-8, -6, -13], [2, 4, -16], [11, 9, -12], [19, 17, -6]];
  const fork = lunge ? 1.5 : 3;
  cracks.forEach(([x0, x1, top], i) => {
    if (tired && i % 2) return;
    const T = top * k; const xm = (x0 + x1) / 2 + (i % 2 ? 1 : -1) * (lunge ? 0.8 : 1.5) + ph * 0.7;
    P.stroke(x0, -0.5, xm, T * 0.5, 0.7, 'crack', ['main', 'low']).stroke(xm, T * 0.5, x1, T * 0.85, 0.6, 'crack', ['main', 'low']);
    if (!tired) P.stroke(xm, T * 0.5, xm + (i % 2 ? -fork : fork), T * 0.62, 0.5, 'crack', ['main', 'low']);
  });
  if (!tired) for (const [x, hh] of peaks.slice(0, 3)) P.blob(x, -hh * k * 0.55, 1.2, 0.9, 'hot', ['main', 'crack']);
  if (tired) for (const [x, y] of [[-12, 1.6], [6, 2]]) P.blob(x, -y, 1.4, 0.8, 'lip', ['crust', 'low', 'main']);
  // drips off its sides, embers popping off the crest, smoke
  if (!tired) for (const sd of [-1, 1]) P.float(sd * (half - 1.5), -2 - ph, 0.9, '#ff922b');
  const embers = rise ? [[-12, -24, 0.9], [2, -30, 1.1], [13, -25, 0.8], [-4, -27, 0.7], [19, -15, 0.6]] : lunge ? [[-6, -16, 0.7], [5, -17.5, 0.7], [0.5, -20, 0.6]] : tired ? [] : [[-10 + ph * 3, -19 - ph, 0.8], [5 - ph * 2, -22 + ph, 0.7], [15, -18 - ph * 2, 0.6]];
  for (const [x, y, r] of embers) P.float(x, y, r, '#ffd43b').float(x, y + r * 1.5, r * 0.55, '#ff6a00');
  const smoke = tired ? [[-5, -11, 2], [-2.5, -15, 1.6], [6, -10, 1.8], [8, -14.5, 1.3]] : rise ? [[-17, -20, 1.6], [18, -19, 1.5]] : lunge ? [[-9.5, -14, 1.1], [9.5, -13, 1]] : [[-17, -12 - ph, 1.2], [18, -11 + ph, 1.1]];
  for (const [x, y, r] of smoke) P.float(x, y, r, '#868e96').float(x - r * 0.3, y - r * 0.3, r * 0.55, '#adb5bd');
  // the lunge: streaks of heat beside it, the way it shoots
  if (lunge) for (const sd of [-1, 1]) for (let j = 0; j < 3; j += 1) P.float(sd * (12 + j * 0.5), -4.5 - j * 2.6, 0.55, j % 2 ? '#ffd43b' : '#ff922b');
  return P.pic(cols);
}

const flat = (c) => [c, c, c, c, c, c];
const PUFFS = [[-9, -37, 1.6], [-11.5, -40, 1.1], [8, -38, 1.3], [10, -41.5, 0.9]];
const puffs = (P, dy = 0, at = PUFFS, cols = ['#ffffff', '#dbe4ff']) => { for (const [dx, y, r] of at) P.float(dx, y + dy, r, cols[0]).float(dx + r * 0.3, y + dy + r * 0.3, r * 0.55, cols[1]); };

// ---------- the big gorilla (Mudslide Gully): its silver saddle, its crest, on its knuckles ----------
function gorilla(frame, f) {
  const pal = CHASERS.gorilla.pal;
  const P = new Paint(f, 64, 66, 32, 58);
  const cols = { fur: pal.fur, dark: pal.dark, silver: pal.silver, skin: pal.face, knuck: mix(pal.face, pal.silver, 0.35), hair: mix(pal.fur, pal.silver, 0.4), grey: mix(pal.silver, pal.fur, 0.45) };
  const run = frame === 'run0' || frame === 'run1'; const st = frame === 'run1' ? -1 : 1;
  // the head from behind: round, the crest on top
  const head = (hx, hy, s = 1) => {
    P.group();
    P.ell(hx, hy - 4.4 * s, 3.2 * s, 3.7 * s, 'fur');
    P.ell(hx, hy, 6 * s, 5.5 * s, 'fur');
    P.stroke(hx - 1.8 * s, hy - 5.5 * s, hx - 1.4 * s, hy - 1.5 * s, 0.5, 'hair', ['fur']).stroke(hx + 1.8 * s, hy - 5.5 * s, hx + 1.4 * s, hy - 1.5 * s, 0.5, 'hair', ['fur']);
  };
  // the back: broad shoulders, the silver saddle across the small of it
  const body = (bx, by, rx, ry) => {
    P.group();
    P.ell(bx, by, rx, ry, 'fur');
    for (const sd of [-1, 1]) P.ell(bx + sd * rx * 0.55, by - ry * 0.55, rx * 0.5, ry * 0.5, 'fur');
    P.blob(bx, by + ry * 0.22, rx * 0.74, ry * 0.52, 'silver', ['fur']);
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k += 1) P.stroke(bx + sd * rx * (0.12 + k * 0.2), by + ry * (0.08 + k * 0.1), bx + sd * rx * (0.2 + k * 0.2), by + ry * (0.38 + k * 0.1), 0.5, 'grey', ['silver']);
    for (let k = 0; k < 4; k += 1) { const xx = bx + (k - 1.5) * rx * 0.42; P.stroke(xx, by - ry * 0.78, xx + (k < 2 ? -1 : 1), by - ry * 0.45, 0.5, 'hair', ['fur']); }
  };
  // an arm, long and thick, and its fist (knuckles down on the ground, or up)
  const arm = (sx, sy, hx, hy, up = false, r = 3.4) => {
    P.group(); P.limb(sx, sy, hx, hy, 4, 3.3, 'fur');
    P.stroke(sx, sy + 1, (sx + hx) / 2, (sy + hy) / 2 + 1, 0.5, 'hair', ['fur']);
    P.group(); P.ell(hx, hy, r, r * 0.88, 'dark');
    for (let k = -1; k <= 1; k += 1) P.blob(hx + k * r * 0.47, hy + (up ? -1 : 1) * r * 0.62, 0.9, 0.7, 'knuck', ['dark']);
  };
  const leg = (hx, hy, fx, fy, up) => {
    P.group(); P.limb(hx, hy, fx, fy - (up ? 1 : 2), 3.8, 3.4, 'fur');
    if (up) { P.group(); P.ell(fx, fy, 4, 2.8, 'skin'); for (let k = -1; k <= 1; k += 1) P.ell(fx + k * 2.1, fy - 2.3, 1, 0.85, 'knuck'); } else P.ell(fx, fy - 1.2, 3.8, 1.6, 'dark');
  };
  if (run) {
    // on its knuckles: hunched, the head low between its shoulders, the arms by turns
    head(0, -33);
    arm(-11 * st, -25, -15.5 * st, -7);
    leg(-5 * st, -11, -6 * st, -1, false);
    leg(5 * st, -11, 6.5 * st, -4, true);
    body(0, -20, 13, 11);
    arm(11 * st, -25, 16 * st, -2);
  } else if (frame === 'lunge') {
    // the charge: low, its arms planted either side, the soles kicking toward you, mud flying; all of it
    // within LUNGE_HW of its middle
    head(0, -21, 0.85);
    P.group(); P.ell(0, -11, 10.5, 8.5, 'fur'); for (const sd of [-1, 1]) P.ell(sd * 5.5, -15.5, 5, 4.5, 'fur');
    P.blob(0, -10, 6.2, 3.8, 'silver', ['fur']);
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k += 1) P.stroke(sd * (1.5 + k * 2.4), -10.5 + k * 0.4, sd * (2.4 + k * 2.4), -7.8 + k * 0.4, 0.5, 'grey', ['silver']);
    for (const sd of [-1, 1]) arm(sd * 8, -15, sd * 9.2, -3.5, false, 2.8);
    for (const sd of [-1, 1]) { P.group(); P.ell(sd * 4.5, -2.5, 3.6, 2.7, 'skin'); for (let k = -1; k <= 1; k += 1) P.ell(sd * 4.5 + k * 1.9, -4.8, 0.95, 0.8, 'knuck'); }
    for (const [dx, dy, r] of [[-12.4, -1.5, 0.8], [-12.6, -4.5, 0.6], [-11.8, -7, 0.5], [12.4, -1.5, 0.8], [12.6, -4.5, 0.6], [11.8, -7, 0.5]]) P.float(dx, dy, r, '#8a6a4a');
  } else if (frame === 'rise') {
    // it rears up behind the buddy: tall, its fists up high
    for (const sd of [-1, 1]) leg(sd * 6, -13, sd * 8, -1, false);
    body(0, -25, 13.5, 13.5);
    head(0, -40, 1.05);
    for (const sd of [-1, 1]) arm(sd * 11, -33, sd * 20, -46, true, 3.6);
  } else {
    // tired: slumped, its knuckles on the ground, its head hanging; puffs
    head(0, -25, 0.9);
    for (const sd of [-1, 1]) leg(sd * 6, -10, sd * 7.5, -1, false);
    body(0, -16, 13, 10.5);
    for (const sd of [-1, 1]) arm(sd * 11.5, -21, sd * 15, -3);
    puffs(P, 2);
  }
  return P.pic(cols);
}

// ---------- the giant gummy bear (Rainbow Slide): see-through and shiny, round ears, a wobble ----------
function gummy(frame, f) {
  const pal = CHASERS.gummy.pal;
  const P = new Paint(f, 60, 64, 30, 56);
  const cols = { gum: pal.fur, core: mix(pal.fur, pal.face, 0.35), sole: pal.face, gloss: flat('#ffffff'), glint: flat(mix(pal.face, '#ffffff', 0.55)) };
  const run = frame === 'run0' || frame === 'run1'; const st = frame === 'run1' ? -1 : 1;
  const ON = ['gum', 'core'];
  // its shine: a long glint and a dot, on the upper left of each round part
  const shine = (x, y, s = 1) => { P.blob(x, y, 1.5 * s, 0.8 * s, 'gloss', ON).blob(x + 1.9 * s, y + 1.3 * s, 0.5 * s, 0.5 * s, 'gloss', ON).blob(x - 0.6 * s, y + 1.8 * s, 0.6 * s, 1 * s, 'glint', ON); };
  const head = (hx, hy, s = 1) => {
    P.group(); for (const sd of [-1, 1]) P.ell(hx + sd * 5.2 * s, hy - 5.2 * s, 2.7 * s, 2.6 * s, 'gum');
    for (const sd of [-1, 1]) P.blob(hx + sd * 5.2 * s - 0.6 * s, hy - 5.8 * s, 0.6 * s, 0.6 * s, 'gloss', ON);
    P.group(); P.ell(hx, hy, 7.2 * s, 6.4 * s, 'gum');
    shine(hx - 3.6 * s, hy - 3 * s, s);
  };
  const body = (bx, by, rx, ry) => {
    P.group(); P.ell(bx, by, rx, ry, 'gum'); P.ell(bx, by + ry * 0.25, rx * 1.06, ry * 0.75, 'gum');
    P.blob(bx + rx * 0.3, by + ry * 0.35, rx * 0.42, ry * 0.4, 'core', ['gum']);
    shine(bx - rx * 0.52, by - ry * 0.45, 1.1);
    P.group(); P.ell(bx, by + ry * 0.74, 1.9, 1.7, 'gum'); P.blob(bx - 0.6, by + ry * 0.74 - 0.6, 0.45, 0.45, 'gloss', ON); // its little tail
  };
  const arm = (sx, sy, hx, hy) => { P.group(); P.limb(sx, sy, hx, hy, 3.4, 3.2, 'gum'); };
  const leg = (hx, hy, fx, fy, up) => {
    P.group(); P.limb(hx, hy, fx, fy - (up ? 1 : 3.4), 4, 3.8, 'gum');
    if (up) { P.group(); P.ell(fx, fy, 3.8, 2.8, 'sole'); P.blob(fx - 1.4, fy - 1, 0.6, 0.5, 'gloss', ['sole']); }
  };
  if (run) {
    // its run wobbles: tall and narrow, then short and wide
    const [rx, ry, d] = st > 0 ? [10, 12, 0] : [11.2, 10.8, 1];
    arm(-8.5 * st, -24 + d, -12.5 * st, -19);
    leg(-5 * st, -9, -5.5 * st, -1, false);
    leg(5 * st, -9, 6 * st, -4, true);
    body(0, -19 + d * 0.5, rx, ry);
    head(0, -34 + d * 1.5);
    arm(8.5 * st, -25 + d, 13 * st, -16);
  } else if (frame === 'lunge') {
    // the wobble slide: flat out up the lane, arms out in front, the soles toward you, spray; within LUNGE_HW
    for (const sd of [-1, 1]) arm(sd * 6, -13, sd * 5.5, -24);
    head(0, -15, 0.85);
    P.group(); P.ell(0, -7, 12.5, 7.5, 'gum'); P.blob(3.5, -5, 6, 3.2, 'core', ['gum']); shine(-7, -10, 1);
    P.group(); P.ell(0, -3.4, 1.9, 1.7, 'gum');
    for (const sd of [-1, 1]) { P.group(); P.ell(sd * 6, -2.5, 4.4, 3.2, 'sole'); P.blob(sd * 6 - 1.5, -3.5, 0.7, 0.5, 'gloss', ['sole']); }
    for (const [dx, dy, r] of [[-12.6, -1, 0.8], [-13, -3.6, 0.6], [-12.4, 1, 0.5], [12.6, -1, 0.8], [13, -3.6, 0.6], [12.4, 1, 0.5]]) P.float(dx, dy, r, '#ffffff');
  } else if (frame === 'rise') {
    // it rears up, stretched tall, its stubby arms up
    for (const sd of [-1, 1]) leg(sd * 5.5, -10, sd * 7, -1, false);
    body(0, -22, 11, 13);
    head(0, -39, 1.08);
    for (const sd of [-1, 1]) arm(sd * 9, -28, sd * 16, -40);
  } else {
    // so wobbly: squashed wide and low, sagging into a puddle of itself, its arms hanging
    P.group(); P.ell(0, -1, 15.5, 2, 'gum');
    for (const sd of [-1, 1]) leg(sd * 6, -7, sd * 9, -1, false);
    body(0, -10, 13.5, 9.5);
    head(0, -23, 0.95);
    for (const sd of [-1, 1]) arm(sd * 11, -15, sd * 14, -4);
    puffs(P, 7, PUFFS, ['#ffffff', '#d3f9d8']);
  }
  return P.pic(cols);
}

// ---------- the dragons (Castle Hill; the ice dragon in the winter): wings from behind ----------
function dragon(id, frame, f) {
  const pal = CHASERS[id].pal; const ice = id === 'icedragon';
  const P = new Paint(f, 76, 74, 38, 64);
  const cols = { scale: pal.scale, dim: mix(pal.scale, INK, 0.3), wing: pal.wing, bone: mix(pal.wing, INK, 0.42), spike: pal.horn, horn: pal.horn, sole: pal.belly, claw: flat('#ffffff') };
  const run = frame === 'run0' || frame === 'run1'; const st = frame === 'run1' ? -1 : 1;
  const breath = ice ? ['#66d9e8', '#e3fafc'] : ['#ff922b', '#ffd43b'];
  // a wing (sd: its side): the arm from the shoulder (root) to the wrist, fingers out to the trailing
  // edge's points, the skin between them scalloped, a claw at the wrist
  const wing = (sd, root, wrist, tip, fingers, low) => {
    const S = ([x, y]) => [sd * x, y];
    P.group();
    const edge = [tip, ...fingers, low]; const pts = [root, wrist, tip];
    for (let i = 0; i + 1 < edge.length; i += 1) {
      const a = edge[i]; const b = edge[i + 1]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pts.push([m[0] + (wrist[0] - m[0]) * 0.22, m[1] + (wrist[1] - m[1]) * 0.22], b);
    }
    P.poly(pts.map(S), 'wing');
    const R = S(root); const W = S(wrist);
    P.limb(R[0], R[1], W[0], W[1], 1.4, 1.1, 'bone');
    for (const q of [tip, ...fingers]) { const Q = S(q); P.limb(W[0], W[1], Q[0], Q[1], 0.85, 0.4, 'bone'); }
    P.group(); P.limb(W[0], W[1], W[0] + sd * 0.6, W[1] - 2.6, 0.9, 0.35, 'horn');
  };
  // the spikes down its spine, the scales on its back
  const spine = (y0, y1, n, s = 1) => { P.group(); for (let i = 0; i < n; i += 1) { const y = y0 + ((y1 - y0) * i) / (n - 1); const w = 1.7 * s * (1 - i / (n * 1.8)); P.poly([[-w, y + 0.4 * w], [0, y - 2.2 * w], [w, y + 0.4 * w]], 'spike'); } };
  const scales = (bx, by, rx, ry) => { for (let j = 0; j < 4; j += 1) for (let i = -2; i <= 2; i += 1) P.blob(bx + (i + (j % 2) * 0.5 - 0.25) * rx * 0.38, by - ry * 0.45 + j * ry * 0.3, 0.9, 0.5, 'dim', ['scale']); };
  const body = (bx, by, rx, ry) => { P.group(); P.ell(bx, by, rx, ry, 'scale'); P.ell(bx, by + ry * 0.45, rx * 1.1, ry * 0.62, 'scale'); scales(bx, by, rx, ry); };
  const head = (hx, hy, s = 1, neck = 0) => {
    if (neck) { P.group(); P.limb(hx, hy + neck, hx, hy + 2, 3.2 * s, 2.8 * s, 'scale'); }
    P.group();
    for (const sd of [-1, 1]) { P.limb(hx + sd * 2.6 * s, hy - 3 * s, hx + sd * 6 * s, hy - 7.5 * s, 1.3 * s, 0.9 * s, 'horn'); P.limb(hx + sd * 6 * s, hy - 7.5 * s, hx + sd * 6.3 * s, hy - 10.5 * s, 0.9 * s, 0.4 * s, 'horn'); }
    for (const sd of [-1, 1]) P.poly([[hx + sd * 4.4 * s, hy - 1.6 * s], [hx + sd * 9.4 * s, hy - 3.6 * s], [hx + sd * 5 * s, hy + 2.2 * s]], 'wing');
    P.group(); P.ell(hx, hy, 5.4 * s, 4.8 * s, 'scale');
    for (const [dx, dy] of [[-2, 1.2], [1.6, 1.6], [0, -1.4]]) P.blob(hx + dx * s, hy + dy * s, 0.8, 0.5, 'dim', ['scale']);
  };
  const leg = (hx, hy, fx, fy, up) => {
    P.group(); P.limb(hx, hy, fx, fy - 2, 3.7, 2.8, 'scale');
    if (up) { P.group(); P.ell(fx, fy, 3.6, 2.6, 'sole'); for (let k = -1; k <= 1; k += 1) P.ell(fx + k * 2, fy - 2.5, 0.75, 0.9, 'claw'); } else P.ell(fx, fy - 1, 3.4, 1.5, 'dim');
  };
  // its tail lying along the snow to one side, the spade at its end
  const tail = (sd, y0 = -9) => {
    P.group(); P.limb(0, y0, sd * 1.2, -2.6, 3, 2.6, 'scale'); P.limb(sd * 1.2, -2.6, sd * 8, -1.5, 2.6, 1.8, 'scale'); P.limb(sd * 8, -1.5, sd * 13, -2.6, 1.8, 1.2, 'scale');
    P.group(); P.poly([[sd * 12.4, -4.8], [sd * 17.6, -2.7], [sd * 12.4, -0.6], [sd * 13.8, -2.7]], 'wing');
  };
  if (run) {
    // up on its back legs, its wings beating (up, then down), its tail swinging
    leg(-5 * st, -11, -6 * st, -1, false);
    leg(5 * st, -11, 6.5 * st, -4, true);
    body(0, -19, 9, 10.5);
    spine(-28, -11, 5);
    const W = st > 0 ? [[4.5, -27], [13, -40], [25, -46], [[24, -33], [17, -25]], [7.5, -19]] : [[4.5, -27], [14.5, -31], [27, -23], [[21, -16], [14, -13]], [7, -17]];
    for (const sd of [-1, 1]) wing(sd, ...W);
    head(0, -34, 1, 6);
    tail(-st);
  } else if (frame === 'lunge') {
    // the swoop: flying low up its lane, its wings swept back, its head reaching ahead, a puff of fire
    // (frost) ahead of it; all within LUNGE_HW of its middle
    head(0, -21, 0.75, 7);
    P.group(); P.ell(0, -9, 8, 6.5, 'scale'); scales(0, -9, 8, 6.5);
    spine(-14, -5, 4, 0.8);
    for (const sd of [-1, 1]) wing(sd, [3.5, -12], [10.2, -17.5], [12, -5], [[9.6, -5.4], [7.2, -6.4]], [4.8, -7]);
    P.group(); P.limb(0, -5, 0, -2, 2.6, 1.6, 'scale'); P.group(); P.poly([[-2.3, -2.4], [2.3, -2.4], [0, 0]], 'wing');
    for (const [dx, dy, r] of [[0, -28, 1.5], [-1.7, -31, 1.1], [1.5, -32.5, 0.9]]) P.float(dx, dy, r, breath[0]).float(dx - r * 0.25, dy + r * 0.2, r * 0.55, breath[1]);
    for (const sd of [-1, 1]) for (let j = 0; j < 3; j += 1) P.float(sd * 12.6, -9 - j * 3.4, 0.5, '#ffffff');
  } else if (frame === 'rise') {
    // it rears up behind the buddy: its wings spread wide and high
    for (const sd of [-1, 1]) leg(sd * 6, -12, sd * 8, -1, false);
    body(0, -23, 10, 12.5);
    spine(-34, -13, 6);
    for (const sd of [-1, 1]) wing(sd, [5, -32], [16, -47], [30, -55], [[30, -39], [22, -29]], [8.5, -22]);
    head(0, -42, 1.05, 7);
    tail(1);
  } else {
    // tired: its wings drooping to the snow, its head hanging; puffs of smoke (frost)
    head(0, -26, 0.9);
    for (const sd of [-1, 1]) leg(sd * 6, -9, sd * 7.5, -1, false);
    body(0, -14, 10, 9.5);
    spine(-23, -8, 4);
    for (const sd of [-1, 1]) wing(sd, [5, -21], [12, -18], [22, -2], [[16, -1.5], [11, -2.5]], [7, -8]);
    tail(1, -6);
    puffs(P, 4, PUFFS.map(([x, y, r]) => [x * 0.5, y, r]), ice ? ['#e7f5ff', '#a5d8ff'] : ['#dee2e6', '#adb5bd']);
  }
  return P.pic(cols);
}

// ---------- the shark (Reef Slope): its fin and its back, cutting through ----------
function shark(frame, f) {
  const pal = CHASERS.shark.pal;
  const P = new Paint(f, 64, 64, 32, 56);
  const cols = { back: pal.main, top: pal.dark, fin: pal.fin, lit: mix(pal.fin, '#ffffff', 0.32), churn: '#eef3f8', gill: pal.dark };
  const ph = frame === 'run1' ? 1 : 0;
  // its back, half out of the snow, darker along the top
  const back = (rx, ry) => {
    P.group(); P.column(-rx, rx, (x) => { const u = x / rx; return Math.abs(u) < 1 ? ry * Math.sqrt(1 - u * u) : 0; }, 'back');
    P.retag((gx, gy, d) => (d < 1.7 ? 'top' : null));
  };
  // its dorsal fin, turned a little as it swims (sd: the side its front edge is on): the front edge bowed,
  // the back edge hollow, lit along the front
  const fin = (sd, h, lean, base, s = 1, x0 = 0) => {
    const U = [[6.4, 0], [5.8, -0.25], [3.8, -0.55], [0.8, -0.82], [-3 - lean, -1], [-2.6 - lean * 0.8, -0.8], [-2.2 - lean * 0.45, -0.52], [-2.6, -0.26], [-4.2, 0]];
    P.group(); P.poly(U.map(([u, v]) => [x0 + sd * u * s, base + v * h]), 'fin');
    P.retag((gx, gy) => { const t = (base - gy) / h; return sd * (gx - x0) > (1.6 - t * (4.6 + lean)) * s ? 'lit' : null; });
  };
  // the snow it throws up either side as it cuts through
  const churn = (half, hh, in0 = 5) => {
    P.group(); P.column(-half, half, (x) => { const a = Math.abs(x); if (a < in0) return 0; const u = (a - in0) / (half - in0); return u >= 1 ? 0 : hh * Math.sin(Math.PI * u) ** 0.7 + Math.sin(x * 1.7 + ph * 2) * 0.35; }, 'churn');
  };
  const tailfin = (sw, s = 1) => fin(sw, 8 * s, 0.6, -0.8, 0.42 * s);
  const spray = (at) => { for (const [x, y, r] of at) P.float(x, y, r, '#ffffff').float(x + r * 0.3, y + r * 0.3, r * 0.5, '#d0ebff'); };
  if (frame === 'run0' || frame === 'run1') {
    // weaving: its fin turns one way, then the other, its tail swishing
    const sd = ph ? -1 : 1;
    back(9, 6);
    fin(sd, 20, 1 + ph * 0.5, -5);
    churn(16, 4.5);
    tailfin(-sd);
    spray([[-9 + ph, -9, 0.8], [-11.5, -6.5 - ph, 0.6], [9.5 - ph, -8.5, 0.8], [12, -5.5 + ph, 0.6], [-14.5, -3, 0.5], [14.5, -3.5, 0.5]]);
  } else if (frame === 'lunge') {
    // the chomp: it shoots up its lane, its back low, its fin raked, the snow thrown up in a V; within LUNGE_HW
    back(8, 4.5);
    fin(1, 14, 2.5, -3.8, 0.9);
    churn(12.4, 6.5, 4.5);
    tailfin(0.5, 0.8);
    spray([[-11, -8.5, 0.7], [-12.4, -5, 0.6], [-9, -11.5, 0.6], [11, -8.5, 0.7], [12.4, -5, 0.6], [9, -11.5, 0.6]]);
  } else if (frame === 'rise') {
    // it bursts up out of the snow onto its tail: its back to you, its fins out, a splash
    P.group(); for (const sd of [-1, 1]) P.poly([[sd * 5.5, -25], [sd * 17.5, -15.5], [sd * 15.5, -13.5], [sd * 6, -18]], 'fin');
    P.group(); P.ell(0, -27, 7.5, 17, 'back'); P.retag((gx) => (Math.abs(gx) < 4.6 ? 'top' : null));
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i += 1) P.stroke(sd * 6, -35 + i * 1.8, sd * 5.2, -33.5 + i * 1.8, 0.45, 'gill', ['back', 'top']);
    P.group(); P.poly([[-2.6, -21], [0, -35], [2.6, -21], [0, -18]], 'fin'); P.retag((gx) => (gx < 0 ? 'lit' : null));
    P.group(); P.limb(0, -11, 0, -5, 3, 2, 'back'); for (const sd of [-1, 1]) P.limb(0, -5, sd * 7.5, -1.8, 2.2, 0.8, 'fin');
    churn(18, 6, 4);
    spray([[-13, -14, 1], [-16.5, -9, 0.8], [13, -15, 1], [16.5, -10, 0.8], [-8.5, -19, 0.7], [9, -20, 0.7], [-19, -4, 0.6], [19, -4.5, 0.6]]);
  } else {
    // so sleepy: low, its fin flopped over, the snow calm; a few bubbles going up
    back(9, 4.5);
    P.group(); P.poly([[-3, -3.5], [-2.2, -10], [0.4, -15], [4, -16.8], [7, -15.8], [9.6, -11.4], [7.2, -13.2], [4.6, -13.4], [2.6, -11.4], [2.2, -7.5], [3, -3.5]], 'fin');
    P.retag((gx, gy) => (gy < -12 - gx * 0.25 ? 'lit' : null));
    churn(14, 2.6);
    tailfin(0.3, 0.8);
    for (const [x, y, r] of [[-3.5, -18, 0.9], [-2, -21.5, 0.7], [-0.5, -24.5, 0.5]]) P.float(x, y, r, '#ffffff').float(x + r * 0.35, y + r * 0.35, r * 0.45, '#d0ebff');
  }
  return P.pic(cols);
}

// ---------- the bison stampede (Red Rock Dunes): a rump, a hump and horns; one, and dust for the herd ----------
function bison(frame, f) {
  const pal = CHASERS.bison.pal;
  const P = new Paint(f, 66, 68, 33, 60);
  const cols = { cape: pal.fur, dark: pal.dark, coat: pal.silver, hoof: pal.hoof, horn: pal.horn, tip: mix(pal.horn, pal.hoof, 0.6), shag: mix(pal.fur, pal.dark, 0.6), crease: mix(pal.silver, pal.fur, 0.5) };
  const run = frame === 'run0' || frame === 'run1'; const st = frame === 'run1' ? -1 : 1; const ph = frame === 'run1' ? 1 : 0;
  // dust behind it (the herd's): lit on the upper left
  const dust = (at) => {
    const all = at.flatMap(([x, y, r]) => [[x, y, r], [x - r * 0.85, y + r * 0.35, r * 0.72], [x + r * 0.8, y + r * 0.3, r * 0.68]]);
    for (const [x, y, r] of all) P.under(x - r * 0.25, y - r * 0.28, r * 0.78, '#f4d6a4');
    for (const [x, y, r] of all) P.under(x, y, r, '#d8a068');
  };
  // its horns, on the head down in front: only the parts out past the hump show
  const horns = (cy, w, s = 1) => {
    P.group();
    for (const sd of [-1, 1]) {
      P.limb(sd * w * 0.55, cy, sd * w, cy - 2 * s, 1.5 * s, 1.1 * s, 'horn');
      P.limb(sd * w, cy - 2 * s, sd * (w - 1.2 * s), cy - 6 * s, 1.1 * s, 0.45 * s, 'horn');
      P.blob(sd * (w - 1.1 * s), cy - 5.6 * s, 0.7 * s, 1.1 * s, 'tip', ['horn']);
    }
  };
  // the hump and its shaggy cape, hanging in a fringe down its sides
  const hump = (cy, rx, ry) => {
    P.group(); P.ell(0, cy, rx, ry, 'cape');
    for (let a = 0.2; a < Math.PI - 0.15; a += 0.42) for (const sd of [-1, 1]) P.ell(sd * Math.cos(a) * rx * 0.94, cy + Math.sin(a) * ry * 0.9 + 0.4, 1.7, 1.5, 'cape');
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k += 1) P.limb(sd * (rx - 1.8 - k * 1.7), cy + ry * 0.4, sd * (rx - 1.4 - k * 1.7), cy + ry * 0.98 + k * 0.7, 1.25, 0.7, 'cape');
    for (let k = 0; k < 7; k += 1) { const x = (k - 3) * rx * 0.26; const y = cy - ry * 0.55 + (k % 2) * ry * 0.35; P.stroke(x, y, x + (k % 2 ? 0.9 : -0.9), y + 1.6, 0.5, 'shag', ['cape']); }
  };
  // the paler hindquarters, round either side of the cleft
  const rump = (cy, rx, ry) => {
    P.group(); for (const sd of [-1, 1]) P.ell(sd * rx * 0.42, cy, rx * 0.62, ry, 'coat');
    P.stroke(0, cy - ry * 0.7, 0, cy + ry * 0.75, 0.5, 'crease', ['coat']);
    for (const sd of [-1, 1]) P.stroke(sd * rx * 0.6, cy - ry * 0.35, sd * rx * 0.75, cy + ry * 0.2, 0.5, 'crease', ['coat']);
  };
  const tail = (y0, sw, up = false) => { P.group(); P.limb(0, y0, sw * 2.4, y0 + (up ? -7 : 8), 1, 0.75, 'dark'); P.ell(sw * 2.7, y0 + (up ? -8.6 : 9.6), 1.4, 2, 'dark'); };
  const leg = (hx, hy, fx, fy, up, tag = 'coat') => {
    P.group(); P.limb(hx, hy, fx, fy - 2, 3, 2.2, tag);
    P.group(); if (up) for (const sd of [-1, 1]) P.ell(fx + sd * 1.1, fy, 1.15, 1.7, 'hoof'); else P.ell(fx, fy - 0.9, 2.4, 1.4, 'hoof');
  };
  if (run) {
    dust([[-15 + ph * 2, -4, 3.2], [-19, -12 + ph, 2.6], [-18, -22, 2.4], [15 - ph * 2, -4.5, 3], [19, -13 - ph, 2.5], [18.5, -23, 2.2]]);
    horns(-37, 15);
    hump(-30, 13, 10);
    leg(-5 * st, -12, -6 * st, -1, false);
    leg(5 * st, -12, 6.5 * st, -4, true);
    rump(-17, 10, 8);
    tail(-24, st);
  } else if (frame === 'lunge') {
    // the stampede: head down, horns low and forward, its legs gathered, its tail up, dust either side;
    // within LUNGE_HW of its middle
    dust([[-10.8, -3.5, 1.7], [10.8, -3.5, 1.7], [-10.6, -9.5, 1.4], [10.6, -10, 1.4], [-9.8, -15, 1.2], [9.8, -15.5, 1.2]]);
    horns(-26, 11.2, 0.9);
    hump(-21, 11, 8);
    for (const sd of [-1, 1]) leg(sd * 4.5, -9, sd * 5, -3, true);
    rump(-11, 9, 6.5);
    tail(-15, 0.4, true);
  } else if (frame === 'rise') {
    // it rears up: the hump high, its front hooves pawing either side, horns up; a burst of dust
    dust([[-14, -3, 3.2], [14, -3, 3.2], [-19, -10, 2.4], [19, -10, 2.4]]);
    horns(-49, 16, 1.1);
    for (const sd of [-1, 1]) { P.group(); P.limb(sd * 10, -38, sd * 16.5, -33, 3, 2.4, 'cape'); P.limb(sd * 16.5, -33, sd * 17.5, -27.5, 2.4, 2, 'cape'); P.group(); P.ell(sd * 17.5, -26, 1.9, 1.5, 'hoof'); }
    hump(-40, 13.5, 11);
    for (const sd of [-1, 1]) leg(sd * 5.5, -12, sd * 7, -1, false);
    rump(-19, 11, 10);
    tail(-28, 1);
  } else {
    // time to graze: its head down out of sight in front, standing; puffs going up
    hump(-26, 13, 9.5);
    for (const sd of [-1, 1]) leg(sd * 5.5, -11, sd * 6.5, -1, false);
    rump(-15, 10, 8);
    tail(-22, 0.2);
    puffs(P, -3);
  }
  return P.pic(cols);
}

// ---------- the very cross turkey (Slickrock Slide): its fan from behind, a fluffy rump, a cross head looking round ----------
function turkey(frame, f) {
  const pal = CHASERS.turkey.pal;
  const P = new Paint(f, 72, 76, 36, 66);
  const cols = { rust: pal.silver, bar: pal.dark, tip: pal.horn, quill: mix(pal.silver, pal.dark, 0.55), down: pal.fur, fluff: mix(pal.fur, pal.horn, 0.35), wing: mix(pal.fur, pal.dark, 0.5), leg: pal.hoof, face: pal.face, red: pal.fire, beak: pal.beak, white: flat('#ffffff'), ink: flat(INK) };
  const st = frame === 'run1' ? -1 : 1; const ph = frame === 'run1' ? 1 : 0;
  // the fan: n feathers side by side from angle a0 to a1 (0 straight up), each with its bars and a pale round tip
  const fan = (cy, R, a, n, lean = 0) => {
    for (let k = 0; k < n; k += 1) {
      const i = k % 2 ? n - 1 - (k >> 1) : k >> 1; // (from the outside in: the middle one lies on top)
      const t = -a + (2 * a * i) / (n - 1) + lean; const s = Math.sin(t); const c = -Math.cos(t); const w = (R * a * 1.12) / n;
      const at = (d) => [s * d, cy + c * d];
      P.group(); P.limb(...at(R * 0.2), ...at(R - w), w * 0.35, w, 'tip'); P.rblob(...at(R * 0.42), w * 1.3, R * 0.47, t, 'bar', ['tip']); P.rblob(...at(R * 0.36), w * 1.3, R * 0.41, t, 'rust', ['bar']);
      P.rblob(...at(R * 0.56), w * 1.3, R * 0.05, t, 'bar', ['rust']); P.stroke(...at(R * 0.2), ...at(R * 0.76), 0.5, 'quill', ['rust']);
    }
  };
  const legs = (y, L) => { for (const [hx, fx, fy] of L) { P.group(); P.limb(hx, y, (hx + fx) / 2 + hx * 0.15, (y + fy) / 2, 2.1, 1.1, 'down'); P.group(); P.limb((hx + fx) / 2 + hx * 0.15, (y + fy) / 2, fx, fy - 1, 0.95, 0.85, 'leg'); for (const q of [-2.4, 0, 2.4]) P.limb(fx, fy - 1, fx + q, fy - (q ? 0.7 : 0.2), 0.8, 0.6, 'leg'); } };
  // its rump: a ball of down, pale at the tail's root
  const rump = (cy, rx, ry) => { P.group(); P.ell(0, cy, rx, ry, 'down'); for (let k = 0; k < 6; k += 1) P.ell((k - 2.5) * rx * 0.34, cy + ry * (0.72 - Math.abs(k - 2.5) * 0.1), 1.9, 1.9, 'down'); P.blob(0, cy - ry * 0.25, rx * 0.62, ry * 0.55, 'fluff', ['down']); for (let k = 0; k < 4; k += 1) P.stroke((k - 1.5) * rx * 0.36, cy + ry * 0.05, (k - 1.5) * rx * 0.42, cy + ry * 0.4, 0.5, 'wing', ['down', 'fluff']); };
  // its head, looking round the fan at the buddy: blue, the red crown and wattles, a beak to the side sd
  const head = (x, y, sd, mode = 'cross', s = 1) => {
    P.group(); P.limb(x - sd * 1.5, y + 9 * s, x, y + 2, 2.4 * s, 2.6 * s, 'face');
    P.group(); P.ell(x + sd * 4 * s, y + 5.4 * s, 1.6 * s, 2.7 * s, 'red');
    P.group(); P.ell(x, y, 5 * s, 4.7 * s, 'face'); P.blob(x, y - 4.4 * s, 4.4 * s, 1.7 * s, 'red', ['face']);
    P.group(); P.poly([[x + sd * 3.6 * s, y - 1.2 * s], [x + sd * 9.6 * s, y + 1.4 * s], [x + sd * 3.6 * s, y + 3 * s]], 'beak');
    P.group(); P.limb(x + sd * 4.6 * s, y - 1.4 * s, x + sd * 6 * s, y + 4 * s, 0.9 * s, 1.1 * s, 'red');
    for (const ex of [-1.6, 1.9]) {
      if (mode === 'nap') { P.stroke(x + (ex - 1.2) * s, y + 0.2, x + (ex + 1.2) * s, y + 0.2, 0.7, 'ink', ['face']); continue; }
      P.blob(x + ex * s, y - 0.4 * s, 1.5 * s, 1.6 * s, 'white', ['face']); P.blob(x + (ex + sd * 0.5) * s, y + 0.1 * s, 0.75 * s, 0.85 * s, 'ink', ['white']);
      P.stroke(x + (ex - 1.6) * s, y - (ex < 0 ? 2.6 : 1.2) * s, x + (ex + 1.6) * s, y - (ex < 0 ? 1.2 : 2.6) * s, 0.8, 'ink', ['face', 'white', 'red']);
    }
  };
  const feather = (x, y, a, s = 1) => { const c = Math.cos(a) * s; const q = Math.sin(a) * s; P.float(x - c * 1.2, y - q * 1.2, 0.55 * s, pal.silver).float(x, y, 0.7 * s, pal.silver).float(x + c * 1.2, y + q * 1.2, 0.6 * s, pal.horn); };
  if (frame === 'run0' || frame === 'run1') {
    head(st * 9, -44 - ph, st);
    fan(-15, 26 + ph, 1.5, 11, st * 0.07);
    legs(-10, [[-4 * st, -5 * st, 0], [4 * st, 7 * st, -5]]);
    rump(-15 - ph, 8.5, 7.5);
    feather(-23 + ph * 2, -9, 0.6); feather(22 - ph, -13 - ph * 2, 2.4, 0.9);
  } else if (frame === 'lunge') {
    // the peck: stretched out low, its fan folded to a wedge over its back; within LUNGE_HW of its middle
    head(0, -27, 1, 'cross', 0.9);
    for (const sd of [-1, 1]) { P.group(); P.poly([[sd * 5, -13], [sd * 11.6, -9.5], [sd * 10.8, -5], [sd * 5, -6]], 'wing'); for (const q of [0.3, 0.6]) P.stroke(sd * 5.5, -12.5 + q * 6, sd * 11, -9.5 + q * 5, 0.5, 'tip', ['wing']); }
    fan(-7, 17, 0.62, 5);
    legs(-6, [[-3.6, -5, -1], [3.6, 5, -1]]);
    rump(-8, 7.4, 5.4);
  } else if (frame === 'rise') {
    // it puffs itself up: the fan as wide as it goes, wings out, its head high over it
    head(3, -53, 1, 'cross', 1.15);
    for (const sd of [-1, 1]) { P.group(); P.poly([[sd * 7, -24], [sd * 24, -31], [sd * 25, -21], [sd * 20, -14], [sd * 8, -10]], 'wing'); for (const q of [0.25, 0.5, 0.75]) P.stroke(sd * 9, -23 + q * 12, sd * 24, -30 + q * 14, 0.6, 'tip', ['wing']); }
    fan(-18, 29, 1.62, 13);
    legs(-11, [[-5, -7, 0], [5, 7, 0]]);
    rump(-17, 10, 9);
    feather(-25, -38, 0.8, 1.1); feather(25, -39, 2.2, 1.1); feather(-14, -51, 1.2);
  } else {
    // a nap, please: the fan hanging, its head low beside it, eyes shut
    P.group(); P.limb(6, -13, 15, -8.5, 3, 2.4, 'face');
    fan(-13, 21, 1.25, 9, -0.28);
    legs(-9, [[-4, -5, 0], [4, 5, 0]]);
    rump(-12, 9, 7.5);
    head(16, -17, 1, 'nap', 0.95);
    puffs(P, 4);
  }
  return P.pic(cols);
}

// ---------- the flying saucer (Crater Rim): its underside and its beam ----------
function ufo(frame, f) {
  const pal = CHASERS.ufo.pal;
  const P = new Paint(f, 72, 76, 36, 64);
  const cols = { hull: pal.hull, under: mix(pal.hull, pal.rim, 0.65), rim: mix(pal.rim, INK, 0.25), dome: pal.dome, alien: pal.alien, ant: flat('#ffe066'), emit: flat('#fff3bf'), red: flat('#ff6b6b'), yel: flat('#ffe066'), off: flat('#6c757d') };
  const ph = frame === 'run1' ? 1 : 0; const BEAM = pal.beam;
  // the saucer at (cx, cy), banked a, tipped toward you by tip (0..1: how much of its underside shows);
  // light(i): each of its lights' colour
  const saucer = (cx, cy, a, tip, light, emit = 'emit') => {
    const c = Math.cos(a); const s = Math.sin(a); const R = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
    // the dome over its far rim, the little alien in it (the back of its head, its feelers), its shine
    P.group(); P.rell(...R(0, -4.2), 7.6, 6.4, a, 'dome');
    P.group(); P.rell(...R(0, -4.4), 3.4, 3.2, a, 'alien');
    for (const sd of [-1, 1]) { const [x0, y0] = R(sd * 1.5, -6.8); const [x1, y1] = R(sd * 2.8, -9.4); P.limb(x0, y0, x1, y1, 0.5, 0.4, 'alien'); P.ell(x1, y1, 0.9, 0.9, 'ant'); }
    const [gx, gy] = R(-4.4, -7.4); P.float(gx, gy, 0.8, '#ffffff').float(gx + 1.1, gy - 1, 0.45, '#ffffff');
    // the hull: its top, its underside, the ring under it and the light in its middle, its lights round the edge
    P.group(); P.rell(...R(0, 0), 19, 4 + tip * 3, a, 'hull');
    P.rblob(...R(0, 1 + tip * 0.8), 18, 2.6 + tip * 2.6, a, 'under', ['hull']);
    P.rblob(...R(0, 1.8 + tip), 11, 1.4 + tip * 1.8, a, 'rim', ['under']).rblob(...R(0, 1.8 + tip), 8.8, 0.9 + tip * 1.4, a, 'under', ['rim']);
    P.rblob(...R(0, 1.8 + tip), 4.2, 0.8 + tip, a, emit, ['under']);
    for (let i = 0; i < 9; i += 1) { const th = (Math.PI * (i + 0.5)) / 9; P.rblob(...R(-Math.cos(th) * 16, Math.sin(th) * (2.2 + tip * 2.2) + 0.6), 1.2, 0.95, a, light(i), ['hull', 'under']); }
    return R(0, 2.6 + tip * 1.6); // (where its beam comes out)
  };
  const ell = (cx, cy, rx, ry, n = 14) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 2 * Math.PI) * rx, cy + Math.sin((i / n) * 2 * Math.PI) * ry]);
  if (frame === 'run0' || frame === 'run1') {
    // hovering after the buddy, its lights chasing round, its beam searching one way, then the other
    const sw = ph ? -1 : 1; const cy = -22 - ph;
    const [ex, ey] = saucer(0, cy, 0, 0.35, (i) => ((i + ph) % 2 ? 'red' : 'yel'));
    P.glow([[ex - 2.4, ey], [ex + 2.4, ey], [sw * 5 + 6, -0.5], [sw * 5 - 6, -0.5]], BEAM).glow(ell(sw * 5, -0.5, 6.5, 1.4), BEAM);
  } else if (frame === 'lunge') {
    // the beam: banked hard, it swoops up its lane raking its beam across it; within LUNGE_HW of its middle
    const [ex, ey] = saucer(0.6, -17, 0.95, 0.5, (i) => (i % 2 ? 'red' : 'yel'));
    P.glow([[ex - 2.2, ey - 1], [ex + 2.2, ey + 1], [9.5, -0.4], [-9.5, -0.4]], BEAM).glow(ell(0, -0.4, 10, 1.6), BEAM);
    for (const [x, y] of [[-6, -6], [4, -4], [-1.5, -9], [7, -2]]) P.float(x, y, 0.45, '#fff3bf');
  } else if (frame === 'rise') {
    // it rises up behind the buddy, tipped right toward you, every light on, its beam wide
    const [ex, ey] = saucer(0, -31, 0, 0.9, (i) => (i % 2 ? 'red' : 'yel'));
    P.glow([[ex - 3.6, ey], [ex + 3.6, ey], [14, -0.5], [-14, -0.5]], BEAM).glow(ell(0, -0.5, 14.5, 2.4, 18), BEAM);
    for (const [x, y] of [[-5, -13], [4, -8], [-1, -4], [7, -17], [-9, -6]]) P.float(x, y, 0.5, '#fff3bf');
  } else {
    // low battery: sagging onto the snow on one side, its lights out but one, no beam; a wisp of smoke
    saucer(0, -8.5, 0.22, 0.25, (i) => (i === 6 ? 'red' : 'off'), 'off');
    for (const [x, y, r] of [[-7, -18, 1.4], [-8.5, -21.5, 1.1], [-6.5, -25, 0.8]]) P.float(x, y, r, '#ced4da').float(x - r * 0.3, y - r * 0.3, r * 0.5, '#f1f3f5');
    P.float(8, -13, 0.5, '#ffe066').float(9.6, -14.6, 0.4, '#ffe066');
  }
  return P.pic(cols);
}

// ---------- the wave, the comet, the avalanche: a moving front with a crest, like the lava's ----------
// (each its own: a wall of water with its foam and spray; a glowing head with its tail streaming back
// at you in rays; billows of snow with the snowball rolling at their crest)

function wave(frame, f) {
  const pal = CHASERS.wave.pal;
  const P = new Paint(f, 66, 58, 33, 48);
  const cols = { main: pal.main, deep: pal.dark, light: pal.light, ripple: flat(mix(pal.main, pal.light, 0.6)), foam: ['#a5d8ff', '#c5e4ff', '#d0ebff', '#ffffff', '#ffffff', '#ffffff'] };
  const ph = frame === 'run1' ? 1 : 0; const tired = frame === 'tired'; const lunge = frame === 'lunge'; const rise = frame === 'rise';
  const k = rise ? 1.35 : tired ? 0.42 : 1;
  // a broad wall of water, its top rolling
  const half = lunge ? 11 : 25; const H = (lunge ? 14 : 19) * k;
  const hAt = (x) => {
    const u = x / half; if (Math.abs(u) >= 1) return 0;
    return Math.max(2.5, H * (1 - u * u) ** (lunge ? 0.4 : 0.32) + Math.sin(x * (lunge ? 0.8 : 0.5) + ph * 2.4) * (lunge ? 0.8 : 1.3) * Math.min(1, k * 1.4));
  };
  P.group(); P.column(-half + 0.5, half - 0.5, hAt, 'main');
  // its layers: lighter just under the foam, ripples running across it, deep at its foot
  const rows = tired ? [] : lunge ? [4.5, 8] : rise ? [5, 10, 15, 20] : [5, 9.5, 14];
  P.retag((gx, gy, d, h) => {
    if (d < 2.2) return 'light';
    for (const r of rows) if (Math.abs(d - r) < 0.42 && Math.sin(gx * 0.7 + r * 1.3 + ph) > -0.35) return 'ripple';
    return gy > -Math.min(5, h * 0.35) ? 'deep' : null;
  });
  // the foam along its crest, the whole way across, dripping down its back
  P.group();
  for (let x = -half + 1.6; x <= half - 1.6; x += 1.7) { const h = hAt(x); const big = Math.round((x + half) / 1.7) % 3 === 0; P.ell(x, -h + 0.5, big ? 1.9 : 1.5, big ? 1.6 : 1.3, 'foam'); }
  if (!tired) for (let x = -half + 4; x <= half - 4; x += lunge ? 3.4 : 4.3) { const h = hAt(x); P.ell(x, -h + 2.3, 0.8, 1.1, 'foam'); }
  // spray flung up off the crest in plumes, the way it runs
  const plumes = rise ? [[-13, 1.2], [0, 1.35], [13, 1.2]] : lunge ? [[-4, 0.75], [4, 0.75]] : tired ? [] : [[-12 + ph, 1], [1 - ph, 1.1], [13, 1]];
  for (const [x, s] of plumes) {
    const h = hAt(x); const dir = x < -1 ? -1 : x > 1 ? 1 : (ph ? -1 : 1);
    for (let j = 0; j < 4; j += 1) { const r = (1.1 - j * 0.2) * s; P.float(x + dir * j * 0.9 * s, -h - 1.8 * s - j * 2.3 * s, r, '#ffffff').float(x + dir * j * 0.9 * s + r * 0.3, -h - 1.8 * s - j * 2.3 * s + r * 0.3, r * 0.5, '#a5d8ff'); }
  }
  if (lunge) for (const sd of [-1, 1]) P.float(sd * 12.3, -4 - ph, 0.6, '#ffffff').float(sd * 12, -7.5, 0.5, '#d0ebff');
  if (!tired && !lunge) for (const sd of [-1, 1]) P.float(sd * (half + 0.6), -2 - ph, 0.8, '#d0ebff');
  if (tired) for (const [x, y, r] of [[-12, -1.4, 0.6], [3, -1.2, 0.5], [15, -1.5, 0.6]]) P.float(x, y, r, '#d0ebff');
  return P.pic(cols);
}

/** A number in [0, 1) from two (the same each time: a streak's ragged edge, its motes). */
const h01 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

function comet(frame, f) {
  const pal = CHASERS.comet.pal;
  const P = new Paint(f, 66, 62, 33, 52);
  const tired = frame === 'tired'; const lunge = frame === 'lunge'; const rise = frame === 'rise'; const ph = frame === 'run1' ? 1 : 0;
  const main = tired ? mix(pal.main, pal.dark, 0.5) : pal.main;
  const faint = (c) => flat(mix(c, '#9c97ae', 0.55));
  const cols = { main, deep: pal.dark, top: flat(tired ? mix(pal.top, main, 0.6) : pal.top), glow: flat(pal.light), core: flat('#fff3bf') };
  // the tail's bars of light (its side view's colours), without ink: an edge, a body and a heart, gold
  // with a cream heart in the middle, purple out to the sides; tired, faint
  const LIGHT = {
    s0: [pal.main, pal.light, pal.top], s1: [pal.main, pal.light, mix(pal.light, pal.top, 0.5)], s2: [pal.dark, pal.main, mix(pal.main, pal.top, 0.45)], s3: [pal.dark, mix(pal.main, pal.dark, 0.4)],
    t0: ['#6c6688', '#efe3b0'], t1: ['#6c6688', '#b6aed6'],
  };
  // a bar of light from (x0, y0) toward (x1, y1): ragged, tapering to a point a share 1 - fray of the
  // way, then fraying into single pixels (turning violet) and, if spark, twinkles at its end
  const MOTE = { s0: [pal.top, pal.light, pal.main], s1: [pal.light, pal.main], s2: [pal.main, pal.dark], s3: [pal.dark, pal.main], t0: ['#b8b29a', '#8f8aa3'], t1: ['#8f8aa3', '#77708f'] };
  const bar = (x0, y0, x1, y1, w0, tag, fray, spark = 0) => {
    const dx = x1 - x0; const dy = y1 - y0; const L = Math.hypot(dx, dy); const nx = -dy / L; const ny = dx / L; const sol = 1 - fray;
    const jag = [0, 1, 2, 3].map((k) => [0.75 + h01(x1 + k, y1) * 0.5, 0.75 + h01(y1 - k, x1) * 0.5]);
    const shape = (k0, s) => {
      const side = (sd) => [0, 1, 2, 3].map((k) => { const t = (sol * k) / 4; const w = w0 * k0 * (1 - k / 4) ** 0.8 * (k ? jag[k][sd > 0 ? 0 : 1] : 1); return [x0 + dx * t + nx * w * sd, y0 + dy * t + ny * w * sd]; });
      return [...side(1), [x0 + dx * sol * s, y0 + dy * sol * s], ...side(-1).reverse()];
    };
    LIGHT[tag].forEach((c, i) => P.lite(shape([1, 0.6, 0.27][i], [1, 0.9, 0.72][i]), c));
    const n = Math.max(3, Math.round((fray * L * f) / 1.5)); const M = MOTE[tag];
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n; if (h01(x1 + i, y1 - i) < u * 0.5) continue; // (thinner toward its end)
      const t = sol + fray * u; const off = (h01(i, x1) - 0.5) * (w0 * 1.3 + 0.6) * (1 - u * 0.4);
      P.dot(x0 + dx * t + nx * off, y0 + dy * t + ny * off, M[Math.min(M.length - 1, Math.floor(u * M.length))]);
    }
    if (spark) P.spark(x0 + dx * (sol + fray * 0.45), y0 + dy * (sol + fray * 0.45), spark * 0.6, pal.top).spark(x1, y1, spark, tag === 's0' ? '#ffffff' : pal.light);
  };
  // its head, round and glowing, flying low; its tail streaming back toward you over the snow in bars
  // of light of unequal length, the brightest and longest in the middle, the snow showing between them
  const R = lunge ? 4.6 : rise ? 6.8 : tired ? 5.2 : 5.5;
  const hy = tired ? -R - 0.3 : lunge ? -20 : rise ? -33 : -26 - ph;
  if (tired) {
    // tired: two or three short faint streaks lying on the snow beside it
    // (lying a little beyond it, so they show above the bottom edge it sits on)
    bar(-R * 0.85, -2.4, -R - 10, -3.6, 2.1, 't0', 0.35);
    bar(R * 0.85, -2.3, R + 8, -3.2, 1.8, 't1', 0.4);
    bar(-R * 0.6, -4, -R - 4.5, -6, 1.2, 't1', 0.45);
  } else {
    const spread = lunge ? 8.4 : rise ? 22 : 18;
    const U = lunge ? [-1, -0.5, 0, 0.5, 1] : [-1, -0.64, -0.3, 0, 0.3, 0.64, 1];
    const LEN = lunge ? [0.66, 0.86, 1, 0.78, 0.7] : rise ? [0.62, 0.86, 0.72, 1, 0.9, 0.68, 0.76] : ph ? [0.66, 0.7, 0.86, 0.96, 0.74, 0.78, 0.6] : [0.58, 0.82, 0.66, 1, 0.86, 0.62, 0.72];
    const mid = (U.length - 1) / 2; const ry = hy + R * 0.35;
    const ray = (u, L, w, tag, sp) => { const rx = u * R * 0.45; bar(rx, ry, rx + (u * spread - rx) * L, ry + (-0.4 - ry) * L, w, tag, 0.36, sp); };
    // thin short wisps between the outer bars first, then the bars
    if (!lunge) for (const [u, L] of [[-0.82, 0.46 + ph * 0.06], [-0.47, 0.4], [0.47, 0.44 - ph * 0.05], [0.82, 0.5]]) ray(u, L, 0.9, 's3', 0);
    // (the lunge's all gold: it streams up its own purple lane)
    U.forEach((u, i) => { const j = Math.abs(i - mid); ray(u, LEN[i], lunge ? 2.1 * (1 - j * 0.2) : 3 * (1 - j * 0.19), lunge ? (j ? 's1' : 's0') : `s${Math.min(3, j)}`, j < 1.5 ? (lunge ? 0.55 : 0.75) : 0); });
    // its golden glow: light round its head
    P.glow(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2) * (R + 2), hy + Math.sin((i / 24) * Math.PI * 2) * (R + 2)]), pal.light);
  }
  P.group(); P.ell(0, hy, R, R, 'main');
  if (!tired) { P.blob(-R * 0.28, hy - R * 0.28, R * 0.55, R * 0.55, 'glow', ['main']).blob(-R * 0.34, hy - R * 0.34, R * 0.28, R * 0.28, 'core', ['glow']); }
  for (const [dx, dy] of [[0.45, 0.2], [-0.1, 0.55], [0.3, -0.45]]) P.blob(dx * R, hy + dy * R, 0.55, 0.55, tired ? 'deep' : 'top', ['main']);
  // stars twinkling off it, stardust; tired, its last sparkle going out
  const stars = rise ? [[-13, -46, 1.1], [1, -52, 1.3], [13, -45, 1], [-20, -30, 0.8], [20, -31, 0.8], [-6, -50, 0.7], [8, -49, 0.7]] : lunge ? [[-7, -25, 0.8], [6.5, -26, 0.8], [0.5, -30, 0.7], [-11.4, -12, 0.6], [11.4, -12.5, 0.6]] : tired ? [] : [[-11 + ph * 3, -36 - ph, 1], [6 - ph * 2, -38 + ph, 1.1], [15, -31 - ph * 2, 0.8], [-17, -19, 0.7], [18, -20 + ph, 0.6]];
  stars.forEach(([x, y, r], i) => P.spark(x, y, r, i % 2 ? '#ffffff' : pal.light));
  if (tired) { P.spark(4.5, hy - R - 4.5, 0.55, '#d9c36a'); P.dot(6.5, hy - R - 7.5, '#b6aed6').dot(3, hy - R - 8.5, '#8f8aa3'); }
  if (!tired) for (const [x, y] of lunge ? [[-9, -17], [9, -17.5], [-3, -28]] : [[-15, -25], [-7, -35], [10, -34], [16, -23], [2, -40]]) P.float(x, y + ph, 0.45, pal.top);
  return P.pic(cols);
}

function avalanche(frame, f) {
  const pal = CHASERS.snowball.pal;
  const P = new Paint(f, 68, 60, 34, 50);
  const tired = frame === 'tired'; const lunge = frame === 'lunge'; const rise = frame === 'rise'; const ph = frame === 'run1' ? 1 : 0;
  const cols = { snow: pal.main, shade: mix(pal.main, pal.dark, 0.45), fold: flat(pal.dark), slush: '#bcd7ef', rock: '#868e96', stone: '#495057', stick: '#6e4520', block: pal.main };
  const k = rise ? 1.25 : tired ? 0.5 : 1;
  // the snowball rolling at its crest: rocks and sticks rolled up in it, the lines of its turning
  if (!tired) {
    const r = (lunge ? 6.4 : 9) * k; const by = -(lunge ? 9 : 13) * k - r * 0.25;
    P.group(); P.ell(0, by, r, r, 'snow');
    for (let j = 0; j < 2; j += 1) { let prev = null; for (let i = 0; i <= 8; i += 1) { const a = Math.PI * (0.62 + 0.7 * (i / 8)) + ph * 0.5 + j * 1.2; const q = [Math.cos(a) * r * (0.55 + j * 0.25), by + Math.sin(a) * r * (0.55 + j * 0.25)]; if (prev) P.stroke(prev[0], prev[1], q[0], q[1], 0.5, 'fold', ['snow']); prev = q; } }
    for (const [dx, dy, s] of [[-0.45, -0.35, 1], [0.38, 0.1, 0.8], [0.05, -0.62, 0.7]]) { const a = ph * 0.6; const x = (dx * Math.cos(a) - dy * Math.sin(a)) * r; const y = by + (dx * Math.sin(a) + dy * Math.cos(a)) * r; P.group(); P.ell(x, y, 1.3 * s * k, 1.1 * s * k, 'rock'); P.blob(x + 0.4, y + 0.4, 0.6 * s, 0.5 * s, 'stone', ['rock']); }
    P.group(); P.limb(r * 0.25, by + r * 0.45, r * 0.6, by + r * 0.2, 0.55, 0.45, 'stick');
  }
  // billows of snow rolling over each other in front of it: [x, height of its middle, r]
  const B = lunge ? [[-7, 4, 4.4], [0, 3, 5], [7, 4, 4.4]] : [[-20, 4.5, 4.6], [-13, 7.5 + ph, 6.4], [-5, 5, 6.4], [5, 5.5 - ph, 6.4], [14, 7 + ph, 6.2], [21, 4, 4.4]];
  const bil = B.map(([x, y, r]) => [x, y * k, r * (tired ? 0.8 : rise ? 1.1 : 1)]);
  const half = lunge ? 11.5 : 25;
  const hAt = (x) => {
    let h = Math.abs(x) < half - 2 ? (lunge ? 3.5 : 4.5) * (tired ? 0.8 : 1) : 0;
    for (const [c, y, r] of bil) { const d = x - c; if (Math.abs(d) < r) h = Math.max(h, y + Math.sqrt(r * r - d * d) * (tired ? 0.6 : 1)); }
    return h;
  };
  P.group(); P.column(-half, half, hAt, 'snow');
  P.retag((gx, gy, d, h) => (tired ? (gy > -h * 0.5 ? 'slush' : null) : gy > -Math.min(4, h * 0.3) ? 'shade' : null));
  for (const [c, y, r] of bil) {
    let prev = null;
    for (let i = 0; i <= 8; i += 1) { const a = Math.PI * (0.18 + 0.64 * (i / 8)); const pt = [c + Math.cos(a) * r * 0.86, -y + Math.sin(a) * r * 0.62 * (tired ? 0.6 : 1)]; if (prev) P.stroke(prev[0], prev[1], pt[0], pt[1], 0.5, 'fold', ['snow', 'shade']); prev = pt; }
  }
  if (!tired) for (const [x, y, r] of lunge ? [[-5, -3.6, 1]] : [[-15 + ph * 2, -4.5, 1.4], [9 - ph * 2, -4, 1.3]]) { P.group(); P.ell(x, y, r, r * 0.82, 'rock'); P.blob(x + r * 0.3, y + r * 0.3, r * 0.5, r * 0.4, 'stone', ['rock']); }
  if (tired) { P.group(); P.ell(0, -0.8, 17, 1.6, 'slush'); }
  // blocks of snow tumbling off it, powder
  const blocks = rise ? [[-15, -24, 1.4, 0.4], [16, -22, 1.3, -0.5], [-21, -13, 1.1, 0.9], [21, -12, 1, 0.2]] : lunge ? [[-11.2, -8, 0.9, 0.5], [11.2, -8.5, 0.9, -0.4]] : tired ? [] : [[-15 + ph * 2, -19, 1.3, 0.3 + ph], [15 - ph, -18 - ph, 1.2, -0.4 - ph], [-22, -10, 1, 0.8], [22, -9, 0.9, 0.1]];
  for (const [x, y, s, a] of blocks) { P.group(); P.poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * s, y + (u * Math.sin(a) + v * Math.cos(a)) * s]), 'block'); }
  const powder = rise ? [[-6, -36, 1], [6, -37, 1.1], [0, -40, 0.8]] : lunge ? [[-3.5, -20, 0.7], [3.5, -20.5, 0.7]] : tired ? [] : [[-7 + ph, -28, 0.9], [6 - ph, -28.5, 1], [0, -31.5 + ph, 0.7]];
  for (const [x, y, r] of powder) P.float(x, y, r, pal.dark).float(x - r * 0.3, y - r * 0.3, r * 0.62, '#ffffff');
  if (tired) for (const [x, y, r] of [[-9, -2.4, 0.5], [6, -2.6, 0.5], [13, -2, 0.4]]) P.float(x, y, r, '#a5d8ff');
  return P.pic(cols);
}

/** Who paints each chaser from behind. */
const PAINT = {
  yeti: (fr, f) => biped('yeti', fr, f), bigfoot: (fr, f) => biped('bigfoot', fr, f), gorilla, gummy,
  dragon: (fr, f) => dragon('dragon', fr, f), icedragon: (fr, f) => dragon('icedragon', fr, f),
  wave, lava, comet, snowball: avalanche, shark, bison, turkey, ufo,
};

/** One frame of a chaser from behind at the ladder's size k: { pic, ax, ay, top } (ax, ay: its foot; top: where its body begins under what floats over it). */
export function chaserBack(id, frame, k) {
  return (PAINT[id] || PAINT.bigfoot)(frame, SIZES[k] * 2);
}

/**
 * Today's side-view frames (js/chaserart.js) for the laugh and running off, in the fine pixels as
 * the buddies are (each game pixel 2 x 2), facing right (flip for left): { pic, ax, ay }.
 */
export function chaserSide(id, frame, flip = false) {
  const { b, feet, mid } = chaserBuf(id, frame, 16); // (room above its arms: the sled's pictures keep theirs)
  let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
  b.each((x, y) => { if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  const w = x1 - x0 + 1; const h = y1 - y0 + 1; const p = new Pic(w * 2, h * 2);
  b.each((x, y) => { const col = b.get(x, y); if (!col) return; const c = C(col.slice(0, 7)); const X = flip ? w - 1 - (x - x0) : x - x0; p.rect(X * 2, (y - y0) * 2, 2, 2, c); });
  const ax = flip ? (w - 1 - (mid - x0)) * 2 : (mid - x0) * 2;
  return { pic: p, ax, ay: (feet - y0) * 2 - 1 };
}

/** Everything the view needs of one chaser, a picture a step (a generator): into.backs[frame][k], into.side[frame][0|1], into.count. */
export function* paintChaser(id, into) {
  into.backs = {}; into.side = {}; into.count = 0;
  for (const fr of BACK_FRAMES) {
    into.backs[fr] = [];
    for (const k of BACK_USE[fr]) { into.at = `${id} ${fr}:${k}`; into.backs[fr][k] = chaserBack(id, fr, k); into.count += 1; yield; }
  }
  for (const fr of ['cheer0', 'cheer1', 'run0', 'run1']) { into.side[fr] = [chaserSide(id, fr, false), chaserSide(id, fr, true)]; into.count += 1; yield; }
}

