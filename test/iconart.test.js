// The pixel icons (js/iconart.js): every drawing builds whole, with an edge round it; every name the
// screens ask for exists; iconize swaps exactly the emoji it maps; icon() names or hides itself for
// screen readers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ICON_NAMES, icon, iconize, iconPixels, iconDef } from '../js/iconart.js';
import { STATUS_TABS, kidHudHtml, statusHtml, menuHtml } from '../js/hud.js';
import { todayHud, todayListHtml } from '../js/today.js';
import { SLOTS, SPORTS } from '../js/items.js';
import { HOME_SPOTS } from '../js/furniture.js';
import { SEEDS, GARDEN_SPOTS } from '../js/gardenrules.js';

const known = new Set(ICON_NAMES);
const HEX = /^#[0-9a-f]{6}$/i;

// ---- (a) every icon builds

// Most icons are 8 x 8 art in a 10 x 10 grid (the edge round it). The small (-s, -b) and tag-size
// (-t) drawings fit 8 x 8 with their edge: they sit at 2 screen px per art px on lines 12 to 16 px
// tall (in the village, the house and the garden, at one village px per art px). These few have
// their own size.
const OWN_SIZE = { family: [12, 10], bike: [10, 8], hourglass: [7, 8], 'lock-s': [8, 9] };

test('every icon is a whole grid of known letters', () => {
  assert.ok(ICON_NAMES.length > 50, 'the icon set is there');
  assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length, 'no name twice');
  for (const name of ICON_NAMES) {
    assert.match(name, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, `${name}: a plain name`);
    const { rows, pal } = iconDef(name);
    assert.ok(rows.length > 0, `${name} has rows`);
    for (const [y, row] of rows.entries()) {
      assert.equal(row.length, rows[0].length, `${name} row ${y} is as wide as the first`);
      for (const ch of row) {
        if (ch === '.' || ch === '_') continue;
        assert.ok(Object.hasOwn(pal, ch), `${name} row ${y}: '${ch}' has a color`);
      }
    }
    for (const [ch, c] of Object.entries(pal)) {
      assert.match(ch, /^[A-Za-z]$/, `${name}: palette key '${ch}' is a letter`);
      if (Array.isArray(c)) {
        assert.equal(c.length, 2, `${name} '${ch}': [color, 'bare']`);
        assert.match(c[0], HEX, `${name} '${ch}' color`);
        assert.equal(c[1], 'bare', `${name} '${ch}': the only marker is 'bare'`);
      } else {
        assert.match(c, HEX, `${name} '${ch}' color`);
      }
    }
  }
});

test('every icon builds to its expected size', () => {
  for (const name of ICON_NAMES) {
    const { rows, full } = iconDef(name);
    const pad = full ? 0 : 1;
    const { w, h, px } = iconPixels(name);
    assert.equal(w, rows[0].length + 2 * pad, `${name}: width is the art plus its edge`);
    assert.equal(h, rows.length + 2 * pad, `${name}: height is the art plus its edge`);
    assert.equal(px.length, h, `${name}: ${h} rows of pixels`);
    for (const row of px) {
      assert.equal(row.length, w, `${name}: ${w} pixels a row`);
      for (const c of row) assert.ok(c === null || HEX.test(c), `${name}: pixel ${c} is see-through or a color`);
    }
    if (OWN_SIZE[name]) {
      assert.deepEqual([w, h], OWN_SIZE[name], `${name} is ${OWN_SIZE[name].join(' x ')}`);
    } else if (/-[stb]$/.test(name)) {
      assert.ok(w <= 8 && h <= 8, `${name}: a small or tag-size icon fits 8 x 8 (${w} x ${h})`);
    } else {
      assert.deepEqual([w, h], [10, 10], `${name} is 10 x 10`);
    }
    assert.ok(px.some((row) => row.some(Boolean)), `${name} draws something`);
  }
});

