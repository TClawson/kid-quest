// Finding the way over a grid of 8 px cells (1 where nobody can go): the buddies walk by it
// (village.js makeGrid) and the Florida Keys' boat sails by it (keyslife.js waterGrid).

export const CELL = 8;
/** The cell a spot is in: [column, row]. */
export const cellOf = (grid, x, y) => [Math.max(0, Math.min(grid.cols - 1, Math.floor(x / CELL))), Math.max(0, Math.min(grid.rows - 1, Math.floor(y / CELL)))];

/** The open cell nearest a point (breadth first). */
export function nearestOpen(grid, x, y) {
  const COLS = grid.cols; const ROWS = grid.rows;
  const [c0, r0] = cellOf(grid, x, y);
  if (!grid[r0 * COLS + c0]) return [c0, r0];
  const seen = new Set([r0 * COLS + c0]);
  let ring = [[c0, r0]];
  while (ring.length) {
    const next = [];
    let best = null; let bestD = Infinity;
    for (const [c, r] of ring) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc; const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || seen.has(nr * COLS + nc)) continue;
        seen.add(nr * COLS + nc);
        if (!grid[nr * COLS + nc]) {
          const d = Math.hypot(nc * CELL + 4 - x, nr * CELL + 4 - y);
          if (d < bestD) { bestD = d; best = [nc, nr]; }
        } else next.push([nc, nr]);
      }
    }
    if (best) return best;
    ring = next;
  }
  return [c0, r0];
}

/** A* over the walking grid, 8 ways, then the corners smoothed off. Returns points in village pixels ([] if there's no way). */
export function findPath(grid, from, to) {
  const COLS = grid.cols; const ROWS = grid.rows;
  const [sc, sr] = nearestOpen(grid, from.x, from.y);
  const [gc, gr] = nearestOpen(grid, to.x, to.y);
  const start = sr * COLS + sc; const goal = gr * COLS + gc;
  const g = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const open = [start];
  const inOpen = new Uint8Array(COLS * ROWS);
  g[start] = 0; inOpen[start] = 1;
  const h = (i) => { const dc = Math.abs((i % COLS) - gc); const dr = Math.abs(Math.floor(i / COLS) - gr); return Math.max(dc, dr) + 0.414 * Math.min(dc, dr); };
  const f = (i) => g[i] + h(i);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) if (f(open[i]) < f(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    inOpen[cur] = 0;
    if (cur === goal) break;
    const cc = cur % COLS; const cr = Math.floor(cur / COLS);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (!dc && !dr) continue;
        const nc = cc + dc; const nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (grid[ni]) continue;
        if (dc && dr && (grid[cr * COLS + nc] || grid[nr * COLS + cc])) continue; // no cutting corners
        const ng = g[cur] + (dc && dr ? 1.414 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; } }
      }
    }
  }
  if (came[goal] < 0 && goal !== start) return [];
  const cells = [];
  for (let i = goal; i >= 0 && i !== start; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map((i) => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / COLS) * CELL + CELL / 2 }));
  // the last step goes to the exact spot when it's open
  if (pts.length) { const [ec, er] = cellOf(grid, to.x, to.y); if (ec === gc && er === gr) pts[pts.length - 1] = { x: to.x, y: to.y }; }
  if (!pts.length && start === goal) return [{ x: to.x, y: to.y }];
  // string pulling: skip points while the straight line stays open
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3);
    for (let s = 1; s < n; s += 1) { const [c, r] = cellOf(grid, a.x + ((b.x - a.x) * s) / n, a.y + ((b.y - a.y) * s) / n); if (grid[r * COLS + c]) return false; }
    return true;
  };
  const out = [];
  let a = from;
  for (let i = 0; i < pts.length; i += 1) {
    if (i === pts.length - 1 || !clear(a, pts[i + 1])) { out.push(pts[i]); a = pts[i]; }
  }
  return out;
}
