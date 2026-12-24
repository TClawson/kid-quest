// The trick book: every trick card a kid has landed on the bike (kid.trickBook, kept by
// js/bike.js through play-ui.js), like the fish book. Each card shows the kid's own buddy doing
// the trick, the highest and longest it was landed, and a real fact. Cards not landed yet show
// as dark silhouettes named ???, with a riddle; their page can show which thumbs do the trick
// (Show me how): right away for common and uncommon cards and the map, snow and grind cards,
// after a few rides for rare and legendary ones. Secret cards give no hints and no count.
import { TRICKS, RARITY, TRICK, HINTS, tryNext, drawCard, likeA, HEIGHTS, LENGTHS, Rider } from './bike.js';
import { HILLS, hillFor, SNOW_KINDS } from './slopes.js';
import { openModal, esc, save } from './ctx.js';

/** Rides on the bike (kid.bikeRides) before the thumbs of a rare or legendary card are shown. */
export const HINT_RIDES = { rare: 3, legend: 6 };

const GROUPS = [
  ['Tricks', (t) => (t.combo || t.id === 'wheelie' || t.id === 'golden' || t.id === 'nosemanual' || t.id === 'manualdrop') && !t.secret],
  ['Map tricks', (t) => t.map],
  ['Snow tricks', (t) => t.snow],
  ['Grinds (good bike)', (t) => t.rarity === 'grind'],
];
const FOUND = TRICKS.filter((t) => !t.secret);

/** Where a card can be found, for the dark ones. */
export function trickHint(t) {
  if (t.map) return `Only on ${HILLS[t.map] ? hillFor(t.map, 'summer', 'bike').name : 'its map'}`;
  if (t.snow) return `Only on ${SNOW_KINDS[t.snow]?.name.toLowerCase()} days`;
  if (t.rarity === 'grind') return 'Needs a good bike (pegs)';
  if (t.id === 'golden') return 'Off a golden ramp';
  return RARITY[t.rarity].name;
}

/** Rides still to go before Show me how opens for a card (0: it's open). */
export function ridesToHint(t, rides = 0) {
  return Math.max(0, (HINT_RIDES[t.rarity] || 0) - rides);
}

/** The thumbs that do a trick, as little pads (L blue, R red, B both). */
export function howHtml(id) {
  const how = HINTS[id]?.how;
  if (!how) return '';
  const pad = (s) => `<i class="tb-pad ${s.toLowerCase()}">${s === 'B' ? 'L R' : s}</i>`;
  return `<div class="tb-how">${how.map((st) => (typeof st === 'string'
    ? `<span>${esc(st)}</span>`
    : `<span class="tb-step">${st[0] === 'B' ? `${pad('L')}${pad('R')}` : pad(st[0])}<b>${esc(st[1])}</b></span>`)).join('')}</div>`;
}

/** The kid's rider (buddy on its bike), drawn once, for the card pictures. */
function riderSprite(kid) {
  try {
    const r = new Rider(null, kid.buddy, kid.name, 1, 11);
    r.paint(0);
    return r.sprite;
  } catch { return null; }
}

function cardImg(t, have, sprite) {
  const c = document.createElement('canvas');
  c.width = 74 * 3; c.height = 100 * 3;
  drawCard(c.getContext('2d'), t, 0, 0, c.width, c.height, 6.6, have ? { h: have.h, sprite } : { sprite, locked: true });
  return c.toDataURL();
}

