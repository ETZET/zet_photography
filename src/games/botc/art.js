// Pixel art for 血染钟楼: a clock tower under a crescent moon. 32×32.
import { registerPortraits } from '../pixel/portraits';

const O = '#170f22', STONE = '#6d6194', STONE2 = '#4a4170', FACE = '#fbf6ea', RED = '#c8283a', MOON = '#fff2c4', GOLD = '#f5c542';
function grid(w, h) { return Array.from({ length: h }, () => Array(w).fill(null)); }
function rect(g, x0, y0, w, h, c, edge = O) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const e = x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + h - 1;
    g[y][x] = e && edge ? edge : c;
  }
}
const art = (() => {
  const g = grid(32, 32);
  // crescent moon
  rect(g, 22, 2, 7, 7, MOON, null); rect(g, 24, 1, 6, 6, null, null);
  // spire
  for (let i = 0; i < 7; i++) for (let x = 15 - i; x <= 15 + i; x++) g[3 + i][x] = i === 6 || x === 15 - i || x === 15 + i ? O : RED;
  // tower body
  rect(g, 9, 10, 13, 21, STONE);
  for (let y = 11; y < 30; y++) g[y][19] = STONE2, g[y][20] = STONE2;
  // clock face
  rect(g, 11, 12, 9, 9, FACE);
  g[16][15] = O; g[15][15] = O; g[14][15] = O; g[16][16] = O; g[16][17] = O;
  g[13][15] = GOLD; g[19][15] = GOLD; g[16][12] = GOLD; g[16][18] = GOLD;
  // door
  rect(g, 13, 24, 5, 7, STONE2);
  g[27][16] = GOLD;
  return g;
})();

registerPortraits({ botc: art });
