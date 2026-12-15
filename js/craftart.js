// The Craft House inside, and its sign in the village, in the village's pixel style (style B,
// like houseart.js and musicart.js): one art pixel per village pixel, warm ramps, selective
// outlines. A warm workshop: a wooden floor, a big coloring table with paper and crayons (the
// come-alive camera stands on it), a workbench with a small 3D printer, a guide bookshelf, a
// cork board with the coloring pages, a shelf of things made, the Maker's Book on its stand and
// a back door with a leaf on it that leads to the nature preserve.
//
// paintCraftRoom() paints the room and everything against its back wall into one canvas; the
// pieces standing out on the floor come back as their own canvases (crafthouse.js sorts them
// with the buddy, as musichouse.js does). Each piece of furniture is its own function, so an art
// pass can repaint one without touching the layout (CROOM and PLACE below).

import { mix, pixelBuffer, Buf } from './pixelkit.js';
import { sprite, shadow, INK } from './houseart.js';

// ---------- the room's plan (village pixels) ----------

export const CROOM = {
  W: 320, H: 184,
  floorTop: 50, // the back wall stands above this line
  floorBottom: 174, // the front wall's top edge
  door: { x: 148, w: 24 }, // the way out, in the middle of the front wall
};
const R = CROOM;
const FT = R.floorTop;
const FB = R.floorBottom;

// where each piece's art goes (its top-left corner)
export const PLACE = {
  rack: { x: 14, y: 8 }, // the cork board with the coloring pages, on the back wall
  guides: { x: 70, y: 6 }, // the guide bookshelf, on the back wall
  shelf: { x: 196, y: 14 }, // the shelf of things made, on the back wall
  gate: { x: 262, y: 10 }, // the back door to the preserve
  table: { x: 46, y: 96 }, // the big coloring table, out on the floor
  lens: { dx: 44, dy: -6 }, // the camera on its stand, on the table (from the table's corner)
  book: { x: 150, y: 62 }, // the Maker's Book on its stand
  bench: { x: 214, y: 104 }, // the workbench with the 3D printer
};

// ---------- colors ----------

const WALL = ['#8a5a3e', '#a87452', '#c49066', '#d8aa7e', '#e8c49a'];
const BEAM = ['#3e2626', '#5a3830', '#76503c'];
const FLOOR = ['#5e3a2c', '#7e5034', '#9c683e', '#b8824c', '#d09c60', '#e4b878'];
const OAK = ['#4a2c22', '#6e4430', '#94603e', '#b67e4e', '#d29e64', '#ecc488'];
const CORK = ['#7a5232', '#9c6c40', '#bc8a52', '#d4a668'];
const PAPER = ['#d8ccb8', '#ece2d0', '#fbf6ea'];
const STEEL = ['#2e2c3c', '#4a4860', '#6e6c86', '#9896ac', '#c8c6d4', '#eeeef4'];
const LEAF = ['#24503a', '#2f7a46', '#46a052', '#74c45e', '#a8e07a'];
const CRAYON = ['#e8503a', '#f6a032', '#f6d23c', '#5cbc5a', '#3c8ce0', '#9a5ad8', '#f07aa8'];
const SKY = ['#6ea8e8', '#9ccaf4', '#d4ecfc'];

const dk = (c, k = 0.4) => mix(c, INK, k);

// ---------- the room ----------

/** The back wall: warm planks under a beam, a skirting board at its foot. */
export function backWall(px) {
  for (let y = 0; y < FT; y += 1) {
    for (let x = 0; x < R.W; x += 1) {
      const plank = Math.floor(x / 16);
      const seam = x % 16 === 0;
      const v = (plank * 7 + Math.floor(y / 23) * 3) % 3;
      px(x, y, seam ? WALL[0] : y < 4 ? BEAM[1] : WALL[1 + v]);
    }
  }
  for (let x = 0; x < R.W; x += 1) { px(x, 4, BEAM[2]); px(x, FT - 4, OAK[2]); px(x, FT - 3, OAK[3]); px(x, FT - 2, OAK[1]); px(x, FT - 1, dk(OAK[1], 0.3)); }
}

