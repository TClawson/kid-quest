// Coral Cove's rules (js/coverules.js) and its painting (js/coveart.js): every animal keeps inside the
// panel in its own water, they stay out of one another's way, the homes and the way into each, who sleeps
// in them, a stirred trail and who follows it, the school of little fish, which place the back door opens
// on, the lines under the panel, and the painted panel by day and by night.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, PATTERNED } from '../js/craftpages.js';
import { partMasks } from '../js/craftpage.js';
import { makeLive } from '../js/craftlive.js';
import { brainOf } from '../js/craftswim.js';
import { homeFrames } from '../js/craftrig.js';
import { doorOpening } from '../js/preservehome.js';
import { opaqueBox } from '../js/preservestrip.js';
import { hollowLong, homeLong } from '../js/craftrules.js';
import { COVE, KELP_STEPS, KELP_BOX, SURF_STEPS, SURF_H, SHAFT_H, covePixels, kelpPixels, shaftPixels, surfPixels, sandTop } from '../js/coveart.js';
import { WATERS, NIGHT_GLOW, coveCast, coveHomes, standAt, wayIn, guests, sleeperOf, homeLine, faceOf, watersOf, bodyIn, sandRow, doorTo, gap, apart, STIR_MS, NOTICE, stirAt, whoFollows, schoolAt, COVE_HINTS, coveHint, coveTile } from '../js/coverules.js';

const REEF = PAGES.filter((p) => p.zone === 'reef' && p.kind === 'animal'); const HOMES = PAGES.filter((p) => p.zone === 'reef' && p.kind === 'home');
const HUES = ['#e8590c', '#fcc419', '#12b886', '#4dabf7', '#7048e8'];
function flatLook(t, long) { const m = partMasks(t, long); const px = new Uint8Array(m.w * m.h); for (let j = 0; j < px.length; j += 1) if (m.owner[j]) px[j] = 1 + ((m.owner[j] - 1) % HUES.length); return { w: m.w, h: m.h, pal: HUES, px, ink: m.ink }; }
const lives = REEF.map((t) => makeLive(flatLook(t), t, hollowLong(t)));
/** Who lives here as cove.js holds them: { id, home, far, sand, w, h, x, y, face (its eye from its middle) }. */
const folk = REEF.map((t, i) => { const L = lives[i]; const [w, h] = bodyIn(t.id, L); const ids = REEF.map((p) => p.id); return { id: t.id, home: t.home, w, h, face: faceOf(L).face, ...watersOf(t.id, w, h, 5 + i, ids) }; });
/** A home page stood in the Cove, colored flat. */
function standing(t) { const h = coveHomes(alive([t.id, '2026-12-23']), PAGES).find((q) => q.id === t.id); const f = homeFrames(flatLook(t, homeLong(t)), t, homeLong(t)); return { ...h, ...standAt(h, { box: opaqueBox([f.back, f.front].filter(Boolean)), door: f.door, open: doorOpening(t, homeLong(t)) }) }; }
const alive = (...ids) => ({ id: 'kid_ava', craft: { pages: Object.fromEntries(ids.map(([id, d]) => [id, { a: 1, d }])) } });

test('every ocean animal has its own water, and all of it stays in the panel, under the surface and over the sand', () => {
  REEF.forEach((t, i) => {
    assert.ok(WATERS[t.id], t.id); const [w, h] = bodyIn(t.id, lives[i]);
    for (let seed = 1; seed < 20; seed += 1) {
      const q = watersOf(t.id, w, h, seed); const x = q.room.map((v) => q.x + v); const y = q.depth.map((v) => q.y + v);
      assert.ok(x[0] - w / 2 >= 0 && x[1] + w / 2 <= COVE.W && x[1] - x[0] > 120, `${t.id}: ${x}`); assert.ok(q.room[0] <= 0 && q.room[1] >= 0 && q.depth[0] <= 0 && q.depth[1] >= 0);
      if (q.sand) { for (let u = x[0]; u <= x[1]; u += 6) for (const v of y) assert.ok(sandRow(u, v) > sandTop(Math.round(u)) + 6 && sandRow(u, v) < COVE.H - 2, `${t.id} at ${u}: its feet are on the sand`); continue; }
      assert.ok(y[0] - h / 2 >= COVE.top && y[1] > y[0] + 8, `${t.id}: ${y}`);
      for (let u = Math.ceil(x[0]); u <= x[1]; u += 6) assert.ok(y[1] + h / 2 <= sandTop(u) + 7, `${t.id} at ${u} is in the sand`);
    }
  });
  const q = watersOf('reef-somebody', 40, 40); assert.ok(q.room[1] > q.room[0]);
});

