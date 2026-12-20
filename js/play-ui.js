// Playing with a visitor: which games there are, how many are left today, the
// game picker, and starting a game (split out of app.js; shared things come
// from ctx.js).
import {
  entryFor, addDays, questDone, gamesLeft, carriedGames, freeGamesOn, earlyGames,
  logGame, lendLeft as lendLeftOn, logLend, gamesPerDay, GAMES_PER_DAY, OLD_GAMES_PER_DAY, isVacation,
} from './logic.js';
import { sounds } from './fx.js';
import { xmasGames } from './advent.js';
import { itemById, unlockedMoves, bestGear } from './items.js';
import { planVisits } from './visits.js';
import { gameFor, GAME_NAMES } from './play.js';
import { openPlay } from './playground.js';
import { rideIsNight } from './nightfx.js';
import { recordWeekBest } from './leaderboard.js';
import { recordCatch, catchSpecies } from './fishbook.js';
import { recordDig, nextDry } from './digfinds.js';
import { recordTrick } from './bike.js';
import { recordFind } from './finds.js';
import { shownSeason } from './seasons.js';
import { recordPhoto, keepPhoto, addClue, spendClues } from './album.js';
import { critterById } from './critters.js';
import { giveIfAsked, requestsOf, askText } from './photoreq.js';
import { ZOOMER_SHARE, ZOOMER_PITY } from './phototrain.js';
import { villagerName } from './village.js';
import { recordFan } from './fans.js';
import { playXmas, photoXmas } from './xmas-ui.js';
import { findAfterGame, foundWords, matIcon } from './craftmats.js';
import { icon } from './iconart.js';
import {
  state, today, esc, save, render, openModal, currentKid, mover, exerciseInfo, kidTheme, toast,
} from './ctx.js';

/** The note a game shows when the kid's buddy found a material (playground.js showNote). */
const foundNote = (id) => {
  const w = foundWords(id);
  return { id, title: w.title, html: `${icon(matIcon(id))}<span><b>${esc(w.title)}</b><small>${esc(w.line)}</small></span>` };
};

