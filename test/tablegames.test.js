// The tabletop games' paper playtest kit (js/tablegames.js): the two guides on the guide shelf,
// which figure plays which job, the material perks, and the printed rules, cards and pieces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  JOBS, SQUAD_JOBS, KIT_SQUADS, PERKS, perksOf, starboardGuide, skirmishGuide, starboardPages, skirmishPages,
  moveDiagram, figureCard, pieceSvg, rangeStickSvg, MISSIONS, SB_RULES, SK_JOBS, SK_SQUAD, SQUAD_TRAITS,
} from '../js/tablegames.js';
import { checkGuide, wordCount } from '../js/guidekit.js';
import { GUIDES, guideInfo, printPagesHtml, finishGuide } from '../js/craftguides.js';
import { SQUADS, squadRecipes, recipeById, picCell, sheetUrl } from '../js/craftrecipes.js';

const count = (s, re) => (s.match(re) || []).length;

test('both games are guides of short steps, "What you need" first', () => {
  for (const g of [starboardGuide(), skirmishGuide()]) {
    assert.deepEqual(checkGuide(g), [], g.id);
    assert.equal(g.steps[0].title, 'What you need');
    assert.equal(g.steps.length, 13, `${g.id}: twelve steps after the card`);
    for (const s of g.steps) {
      assert.ok(wordCount(s.words) <= 14, `${g.id}: "${s.words}"`);
      assert.match(s.svg, /^<svg class="gk-pic gk-game" viewBox="0 0 260 170"/);
      assert.ok(s.svg.endsWith('</svg>'));
    }
    assert.equal(new Set(g.steps.map((s) => s.title)).size, g.steps.length, `${g.id}: every step its own`);
  }
});

test('the shelf has both games, with "We played it!" and their extra pages', () => {
  for (const id of ['starboard', 'portal-skirmish']) {
    const info = guideInfo(id);
    assert.ok(info, id);
    assert.equal(info.did, 'We played it!');
    assert.match(info.blurb, /working name/, `${id}: the kids name the game`);
    assert.ok(info.need);
  }
  assert.equal(printPagesHtml({ name: 'Ava' }, guideInfo('starboard')).length, 1 + 2 + Math.ceil(KIT_SQUADS.length / 2), 'steps, rules, piece cards, paper pieces two squads a page');
  assert.equal(printPagesHtml({ name: 'Ava' }, guideInfo('portal-skirmish')).length, 1 + 2 + KIT_SQUADS.length + 2, 'steps, rules, missions, a card page per squad, sticks and figures, markers');
  // the other guides keep "I did it!"
  assert.equal(GUIDES.filter((g) => g.did && !g.paint).map((g) => g.id).sort().join(), 'portal-skirmish,starboard');
  // playing a game is kept like doing a guide
  const kid = { id: 'k', name: 'Ava' };
  assert.equal(finishGuide(kid, 'starboard', '2026-12-20'), true);
  assert.deepEqual(kid.craft.guides, { starboard: { d: '2026-12-20' } });
});

test('every squad that can be made is in the kit, each figure in one job', () => {
  const open = SQUADS.filter((s) => !s.later).map((s) => s.id);
  assert.deepEqual([...KIT_SQUADS].sort(), [...open].sort());
  for (const sq of KIT_SQUADS) {
    assert.deepEqual(Object.keys(SQUAD_JOBS[sq]), JOBS, sq);
    const ids = Object.values(SQUAD_JOBS[sq]);
    assert.equal(new Set(ids).size, ids.length, `${sq}: no figure twice`);
    for (const job of JOBS) {
      const r = recipeById(SQUAD_JOBS[sq][job]);
      assert.ok(r, `${sq} ${job}`);
      assert.equal(r.squad, sq);
      assert.equal(r.kind, job === 'hero' ? 'hero' : 'trooper', `${sq} ${job}`);
    }
    // every trooper of the squad has a job
    for (const r of squadRecipes(sq).filter((x) => x.kind === 'trooper')) assert.ok(ids.includes(r.id), `${r.id} has a job`);
  }
});

