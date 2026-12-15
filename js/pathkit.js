// Path kit: the small geometry the Craft House pages share. A page's shapes are SVG path
// strings that use only absolute M, L, C, Q and Z. This turns them into polygons and paints
// polygons into typed arrays, so the printed sheet, the scanner and the tests all cut the
// same shapes with no canvas. Buffers are one byte a pixel, row by row; pixel (i, j) covers
// i..i+1 and is tested at its centre. A transform tf = { s, x, y } places a path point at
// pixel ((px - x) * s, (py - y) * s). No DOM.

const UNIT = { s: 1, x: 0, y: 0 };
const TOKEN = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[A-Za-z]/g;
const LETTER = /^[A-Za-z]$/;

/**
 * A path as polylines: [{ pts: [x0, y0, x1, y1, ...], closed }], one per sub-path. Curves are
 * cut into straight pieces that stray less than tol from the curve. Throws on anything but
 * absolute M L C Q Z, so a template with an arc or a relative command fails loudly.
 */
export function flattenPath(d, tol = 0.05) {
  const text = String(d);
  if (text.replace(TOKEN, '').replace(/[\s,]/g, '')) throw new Error('path: stray characters');
  const toks = text.match(TOKEN) || [];
  const subs = []; let cur = null; let i = 0; let cmd = ''; let x = 0; let y = 0;
  const num = () => { const t = toks[i]; i += 1; if (t === undefined || LETTER.test(t)) throw new Error('path: a number is missing'); return +t; };
  const pen = () => { if (!cur) { cur = { pts: [x, y], closed: false }; subs.push(cur); } return cur.pts; };
  const curve = (n, at) => { const p = pen(); for (let k = 1; k <= n; k += 1) at(k / n, p); };
  while (i < toks.length) {
    if (LETTER.test(toks[i])) {
      cmd = toks[i]; i += 1;
      if (!'MLCQZ'.includes(cmd)) throw new Error(`path: only absolute M L C Q Z are allowed, found "${cmd}"`);
      if (cmd === 'Z') { if (!cur) throw new Error('path: Z with nothing to close'); cur.closed = true; x = cur.pts[0]; y = cur.pts[1]; cur = null; }
      continue;
    }
    if (cmd === 'M') { x = num(); y = num(); cur = { pts: [x, y], closed: false }; subs.push(cur); cmd = 'L'; } else if (cmd === 'L') { const nx = num(); const ny = num(); pen().push(nx, ny); x = nx; y = ny; } else if (cmd === 'Q') {
      const x1 = num(); const y1 = num(); const x2 = num(); const y2 = num(); const x0 = x; const y0 = y;
      const bend = Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2);
      curve(Math.max(1, Math.ceil(Math.sqrt(bend / (4 * tol)))), (t, p) => { const a = (1 - t) * (1 - t); const b = 2 * t * (1 - t); const c = t * t; p.push(a * x0 + b * x1 + c * x2, a * y0 + b * y1 + c * y2); });
      x = x2; y = y2;
    } else if (cmd === 'C') {
      const x1 = num(); const y1 = num(); const x2 = num(); const y2 = num(); const x3 = num(); const y3 = num(); const x0 = x; const y0 = y;
      const bend = Math.max(Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2), Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3));
      curve(Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / tol))), (t, p) => {
        const u = 1 - t; const a = u * u * u; const b = 3 * u * u * t; const c = 3 * u * t * t; const e = t * t * t;
        p.push(a * x0 + b * x1 + c * x2 + e * x3, a * y0 + b * y1 + c * y2 + e * y3);
      });
      x = x3; y = y3;
    } else throw new Error('path: numbers before any command');
  }
  for (const s of subs) {   // a closed shape that also draws back to its start keeps one copy of that point
    const p = s.pts; const n = p.length;
    if (s.closed && n > 2 && Math.abs(p[n - 2] - p[0]) < 1e-9 && Math.abs(p[n - 1] - p[1]) < 1e-9) p.length = n - 2;
  }
  return subs;
}

/** The area inside one polygon (positive when it runs clockwise on a y-down page). */
export function polyArea(pts) {
  let a = 0; const n = pts.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) a += pts[2 * j] * pts[2 * i + 1] - pts[2 * i] * pts[2 * j + 1];
  return a / 2;
}

/** The box round polylines: [x0, y0, x1, y1]. */
export function polyBox(subs) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { pts } of subs) for (let i = 0; i < pts.length; i += 2) { b[0] = Math.min(b[0], pts[i]); b[1] = Math.min(b[1], pts[i + 1]); b[2] = Math.max(b[2], pts[i]); b[3] = Math.max(b[3], pts[i + 1]); }
  return b;
}

/** Is (x, y) inside the polygon? */
export function pointInPoly(pts, x, y) {
  let inside = false; const n = pts.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    const ay = pts[2 * j + 1]; const by = pts[2 * i + 1];
    if ((ay <= y) !== (by <= y) && x < pts[2 * j] + ((y - ay) * (pts[2 * i] - pts[2 * j])) / (by - ay)) inside = !inside;
  }
  return inside;
}

