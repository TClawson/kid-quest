// Printed chore charts made from the kid's own plan (Plan my week, planrules.js): one page per
// routine with a token spot for each chore, in the kid's order and with their start cue; a
// week grid for the big kids; and a sticker sheet with a face for each token. Pure logic, no
// DOM (the pages are drawn by chartsHtml in app.js with chartart.js's pictures).

import { routineOf, plannedTask, planOrder, routineCue, choreWords, isExercise, DAY_NAMES, weekStart } from './logic.js';

/** Tokens already on the sticker sheets keep their colors (robot-buddy charts). */
export const TOKEN_COLORS = {
  bed: '#3b7dd8', dressed: '#e8702a', teeth: '#1fa88a', 'teeth-night': '#33307a',
  clothes: '#7a4ab0', toys: '#d8443a', books: '#d89a2a',
};
const MORE_COLORS = ['#2b8a3e', '#c2255c', '#1971c2', '#e67700', '#5f3dc4', '#0c8599', '#a61e4d', '#5c940d'];

/** Which drawn chore a task is (for its picture and token color), or null. */
export function choreKind(task) {
  if (task.house === 'bed' || task.setKey === 'bed') return 'bed';
  if (task.house === 'teeth' || task.setKey === 'teeth') return 'teeth';
  if (task.house === 'teeth-night' || task.setKey === 'teeth-night') return 'teeth-night';
  for (const k of ['dressed', 'clothes', 'toys', 'books']) if (task.setKey === k) return k;
  const n = task.name.trim().toLowerCase();
  if (n === 'get dressed') return 'dressed';
  if (n === 'clothes away') return 'clothes';
  if (n === 'toys away') return 'toys';
  if (n === 'books away') return 'books';
  return null;
}

export const ROUTINE_PAGES = {
  morning: { title: 'Good morning', icon: '☀️' },
  afternoon: { title: 'After school', icon: '🎒' },
  evening: { title: 'Goodnight routine', icon: '🌙' },
};

/** Most tokens on one page (a longer routine goes on two pages). */
export const PER_PAGE = 4;

/**
 * Whether a token page of n chores has the finish column ("All done!" and the three steps). A
 * full page leaves it out: five columns would put the circles closer than a token is wide.
 * There the steps go in one line above the bedtime strip instead.
 */
export const hasFinish = (n) => n < PER_PAGE;

/** A chore column's width (inches) on a token page of n: 10.3in less the 0.25in gaps, the finish column taking 1.08 shares. */
export const columnWidth = (n) => (hasFinish(n) ? (10.3 - n * 0.25) / (n + 1.08) : (10.3 - (n - 1) * 0.25) / n);

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
/** "Every day", "Mon–Fri", "Wed": which days a chore is on, short. */
export function daysShort(days) {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return '';
  if (set.join() === '1,2,3,4,5') return 'Mon–Fri';
  if (set.join() === '0,6') return 'Weekends';
  return DAY_ORDER.filter((d) => set.includes(d)).map((d) => DAY_NAMES[d]).join(', ');
}

/**
 * The kid's chores as chart rows, routine by routine in their planned order: { routine,
 * cue, chores: [{ id, name, icon, kind, color, days, daysText, grow }] }. Bonus exercise the
 * kid planned goes last, in its own group, on the week grid only.
 */
