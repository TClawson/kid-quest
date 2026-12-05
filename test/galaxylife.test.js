// Golden Galaxy's flying saucer (js/galaxylife.js): its size, a whole visit (in from the side, a stop
// with its beam and the peace sign, off again), and that it comes where the kid is looking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saucerLife, saucerGeo } from '../js/galaxylife.js';
import { world } from './helpers/lifeworld.mjs';

const AW = 448;
const AH = 600;

test('the saucer is the old one\'s size, its running lights on its rim, the peace sign a hand high', () => {
  const G = saucerGeo();
  assert.ok(G.w >= 30 && G.w <= 33 && G.h >= 13 && G.h <= 15, `${G.w} x ${G.h} (the old one was 31 x 14)`);
  assert.equal(G.mid, (G.w - 1) / 2);
  assert.ok(G.lights.length >= 6, `${G.lights.length} running lights`);
  const rim = new Set(G.lights.map(([, y]) => y));
  assert.equal(rim.size, 1, 'all on one row, the rim');
  assert.ok(G.window.length >= 4, 'a window under it for the beam');
  for (const [, y] of G.window) assert.equal(y, G.h - 2, 'on its underside');
  assert.ok(G.pw >= 7 && G.pw <= 10 && G.ph >= 9 && G.ph <= 12, `the peace sign ${G.pw} x ${G.ph}`);
});

test('a whole saucer visit: in, a stop with the beam and the peace sign, out, and back 9 to 16 s later', () => {
  const VIEW = { top: 120, bottom: 420 };
  const w = world(() => saucerLife({ aw: AW, ah: AH }), VIEW, 5);
  assert.equal(w.life.about().saucer, null);
  assert.ok(w.until((a) => a.saucer, 40), 'it comes about 2 s after the map opens');
  assert.ok(w.t > 1900 && w.t < 2200, `at ${w.t} ms`);
  let s = w.life.about().saucer;
  assert.ok(s.x + s.w <= 0 || s.x >= AW, 'from off the edge');
  assert.ok(s.y >= VIEW.top + 13 && s.y <= VIEW.bottom - 38, `where the kid is looking (${s.y.toFixed(1)})`);
  assert.equal(s.beam, false, 'no beam on the way in');
  assert.ok(w.until((a) => a.saucer.phase === 'wave', 200), 'it stops');
  s = w.life.about().saucer;
  assert.ok(s.stopAt >= AW * 0.3 && s.stopAt <= AW * 0.6, 'a third to well over half way across');
  assert.ok(Math.abs(s.x - s.stopAt) <= 4.5, `stopping where it means to (${(s.x - s.stopAt).toFixed(1)})`);
  assert.equal(s.beam, true, 'the beam shines down');
  let peace = 0; let frames = 0;
  assert.ok(w.until((a) => { frames += 1; if (a.saucer.peace) peace += 1; return a.saucer.phase === 'out'; }, 60), 'and it goes');
  assert.ok(frames >= 24 && frames <= 27, `after 2 s (${frames} steps)`);
  assert.ok(peace >= 10 && peace <= 16, `flashing the peace sign on and off (${peace} of ${frames})`);
  assert.ok(w.until((a) => !a.saucer, 200), 'off the edge');
  const gone = w.t;
  assert.ok(w.until((a) => a.saucer, 400));
  assert.ok(w.t - gone >= 9000 && w.t - gone <= 16100, `back ${w.t - gone} ms later`);
});
