// Behind things: the part of a buddy, a villager or a visitor that is hidden by what it stands behind.
//
// A village's houses, trees, wells, signs and lamp posts are painted into one picture of the land,
// and everybody stands on top of that picture. So whoever stands behind a tree is not covered by
// it: they are cut out where the tree is. The land's painter notes on every pixel how far down the
// map the thing on it stands (pixelkit.js pixelBuffer at(): kqFeet); a pixel of somebody is behind
// that thing when its foot is lower on the map than theirs. The cut is a clip-path on a plain
// element round the picture (.v-behind): never on a canvas itself, and nothing else (no filter, no
// mask, no canvas), and it is worked out only when they move.

// a thing whose foot is only this much lower than somebody's feet is beside them, not in front: whoever
// stands on a house's doorstep has their feet up to two rows over the house's own lowest one
const BESIDE = 2;
// looked at round the picture too, for a hop or a step that goes past it
const PAD = 4;

/** Is the land's pixel (x, y) in front of somebody whose feet are on row `row`? map: { feet, W, H }. */
export const inFront = (map, x, y, row) => x >= 0 && y >= 0 && x < map.W && y < map.H && map.feet[y * map.W + x] > row + BESIDE;

/**
 * What stands in front of somebody, as boxes [x, y, w, h] in village pixels (rows of the same
 * width are one box). map: { feet, W, H }; box: { x, y, w, h }, where their picture is (whole
 * village pixels); row: the row their feet are on.
 */
export function coverBoxes(map, box, row) {
  const out = [];
  let above = new Map(); // the boxes that reach down to the row before: 'x,w' -> box
  for (let y = box.y; y < box.y + box.h; y += 1) {
    const now = new Map();
    for (let x = box.x; x < box.x + box.w; x += 1) {
      if (!inFront(map, x, y, row)) continue;
      const x0 = x;
      while (x < box.x + box.w && inFront(map, x, y, row)) x += 1;
      const key = `${x0},${x - x0}`;
      const b = above.get(key) || [x0, y, x - x0, 0];
      if (!b[3]) out.push(b);
      b[3] += 1;
      now.set(key, b);
    }
    above = now;
  }
  return out;
}

/** The clip-path that leaves those boxes out of an element whose corner is at (left, top): everything but them. */
export const clipAround = (boxes, left, top) => {
  const n = (v) => Number(v.toFixed(3));
  return `path(evenodd,"M-99-99H199V199H-99Z${boxes.map(([x, y, w, h]) => `M${n(x - left)} ${n(y - top)}h${w}v${h}h${-w}Z`).join('')}")`;
};

/**
 * Hides what is behind the land's things of one character. host: its element, placed by its feet;
 * its picture is w x h and lies in host's .v-behind, `under` rows of it below the feet's row.
 * Returns hide(x, y, off), to call whenever its feet may have moved: it does nothing when they
 * haven't. off: nothing hides it now (riding along in the train).
 */
export function behind(host, map, { w, h, under = 0 }) {
  const el = host.querySelector('.v-behind');
  if (!el || !map?.feet) return () => {};
  let was = ''; let boxes = []; let clip = '';
  return (x, y, off = false) => {
    // the browser shows a picture on whole village pixels (the nearest), so that is where it is looked up
    const fx = Math.round(x); const fy = Math.round(y);
    const left = fx - w / 2; const top = fy + under - h;
    const key = off ? 'off' : `${fx},${fy}`;
    if (key !== was) {
      was = key;
      boxes = off ? [] : coverBoxes(map, { x: left - PAD, y: top - PAD, w: w + PAD * 2, h: h + PAD + 2 }, fy);
      host.classList.toggle('v-hid', !off && inFront(map, fx, fy, fy)); // its feet are out of sight: no shadow on the ground
    } else if (!boxes.length) return;
    // ...but a clip-path lies where the element really is, up to half a village pixel off: that is
    // taken off again, or a sliver of the picture would show along the edge of what it is behind
    const to = boxes.length ? clipAround(boxes, left + (snap(x) - fx), top + (snap(y) - fy)) : '';
    if (to !== clip) { clip = to; el.style.clipPath = to; }
  };
}
// how finely a browser places things (1/64 of a pixel)
const snap = (v) => Math.floor(v * 64) / 64;
