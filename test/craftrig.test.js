// The Craft House puppet (js/craftrig.js): a scanned animal cut into its overlapping parts and
// moved in whole pixels: walking, hopping, stirring on a perch, blinking and asleep. Checked on
// looks made straight from the page masks (every part its own color) and on a real scan of a
// fake photo of the colored fox page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, pageFor } from '../js/craftpages.js';
import { PATCHES, PAPER, INK, partMasks, zOrder } from '../js/craftpage.js';
import { scanPage, spriteRgba } from '../js/pagescan.js';
import { makePuppet, drawFrame, puppetFrames, sleepPose, mirror, walks, posesFor, movesOf, WALK, HOP, PERCH, STAND, STRIDE, PAD } from '../js/craftrig.js';
import { CRITTER, printPage, shoot } from './helpers/fakephoto.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox');
const HUES = ['#e07b28', '#c9403a', '#3f9a4c', '#3568c9', '#8a56b8', '#f2d83b', '#7b4a2b', '#2b8a8a'];
/** A look with every part in its own flat color, as look B would be. */
function flatLook(t) {
  const m = partMasks(t); const px = new Uint8Array(m.w * m.h);
  for (let k = 0; k < px.length; k += 1) px[k] = m.owner[k] ? ((m.owner[k] - 1) % HUES.length) + 1 : 0;
  return { w: m.w, h: m.h, pal: HUES.slice(0, Math.min(HUES.length, t.parts.length)), px, ink: m.ink };
}
let scanned = null;
function scannedFox() {
  if (scanned) return scanned;
  const colors = { body: '#e07b28', head: '#e8862e', tail: { c: '#d0651c', kind: 'marker' }, 'leg-fn': '#5a3420', 'leg-ff': '#4a2a1a', 'leg-bn': '#5a3420', 'leg-bf': '#4a2a1a' };
  const page = printPage(FOX, { seed: 6, over: 1, colors });
  const r = scanPage([0, 1].map((k) => shoot(page, { fill: 0.85, tilt: 9 - 2 * k, rot: -3 + 4 * k, seed: 70 + k })), [...PAGES, PATCHES], { expect: FOX.id });
  assert.ok(r.ok, r.reason);
  scanned = r;
  return r;
}
const cases = () => [['fox, flat', FOX, flatLook(FOX)], ['critter, flat', CRITTER, flatLook(CRITTER)], ['fox, look A', FOX, scannedFox().lookA], ['fox, look B', FOX, scannedFox().lookB]];
const FROG = PAGES.find((p) => p.id === 'oak-frog'); const OWL = PAGES.find((p) => p.id === 'oak-owl');
const HOPPER = { ...CRITTER, id: 'test-hopper', moves: 'hop' }; const PERCHER = { ...CRITTER, id: 'test-percher', moves: 'perch' };
/** The animals that do not walk: the real frog and owl, and the test critter told to hop and to perch. */
const others = () => [['frog', FROG, flatLook(FROG)], ['owl', OWL, flatLook(OWL)], ['hopper', HOPPER, flatLook(HOPPER)], ['percher', PERCHER, flatLook(PERCHER)]];
const lowRow = (f) => { for (let y = f.h - 1; y >= 0; y -= 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
const topRow = (f) => { for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };

const opaque = (f) => { let c = 0; for (let j = 3; j < f.data.length; j += 4) if (f.data[j]) c += 1; return c; };
/** Clear pixels shut in by the animal (not reachable from the frame's edge). */
function holes(f) {
  const { w, h } = f; const out = new Uint8Array(w * h); const st = [];
  for (let x = 0; x < w; x += 1) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) st.push(y * w, y * w + w - 1);
  while (st.length) {
    const j = st.pop(); if (out[j] || f.data[4 * j + 3]) continue;
    out[j] = 1; const x = j % w;
    if (x > 0) st.push(j - 1); if (x < w - 1) st.push(j + 1); if (j >= w) st.push(j - w); if (j < w * h - w) st.push(j + w);
  }
  const list = []; for (let j = 0; j < w * h; j += 1) if (!out[j] && !f.data[4 * j + 3]) list.push([j % w, Math.floor(j / w)]);
  return list;
}
/** One-pixel slits: clear pixels that were animal while it stood, with animal on both sides. */
function slits(f, stand) {
  const { w, h } = f; const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && f.data[4 * (y * w + x) + 3] > 0; const list = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (op(x, y) || !stand.data[4 * (y * w + x) + 3]) continue;
      if ((op(x - 1, y) && op(x + 1, y)) || (op(x, y - 1) && op(x, y + 1))) list.push([x, y]);
    }
  }
  return list;
}