test('every icon has an edge round it', () => {
  for (const name of ICON_NAMES) {
    const { rows, pal, full } = iconDef(name);
    const pad = full ? 0 : 1;
    const { w, h, px } = iconPixels(name);
    const at = (x, y) => rows[y]?.[x];
    const bare = (ch) => Array.isArray(pal[ch]);
    for (let y = 0; y < rows.length; y += 1) {
      for (let x = 0; x < rows[y].length; x += 1) {
        const ch = at(x, y);
        const color = px[y + pad][x + pad];
        if (ch === '_') { assert.equal(color, null, `${name} (${x},${y}): a hole stays see-through`); continue; }
        if (ch === '.') continue;
        assert.equal(color, Array.isArray(pal[ch]) ? pal[ch][0] : pal[ch], `${name} (${x},${y}) is its own color`);
        if (bare(ch)) continue; // a tire, a speck, a ray: drawn with no edge
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx; const ny = y + dy;
          const n = at(nx, ny);
          if (n && n !== '.') continue; // another part (or a hole) is there
          const gx = nx + pad; const gy = ny + pad;
          assert.ok(gx >= 0 && gy >= 0 && gx < w && gy < h, `${name} (${x},${y}) '${ch}' has room for its edge`);
          assert.ok(px[gy][gx], `${name}: the edge next to (${x},${y}) '${ch}' is drawn`);
          assert.notEqual(px[gy][gx], color, `${name}: the edge next to (${x},${y}) is darker than '${ch}'`);
        }
      }
    }
  }
});

// ---- (b) every name the screens ask for exists

const sources = Object.fromEntries(readdirSync('js').filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(`js/${f}`, 'utf8')]));
const users = Object.keys(sources).filter((f) => /import \{[^}]*\bicon\b[^}]*\} from '\.\/iconart\.js'/.test(sources[f]));

/** The quoted names in the first argument of each icon(...) call in a source. */
function iconCalls(src) {
  const out = [];
  for (const m of src.matchAll(/(?<![\w.$])icon\(/g)) {
    let i = m.index + m[0].length; let depth = 0; let q = null; let lit = '';
    const lits = [];
    for (; i < src.length; i += 1) {
      const c = src[i];
      if (q) {
        if (c === '\\') { lit += src[i + 1]; i += 1; continue; }
        if (c === q) { if (q === "'" || q === '"') lits.push(lit); q = null; continue; }
        lit += c;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') { q = c; lit = ''; continue; }
      if ('([{'.includes(c)) depth += 1;
      else if (')]}'.includes(c)) { if (depth === 0) break; depth -= 1; } else if (c === ',' && depth === 0) break;
    }
    out.push(...lits.map((name) => ({ name, at: src.slice(0, m.index).split('\n').length })));
  }
  return out;
}

test('the sources that draw icons are the ones this test reads', () => {
  assert.deepEqual(users.sort(), ['app.js', 'craftbench.js', 'garden.js', 'house.js', 'hud.js', 'play-ui.js', 'today.js', 'village.js']);
});

test('every icon named in an icon(...) call exists', () => {
  let n = 0;
  for (const f of users) {
    for (const { name, at } of iconCalls(sources[f])) {
      n += 1;
      assert.ok(known.has(name), `js/${f}:${at} asks for icon '${name}'`);
    }
  }
  assert.ok(n > 60, `the scan finds the calls (${n})`);
  // the one call that builds a name: the exercise row's unreached star and shield
  assert.match(sources['app.js'], /icon\(`\$\{mark\}-off`\)/);
  assert.match(sources['app.js'], /const mark = [^;]*'star' : [^;]*'shield' : null;/);
  for (const name of ['star-off', 'shield-off']) assert.ok(known.has(name), name);
});

/** The names in a table written in a source: icon: '...' or pic: '...' inside the block that starts at head. */
function tableNames(file, head, key = 'icon') {
  const src = sources[file];
  const i = src.indexOf(head);
  assert.ok(i >= 0, `js/${file} has ${head}`);
  const end = src.indexOf('];', i) >= 0 && (src.indexOf('};', i) < 0 || src.indexOf('];', i) < src.indexOf('};', i)) ? src.indexOf('];', i) : src.indexOf('};', i);
  return [...src.slice(i, end).matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((m) => m[1]);
}

test('every icon named in a table exists', () => {
  const tables = {
    SLOTS: SLOTS.map((s) => s.icon),
    STATUS_TABS: STATUS_TABS.filter((t) => t.icon).map((t) => t.icon),
    HOME_SPOTS: HOME_SPOTS.map((s) => s.icon),
    GARDEN_SPOTS: GARDEN_SPOTS.map((s) => s.icon),
    'SEEDS pic': SEEDS.map((s) => s.pic),
    'SPORTS pic': SPORTS.map((s) => s.pic),
    SHOP_KINDS: tableNames('app.js', 'const SHOP_KINDS = ['),
    'the Today groups': tableNames('app.js', "{ id: 'morning', icon:"),
    'the Moves kinds': tableNames('app.js', "const kinds = [{ id: 'body'", 'pic'),
    GARDEN_ICONS: [...sources['app.js'].match(/const GARDEN_ICONS = \{([^}]*)\}/)[1].matchAll(/: '([^']+)'/g)].map((m) => m[1]),
    IN_WORDS: [...sources['iconart.js'].match(/const IN_WORDS = \{([\s\S]*?)\n\};/)[1].matchAll(/\['([^']+)', '[^']*'\]/g)].map((m) => m[1]),
    SIGN_ICONS: [...sources['village.js'].match(/const SIGN_ICONS = \{([^}]*)\}/)[1].matchAll(/: '([^']+)'/g)].map((m) => m[1]),
  };
  const counts = { SLOTS: SLOTS.length, HOME_SPOTS: HOME_SPOTS.length, GARDEN_SPOTS: GARDEN_SPOTS.length, 'SEEDS pic': SEEDS.length, 'SPORTS pic': SPORTS.length, SHOP_KINDS: 3, 'the Today groups': 4, 'the Moves kinds': 1, GARDEN_ICONS: 3, IN_WORDS: 9, STATUS_TABS: 1, SIGN_ICONS: 6 };
  for (const [table, names] of Object.entries(tables)) {
    assert.equal(names.length, counts[table], `${table}: every entry has a name`);
    for (const name of names) assert.ok(known.has(name), `${table}: icon '${name}'`);
  }
  // the shop's House & garden tags are tag-size drawings
  for (const name of [...tables.HOME_SPOTS, ...tables.GARDEN_SPOTS, ...tables['SEEDS pic']]) assert.match(name, /-t$/, `${name} is tag-size`);
  // any other icon: '...' or pic: '...' written as a plain name in these files is an icon too
  for (const f of [...users, 'items.js', 'furniture.js', 'gardenrules.js']) {
    for (const m of sources[f].matchAll(/\b(?:icon|pic): '([a-z][a-z0-9-]*)'/g)) assert.ok(known.has(m[1]), `js/${f}: '${m[1]}'`);
  }
});