test('two neighbors on a shelf share it when both live here, and each has all of its own water when the other does not', () => {
  const ends = (id, ids) => { const q = watersOf(id, 60, 40, 1, ids); return q.room.map((v) => q.x + v); };
  const lion = ends('reef-lionfish', ['reef-lionfish']); const both = ['reef-lionfish', 'reef-mandarin', 'reef-turtle', 'reef-whale', 'reef-hermit'];
  assert.deepEqual(lion, WATERS['reef-lionfish'].x); assert.deepEqual(ends('reef-lionfish', ['reef-lionfish', 'reef-turtle', 'reef-whale', 'reef-hermit']), lion, 'only its own shelf counts');
  assert.ok(ends('reef-lionfish', both)[1] < lion[1] - 60); assert.equal(ends('reef-lionfish', both)[1], ends('reef-mandarin', both)[0]);
  const all = REEF.map((t) => t.id); for (const shelf of [1, 2]) { const row = all.filter((id) => WATERS[id].shelf === shelf).sort((a, b) => WATERS[a].x[0] - WATERS[b].x[0]); row.slice(1).forEach((id, i) => assert.ok(ends(row[i], all)[1] <= ends(id, all)[0], `${row[i]} and ${id}`)); }
});

test('all of them for two minutes hardly ever hide one another, though each swims as it likes', () => {
  // the whale is far behind them all, so it hides nobody; as on the screen, twice a second whoever is in the way is steered elsewhere
  const near = REEF.map((t, i) => [t, lives[i]]).filter(([t]) => !WATERS[t.id].far); const ids = REEF.map((t) => t.id); let over = 0; let ticks = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    let r = seed * 31; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const all = near.map(([t, L], i) => { const [w, h] = bodyIn(t.id, L); return { id: t.id, w, h, ...watersOf(t.id, w, h, seed * 7 + i, ids), brain: brainOf(L, seed * 13 + i), out: null, want: null }; });
    const mid = (a) => { const x = a.x + a.out.x; return [x, a.sand ? sandRow(x, a.y + a.out.y) - a.h / 2 : a.y + a.out.y]; };
    for (let k = 0; k < 12 * 120; k += 1) {
      for (const a of all) { a.out = a.brain.update(1 / 12 + 1e-6, { room: a.room, depth: a.depth, want: a.want, now: Boolean(a.want) }); a.want = null; }
      const at = all.map((a) => { const [x, y] = mid(a); return { id: a.id, x, y, w: a.w, h: a.h }; }); ticks += 1;
      if (at.some((a, i) => at.some((b, j) => j > i && gap(a, b) < 0.7))) over += 1;
      if (k % 6) continue;
      const moves = apart(at.map((p, i) => { const a = all[i]; const to = a.brain.to || [a.out.x, a.out.y]; return { ...p, to: [a.x + to[0], a.sand ? p.y : a.y + to[1]], room: a.room.map((v) => v + a.x), depth: a.sand ? [p.y, p.y] : a.depth.map((v) => v + a.y), still: false }; }), rnd);
      for (const m of moves) { const a = all.find((b) => b.id === m.id); a.brain.steer(m.to[0] - a.x, a.sand ? a.out.y : m.to[1] - a.y); if (['hang', 'nibble', 'bubbles', 'waggle'].includes(a.out.act)) a.want = 'cruise'; }
    }
  }
  assert.ok(over < 0.1 * ticks, `${((100 * over) / ticks).toFixed(1)}% of the time`);
});

test('at bedtime each sleeps where it starts, or in its home, and no two are on top of each other, the whale too', () => {
  const ids = REEF.map((t) => t.id); const homes = HOMES.map(standing);
  for (let seed = 1; seed <= 80; seed += 1) {
    const inBed = seed % 2 ? {} : Object.fromEntries(homes.map((h) => { const a = sleeperOf(folk, h.id); return [a.id, wayIn(h, a).at]; }));
    const beds = REEF.map((t, i) => { const [w, h] = bodyIn(t.id, lives[i]); const q = watersOf(t.id, w, h, seed * 7 + i, ids); const [x, y] = inBed[t.id] || [q.x, q.sand ? sandRow(q.x, q.y) - h / 2 : q.y]; return { id: t.id, w, h, x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }; });
    beds.forEach((a, i) => beds.slice(i + 1).forEach((b) => {
      const over = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
      assert.ok(over < 0.08 * Math.min(a.w * a.h, b.w * b.h), `${a.id} and ${b.id}: ${Math.round((100 * over) / Math.min(a.w * a.h, b.w * b.h))}% of the smaller one`);
    }));
  }
});

