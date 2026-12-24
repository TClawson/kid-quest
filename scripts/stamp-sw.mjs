// Turns sw.js into a published version's: the cache is named after the time and the
// commit (js/newversion.js reads it back for Parents > Settings), and SUMS lists the checksum of every file in SHELL, so a tablet only ever uses a version it has whole (see sw.js).
// The deploy runs it on the collected site: node scripts/stamp-sw.mjs _site <commit>
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

/** sw.js's text for the site in dir, published as `name`. */
export function stamp(dir, name) {
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const sums = Object.fromEntries(shell.map((f) => [f, createHash('sha256').update(readFileSync(join(dir, f === './' ? 'index.html' : f))).digest('hex')]));
  const out = sw.replace("const CACHE = 'kidquest-dev';", `const CACHE = 'kidquest-${name}';`).replace('const SUMS = {};', `const SUMS = ${JSON.stringify(sums)};`);
  if (!out.includes(`'kidquest-${name}'`) || !out.includes('const SUMS = {"')) throw new Error('sw.js was not stamped');
  return out;
}

if (process.argv[1]?.endsWith('stamp-sw.mjs')) {
  const [dir, commit] = process.argv.slice(2);
  const at = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13); // 20261224-0650
  writeFileSync(join(dir, 'sw.js'), stamp(dir, `${at}-${commit.slice(0, 12)}`));
}
