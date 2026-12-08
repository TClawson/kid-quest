import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backPose, frontPose, POSE_IDS, FW, FH, headAt } from '../js/skibacks.js';
import { WORN, wornBack, versionColors } from '../js/skiworn.js';
import { liveLook, itemArt, speciesGrid } from '../js/avatar.js';
import { ITEMS, fitsSpecies } from '../js/items.js';
import { mixc, Pic } from '../js/lakekit.js';

// the buddies from behind (js/skibacks.js) and what they wear (js/skiworn.js)
const SPECIES = ['fox', 'bear', 'panda', 'cat', 'dino', 'puppy', 'turtle', 'arcticfox'];
const BACK = POSE_IDS.filter((p) => p !== 'spinB');
const SKI = '#123456'; // a ski color no buddy or thing has
const SLOTS = ['hat', 'neck', 'face', 'hand'];
const WORN_ITEMS = ITEMS.filter((i) => SLOTS.includes(i.slot) && i.id !== 'hand-wand');
const OUT = [42, 24, 56];

const look = (species, outfit = {}) => liveLook({ species, outfit });
const pic = (species, outfit, pose) => (pose === 'spinB' ? frontPose({ species, outfit }, SKI) : backPose(look(species, outfit), pose, SKI));
const px = (p, x, y) => { const o = (y * p.w + x) * 4; return p.d[o + 3] ? [p.d[o], p.d[o + 1], p.d[o + 2]] : null; };
const key = (c) => (c ? c.join(',') : '');
const same = (a, b) => key(a) === key(b);
const isInk = (c) => same(c, OUT);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const SKI_SHADE = mixc(SKI, '#1b1430', 0.3);

/** What a picture shows of one thing: the pixels that differ from the same buddy without it. */
function diff(a, b) { const out = []; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (!same(px(a, x, y), px(b, x, y))) out.push([x, y, px(a, x, y), px(b, x, y)]); return out; }

test('every buddy in every thing it can wear paints in every pose: not empty, inside its box, standing on its skis', () => {
  let n = 0;
  for (const sp of SPECIES) {
    const outfits = [{}, ...WORN_ITEMS.filter((i) => fitsSpecies(i, sp)).map((i) => ({ [i.slot]: i.id }))];
    for (const o of outfits) for (const pose of POSE_IDS) {
      const r = pic(sp, o, pose); const p = r.pic; n += 1;
      const what = `${sp} ${JSON.stringify(o)} ${pose}`;
      assert.equal(p.w, FW, what); assert.equal(p.h, FH, what);
      assert.equal(r.side, pose === 'spinB' ? 'front' : 'back', what);
      let count = 0; let low = -1; let ski = false; let sx = 0; let sn = 0;
      for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) {
        const c = px(p, x, y); if (!c) continue;
        count += 1; low = Math.max(low, y);
        assert.ok(x > 0 && y > 0 && x < p.w - 1 && y < p.h - 1, `${what} touches its box's edge at ${x},${y}`);
        if ((same(c, hex(SKI)) || same(c, SKI_SHADE)) && Math.abs(y - r.ay) <= 3 && Math.abs(x - r.ax) <= 8) ski = true;
        if (y >= r.ay - 12 && y <= r.ay - 4) { sx += x; sn += 1; }
      }
      assert.ok(count > 120, `${what} is (nearly) empty`);
      assert.ok(ski, `${what} has no skis at its foot`);
      assert.ok(low >= r.ay && low <= r.ay + 4, `${what}: its lowest pixel (${low}) is not just under its foot (${r.ay})`);
      if (!Object.keys(o).length) assert.ok(Math.abs(sx / sn - (r.ax + 0.5)) <= 2.5, `${what}: its body is not over its foot (${(sx / sn).toFixed(1)} vs ${r.ax})`);
    }
  }
  assert.ok(n > 3000, `${n} pictures`);
});

test('no pose but the spin\'s front half shows a face', () => {
  // a buddy's eye, as the game draws it: ink with a white glint at its upper right
  const eye = (p, x, y) => isInk(px(p, x, y)) && same(px(p, x + 1, y), [255, 255, 255]) && isInk(px(p, x, y + 1)) && isInk(px(p, x + 1, y + 1));
  const eyes = (p) => { let n = 0; for (let y = 0; y < p.h - 1; y += 1) for (let x = 0; x < p.w - 1; x += 1) if (eye(p, x, y)) n += 1; return n; };
  for (const sp of SPECIES) {
    const open = frontPose({ species: sp, outfit: {} }, SKI); // dizzy: its eyes are spirals
    assert.equal(open.side, 'front');
    for (const o of [{}, { face: 'face-round' }, { hat: 'hat-santa' }, { neck: 'neck-cape' }, { hand: 'hand-mittens' }]) for (const pose of BACK) {
      const r = backPose(look(sp, o), pose, SKI);
      assert.equal(r.side, 'back');
      assert.equal(eyes(r.pic), 0, `${sp} ${JSON.stringify(o)} ${pose} shows an eye`);
    }
  }
  // (the check finds the game's eyes: a buddy facing you, from js/avatar.js's own letters)
  const g = speciesGrid('fox', 'happy');
  const rows = g.grid.slice(g.lift + 6, g.lift + 8).map((r) => r.slice(g.left));
  assert.equal(rows[0].slice(4, 6) + rows[1].slice(4, 6), 'EHEE');
});