/** The wooden floor: long boards running across, nail heads, a little light from the window. */
export function woodFloor(px) {
  for (let y = FT; y < R.H; y += 1) {
    const row = Math.floor((y - FT) / 7);
    for (let x = 0; x < R.W; x += 1) {
      const off = (row * 37) % 48;
      const seamX = (x + off) % 48 === 0;
      const seamY = (y - FT) % 7 === 6;
      const tone = 2 + ((row + Math.floor((x + off) / 48)) % 3);
      px(x, y, seamY || seamX ? FLOOR[1] : FLOOR[tone]);
      if (!seamY && (x + off) % 48 === 3 && (y - FT) % 7 === 3) px(x, y, FLOOR[0]);
    }
  }
  // the front wall's top edge and the doorway in it
  for (let y = FB; y < R.H; y += 1) {
    for (let x = 0; x < R.W; x += 1) {
      if (x >= R.door.x && x < R.door.x + R.door.w) continue;
      px(x, y, y === FB ? OAK[4] : y < FB + 3 ? OAK[2] : BEAM[1]);
    }
  }
  for (let x = R.door.x + 1; x < R.door.x + R.door.w - 1; x += 1) for (let y = FB - 1; y < FB + 7; y += 1) px(x, y, (x + y) % 2 ? '#c84a3a' : '#a83a2e'); // the doormat
  for (let y = 0; y < R.H; y += 1) { for (let x = 0; x < 7; x += 1) px(x, y, x === 6 ? OAK[2] : BEAM[0]); for (let x = R.W - 7; x < R.W; x += 1) px(x, y, x === R.W - 7 ? OAK[2] : BEAM[0]); }
}

/** A round rag rug under the coloring table. */
export function ragRug(px, cx, cy, rx, ry) {
  const ring = ['#c84a3a', '#f0b84a', '#5a9ad0', '#e8e0c8'];
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      const d = Math.sqrt(((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2);
      if (d > 1) continue;
      px(x, y, d > 0.93 ? dk(ring[0], 0.3) : ring[Math.floor(d * 7) % ring.length]);
    }
  }
}

/** A window on the back wall, with the sky and a tree outside. */
export function backWindow(px, X, Y) {
  for (let y = 0; y < 22; y += 1) {
    for (let x = 0; x < 26; x += 1) {
      const edge = x === 0 || y === 0 || x === 25 || y === 21 || x === 12 || x === 13 || y === 10;
      px(X + x, Y + y, edge ? OAK[edge && (x === 0 || y === 0) ? 4 : 2] : y > 15 && (x - 6) ** 2 / 9 + (y - 19) ** 2 / 9 < 2 ? LEAF[2] : SKY[y < 6 ? 0 : y < 13 ? 1 : 2]);
    }
  }
  for (let x = -2; x < 28; x += 1) { px(X + x, Y + 22, OAK[4]); px(X + x, Y + 23, OAK[2]); }
}

// ---------- the pieces (one function each) ----------

/** The cork board: coloring pages pinned up, a crayon tray along the bottom. Station: rack. */
export function rackArt() {
  return sprite(48, 34, (b) => {
    b.rect(0, 0, 48, 30, OAK[2]); b.rect(0, 0, 48, 1, OAK[4]);
    b.rect(2, 2, 44, 26, CORK[2]);
    for (let i = 0; i < 40; i += 1) b.set(3 + ((i * 17) % 42), 3 + ((i * 11) % 24), CORK[(i % 2) ? 1 : 3]);
    const page = (x, y, ink, tilt) => {
      b.rect(x, y, 11, 14, PAPER[2]); b.rect(x, y + 13, 11, 1, PAPER[0]); b.rect(x + 10, y, 1, 14, PAPER[1]);
      // a simple animal outline on each page, half colored in
      b.rect(x + 3, y + 5 + tilt, 5, 4, ink); b.set(x + 2, y + 4 + tilt, INK); b.set(x + 8, y + 4 + tilt, INK); b.rect(x + 3, y + 9 + tilt, 1, 2, INK); b.rect(x + 7, y + 9 + tilt, 1, 2, INK);
      b.set(x + 5, y + 1, '#e8503a'); // the pin
    };
    page(4, 4, '#f6a032', 0); page(18, 6, '#5cbc5a', 1); page(32, 3, '#3c8ce0', 0);
    b.rect(0, 30, 48, 3, OAK[3]); b.rect(0, 33, 48, 1, OAK[1]);
    CRAYON.forEach((c, i) => b.rect(6 + i * 5, 29, 3, 2, c));
  });
}

