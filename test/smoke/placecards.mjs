// Browser test for the place cards' postcards (js/placecards.js, icons/places/):
// - the guard: each village is painted again as the postcards were (scripts/placecards-paint.mjs)
//   and its pixels must be the ones the manifest names, and the picture file must hold them too;
//   when a village's painting has changed, its postcard has to be made again
// - in the shop, on a tablet both ways and a phone, at device scales from 1 to 3: every place
//   card's picture has loaded, its buddy stands inside the card's frame, a locked card is grey, and
//   a card's picture and the buy question's are the postcard grown to a whole number of device
//   pixels a village pixel with the buddy in it: a screenshot differs from it in no device pixel
//   inside the frame
// Run: node test/smoke/placecards.mjs [--all]
// By default the shop is checked at seven sizes and scales: the tablet at 1, 1.5 and 2, the tablet
// held upright at 1.5 and 2.625, the phone at 2.625 and 3. --all checks all fifteen (each of the
// three at 1, 1.5, 2, 2.625 and 3).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { parentFamily } from '../helpers/parent-family.mjs';
import { TEST_DAY, at } from '../helpers/clock.mjs';

const REBUILD = 'npm run build:placecards';
const manifest = JSON.parse(fs.readFileSync('icons/places/manifest.json', 'utf8'));
const site = await serve('.');
const browser = await chromium.launch();

