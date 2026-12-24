import { test } from 'node:test';
import assert from 'node:assert/strict';
import { villageLayout, VILLAGE_THEMES, BEYOND } from '../js/villagemaps.js';
import { paintVillage } from '../js/villageprops.js';
import { landBuffer, liveSmoke } from '../js/pixelkit.js';
import { coverBoxes, clipAround, behind } from '../js/behind.js';
import { placeVillagers, folkCaps, activeQuest, makeGrid, findPath, standSpot, visitorSpots, landmarkBlock, arrowSpots, labelSpot, bubbleSpot, ARROW_BAND, arrivalStart, plotSign } from '../js/village.js';
import { xmasScene, xmasTreeArt, lanternArt } from '../js/xmaslights.js';
import { adventSpot, adventHouseArt } from '../js/adventart.js';
import { VILLAGER_KINDS, headRows, villagerGrid } from '../js/villageart.js';
import { secretSize } from '../js/treasure-art.js';
import { MAP_THEMES } from '../js/maparts.js';

// what the December things block (xmasvillage.js dressLand): they stand there all month
const decemberBlocks = (L) => {
  const a = adventSpot(L); const { tree, lanterns } = xmasScene(L, { cells: new Map() }, null, a ? [a.box] : []);
  return [[tree.x - 9, tree.y - 9, 18, 10], ...lanterns.map((l) => [l.x - 3, l.y - 4, 6, 5]), [a.x - a.w / 2 + 4, a.y - 30, a.w - 8, 30]];
};

const task = (i, period, name = `Chore ${i}`) => ({ id: `t${i}`, name, period, st: 'todo' });

test('every map has a village', () => {
  assert.deepEqual([...VILLAGE_THEMES].sort(), Object.keys(MAP_THEMES).sort());
});