/** The guide bookshelf: three shelves of guide books with colored spines. Station: guides. */
export function guidesArt() {
  return sprite(40, 44, (b) => {
    b.rect(0, 0, 40, 44, OAK[2]); b.rect(0, 0, 40, 2, OAK[4]); b.rect(0, 0, 2, 44, OAK[3]); b.rect(38, 0, 2, 44, OAK[1]);
    for (const sy of [3, 17, 31]) {
      b.rect(2, sy, 36, 11, OAK[0]);
      let x = 3;
      for (let i = 0; x < 36; i += 1) {
        const w = 2 + ((i * 7 + sy) % 3); const h = 8 + ((i * 5 + sy) % 3); const c = CRAYON[(i + sy) % CRAYON.length];
        if (x + w > 37) break;
        b.rect(x, sy + 11 - h, w, h, c); b.rect(x, sy + 11 - h, w, 1, mix(c, '#ffffff', 0.35)); b.rect(x + w - 1, sy + 11 - h, 1, h, dk(c, 0.25));
        x += w + (i % 4 === 3 ? 2 : 0);
      }
      b.rect(2, sy + 11, 36, 2, OAK[4]); b.rect(2, sy + 13, 36, 1, OAK[1]);
    }
  });
}

/** The shelf of things made: little printed figures, a paper crane and a clay pot. Station: shelf. */
export function madeShelfArt() {
  return sprite(48, 30, (b) => {
    for (const sy of [10, 26]) { b.rect(0, sy, 48, 3, OAK[3]); b.rect(0, sy, 48, 1, OAK[5]); b.rect(0, sy + 3, 48, 1, OAK[1]); b.rect(3, sy + 3, 2, 2, OAK[1]); b.rect(43, sy + 3, 2, 2, OAK[1]); }
    // the top shelf: a printed star, a little boat, a crane
    b.rect(4, 4, 7, 6, '#f6d23c'); b.rect(6, 2, 3, 2, '#f6d23c'); b.set(7, 6, dk('#f6d23c', 0.3));
    b.rect(18, 6, 10, 3, '#3c8ce0'); b.rect(22, 1, 1, 5, OAK[1]); b.rect(23, 2, 4, 3, PAPER[2]);
    b.rect(34, 6, 8, 2, PAPER[2]); b.rect(36, 3, 3, 3, PAPER[1]); b.set(42, 4, PAPER[1]);
    // the bottom shelf: a green dino, a clay pot, a red rocket
    b.rect(4, 20, 8, 5, '#5cbc5a'); b.rect(10, 17, 3, 4, '#5cbc5a'); b.set(11, 18, INK);
    b.rect(20, 19, 8, 7, '#c8703e'); b.rect(19, 18, 10, 2, '#e08c52');
    b.rect(36, 15, 4, 10, '#e8503a'); b.rect(37, 13, 2, 2, '#e8503a'); b.rect(35, 23, 1, 3, '#e8503a'); b.rect(40, 23, 1, 3, '#e8503a'); b.set(37, 18, SKY[1]);
  }, { ground: false });
}

/** The back door to the nature preserve: a green door with a leaf painted on it. Station: gate. */
export function gateArt() {
  return sprite(30, 40, (b) => {
    b.rect(0, 0, 30, 40, OAK[1]); b.rect(0, 0, 30, 2, OAK[3]);
    b.rect(3, 3, 24, 37, LEAF[1]); b.rect(3, 3, 24, 1, LEAF[3]); b.rect(26, 3, 1, 37, LEAF[0]);
    for (const y of [12, 26]) b.rect(5, y, 20, 1, LEAF[0]);
    // the leaf
    for (let y = 0; y < 11; y += 1) for (let x = 0; x < 11; x += 1) {
      const t = y / 10; const half = Math.sin(t * Math.PI) * 4.5;
      if (Math.abs(x - 5 - (t - 0.5) * 2) <= half) b.set(9 + x, 13 + y, x === 5 ? LEAF[2] : y < 5 ? LEAF[4] : LEAF[3]);
    }
    b.rect(14, 24, 1, 3, OAK[2]);
    b.rect(22, 22, 2, 2, '#f0c060'); // the handle
  });
}