/** How far (x, y) is from the segment a..b. */
export function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay; const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Fills the inside of the polylines (taken as closed, non-zero rule as SVG does) with value v. */
export function fillPolys(buf, w, h, subs, v, tf = UNIT) {
  const E = []; let top = Infinity; let bot = -Infinity;
  for (const { pts } of subs) {
    const n = pts.length >> 1; if (n < 3) continue;
    for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
      const ay = (pts[2 * j + 1] - tf.y) * tf.s; const by = (pts[2 * i + 1] - tf.y) * tf.s;
      if (ay === by) continue;
      E.push((pts[2 * j] - tf.x) * tf.s, ay, (pts[2 * i] - tf.x) * tf.s, by);
      top = Math.min(top, ay, by); bot = Math.max(bot, ay, by);
    }
  }
  const xs = []; const ds = [];
  for (let py = Math.max(0, Math.floor(top - 0.5)); py <= Math.min(h - 1, Math.ceil(bot)); py += 1) {
    const yc = py + 0.5; let n = 0;
    for (let k = 0; k < E.length; k += 4) {
      const ay = E[k + 1]; const by = E[k + 3];
      if ((ay <= yc) === (by <= yc)) continue;
      const x = E[k] + ((yc - ay) * (E[k + 2] - E[k])) / (by - ay); const dir = by > ay ? 1 : -1;
      let m = n; n += 1;
      while (m > 0 && xs[m - 1] > x) { xs[m] = xs[m - 1]; ds[m] = ds[m - 1]; m -= 1; }   // kept in order as they arrive
      xs[m] = x; ds[m] = dir;
    }
    let wind = 0;
    for (let k = 0; k < n - 1; k += 1) {
      wind += ds[k];
      if (!wind) continue;
      const a = Math.max(0, Math.ceil(xs[k] - 0.5)); const b = Math.min(w, Math.ceil(xs[k + 1] - 0.5));
      if (b > a) buf.fill(v, py * w + a, py * w + b);
    }
  }
}

/** Draws the polylines as a line `width` wide (round ends and corners) with value v. */
export function strokePolys(buf, w, h, subs, width, v, tf = UNIT) {
  const r = Math.max(0.5, (width * tf.s) / 2); const r2 = r * r;
  for (const { pts, closed } of subs) {
    const n = pts.length >> 1; const last = closed ? n : n - 1;
    for (let i = 0; i < Math.max(1, last); i += 1) {
      const j = (i + 1) % n;
      const ax = (pts[2 * i] - tf.x) * tf.s; const ay = (pts[2 * i + 1] - tf.y) * tf.s; const bx = (pts[2 * j] - tf.x) * tf.s; const by = (pts[2 * j + 1] - tf.y) * tf.s;
      const dx = bx - ax; const dy = by - ay; const len = dx * dx + dy * dy;
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)); const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + r));
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)); const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + r));
      for (let py = y0; py <= y1; py += 1) {
        for (let px = x0; px <= x1; px += 1) {
          const qx = px + 0.5 - ax; const qy = py + 0.5 - ay;
          const t = len ? Math.max(0, Math.min(1, (qx * dx + qy * dy) / len)) : 0;
          const ex = qx - t * dx; const ey = qy - t * dy;
          if (ex * ex + ey * ey <= r2) buf[py * w + px] = v;
        }
      }
    }
  }
}

/** A one-pixel line between two pixels (for redrawing ink on a small sprite). */
export function drawLine(buf, w, h, x0, y0, x1, y1, v) {
  let x = Math.round(x0); let y = Math.round(y0); const xe = Math.round(x1); const ye = Math.round(y1);
  const dx = Math.abs(xe - x); const dy = -Math.abs(ye - y); const sx = x < xe ? 1 : -1; const sy = y < ye ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = v;
    if (x === xe && y === ye) return;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/**
 * For every pixel, about how many pixels away the nearest marked pixel is (0 on a marked
 * one). With set = false it is the distance to the nearest unmarked pixel instead, which is
 * how deep inside a shape a pixel sits. A quick two-pass estimate, right to within a few
 * percent: good for growing and shrinking masks, not for measuring.
 */
export function distTo(mask, w, h, set = true) {
  const n = w * h; const d = new Uint16Array(n); const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) d[i] = (mask[i] !== 0) === set ? 0 : 60000;
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      let v = d[i]; if (!v) continue;
      if (x > 0 && d[i - 1] + 3 < v) v = d[i - 1] + 3;
      if (y > 0) {
        if (d[i - w] + 3 < v) v = d[i - w] + 3;
        if (x > 0 && d[i - w - 1] + 4 < v) v = d[i - w - 1] + 4;
        if (x < w - 1 && d[i - w + 1] + 4 < v) v = d[i - w + 1] + 4;
      }
      d[i] = v;
    }
  }
  for (let y = h - 1, i = n - 1; y >= 0; y -= 1) {
    for (let x = w - 1; x >= 0; x -= 1, i -= 1) {
      let v = d[i];
      if (v) {
        if (x < w - 1 && d[i + 1] + 3 < v) v = d[i + 1] + 3;
        if (y < h - 1) {
          if (d[i + w] + 3 < v) v = d[i + w] + 3;
          if (x < w - 1 && d[i + w + 1] + 4 < v) v = d[i + w + 1] + 4;
          if (x > 0 && d[i + w - 1] + 4 < v) v = d[i + w - 1] + 4;
        }
        d[i] = v;
      }
      out[i] = v / 3;
    }
  }
  return out;
}
