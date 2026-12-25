// 3D prints of the dino dig's skeletons (Taylor, 2026-12-23): a kid who has all six bones of a
// dinosaur can ask a grown-up to print it, about as long as a grown-up's hand. The skeleton is what
// earns it, so it costs no workshop materials. Pure logic, no DOM (digbook-ui.js shows it).
//
// kid.craft.dinos[<dino id>] = { d: day asked, s: 'ask' } waits for a grown-up; Yes makes it
// s: 'yes' (the card then names the print file), Not now takes the ask away, and Printed makes it
// s: 'printed' with pd: that day and n: how many have been printed. A printed one can be asked for
// again. It lives under craft so each one syncs as its own field (store.js DEEP).
import { DINOS, dinoById, skeletonProgress } from './digfinds.js';

/** The kit's zip in the grown-up's project files (craftrecipes.js PRINT_FOLDER). */
export const dinoPrintFile = (id) => `dino-${id}.zip`;
/** The pictures: the finished print, and its pieces pulled apart. */
export const dinoPrintPic = (id, pieces = false) => `icons/dinos/${id}${pieces ? '-build' : ''}.webp`;

/** The kits that slice with a warning in Bambu Studio unless a few tree supports are on. */
export const TREE_SUPPORT_KITS = ['trex', 'spino', 'stego', 'trike', 'pachy'];

const STATES = ['ask', 'yes', 'printed'];
/** Where a dinosaur's print is: { d, s, pd, n }, or null when it was never asked for. */
export function dinoPrint(kid, id) {
  const m = kid?.craft?.dinos?.[id];
  return m && STATES.includes(m.s) ? m : null;
}

/** Whether the kid can ask for this one now: it has a print kit, every bone found, and none waiting already. */
export function canAskDino(kid, id) {
  if (!dinoById(id) || dinoById(id).noPrint) return false; // (noPrint: there is no print kit for it yet)
  const p = skeletonProgress(id, kid?.digBones || {});
  if (p.have < p.total) return false;
  const m = dinoPrint(kid, id);
  return !m || m.s === 'printed';
}

/** The kid asks for a print. */
export function askDino(kid, id, day) {
  if (!canAskDino(kid, id)) return false;
  const old = dinoPrint(kid, id);
  kid.craft ||= {};
  kid.craft.dinos ||= {};
  kid.craft.dinos[id] = { ...(old || {}), d: day, s: 'ask' };
  return true;
}

/** What waits for a grown-up, oldest first: [{ dino, d, s, pd, n }]. */
export const waitingDinos = (kid) => DINOS.map((dino) => ({ dino, ...dinoPrint(kid, dino.id) }))
  .filter((m) => m.s === 'ask' || m.s === 'yes')
  .sort((a, b) => String(a.d).localeCompare(String(b.d)));

/** The grown-up's Yes. */
export function yesDino(kid, id) {
  const m = dinoPrint(kid, id);
  if (m?.s !== 'ask') return false;
  m.s = 'yes';
  return true;
}

/** The grown-up's Not now: the ask goes (one printed before is still printed). */
export function notNowDino(kid, id) {
  const m = dinoPrint(kid, id);
  if (!m || m.s === 'printed') return false;
  if (m.n) m.s = 'printed'; else delete kid.craft.dinos[id];
  return true;
}

/** Off the printer. */
export function printedDino(kid, id, day) {
  const m = dinoPrint(kid, id);
  if (!m || m.s === 'printed') return false;
  m.s = 'printed';
  m.pd = day;
  m.n = (m.n || 0) + 1;
  return true;
}
