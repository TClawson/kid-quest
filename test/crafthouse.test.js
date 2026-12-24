// The Craft House (crafthouse.js, craftrules.js): it stands in every village on its own ground,
// its door can be walked to with the village's own walking, and nothing that could be reached
// before stops being reachable; the rules for what is open today.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { villageLayout, VILLAGE_THEMES } from '../js/villagemaps.js';
import { makeGrid, findPath, standSpot, landmarkBlock, visitorSpots } from '../js/village.js';
import { PROPS } from '../js/villageprops.js';
import { secretSize } from '../js/treasure-art.js';
import { adventSize } from '../js/adventart.js';
import { MAKING_NEEDS_CHORES, PLAY_NEEDS_CHORES, makingOpen, preserveOpen } from '../js/craftrules.js';
import { studioOpen } from '../js/musicrules.js';
import { STATIONS } from '../js/crafthouse.js';
import { PLACES, placeOf, setPlace } from '../js/houserules.js';
import { emptyState, defaultTasks, addDays } from '../js/logic.js';

const overlap = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];
const inBox = (p, [x, y, w, h], pad = 0) => p.x > x - pad && p.x < x + w + pad && p.y > y - pad && p.y < y + h + pad;

for (const theme of VILLAGE_THEMES) {
  test(`${theme}: the Craft House stands on its own ground`, () => {
    const L = villageLayout(theme);
    const c = L.craft;
    assert.ok(c, `${theme} has a Craft House`);
    assert.equal(L.houses.filter((h) => h.craft).length, 1, `${theme}: one Craft House`);
    assert.ok(!c.music, `${theme}: the Craft House is not the music hall`);
    assert.notEqual(L.bakery?.x === c.x && L.bakery?.y === c.y, true, `${theme}: the bakery keeps its own house`);
    const box = [c.x, c.y, c.w, c.h];
    assert.ok(c.x >= 20 && c.x + c.w <= L.W - 20 && c.y >= 22 && c.y + c.h <= L.H - 18, `${theme}: inside the village`);
    for (const h of [L.home, ...L.houses]) if (h !== L.houses.find((x) => x.craft)) assert.ok(!overlap(box, [h.x, h.y - 6, h.w, h.h + 4]), `${theme}: overlaps the house at ${h.x},${h.y}`);
    for (const q of L.props) {
      const f = PROPS[q.kind]?.foot;
      if (!f) continue;
      const foot = q.kind === 'garden' ? [q.x, q.y, q.w || 62, (q.h || 34) + 14] : [q.x + f[0], q.y + f[1], f[2], f[3]];
      assert.ok(!overlap(box, foot), `${theme}: stands on the ${q.kind} at ${q.x},${q.y}`);
    }
    const own = [c.x, c.y - 6, c.w, c.h + 4].join();
    for (const o of L.obstacles) if (o.join() !== own) assert.ok(!overlap(box, o), `${theme}: stands on blocked ground ${o.join(',')}`);
    for (let y = c.y; y <= c.y + c.h + 10; y += 2) {
      for (let x = c.x; x <= c.x + c.w; x += 2) {
        assert.ok(!L.inWater(x, y, 2), `${theme}: in the water at ${x},${y}`);
        if (y < c.y + c.h) assert.ok(!L.onPath(x, y, 0), `${theme}: on a path or plaza at ${x},${y}`);
      }
    }
    // nobody stands on it: the quest givers, the shopkeeper, the chest, the coach, the landmark's viewing spot
    const who = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.chest, L.coach, L.start, L.landmark.stand, ...(L.green.idle || [])].filter(Boolean);
    for (const s of who) assert.ok(!inBox(s, [c.x, c.y - 10, c.w, c.h + 14], 2), `${theme}: ${s.x},${s.y} stands on the Craft House`);
    const size = secretSize(theme);
    assert.ok(!overlap(box, [L.landmark.x, L.landmark.y, L.landmark.w ?? size.w * 2, L.landmark.h ?? size.h * 2]), `${theme}: on the landmark`);
    for (const g of [L.green.left, L.green.right]) assert.ok(!overlap(box, [g.x, g.y, g.w, g.h]), `${theme}: on the visitors' play spot`);
    if (L.plot) assert.ok(!overlap(box, [L.plot.x, L.plot.y, L.plot.w, L.plot.h + L.plot.fence]), `${theme}: on the garden plot`);
    // December: the advent house and the lit tree keep their spots
    if (L.xmas) {
      const [aw, ah] = adventSize(theme);
      const [ax, ay] = L.xmas.advent;
      assert.ok(!overlap([c.x, c.y - 10, c.w, c.h + 18], [ax - aw / 2, ay - ah, aw, ah]), `${theme}: on the advent house's spot`);
      for (const [x, y] of [L.xmas.tree, ...(L.xmas.lanterns || [])]) assert.ok(!inBox({ x, y }, [c.x, c.y - 10, c.w, c.h + 14]), `${theme}: on December's spot ${x},${y}`);
    }
    // the Wild West's train runs round the loop, its ore cart on its own rails
    if (L.rail) for (const [x, y] of L.rail) assert.ok(!inBox({ x, y }, [c.x, c.y - 10, c.w, c.h + 18], 2), `${theme}: on the railway at ${x},${y}`);
  });

  test(`${theme}: the Craft House's door can be walked to, and everything else still can`, () => {
    const L = villageLayout(theme);
    const size = secretSize(theme);
    const lm = { ...L.landmark, w: L.landmark.w ?? size.w * 2, h: L.landmark.h ?? size.h * 2 };
    // the busiest day as test/village.test.js has it: six quest givers each side, the coach, four visitors
    const folk = [...L.slots.morning.slice(0, 6), ...L.slots.afternoon.slice(0, 6), L.coach];
    const visit = { visitors: ['a', 'b', 'c', 'd'].map((id) => ({ id })), areas: [{ side: 'left', kind: 'pond', members: ['a', 'b'] }, { side: 'right', kind: 'soccer', members: ['c'] }] };
    const spots = visitorSpots(visit, L);
    const grid = makeGrid(L, folk, [
      [L.green.left.x - 2, L.green.left.y - 2, L.green.left.w + 4, L.green.left.h + 4],
      ...Object.values(spots).map((p) => [p.x - 7, p.y - 8, 14, 10]),
      [L.shop.x - 7, L.shop.y - 8, 14, 10],
      landmarkBlock(lm),
    ]);
    const from = L.start;
    const reach = (what, to) => {
      const path = findPath(grid, from, to);
      assert.ok(path.length, `${theme}: can't walk to ${what} at ${to.x},${to.y}`);
      const end = path[path.length - 1];
      assert.ok(Math.hypot(end.x - to.x, end.y - to.y) < 14, `${theme}: ${what} ends ${Math.round(Math.hypot(end.x - to.x, end.y - to.y))} px away`);
    };
    reach('the Craft House door', L.craft.door);
    folk.forEach((s, i) => reach(`quest spot ${i}`, standSpot(grid, s.x, s.y, from.x)));
    reach('the shopkeeper', standSpot(grid, L.shop.x, L.shop.y, from.x));
    reach('the chest', standSpot(grid, L.chest.x, L.chest.y, from.x));
    reach('the landmark', L.landmark.stand);
    reach('the music house door', L.music.door);
    // (the other plain houses' doors are not walked to: on the rainbow map the bakery's door is
    // shut in by quest givers on the busiest day, as it was before the Craft House)
    reach('the home door', { x: L.start.x, y: L.start.y });
    reach('the garden gate', L.plot.gate);
  });
}