// Every place a kid needs to reach can be walked to from where the buddy starts, with
// every villager, visitor, pond, the shopkeeper and the landmark standing in the way.
for (const theme of VILLAGE_THEMES) {
  test(`${theme}: every quest, the chest, the shop, the green and the landmark can be reached`, () => {
    const L = villageLayout(theme);
    const size = secretSize(theme);
    const lm = { ...L.landmark, w: L.landmark.w ?? size.w * 2, h: L.landmark.h ?? size.h * 2 };
    const folk = [...L.slots.morning.slice(0, 6), ...L.slots.afternoon.slice(0, 6), L.coach];
    // the busiest green: a pond and a play patch, four visitors
    const visit = { visitors: ['a', 'b', 'c', 'd'].map((id) => ({ id })), areas: [{ side: 'left', kind: 'pond', members: ['a', 'b'] }, { side: 'right', kind: 'soccer', members: ['c'] }] };
    const spots = visitorSpots(visit, L);
    const grid = makeGrid(L, folk, [
      [L.green.left.x - 2, L.green.left.y - 2, L.green.left.w + 4, L.green.left.h + 4],
      ...Object.values(spots).map((p) => [p.x - 7, p.y - 8, 14, 10]),
      [L.shop.x - 7, L.shop.y - 8, 14, 10],
      landmarkBlock(lm),
      ...decemberBlocks(L),
    ]);
    const from = L.start;
    const reach = (what, to) => {
      const path = findPath(grid, from, to);
      assert.ok(path.length, `${theme}: can't walk to ${what} at ${to.x},${to.y}`);
      const end = path[path.length - 1];
      assert.ok(Math.hypot(end.x - to.x, end.y - to.y) < 14, `${theme}: ${what} ends ${Math.round(Math.hypot(end.x - to.x, end.y - to.y))} px away`);
    };
    folk.forEach((s, i) => reach(`quest spot ${i}`, standSpot(grid, s.x, s.y, from.x)));
    reach('the coach', standSpot(grid, L.coach.x, L.coach.y, from.x));
    reach('the shopkeeper', standSpot(grid, L.shop.x, L.shop.y, from.x));
    reach('the chest', standSpot(grid, L.chest.x, L.chest.y, from.x));
    reach('the landmark', L.landmark.stand);
    reach('the music house door', L.music.door);
    reach('the garden gate', L.plot.gate);
    Object.entries(spots).forEach(([id, sp]) => reach(`visitor ${id}`, sp.role === 'fish' ? { x: sp.x - sp.face * 22, y: sp.y + 2 } : standSpot(grid, sp.x, sp.y, from.x)));
    reach('the play patch', { x: L.green.right.x + L.green.right.w / 2, y: L.green.right.y + L.green.right.h + 12 });
    // each visitor can walk in for the day: from past an edge or from a path, at least a little way off
    for (const [id, sp] of Object.entries(spots)) {
      const start = arrivalStart(L, grid, sp);
      assert.ok(start, `${theme}: visitor ${id} has somewhere to walk in from`);
      assert.ok(Math.hypot(start.x - sp.x, start.y - sp.y) >= 20, `${theme}: visitor ${id} walks in from further off than ${Math.round(Math.hypot(start.x - sp.x, start.y - sp.y))} px`);
      const path = findPath(grid, start, sp);
      const end = path[path.length - 1];
      assert.ok(end && Math.hypot(end.x - sp.x, end.y - sp.y) < 20, `${theme}: visitor ${id} can walk in to its spot`);
    }
  });

  test(`${theme}: the kid's garden plot stands by itself, on dry ground`, () => {
    const L = villageLayout(theme);
    const P = L.plot;
    assert.ok(P, `${theme} has a garden plot`);
    assert.ok(P.x >= 20 && P.x + P.w <= L.W - 20 && P.y >= 22 && P.y + P.h + P.fence <= L.H - 18, `${theme}: the garden is inside the village`);
    for (let y = P.y; y <= P.y + P.h + P.fence; y += 2) for (let x = P.x; x <= P.x + P.w; x += 2) assert.ok(!L.inWater(x, y), `${theme}: the plot is in the water at ${x},${y}`);
    // nobody stands on it or right in front of its fence (a villager's bubble reaches 38 over their feet)
    const who = [...L.slots.morning, ...L.slots.afternoon, L.coach, L.shop, L.chest, L.start, L.landmark.stand].filter(Boolean);
    for (const s of who) assert.ok(!(s.x > P.x - 8 && s.x < P.x + P.w + 8 && s.y > P.y - 2 && s.y < P.y + P.h + P.fence + 4), `${theme}: ${s.x},${s.y} stands on the garden plot`);
    for (const h of [L.home, ...L.houses]) assert.ok(h.x >= P.x + P.w || h.x + h.w <= P.x || h.y - 6 >= P.y + P.h + P.fence || h.y + h.h <= P.y, `${theme}: the plot overlaps a house`);
  });

  test(`${theme}: quest spots stand on open ground, apart from each other and the green`, () => {
    const L = villageLayout(theme);
    const size = secretSize(theme);
    const lm = [L.landmark.x, L.landmark.y, L.landmark.w ?? size.w * 2, L.landmark.h ?? size.h * 2];
    const all = [...L.slots.morning.slice(0, 6).map((s) => ({ ...s, what: 'morning' })), ...L.slots.afternoon.slice(0, 6).map((s) => ({ ...s, what: 'afternoon' })), { ...L.shop, what: 'shop' }, { ...L.chest, what: 'chest' }, { ...L.coach, what: 'coach' }];
    const inBox = (x, y, [bx, by, bw, bh], pad = 0) => x > bx - pad && x < bx + bw + pad && y > by - pad && y < by + bh + pad;
    for (const s of all) {
      assert.ok(!L.blocked(s.x, s.y), `${theme}: ${s.what} spot ${s.x},${s.y} is blocked`);
      for (const side of ['left', 'right']) { const g = L.green[side]; assert.ok(!inBox(s.x, s.y, [g.x, g.y, g.w, g.h], 8), `${theme}: ${s.what} ${s.x},${s.y} is on the green`); }
      assert.ok(!inBox(s.x, s.y, lm, 4), `${theme}: ${s.what} ${s.x},${s.y} is on the landmark`);
      for (const o of all) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) >= 24, `${theme}: ${s.what} ${s.x},${s.y} is too close to ${o.what} ${o.x},${o.y}`);
    }
    assert.ok(lm[0] >= 0 && lm[0] + lm[2] <= L.W && lm[1] + lm[3] <= L.H, `${theme}: the landmark fits`);
    // visitors don't stand in water or walls, and fishers have room on both sides of the pond
    for (const s of L.green.idle) assert.ok(!L.blocked(s.x, s.y), `${theme}: idle visitor spot ${s.x},${s.y} is blocked`);
    assert.ok(L.green.left.x >= 50 && L.green.right.x + L.green.right.w <= L.W - 50, `${theme}: the green leaves room for fishers`);
    for (const side of ['left', 'right']) { const g = L.green[side]; for (const [x, y] of [[g.x, g.y], [g.x + g.w, g.y], [g.x, g.y + g.h], [g.x + g.w, g.y + g.h]]) assert.ok(!L.inWater(x, y, 2) && !L.blockedHard(x, y), `${theme}: the ${side} play spot runs into something at ${x},${y}`); }
  });
}