test('perks come from the special materials, never the squad\'s own', () => {
  const names = (id) => perksOf(recipeById(id)).map((p) => p.name);
  assert.deepEqual(names('ember-warrior'), [], 'Ember is the clan\'s own: no Hot shot for everyone');
  assert.deepEqual(names('ranger-rifleman'), []);
  assert.deepEqual(names('ember-hauler'), ['Tough']);
  assert.deepEqual(names('ranger-heavy'), ['Tough']);
  assert.deepEqual(names('ranger-engineer'), ['Tough'], 'Wood gives no perk');
  assert.deepEqual(names('ranger-hero'), ['Veteran']);
  assert.deepEqual(names('ember-hero'), ['Veteran'], 'the Ash King counts its Prism');
  // the squads come out even: the same perks, figure for figure
  const tally = (sq) => JOBS.map((j) => names(SQUAD_JOBS[sq][j]).join('+')).join('|');
  for (const sq of KIT_SQUADS) assert.equal(tally(sq), tally('rangers'), sq);
  assert.deepEqual(Object.keys(PERKS).sort(), ['ember', 'prism', 'seaglass', 'stone', 'vine']);
});

test('the move pictures show each piece\'s steps', () => {
  const dots = (job) => count(moveDiagram(job), /r="2" fill="#2f9e44"/g);
  assert.deepEqual(Object.fromEntries(JOBS.map((j) => [j, dots(j)])), { hero: 8, leader: 16, line: 3, heavy: 3, sharp: 4, spec: 8 });
  const rays = (job) => count(moveDiagram(job), /stroke="#f59f00" stroke-width="2.6"/g);
  assert.deepEqual(Object.fromEntries(JOBS.map((j) => [j, rays(j)])), { hero: 0, leader: 0, line: 4, heavy: 1, sharp: 4, spec: 0 });
  for (const j of JOBS) assert.ok(SB_RULES[j]?.length === 2 && SK_JOBS[j]?.gun, j);
});

test('a figure card: its own picture from its squad\'s sheet, its gun, its job and its hit boxes', () => {
  for (const sq of KIT_SQUADS) {
    for (const job of JOBS) {
      const r = recipeById(SQUAD_JOBS[sq][job]);
      const card = figureCard(sq, job);
      assert.equal(count(card, /class="tg-box"/g), job === 'hero' ? 5 : 2, `${r.id}: hit boxes`);
      assert.ok(card.includes(SK_JOBS[job].gun.replace(/·/, '·')), `${r.id}: gun`);
      const cell = picCell(r, 0);
      if (cell) {
        assert.ok(card.includes(`viewBox="${cell[0]} ${cell[1]} 64 80"`), `${r.id}: cropped to its own cell`);
        assert.ok(card.includes(`href="${sheetUrl(sq)}"`), `${r.id}: its squad's sheet`);
      } else {
        assert.ok(r.later, `${r.id}: only a figure still to come has no picture`);
        assert.match(card, /tg-pic-none/);
        assert.match(card, /coming soon/);
      }
      for (const [name] of SK_SQUAD[sq][job] || []) assert.ok(card.includes(name), `${r.id}: ${name}`);
      for (const p of perksOf(r)) assert.ok(card.includes(p.name), `${r.id}: perk ${p.name}`);
    }
  }
});