test('every frame draws, at the sprite size and PAD round it', () => {
  for (const [what, t, look] of cases()) {
    const fr = puppetFrames(look, t);
    const all = [fr.stand, fr.blink, fr.sleep, ...fr.walk];
    assert.equal(fr.walk.length, 4);
    const base = opaque(fr.stand);
    assert.ok(base > 0.3 * look.w * look.h, `${what}: the stand draws`);
    for (const [i, f] of all.entries()) {
      assert.equal(f.w, look.w + 2 * PAD, what); assert.equal(f.h, look.h + 2 * PAD, what);
      assert.equal(f.data.length, f.w * f.h * 4, what);
      const n = opaque(f);
      assert.ok(n > 0.93 * base && n < 1.07 * base, `${what}, frame ${i}: ${n} pixels drawn, ${base} standing`);
    }
    // the walk really moves: every frame differs from standing and from the frame before
    for (let i = 0; i < 4; i += 1) {
      assert.notDeepEqual(fr.walk[i].data, fr.stand.data, `${what}: walk ${i} moves`);
      assert.notDeepEqual(fr.walk[i].data, fr.walk[(i + 3) % 4].data, `${what}: walk ${i} differs from the one before`);
    }
  }
});

test('standing, the puppet is the look itself, pixel for pixel', () => {
  for (const [what, t, look] of cases()) {
    const f = drawFrame(makePuppet(look, t), STAND); const want = spriteRgba(look, partMasks(t).ink);
    let bad = 0;
    for (let y = 0; y < look.h; y += 1) {
      for (let x = 0; x < look.w; x += 1) {
        const a = 4 * (y * look.w + x); const b = 4 * ((y + PAD) * f.w + x + PAD);
        if (want[a + 3] !== f.data[b + 3] || (want[a + 3] && (want[a] !== f.data[b] || want[a + 1] !== f.data[b + 1] || want[a + 2] !== f.data[b + 2]))) bad += 1;
      }
    }
    assert.equal(bad, 0, `${what}: ${bad} pixels differ`);
  }
});