test('a busy day gives some villagers more than one quest, in plan order', () => {
  const tasks = [...Array.from({ length: 7 }, (_, i) => task(i, 'morning')), ...Array.from({ length: 7 }, (_, i) => task(i + 7, 'afternoon'))];
  tasks[1].name = 'Brush teeth'; tasks[4].name = 'Floss';
  const folk = placeVillagers(tasks, villageLayout('bg-meadow'));
  assert.equal(folk.length, 8);
  assert.equal(new Set(folk.map((p) => p.kind)).size, 8, 'no villager twice');
  assert.equal(folk.reduce((n, p) => n + p.tasks.length, 0), 14, 'every quest is given');
  const beaver = folk.find((p) => p.kind === 'beaver');
  assert.deepEqual(beaver.tasks.map((t) => t.name), ['Brush teeth', 'Floss'], 'teeth then floss, from the beaver');
  for (const p of folk) for (let i = 1; i < p.tasks.length; i += 1) assert.ok(tasks.indexOf(p.tasks[i - 1]) < tasks.indexOf(p.tasks[i]));
});

test('a light day keeps one quest per villager', () => {
  const tasks = [task(0, 'morning'), task(1, 'morning'), task(2, 'afternoon')];
  const folk = placeVillagers(tasks, villageLayout('bg-ocean'));
  assert.deepEqual(folk.map((p) => p.tasks.length), [1, 1, 1]);
});

test('villager counts per half of the day', () => {
  assert.deepEqual(folkCaps(3, 4), [3, 4]);
  assert.deepEqual(folkCaps(10, 0), [6, 0]);
  const [a, b] = folkCaps(9, 9);
  assert.ok(a + b <= 8 && a >= 2 && b >= 2);
});

test('a villager works through its quests: next one up, waiting ones last', () => {
  assert.equal(activeQuest([{ st: 'done' }, { id: 'b', st: 'todo' }]).id, 'b');
  assert.equal(activeQuest([{ id: 'a', st: 'pending' }, { id: 'b', st: 'todo' }]).id, 'b');
  assert.equal(activeQuest([{ id: 'a', st: 'pending' }, { st: 'done' }]).id, 'a');
});

test('piano quests go to the music hall on every map', () => {
  for (const theme of VILLAGE_THEMES) {
    const L = villageLayout(theme);
    const folk = placeVillagers([task(0, 'afternoon', 'Homework'), task(1, 'afternoon', 'Piano practice')], L);
    const piano = folk.find((p) => p.tasks[0].name === 'Piano practice');
    const hall = L.slots.afternoon.find((s) => s.likes?.test('piano'));
    assert.deepEqual([piano.x, piano.y], [hall.x, hall.y], theme);
  }
});

// The coach gives the bonus exercise: a villager of its own, on every map, never one of the
// usual villagers.
test('the coach: its own art, 16 pixels wide, and not one of the usual villagers', () => {
  assert.ok(!VILLAGER_KINDS.includes('coach'));
  const grid = villagerGrid('coach');
  assert.ok(grid.every((row) => row.length === 16), 'every row is 16 wide');
  assert.notDeepEqual(grid, villagerGrid('bunny'), 'a body of its own');
  assert.ok(headRows('coach') > 0);
  for (const theme of VILLAGE_THEMES) assert.ok(villageLayout(theme).coach, `${theme} has a coach`);
});