export function chartRoutines(kid) {
  const tasks = planOrder(kid, (kid.tasks || []).map((t) => plannedTask(kid, t)));
  let extra = 0;
  const row = (t) => {
    const kind = choreKind(t);
    return {
      id: t.id, name: t.name, icon: t.icon, kind,
      color: TOKEN_COLORS[kind] || MORE_COLORS[(extra++) % MORE_COLORS.length],
      days: t.days, daysText: daysShort(t.days), grow: kid.plan?.grow === t.id && kid.plan?.week === kid.plan?.signed,
    };
  };
  const out = ['morning', 'afternoon', 'evening'].map((r) => {
    const list = tasks.filter((t) => !isExercise(t) && routineOf(t) === r);
    const words = list.map(choreWords);
    const said = words.length > 1 ? `${words.slice(0, -1).join(', ')}, then ${words[words.length - 1]}` : words[0] || '';
    const cue = list[0] ? routineCue(kid, list[0]) : '';
    return { routine: r, cue, sentence: said ? `${cue ? `${cue}, I'll` : "I'll"} ${said}.` : '', chores: list.map(row) };
  }).filter((g) => g.chores.length);
  const ex = tasks.filter(isExercise);
  if (ex.length) out.push({ routine: 'exercise', cue: '', sentence: '', chores: ex.map(row) });
  return out;
}

/** Token pages for a little kid: [{ routine, part, parts, title, sentence, chores }], up to PER_PAGE chores each. */
export function tokenPages(kid) {
  const pages = [];
  for (const g of chartRoutines(kid).filter((x) => x.routine !== 'exercise')) {
    const parts = Math.ceil(g.chores.length / PER_PAGE);
    for (let i = 0; i < parts; i += 1) {
      pages.push({
        routine: g.routine, part: i + 1, parts,
        title: ROUTINE_PAGES[g.routine].title, sentence: g.sentence,
        chores: g.chores.slice(i * PER_PAGE, (i + 1) * PER_PAGE).map((c, j) => ({ ...c, n: i * PER_PAGE + j + 1 })),
      });
    }
  }
  return pages;
}

// Type sizes for a token page (inches), from the text's width in 'Jersey 10', the pixel font the
// pages are drawn in: each letter's advance in ems, as the browser lays it out.
const NARROW = new Set("iIl.,:;!'|");
const SLIM = new Set('j1 ');
const THIN = new Set('ftL');
const SMALL = new Set('krsyEFJKT?-04573');
const BROAD = new Set('NYZ');
const WIDE = new Set('mwW&');
function glyph(ch) {
  if (ch.codePointAt(0) > 0x2000) return 1; // an emoji or other wide sign
  if (NARROW.has(ch)) return 0.21;
  if (SLIM.has(ch)) return 0.28;
  if (THIN.has(ch)) return 0.41;
  if (SMALL.has(ch)) return 0.48;
  if (BROAD.has(ch)) return 0.62;
  if (ch === 'M') return 0.69;
  if (WIDE.has(ch)) return 0.76;
  return 0.55;
}
/** A text's width in ems. */
export const textWidth = (text) => [...String(text)].reduce((w, ch) => w + glyph(ch), 0);

/** The title's size, so it stays on one line beside the pictures (7.85in, less "1 of 2"). */
export function titleSize(title, parts = 1) {
  const room = 7.85 - (parts > 1 ? 1.1 : 0);
  return Math.min(0.78, room / Math.max(1, textWidth(title) + 0.01 * title.length)); // h1 letter-spacing 0.01em
}

/** Lines a label takes in a column of the given width (inches) at a type size: greedy wrapping, a word too long broken. */
export function labelLines(name, width, size) {
  const space = glyph(' ') * size;
  let lines = 0;
  let line = 0;
  for (const word of String(name).trim().split(/\s+/)) {
    const w = textWidth(word) * size;
    if (line && line + space + w <= width) { line += space + w; continue; }
    lines += Math.max(1, Math.ceil(w / width));
    line = w > width ? w % width : w;
  }
  return Math.max(1, lines);
}

/**
 * A chore label's type size on a page of n tokens: 0.32in, smaller only for a name that would
 * otherwise take more than 1.6in of the column or break a word (the picture gives way first).
 * On a full page the steps line takes room from the column, so a label gets 1.28in (four lines).
 */
export function labelSize(name, n) {
  const width = columnWidth(n) - 0.4; // less the icon
  const tall = hasFinish(n) ? 1.6 : 1.28;
  const longest = Math.max(...String(name).trim().split(/\s+/).map(textWidth));
  let size = 0.32;
  while (size > 0.2 && (labelLines(name, width, size) * size > tall || longest * size > width)) size -= 0.02;
  return +size.toFixed(2);
}

/** Every token the kid's pages use (one per chore), for the sticker sheet. */
export const stickers = (kid) => tokenPages(kid).flatMap((p) => p.chores);

/** The style a kid's chart prints in by default: tokens for the Little set, a week grid for the Big. */
export const defaultStyle = (kid) => (kid.choreSet === 'big' ? 'grid' : 'tokens');

/**
 * A fingerprint of what the printed chart shows (order, routines, days, cues, grow), so the
 * app can say when the chart on the wall no longer matches the kid's plan.
 */
export function chartSignature(kid) {
  return JSON.stringify(chartRoutines(kid).map((g) => [g.routine, g.cue, g.chores.map((c) => [c.id, c.name, c.days.join(''), c.grow ? 1 : 0])]));
}

/** Whether the kid's chart needs printing again: never printed, or printed before the plan changed. */
export const chartOutdated = (kid) => Boolean(kid.plan?.signed) && kid.chartPrinted !== chartSignature(kid);

export { DAY_ORDER, weekStart };