test('no holes or slits open where the parts meet, in any frame of any way of moving', () => {
  for (const [what, t, look] of [...cases(), ...others()]) {
    const fr = puppetFrames(look, t);
    for (const [i, f] of [fr.stand, fr.blink, fr.sleep, ...fr.walk].entries()) {
      assert.deepEqual(holes(f), [], `${what}, frame ${i}: clear holes inside the animal`);
      assert.deepEqual(slits(f, fr.stand), [], `${what}, frame ${i}: one-pixel seams`);
    }
  }
});

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const DARK = rgbOf(INK);
const pixel = (f, j) => (f.data[4 * j + 3] ? [f.data[4 * j], f.data[4 * j + 1], f.data[4 * j + 2]] : null);
const same = (a, b) => a !== null && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** How far a pose moves a part, as the rig groups them (a tail's tip aside): [dx, dy]. */
function shiftOf(pose, role) {
  const b = pose.bob || 0;
  if (role === 'head' || role === 'ear') return [0, b + (pose.head || 0)];
  if (/^leg-.?n$/.test(role)) return pose.near || [0, 0];
  if (/^leg-.?f$/.test(role)) return pose.far || [0, 0];
  return [0, b];
}
/**
 * Where, in a pose, a part shows a pixel that a part in front hides while the animal stands:
 * [[frame pixel, part index]]. Worked out from the page's masks alone, the parts' whole shapes
 * laid down back to front.
 */
function revealed(t, pose, fw) {
  const m = partMasks(t); const top = new Map();
  for (const i of zOrder(t)) {
    const P = m.parts[i]; const [dx, dy] = shiftOf(pose, P.role);
    for (let k = 0; k < m.w * m.h; k += 1) if (P.fill[k]) top.set((Math.floor(k / m.w) + dy + PAD) * fw + (k % m.w) + dx + PAD, [i, !P.show[k]]);
  }
  return [...top].filter(([, v]) => v[1]).map(([j, v]) => [j, v[0]]);
}
const SWING = { near: [3, 0], far: [-3, 0], bob: 0, head: 0, tip: 0 };   // further than the walk ever steps

test('what a part in front hides is painted in with the part\'s own color: a swung leg shows no hole, no paper and no neighbor', (tt) => {
  const far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  for (const [what, t, look] of cases()) {
    const pup = makePuppet(look, t); const m = partMasks(t); const flat = what.endsWith('flat'); const real = what.endsWith('look A');
    // every part is there whole, also where a part in front covers it
    for (const [i, P] of m.parts.entries()) {
      const mine = new Set(pup.pieces.filter((p) => p.part === i).flatMap((p) => [...p.idx])); let whole = 0; for (let k = 0; k < P.fill.length; k += 1) whole += P.fill[k];
      assert.equal(mine.size, whole, `${what}: ${P.id} has its whole shape`);
    }
    let seen = 0; let worst = 0;
    for (const pose of [...WALK, SWING]) {
      const f = drawFrame(pup, pose);
      assert.deepEqual(holes(f), [], `${what}: a hole`);
      for (const [j, i] of revealed(t, pose, f.w)) {
        const c = pixel(f, j); const id = t.parts[i].id;
        assert.ok(c, `${what}: a hole where ${id} came out from under a part in front`);
        if (same(c, DARK)) continue;   // its own outline, or a line on it
        seen += 1;
        if (flat) { assert.ok(same(c, rgbOf(HUES[i % HUES.length])), `${what}: ${id} shows ${c} where it came into view`); continue; }
        const main = scannedFox().lookB.colors[id];
        if (main === PAPER) continue;   // a part the kid left white is white underneath too
        assert.ok(!same(c, rgbOf(PAPER)), `${what}: paper white under ${id}, which was colored`);
        const d = far(c, rgbOf(main)); worst = Math.max(worst, d);
        assert.ok(real ? d < 50 : d === 0, `${what}: ${id} shows ${c} where it came into view, its color is ${main}`);
      }
    }
    assert.ok(seen > 150, `${what}: only ${seen} hidden pixels came into view`);
    if (real) tt.diagnostic(`${what}: ${seen} hidden pixels came into view over the walk and a wide swing, at most ${worst} of 255 from their part's main color`);
  }
});

test('a part\'s lines and solid shapes move with it and leave nothing behind', () => {
  const look = flatLook(FOX); const m = partMasks(FOX); const pup = makePuppet(look, FOX); const rest = drawFrame(pup, STAND);
  // the toe lines on two legs, and the head's eye, nose and mouth
  for (const [id, pose] of [['leg-fn', { ...STAND, near: [2, 0] }], ['leg-bn', { ...STAND, near: [-2, 0] }], ['head', { ...STAND, head: 1 }], ['head', WALK[1]]]) {
    const P = m.parts[FOX.parts.findIndex((p) => p.id === id)]; const [dx, dy] = shiftOf(pose, P.role); const f = drawFrame(pup, pose);
    const inside = [];   // the part's showing pixels at least two in from its edge: any ink there is a line or a solid shape, not the outline
    for (let k = 0; k < m.w * m.h; k += 1) {
      if (!P.show[k]) continue;
      const x = k % m.w; const y = (k - x) / m.w; let deep = x >= 2 && y >= 2 && x < m.w - 2 && y < m.h - 2;
      for (let v = -2; deep && v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) if (!P.show[k + v * m.w + u]) deep = false;
      if (deep) inside.push(k);
    }
    const marks = inside.filter((k) => P.ink[k]); const at = (k, ox, oy) => (Math.floor(k / m.w) + oy + PAD) * f.w + (k % m.w) + ox + PAD;
    assert.ok(marks.length >= 2, `${id}: ${marks.length} pixels of lines on it`);
    assert.equal(inside.filter((k) => same(pixel(rest, at(k, 0, 0)), DARK)).length, marks.length, `${id}: standing, its lines are drawn in the game's ink`);
    for (const k of marks) assert.ok(same(pixel(f, at(k, dx, dy)), DARK), `${id}: a line pixel did not move with it`);
    assert.equal(inside.filter((k) => same(pixel(f, at(k, dx, dy)), DARK)).length, marks.length, `${id}: moved by ${dx}, ${dy}, a line was left behind on it`);
  }
});

test('an animal with two eyes showing shuts both when it blinks', () => {
  const both = { ...CRITTER, id: 'test-two-eyes', eyes: [CRITTER.eyes[0], [CRITTER.eyes[0][0] - 12, CRITTER.eyes[0][1]]] };
  const mk = partMasks(both); const flat = flatLook(both); const pup = makePuppet(flat, both);
  assert.equal(pup.eyes.length, 2); assert.equal(makePuppet(flatLook(CRITTER), CRITTER).eyes.length, 1);
  const open = drawFrame(pup, STAND); const blink = drawFrame(pup, STAND, true);
  const spot = (a) => new Set([...mk.lids[a]].map((k) => (Math.floor(k / mk.w) + PAD) * open.w + (k % mk.w) + PAD));
  for (const a of [0, 1]) {
    let changed = 0;
    for (const j of spot(a)) if ([0, 1, 2, 3].some((c) => open.data[4 * j + c] !== blink.data[4 * j + c])) changed += 1;
    assert.ok(changed >= 1, `eye ${a} shuts (${changed} pixels)`);
  }
  for (const p of PAGES) if (p.eyes) assert.equal(makePuppet(flatLook(p), p).eyes.length, p.eyes.length, `${p.id}: every eye blinks`);
});

test('every page moves in its own way: how its frames are played is told with them, and a home stands still', () => {
  const { moves, eyes, feet, ...bare } = CRITTER;
  const home = { ...bare, id: 'test-home', kind: 'home', parts: CRITTER.parts.map(({ pivot, ...p }) => p) };
  assert.deepEqual([moves, eyes.length, feet], ['walk', 1, 190]);
  assert.equal(walks(FOX), true); assert.equal(walks(CRITTER), true); assert.equal(posesFor(FOX), WALK);
  for (const t of [HOPPER, PERCHER, FROG, OWL, home]) assert.equal(walks(t), false, t.id);
  assert.equal(posesFor(FROG), HOP.poses); assert.equal(posesFor(OWL), PERCH.poses); assert.deepEqual(posesFor(home), [STAND, STAND, STAND, STAND]);
  assert.deepEqual([FROG.moves, OWL.moves], ['hop', 'perch'], 'the real frog hops and the real owl perches');
  for (const t of [FOX, CRITTER, HOPPER, PERCHER, FROG, OWL, home]) {
    const look = flatLook(t); const fr = puppetFrames(look, t); const n = fr.walk.length; const m = movesOf(t);
    assert.equal(n, m.poses.length, t.id);
    for (const [name, list] of [['lift', fr.lift], ['step', fr.step], ['hold', fr.hold]]) {
      assert.equal(list.length, n, `${t.id}: a ${name} for every frame`);
      assert.ok(list.every((v) => Number.isInteger(v) && v >= 0), `${t.id}: ${name} in whole pixels or beats`);
      assert.notEqual(list, m[name], 'a copy: changing it does not change the page\'s way of moving');
    }
    assert.ok(fr.hold.every((v) => v >= 1), t.id); assert.ok(Number.isInteger(fr.rest) && fr.rest >= 0, t.id);
    for (const f of [...fr.walk, fr.sleep, fr.blink]) assert.deepEqual([f.w, f.h], [fr.stand.w, fr.stand.h], `${t.id}: every frame the same size`);
    assert.ok(opaque(fr.stand) > 0.3 * look.w * look.h); assert.deepEqual(holes(fr.stand), []);
    for (const p of [...WALK, ...HOP.poses, ...PERCH.poses]) assert.equal(drawFrame(fr.pup, p).data.length, fr.stand.data.length, `${t.id}: a pose it never takes still draws`);
  }
  // a home: its frames, its blink and its sleep are all its stand
  const fr = puppetFrames(flatLook(home), home);
  for (const f of [...fr.walk, fr.blink, fr.sleep]) assert.deepEqual(f.data, fr.stand.data, 'a home stands still, with no eye to shut');
  assert.deepEqual([fr.lift, fr.step, fr.rest], [[0, 0, 0, 0], [0, 0, 0, 0], 0]);
  // a walk: four frames on the ground, a stride a frame, one beat each, no rest
  const walk = puppetFrames(flatLook(FOX), FOX);
  assert.deepEqual([walk.lift, walk.step, walk.hold, walk.rest], [[0, 0, 0, 0], [STRIDE, STRIDE, STRIDE, STRIDE], [1, 1, 1, 1], 0]);
  assert.deepEqual(WALK, [
    { near: [2, 0], far: [-2, 0], bob: 0, head: 0, tip: 0 }, { near: [0, 0], far: [0, -1], bob: -1, head: 1, tip: 1 },
    { near: [-2, 0], far: [2, 0], bob: 0, head: 0, tip: 0 }, { near: [0, -1], far: [0, 0], bob: -1, head: 1, tip: 1 },
  ], 'the walk is the walk the first animals were given');
});

test('a hop leaves the ground in an arc, travels only in the air, and every frame of it is a frame of its own', () => {
  for (const [what, t, look] of others().filter((c) => c[1].moves === 'hop')) {
    const fr = puppetFrames(look, t); const n = fr.walk.length; const peak = fr.lift.indexOf(Math.max(...fr.lift));
    assert.equal(fr.lift[0], 0, `${what}: it starts on the ground`);
    assert.ok(fr.lift[peak] >= 8, `${what}: the hop is seen (${fr.lift[peak]} pixels up)`);
    for (let i = 1; i <= peak; i += 1) assert.ok(fr.lift[i] > fr.lift[i - 1], `${what}: rising at frame ${i}`);
    for (let i = peak + 1; i < n; i += 1) assert.ok(fr.lift[i] < fr.lift[i - 1], `${what}: falling at frame ${i}`);
    fr.lift.forEach((up, i) => { if (!up) assert.equal(fr.step[i], 0, `${what}: no sliding on the ground (frame ${i})`); });
    assert.ok(fr.step.reduce((a, b, i) => a + b * fr.hold[i], 0) >= 10, `${what}: a hop gets somewhere`);
    assert.ok(fr.rest >= 4, `${what}: it sits a moment between hops`);
    for (let i = 0; i < n; i += 1) {
      assert.notDeepEqual(fr.walk[i].data, fr.stand.data, `${what}: frame ${i} is not the stand`);
      assert.notDeepEqual(fr.walk[i].data, fr.walk[(i + n - 1) % n].data, `${what}: frame ${i} differs from the one before`);
      // the feet never dip under the ground the caller draws: lifted, the lowest pixel is at or above the standing feet
      assert.ok(lowRow(fr.walk[i]) - fr.lift[i] <= lowRow(fr.stand), `${what}: frame ${i} stays above the ground`);
    }
  }
});

test('on its perch a bird keeps its feet where they are while the rest of it stirs', () => {
  for (const [what, t, look] of others().filter((c) => c[1].moves === 'perch')) {
    const fr = puppetFrames(look, t); const pup = fr.pup;
    assert.deepEqual([fr.lift, fr.step], [fr.walk.map(() => 0), fr.walk.map(() => 0)], `${what}: it neither leaves the ground nor travels`);
    assert.ok(fr.rest >= 8, `${what}: it stands still most of the time`);
    // under the lowest pixel of everything that is not a leg, only legs and feet are drawn
    let body = -1; for (const p of pup.pieces) if (p.group !== 'near' && p.group !== 'far') for (const j of p.idx) body = Math.max(body, Math.floor(j / pup.w));
    const from = (body + 2) * pup.w * 4;
    assert.ok(lowRow(fr.stand) - body >= 3, `${what}: there are feet under the body to look at`);
    assert.ok(fr.walk.filter((f) => Buffer.compare(Buffer.from(f.data), Buffer.from(fr.stand.data))).length >= (t === OWL ? fr.walk.length : 2), `${what}: it stirs (an animal with a wing in every frame)`);
    fr.walk.forEach((f, i) => {
      assert.deepEqual(f.data.subarray(from), fr.stand.data.subarray(from), `${what}: frame ${i} leaves the feet alone`);
      assert.equal(lowRow(f), lowRow(fr.stand), `${what}: frame ${i} stands on the same ground`);
    });
  }
  // the real owl's wing lifts on its own: in the frame that shrugs it, wing pixels move while the body's edge does not
  const pup = makePuppet(flatLook(OWL), OWL); const wing = pup.pieces.find((p) => p.role === 'wing');
  assert.ok(wing, 'the owl has a wing');
  assert.ok(PERCH.poses.some((p) => p.parts?.wing && p.parts.wing[1] < 0), 'and a perch frame lifts it');
});

test('asleep, every animal shuts its eyes and sinks, its feet where they stood', () => {
  for (const [what, t, look] of [...cases().slice(0, 2), ...others()]) {
    const fr = puppetFrames(look, t); const pup = fr.pup; const pose = sleepPose(pup);
    assert.deepEqual(fr.sleep.data, drawFrame(pup, pose, true).data, what);
    assert.notDeepEqual(fr.sleep.data, drawFrame(pup, pose, false).data, `${what}: its eyes are shut`);
    assert.notDeepEqual(fr.sleep.data, fr.stand.data, what); assert.notDeepEqual(fr.sleep.data, fr.blink.data, `${what}: more than a blink`);
    assert.ok(topRow(fr.sleep) > topRow(fr.stand), `${what}: it sits lower (${topRow(fr.sleep)} against ${topRow(fr.stand)})`);
    assert.equal(lowRow(fr.sleep), lowRow(fr.stand), `${what}: on the same ground`);
    assert.ok(pose.bob === 0 || pose.bob === 1, what);
  }
  // a belly that is on the ground already does not sink into it
  const flat = pageFor('oak-frog', 10);
  assert.equal(sleepPose(makePuppet(flatLook(flat), flat)).bob, 0, 'the frog as first drawn, lying on its belly');
  assert.equal(sleepPose(makePuppet(flatLook(FOX), FOX)).bob, 1, 'the fox');
});

test('no pose moves a piece further than the room round the sprite', () => {
  for (const p of [...WALK, ...HOP.poses, ...PERCH.poses]) {
    for (const v of [p.near, p.far, p.back, p.front, Array.isArray(p.head) ? p.head : [0, p.head || 0], Array.isArray(p.tip) ? p.tip : [0, p.tip || 0], ...Object.values(p.parts || {})]) {
      if (v) assert.ok(Math.abs(v[0]) <= PAD && Math.abs(v[1]) <= PAD, JSON.stringify(p));
    }
    const up = Math.abs(p.bob || 0) + Math.max(Math.abs(Array.isArray(p.head) ? p.head[1] : p.head || 0), ...Object.values(p.parts || {}).map((v) => Math.abs(v[1])), 0);
    assert.ok(up <= PAD, `a piece riding on the body stays inside too: ${JSON.stringify(p)}`);
  }
  // and one that asks for more is held back, so a frame can never be written outside itself
  const pup = makePuppet(flatLook(CRITTER), CRITTER);
  const wild = drawFrame(pup, { bob: 9, lean: -9, head: [9, 9], near: [-9, 9], far: [9, -9] });
  assert.deepEqual(wild.data, drawFrame(pup, { bob: PAD, lean: -PAD, head: [PAD, 0], near: [-PAD, PAD], far: [PAD, -PAD] }).data);
});

test('the walk keeps its feet and its head steady, and the blink shuts only the eye', () => {
  const look = flatLook(FOX); const pup = makePuppet(look, FOX); const m = partMasks(FOX);
  const stand = drawFrame(pup, STAND);
  const low = (f) => { for (let y = f.h - 1; y >= 0; y -= 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
  const top = (f) => { for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) return y; return -1; };
  for (const p of WALK) {
    const f = drawFrame(pup, p);
    assert.ok(low(f) <= low(stand) && low(f) >= low(stand) - 1, 'the feet stay on the ground, a lifted one a pixel up');
    assert.equal(top(f), top(stand), 'the head (its ear tips) stays level while the body bobs');
  }
  for (const [t, flat] of [[FOX, look], [CRITTER, flatLook(CRITTER)]]) {
    const mk = partMasks(t); const p = makePuppet(flat, t); const open = drawFrame(p, STAND); const blink = drawFrame(p, STAND, true);
    const eye = new Set([...mk.lids[0]].map((k) => (Math.floor(k / mk.w) + PAD) * open.w + (k % mk.w) + PAD)); let changed = 0; let dark = 0;
    for (let j = 0; j < open.w * open.h; j += 1) {
      const same = [0, 1, 2, 3].every((c) => open.data[4 * j + c] === blink.data[4 * j + c]);
      if (!same) { changed += 1; assert.ok(eye.has(j), `${t.id}: the blink changed ${j % open.w}, ${Math.floor(j / open.w)}, away from the eye`); }
      if (eye.has(j) && blink.data[4 * j] < 60 && blink.data[4 * j + 3]) dark += 1;
    }
    assert.ok(changed >= 4, `${t.id}: the blink shows (${changed} pixels)`);
    assert.ok(dark >= 2 && dark <= 0.4 * eye.size, `${t.id}: shut, the eye is a line (${dark} of ${eye.size} pixels dark)`);
  }
});

test('the same look gives the same frames, and mirroring twice gives the frame back', () => {
  const look = scannedFox().lookA;
  const a = puppetFrames(look, FOX); const b = puppetFrames({ ...look, px: Uint8Array.from(look.px) }, FOX);
  for (let i = 0; i < 4; i += 1) assert.deepEqual(a.walk[i].data, b.walk[i].data);
  assert.deepEqual(a.blink.data, b.blink.data);
  const f = a.walk[1]; const m = mirror(f);
  assert.notDeepEqual(m.data, f.data);
  assert.deepEqual(mirror(m).data, f.data);
  assert.throws(() => makePuppet({ ...look, w: look.w - 1 }, FOX), /sprite/);
});