/** The big coloring table: paper, a box of crayons, a pencil pot. Stands on the floor. */
export function tableArt() {
  return sprite(76, 34, (b) => {
    b.rect(0, 6, 76, 14, OAK[3]); b.rect(0, 6, 76, 1, OAK[5]); b.rect(0, 19, 76, 2, OAK[1]);
    for (const x of [2, 70]) { b.rect(x, 21, 4, 13, OAK[2]); b.rect(x + 3, 21, 1, 13, OAK[0]); }
    b.rect(8, 21, 60, 2, OAK[0]);
    // sheets of paper, one half colored in
    b.rect(6, 8, 14, 10, PAPER[2]); b.rect(6, 17, 14, 1, PAPER[0]);
    b.rect(10, 11, 6, 4, '#f6a032'); b.set(9, 10, INK); b.set(16, 10, INK);
    b.rect(23, 9, 13, 9, PAPER[1]); b.rect(26, 11, 4, 3, '#5ab4e8');
    // the crayon box
    b.rect(56, 9, 12, 7, '#3c8ce0'); b.rect(56, 9, 12, 1, '#7cb8f0');
    CRAYON.forEach((c, i) => b.rect(57 + i * 1.5, 6 + (i % 2), 1, 3, c));
    b.rect(60, 12, 4, 2, '#f6d23c');
    // loose crayons
    b.rect(22, 15, 4, 1, '#e8503a'); b.rect(38, 16, 4, 1, '#9a5ad8');
  });
}

/** The come-alive camera on a little stand, looking down at the table. Station: lens. */
export function lensArt() {
  return sprite(16, 22, (b) => {
    b.rect(7, 8, 2, 12, STEEL[2]); b.rect(3, 19, 10, 2, STEEL[1]);
    b.rect(2, 0, 12, 9, STEEL[3]); b.rect(2, 0, 12, 1, STEEL[4]); b.rect(13, 0, 1, 9, STEEL[1]);
    b.rect(5, 2, 6, 6, STEEL[0]); b.rect(6, 3, 4, 4, '#4a7ad0'); b.set(7, 3, '#cfe4ff');
    b.set(12, 1, '#e8503a');
  });
}

/** The Maker's Book open on a wooden stand. Station: book. */
export function bookArt() {
  return sprite(22, 30, (b) => {
    b.rect(9, 12, 4, 16, OAK[2]); b.rect(12, 12, 1, 16, OAK[0]); b.rect(4, 27, 14, 3, OAK[1]);
    b.rect(1, 4, 20, 10, OAK[3]); b.rect(1, 4, 20, 1, OAK[5]);
    b.rect(2, 2, 9, 10, PAPER[2]); b.rect(11, 2, 9, 10, PAPER[1]); b.rect(10, 2, 2, 10, PAPER[0]);
    for (const y of [4, 6, 8]) { b.rect(3, y, 6, 1, PAPER[0]); b.rect(13, y, 5, 1, PAPER[0]); }
    b.rect(4, 9, 3, 2, '#f6a032'); b.rect(14, 9, 3, 2, '#5cbc5a');
    b.rect(10, 12, 2, 4, '#e8503a'); // the ribbon
  });
}

/** The workbench: a vise, tools on a pegboard strip, and a small 3D printer printing. Station: bench. */
export function benchArt() {
  return sprite(76, 44, (b) => {
    // the pegboard strip behind the bench
    b.rect(4, 0, 68, 10, CORK[1]);
    for (let x = 6; x < 70; x += 4) b.set(x, 2, CORK[0]);
    b.rect(10, 2, 1, 7, STEEL[3]); b.rect(9, 2, 3, 2, STEEL[4]); // a hammer
    b.rect(18, 3, 1, 6, '#e8503a'); b.rect(18, 1, 1, 2, STEEL[4]); // a screwdriver
    b.rect(24, 3, 5, 5, STEEL[3]); b.rect(25, 4, 3, 3, CORK[1]); // a roll of tape
    // the top
    b.rect(0, 16, 76, 10, OAK[3]); b.rect(0, 16, 76, 1, OAK[5]); b.rect(0, 25, 76, 2, OAK[1]);
    for (const x of [2, 70]) { b.rect(x, 27, 4, 17, OAK[2]); b.rect(x + 3, 27, 1, 17, OAK[0]); }
    b.rect(6, 36, 64, 2, OAK[1]); // the low shelf
    b.rect(10, 32, 10, 4, '#3c8ce0'); b.rect(24, 33, 8, 3, '#f6d23c'); // a toolbox, filament
    // the vise at the left end
    b.rect(6, 12, 10, 5, STEEL[2]); b.rect(6, 12, 10, 1, STEEL[4]); b.rect(3, 14, 3, 1, STEEL[3]);
    // the 3D printer: a small frame, its bed, the nozzle and a little print on it
    const X = 40;
    b.rect(X, 2, 26, 16, STEEL[0]); b.rect(X + 2, 4, 22, 11, '#2a2838');
    b.rect(X, 2, 26, 1, STEEL[3]); b.rect(X, 2, 1, 16, STEEL[2]); b.rect(X + 25, 2, 1, 16, STEEL[1]);
    b.rect(X + 3, 14, 20, 2, STEEL[3]); // the bed
    b.rect(X + 10, 11, 6, 3, '#f6a032'); // the print
    b.rect(X + 3, 5, 20, 1, STEEL[4]); b.rect(X + 11, 6, 4, 3, '#e8503a'); // the gantry and nozzle
    b.rect(X + 27, 6, 4, 6, '#5cbc5a'); b.rect(X + 28, 7, 2, 4, '#8ad87a'); // the filament spool
    b.set(X + 22, 16, '#69db7c'); // its power light
  });
}

