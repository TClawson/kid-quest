// The HUD's two drawn states (js/hud.js kidHudHtml): the streak's flame goes cold at 0, and the
// shut shop is a shut shirt with a padlock badge. These were CSS filters on the device's emoji
// before the pixel icons; now each state is its own drawing, so the markup must pick the right one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kidHudHtml } from '../js/hud.js';

const hud = (o) => kidHudHtml({ name: 'Ava', face: '', level: 3, into: 50, streak: 2, coins: 10, gems: 1, family: null, today: '', shop: { open: true, fresh: false }, ...o });
const icons = (html) => [...html.matchAll(/data-icon="([^"]+)"/g)].map((m) => m[1]);
// the streak's span runs up to the coins' span
const streakOf = (html) => html.match(/<span class="k-streak[\s\S]*?(?=<span class="k-coin">)/)[0];
const part = (html, cls) => {
  const m = html.match(new RegExp(`<(span|button) class="${cls}[^"]*"[^>]*>[\\s\\S]*?</\\1>`));
  assert.ok(m, `the HUD has .${cls}`);
  return m[0];
};

test('a streak shows the flame; no streak shows the cold flame', () => {
  for (const streak of [1, 2, 30]) {
    const s = streakOf(hud({ streak }));
    assert.deepEqual(icons(s), ['flame'], `streak ${streak}`);
    assert.match(s, /^<span class="k-streak">/);
    assert.match(s, new RegExp(`</svg></span> ${streak}</span>$`));
  }
  const s = streakOf(hud({ streak: 0 }));
  assert.deepEqual(icons(s), ['flame-cold'], 'streak 0');
  assert.match(s, /^<span class="k-streak zero">/);
});

test('an open shop shows the shirt and no padlock', () => {
  for (const fresh of [false, true]) {
    const html = hud({ shop: { open: true, fresh } });
    const shop = part(html, 'k-sq big k-shop');
    assert.match(shop, /class="k-sq big k-shop open"/);
    assert.match(shop, /aria-label="Shop"/);
    assert.deepEqual(icons(shop), ['shirt'], `fresh ${fresh}`);
    assert.doesNotMatch(shop, /k-lock/);
    assert.equal(/<span class="t-nb">new<\/span>/.test(shop), fresh, 'the new badge only with something new');
  }
});

test('a shut shop shows the shut shirt and the padlock', () => {
  const shop = part(hud({ shop: { open: false, fresh: true } }), 'k-sq big k-shop');
  assert.match(shop, /class="k-sq big k-shop locked"/);
  assert.match(shop, /aria-label="Shop \(shut for now\)"/);
  // the padlock is drawn at two sizes (lock-s, and lock-b for a phone's smaller badge); CSS shows one
  assert.deepEqual(icons(shop), ['shirt-shut', 'lock-s', 'lock-b']);
  assert.match(shop, /<span class="k-lock" aria-hidden="true"><span class="ic" data-icon="lock-s"[\s\S]*<span class="ic" data-icon="lock-b"[\s\S]*<\/span><\/span><\/button>$/);
  assert.doesNotMatch(shop, /t-nb/, 'no new badge on a shut shop');
});
