// Painting guides for the printed figures, on the Craft House's guide shelf (craftguides.js): one guide
// per figure, and a kid sees a figure's guide once they have made that figure at the workshop bench
// (asked for it, a grown-up said yes, or it is printed: craftrecipes.js madeList). The bench's Made
// tab has a "Paint it" button on each printed figure that opens its guide.
//
// Like the paint test tile's guide, every step has a picture of the figure at that stage:
// icons/paint/<recipe>/<stage>.webp, made from the figure's painted Blender model and a few passes
// of it (white clay for the light, crease shading, edges, one code per paint), so the kids see where
// each step is going: bare, primer, the base colours a group at a time, wash, dry brush, grime (or
// rock and ash), the visor and the glow (or the lava), and the finished figure from another side.
// The "What you need" card shows the bare print beside the finished one, with the paints to get.
// The methods are common miniature painting ones (the workshop plan's "Figure painting guide"),
// written from general knowledge: try them on a test print first.
//
// A figure's entry in PAINT (made with its pictures, by the guide picture tools in the project's
// craft-house/workshop/tools/paint-guides folder): shot: the pose the pictures show; paints: [[name, hex]]
// for the card's swatches; groups: [{ title, words }] the base colour steps in order (each has its
// picture base1, base2...); edge: the dry brush colour; glow: the glowing bits' colour (Star Rangers).