try {
  // ---- the guard: the postcards are up to date with the villages
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${site.url}blank`);
    await page.setContent('<!doctype html><meta charset="utf-8">');
    const got = await page.evaluate(async (places) => {
      const P = await import('/scripts/placecards-paint.mjs');
      const out = {};
      for (const [id, m] of Object.entries(places)) out[id] = { painted: await P.pixelPrint(await P.paintPostcard(id)), file: await P.pixelPrint(await P.loadPicture(`/${m.file}`)) };
      return out;
    }, manifest.places);
    for (const [id, m] of Object.entries(manifest.places)) {
      assert.equal(got[id].painted, m.fingerprint, `${id}: the village's painting has changed since its postcard was made: run ${REBUILD} and look at the new ${m.file}`);
      assert.equal(got[id].file, m.fingerprint, `${m.file} is not the picture icons/places/manifest.json names: run ${REBUILD}`);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`the ${Object.keys(got).length} postcards match their villages`);
  }

  // ---- the shop: Esther (a cat in a beanie, in the Forest Village) with coins to spend
  const family = () => {
    const s = parentFamily(TEST_DAY, at(TEST_DAY, '16:30').getTime());
    s.kids.find((k) => k.id === 'kid_esther').spent = -2000;
    return { ...s, day: TEST_DAY };
  };
  async function openShop(viewport, dpr) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: viewport.width < 600 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.install({ time: at(TEST_DAY, '16:30') });
    await page.goto(site.url);
    await page.evaluate((s) => localStorage.setItem('kidquest.v1', JSON.stringify(s)), family());
    await page.reload();
    await page.click('[data-action="open-kid"][data-id="kid_esther"]');
    await page.clock.runFor(1500);
    for (let i = 0; i < 6 && await page.locator('#modal:not([hidden])').count(); i += 1) {
      await page.locator('#modal [data-action="modal-close"]').first().evaluate((b) => b.click());
      await page.clock.runFor(400);
    }
    await page.click('.k-shop');
    await page.waitForSelector('[data-action="wardrobe-back"]');
    await page.click('.shop-tabs .kinds [data-slot="background"]');
    await page.clock.runFor(300);
    await page.waitForFunction(() => [...document.querySelectorAll('.place-pic')].every((p) => p.classList.contains('drawn')));
    return { ctx, page, errors };
  }

  /**
   * Compares the screen with the postcard of a box (an .item-art or the buy question's picture):
   * every device pixel inside the box (the rounded corners left out) must be the postcard's pixel,
   * grown q times from the picture's corner, with the buddy's own pixels over it. The picture's
   * corner is where the layout puts it, give or take q device pixels: the browser's device-scale
   * emulation draws pictures on its own grid of css pixels, so the corner is looked for there
   * (the nearest of the places that match best), and there every pixel must match. The box is
   * drawn on that grid too, rounded on its own, so where its inside is drawn is measured: on a
   * screenshot with the picture hidden, the box's own colour out from its middle to its border.
   */
  async function proof(page, sel, dpr) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    const pic = page.locator(`${sel} .place-pic`);
    await pic.evaluate((p) => { p.style.visibility = 'hidden'; });
    const bare = (await page.screenshot({ animations: 'disabled' })).toString('base64');
    await pic.evaluate((p) => { p.style.visibility = ''; });
    const shot = (await page.screenshot({ animations: 'disabled' })).toString('base64');
    return page.evaluate(async ([s, png, emptyPng, dpr]) => {
      const { placeScale, placeBuddyAt, placeFile, PLACE_SIZE } = await import('/js/placecards.js');
      const box = document.querySelector(s);
      const pic = box.querySelector('.place-pic');
      const id = pic.dataset.place;
      const q = placeScale(dpr);
      const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
      const pixels = (img, w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
      // the postcard file with the buddy's 24 x 24 pixels on it, made here on its own
      const card = Object.assign(document.createElement('canvas'), { width: PLACE_SIZE, height: PLACE_SIZE });
      const cx = card.getContext('2d');
      cx.drawImage(await load(`/${placeFile(id)}`), 0, 0);
      const svg = box.querySelector('.place-buddy svg').outerHTML.replace('<svg ', '<svg width="24" height="24" ');
      const [bx, by] = placeBuddyAt(id);
      cx.drawImage(await load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`), bx, by, 24, 24);
      const want = cx.getImageData(0, 0, PLACE_SIZE, PLACE_SIZE).data;
      // and the picture the page drew is the same picture
      const drawn = pixels(await load(pic.querySelector('.place-img').src), PLACE_SIZE, PLACE_SIZE);
      const same = drawn.every((v, i) => v === want[i]);
      const screen = await load(`data:image/png;base64,${png}`);
      const got = pixels(screen, screen.naturalWidth, screen.naturalHeight);
      const W = screen.naturalWidth;
      // where the layout puts the picture's corner, in device pixels: on a whole one (give or take
      // the 1/64 of a css pixel the layout keeps)
      const p = pic.getBoundingClientRect();
      const px = p.left * dpr; const py = p.top * dpr;
      // the frame: the box inside its border, in whole device pixels, less its rounded corners, as
      // it is drawn: the device pixels of the box's own colour (the picture hidden) in a run out from
      // its middle, across and down
      const b = box.getBoundingClientRect(); const cs = getComputedStyle(box);
      const bw = parseFloat(cs.borderLeftWidth); const rad = Math.max(0, parseFloat(cs.borderTopLeftRadius) - bw) * dpr;
      const empty = pixels(await load(`data:image/png;base64,${emptyPng}`), screen.naturalWidth, screen.naturalHeight);
      const mx = Math.round((b.left + b.width / 2) * dpr); const my = Math.round((b.top + b.height / 2) * dpr);
      const own = (x, y) => { const i = (y * W + x) * 4; const m = (my * W + mx) * 4; return empty[i] === empty[m] && empty[i + 1] === empty[m + 1] && empty[i + 2] === empty[m + 2]; };
      let L = mx; while (own(L - 1, my)) L -= 1;
      let R = mx; while (own(R, my)) R += 1;
      let T = my; while (own(mx, T - 1)) T -= 1;
      let B = my; while (own(mx, B)) B += 1;
      const compare = (X0, Y0) => {
        const corner = (x, y) => {
          const dx = x < L + rad ? L + rad - x : x >= R - rad ? x + 1 - (R - rad) : 0;
          const dy = y < T + rad ? T + rad - y : y >= B - rad ? y + 1 - (B - rad) : 0;
          return dx > 0 && dy > 0 && Math.hypot(dx, dy) > rad - 1.5;
        };
        let n = 0; let bad = 0; let first = null;
        for (let y = T; y < B; y += 1) {
          for (let x = L; x < R; x += 1) {
            if (corner(x, y)) continue;
            const u = Math.floor((x - X0) / q); const v = Math.floor((y - Y0) / q);
            n += 1;
            if (u < 0 || v < 0 || u >= PLACE_SIZE || v >= PLACE_SIZE) { bad += 1; continue; }
            const i = (y * W + x) * 4; const j = (v * PLACE_SIZE + u) * 4;
            if (got[i] !== want[j] || got[i + 1] !== want[j + 1] || got[i + 2] !== want[j + 2]) { bad += 1; first ||= [x, y, [...got.slice(i, i + 3)], [...want.slice(j, j + 3)]]; }
          }
        }
        return { n, bad, first, across: R - L };
      };
      // every corner within q device pixels of the layout's, the nearest of the best ones
      let r = null;
      for (let dy = -q; dy <= q; dy += 1) {
        for (let dx = -q; dx <= q; dx += 1) {
          const X0 = Math.round(px) + dx; const Y0 = Math.round(py) + dy;
          const c = { ...compare(X0, Y0), X0, Y0, off: Math.abs(dx) + Math.abs(dy) };
          if (!r || c.bad < r.bad || (c.bad === r.bad && c.off < r.off)) r = c;
        }
      }
      // the frame, in village pixels: what the box shows across
      const frame = r.across / q;
      return { id, q, same, corner: [px, py], drawnAt: [r.X0 - px, r.Y0 - py].map((v) => Math.round(v * 100) / 100), whole: Math.abs(px - Math.round(px)) < 0.1 && Math.abs(py - Math.round(py)) < 0.1, n: r.n, bad: r.bad, first: r.first, frame: Math.round(frame * 10) / 10 };
    }, [sel, shot, bare, dpr]);
  }

  const SIZES = { tablet: { width: 1280, height: 800 }, 'tablet upright': { width: 800, height: 1280 }, phone: { width: 412, height: 915 } };
  const SCALES = [1, 1.5, 2, 2.625, 3];
  const SOME = { tablet: [1, 1.5, 2], 'tablet upright': [1.5, 2.625], phone: [2.625, 3] };
  const ALL = process.argv.includes('--all');
  const lines = [];
  for (const [name, viewport] of Object.entries(SIZES)) {
    for (const dpr of ALL ? SCALES : SOME[name]) {
      const where = `${name} at ${dpr}`;
      const { ctx, page, errors } = await openShop(viewport, dpr);
      // every card's picture has loaded, and its buddy is inside the card's frame
      const cards = await page.$$eval('.items .item[data-id^="bg-"]', (els, d) => els.map((it) => {
        const art = it.querySelector('.item-art'); const img = it.querySelector('.place-img'); const bud = it.querySelector('.place-buddy svg'); const pic = it.querySelector('.place-pic');
        const a = art.getBoundingClientRect(); const s = bud?.getBoundingClientRect(); const bw = art.clientLeft;
        const q = Math.max(1, Math.round(d));
        // the buddy's room to the frame's edges, in village pixels
        const room = s && Math.min(s.left - a.left - bw, a.right - bw - s.right, s.top - a.top - bw, a.bottom - bw - s.bottom) * d / q;
        return { id: it.dataset.id, loaded: Boolean(img?.complete && img.naturalWidth === 224 && img.naturalHeight === 224 && pic.classList.contains('drawn') && img.src.startsWith('data:image/png')), room, locked: it.classList.contains('locked'), shop: it.classList.contains('shop'), can: Boolean(it.querySelector('.price.can')), filter: getComputedStyle(art).filter, inside: art.contains(img) && art.contains(bud) };
      }), dpr);
      assert.equal(cards.length, Object.keys(manifest.places).length, `${where}: a card for every place`);
      for (const c of cards) {
        assert.ok(c.loaded, `${where}: ${c.id}'s picture has loaded`);
        assert.ok(c.inside, `${where}: ${c.id}'s picture and buddy are in the card's picture box`);
        assert.ok(c.room >= 3, `${where}: ${c.id}'s buddy is inside the frame (${c.room} village pixels to spare)`);
      }
      // a locked card is grey, picture and buddy alike (a streak prize: Golden galaxy)
      const galaxy = cards.find((c) => c.id === 'bg-galaxy');
      assert.ok(galaxy.locked && !galaxy.shop && /grayscale\(1\)/.test(galaxy.filter), `${where}: the locked Golden galaxy is grey`);
      if (dpr === 1.5) {
        const grey = await page.locator('.item[data-id="bg-galaxy"] .item-art').screenshot({ animations: 'disabled' });
        await page.evaluate(() => window.scrollTo(0, 0)); // the picture scrolled down to its card
        const spread = await page.evaluate(async (png) => {
          const i = new Image(); await new Promise((r) => { i.onload = r; i.src = `data:image/png;base64,${png}`; });
          const c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth, height: i.naturalHeight }); const x = c.getContext('2d'); x.drawImage(i, 0, 0);
          const d = x.getImageData(4, 4, c.width - 8, c.height - 8).data; let m = 0;
          for (let k = 0; k < d.length; k += 4) m = Math.max(m, Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]));
          return m;
        }, grey.toString('base64'));
        assert.ok(spread <= 3, `${where}: the locked Golden galaxy's picture and buddy are grey (colour spread ${spread})`);
      }
      // the meadow's card (Esther's own place): the postcard in whole device pixels
      const card = await proof(page, '.item[data-id="bg-meadow"] .item-art', dpr);
      assert.ok(card.whole, `${where}: the meadow card's picture starts on a whole device pixel (${card.corner})`);
      assert.ok(card.same, `${where}: the meadow card's picture is its postcard with the buddy in it`);
      assert.equal(card.bad, 0, `${where}: the meadow card differs from its postcard in ${card.bad} of ${card.n} device pixels (first: ${JSON.stringify(card.first)})`);
      // the buy question (Under the sea, with coins enough)
      await page.click('.items .item[data-id="bg-ocean"]');
      await page.waitForFunction(() => document.querySelector('#modal .place-buy .place-pic.drawn'));
      const buy = await proof(page, '#modal .place-buy', dpr);
      assert.ok(buy.whole, `${where}: the buy question's picture starts on a whole device pixel (${buy.corner})`);
      assert.ok(buy.same, `${where}: the buy question's picture is the postcard with the buddy in it`);
      assert.equal(buy.bad, 0, `${where}: the buy question differs from its postcard in ${buy.bad} of ${buy.n} device pixels (first: ${JSON.stringify(buy.first)})`);
      lines.push(`${where.padEnd(22)} q ${card.q}: card frame ${card.frame}, ${card.n} device px, ${card.bad} differ (drawn ${card.drawnAt} from the layout); buy question frame ${buy.frame}, ${buy.n} device px, ${buy.bad} differ (drawn ${buy.drawnAt})`);
      assert.deepEqual(errors, [], `${where}: no errors`);
      await ctx.close();
    }
  }
  console.log(lines.join('\n'));
  console.log('place cards: ok');
} finally {
  await browser.close();
  site.close();
}
