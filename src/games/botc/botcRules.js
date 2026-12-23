// 血染钟楼房间状态。房主 = 说书人（不坐座位），其余 room.players 按顺序就是 1..n 号。
// room.game = {
//   seats: [{ id, name, role, shown?, dead, ghost, rem: [] }],   // shown: 玩家自己看到的角色（疯子）
//   bluffs, night, phase: 'night'|'day', done: {}, log: [],
//   chats: [{ id, ch, from, at, text?, kind?, roles?, seats?, count?, answered? }],
//   vote: { nominee, by, yes: [] } | null,
// }
// 频道 ch：'dm:<玩家id>' 玩家↔说书人；'evil' 恶魔阵营（爪牙+恶魔+说书人）；'pm:<a>|<b>' 两个玩家私聊。
import { ROLE, ROLES, counts, shuffle } from './roles';

export const MAX_SEATS = 15;
export const MIN_SEATS = 5;
export const DM = 'dm'; // 说书人在消息里的 from

export const seatPlayers = room => room.players.filter(p => p.id !== room.hostId);

export function checkPicked(n, picked, shift) {
  if (n < MIN_SEATS) return `至少 ${MIN_SEATS} 名玩家（现在 ${n}）`;
  if (n > MAX_SEATS) return `最多 ${MAX_SEATS} 名玩家`;
  const want = counts(n, picked, shift);
  const have = ['town', 'out', 'minion', 'demon'].map(t => picked.filter(id => ROLE[id]?.team === t).length);
  return want.every((w, i) => w === have[i]) ? '' : '角色数量和人数对不上';
}

export function startGame(r) {
  const ps = seatPlayers(r);
  const { picked = [], shift = 1 } = r.config || {};
  const err = checkPicked(ps.length, picked, shift);
  if (err) throw new Error(err);
  const roles = shuffle(picked);
  const good = ROLES.filter(x => (x.team === 'town' || x.team === 'out') && !picked.includes(x.id)).map(x => x.id);
  r.game = {
    seats: ps.map((p, i) => ({ id: p.id, name: p.name, role: roles[i], dead: false, ghost: true, rem: [] })),
    bluffs: shuffle(good).slice(0, 3),
    night: 1, phase: 'night', done: {}, log: [], chats: [], vote: null,
  };
  r.phase = 'game';
  return r;
}

export const seatOf = (g, id) => g.seats.find(s => s.id === id);
export const isEvilSeat = s => ['minion', 'demon'].includes(ROLE[s.role]?.team);

export const pmKey = (a, b) => `pm:${[a, b].sort().join('|')}`;

/** 我能看到的频道（说书人看不到玩家之间的私聊）。 */
export function canSee(room, myId, ch) {
  const isDm = room.hostId === myId;
  if (ch.startsWith('dm:')) return isDm || ch === `dm:${myId}`;
  if (ch === 'evil') return isDm || (!!room.game.evilOpen && !!seatOf(room.game, myId) && isEvilSeat(seatOf(room.game, myId)));
  if (ch.startsWith('pm:')) return !isDm && ch.slice(3).split('|').includes(myId);
  return false;
}

export function send(r, myId, msg) {
  const g = r.game;
  if (!canSee(r, myId, msg.ch)) throw new Error('不能在这个频道说话');
  if (msg.ch.startsWith('pm:') && !seatOf(g, myId)) throw new Error('你不在座位上');
  const from = r.hostId === myId ? DM : myId;
  g.chats.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), from, ...msg });
  if (g.chats.length > 400) g.chats.splice(0, g.chats.length - 400);
  return r;
}

/** 回应说书人的「请选择」卡。 */
export function answerPick(r, myId, reqId, seats, extra = {}) {
  const g = r.game;
  const req = g.chats.find(m => m.id === reqId);
  if (!req || !['pick', 'wake'].includes(req.kind) || req.answered || req.expired) return r;
  if (req.ch !== `dm:${myId}`) throw new Error('这不是给你的');
  req.answered = true;
  return send(r, myId, { ch: req.ch, kind: 'answer', seats, ...extra });
}

export function logLine(g, msg) {
  g.log.unshift(`${g.phase === 'night' ? `第${g.night}夜` : `第${g.night}天`} · ${msg}`);
}

export function advance(g) {
  if (g.phase === 'night') { g.phase = 'day'; }
  else { g.phase = 'night'; g.night += 1; }
  g.done = {};
  g.vote = null;
  logLine(g, g.phase === 'night' ? '入夜' : '天亮');
}

/** 处决门槛：存活人数一半（向上取整）。 */
export const threshold = g => Math.ceil(g.seats.filter(s => !s.dead).length / 2);
/** 能投票：活人，或还有鬼魂票的死人。 */
export const canVote = s => !s.dead || s.ghost;

/** 说书人叫醒一个座位：发一张按角色定制的选择卡。 */
export function wake(r, seatId, role) {
  const g = r.game;
  g.chats.forEach(m => { if (m.ch === `dm:${seatId}` && ['pick', 'wake'].includes(m.kind) && !m.answered) m.expired = true; });
  g.chats.push({ id: `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: Date.now(), from: DM, ch: `dm:${seatId}`, kind: 'wake', role });
  return r;
}