test('each buddy\'s back differs from every other\'s in shape, not only in color', () => {
  const shape = (sp) => { const p = backPose(look(sp), 'straight', SKI).pic; return Array.from({ length: p.w * p.h }, (_, i) => { const c = px(p, i % p.w, Math.floor(i / p.w)); return c ? (isInk(c) ? 2 : 1) : 0; }); };
  const S = Object.fromEntries(SPECIES.map((s) => [s, shape(s)]));
  for (const a of SPECIES) for (const b of SPECIES) {
    if (a >= b) continue;
    const d = S[a].reduce((n, v, i) => n + (v !== S[b][i] ? 1 : 0), 0);
    assert.ok(d >= 8, `${a} and ${b} differ in only ${d} pixels of outline and ink`);
  }
});

test('a color version differs from its base only in its colors, in every pose', () => {
  const versions = WORN_ITEMS.filter((i) => i.base);
  assert.ok(versions.length >= 20);
  for (const v of versions) for (const sp of SPECIES.filter((s) => fitsSpecies(v, s))) for (const pose of POSE_IDS) {
    const a = pic(sp, { [v.slot]: v.base }, pose).pic; const b = pic(sp, { [v.slot]: v.id }, pose).pic;
    const turns = new Set([...versionColors(v.id)].filter(([x, y]) => x !== y).map(([x]) => key(hex(x))));
    const shows = diff(a, pic(sp, {}, pose).pic).some(([, , c]) => turns.has(key(c)));
    const what = `${v.id} on ${sp} ${pose}`;
    const map = new Map(); let changed = 0;
    for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) {
      const ca = px(a, x, y); const cb = px(b, x, y);
      assert.equal(Boolean(ca), Boolean(cb), `${what}: not the same shape at ${x},${y}`);
      if (!ca || same(ca, cb)) continue;
      changed += 1;
      const k = key(ca); assert.ok(!map.has(k) || map.get(k) === key(cb), `${what}: one color became two`); map.set(k, key(cb));
    }
    if (shows) assert.ok(changed > 0, `${what}: nothing changed color`);
  }
});

test('every worn thing\'s back is in its own colors (its front\'s, or the ink)', () => {
  for (const sp of SPECIES) {
    const own = new Set([OUT.join(',')]);
    const g = speciesGrid(sp, 'happy');
    for (const v of [...Object.values(g.pal), ...Object.values(g.shade).flat()]) if (typeof v === 'string') own.add(hex(v).join(','));
    for (const it of WORN_ITEMS.filter((i) => fitsSpecies(i, sp) && i.slot !== 'hand')) {
      const front = new Set(own);
      for (const part of [it.id, `${it.id}~blink-a`, `${it.id}~blink-b`, `${it.id}~front`]) for (const row of itemArt(part)?.c || []) for (const c of row) if (c) front.add(hex(c).join(','));
      for (const pose of BACK) for (const [x, y, c] of diff(pic(sp, { [it.slot]: it.id }, pose).pic, pic(sp, {}, pose).pic)) if (c) assert.ok(front.has(key(c)), `${it.id} on ${sp} ${pose}: ${key(c)} at ${x},${y} is not one of its colors`);
    }
  }
});

test('every thing that shows from behind goes with its part; one on one side stays there leaning either way', () => {
  for (const sp of SPECIES) for (const it of WORN_ITEMS.filter((i) => !i.base && i.slot !== 'hand' && fitsSpecies(i, sp))) {
    const w = WORN[it.id]; assert.ok(w, `${it.id} has a back`);
    // (the thing alone; one drawn only over the body, with the body)
    const empty = new Pic(FW, FH);
    const thing = (pose) => {
      const L = look(sp, { [it.slot]: it.id }); const v = wornBack(it.id, pose, sp); if (!v) return [];
      return v.clip ? diff(backPose(L, pose, SKI, ['body', v.z]).pic, backPose(look(sp), pose, SKI, ['body']).pic) : diff(backPose(L, pose, SKI, [v.z]).pic, empty);
    };
    const base = thing('straight');
    if (!base.length) { assert.equal(it.id, 'face-beard', `${it.id} on ${sp} shows nothing from behind`); continue; }
    const on = wornBack(it.id, 'straight', sp).on; // (the part it is on, on this buddy)
    for (const pose of BACK) {
      const v = wornBack(it.id, pose, sp);
      if (!v || v.own) continue; // drawn its own way in this pose
      const [dx, dy] = on === 'back' ? [0, 0] : headAt(pose);
      // (where it is: its colors next to the ink may shade otherwise)
      const moved = new Set(base.map(([x, y]) => `${x + dx},${y + dy}`));
      const got = thing(pose);
      const lost = got.filter(([x, y]) => !moved.has(`${x},${y}`));
      assert.ok(lost.length <= 3, `${it.id} on ${sp} in ${pose} does not go with its ${on} (${lost.length} pixels off: ${lost.slice(0, 4).map(([x, y]) => `${x},${y}`).join(' ')})`);
    }
    // one-sided: not mirrored when leaning right
    const L = thing('left'); const R = thing('right');
    if (!wornBack(it.id, 'left', sp).flip && !wornBack(it.id, 'right', sp).flip && L.length) {
      const [lx] = headAt('left'); const [rx] = headAt('right'); const sh = on === 'back' ? 0 : rx - lx;
      const mid = (list, dx) => list.reduce((s, [x]) => s + x + dx, 0) / list.length;
      const ml = mid(L, sh); const mr = mid(R, 0);
      assert.ok(Math.abs(ml - mr) <= 0.6, `${it.id} on ${sp}: leaning right it is mirrored (${ml.toFixed(1)} vs ${mr.toFixed(1)})`);
    }
  }
});

