// Pixel art for 你说我猜: a head with a phone held to the forehead showing "?",
// and a speech bubble from a teammate. 32×32.
import { registerPortraits } from '../pixel/portraits';

const O = '#170f22';
const SKIN = '#f2c79a';
const SKIN2 = '#d9a476';
const HAIR = '#3a2a4a';
const PHONE = '#5a52a0';
const SCREEN = '#fbf6ea';
const GOLD = '#f0b432';
const RED = '#d63c34';
const BUB = '#8fd3ff';

function grid(w, h) { return Array.from({ length: h }, () => Array(w).fill(null)); }
function rect(g, x0, y0, w, h, c, edge = O) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const e = x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + h - 1;
    g[y][x] = e && edge ? edge : c;
  }
}
function stamp(g, x0, y0, rows, color) {
  rows.forEach((r, y) => Array.from(r).forEach((ch, x) => { if (ch === '#') g[y0 + y][x0 + x] = color; }));
}

const art = (() => {
  const g = grid(32, 32);
  // head
  rect(g, 6, 12, 15, 16, SKIN);
  for (let y = 13; y < 27; y++) g[y][19] = SKIN2;
  rect(g, 6, 10, 15, 5, HAIR);
  stamp(g, 9, 19, ['#..', '...'], O); stamp(g, 16, 19, ['#'], O); // eyes
  stamp(g, 11, 23, ['####'], RED); // mouth (grinning)
  rect(g, 4, 18, 3, 4, SKIN); rect(g, 20, 18, 3, 4, SKIN); // ears
  // phone on the forehead, landscape, screen out
  rect(g, 3, 4, 21, 10, PHONE);
  rect(g, 5, 6, 17, 6, SCREEN, null);
  stamp(g, 11, 6, ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'].slice(0, 6), GOLD);
  // speech bubble
  rect(g, 22, 18, 9, 7, BUB);
  stamp(g, 23, 25, ['##', '#.'], BUB);
  g[25][22] = O; g[26][22] = O;
  stamp(g, 24, 20, ['#.#.#'], O);
  return g;
})();

registerPortraits({ nishuo: art });
