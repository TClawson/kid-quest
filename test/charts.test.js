import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultTasks, addDays, choreWords } from '../js/logic.js';
import { applySet } from '../js/choresets.js';
import { planDraft, moveChore, signPlan } from '../js/planrules.js';
import { chartRoutines, tokenPages, stickers, chartSignature, chartOutdated, defaultStyle, daysShort, choreKind, titleSize, labelLines, labelSize, hasFinish, columnWidth, PER_PAGE } from '../js/charts.js';

let n = 0;
const newId = (p) => `${p}_${(n += 1)}`;
const day = '2026-11-23'; // a Monday
const kidWith = (set) => { const kid = { id: 'k1', name: 'Ava', tasks: defaultTasks(), startDate: addDays(day, -30) }; applySet(kid, set, newId); return kid; };
const named = (kid, name, house) => kid.tasks.find((t) => t.name === name && (!house || t.house === house));

test('the chart follows the kid\'s plan: routines, order, cues and the grow chore', () => {
  const kid = kidWith('little');
  const d = planDraft(kid, day);
  moveChore(kid, d, named(kid, 'Make bed').id, 'afternoon');
  d.cues = { morning: 'When I wake up', afternoon: 'After snack' };
  d.grow = named(kid, 'Toys away').id;
  signPlan(kid, d, day);
  const groups = chartRoutines(kid);
  assert.deepEqual(groups.map((g) => g.routine), ['morning', 'afternoon', 'evening']);
  const after = groups[1];
  assert.equal(after.chores.at(-1).name, 'Make bed');
  assert.match(after.sentence, /^After snack, I'll .*then make bed\.$/);
  assert.equal(after.chores.find((c) => c.grow).name, 'Toys away');
  // night teeth has its own token and color
  const night = groups[2].chores.find((c) => c.kind === 'teeth-night');
  assert.ok(night);
  assert.notEqual(night.color, groups[0].chores.find((c) => c.kind === 'teeth').color);
});

test('a long routine splits across pages, and every token gets a sticker', () => {
  const kid = kidWith('little');
  const d = planDraft(kid, day);
  for (const name of ['Clothes away', 'Toys away', 'Books away', 'Make bed']) moveChore(kid, d, named(kid, name).id, 'evening');
  signPlan(kid, d, day);
  const pages = tokenPages(kid);
  const night = pages.filter((p) => p.routine === 'evening');
  assert.equal(night.length, 2);
  assert.ok(night.every((p) => p.chores.length <= PER_PAGE && p.parts === 2));
  assert.deepEqual(night.flatMap((p) => p.chores.map((c) => c.n)), night.flatMap((p) => p.chores).map((_, i) => i + 1), 'numbers run on across the pages');
  assert.equal(stickers(kid).length, pages.reduce((s, p) => s + p.chores.length, 0));
});

test('big kids get the week grid, with their exercise in its own group', () => {
  const kid = kidWith('big');
  kid.tasks.push({ id: 'run', name: 'Bike ride', icon: '🚲', period: 'exercise', days: [1, 3, 5], verify: 'parent', minutes: 0 });
  assert.equal(defaultStyle(kid), 'grid');
  const ex = chartRoutines(kid).at(-1);
  assert.equal(ex.routine, 'exercise');
  assert.equal(ex.chores[0].daysText, 'Mon, Wed, Fri');
  assert.ok(!tokenPages(kid).some((p) => p.routine === 'exercise'), 'exercise stays off the token pages');
});

test('the chart is outdated until printed, and again once the plan changes', () => {
  const kid = kidWith('little');
  assert.equal(chartOutdated(kid), false, 'no plan yet, nothing to ask for');
  const d = planDraft(kid, day);
  signPlan(kid, d, day);
  assert.equal(chartOutdated(kid), true);
  kid.chartPrinted = chartSignature(kid);
  assert.equal(chartOutdated(kid), false);
  const d2 = planDraft(kid, addDays(day, 1));
  moveChore(kid, d2, named(kid, 'Books away').id, 'evening');
  signPlan(kid, d2, addDays(day, 1));
  assert.equal(chartOutdated(kid), true);
});

test('small words: days, kinds and how a chore is said', () => {
  assert.equal(daysShort([0, 1, 2, 3, 4, 5, 6]), '');
  assert.equal(daysShort([1, 2, 3, 4, 5]), 'Mon–Fri');
  assert.equal(daysShort([6, 0]), 'Weekends');
  assert.equal(choreKind({ name: 'Books away' }), 'books');
  assert.equal(choreKind({ name: 'Piano practice' }), null);
  assert.equal(choreWords({ name: 'Toys away' }), 'put toys away');
  assert.equal(choreWords({ name: 'Chore of the week' }), 'do my chore of the week');
  assert.equal(choreWords({ name: 'Chore of the week: deep clean' }), 'do the deep clean');
  assert.equal(choreWords({ name: 'Make bed' }), 'make bed');
});

test('type sizes on a token page: titles on one line, smaller labels only for very long names', () => {
  assert.equal(titleSize('Good morning, Ava!'), 0.78);
  assert.ok(titleSize('Goodnight routine, Maximiliana!') < 0.6, 'a long title gets smaller');
  assert.ok(titleSize('After school, Ava!', 2) < titleSize('After school, Ava!', 1) + 1e-9, 'room is left for "1 of 2"');
  assert.equal(labelLines('Chore of the week', 2, 0.32), 2);
  assert.equal(labelLines('Supercalifragilistic', 1, 0.2), 2, 'a long word is broken');
  for (const t of kidWith('little').tasks.concat(kidWith('big').tasks)) for (let n = 1; n <= PER_PAGE; n += 1) assert.equal(labelSize(t.name, n), 0.32, `${t.name} keeps its size`);
  const forty = 'Practice the piano with the metronome on';
  assert.equal(labelSize(forty, 1), 0.32);
  assert.equal(labelSize(forty, 3), 0.32, 'five lines on a page of three');
  // a page of four has wider columns but its steps line takes height, so a label gets four lines there
  assert.ok(labelSize(forty, 4) < 0.32 && labelSize(forty, 4) >= 0.24, 'forty letters on a page of four: a little smaller, no word broken');
  assert.ok(labelLines(forty, columnWidth(4) - 0.4, labelSize(forty, 4)) * labelSize(forty, 4) <= 1.28);
  assert.ok(labelSize('x '.repeat(100), 4) >= 0.2, 'never below 0.2in');
});

test('a full token page leaves out the finish column, so its four tokens sit further apart', () => {
  assert.deepEqual([1, 2, 3, 4].map(hasFinish), [true, true, true, false]);
  assert.equal(hasFinish(PER_PAGE), false);
  // with the finish column: n columns, n gaps and the finish column's 1.08 shares fill 10.3in
  for (const n of [1, 2, 3]) assert.ok(Math.abs(n * columnWidth(n) + n * 0.25 + 1.08 * columnWidth(n) - 10.3) < 1e-9, `a page of ${n}`);
  // without it: four columns and three gaps fill 10.3in
  assert.ok(Math.abs(columnWidth(4) - 2.3875) < 1e-9);
  assert.ok(columnWidth(4) > columnWidth(3), 'a page of four is no narrower than a page of three');
  // circle centres a column and a gap apart: more than a 56mm (2.2in) token is wide
  assert.ok(columnWidth(4) + 0.25 > 2.6, `centres ${(columnWidth(4) + 0.25).toFixed(3)}in apart`);
});