test('mittens go on the paws in every pose', () => {
  for (const sp of SPECIES) for (const pose of BACK) {
    const d = diff(backPose(look(sp, { hand: 'hand-mittens' }), pose, SKI).pic, backPose(look(sp), pose, SKI).pic);
    const red = d.filter(([, , c]) => same(c, hex('#e03131')) || same(c, hex('#ff6b6b')) || same(c, hex('#a51d1d')));
    const ax = backPose(look(sp), pose, SKI).ax + 0.5;
    assert.ok(red.some(([x]) => x < ax - 3) && red.some(([x]) => x > ax + 3), `${sp} ${pose}: a mitten on each side`);
    assert.ok(d.length <= 30, `${sp} ${pose}: the mittens change ${d.length} pixels`);
    const near = (x) => Math.abs(x - ax) > 2 && Math.abs(x - ax) < 12; // (at the arms, not on the back)
    assert.ok(d.every(([x]) => near(x)), `${sp} ${pose}: the mittens are not only on the hands`);
  }
});

/** A thing's own colors: its front's (and its blinking lights'), not the ink. */
function ownColors(id) {
  const set = new Set();
  for (const part of [id, `${id}~blink-a`, `${id}~blink-b`, `${id}~front`]) for (const row of itemArt(part)?.c || []) for (const c of row) if (c) set.add(hex(c).join(','));
  set.delete(OUT.join(','));
  return set;
}

test('a cape and a robe hang from the shoulders to the boots, wider at the hem, on every buddy', () => {
  const rowsOf = (p) => { const r = new Map(); for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if (px(p, x, y)) { const e = r.get(y) || [x, x]; r.set(y, [Math.min(e[0], x), Math.max(e[1], x)]); } return r; };
  for (const id of ['neck-cape', 'neck-robe']) for (const sp of SPECIES) {
    const what = `${id} on ${sp}`;
    const body = rowsOf(backPose(look(sp), 'straight', SKI, ['body']).pic);
    const shoulders = Math.min(...body.keys()); const boots = Math.max(...body.keys());
    const alone = rowsOf(backPose(look(sp, { neck: id }), 'straight', SKI, ['cloak']).pic);
    const hem = Math.max(...alone.keys());
    assert.ok(hem >= boots, `${what}: it ends at row ${hem}, above the boots (${boots})`);
    const [l, r] = alone.get(shoulders); const [L, R] = alone.get(hem);
    assert.ok(L < l && R > r, `${what}: not wider at the hem (${L}..${R}) than at the shoulders (${l}..${r})`);
    // (and it is seen there, over the legs, dressed)
    const own = ownColors(id); const p = backPose(look(sp, { neck: id }), 'straight', SKI).pic;
    let seen = 0; for (let x = 0; x < p.w; x += 1) if (own.has(key(px(p, x, boots)))) seen += 1;
    assert.ok(seen >= 4, `${what}: only ${seen} pixels of it in the boots' row`);
    // (the arms are under it: at the shoulders all of it shows but its outline)
    let top = 0; for (let x = 0; x < p.w; x += 1) if (own.has(key(px(p, x, shoulders)))) top += 1;
    assert.ok(top >= r - l + 1 - 2, `${what}: at the shoulders only ${top} of its ${r - l + 1} pixels show`);
  }
});

test('on the turtle every neck thing shows outside its shell', () => {
  for (const it of WORN_ITEMS.filter((i) => i.slot === 'neck' && fitsSpecies(i, 'turtle'))) {
    const own = ownColors(it.id);
    for (const pose of ['straight', 'left', 'right', 'plough']) {
      const d = diff(backPose(look('turtle', { neck: it.id }), pose, SKI).pic, backPose(look('turtle'), pose, SKI).pic);
      assert.ok(d.some(([, , c]) => own.has(key(c))), `${it.id} on the turtle ${pose}: none of its colors shows`);
    }
  }
});
