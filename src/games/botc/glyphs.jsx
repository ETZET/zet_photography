// 9×9 像素小图标，界面里代替 emoji。<G n="moon" /> 默认 2 倍（18px）。
import PixelSprite from '../pixel/PixelSprite';

const C = { '#': null, o: '#170f22', w: '#f6ecd2', g: '#f5c542', r: '#e04848', b: '#4f7df0', d: '#a99ccc', k: '#6d6194', n: '#56b04c' };

const RAW = {
  moon: ['...ggg...', '..gg.....', '.gg......', '.gg......', '.gg......', '.gg......', '..gg...g.', '...ggggg.', '.........'],
  sun: ['....g....', '.g..g..g.', '..ggggg..', '..ggggg..', 'gggggggg.', '..ggggg..', '..ggggg..', '.g..g..g.', '....g....'],
  heart: ['.........', '.rr...rr.', 'rrrr.rrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'],
  hand: ['...w.w...', '.w.w.w.w.', '.w.w.w.w.', '.w.w.w.w.', '.wwwwwww.', '.wwwwwww.', '..wwwww..', '..wwwww..', '...www...'],
  scale: ['....g....', 'ggggggggg', 'g...g...g', 'g...g...g', 'gg..g..gg', 'gg..g..gg', '....g....', '....g....', '..ggggg..'],
  skull: ['..wwwww..', '.wwwwwww.', 'wwwwwwwww', 'w..www..w', 'w..www..w', 'wwww.wwww', '.wwwwwww.', '..w.w.w..', '.........'],
  ghost: ['..ddddd..', '.ddddddd.', 'ddddddddd', 'dd.ddd.dd', 'ddddddddd', 'ddddddddd', 'ddddddddd', 'd.dd.dd.d', '.........'],
  chat: ['.wwwwwww.', 'wwwwwwwww', 'wo.o.o.ow', 'wwwwwwwww', 'wwwwwwwww', '.wwwwwww.', '..ww.....', '.w.......', '.........'],
  eye: ['.........', '..wwwww..', '.ww...ww.', 'ww.bbb.ww', 'w..bob..w', 'ww.bbb.ww', '.ww...ww.', '..wwwww..', '.........'],
  check: ['.........', '........n', '.......nn', '......nn.', 'n....nn..', 'nn..nn...', '.nnnn....', '..nn.....', '.........'],
  cross: ['.........', '.w.....w.', '..w...w..', '...w.w...', '....w....', '...w.w...', '..w...w..', '.w.....w.', '.........'],
  dice: ['wwwwwwwww', 'wo.....ow', 'w.......w', 'w...o...w', 'w.......w', 'w.......w', 'wo.....ow', 'wwwwwwwww', '.........'],
  link: ['.........', '..www....', '.w...w...', '.w..ww...', '..www.www', '...ww..w.', '...w...w.', '....www..', '.........'],
  book: ['.........', 'ggggggggg', 'gwwwgwwwg', 'gwwwgwwwg', 'gwwwgwwwg', 'gwwwgwwwg', 'gwwwgwwwg', 'ggggggggg', '.........'],
  nophone: ['..kkkkk..', '..kwwwk.r', '..kwwwkr.', '..kwwrk..', '..kwrwk..', '..krwwk..', '.rkkkkk..', 'r.kkkkk..', '.........'],
  mask: ['.........', 'ggggggggg', 'ggggggggg', 'g..ggg..g', 'gg.ggg.gg', 'ggggggggg', '.ggg.ggg.', '..g...g..', '.........'],
  evil: ['r.......r', 'rr.....rr', '.rrrrrrr.', 'rrrrrrrrr', 'rr.rrr.rr', 'rrrrrrrrr', 'rr.....rr', '.rrrrrrr.', '.........'],
  seat: ['..kkkkk..', '..kkkkk..', '..kkkkk..', '..kkkkk..', 'kkkkkkkkk', 'kkkkkkkkk', 'k.......k', 'k.......k', '.........'],
  scroll: ['.ggggggg.', 'gwwwwwwwg', '.wkkkkkw.', '.wwwwwww.', '.wkkkkkw.', '.wwwwwww.', '.wkkkkw..', 'gwwwwwwwg', '.ggggggg.'],
  pen: ['.......gg', '......ggg', '.....ggg.', '....ggg..', '...ggg...', '..ggg....', '.wgg.....', '.ww......', '.........'],
  card: ['.ddddddd.', 'dkkkkkkkd', 'dk.k.k.kd', 'dkk.k.kkd', 'dk.k.k.kd', 'dkk.k.kkd', 'dk.k.k.kd', 'dkkkkkkkd', '.ddddddd.'],
  point: ['.........', '..w......', '..w......', '..wwwww..', 'wwwwwwww.', '.wwwwwww.', '.wwwwwww.', '..wwwww..', '.........'],
  back: ['.........', '....w....', '...ww....', '..wwwwww.', '.wwwwwww.', '..wwwwww.', '...ww....', '....w....', '.........'],
  swap: ['.........', '...w.....', '..wwwwww.', '...w.....', '.........', '.....w...', '.wwwwww..', '.....w...', '.........'],
  plus: ['.........', '....w....', '....w....', '....w....', '.wwwwwww.', '....w....', '....w....', '....w....', '.........'],
  phone: ['..kkkkk..', '..kwwwk..', '..kwwwk..', '..kwwwk..', '..kwwwk..', '..kwwwk..', '..kkkkk..', '..kk.kk..', '.........'],
};

const GRIDS = Object.fromEntries(Object.entries(RAW).map(([k, rows]) => [k, rows.map(r => Array.from(r, ch => C[ch] ?? null))]));

export default function G({ n, s = 2, className = '' }) {
  if (!GRIDS[n]) return null;
  return <PixelSprite pixels={GRIDS[n]} scale={s} className={`botc-g ${className}`} />;
}
