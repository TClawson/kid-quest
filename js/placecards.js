// The place cards: each map's postcard, shown on the shop's place cards and in a place's buy
// question at one picture pixel per village pixel, with the kid's buddy standing in it at the
// village's own size.
//
// The postcards are picture files made ahead (npm run build:placecards, which paints each village
// as the game does: summer, by day, nothing of December, its landmark's still first frame) in
// icons/places/<id>.png: the 224 x 224 square of village pixels round the map's focus. Nothing is
// painted while the game runs.
//
// focus: the village point at the picture's middle.
// aim (some maps): the village point a box's frame centres on. A card shows part of the picture
// and the buy question more of it, from 86 village pixels across (a tablet held upright) to 220
// (the buy question): each frame centres on the aim as far as the picture's edges and the buddy
// allow (placeFrame). A map with no aim is framed round the picture's middle.
// spot: where the buddy's feet are, as in the village (its 24 x 24 picture 12 to the left and 23
// up): inside every frame with 4 to spare, on ground and clear of the landmark's best part. A spot
// is on the village's walking grid, or else byEye says why the picture plainly shows ground there.
// test/placecards.test.js checks the frames, what they show and the spots; the smoke test
// test/smoke/placecards.mjs checks the pictures against the villages and that they show in whole
// device pixels.

export const PLACE_SIZE = 224;
export const PLACE_DIR = 'icons/places';
/** Picture pixels between the buddy's 24 x 24 box and a frame's edges, at the least. */
export const PLACE_AIR = 4;

export const PLACE_CARDS = {
  // the oak's crown, its trunk and the owl's hollow, every frame on the trunk; the buddy on the grass
  // under the crown
  'bg-meadow': { focus: [322, 444], aim: [358, 452], spot: [316, 482], byEye: 'the grass under the crown, inside the oak\'s walking block' },
  // the wreck's sail with the pirate flag and the parrot, its hull and stern; the buddy on the sand behind it
  'bg-sunset': { focus: [112, 440], spot: [130, 426] },
  // the galleon's mast and torn sail, its stern and the octopus; the buddy on the sea floor behind the stern
  'bg-ocean': { focus: [155, 488], spot: [180, 478] },
  // the crystal mound and the moon worm's cave on the map's bottom edge: the small frames go down to
  // the cave's door and its sign, the wide ones take in the mound and the dish; the buddy beside the door
  'bg-space': { focus: [336, 448], aim: [346, 528], spot: [314, 536], byEye: 'the crater\'s rim beside the door, inside the cave\'s walking block' },
  // the left tower, the dragon asleep on the wall and the gate's arch, the frames as far right as the
  // buddy lets them; the buddy on the grass by the tower
  'bg-castle': { focus: [298, 548], aim: [322, 567], spot: [271, 586] },
  // the stone face and the lava fall beside it, the frames on the face; the buddy on the dark ground
  // right of the fall, 2 clear of it
  'bg-volcano': { focus: [112, 448], aim: [78, 456], spot: [146, 486] },
  // the kapok's crown, trunk and door, the sloth; the buddy on the jungle floor left of the sloth, 3 clear of it
  'bg-rainforest': { focus: [325, 466], spot: [298, 504] },
  // the striped lighthouse on its island; the buddy on the island's rocks by the keeper's house
  'bg-fjord': { focus: [257, 369], spot: [230, 407], byEye: 'the island\'s rocks: the walking grid leaves the island out' },
  // the red rock arch; the buddy on the sand to its right
  'bg-west': { focus: [112, 330], spot: [128, 350] },
  // the Stone Giant asleep: its head and paws in the small frames, all of it with the goblins behind it in
  // the wide ones; the buddy on the sand in front of its paws
  'bg-zion': { focus: [336, 620], aim: [378, 668], spot: [364, 708] },
  // the striped buoy at the island's south end; the buddy on the plaza to its right
  'bg-keys': { focus: [112, 640], aim: [84, 646], spot: [122, 684] },
  // the ship's bell in its stone arms, the sea behind it; the buddy on the sand to its right
  'bg-pirate': { focus: [112, 770], aim: [84, 772], spot: [128, 800] },
  // the rainbow and the pot of gold; the buddy under the rainbow
  'bg-rainbow': { focus: [330, 448], spot: [318, 486] },
  // the star whale with its crown; the buddy behind the whale's back
  'bg-galaxy': { focus: [135, 446], spot: [150, 430] },
};