test('arrows to quests off screen sit on the edges, apart, and out of the Today button\'s corner', () => {
  const vw = 400; const vh = 600;
  const list = [
    { id: 'on', sx: 200, sy: 300 },
    { id: 'a', sx: 50, sy: 900 }, { id: 'b', sx: 60, sy: 950 }, { id: 'c', sx: 90, sy: 1000 },
    { id: 'up', sx: 200, sy: -100 },
  ];
  const out = arrowSpots(list, vw, vh, { w: 160, h: 60 });
  assert.deepEqual(out.map((a) => a.id).sort(), ['a', 'b', 'c', 'up'], 'only the ones off screen');
  const bottom = out.filter((a) => a.edge === 'bottom').sort((x, y) => x.left - y.left);
  assert.equal(bottom.length, 3);
  for (const a of bottom) assert.ok(a.left >= 160 + 8 + 26, `${a.id} is clear of the Today button`);
  for (let i = 1; i < bottom.length; i += 1) assert.ok(bottom[i].left - bottom[i - 1].left >= 50, 'and of each other');
  for (const a of out) assert.ok(a.left >= 0 && a.left <= vw && a.top >= 0 && a.top <= vh, `${a.id} is on screen`);
  assert.equal(out.find((a) => a.id === 'up').edge, 'top');
});

test('a visitor\'s speech bubble stays clear of the arrows along the edges and the HUD', () => {
  const vw = 412; const vh = 915;
  const safe = { l: ARROW_BAND, r: vw - ARROW_BAND, t: 110 + ARROW_BAND, b: vh - ARROW_BAND };
  const hud = [{ x: 4, y: 820, w: 180, h: 95 }, { x: 330, y: 830, w: 80, h: 85 }];
  const inside = (r) => r.x >= safe.l && r.x + 140 <= safe.r && r.y >= safe.t && r.y + 40 <= safe.b;
  const clear = (r) => !hud.some((a) => r.x < a.x + a.w && r.x + 140 > a.x && r.y < a.y + a.h && r.y + 40 > a.y);
  // room over the head: it stays there
  assert.deepEqual(bubbleSpot({ cx: 200, top: 400, below: 520, w: 140, h: 40 }, safe, hud), { x: 130, y: 400, below: false });
  // too low (in the arrows' band at the bottom): it moves up just enough
  const low = bubbleSpot({ cx: 260, top: 830, below: 950, w: 140, h: 40 }, safe, hud);
  assert.deepEqual(low, { x: 190, y: vh - ARROW_BAND - 40, below: false });
  // and higher still where it would sit on the Today button
  const lowLeft = bubbleSpot({ cx: 200, top: 830, below: 950, w: 140, h: 40 }, safe, hud);
  assert.ok(lowLeft && !lowLeft.below && inside(lowLeft) && clear(lowLeft), JSON.stringify(lowLeft));
  // under the HUD's top row: it goes under the visitor's feet instead
  const high = bubbleSpot({ cx: 200, top: 100, below: 220, w: 140, h: 40 }, safe, hud);
  assert.ok(high?.below && high.y === 220, JSON.stringify(high));
  // near a side edge: it slides in, and its tail still reaches the visitor
  const side = bubbleSpot({ cx: 80, top: 400, below: 520, w: 140, h: 40 }, safe, hud);
  assert.ok(side.x === ARROW_BAND && side.x <= 80 - 6, JSON.stringify(side));
  // over a HUD button: it steps up or sideways off it
  const hudHit = bubbleSpot({ cx: 100, top: 790, below: 900, w: 140, h: 40 }, safe, hud);
  assert.ok(hudHit && inside(hudHit) && clear(hudHit), JSON.stringify(hudHit));
  // nowhere to go (a visitor in the corner, under the arrows): none, so it keeps quiet
  assert.equal(bubbleSpot({ cx: 20, top: 880, below: 1000, w: 140, h: 40 }, safe, hud), null);
});

test('a quest-time sign moves out from under a speech bubble', () => {
  const L = villageLayout('bg-meadow');
  const sign = [200, 300, 'Morning quests'];
  assert.deepEqual(labelSpot(sign, [], L), sign, 'stays put with nothing in the way');
  const moved = labelSpot(sign, [[185, 296, 30, 12]], L);
  assert.notDeepEqual(moved.slice(0, 2), [200, 300]);
  assert.equal(moved[2], 'Morning quests');
});