export function openTrickBook(kid) {
  if (!kid) return;
  const book = kid.trickBook || {};
  const rides = kid.bikeRides || 0;
  const sprite = riderSprite(kid);
  const n = FOUND.filter((t) => book[t.id]).length;
  const secrets = TRICKS.filter((t) => t.secret);
  const groups = GROUPS.map(([name, keep], gi) => {
    const list = TRICKS.filter(keep);
    const got = list.filter((t) => book[t.id]).length;
    // the secret cards sit at the end of the tricks: found ones as cards, the rest one "?" tile
    const sec = gi === 0 ? secrets.filter((t) => book[t.id]) : [];
    const hidden = gi === 0 && secrets.some((t) => !book[t.id]);
    return `
      <div class="tb-group">
        <h3>${esc(name)} <small>${got} of ${list.length}</small></h3>
        <div class="tb-grid">
          ${[...list, ...sec].map((t) => {
            const have = book[t.id];
            const fresh = !have && HINT_RIDES[t.rarity] && ridesToHint(t, rides) === 0 && !kid.trickHints?.[t.id];
            return `<button class="tb-card ${have ? '' : 'none'}" data-action="trick-page" data-trick="${esc(t.id)}">
              <img src="${cardImg(t, have, sprite)}" alt="${esc(have ? t.name : 'Not landed yet')}">
              <small>${have ? `${have.n}x · ${have.h.toFixed(1)} m high` : esc(HINTS[t.id]?.riddle || trickHint(t))}</small>
              ${fresh ? '<span class="tb-badge">Hint ready!</span>' : ''}
            </button>`;
          }).join('')}
          ${hidden ? '<div class="tb-secret"><span>?</span><small>Secret cards. No hints for these: try wild things!</small></div>' : ''}
        </div>
      </div>`;
  }).join('');
  const next = tryNext(book);
  openModal(`
    <div class="trickbook" style="--kid:${esc(kid.color || '#e03131')}">
      <h2>🚲 ${esc(kid.name)}'s trick book</h2>
      <p class="muted small">${n ? `${n} of ${FOUND.length} trick cards. Each one keeps your highest and longest jump. Tap a card to read about it, or for a hint!` : `No tricks yet! Ride a bike with a visiting buddy: every new trick you land is a card for this book (${FOUND.length} to find).`}</p>
      ${next ? `<button class="tb-next" data-action="trick-page" data-trick="${esc(next.id)}"><b>Try next:</b> ${esc(HINTS[next.id].riddle)}</button>` : ''}
      ${groups}
      <button class="btn" data-action="modal-close">Close</button>
    </div>`);
}

/** A card's page. show: the kid asked how (Show me how), so the thumbs show. */
export function openTrickPage(kid, id, show = false) {
  const t = TRICK[id];
  if (!kid || !t) return;
  const have = kid.trickBook?.[id];
  const sprite = riderSprite(kid);
  const left = ridesToHint(t, kid.bikeRides || 0);
  if (show && !have && !left && !kid.trickHints?.[id]) { kid.trickHints = { ...(kid.trickHints || {}), [id]: true }; save(); }
  const shown = show || kid.trickHints?.[id];
  let hint = '';
  if (!have && t.secret) hint = '<p class="tb-riddle">A secret card. No hints!</p>';
  else if (!have) {
    hint = `<p class="tb-riddle">${esc(HINTS[id]?.riddle || 'Keep riding!')}</p>`;
    if (shown && !left) hint += howHtml(id);
    else if (!left) hint += `<button class="btn" data-action="trick-how" data-trick="${esc(id)}">Show me how</button>`;
    else hint += `<p class="muted small">The big hint opens after ${left} more ${left === 1 ? 'ride' : 'rides'} on the bike.</p>`;
  }
  openModal(`
    <div class="trickbook tb-page">
      <img class="tb-big" src="${cardImg(t, have, sprite)}" alt="">
      <h2>${esc(have ? t.name : '???')}</h2>
      <p class="muted small">${esc(RARITY[t.rarity].name)} · ${esc(t.secret ? 'Secret' : trickHint(t))}</p>
      ${have ? `
        <p>${esc(t.note)}</p>
        <p><b>Highest:</b> ${have.h.toFixed(1)} m, as high as ${esc(likeA(have.h, HEIGHTS))}.<br>
        <b>Longest:</b> ${have.d.toFixed(1)} m, as long as ${esc(likeA(have.d, LENGTHS))}.<br>
        Landed ${have.n} ${have.n === 1 ? 'time' : 'times'}${have.perfect ? `, ${have.perfect} stomped perfectly` : ''}.</p>
        ${howHtml(id)}` : hint}
      <div class="row"><button class="btn" data-action="trick-book">Back</button><button class="btn ghost" data-action="modal-close">Close</button></div>
    </div>`);
}