export const placeFile = (id) => `${PLACE_DIR}/${id}.png`;

/** The 224 x 224 square of village pixels a map's postcard holds: [x, y, w, h]. */
export function placeCut(id) {
  const [fx, fy] = PLACE_CARDS[id].focus;
  return [fx - PLACE_SIZE / 2, fy - PLACE_SIZE / 2, PLACE_SIZE, PLACE_SIZE];
}

/** The buddy's 24 x 24 box in the postcard's pixels: [x, y]. */
export function placeBuddyAt(id) {
  const [x0, y0] = placeCut(id);
  const [sx, sy] = PLACE_CARDS[id].spot;
  return [sx - 12 - x0, sy - 23 - y0];
}

/**
 * The part of a map's postcard that a box shows, for a box w x h picture pixels inside (its inner
 * size in css pixels x the device's pixel ratio / placeScale): [x, y], the frame's corner in the
 * picture. On each axis the frame centres on the map's aim as far as the picture's edges and the
 * buddy's box, with PLACE_AIR to spare, allow:
 *   middle = clamp(aim, lo, hi), lo = max(f/2, buddy's end + AIR - f/2), hi = min(224 - f/2, buddy's start - AIR + f/2).
 * A map with no aim, or a box as big as the picture, is framed round the picture's middle.
 */
export function placeFrame(id, w, h) {
  const { aim } = PLACE_CARDS[id];
  const cut = placeCut(id);
  const buddy = placeBuddyAt(id);
  const middle = (axis, f) => {
    if (!aim || f >= PLACE_SIZE) return PLACE_SIZE / 2;
    const lo = Math.max(f / 2, buddy[axis] + 24 + PLACE_AIR - f / 2);
    const hi = Math.min(PLACE_SIZE - f / 2, buddy[axis] - PLACE_AIR + f / 2);
    return Math.min(Math.max(aim[axis] - cut[axis], lo), hi);
  };
  return [middle(0, w) - w / 2, middle(1, h) - h / 2];
}

/**
 * Device pixels per picture pixel: whole ones, so the villages' dither stays crisp (1.5 would
 * draw columns of 1 and 2 device pixels by turns).
 */
export const placeScale = (dpr) => Math.max(1, Math.round(dpr));

/**
 * The postcard with the buddy in it (buddy: its svg, as buddySvg draws it with no backdrop), to
 * go in a box with overflow hidden and position relative. The picture and the buddy show at once;
 * snapPlaces then draws the two into one picture and shows that in the img, so the buddy stands on
 * the same whole device pixels as the place around it (an svg laid over the picture can land a
 * device pixel off it). Its size comes from --pq (device pixels per picture pixel over the
 * device's pixel ratio, set by snapPlaces); snapPlaces also puts its corner on a whole device pixel.
 */
export function placePicHtml(id, buddy) {
  const [bx, by] = placeBuddyAt(id);
  const key = `${id} ${buddy}`;
  const done = made.get(key);
  let n = looks.get(key);
  if (n === undefined) {
    n = looked += 1;
    looks.set(key, n);
    if (looks.size > 99) looks.delete(looks.keys().next().value);
  }
  return `<span class="place-pic${done ? ' drawn' : ''}" data-place="${id}" data-look="${n}"${done ? ' data-drawing="1"' : ''}><img class="place-img" src="${done || placeFile(id)}" width="${PLACE_SIZE}" height="${PLACE_SIZE}" alt="" draggable="false"><span class="place-buddy" style="--bx:${bx};--by:${by}">${buddy}</span></span>`;
}

// the looks asked for (`${id} ${buddy svg}`), numbered for the page, and the last few drawn: a
// look -> the postcard with that buddy in it, as a data url
const looks = new Map();
let looked = 0;
const made = new Map();
const KEEP = 24;

const load = (src) => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => fail(new Error(`${src.slice(0, 60)} did not load`));
  img.src = src;
});
// the postcards, each loaded once
const cards = new Map();
function postcard(id) {
  if (!cards.has(id)) cards.set(id, load(placeFile(id)).catch((e) => { cards.delete(id); throw e; }));
  return cards.get(id);
}
const svgSrc = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg ', '<svg width="24" height="24" '))}`;