/** A potted plant by the window. Decoration. */
export function plantArt() {
  return sprite(14, 20, (b) => {
    b.rect(3, 13, 8, 7, '#c8703e'); b.rect(2, 12, 10, 2, '#e08c52');
    for (const [x, y, c] of [[6, 2, 3], [3, 5, 2], [9, 4, 3], [5, 8, 1], [8, 8, 2], [2, 9, 1], [10, 9, 2]]) b.rect(x, y, 3, 4, LEAF[c]);
  });
}

// ---------- painting the room ----------

/**
 * Paints the Craft House room into canvas (CROOM.W x CROOM.H). Returns { pieces, blocks, hot,
 * spots, life }: the pieces standing on the floor as their own canvases ({ id, x, y, w, h,
 * foot, canvas, pad, base }), the floor the buddy can't walk on, each station's tappable box
 * [x, y, w, h], where the buddy stands to use each one ({ x, y, face }, and door and wake: just
 * inside the door), and life(px, t) for what moves (the printer's nozzle, the camera's light).
 */
export function paintCraftRoom(canvas) {
  const { W, H } = R;
  canvas.width = W; canvas.height = H;
  const { px, put } = pixelBuffer(W, H);
  const doc = canvas.ownerDocument;
  const pieces = [];
  const blocks = [];
  const hot = {};
  const spots = { door: { x: R.door.x + R.door.w / 2, y: FB - 8 }, wake: { x: R.door.x + R.door.w / 2, y: FB - 20 } };
  // a piece against the back wall: painted into the room, blocks the floor in front of it
  const wallPiece = (id, b, x, y, foot = 4) => {
    shadow(px, x + b.w / 2, Math.max(y + b.h, FT), b.w / 2, 2, 0.22);
    b.blit(px, x, y);
    blocks.push([x, FT - 4, b.w, Math.max(y + b.h, FT) - FT + foot + 4]);
    if (id) { hot[id] = [x, y, b.w, b.h]; spots[id] = { x: Math.round(x + b.w / 2), y: Math.max(y + b.h, FT) + foot + 10 }; }
  };
  // a piece standing out on the floor, on its own canvas (sorted with the buddy by its foot)
  const stand = (b, x, y, foot) => {
    shadow(px, x + b.w / 2, y + b.h - 1, b.w / 2 + 1, 2.5, 0.22);
    const c = doc.createElement('canvas');
    c.width = b.W; c.height = b.H;
    const buf = pixelBuffer(b.W, b.H);
    b.blit(buf.px, b.pad, b.pad);
    buf.put(c.getContext('2d'));
    pieces.push({ x: x - b.pad, y: y - b.pad, w: b.W, h: b.H, foot: y + b.h, canvas: c, pad: b.pad, base: buf.data });
    blocks.push(foot);
    return b;
  };

  backWall(px);
  woodFloor(px);
  backWindow(px, 152, 10);
  ragRug(px, 84, 132, 46, 18);

  const P = PLACE;
  wallPiece('rack', rackArt(), P.rack.x, P.rack.y + 8);
  wallPiece('guides', guidesArt(), P.guides.x, P.guides.y);
  wallPiece('shelf', madeShelfArt(), P.shelf.x, P.shelf.y);
  // the back door: the buddy walks right up to it
  const gate = gateArt();
  gate.blit(px, P.gate.x, P.gate.y);
  blocks.push([P.gate.x - 2, FT - 4, 2, 6], [P.gate.x + gate.w, FT - 4, 2, 6]);
  hot.gate = [P.gate.x, P.gate.y, gate.w, gate.h];
  spots.gate = { x: P.gate.x + gate.w / 2, y: FT + 8 };

  // the Maker's Book on its stand, in front of the window
  const book = stand(bookArt(), P.book.x, P.book.y, [P.book.x + 3, P.book.y + 24, 16, 6]);
  hot.book = [P.book.x, P.book.y, book.w, book.h];
  spots.book = { x: P.book.x + book.w / 2, y: P.book.y + book.h + 9 };

  // the big table, with the camera on it
  const T = P.table;
  const table = tableArt();
  const lens = lensArt();
  const lx = T.x + P.lens.dx; const ly = T.y + P.lens.dy;
  // one canvas for both (each is outlined already), so the camera stands on the table
  const both = new Buf(table.w, table.h - P.lens.dy, 3);
  both.w = table.w; both.h = table.h - P.lens.dy;
  table.blit((x, y, c) => both.set(x, y, c), 0, -P.lens.dy);
  lens.blit((x, y, c) => both.set(x, y, c), P.lens.dx, 0);
  stand(both, T.x, ly, [T.x + 1, T.y + 20, table.w - 2, 13]);
  hot.lens = [lx, ly, lens.w, lens.h];
  spots.lens = { x: lx + lens.w / 2, y: T.y + table.h + 8 };

  // the workbench with the 3D printer
  const B = P.bench;
  const bench = stand(benchArt(), B.x, B.y, [B.x + 1, B.y + 26, 74, 17]);
  hot.bench = [B.x, B.y, bench.w, bench.h];
  spots.bench = { x: B.x + 52, y: B.y + bench.h + 8 };

  stand(plantArt(), 12, 136, [14, 150, 10, 6]);

  put(canvas.getContext('2d'));
  const printer = { x: B.x + 40, y: B.y };
  const camera = { x: lx, y: ly };
  return {
    pieces, blocks, hot, spots,
    life: (p, t) => {
      // the printer's nozzle slides along its gantry; the camera's light blinks
      const k = Math.round((Math.sin(t * 2.4) + 1) * 7);
      p(printer.x + 4 + k, printer.y + 9, '#ffd8a8');
      if (Math.floor(t * 1.5) % 2) p(camera.x + 12, camera.y + 1, '#ff8787');
    },
  };
}