// ---------- playing with a visitor ----------
// What there is to play with a visitor: the game for the ball or stick the
// kid's buddy is holding, the visitor's own game (the one on their field, or a
// ball game they own, the same one all day), and always tag. More than one
// and the kid picks. Best scores live on the kid (kid.playBest). A kid gets
// gamesLeft() games a day: 4, plus 2 a week of the current exercise streak (up to 3 weeks).
const PLAY_KINDS = ['soccer', 'hockey', 'football'];
// these games keep a best for each map (each map plays differently: mapplay.js) and have fans (fans.js)
const MAP_GAMES = PLAY_KINDS;
const GEAR_WORD = { soccer: 'ball', hockey: 'stick', football: 'football', fishing: 'rod', sledding: 'sled', race: 'skis', train: 'camera', tricks: 'bike', dig: 'shovel' };
// the gear a game needs (the key in bestGear) and what a visitor calls it when lending it
const GEAR_KEY = { soccer: 'soccer', hockey: 'hockey', football: 'football', fishing: 'rod', sledding: 'sled', race: 'skis', train: 'camera', tricks: 'bike', dig: 'shovel' };
const GEAR_NAME = { soccer: 'soccer ball', hockey: 'hockey stick', football: 'football', fishing: 'fishing rod', sledding: 'sled', race: 'skis', train: 'camera', tricks: 'bike', dig: 'shovel' };
/** True when the kid would play with the visitor's gear: they don't own that kind. */
const borrows = (kid, kind) => !!GEAR_KEY[kind] && !(bestGear(kid.owned || [])[GEAR_KEY[kind]] > 0);
/** The buddy move ids a kid (or a visitor: { owned, exBest }) has unlocked, for game celebrations. */
export const moveIds = (who) => unlockedMoves(who.owned || [], who.exBest || 0).map((m) => m.move.id);
const visitGame = (v) => gameFor(bestGear(v.owned), `${today()}|${v.id}`);
// Chest games keep until the end of the next day (carriedGames).
// Saturday also brings free games, which are not tied to the chest.
// December's extra games (Santa's present, an advent door: advent.js) count like chest games.
const chestGames = (kid, day) => (entryFor(state, kid.id, day)?.chest?.games || 0) + freeGamesOn(day) + xmasGames(kid, day);
// A log with no cap is from before the limit dropped from 8 to 4, so yesterday's daily games were 8 (plus exercise).
const carriedFor = (kid) => carriedGames(kid, today(), chestGames(kid, addDays(today(), -1)), gamesPerDay(exerciseInfo(kid).weeks) + OLD_GAMES_PER_DAY - GAMES_PER_DAY);
// A family vacation day has no limit at all: any game, as many times as the kid likes,
// borrowed gear too, before or after chores. Those games aren't logged, so they never
// eat into chest games carried over to the next day.
export const vacationToday = () => isVacation(state, today());
const lendLeft = (kid, day, gear) => (isVacation(state, day) ? Infinity : lendLeftOn(kid, day, gear));
export const gamesLeftFor = (kid) => vacationToday() ? Infinity : gamesLeft(kid, today(), exerciseInfo(kid).weeks, chestGames(kid, today()) + carriedFor(kid));
// Before today's chores are done, only last night's carried chest games can be played, and
// December's presents opened today (Santa's, an advent door's): a present is for playing now.
// Evening chores don't count, unless one was missed last night (questDone, like the shop).
/** Extra games from December presents opened today (Santa's, an advent door's). */
export const presentGames = (kid) => xmasGames(kid, today());
const earlyFor = (kid) => carriedFor(kid) + presentGames(kid);
export const playableFor = (kid, complete = questDone(state, kid, today()).complete) =>
  complete || vacationToday() ? gamesLeftFor(kid) : Math.min(gamesLeftFor(kid), earlyGames(kid, today(), earlyFor(kid)));

/** The game the kid's buddy is holding a ball or stick for, if any. */
function heldGame(kid) {
  const item = itemById(kid.buddy?.outfit?.sport);
  return item && PLAY_KINDS.includes(item.kind) ? item.kind : null;
}

/** Who does what on the kid's map today (see planVisits): the kid's held gear gets its own field. */
export function visitPlan(kid, visitors) {
  return planVisits(kid.id, visitors.map((v) => ({ id: v.id, gear: bestGear(v.owned) })), today(), heldGame(kid));
}

/**
 * Fishing when the kid's buddy is holding a fishing rod, the photo train when it holds a camera,
 * the dino dig with a shovel (there's no field for them: the lake, the train and the dig site are in the games).
 */
function heldRod(kid) {
  const k = itemById(kid.buddy?.outfit?.sport)?.kind;
  // skis: the ski race down the map's hill (there's no field for it either)
  return k === 'rod' ? 'fishing' : k === 'sled' ? 'sledding' : k === 'skis' ? 'race' : k === 'camera' ? 'train' : k === 'shovel' ? 'dig' : null;
}

/** Trick jumps when the kid's buddy is holding a bike (the hill is in the game). */
function heldBike(kid) {
  return itemById(kid.buddy?.outfit?.sport)?.kind === 'bike' ? 'tricks' : null;
}

export function gamesWith(kid, v, plan) {
  const area = plan.areas.find((a) => a.members.includes(v.id));
  // a visitor fishing at the village pond goes fishing with you
  const theirs = area && PLAY_KINDS.includes(area.kind) ? area.kind : area?.kind === 'pond' ? 'fishing' : visitGame(v);
  // a visitor only lends their gear for a couple of games a day
  const lent = borrows(kid, theirs) && lendLeft(kid, today(), GEAR_KEY[theirs]) === 0 ? null : theirs;
  return [...new Set([heldGame(kid) || heldRod(kid) || heldBike(kid), lent, 'tag'].filter(Boolean))];
}

