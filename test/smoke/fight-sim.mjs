// How kids fare reeling in fish of each size with each rod (Taylor, 2026-12-14: harder for big
// fish, about as easy as before for small ones). Kid-like reelers hook a fish of a given kind and
// size and fight it; prints the share landed. Run: node test/smoke/fight-sim.mjs [games per cell] [dir]
//   red:     holds, lets go once the line is red (0.8), a kid's 0.2 to 0.45 s late; lets go when a fish jumps, as late
//   skilled: as red, but watches how fast the line fills: lets go when it would be near snapping by the time the finger is up
//   reeler:  as skilled, but keeps reeling through jumps
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';

const N = Number(process.argv[2]) || 80;
const site = await serve(process.argv[3] || '.');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(site.url);
  const res = await page.evaluate(async (N) => {
    const { Fishing } = await import('./js/fishing.js');
    const KIDS = { red: { hi: 0.8, jump: true }, skilled: { hi: 0.8, look: 0.4, jump: true }, reeler: { hi: 0.8, look: 0.4, jump: false }, pumper: { hi: 0.8, jump: true, pump: [0.4, 0.3] } };
    const FISH = [['bluegill', 0.5, 'small'], ['smallmouth', 0.3, 'small'], ['largemouth', 0.3, 'small'], ['largemouth', 0.5, 'medium'], ['pike', 0.5, 'medium'], ['catfish', 0.5, 'medium'], ['largemouth', 1, 'big'], ['pike', 1, 'big'], ['catfish', 1, 'big'], ['pike', 1.4, 'trophy'], ['catfish', 1.4, 'trophy'], ['deep', 0, 'giant']];
    let seq = 1;
    const rand = () => { seq = (seq * 16807) % 2147483647; return seq / 2147483647; };
    const rows = [];
    for (const [kind, size, cls] of FISH) {
      for (const tier of [1, 2, 3]) {
        const row = { fish: `${cls} ${kind}${size ? ` ${size}` : ''}`, rod: tier };
        for (const [who, kid] of Object.entries(KIDS)) {
          let landed = 0; let secs = 0; const lost = {};
          for (let seed = 1; seed <= N; seed += 1) {
            const g = new Fishing({ W: 213, H: 133, map: 'bg-meadow', seed, day: '2026-11-27', kid: { name: 'A', buddy: { species: 'fox', outfit: {} }, gear: { rod: tier, boat: kind === 'deep' ? 1 : 0 } }, visitor: { name: 'B', buddy: { species: 'bear', outfit: {} }, gear: { rod: 1 } } });
            g.phase = 'play'; g.step(1 / 30);
            if (kind === 'deep') { g.camX = g.camMax; g.deepAt = 0; g.step(1 / 30); }
            const f = kind === 'deep' ? g.fish.find((x) => x.deep) : g.makeFish(kind, 0, 0, 'cruise');
            if (kind !== 'deep') { f.size = size; f.pick = Math.min(1, size); }
            const L = g.lines.kid; L.state = 'water'; L.x = g.homeX + 14 + g.reach * (0.4 + (seed % 5) * 0.12); L.y = g.H * 0.75; f.x = L.x; f.y = L.y;
            g.fish.forEach((o) => { if (o !== f) o.gone = true; });
            g.hook(L, f);
            const t0 = g.t; let want = true; let at = null; L.held = true; L.downAt = g.t - 1; let was = L.tension;
            for (let i = 0; i < 30 * 90 && L.state === 'fight'; i += 1) {
              const jumping = kid.jump && L.jump && (L.jump.phase === 'air' || L.jump.phase === 'warn');
              const rate = (L.tension - was) * 30; was = L.tension;
              const soon = kid.look ? L.tension + Math.max(0, rate) * kid.look > 0.97 : false;
              const pumpOff = kid.pump && (want ? g.t - L.downAt > kid.pump[0] : g.t - (L.upAt ?? 0) < kid.pump[1]);
              const w = L.tension > kid.hi || soon || jumping || pumpOff ? false : kid.pump || L.tension < 0.35 ? true : want;
              if (w !== want) { if (at === null) at = g.t + (kid.pump && !pumpOff && !(L.tension > kid.hi) && !jumping ? 0 : 0.2 + rand() * 0.25); if (g.t >= at) { want = w; at = null; L.held = want; if (want) L.downAt = g.t; else L.upAt = g.t; } } else at = null;
              g.step(1 / 30);
            }
            const got = g.catches.some((c) => c.who === 'kid');
            if (got) { landed += 1; secs += g.t - t0; } else { const why = L.lostTo || (L.slack > 2 ? 'away' : L.state === 'fight' ? 'still on' : 'snap'); lost[why] = (lost[why] || 0) + 1; }
          }
          row[who] = `${Math.round((100 * landed) / N)}%`;
          if (who === 'red') { row['red secs'] = landed ? (secs / landed).toFixed(0) : '-'; row['red lost'] = Object.entries(lost).map(([k, v]) => `${k} ${v}`).join(', '); }
        }
        rows.push(row);
      }
    }
    return rows;
  }, N);
  console.table(res);
} finally { await browser.close(); site.close(); }