test('the Craft House: every spot says a short line of its own while it is still to come', () => {
  assert.deepEqual(Object.keys(STATIONS).sort(), ['bench', 'book', 'gate', 'guides', 'lens', 'rack', 'shelf']);
  const lines = new Set();
  for (const [id, s] of Object.entries(STATIONS)) {
    assert.ok(s.name && s.tag && s.soon, `${id} has a name, a sign and a line`);
    assert.ok(s.soon.split(/\s+/).length < 14, `${id}: "${s.soon}" is short`);
    assert.ok(!/[—–]/.test(s.soon), `${id}: no dashes`);
    lines.add(s.soon);
  }
  assert.equal(lines.size, Object.keys(STATIONS).length, 'each line is its own');
  assert.match(STATIONS.gate.soon, /nature preserve/);
});

test('the Craft House is a place the buddy can be, remembered for the day', () => {
  assert.ok(PLACES.includes('craft'));
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  setPlace('kid_a', '2026-12-15', 'craft', storage);
  assert.equal(placeOf('kid_a', '2026-12-15', storage), 'craft');
  // a new day starts at home
  assert.equal(placeOf('kid_a', '2026-12-16', storage), 'house');
});

test('craft rules: making is always open, preserve play waits for chores (Taylor, decision 4)', () => {
  assert.equal(MAKING_NEEDS_CHORES, false);
  assert.equal(PLAY_NEEDS_CHORES, true);
  const day = '2026-12-15';
  const s = emptyState();
  const kid = { id: 'kid_a', name: 'Ava', tasks: defaultTasks(), startDate: addDays(day, -30) };
  s.kids.push(kid);
  // nothing done yet: making is open, play is not
  assert.deepEqual(makingOpen(s, kid, day), { open: true, left: 0, waiting: 0 });
  const shut = preserveOpen(s, kid, day);
  assert.equal(shut.open, false);
  assert.ok(shut.left > 0);
  assert.deepEqual(shut, studioOpen(s, kid, day));
  // with the flag the other way, making waits too, and play doesn't
  assert.deepEqual(makingOpen(s, kid, day, true), studioOpen(s, kid, day));
  assert.deepEqual(preserveOpen(s, kid, day, false), { open: true, left: 0, waiting: 0 });
  // every chore done and checked: play opens
  const today = kid.tasks.filter((t) => t.period !== 'exercise');
  s.log[day] = { kid_a: { tasks: Object.fromEntries(today.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
  assert.equal(preserveOpen(s, kid, day).open, true);
});