test('the homes: a colored one, a dashed one for a page on the rack, none for the others, each on the sand in the panel and clear of the next', () => {
  const kid = alive(['reef-kelp', '2026-12-23']); const rack = (id) => id === 'reef-arch';
  assert.deepEqual(coveHomes(kid, PAGES, () => true, rack).map((h) => [h.id, h.look]), [['reef-kelp', 'color'], ['reef-arch', 'ghost']]);
  assert.deepEqual(coveHomes(kid, PAGES, () => false, rack).map((h) => h.id), ['reef-arch'], 'its picture is on another tablet'); assert.deepEqual(coveHomes(kid, []), []);
  assert.deepEqual(COVE.homes.map((h) => h.id).sort(), HOMES.map((t) => t.id).sort()); for (const t of REEF) assert.ok(HOMES.some((h) => h.id === t.home), `${t.id} has a home`);
  const boxes = HOMES.map(standing).sort((a, b) => a.x - b.x).map((h) => { const [x0, y0, x1, y1] = h.box; assert.ok(x0 >= 4 && x1 < COVE.W - 4 && y0 > COVE.top && Math.abs(y1 - sandTop(h.x)) < 12, `${h.id}: ${h.box}`); assert.ok(x1 - x0 > 90 || y1 - y0 > 90, `${h.id} is big`); return h.box; });
  boxes.slice(1).forEach((b, i) => assert.ok(b[0] > boxes[i][2] + 60, 'room to swim between them'));
});

test('the way in: clear of the home first, then level to its place; an eye looks out of the cave; out of the far side of the arch', () => {
  for (const t of [...HOMES, ...PATTERNED.filter((p) => p.kind === 'home')]) {
    const h = standing(t); const list = guests(folk, t.id); assert.ok(list.length >= 1, `${t.id}: somebody goes in`); if (h.way === 'cave') assert.ok(h.open, 'a cave has an opening');
    for (const a of list) for (const from of [40, h.x - 5, h.x + 5, 920]) {
      const v = wayIn(h, { ...a, x: from }); const [x0, , x1] = h.box; const what = `${a.id} into ${t.id} (${t.n}) from ${from}: ${JSON.stringify(v)}`;
      assert.ok(v.gate[0] + a.w / 2 < x0 || v.gate[0] - a.w / 2 > x1, what); for (const [x, y] of [v.gate, v.at, v.exit]) assert.ok(x - a.w / 2 >= 0 && x + a.w / 2 <= COVE.W && y - a.h / 2 >= COVE.top && y + a.h / 2 <= sandTop(h.x) + 6, what);
      assert.equal(v.turn, v.gate[0] < h.x ? 1 : -1); assert.ok(v.at[0] > x0 && v.at[0] < x1, what); assert.equal(v.gate[1], v.at[1]);
      if (h.way === 'through') assert.ok((v.exit[0] - h.x) * (v.gate[0] - h.x) < 0, what); else assert.deepEqual(v.exit, v.gate);
      if (h.way === 'cave') { const e = [v.at[0] + v.turn * a.face[0], v.at[1] + a.face[1]]; assert.ok(e[0] > h.open[0] + 2 && e[0] < h.open[2] - 2 && e[1] > h.open[1] + 1 && e[1] < h.open[3] - 1, `its eye in the opening: ${e} in ${h.open}, ${what}`); }
    }
  }
});