test('a quest-time sign with no free spot goes under a passing bubble, not onto somebody', () => {
  const L = villageLayout('bg-meadow');
  // bubbles come and go everywhere; somebody stands right where the sign hangs
  const [x, y] = labelSpot([200, 300, 'Morning quests'], [[0, 0, L.W, L.H, 1], [185, 290, 30, 24, 3]], L);
  assert.ok(Math.abs(x - 200) > 40 || Math.abs(y - 300) > 12, `off whoever stands there (${x}, ${y})`);
});

test('a quest-time sign stays whole in the view it opens with (a narrow phone)', () => {
  const L = villageLayout('bg-meadow');
  const sign = [158, 216, '⬆ 🌅 Morning quests'];
  // a bubble on the sign's left: a wide view moves it as before; a phone's window keeps it inside
  const win = { l: 151, r: 297 };
  const [x, , text] = labelSpot(sign, [[100, 200, 60, 30]], L, { w: 70, win });
  assert.ok(x - 37 >= win.l && x + 37 <= win.r, `whole in the window (${x})`);
  assert.equal(text, sign[2]);
});

// The December things (hand-picked spots in villagemaps.js, or found on the open ground) and the
// garden's sign are drawn over whoever stands behind them, so nobody may ever stand there.
{
  // the decorations' own pixels (xmaskit.js spriteOf keeps them in canvas.buf); no canvas needed
  const pixels = (draw) => {
    const was = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
    try { return draw(); } finally { if (was) globalThis.document = was; else delete globalThis.document; }
  };
  // everyone who may stand in the village: [x, y, w, h] of the body, of a chore bubble, of a name tag
  const folkOf = (L) => {
    const out = [];
    const quest = (s, what) => out.push([what, s.y, [s.x - 8, s.y - 18, 16, 18]], [`${what}'s bubble`, s.y, [s.x - 8, s.y - 38, 17, 15]]);
    for (const half of ['morning', 'afternoon']) L.slots[half].forEach((s, i) => quest(s, `${half} quest giver ${i}`));
    quest(L.coach, 'the coach'); quest(L.shop, 'the shopkeeper');
    out.push(['the chest', L.chest.y, [L.chest.x - 10, L.chest.y - 14, 20, 14]], ['the buddy at the start', L.start.y, [L.start.x - 9, L.start.y - 22, 18, 22]]);
    const guest = (s, what) => out.push([what, s.y, [s.x - 9, s.y - 22, 18, 22]], [`${what}'s name`, s.y, [s.x - 9, s.y + 1, 18, 7]]);
    for (const side of ['left', 'right']) for (const [kind, ids] of [['pond', ['a', 'b']], ['soccer', ['a', 'b']], ['soccer', ['a']]]) Object.values(visitorSpots({ visitors: ids.map((id) => ({ id })), areas: [{ side, kind, members: ids }] }, L)).forEach((s) => guest(s, `a visitor at the ${side} ${kind}`));
    Object.values(visitorSpots({ visitors: ['a', 'b', 'c', 'd'].map((id) => ({ id })), areas: [] }, L)).forEach((s, i) => guest(s, `idle visitor ${i}`));
    return out;
  };
  for (const theme of VILLAGE_THEMES) {
    test(`${theme}: no December thing stands in front of anybody, or on the garden`, () => {
      const L = villageLayout(theme);
      const advent = adventSpot(L);
      const scene = xmasScene(L, { cells: new Map() }, null, advent ? [advent.box] : []);
      assert.ok(advent && scene.tree && scene.lanterns.length, `${theme}: the advent house, the tree and the lanterns have their spots`);
      const art = pixels(() => ({ advent: adventHouseArt(theme), tree: xmasTreeArt(theme), lantern: lanternArt(theme) }));
      const things = [['the advent house', advent, art.advent], ['the Christmas tree', scene.tree, art.tree], ...scene.lanterns.map((l) => [`the lantern at ${l.x},${l.y}`, l, art.lantern])];
      const covered = (at, a, [x, y, w, h]) => { let n = 0; for (let yy = y; yy < y + h; yy += 1) for (let xx = x; xx < x + w; xx += 1) if (a.buf.get(xx - at.x + a.ax - a.buf.pad, yy - at.y + a.ay - a.buf.pad)) n += 1; return n; };
      for (const [what, at, a] of things) {
        for (const [who, foot, box] of folkOf(L)) if (foot <= at.y) assert.equal(covered(at, a, box), 0, `${theme}: ${what} covers ${who} at ${box}`);
        assert.equal(covered(at, a, [L.plot.x, L.plot.y, L.plot.w, L.plot.h]), 0, `${theme}: ${what} covers the garden`);
      }
    });

    test(`${theme}: the garden's sign hangs over nobody`, () => {
      const L = villageLayout(theme);
      const { x, y } = plotSign(L, 34);
      for (const [who, , [bx, by, bw, bh]] of folkOf(L)) assert.ok(x >= bx + bw || x + 34 <= bx || y >= by + bh || y + 18 <= by, `${theme}: the sign at ${x},${y} is on ${who}`);
      // with a drop count it is wider: it may touch a bubble's corner, never a body
      const wide = plotSign(L, 46);
      for (const [who, , [bx, by, bw, bh]] of folkOf(L)) if (!who.endsWith('bubble')) assert.ok(wide.x >= bx + bw || wide.x + 46 <= bx || wide.y >= by + bh || wide.y + 18 <= by, `${theme}: the wide sign at ${wide.x},${wide.y} is on ${who}`);
      assert.ok(wide.x >= 20 && x >= 20 && wide.x + 46 <= L.W - 20, `${theme}: the sign is inside the village`);
    });
  }
}

