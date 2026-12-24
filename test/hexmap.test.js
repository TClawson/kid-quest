// Portal Skirmish's hexagon map (js/hexmap.js) and its drawings (js/hexart.js, js/battlemap.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE_IDS, PLACES, MIDDLE, dealMap, layout, homeRim, distance, walk, blocked } from '../js/hexmap.js';
import { tileSvg, mapSvg } from '../js/hexart.js';
import { battleMap, orderWords } from '../js/battlemap.js';
import * as R from '../js/battlerules.js';
import { SQUAD_JOBS } from '../js/tablegames.js';

const random = (s) => () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
const count = (s, re) => (s.match(re) || []).length;

test('every map can be played: 49 hexes, no island, a way from each home to every gate, the same for both sides', () => {
  const rnd = random(5);
  const seen = new Set();
  for (let i = 0; i < 2000; i += 1) {
    const m = dealMap(rnd);
    assert.deepEqual([...m.t].sort(), TILE_IDS);
    seen.add(m.t.join('') + m.r.join(''));
    const L = layout(m);
    assert.equal(L.list.length, 49);
    assert.equal(L.at.size, 49, 'no two hexes in one place');
    const open = (c) => c.kind !== 'rock';
    const w = walk(L.gates[3], 40, open);
    assert.equal(w.size + (w.has(L.gates[3]) ? 0 : 1), L.list.filter(open).length, 'no island');
    const rims = [0, 1].map((s) => homeRim(L, s));
    assert.equal(rims[0].length, rims[1].length);
    for (const g of MIDDLE) assert.equal(...rims.map((r) => r.length && 1), 'both sides have a rim');
    assert.deepEqual(...rims.map((r) => Math.min(...r.map((c) => distance(c, L.gates[3])))));
  }
  assert.ok(seen.size > 1900, 'a new map nearly every time');
  assert.equal(PLACES.length, 7);
});

test('a line is blocked by a rock on it, and along an edge only between two rocks', () => {
  const L = layout({ t: [...TILE_IDS], r: [0, 0, 0, 0, 0, 0, 0] });
  const c = L.gates[3];
  const at = (q, r) => L.at.get(`${c.q + q},${c.r + r}`);
  const rocks = (...list) => (x) => list.includes(x);
  assert.ok(blocked(L, c, at(0, 2), rocks(at(0, 1))));
  assert.ok(!blocked(L, c, at(0, 2), rocks(at(1, 0))));
  assert.ok(!blocked(L, c, at(1, 1), rocks(at(0, 1))), 'one rock beside the line');
  assert.ok(blocked(L, c, at(1, 1), rocks(at(0, 1), at(1, 0))), 'between two rocks');
});

test('the drawings: seven named hexes on a tile, every hex on the map, and what the battle knows', () => {
  for (const t of TILE_IDS) assert.equal(count(tileSvg(t), /<text /g), 7, t);
  const b = R.newBattle('skirmish', ['rangers', 'tide'].map((sq) => ({ name: sq, squad: sq, figs: ['line', 'heavy', 'spec'].map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 })) })), 4);
  assert.equal(count(mapSvg(b.map), /<text /g), 49);
  R.setMission(b, 'sparks'); R.startSkirmish(b); R.rollFirst(b);
  const f = R.ready(b)[0];
  R.pick(b, f.id);
  const looks = [{ fill: '#00f' }, { fill: '#f00' }];
  const go = R.reach(b).map((x) => x.id);
  const svg = battleMap(b, looks, { go });
  assert.equal(count(svg, /class="hx-tap"/g), go.length, 'only the hexes it can go to take a tap');
  assert.equal(count(svg, /<image /g), 0, 'nobody is on the map yet');
  R.moveTo(b, go[0]);
  assert.equal(count(battleMap(b, looks), /<image /g), 1);
  assert.equal(count(battleMap(b, looks), /hx-tap/g), 0);
});

test('the robot says its orders with the hexes in them', () => {
  const b = R.newBattle('skirmish', ['rangers', 'ember'].map((sq) => ({ name: sq, squad: sq, figs: ['line', 'heavy', 'spec'].map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 })) })), 4);
  R.setMission(b, 'sparks'); R.startSkirmish(b); R.rollFirst(b); b.side = 0;
  const [f, x] = [b.figs[0], b.figs[3]];
  const say = (s) => orderWords(b, { f: f.id, ...s }, (y) => y.job).words;
  assert.equal(say({ do: 'move', to: 'A4' }), 'Put the line on A4.');
  f.at = 'A4'; x.at = 'B3';
  assert.equal(say({ do: 'move', to: 'C4' }), 'Move the line from A4 to C4.');
  assert.equal(say({ do: 'fire', at: x.id }), 'The line shoots the line!');
  assert.match(say({ do: 'mission', id: 'grab' }), /picks up the Spark on A4/);
  assert.match(orderWords(b, { f: b.figs[5].id, do: 'job', hex: 'B2' }, (y) => y.job).words, /raises a wall on B2/);
});
