// Where Oak Hollow's view stands over its wide panel (craftpreserve.js): the stage shows `span`
// panel pixels of the HOLLOW.W panel at once and scrolls over the rest. Pure, no DOM.
//
// viewStart: where a new opening's view starts (on the wishing animal when a wish is open, else
// where the kid left it this session, else on the newest animal, else on the den); newestOf: the
// animal that came alive last; leftFor: the view's left edge that puts a point in its middle (the
// glide's target); sideOf: whether a point is past the view's left or right edge (an edge
// pointer's side); follow: the left edge that keeps a running animal in the view's middle part;
// glideAt: a glide's left edge part way (about 300 ms, eased in and out).

/** How long a glide of the view takes, ms. */
export const GLIDE_MS = 300;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** The left edges a view of `span` panel pixels can have over a panel W wide: 0 to W - span (0 when it shows it all). */
const most = (span, W) => Math.max(0, W - span);

/** The view's left edge (panel pixels, whole) that puts x in the view's middle, kept inside the panel. */
export function leftFor(x, span, W) {
  return Math.round(clamp(x - span / 2, 0, most(span, W)));
}

/**
 * Where a new opening's view starts, its left edge in panel pixels: on the wishing animal when a
 * wish is open (wish: its x); else where the kid left it this session (kept: a left edge); else on
 * the newest animal (newest: its x); else on the den (den: its plot's x). span: the panel pixels
 * the view shows; W: the panel's width.
 */
export function viewStart({ wish = null, kept = null, newest = null, den = 0, span, W }) {
  if (wish != null) return leftFor(wish, span, W);
  if (kept != null) return Math.round(clamp(kept, 0, most(span, W)));
  return leftFor(newest ?? den, span, W);
}

/**
 * The animal that came alive last among `animals` ([{ id }, ...], in page order): the latest day
 * it came alive (kid.craft.pages[id].d, 'YYYY-MM-DD'), the later in page order on the same day
 * or when no day is known. null when there are none.
 */
export function newestOf(kid, animals) {
  const pages = kid?.craft?.pages || {}; let best = null; let day = '';
  for (const a of animals || []) {
    const d = String(pages[a.id]?.d || '');
    if (!best || d >= day) { best = a; day = d; }
  }
  return best;
}

/** Which edge of the view a point at x is past: -1 the left, 1 the right, 0 in view (at least `margin` inside it). */
export function sideOf(x, left, span, margin = 0) {
  if (x < left + margin) return -1;
  if (x > left + span - margin) return 1;
  return 0;
}

/**
 * The left edge that keeps x inside the view's middle part (`part` of the view in from each edge),
 * moving the view as little as it can, kept inside the panel.
 */
export function follow(left, x, span, W, part = 0.3) {
  let to = left;
  if (x < left + span * part) to = x - span * part;
  else if (x > left + span * (1 - part)) to = x - span * (1 - part);
  return clamp(to, 0, most(span, W));
}

/** A glide's left edge `t` ms after it began, from `from` to `to` over `ms`, eased in and out. */
export function glideAt(from, to, t, ms = GLIDE_MS) {
  const u = clamp(t / ms, 0, 1);
  return from + (to - from) * u * u * (3 - 2 * u);
}