test('the HUD, Status, Menu and Today markup builds in every state', () => {
  const hud = (o) => kidHudHtml({ name: 'Ava', face: '', level: 3, into: 50, streak: 2, coins: 10, gems: 1, family: null, today: '', shop: { open: true, fresh: false }, ...o });
  for (const family of [null, { happy: false, done: 1, total: 3, pct: 33 }, { happy: true, done: 3, total: 3, pct: 100 }]) {
    for (const shop of [{ open: true, fresh: true }, { open: false }]) hud({ family, shop, streak: 0 });
  }
  for (const tab of STATUS_TABS) statusHtml({ kidId: 'k', name: 'Ava', sub: '', tab: tab.id, body: '', tricks: true });
  for (const music of [true, false]) {
    for (const sound of [true, false]) {
      for (const open of [true, false]) menuHtml({ kidId: 'k', music, sound, kids: 2, parents: { open, waiting: 1 } });
    }
  }
  for (const waiting of [0, 2]) todayHud({ toGo: 1, waiting, total: 3, complete: false, segments: ['done', 'waiting', ''], chest: null });
  const groups = ['sunrise', 'sun', 'moon', 'dumbbell'].map((pic, i) => ({ id: ['morning', 'afternoon', 'evening', 'exercise'][i], icon: pic, name: 'G', note: '', rows: [{ id: 'r', icon: '🪥', name: 'Brush teeth', star: true, sub: '🪙 5 · ⭐', state: 'todo', next: true, action: 'go' }, { id: 'a', icon: '🧸', name: 'Floor', star: false, sub: '', state: 'waiting', next: false, action: 'ask' }] }));
  for (const open of [true, false]) {
    for (const text of ['A chest', 'A <b>gold</b> chest']) todayListHtml({ kidId: 'k', head: '', groups, chest: { text, ready: open }, shop: { open, text: 'Shop' }, plan: true });
  }
});

