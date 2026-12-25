// Paints a map's postcard in the browser, for scripts/build-placecards.mjs and the smoke test that
// checks the postcards are up to date (test/smoke/placecards.mjs): the village as the game paints
// it (villageprops.js paintVillage) in summer, by day, with no areas and nothing of December, its
// landmark's still first frame on it where the village puts it, cut to the 224 x 224 square round
// the map's focus (js/placecards.js). Load it from a page served from the repo's root.
import { villageLayout } from '../js/villagemaps.js';
import { paintVillage } from '../js/villageprops.js';
import { PLACE_CARDS, placeCut } from '../js/placecards.js';

const ART = {
  oak: ['oakart', 'OAK', 'startOak'],
  wreck: ['wreckart', 'WRECK', 'startWreck'],
  galleon: ['galleonart', 'GALLEON', 'startGalleon'],
  cave: ['caveart', 'CAVE', 'startCave'],
  gate: ['gateart', 'GATE', 'startGate'],
  stone: ['stoneart', 'STONE', 'startStone'],
  kapok: ['kapokart', 'KAPOK', 'startKapok'],
  goldpot: ['goldpotart', 'GOLDPOT', 'startGoldpot'],
  starwhale: ['starwhaleart', 'STARWHALE', 'startStarwhale'],
  lighthouse: ['lighthouseart', 'LIGHTHOUSE', 'startLighthouse'],
  arch: ['archart', 'ARCH', 'startArch'],
  giant: ['giantart', 'GIANT', 'startGiant'],
  buoy: ['buoyart', 'BUOY', 'startBuoy'],
  bell: ['bellart', 'BELL', 'startBell'],
};
// the landmarks' first frame, as the village draws it when it opens (no one has tapped it)
const FIRST = 1000;

export const PLACE_IDS = Object.keys(PLACE_CARDS);

/** The postcard of a map as a 224 x 224 canvas. */
export async function paintPostcard(id) {
  const L = villageLayout(id);
  const lm = L.landmark;
  const land = paintVillage(document.createElement('canvas'), L, {});
  const whole = Object.assign(document.createElement('canvas'), { width: L.W, height: L.H });
  const ctx = whole.getContext('2d');
  ctx.drawImage(land, 0, 0);
  if (lm?.art) {
    const [file, size, start] = ART[lm.art];
    const m = await import(`../js/${file}.js`);
    const art = Object.assign(document.createElement('canvas'), { width: m[size].w, height: m[size].h });
    m[start](art, { dataset: {} }, null)(FIRST);
    // the village shows the art canvas lm.w wide (css width 100%): the same size, as every one is drawn
    if (art.width !== lm.w) throw new Error(`${id}: the ${lm.art} is ${art.width} wide, the village shows it ${lm.w} wide`);
    ctx.drawImage(art, lm.x, lm.y);
  }
  const [x, y, w, h] = placeCut(id);
  if (x < 0 || y < 0 || x + w > L.W || y + h > L.H) throw new Error(`${id}: the postcard (${x}, ${y}, ${w} x ${h}) runs off the village (${L.W} x ${L.H})`);
  const card = Object.assign(document.createElement('canvas'), { width: w, height: h });
  card.getContext('2d').drawImage(whole, x, y, w, h, 0, 0, w, h);
  return card;
}

/** A fingerprint of a canvas's pixels (its RGBA bytes): the first 16 hex digits of their SHA-256. */
export async function pixelPrint(canvas) {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A picture file's pixels on a canvas. */
export async function loadPicture(src) {
  const img = new Image();
  await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error(`${src} did not load`)); img.src = src; });
  const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}