// ---------- behind things (js/behind.js) ----------

// a village painted without a browser: only what the painter keeps for itself is looked at
globalThis.ImageData ??= class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const feetMap = (L) => {
  const ctx = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({})) });
  const canvas = { getContext: () => ctx };
  ctx.canvas = canvas;
  liveSmoke(() => paintVillage(canvas, L, { homeRoof: '#e03131', areas: [], above: BEYOND })); // (as the village does: the smoke rises for real)
  return { feet: canvas.kqFeet.subarray(BEYOND * L.W), W: L.W, H: L.H };
};
/** How much of somebody w x h with their feet at (x, y) is out of sight. */
const hiddenShare = (map, { x, y }, w = 16, h = 21) => {
  const fx = Math.round(x); const fy = Math.round(y);
  return coverBoxes(map, { x: fx - w / 2, y: fy - h + 1, w, h }, fy).reduce((n, b) => n + b[2] * b[3], 0) / (w * h);
};

test('the feet map: what stands is noted with its foot, the ground and soft shadows are not', () => {
  const canvas = {}; const { px, at, put } = landBuffer(20, 20, 10);
  px(0, 0, '#00ff00', 20, 20);
  at(12, () => px(4, 2, '#884400', 4, 10)); // a post
  at(16, () => { px(4, 11, '#ff0000', 2, 5); px(0, 15, '#00000040', 12, 1); }); // a barrel before it, with a soft shadow
  px(6, 2, '#00ff00', 1, 1); // the ground again
  at((row) => (row > 17 ? 20 : 0), () => px(0, 16, '#006600', 3, 4)); // a hedge painted in one go
  put({ canvas, putImageData() {} });
  const foot = (x, y) => canvas.kqFeet[(y + 10) * 20 + x];
  assert.deepEqual([foot(4, 2), foot(5, 10), foot(4, 11), foot(4, 15), foot(6, 2), foot(0, 15), foot(9, 9), foot(1, 17), foot(1, 18)], [12, 12, 16, 16, 0, 0, 0, 0, 20]);
});

test('who stands behind a thing is hidden by it, who stands before or beside it is not', () => {
  const W = 40; const H = 40; const feet = new Uint16Array(W * H); const map = { feet, W, H };
  for (let y = 10; y < 30; y += 1) feet.fill(30, y * W + 18, y * W + 22); // a post with its foot on row 30
  const box = { x: 8, y: 1, w: 24, h: 24 };
  assert.deepEqual(coverBoxes(map, box, 24), [[18, 10, 4, 15]], 'behind it');
  assert.deepEqual(coverBoxes(map, { ...box, y: 5 }, 28), [], 'on its doorstep');
  assert.deepEqual(coverBoxes(map, { ...box, y: 12 }, 35), [], 'before it');
  assert.deepEqual(coverBoxes(map, { x: -30, y: -10, w: 24, h: 24 }, 13), [], 'off the map');
  assert.equal(clipAround([[18, 10, 4, 15]], 8, 1.5), 'path(evenodd,"M-99-99H199V199H-99ZM10 8.5h4v15h-4Z")');
  // on the element: a clip only behind it, no shadow when the feet are out of sight, and nothing done twice
  const pic = { style: {} }; const on = new Set();
  const host = { querySelector: () => pic, classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) } };
  const hide = behind(host, map, { w: 24, h: 24, under: 1 });
  hide(20, 36); assert.ok(!pic.style.clipPath && !on.size, 'before it: whole');
  hide(20, 24); assert.match(pic.style.clipPath, /^path\(evenodd/); assert.ok(on.has('v-hid'));
  hide(20, 24, true); assert.equal(pic.style.clipPath, '', 'riding the train: whole'); assert.ok(!on.size);
  hide(12, 24); assert.match(pic.style.clipPath, /^path\(evenodd/); assert.ok(!on.has('v-hid'), 'its feet show beside the post');
});

