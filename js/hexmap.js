// The Portal Skirmish map: seven big tiles of seven hexes each, shuffled, turned and laid out like
// Catan (one in the middle, six around it). Plain functions, no DOM.
//
// - Every hex has a name printed on it: its tile's letter and its number, 1 in the middle and 2 to 7
//   around it ("C4"). So a hex keeps its name wherever its tile lies.
// - A map is { t: ['C', 'A', ...], r: [turns, ...] }: the tile on each of the seven places and how
//   many sixths of a turn it is turned to the right. It is small enough to keep in a battle.
// - Coordinates are axial (q, r) with flat tops: x = 1.5 q, y = sqrt(3) (r + q / 2), in hex sides.
// - The left two places are side 0's, the right two side 1's, the middle column belongs to nobody.
//   Half a turn of the map swaps the sides, so the shape is fair.

/** The six steps, turning to the right (y goes down). */
export const STEPS = [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0]];
/** The middles of the seven places: left up, left down, top, center, bottom, right up, right down. */
export const PLACES = [[-2, -1], [-3, 2], [1, -3], [0, 0], [-1, 3], [3, -2], [2, 1]];
export const HOME = [[0, 1], [5, 6]]; // each side's places
export const MIDDLE = [2, 3, 4]; // the places of the three middle gates: top, center, bottom

/** What the hexes 2 to 7 of each tile are: '.' open, 'F' forest, 'R' rock. Hex 1 is always a gate. */
export const TILES = {
  A: 'F..R..',
  B: '.F..F.',
  C: 'R...F.',
  D: 'FF..R.',
  E: '.R.F..',
  F: 'F.R...',
  G: '..F.R.',
};
export const TILE_IDS = Object.keys(TILES);
export const KIND = { '.': 'open', F: 'forest', R: 'rock', G: 'gate' };

const key = (q, r) => `${q},${r}`;
export const distance = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

/** A map from a random source (0 up to 1). */
export function dealMap(rnd) {
  const t = [...TILE_IDS];
  for (let i = t.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
  return { t, r: t.map(() => Math.floor(rnd() * 6)) };
}

const made = new Map();
/**
 * The map worked out: { cells: { C4: cell }, list, gates: [cell of each place], near(id): cells next to it }.
 * A cell: { id, q, r, x, y, kind, place, rim } (rim: the map's edge runs along it).
 */
export function layout(map) {
  const k = map.t.join('') + map.r.join('');
  if (made.has(k)) return made.get(k);
  const cells = {}; const at = new Map();
  map.t.forEach((tile, place) => {
    const [cq, cr] = PLACES[place];
    for (let n = 1; n <= 7; n += 1) {
      const [dq, dr] = n === 1 ? [0, 0] : STEPS[(n - 2 + map.r[place]) % 6];
      const q = cq + dq; const r = cr + dr;
      const c = { id: tile + n, q, r, x: 1.5 * q, y: Math.sqrt(3) * (r + q / 2), kind: KIND[n === 1 ? 'G' : TILES[tile][n - 2]], place };
      cells[c.id] = c; at.set(key(q, r), c);
    }
  });
  const list = Object.values(cells);
  for (const c of list) {
    c.near = STEPS.map(([dq, dr]) => at.get(key(c.q + dq, c.r + dr))).filter(Boolean);
    c.rim = c.near.length < 6;
  }
  const L = { cells, list, at, gates: map.t.map((tile) => cells[`${tile}1`]) };
  if (made.size > 40) made.clear();
  made.set(k, L);
  return L;
}
/** The hexes where a side comes on (and where it brings things home): the rim of its own two tiles. */
export const homeRim = (L, side) => L.list.filter((c) => c.rim && HOME[side].includes(c.place));

/**
 * The straight line from the middle of a to the middle of b: is it blocked? stops(cell) says whether a
 * hex blocks. A line that only runs along the edge between two hexes is blocked when both of them block.
 */
export function blocked(L, a, b, stops) {
  const n = distance(a, b);
  const along = (e) => {
    for (let i = 1; i < n; i += 1) {
      const q = a.q + ((b.q - a.q) * i) / n + e; const r = a.r + ((b.r - a.r) * i) / n + e * 0.6;
      let rq = Math.round(q); let rr = Math.round(r); const s = -q - r; const rs = Math.round(s);
      const [dq, dr, ds] = [Math.abs(rq - q), Math.abs(rr - r), Math.abs(rs - s)];
      if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
      const c = L.at.get(key(rq, rr));
      if (c && stops(c)) return true;
    }
    return false;
  };
  return n > 1 && along(1e-4) && along(-1e-4);
}

/** Every hex reached in so many steps: Map of cell to steps. more(cell): other cells one step away (a pair of doors). from: a cell, or cells that each cost a step (coming on). */
export function walk(from, steps, open, more = null) {
  const out = new Map();
  let edge = [];
  if (Array.isArray(from)) { for (const c of from) if (open(c)) { out.set(c, 1); edge.push(c); } } else { out.set(from, 0); edge = [from]; }
  for (let n = Array.isArray(from) ? 2 : 1; n <= steps; n += 1) {
    const next = [];
    for (const c of edge) for (const d of more ? [...c.near, ...more(c)] : c.near) if (!out.has(d) && open(d)) { out.set(d, n); next.push(d); }
    edge = next;
  }
  return out;
}
