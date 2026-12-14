// A photo train bot for tests (js/phototrain.js), loaded in the page:
//   const { botStep } = await import('./test/helpers/photobot.js');
//   each frame: botStep(g); g.step(1 / 30);
// It picks an animal's sign anywhere in the scene, holds a finger on it so the camera pans
// there (and follows it), and presses SNAP when it poses, looks sharp and the camera is up.
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

export function botStep(g, { far = false } = {}) {
  if (g.phase !== 'play') return;
  const b = g.bot || (g.bot = { target: null });
  if (!b.target) {
    const o = g.subjects().find((s) => s.k && !s.k.zoom && (far || !s.k.far) && s.k.state === 'sign' && !s.k.asleep);
    if (o && g.film > 0) b.target = o.k;
  }
  if (!b.target) return;
  const o = g.subjects().find((s) => s.k === b.target);
  if (!o || b.target.gone || b.target.state === 'leave') { b.target = null; g.up(); return; }
  const [vx, vy] = g.toView(o.box.x + o.box.w / 2, o.box.y + o.box.h / 2);
  const x = cl(vx, 4, g.VW - 34); const y = cl(vy, 4, g.VH - 4);
  if (!g.finger) g.tap(x, y); else g.drag(x, y);
  if (b.target.state === 'pose' && g.t - b.target.st > 0.3 && g.looking && g.eye.focus >= 1) { g.press(); b.target = null; g.up(); }
}

/**
 * A zoomer bot (js/phototrain.js zoomers), each frame instead of botStep while a zoomer is out:
 * when it hides, it aims the camera at the middle of the gap ahead (plus off, game pixels),
 * lifts the finger, tosses the treat, and presses SNAP once the zoomer stops to eat.
 * Answers what it is doing: 'aim' | 'wait' | 'snap' | null (no zoomer).
 */
export function zoomerStep(g, { off = 0 } = {}) {
  const k = g.zoomer;
  const b = g.zbot || (g.zbot = {});
  if (!k || k.gone) return null;
  if (k.state === 'pose' && g.looking && g.eye.focus >= 1 && !b.snapped) { g.press(); b.snapped = true; return 'snap'; }
  if (b.tossed) return 'wait';
  if (k.state !== 'sign' || k.zoom.i < 0 || k.zoom.i >= k.zoom.spots.length - 1) return 'wait';
  const gx = g.sx('mid', g.gapMid(k, k.zoom.i) + off);
  const gy = k.y - 7;
  const [vx, vy] = g.toView(gx, gy);
  if (!g.finger) g.tap(cl(vx, 4, g.VW - 34), cl(vy, 4, g.VH - 4)); else g.drag(cl(vx, 4, g.VW - 34), cl(vy, 4, g.VH - 4));
  if (Math.abs(g.eye.x - gx) < 1.5 && g.zoomer.zoom.until - g.t > 0.15) {
    g.up();
    const sb = g.snackButton; g.tap(sb.x, sb.y);
    b.tossed = true;
  }
  return 'aim';
}
