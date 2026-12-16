// Oak Hollow, the nature preserve behind the Craft House (craftpreserve.js): its geometry and its
// painted panel. A plain stand-in: a flat sky, a flat band of ground, a grey stump at the perch, a
// blue strip of pond and a brown post at each sign.
//   HOLLOW              the panel's size and where things stand, in panel pixels
//   paintHollow(cv, o)  paints the panel (o.night: the night colors) into cv at one canvas pixel
//                       a panel pixel; returns { front }: a canvas drawn over the animals, or null

export const HOLLOW = {
  W: 480, H: 184, ground: [146, 180], walk: [16, 464],
  homes: [{ id: 'oak-den', x: 88, y: 162 }, { id: 'oak-tree', x: 200, y: 154 }, { id: 'oak-thicket', x: 306, y: 156 }, { id: 'oak-pond', x: 410, y: 170 }],
  signs: { 'oak-den': { x: 54, y: 166 }, 'oak-tree': { x: 172, y: 158 }, 'oak-thicket': { x: 280, y: 160 }, 'oak-pond': { x: 372, y: 176 } },
  perch: { x: 238, y: 128, w: 20 },   // a stump's flat top: centre x, feet row y, usable width
  pond: { x0: 362, x1: 470, y: 172 }, // the water's near edge: a hopper's feet row
};

const DAY = { sky: '#a5d8ff', ground: '#69c04a', stump: '#868e96', pond: '#4dabf7', post: '#8b5a2b' };
const NIGHT = { sky: '#1b2a4a', ground: '#2b5a3a', stump: '#4a5060', pond: '#24507a', post: '#4a3420' };

/** Paints the panel into canvas (sized HOLLOW.W x HOLLOW.H). Returns { front: null }: nothing stands in front. */
export function paintHollow(canvas, o = {}) {
  const H = HOLLOW; const c = o.night ? NIGHT : DAY;
  canvas.width = H.W; canvas.height = H.H;
  const cx = canvas.getContext('2d');
  const box = (fill, x, y, w, h) => { cx.fillStyle = fill; cx.fillRect(x, y, w, h); };
  box(c.sky, 0, 0, H.W, H.ground[0]);
  box(c.ground, 0, H.ground[0], H.W, H.H - H.ground[0]);
  box(c.pond, H.pond.x0, H.ground[0] + 4, H.pond.x1 - H.pond.x0, H.pond.y - H.ground[0] - 5);
  box(c.stump, H.perch.x - (H.perch.w >> 1), H.perch.y + 1, H.perch.w, H.ground[0] + 6 - H.perch.y);
  for (const s of Object.values(H.signs)) { box(c.post, s.x - 1, s.y - 14, 3, 14); box(c.post, s.x - 7, s.y - 16, 15, 6); }
  return { front: null };
}
