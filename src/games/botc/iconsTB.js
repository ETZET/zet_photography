// 暗流涌动的角色图标：24×24 像素，自己画的（不是官方图）。用几个小工具在格子上画，颜色字母见 icons.jsx 的 KEY。
const draw = fn => {
  const g = Array.from({ length: 24 }, () => Array(24).fill('.'));
  const p = (x, y, c) => { if (x >= 0 && y >= 0 && x < 24 && y < 24) g[y][x] = c; };
  const box = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p(i, j, c); };
  const oval = (cx, cy, rx, ry, c) => { for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) p(x, y, c); };
  const line = (x0, y0, x1, y1, c, t = 1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) box(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c); };
  /** 从 (x,y) 起按字符行贴上去，左右对称的用 mirror。 */
  const rows = (x, y, rs) => rs.forEach((r, j) => Array.from(r).forEach((c, i) => c !== '.' && p(x + i, y + j, c)));
  fn({ p, box, oval, line, rows });
  return g.map(r => r.join(''));
};

export const TB_ART = {
  // 洗衣妇：木盆、泡泡和搓衣布
  washerwoman: draw(({ box, oval, line, p }) => {
    oval(8, 8, 3.4, 3.4, 'b'); oval(15, 6, 2.6, 2.6, 'b'); oval(12, 10, 3, 3, 'W'); p(7, 7, 'W'); p(14, 5, 'W');
    oval(17.5, 10, 3, 2.6, 'W'); oval(6, 11, 3, 2.4, 'W');
    box(3, 12, 18, 2, 't'); box(4, 14, 16, 6, 'T'); box(5, 20, 14, 1, 'K'); box(4, 16, 16, 1, 'G');
    line(9, 14, 9, 19, 'K'); line(14, 14, 14, 19, 'K');
  }),
  // 图书管理员：翻开的书
  librarian: draw(({ box, line }) => {
    box(2, 6, 20, 14, 'd'); box(3, 5, 8, 13, 'I'); box(13, 5, 8, 13, 'I'); box(11, 6, 2, 14, 'B');
    [8, 10, 12, 14].forEach(y => { line(5, y, 9, y, 'n'); line(15, y, 19, y, 'n'); });
    box(17, 3, 2, 6, 'R'); box(3, 18, 8, 1, 's'); box(13, 18, 8, 1, 's');
  }),
  // 调查员：放大镜
  investigator: draw(({ oval, line, p }) => {
    oval(10, 9, 7.5, 7.5, 'G'); oval(10, 9, 5.5, 5.5, 'b'); oval(10, 10, 4, 3.6, 'B');
    line(7, 7, 9, 5, 'W', 2); p(6, 9, 'W'); line(15, 14, 20, 19, 'T', 3); line(15, 14, 17, 16, 'g', 2);
  }),
  // 厨师：厨师帽
  chef: draw(({ box, oval, line }) => {
    oval(7, 9, 4.6, 4.6, 'W'); oval(16, 9, 4.6, 4.6, 'W'); oval(11.5, 7, 5.2, 5, 'W'); box(6, 10, 12, 7, 'W');
    line(9, 11, 9, 15, 'N'); line(12, 11, 12, 15, 'N'); line(15, 11, 15, 15, 'N'); box(6, 17, 12, 3, 'B'); box(6, 17, 12, 1, 'b');
  }),
  // 共情者：心里有一双看着的眼睛
  empath: draw(({ oval, rows, box }) => {
    oval(7, 8.5, 5.5, 5, 'B'); oval(16, 8.5, 5.5, 5, 'B');
    for (let i = 0; i < 10; i++) box(2 + i, 10 + i, 20 - 2 * i, 1, 'B');
    rows(5, 8, ['.WWW......WWW.', 'WWOWW....WWOWW', '.WWW......WWW.']); box(5, 5, 3, 1, 'b'); box(10, 14, 4, 1, 'W');
  }),
  // 占卜师：水晶球
  fortuneteller: draw(({ oval, box, rows }) => {
    oval(11.5, 9.5, 8, 8, 'd'); oval(11.5, 9.5, 6.8, 6.8, 'B'); oval(13, 11, 4, 4, 'b'); rows(7, 4, ['.WW', 'WW.', 'W..']); rows(12, 9, ['..G..', '.GGG.', 'GGWGG', '.GGG.', '..G..'].map(r => r));
    box(6, 17, 12, 2, 'G'); box(4, 19, 16, 2, 'g');
  }),
  // 送葬者：墓碑和铁锹
  undertaker: draw(({ box, oval, line }) => {
    oval(8.5, 8, 5.5, 5, 'N'); box(3, 8, 12, 12, 'N'); box(8, 6, 2, 8, 'n'); box(6, 8, 6, 2, 'n');
    box(1, 19, 22, 2, 'e'); line(18, 3, 18, 14, 't', 2); box(16, 2, 6, 2, 'T'); box(16, 13, 6, 5, 'B'); box(17, 18, 4, 1, 'B'); box(16, 13, 6, 1, 'b');
  }),
  // 僧侣：剃顶的修士
  monk: draw(({ oval, box, rows }) => {
    box(4, 16, 16, 6, 'T'); box(10, 16, 4, 6, 't'); oval(11.5, 10, 7, 7, 'T'); oval(11.5, 11, 5.6, 6, 'S'); oval(11.5, 5.5, 4, 2.2, 'S');
    rows(8, 10, ['OO....OO', '........', '...ss...', '..OOOO..']); box(11, 18, 2, 4, 'G'); box(10, 19, 4, 1, 'G');
  }),
  // 守鸦人：乌鸦
  ravenkeeper: draw(({ oval, box, line, p }) => {
    oval(11, 12.5, 7, 6, 'K'); oval(15, 7, 4.4, 4.2, 'K'); box(19, 6, 4, 2, 'G'); box(19, 8, 2, 1, 'g'); p(16, 6, 'W'); p(17, 6, 'W'); p(17, 7, 'B'); p(16, 7, 'W');
    line(1, 17, 7, 13, 'K', 3); oval(9.5, 12.5, 4.6, 3.4, 'd'); line(6, 13, 12, 13, 'B'); line(7, 15, 11, 15, 'B'); box(9, 18, 1, 3, 'G'); box(13, 18, 1, 3, 'G'); box(5, 21, 13, 1, 'T');
  }),
  // 贞洁者：白百合
  virgin: draw(({ oval, line, box, p }) => {
    line(11, 12, 11, 21, 'e', 2); oval(7, 17, 3.4, 1.8, 'E'); oval(16, 18, 3.4, 1.8, 'E');
    oval(5.5, 8, 3.4, 4.4, 'I'); oval(17.5, 8, 3.4, 4.4, 'I'); oval(11.5, 7, 3.8, 6, 'W'); oval(8.5, 11, 3, 3, 'W'); oval(14.5, 11, 3, 3, 'W');
    box(11, 5, 2, 6, 'b'); p(10, 5, 'G'); p(13, 5, 'G'); p(11, 4, 'G'); p(12, 4, 'G');
  }),
  // 猎手：弩
  slayer: draw(({ line, box }) => {
    line(3, 11, 11, 3, 'B', 2); line(11, 3, 19, 10, 'B', 2); line(3, 13, 19, 12, 'I'); box(10, 5, 3, 16, 'T'); box(11, 5, 1, 16, 't');
    box(11, 1, 1, 12, 'N'); line(9, 3, 11, 1, 'W'); line(11, 1, 13, 3, 'W'); box(9, 16, 5, 2, 'G'); box(9, 20, 5, 2, 'T');
  }),
  // 士兵：盾和剑
  soldier: draw(({ box, line, oval }) => {
    line(19, 2, 5, 16, 'N', 2); line(20, 2, 6, 16, 'W'); line(3, 13, 8, 18, 'G', 2); line(2, 20, 4, 18, 'T', 2);
    box(8, 8, 13, 7, 'B'); oval(14, 14.5, 6.6, 7, 'B'); box(13, 8, 3, 13, 'W'); box(8, 11, 13, 3, 'W'); box(8, 8, 13, 1, 'b');
  }),
  // 镇长：礼帽和奖章
  mayor: draw(({ box, oval, line }) => {
    box(6, 2, 12, 9, 'K'); box(6, 8, 12, 2, 'B'); box(2, 11, 20, 2, 'K'); box(7, 3, 1, 5, 'n');
    line(5, 14, 10, 18, 'B', 2); line(17, 14, 12, 18, 'B', 2); oval(11.5, 18.5, 3.8, 3.6, 'G'); oval(11.5, 18.5, 2, 2, 'I');
  }),
  // 管家：托盘上的铃
  butler: draw(({ oval, box, p }) => {
    box(11, 4, 2, 3, 'G'); oval(11.5, 14, 8, 8, 'N'); box(0, 15, 24, 9, '.'); oval(8, 10, 1.5, 2.4, 'W'); box(2, 15, 20, 2, 'G'); box(4, 17, 16, 1, 'g');
    box(8, 18, 8, 3, 'W'); box(9, 21, 6, 1, 'N'); p(11, 19, 'B'); p(12, 19, 'B');
  }),
  // 酒鬼：歪倒的酒瓶
  drunk: draw(({ line, box, oval, p }) => {
    oval(7.5, 13.5, 6, 5.4, 'e'); box(7, 9, 7, 10, 'e'); box(14, 11, 4, 5, 'e'); box(18, 11, 2, 5, 'T'); line(3, 11, 11, 11, 'E'); box(5, 13, 6, 5, 'I'); box(6, 15, 4, 1, 'B');
    p(21, 16, 'b'); box(20, 18, 3, 2, 'B'); box(16, 20, 7, 1, 'B'); oval(5, 5, 1.6, 1.6, 'b'); oval(10, 3.5, 1.2, 1.2, 'b');
  }),
  // 陌客：荒野里的小屋
  recluse: draw(({ box, line, oval }) => {
    for (let i = 0; i < 8; i++) box(11 - i, 4 + i, 2 + 2 * i, 1, i % 2 ? 'd' : 'B');
    box(5, 12, 14, 8, 'T'); line(5, 14, 18, 14, 'K'); line(5, 17, 18, 17, 'K'); box(10, 14, 4, 6, 'K'); box(15, 14, 3, 2, 'G'); box(16, 3, 2, 5, 'n'); oval(19, 3, 1.8, 1.4, 'N'); box(1, 20, 22, 1, 'e');
  }),
  // 圣徒：光环和翅膀
  saint: draw(({ oval, box, rows }) => {
    oval(11.5, 3, 5, 2, 'G'); oval(11.5, 3, 3, 0.9, '.'); oval(4.5, 13, 3.8, 6, 'W'); oval(18.5, 13, 3.8, 6, 'W'); oval(5.5, 14, 1.4, 4, 'b'); oval(17.5, 14, 1.4, 4, 'b');
    oval(11.5, 9.5, 4, 4, 'S'); box(8, 6, 8, 2, 'G'); rows(9, 9, ['.O..O.', '......', '..OO..']); oval(11.5, 19, 5, 5, 'B'); box(6, 22, 12, 2, '.'); box(11, 15, 2, 6, 'W');
  }),
  // 投毒者：毒药瓶
  poisoner: draw(({ box, oval, rows, p }) => {
    box(9, 2, 6, 2, 'T'); box(10, 4, 4, 5, 'N'); oval(11.5, 14.5, 7.5, 7, 'N'); oval(11.5, 15.5, 6, 5.4, 'e'); box(6, 12, 11, 2, 'E');
    rows(8, 13, ['.WWWWWW.', 'WWWWWWWW', 'WOOWWOOW', 'WWWWWWWW', '.WOWWOW.']); p(9, 10, 'E'); p(14, 8, 'R'); box(9, 7, 6, 1, 'R');
  }),
  // 间谍：礼帽下的眼睛
  spy: draw(({ box, oval, rows }) => {
    box(6, 3, 12, 6, 'K'); box(6, 7, 12, 2, 'R'); box(2, 9, 20, 2, 'K'); oval(11.5, 13, 6, 5, 'S'); box(5, 8, 13, 1, 'R'); box(2, 9, 20, 2, 'K');
    rows(7, 12, ['WWW...WWW', 'WOW...WOW']); box(4, 16, 16, 6, 'n'); box(9, 16, 6, 2, 'K'); box(11, 18, 2, 4, 'R'); box(6, 11, 11, 1, 's');
  }),
  // 红唇女郎：红裙黑发
  scarletwoman: draw(({ box, oval, rows }) => {
    oval(11.5, 9, 7, 7.5, 'r'); box(4, 9, 4, 9, 'r'); box(16, 9, 4, 9, 'r'); oval(11.5, 10.5, 4.8, 5.4, 'S'); box(7, 5, 9, 2, 'r');
    rows(8, 9, ['OO...OO.', 'WO...WO.']); box(10, 13, 4, 2, 'R'); oval(11.5, 21, 7, 4.6, 'R'); box(10, 15, 4, 3, 'S'); oval(17, 5, 2.4, 2.4, 'R'); box(17, 5, 1, 1, 'G');
  }),
  // 男爵：单片眼镜和胡子
  baron: draw(({ box, oval, rows, line }) => {
    oval(11.5, 11, 7.5, 8, 'S'); box(4, 3, 16, 4, 'n'); box(5, 2, 13, 2, 'N'); oval(15, 10, 3, 3, 'G'); oval(15, 10, 1.8, 1.8, 'W'); box(15, 10, 1, 1, 'O'); box(8, 10, 2, 1, 'O'); box(7, 8, 4, 1, 'n');
    line(18, 12, 19, 18, 'G'); rows(4, 14, ['n......nn.......', '.nnnnnnnnnnnnnn.', '..nnnnn..nnnnn..']); box(5, 19, 13, 3, 'R'); box(10, 18, 4, 3, 'W');
  }),
  // 小恶魔：带角的小鬼和叉子
  imp: draw(({ oval, rows, line, box }) => {
    rows(2, 1, ['P..........P', 'PP........PP', 'PPP......PPP', '.PPP....PPP.']); oval(8, 11, 7, 7, 'R'); oval(8, 17, 4, 4.5, 'r'); oval(8, 11, 7, 6.6, 'R');
    rows(3, 9, ['GG.....GG', 'GOG...GOG', '.GG...GG.']); rows(4, 14, ['WRWRWRWRW', '.WKWKWKW.']); line(19, 5, 19, 21, 'g', 2); box(16, 2, 2, 5, 'G'); box(19, 1, 2, 6, 'G'); box(22, 2, 1, 5, 'G'); box(16, 6, 7, 2, 'G');
  }),
};