export function pickGame(kid, v, games) {
  const held = heldGame(kid) || heldRod(kid) || heldBike(kid);
  const note = (k) => (k === 'tag' ? 'No gear needed' : k === held ? `With your ${GEAR_WORD[k]}` : `With ${esc(v.name)}'s ${GEAR_WORD[k]}`);
  const lend = games.find((k) => k !== held && borrows(kid, k));
  const invite = lend
    ? `<p class="visitor-invite">${esc(v.name)}: "Do you want to play? I brought my ${GEAR_NAME[lend]}! I'll share with you for a couple of games so you can try it!"</p>`
    : '';
  openModal(`
    <h2>Play with ${esc(v.name)}</h2>
    ${invite}
    <div class="game-pick">
      ${games.map((k) => `<button class="btn" data-action="play-pick" data-kind="${k}" data-id="${esc(v.id)}" data-host="${esc(kid.id)}">${GAME_NAMES[k]}<small>${note(k)}</small></button>`).join('')}
    </div>
    <button class="btn ghost" data-action="modal-close">Not now</button>`);
}

export function playWith(kid, v, kind) {
  const kid0 = kid; // callbacks run later: look the kid up again each time
  const gear = bestGear(v.owned);
  const map0 = kidTheme(kid);
  const best = MAP_GAMES.includes(kind) ? (kid.mapBest?.[kind]?.[map0] || 0) : (kid.playBest?.[kind] || 0);
  openPlay({
    kind,
    best,
    kid: { buddy: kid.buddy, name: kid.name, gear: bestGear(kid.owned || []), moves: moveIds(mover(kid)) },
    visitor: { buddy: v.buddy, name: v.name, gear, moves: moveIds(v) },
    map: kidTheme(kid),
    day: today(),
    // the treasure hill: the season (a parent's try-out on this device too)
    season: shownSeason(today()),
    // the dino dig: the bones and treasures so far (needed bones come up more), the maps the kid
    // has (skeletons from them come up more), and rounds on this map without its key piece
    bones: kid.digBones || {},
    treasures: kid.digTreasures || {},
    maps: [...new Set([kidTheme(kid), 'bg-meadow', ...(kid.owned || []).filter((id) => id.startsWith('bg-'))])],
    // rounds on this map without its key piece (dig) or since its super rare (treasure hill)
    dry: (kind === 'dig' ? kid.digDry : kid.sledDry)?.[kidTheme(kid)] || 0,
    // the trick book (trick jumps) or the shortcut book (the ski race)
    book: kind === 'race' ? (kid.skiBook || {}) : (kid.trickBook || {}),
    // a bike bought in the last day guarantees a golden ramp on its first ride
    newBike: kind === 'tricks' && !kid.trickBook,
    sounds,
    // the photo train: clues the kid has found toward each map's legend
    clues: (map) => kid.critterClues?.[map] || 0,
    // the photo train: villagers' photo requests (photoreq.js), shown on the ride
    requests: kind === 'train' ? requestsOf(kid, today()).open.map((q) => ({ c: q.c, want: q.want, text: `${villagerName(q.by)}: ${askText(q)}` })) : [],
    // the photo train: this map's animals in the album (ROUTE_AT of them opens its side track)
    found: (map) => Object.keys(kid.critterAlbum || {}).filter((id) => critterById(id)?.map === map).length,
    // the photo train: a ride after dark in Denver (or after 7 PM) is a night ride
    night: kind === 'train' && rideIsNight(),
    // the photo train's zoomers: the first ride on a map always brings one, then about 1 ride in 2,
    // likelier after each ride without one (ZOOMER_SHARE + ZOOMER_PITY a dry ride)
    zoomer: kind === 'train' ? {
      chance: (map) => { const dry = currentKid(kid0).zoomerDry?.[map]; return dry == null ? 1 : Math.min(1, ZOOMER_SHARE + ZOOMER_PITY * dry); },
      has: (id) => Boolean(currentKid(kid0).critterAlbum?.[id]),
      rolled: (map, came) => { const kid = currentKid(kid0); kid.zoomerDry = { ...(kid.zoomerDry || {}), [map]: came ? 0 : (kid.zoomerDry?.[map] || 0) + 1 }; save(); },
    } : null,
    // the daily limit, and a borrowed ball, stick or rod only for a couple of games: "play again"
    // inside the game checks both, the same as tapping a visitor in the village does
    gamesLeft: () => {
      const kid = currentKid(kid0);
      const n = playableFor(kid);
      return borrows(kid, kind) ? Math.min(n, lendLeft(kid, today(), GEAR_KEY[kind])) : n;
    },
    leftText: (n) => {
      const kid = currentKid(kid0);
      if (!borrows(kid, kind) || lendLeft(kid, today(), GEAR_KEY[kind]) >= playableFor(kid)) return null;
      return n > 0 ? `${n} more ${n === 1 ? 'game' : 'games'} with ${v.name}'s ${GEAR_WORD[kind]}` : `That's all with ${v.name}'s ${GEAR_WORD[kind]} today`;
    },
    onStart: () => {
      const kid = currentKid(kid0);
      // rides on the bike: the trick book's bigger hints for rare cards open up as they add up
      if (kind === 'tricks') kid.bikeRides = (kid.bikeRides || 0) + 1;
      // one more game on this map without its rare fan (reset when the rare one comes)
      if (MAP_GAMES.includes(kind)) kid.fanDry = { ...(kid.fanDry || {}), [kidTheme(kid)]: (kid.fanDry?.[kidTheme(kid)] || 0) + 1 };
      save();
    },
    // a round uses up one of the day's games (and a borrowed ball's) only once the kid has been
    // in it PLAYED_SECONDS (playground.js); a vacation day's games aren't counted (no limit that day)
    // A game that counts may also find a material for the workshop's jars (craftmats.js), a vacation
    // day's too (only so many a day roll); what it found shows when the round ends (playground.js).
    onPlayed: () => {
      const kid = currentKid(kid0);
      const found = findAfterGame(kid, { game: kind, map: kidTheme(kid), day: today() });
      if (!vacationToday()) {
        if (borrows(kid, kind)) kid.lendLog = logLend(kid, today(), GEAR_KEY[kind]);
        kid.playLog = logGame(kid, today(), gamesPerDay(exerciseInfo(kid).weeks) + carriedFor(kid));
      }
      save();
      return found ? foundNote(found) : null;
    },
    // a find the kid closed the game before seeing: it is told in the village
    onNoteMissed: (note) => toast(`${note.title} It is in your jar at the Craft House.`),
    // the map's bubbles change when the games run out
    onClose: () => render(),
    onScore: (score) => {
      const kid = currentKid(kid0);
      if (MAP_GAMES.includes(kind)) {
        // the best on this map, and the best anywhere
        const map = kidTheme(kid);
        kid.mapBest = { ...(kid.mapBest || {}), [kind]: { ...(kid.mapBest?.[kind] || {}), [map]: score } };
        if (score > (kid.playBest?.[kind] || 0)) kid.playBest = { ...(kid.playBest || {}), [kind]: score };
      } else kid.playBest = { ...(kid.playBest || {}), [kind]: score };
      save();
    },
    // fans: the map's critters that watch keepy-uppy, hockey and football (fans book in the house)
    fanDry: kid.fanDry?.[map0] || 0,
    onFanSeen: (f) => {
      const kid = currentKid(kid0);
      if (f.rarity === 'rare') { kid.fanDry = { ...(kid.fanDry || {}), [f.map]: 0 }; save(); }
    },
    onFan: (f) => {
      const kid = currentKid(kid0);
      const got = recordFan(kid.fans, f.id, today());
      kid.fans = got.fans;
      save();
      return got.first ? 'new' : 'again';
    },
    // every game's score counts toward this week's family chart (the chart on the house wall)
    onOver: (score) => {
      const kid = currentKid(kid0);
      const week = recordWeekBest(kid, kind, score, today());
      if (week !== kid.gameBests) { kid.gameBests = week; save(); }
    },
    // the ski race: shortcuts found and best times go in the shortcut book (in the house)
    onBook: (book) => {
      const kid = currentKid(kid0);
      kid.skiBook = book;
      save();
    },
    // fishing: the biggest of each kind of fish goes in the fish book (in the house)
    // trick jumps: every card landed goes in the trick book (in the status pop-up)
    onTrick: (c) => {
      const kid = currentKid(kid0);
      const got = recordTrick(kid.trickBook, { ...c, height: c.height, dist: c.dist, date: today() });
      kid.trickBook = got.book;
      save();
      return got.res;
    },
    onCatch: (c) => {
      const kid = currentKid(kid0);
      playXmas(kid.id, 'fish', c.map); // December: 1 catch in 8 has an ornament snagged on it
      const sp = catchSpecies(c.map, c.kind);
      const got = sp && recordCatch(kid.fishRecords, { species: sp.id, size: c.size, lb: c.lb, points: c.points, date: today() });
      if (!got?.isNew) return null;
      kid.fishRecords = got.records;
      save();
      return got.first ? 'first' : 'record';
    },
    // the dino dig: every bone and treasure goes in the dig book (in the house)
    onDigFind: (f) => {
      const kid = currentKid(kid0);
      const field = f.kind === 'bone' ? 'digBones' : 'digTreasures';
      const records = { ...(kid[field] || {}) };
      const got = recordDig(records, { key: f.key, q: f.q, date: today() });
      kid[field] = records;
      save();
      return got;
    },
    onRound: (r) => {
      const kid = currentKid(kid0);
      const map = kidTheme(kid);
      kid.digDry = { ...(kid.digDry || {}), [map]: nextDry(kid.digDry?.[map] || 0, Boolean(r.key)) };
      save();
      playXmas(kid.id, 'dig', map); // December: 1 dig in 6 turns up an ornament
    },
    // the treasure hill: every find goes in the finds book (in the house)
    onFind: (f) => {
      const kid = currentKid(kid0);
      const got = recordFind(kid.findRecords, { key: f.key, q: f.q, inches: f.inches, date: today() });
      kid.findRecords = got.records;
      save();
      return got.isNew ? 'new' : got.better ? 'better' : got.bigger ? 'bigger' : null;
    },
    onRun: (run) => {
      const kid = currentKid(kid0);
      const map = kidTheme(kid);
      kid.sledDry = { ...(kid.sledDry || {}), [map]: run.superRare ? 0 : (kid.sledDry?.[map] || 0) + 1 };
      save();
    },
    // the photo train: the best photo of each animal goes in the critter album (the photo itself
    // stays on this device; the game fills in shot.pic when it draws next)
    onPhoto: (shot) => {
      const kid = currentKid(kid0);
      // a photo a villager asked for is given to them (and hung up beside them in the village)
      const gave = giveIfAsked(kid, shot, today());
      if (gave) { shot.gift = `Given to ${villagerName(gave.q.by)}! ${gave.frame ? 'A free photo frame!' : '+1 free print'}`; save(); }
      photoXmas(kid.id, critterById(shot.critter), shot.quality); // December: a map's first perfect holiday critter photo
      const got = recordPhoto(kid.critterAlbum, shot, today());
      if (!got.isNew) return null;
      kid.critterAlbum = got.album;
      if (critterById(shot.critter)?.rarity === 'legend') kid.critterClues = spendClues(kid.critterClues, critterById(shot.critter).map);
      save();
      if (got.album[shot.critter].q === shot.quality) setTimeout(() => keepPhoto(kid.id, shot.critter, shot.pic), 120);
      return got.first ? 'new' : got.better ? 'better' : null;
    },
    onClue: (map) => {
      const kid = currentKid(kid0);
      kid.critterClues = addClue(kid.critterClues, map);
      save();
      return kid.critterClues[map];
    },
  });
}