test('who goes home: not the whale and not the crab; the smallest that sleeps has the bed; and what a tap on a home says', () => {
  const names = (id) => guests(folk, id).map((a) => a.id).sort(); const all = HOMES.flatMap((h) => names(h.id)); assert.ok(!all.includes('reef-whale') && !all.includes('reef-hermit')); assert.equal(all.length, REEF.length - 2);
  for (const h of HOMES) { const a = sleeperOf(folk, h.id); assert.ok(a && !NIGHT_GLOW.includes(a.id)); assert.ok(guests(folk, h.id).every((b) => NIGHT_GLOW.includes(b.id) || b.w * b.h >= a.w * a.h)); assert.equal(sleeperOf([], h.id), null); }
  const h = (id, look = 'color') => ({ id, look }); const only = (...ids) => folk.filter((a) => ids.includes(a.id));
  assert.equal(homeLine(h('reef-kelp', 'ghost'), 'Kelp forest', []), 'Color the kelp forest page, then bring it to life at the camera.'); assert.match(homeLine(h('reef-arch'), 'Sea arch', only('reef-whale')), /much too big for the sea arch/);
  assert.match(homeLine(h('reef-kelp'), 'Kelp forest', only('reef-hermit')), /carries its own home/); assert.match(homeLine(h('reef-coral'), 'Coral reef', only('reef-turtle')), /^Nobody lives in the coral reef yet/); assert.equal(homeLine(h('reef-kelp'), 'Kelp forest', only('reef-turtle')), ''); assert.match(homeLine(h('reef-kelp'), 'Kelp forest', only('reef-turtle'), true), /asleep/);
  for (const t of HOMES) for (const look of ['color', 'ghost']) for (const list of [[], folk, only('reef-whale'), only('reef-hermit')]) assert.ok(homeLine(h(t.id, look), t.name, list, true).length < 80);
});

test('of two in one place the smaller makes way, never one that sleeps', () => {
  const big = { id: 'big', x: 300, y: 80, w: 80, h: 60, to: [320, 80], room: [100, 600], depth: [50, 110], still: false }; const small = { ...big, id: 'small', x: 310, w: 50, h: 50, to: [330, 80] };
  let n = 0; const rnd = () => { n = (n * 7 + 3) % 97; return n / 97; };
  const [m, ...rest] = apart([big, small], rnd); assert.equal(m.id, 'small'); assert.equal(rest.length, 0);
  assert.ok(gap({ ...small, x: m.to[0], y: m.to[1] }, { ...big, x: 320 }) > 1, `it goes well clear: ${m.to}`);
  assert.ok(m.to[0] >= 100 && m.to[0] <= 600 && m.to[1] >= 50 && m.to[1] <= 110);
  assert.equal(apart([big, { ...small, still: true }], rnd)[0].id, 'big'); assert.deepEqual(apart([{ ...big, still: true }, { ...small, still: true }], rnd), []);
  assert.deepEqual(apart([big, { ...small, x: 500, to: [520, 80] }], rnd), [], 'far apart: nobody is sent off');
  assert.deepEqual(apart([big, { ...small, to: [520, 80] }], rnd), [], 'already on its way out');
});

test('a stirred trail: spots along the finger, filled in where it was fast, and who follows', () => {
  const trail = []; assert.equal(stirAt(trail, 100, 100, 0), 1); assert.equal(stirAt(trail, 102, 101, 20), 0, 'it hardly moved');
  assert.equal(stirAt(trail, 160, 100, 40), 10); assert.deepEqual(trail.at(-1), { x: 160, y: 100, t: 40 }); assert.ok(trail.every((p, i) => !i || Math.abs(p.x - trail[i - 1].x) <= 7), 'no gaps');
  assert.equal(stirAt(trail, 400, 100, 40 + STIR_MS), 1, 'a new stir is not joined to an old one');
  const list = [{ id: 'near', x: 120, y: 100, still: true }, { id: 'next', x: 200, y: 100, still: false }, { id: 'far', x: 300, y: 100, still: false }];
  assert.equal(whoFollows(list, 110, 100).id, 'next', 'not one that sleeps'); assert.equal(whoFollows(list, 300 + NOTICE + 1, 100), null); assert.equal(whoFollows([], 0, 0), null);
});

test('the school swims on without jumps, both ways, and bursts apart when it is tapped', () => {
  let was = null; const faces = new Set(); for (let t = 0; t < 260; t += 0.25) { const f = schoolAt(3, t); faces.add(f.face); assert.ok(f.y > COVE.top + 20 && f.y < 120); if (was && was.face === f.face) assert.ok(Math.abs(f.x - was.x) < 4, `${was.x} to ${f.x}`); was = f; }
  assert.equal(faces.size, 2);
  const shoo = { at: 10 }; const wide = [10, 10.5, 12, 30].map((t) => schoolAt(3, t, shoo).wide); assert.equal(wide[0], 1); assert.ok(wide[1] > 1.8 && wide[2] < wide[1] && wide[3] === 1, `${wide}`);
  for (let t = 10; t < 30; t += 0.1) { const a = schoolAt(3, t, shoo); const b = schoolAt(3, t + 0.1, shoo); if (a.face === b.face) assert.ok(Math.abs(a.x - b.x) < 20); }
});

