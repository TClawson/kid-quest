// After a deploy: is every file on the live site the one sw.js lists? Tablets only take a version
// whose files all match their checksums (sw.js), so a site that hands out something else would
// leave them on the old version without a word. The deploy fails here instead.
// node scripts/check-live.mjs https://tclawson.github.io/kid-quest/
import { createHash } from 'node:crypto';

const site = process.argv[2];
const commit = (process.argv[3] || '').slice(0, 12);
const get = async (file) => {
  const res = await fetch(new URL(file, site), { headers: { 'cache-control': 'no-cache' } });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};
const wait = (s) => new Promise((done) => { setTimeout(done, s * 1000); });

// (GitHub's network may keep handing out old copies for up to 10 minutes)
let wrong = [];
for (let go = 1; go <= 26; go += 1) {
  try {
    const sw = (await get('sw.js')).toString();
    if (!sw.includes(`-${commit}'`)) throw new Error('sw.js is still the version before');
    const sums = JSON.parse(sw.match(/const SUMS = (\{.*\});/)[1]);
    const todo = Object.entries(sums);
    wrong = [];
    await Promise.all(Array.from({ length: 12 }, async () => {
      while (todo.length) {
        const [file, sum] = todo.shift();
        const is = await get(file).then((b) => createHash('sha256').update(b).digest('hex'), (e) => e.message);
        if (is !== sum) wrong.push(file);
      }
    }));
    if (!wrong.length) { console.log(`the live site is whole: ${Object.keys(sums).length} files`); process.exit(0); }
  } catch (e) { wrong = [e.message]; }
  console.log(`try ${go}: not yet (${wrong.slice(0, 5).join(', ')})`);
  await wait(25);
}
console.error(`the live site doesn't match its own list: ${wrong.join(', ')}`);
process.exit(1);