// ---------- the sign on the Craft House in the village ----------

/**
 * The Craft House's sign, painted on its house in the village painter (inside the painter's
 * house marks, so winter snow and the night treat it as part of the house): a small wooden
 * board on a bracket with a paintbrush and a pair of scissors crossed on it. h: the house
 * record (villagemaps.js, craft: true); h.signAt [dx, dy]: the board's top middle from the
 * house's corner (above the door when not given).
 */
export function craftSign(px, h) {
  const [dx, dy] = h.signAt || [Math.round(h.w / 2), h.h - 40];
  const X = Math.round(h.x + dx - 9); const Y = Math.round(h.y + dy);
  const b = sprite(17, 14, (bb) => {
    // the bracket and its two little chains
    bb.rect(2, 0, 13, 1, STEEL[1]); bb.set(4, 1, STEEL[3]); bb.set(12, 1, STEEL[3]);
    // the board
    bb.rect(0, 2, 17, 12, OAK[3]); bb.rect(0, 2, 17, 1, OAK[5]); bb.rect(0, 13, 17, 1, OAK[1]); bb.rect(16, 2, 1, 12, OAK[2]);
    bb.rect(1, 3, 15, 10, PAPER[2]);
    // the brush: from bottom left to top right, a wooden handle and a red tip
    for (let i = 0; i < 9; i += 1) bb.set(3 + i, 11 - i, i < 5 ? OAK[2] : i < 6 ? STEEL[4] : '#e8503a');
    bb.set(12, 3, '#e8503a'); bb.set(11, 4, '#c83a2a');
    // the scissors: from bottom right to top left, two blue rings and steel blades
    for (let i = 0; i < 7; i += 1) bb.set(12 - i, 9 - i, STEEL[3]);
    bb.set(5, 3, STEEL[4]); bb.set(6, 4, STEEL[2]);
    for (const [x, y] of [[12, 10], [13, 9], [13, 11], [14, 10]]) bb.set(x, y, '#3c8ce0');
    for (const [x, y] of [[10, 11], [11, 12], [9, 12], [10, 13]]) if (y < 13) bb.set(x, y, '#3c8ce0');
  }, { ground: false, pad: 1 });
  b.blit(px, X, Y);
}