// ---- (c) iconize

const IN_WORDS = {
  '🪙': ['coin', 'coin'], '💎': ['gem', 'gem'], '⭐': ['star', 'star'], '🌟': ['star', 'star'],
  '🛡': ['shield', 'shield'], '❄': ['snowflake', 'snowflake'], '💪': ['dumbbell', 'muscle'],
  '🎹': ['piano', 'piano'], '🎄': ['tree', 'Christmas tree'],
};
const one = (html) => {
  const all = [...html.matchAll(/<span class="ic"[^>]*data-icon="([^"]+)"[^>]*>/g)];
  assert.equal(all.length, 1, `one icon in ${html.slice(0, 80)}`);
  return { name: all[0][1], tag: all[0][0], rest: html.replace(/<span class="ic"[\s\S]*?<\/svg><\/span>/, '[]') };
};

test('iconize maps the same emoji the source does', () => {
  const src = sources['iconart.js'].match(/const IN_WORDS = \{([\s\S]*?)\n\};/)[1];
  const inSource = Object.fromEntries([...src.matchAll(/'([^']+)': \['([^']+)', '([^']+)'\]/g)].map((m) => [m[1], [m[2], m[3]]]));
  assert.deepEqual(inSource, IN_WORDS);
});

test('iconize draws each mapped emoji as its icon, with and without U+FE0F', () => {
  for (const [emoji, [name, label]] of Object.entries(IN_WORDS)) {
    for (const e of [emoji, `${emoji}️`]) {
      const big = one(iconize(`Get 5 ${e} now`));
      assert.equal(big.name, name, `${e} is ${name}`);
      assert.match(big.tag, new RegExp(`role="img" aria-label="${label}"`), `${e} is named ${label}`);
      assert.equal(big.rest, 'Get 5 [] now', `${e}: the words round it stay, and no U+FE0F is left`);
      const small = one(iconize(`Get 5 ${e} now`, { small: true }));
      assert.equal(small.name, known.has(`${name}-s`) ? `${name}-s` : name, `${e} small`);
      assert.match(small.tag, new RegExp(`aria-label="${label}"`));
    }
  }
  assert.equal(iconize('🪙🪙').match(/data-icon="coin"/g).length, 2, 'every one in a line');
});

test('iconize leaves other text as it is', () => {
  for (const s of ['', 'Brush teeth', 'Hello 🔥 world', '🎉 party &amp; <b>cake</b>', '✓ done · 3 left', '️ alone', '🛏️ bed']) {
    assert.equal(iconize(s), s);
    assert.equal(iconize(s, { small: true }), s);
  }
});

// ---- (d) icon() and screen readers

test('icon() with a label is an image with that name, escaped', () => {
  const html = icon('coin', { label: 'a "b" <c> & \'d\'' });
  const tag = html.match(/^<span [^>]*>/)[0];
  assert.match(tag, /role="img"/);
  assert.match(tag, /aria-label="a &#34;b&#34; &#60;c&#62; &#38; &#39;d&#39;"/);
  assert.doesNotMatch(tag, /aria-hidden/);
  assert.match(html, /<svg [^>]*shape-rendering="crispEdges"[^>]*>(<rect [^>]+\/>)+<\/svg><\/span>$/);
});

test('icon() without a label is hidden from screen readers', () => {
  for (const name of ICON_NAMES) {
    const tag = icon(name).match(/^<span [^>]*>/)[0];
    assert.match(tag, /aria-hidden="true"/, name);
    assert.doesNotMatch(tag, /role=|aria-label/, name);
    assert.match(tag, new RegExp(`data-icon="${name}"`), name);
  }
  assert.match(icon('star', { cls: 'p-star' }), /^<span class="ic p-star" /);
});

test('icon() refuses a name it has no drawing for', () => {
  assert.throws(() => icon('no-such-icon'), /no icon 'no-such-icon'/);
  assert.throws(() => iconPixels('no-such-icon'), /no icon 'no-such-icon'/);
  assert.throws(() => iconDef('no-such-icon'), /no icon 'no-such-icon'/);
});