test('each squad has one trait, on every one of its cards and on the missions page', () => {
  assert.deepEqual(Object.keys(SQUAD_TRAITS).sort(), [...KIT_SQUADS].sort());
  assert.deepEqual(SQUAD_TRAITS.rangers[0], 'Ray guns');
  assert.deepEqual(SQUAD_TRAITS.ember[0], 'Rock armor');
  assert.deepEqual(SQUAD_TRAITS.tide[0], 'Sea fog');
  for (const sq of KIT_SQUADS) {
    const [name, words] = SQUAD_TRAITS[sq];
    assert.ok(words.split(/\s+/).length <= 18, `${sq}: one short line`);
    for (const job of JOBS) {
      const card = figureCard(sq, job);
      assert.equal(count(card, /class="tg-trait"/g), 1, `${sq} ${job}: one trait line`);
      assert.ok(card.includes(`<b>${name}:</b>`), `${sq} ${job}: its own squad's trait`);
      for (const other of KIT_SQUADS.filter((o) => o !== sq)) assert.ok(!card.includes(SQUAD_TRAITS[other][0]), `${sq} ${job}: not ${other}'s`);
    }
  }
  const missions = skirmishPages()[1];
  assert.match(missions, /<h2>Squad traits<\/h2>/);
  for (const sq of KIT_SQUADS) assert.ok(missions.includes(SQUAD_TRAITS[sq][0]), sq);
  // the Clan's saves stop at 3, so cover and Take cover never make a save of 2
  assert.match(SQUAD_TRAITS.ember[1], /Never better than 3/);
  // Starboard stays the same for every squad
  for (const page of starboardPages()) for (const sq of KIT_SQUADS) assert.ok(!page.includes(SQUAD_TRAITS[sq][0]));
});

test('the printed pages: rules with a name line and "try" marks, a card per figure, real-size pieces', () => {
  const sb = starboardPages();
  const pieces = sb.slice(2);
  assert.equal(pieces.length, Math.ceil(KIT_SQUADS.length / 2), 'two squads of pieces a page');
  assert.match(sb[0], /Our name for this game/);
  assert.match(sb[0], /tg-try/);
  assert.equal(count(sb[1], /class="tg-diag"/g), 12, 'six pieces on each player\'s half');
  assert.equal(count(pieces.join(''), /class="tg-piece"/g), 6 * KIT_SQUADS.length, 'a paper piece per figure');
  assert.equal(count(pieces.join(''), /aria-label="Crater tile"/g), 4);
  assert.equal(count(pieces.join(''), /aria-label="Rank-up badge"/g), 8);
  const sk = skirmishPages();
  assert.equal(sk.length, 2 + KIT_SQUADS.length + 2);
  assert.match(sk[0], /Our name for this game/);
  assert.equal(count(sk[1], /class="tg-die"/g), 6, 'a mission for each number');
  assert.equal(MISSIONS.length, 6);
  KIT_SQUADS.forEach((sq, i) => assert.equal(count(sk[2 + i], /class="tg-card"/g), 6, `${sq}: six cards`));
  assert.equal(count(sk.at(-2), /class="tg-stick"/g), 2, 'two range sticks');
  assert.equal(count(sk.at(-2), /class="tg-piece"/g), 6 * KIT_SQUADS.length);
  assert.equal(count(sk.at(-1), /aria-label="Rattled marker"/g), 12);
  assert.equal(count(sk.at(-1), /aria-label="Spark"/g), 5, 'five Sparks for Spark grab');
  assert.equal(count(sk.at(-1), /aria-label="Beacon"/g), 3);
});

test('the range stick is 18 cm with Short, Mid and Long at 6, 12 and 18, printed at its real size', () => {
  const svg = rangeStickSvg();
  assert.match(svg, /viewBox="0 0 1800 160"/, 'tenths of a millimeter');
  for (const t of ['Short', 'Mid', 'Long']) assert.ok(svg.includes(`>${t}</text>`));
  assert.match(svg, /<path d="M600 0v160"/);
  assert.match(svg, /<path d="M1200 0v160"/);
  const css = readFileSync(new URL('../css/craft.css', import.meta.url), 'utf8');
  assert.match(css, /\.tg-stickcut \{ width: 180mm; height: 16mm; \}/, 'the stick prints 180 mm long');
  assert.match(css, /\.tg-calib i \{[^}]*width: 100mm;/, 'the 10 cm check line');
  assert.match(css, /\.tg-p40 \{ width: 40mm; height: 40mm; \}/, 'the chess pieces fit 2-inch squares');
  // a piece names its squad and job for a screen reader
  assert.match(pieceSvg('ember', 'heavy'), /aria-label="Ember Clan: Heavy"/);
});