import { madeList, recipeById } from './craftrecipes.js';
import { MAX_WORDS, wordCount } from './guidekit.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What each figure is painted with (the swatches are the painted models' own colours). */
export const PAINT = {
  'ranger-rifleman': {
    shot: 'Fire', edge: 'white', glow: 'light blue, crystals purple',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0'], ['purple', '#c58af0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and rifle silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Gloves and boots blue, stripes red, rings and badges gold. Small brush.' },
      { title: 'More small parts', words: 'Boots and pack dark grey, visor black. Glowing bits white for now.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-veteran': {
    shot: 'Hold the line', edge: 'light grey', glow: 'light blue, the eye orange',
    paints: [['grey-green', '#76806a'], ['khaki', '#a89f7c'], ['light grey', '#c4c4c0'], ['red-brown', '#7a3b2e'], ['blue-grey', '#5f6f8a'], ['dark grey', '#4b4b4d'], ['red', '#c23a2e'], ['silver', '#b9bdc3'], ['gold', '#c8a24c'], ['cream', '#e6d9b0'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0'], ['orange', '#f0a060']],
    groups: [
      { title: 'Big parts', words: 'Armour grey-green, suit khaki, helmet light grey, cloak red-brown. Thin coats.' },
      { title: 'Small parts', words: 'Gloves blue-grey, collar and boots dark grey, pouches khaki. Use a small brush.' },
      { title: 'More small parts', words: 'Bands red, pistol silver, buttons gold, bandage cream, visor black. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-heavy': {
    shot: 'Advance', edge: 'white', glow: 'light blue',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and cannon silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Gloves and belts blue, chest plate red, dish and rivets gold. Small brush.' },
      { title: 'More small parts', words: 'Boots and pack bits dark grey, visor black. Glowing bits white for now.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-sharpshooter': {
    shot: 'Stand and aim', edge: 'light grey', glow: 'light blue, crystals purple',
    paints: [['black', '#222222'], ['grey', '#9a95a3'], ['blue', '#3e6cb4'], ['light blue', '#9fe8f0'], ['red', '#c23a2e'], ['silver', '#b9bdc3'], ['dark grey', '#4b4b4d'], ['gold', '#c8a24c'], ['purple', '#c58af0'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet black, armour plates grey. Thin the paint like milk.' },
      { title: 'Small parts', words: 'Gloves and pads blue, shoulder light blue, stripes red, cape grey.' },
      { title: 'More small parts', words: 'Rifle silver, grips dark grey, badges and visor gold. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-engineer': {
    shot: 'Advance', edge: 'white', glow: 'light blue, the lights red',
    paints: [['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['yellow', '#f2c511'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['dark grey', '#4b4b4d'], ['gold', '#c8a24c'], ['black', '#222222'], ['grey', '#9a95a3'], ['light blue', '#9fe8f0']],
    groups: [
      { title: 'Big parts', words: 'Suit and helmet white, armour and pistol silver. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Hard hat and stripes yellow, gloves and boots blue, pads red. Small brush.' },
      { title: 'More small parts', words: 'Mines and gadgets dark grey, rings gold, visor black. Glowing bits white.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ranger-hero': {
    shot: 'Ride', edge: 'light grey', glow: 'pale yellow, crystals purple',
    paints: [['dark purple', '#4a3a7a'], ['purple-grey', '#6a5f82'], ['lilac', '#a99bc2'], ['bone', '#d8cfb8'], ['dark red', '#7a2622'], ['white', '#f4f2ec'], ['silver', '#b9bdc3'], ['blue', '#3e6cb4'], ['red', '#c23a2e'], ['brown', '#7b5233'], ['gold', '#c8a24c'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey', '#9a95a3'], ['pale yellow', '#f6efb0'], ['purple', '#b07ae8'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'The worm', words: 'Worm dark purple, armour plates purple-grey, belly bands lilac. Thin coats, like milk.' },
      { title: 'The worm\'s teeth', words: 'Teeth and spikes bone, mouth dark red. Glowing eyes and bulbs white.' },
      { title: 'The rider', words: 'Rider\'s suit and helmet white, lance silver, gloves blue, stripes red.' },
      { title: 'The rider\'s gear', words: 'Saddle and straps brown, scarf red, rings gold, grips dark grey, visor black.' },
      { title: 'The base', words: 'Paint the base and its craters grey.' },
    ],
  },
  'ember-warrior': {
    shot: 'Brace', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour dark grey, skin grey-brown, cape black. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Blade and shield rim bronze, straps and spear brown, sash and crest red.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-flamecaller': {
    shot: 'Command', edge: 'light grey',
    paints: [['black', '#222222'], ['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['light grey', '#c4c4c0'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red-brown', '#7a3b2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['red', '#c23a2e']],
    groups: [
      { title: 'Big parts', words: 'Robe and trousers black, rock armour and staff dark grey, hood grey-brown. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, braids light grey, staff head and necklace bronze. Small brush.' },
      { title: 'More small parts', words: 'Boots and belt brown, sash and beads red-brown.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-hauler': {
    shot: 'Haul', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['bone', '#d8cfb8'], ['red', '#c23a2e'], ['tan', '#c3a57a'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour and cannon dark grey, skin grey-brown, trousers black. Thin coats, like milk.' },
      { title: 'Small parts', words: 'Cannon rings bronze, straps brown, tusks bone, sash red, pot tan. Small brush.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-stalker': {
    shot: 'Loose an arrow', edge: 'light grey',
    paints: [['grey', '#9a95a3'], ['dark grey', '#4b4b4d'], ['black', '#222222'], ['grey-brown', '#7a6e66'], ['bronze', '#9c7440'], ['brown', '#7b5233'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Cloak and hood grey, rock armour dark grey, trousers and boots black. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, bow black, bow tips bronze, straps and arrow brown, sash red.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
  'ember-shaper': {
    shot: 'Raise a wall', edge: 'light grey',
    paints: [['dark grey', '#4b4b4d'], ['brown', '#7b5233'], ['black', '#222222'], ['grey-brown', '#7a6e66'], ['tan', '#c3a57a'], ['bronze', '#9c7440'], ['red', '#c23a2e'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'Big parts', words: 'Rock armour and mask dark grey, apron brown, shirt and trousers black. Thin coats.' },
      { title: 'Small parts', words: 'Hands grey-brown, rope tan, boots and belt brown, buckles bronze, sash red.' },
      { title: 'The base', words: 'Paint the base and the rock pillar dark grey. Leave the lava black.' },
    ],
  },
  'ember-hero': {
    shot: 'Stride and roar', edge: 'light grey',
    paints: [['dark brown', '#47301f'], ['dark grey', '#4b4b4d'], ['bone', '#d8cfb8'], ['red', '#c23a2e'], ['grey-brown', '#7a6e66'], ['black', '#222222'], ['brown', '#7b5233'], ['bronze', '#9c7440'], ['yellow', '#f2c511'], ['orange', '#f08a30'], ['light grey', '#c4c4c0']],
    groups: [
      { title: 'The T. rex', words: 'T. rex hide dark brown, rock armour dark grey. Thin coats, like milk.' },
      { title: 'Teeth, claws and crest', words: 'Teeth bone, claws dark grey, crest red. Leave the mouth black for now.' },
      { title: 'The Ash King', words: 'King\'s skin grey-brown, mask black, sash red, saddle brown, bands bronze.' },
      { title: 'The base', words: 'Paint the base rock dark grey. Leave the lava black for now.' },
    ],
  },
};

// the steps that are the same for a whole squad
const SQUAD = {
  rangers: {
    prime: 'A grown-up sprays light grey primer outside, or brush on white gesso.',
    after: (p) => [
      { key: 'grime', title: 'Scuffs and grime', words: 'Sponge dark brown on the corners. Streak grime down. Dust the boots tan.' },
      { key: 'visor', title: 'A glass visor', words: 'Dark at the top, lighter at the bottom. Then one tiny white dot.' },
      { key: 'detail', title: 'Glowing bits', words: `Glowing bits: ${p.glow} over the white. Then glaze around them.` },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. Then gloss on the visor only.' },
    ],
  },
  ember: {
    prime: 'A grown-up sprays black primer outside, or brush on black gesso.',
    after: () => [
      { key: 'grime', title: 'Rock, soot and ash', words: 'Sponge grey on the rock. Smudge soot near the lava. Dust the base.' },
      { key: 'detail', title: 'Make the lava glow', words: 'Cracks yellow, orange along their edges, then a thin red glaze beside them.' },
      { key: 'done', title: 'Varnish, and done!', words: 'A grown-up sprays matte varnish. A dot of gloss makes the lava shine.' },
    ],
  },
};

/** The paints a figure needs, as words: "white, blue, red and gold". */
export function paintList(p) {
  const all = (p?.paints || []).map(([name]) => name);
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all.join('');
}

const photo = (id, key, label) => `<svg class="pg-photo" viewBox="0 0 560 700" role="img" aria-label="${esc(label)}"><image href="icons/paint/${esc(id)}/${esc(key)}.webp" width="560" height="700"/></svg>`;

/** The "What you need" card: the bare print beside the finished one, and a swatch for each paint. */
function needCard(id, p, name) {
  const n = p.paints.length;
  const per = Math.min(6, n);
  const rows = Math.ceil(n / per);
  const cw = 560 / per;
  const sw = p.paints.map(([paint, hex], i) => {
    const x = (i % per) * cw + cw / 2;
    const y = 470 + Math.floor(i / per) * 92;
    return `<circle cx="${x}" cy="${y}" r="26" fill="${esc(hex)}" stroke="#2a1838" stroke-width="3"/><text x="${x}" y="${y + 50}" text-anchor="middle" font-size="19" font-weight="700" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">${esc(paint)}</text>`;
  }).join('');
  const h = 440 + rows * 92;
  return `<svg class="pg-photo pg-need" viewBox="0 0 560 ${h}" role="img" aria-label="${esc(`${name}, bare and painted, and its paints: ${paintList(p)}`)}"><rect width="560" height="${h}" fill="#e4ddd0"/><image href="icons/paint/${esc(id)}/need.webp" width="560" height="420"/><text x="140" y="34" text-anchor="middle" font-size="22" font-weight="800" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">bare print</text><text x="420" y="34" text-anchor="middle" font-size="22" font-weight="800" fill="#2a1838" font-family="Nunito, system-ui, sans-serif">painted</text>${sw}</svg>`;
}

/** A figure's painting guide (guidekit.js shape: { id, title, steps: [{ title, words, svg }] }). */
export function paintGuide(recipeId) {
  const r = recipeById(recipeId);
  const p = PAINT[recipeId];
  const q = SQUAD[r?.squad];
  if (!r || !p || !q) return null;
  const name = r.name;
  const steps = [
    { key: 'need', title: 'What you need', words: 'Primer, these paints, a small brush, an old brush, a sponge and varnish.' },
    { key: 'bare', title: 'Clean up the print', words: 'Snap off the supports, sand any bumps, then wash it and let it dry.' },
    { key: 'primer', title: 'Prime it', words: q.prime },
    ...p.groups.map((g, i) => ({ key: `base${i + 1}`, title: g.title, words: g.words })),
    { key: 'wash', title: 'Dark wash', words: 'Brush watery dark brown all over. It runs into the creases. Dab puddles.' },
    { key: 'dry', title: 'Dry brush the edges', words: `Wipe ${p.edge} paint off an old brush, then flick it over raised edges.` },
    ...q.after(p),
  ];
  return {
    id: `paint-${recipeId}`, title: `Paint your ${name}`,
    steps: steps.map(({ key, ...s }) => ({ ...s, svg: key === 'need' ? needCard(recipeId, p, name) : photo(recipeId, key, `${name}: ${s.title}`) })),
  };
}

/** The pictures a figure's guide uses (each must be in icons/paint/<recipe>/). */
export const paintPictures = (recipeId) => [...(paintGuide(recipeId)?.steps || []).map((s) => (s.svg.match(/\/([a-z0-9]+)\.webp"/) || [])[1])];

/** Whether a kid has made a figure at the bench (asked for it, said yes to, or printed). */
export const madeIt = (kid, recipeId) => madeList(kid).some((m) => m.r === recipeId);

/** The guide shelf's entries for the painting guides (craftguides.js GUIDES shape, plus show). */
export function paintGuideEntries() {
  return Object.keys(PAINT).filter((id) => recipeById(id)).map((id) => {
    const r = recipeById(id);
    const p = PAINT[id];
    const ember = r.squad === 'ember';
    return {
      id: `paint-${id}`, title: `Paint your ${r.name}`, icon: '🎨', paint: id,
      blurb: `From the bare print to a finished ${ember ? 'clan fighter with glowing lava' : 'ranger with a glass visor'}, one step at a time.`,
      need: `primer, craft paints (${paintList(p)}), a small brush, an old brush, a scrap of sponge and matte varnish`,
      make: () => paintGuide(id),
      did: 'I painted it!',
      cheer: ['Great paint job!', 'Another great paint job!'],
      show: (kid) => madeIt(kid, id),
      // a paint brush on the squad's felt
      badge: ember
        ? { cloth: '#3a2620', pic: ['...OY', '..OO.', '.WW..', 'WW...', 'W....'], pal: { O: '#ff8c32', Y: '#ffd43b', W: '#c9a66b' } }
        : { cloth: '#2b4a7a', pic: ['...RW', '..RR.', '.SS..', 'SS...', 'S....'], pal: { R: '#e8484f', W: '#ffffff', S: '#c9a66b' } },
    };
  });
}

/** Steps that say too much (guidekit.js keeps every step at MAX_WORDS words or fewer). */
export const longSteps = (recipeId) => (paintGuide(recipeId)?.steps || []).filter((s) => wordCount(s.words) > MAX_WORDS).map((s) => s.words);