/** Draws a postcard and its buddy, one pixel a picture pixel, and shows them in the card's img. */
function drawPlace(pic) {
  pic.dataset.drawing = '1';
  const key = [...looks].find(([, n]) => n === Number(pic.dataset.look))?.[0];
  const id = pic.dataset.place;
  if (!key?.startsWith(`${id} `)) return;
  const buddy = key.slice(id.length + 1);
  const drawn = made.get(key) ? Promise.resolve(made.get(key)) : Promise.all([postcard(id), load(svgSrc(buddy))]).then(([card, look]) => {
    const c = Object.assign(document.createElement('canvas'), { width: PLACE_SIZE, height: PLACE_SIZE });
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(card, 0, 0);
    const [bx, by] = placeBuddyAt(id);
    g.drawImage(look, bx, by, 24, 24);
    const url = c.toDataURL();
    made.set(key, url);
    if (made.size > KEEP) made.delete(made.keys().next().value);
    return url;
  });
  drawn.then((url) => {
    const img = new Image();
    img.src = url;
    // shown once it is ready to draw, so the card never shows nothing
    return img.decode().then(() => {
      if (!pic.isConnected) return;
      pic.querySelector('.place-img').src = url;
      pic.classList.add('drawn');
    });
  }).catch(() => {}); // the picture and the buddy stay as they are
}

/**
 * Sizes every postcard under root to q device pixels a picture pixel and puts the frame placeFrame
 * gives in its box, on whole device pixels, and draws each one not yet drawn. Run after the
 * pictures are put on the page and again when the layout can have moved (a resize, the fonts
 * arriving).
 */
export function snapPlaces(root = document) {
  const pics = root.querySelectorAll('.place-pic');
  if (!pics.length) return;
  const dpr = window.devicePixelRatio || 1;
  const q = placeScale(dpr);
  const doc = document.documentElement;
  const pq = String(q / dpr);
  if (doc.style.getPropertyValue('--pq') !== pq) doc.style.setProperty('--pq', pq);
  const half = (PLACE_SIZE / 2) * q; // device pixels from the picture's corner to its middle
  // read every box first, then move the pictures, so the page is laid out once
  const at = [...pics].map((pic) => {
    const box = pic.offsetParent;
    if (!box) return null;
    const b = box.getBoundingClientRect();
    const p = pic.getBoundingClientRect();
    const cs = getComputedStyle(pic);
    // the corner the picture is placed from (inside the box's border), in device pixels
    const x0 = (p.left - parseFloat(cs.left)) * dpr;
    const y0 = (p.top - parseFloat(cs.top)) * dpr;
    // the box's inside, in device pixels, and the frame it shows (placeFrame): how far the frame's
    // middle lies from the picture's, in picture pixels (to a millionth, so that a frame round the
    // middle is exactly that)
    const bs = getComputedStyle(box);
    const L = (b.left + parseFloat(bs.borderLeftWidth)) * dpr; const R = (b.right - parseFloat(bs.borderRightWidth)) * dpr;
    const T = (b.top + parseFloat(bs.borderTopWidth)) * dpr; const B = (b.bottom - parseFloat(bs.borderBottomWidth)) * dpr;
    const w = (R - L) / q; const h = (B - T) / q;
    const [fx, fy] = placeFrame(pic.dataset.place, w, h);
    const dx = Math.round((fx + w / 2 - PLACE_SIZE / 2) * 1e6) / 1e6;
    const dy = Math.round((fy + h / 2 - PLACE_SIZE / 2) * 1e6) / 1e6;
    // the frame's middle on the box's middle, the picture's corner on a whole device pixel; a frame
    // moved off the middle (it may be against the picture's edge) keeps the box's inside covered to
    // its last device pixel
    const cover = (v, d, lo, hi) => (d ? Math.max(Math.min(v, Math.floor(lo + 1e-6)), Math.ceil(hi - 1e-6) - PLACE_SIZE * q) : v);
    const x = cover(Math.round((b.left + b.width / 2) * dpr - half - dx * q), dx, L, R);
    const y = cover(Math.round((b.top + b.height / 2) * dpr - half - dy * q), dy, T, B);
    return [pic, `${(x - x0) / dpr}px`, `${(y - y0) / dpr}px`];
  });
  for (const a of at) {
    if (!a) continue;
    const [pic, x, y] = a;
    if (pic.style.left !== x) pic.style.left = x;
    if (pic.style.top !== y) pic.style.top = y;
    if (!pic.dataset.drawing) drawPlace(pic);
  }
}