// Nobody may vanish where the game itself puts them. (Up to 45%: looked at one by one, 2026-12-24. The most
// is a fjord visitor behind the kayak rack, its head and shoulders over it, and buddies half round a
// roof's edge or a kelp.)
for (const theme of VILLAGE_THEMES) {
  test(`${theme}: nobody is hidden where the game makes them stand`, () => {
    const L = villageLayout(theme); const map = feetMap(L);
    assert.ok(map.feet.some((v) => v > L.home.y), 'the map says what stands where');
    const slots = [...L.slots.morning, ...L.slots.afternoon]; const lm = L.landmark; const advent = adventSpot(L);
    const areas = ['pond', 'soccer'].flatMap((kind) => [['a'], ['a', 'b']].flatMap((members) => ['left', 'right'].map((side) => ({ visitors: members.map((id) => ({ id })), areas: [{ side, kind, members }] }))));
    const visits = [...areas, { visitors: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })), areas: [] }];
    const grid = makeGrid(L, [...slots, L.coach], [[L.shop.x - 7, L.shop.y - 8, 14, 10], landmarkBlock(lm), ...decemberBlocks(L)]);
    // (a tapped spot in the water or a hedge: the buddy goes to the nearest one it can stand on)
    const walked = (to) => { const e = findPath(grid, L.start, to).at(-1); return e || to; };
    const spots = [];
    const add = (what, at, w, h) => { if (at) spots.push([what, at, w, h]); };
    // at home: the villagers, the coach, the shopkeeper and the visitors
    slots.forEach((s, i) => add(`villager ${i}`, s, 16, 17)); add('the coach', L.coach, 16, 18); add('the shopkeeper', L.shop, 16, 15);
    visits.forEach((v, i) => Object.entries(visitorSpots(v, L)).forEach(([id, s]) => {
      add(`visitor ${id} (${i})`, s);
      add(`the buddy by visitor ${id} (${i})`, s.role === 'fish' ? walked({ x: s.x - s.face * 22, y: s.y + 2 }) : standSpot(grid, s.x, s.y, 0));
    }));
    // the buddy talking to each of them, from either side, and at the chest
    [...slots, L.coach, L.shop, L.chest].forEach((s, i) => [0, L.W].forEach((from) => add(`talk spot ${i} from ${from}`, standSpot(grid, s.x, s.y, from))));
    // every door, going in and coming out again
    for (const [what, d, out] of [['home', L.start, 4], ['the music house', L.music?.door, 4], ['the Craft House', L.craft?.door, 4], ['the bakery', L.bakery?.door, 0], ['the garden', L.plot?.gate, 2]]) { add(what, d); if (d) add(`out of ${what}`, { x: d.x, y: d.y + out }); }
    add('the landmark', lm.stand); add('the advent house', advent?.stand); add('the chest', L.chest, 20, 14);
    for (const side of ['left', 'right']) { const a = L.green[side]; add(`the ${side} play patch`, { x: a.x + a.w / 2, y: a.y + a.h + 12 }); }
    if (theme === 'bg-west') { add('the train platform', { x: 206, y: 198 }); add('the mine', { x: 311, y: 500 }); }
    const bad = spots.map(([what, at, w, h]) => [what, at, hiddenShare(map, at, w, h)]).filter(([, , n]) => n > 0.45);
    assert.deepEqual(bad.map(([what, at, n]) => `${what} at ${Math.round(at.x)},${Math.round(at.y)}: ${Math.round(n * 100)}% hidden`), []);
  });
}