test('the back door opens where the newest animal lives, then where the kid was last', () => {
  assert.equal(doorTo(alive(), PAGES).place, 'hollow'); assert.equal(doorTo(null, PAGES).place, 'hollow');
  const kid = alive(['oak-fox', '2026-12-01'], ['reef-turtle', '2026-12-23']); const first = doorTo(kid, PAGES);
  assert.deepEqual(first, { place: 'cove', newest: 'reef-turtle' });
  assert.equal(doorTo(kid, PAGES, { place: 'hollow', newest: 'reef-turtle' }).place, 'hollow', 'they went up to Oak Hollow and out');
  kid.craft.pages['reef-manta'] = { a: 1, d: '2026-12-24' }; assert.equal(doorTo(kid, PAGES, { place: 'hollow', newest: 'reef-turtle' }).place, 'cove', 'a new one came to life in the ocean');
  kid.craft.pages['oak-owl'] = { a: 1, d: '2026-12-25' }; assert.equal(doorTo(kid, PAGES, { place: 'cove', newest: 'reef-manta' }).place, 'hollow');
});

test('who lives here, and the lines under the panel', () => {
  const kid = alive(['oak-fox', '2026-12-01'], ['reef-octopus', '2026-12-23'], ['reef-turtle', '2026-12-23']);
  assert.deepEqual(coveCast(kid, PAGES).map((p) => p.id), ['reef-turtle', 'reef-octopus']); assert.deepEqual(coveCast(kid, PAGES, (id) => id !== 'reef-turtle').map((p) => p.id), ['reef-octopus']);
  assert.equal(coveHint(), COVE_HINTS.stir); assert.equal(coveHint({ animals: 2, night: true }), COVE_HINTS.glow); assert.equal(coveHint({ animals: 2, night: true, bed: true }), COVE_HINTS.bed);
  assert.equal(coveHint({ animals: 2, stirred: true }), COVE_HINTS.tap); assert.equal(coveHint({ animals: 2, stirred: true, jelly: true }), COVE_HINTS.dark); assert.equal(coveHint({ stirred: true }), '');
  assert.equal(coveHint({ animals: 2, stirred: true, homes: 1, jelly: true }), COVE_HINTS.home); assert.equal(coveHint({ animals: 2, stirred: true, homes: 1, bed: true, night: true }), COVE_HINTS.tap); assert.equal(coveHint({ animals: 2, homes: 1 }), COVE_HINTS.stir);
  const t = PAGES.find((p) => p.id === 'reef-manta'); assert.match(coveTile(kid, t), /hiding in one of your chores/); assert.match(coveTile(kid, t, { rack: true }), /^Color the manta ray page/); assert.match(coveTile(kid, t, { away: true }), /another tablet/);
  assert.match(coveTile({ ...kid, littleGames: true, little: { since: '2026-01-01' } }, t), /brother or sister can share/);
  for (const line of [...Object.values(COVE_HINTS), ...REEF.map((p) => coveTile(kid, p))]) assert.ok(line.length < 80, line);
  for (const id of NIGHT_GLOW) assert.ok(REEF.some((p) => p.id === id));
});

test('the painting: whole and opaque by day and by night, the night much darker, the moving layers their own size', () => {
  const light = (d) => { let s = 0; for (let i = 0; i < d.length; i += 4) { assert.equal(d[i + 3], 255); s += d[i] + d[i + 1] + d[i + 2]; } return s / (d.length / 4) / 3; };
  const day = covePixels(false); const night = covePixels(true); assert.equal(day.length, COVE.W * COVE.H * 4); assert.equal(night.length, day.length);
  assert.ok(light(day) > 2 * light(night), 'night is darker');
  for (let x = 0; x < COVE.W; x += 1) assert.ok(sandTop(x) > 160 && sandTop(x) < COVE.H - 8, `sand at ${x}: ${sandTop(x)}`);
  for (const n of [false, true]) {
    const some = (f, w, h) => { const d = f.data || f; assert.equal(d.length, (f.w || w) * (f.h || h) * 4); let on = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) on += 1; return on; };
    for (const front of [false, true]) assert.ok(some(kelpPixels(n, 0, front), KELP_BOX.w, KELP_BOX.h) > 100); assert.notDeepEqual(kelpPixels(n, 0), kelpPixels(n, KELP_STEPS >> 1), 'the kelp sways');
    assert.ok(some(shaftPixels(n, 0), COVE.W, SHAFT_H) > 100); assert.ok(some(surfPixels(n, 0), COVE.W, SURF_H) > 100); assert.notDeepEqual(surfPixels(n, 0), surfPixels(n, SURF_STEPS >> 1));
  }
});
