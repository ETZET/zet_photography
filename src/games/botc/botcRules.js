// 血染钟楼房间状态。房主 = 说书人（不坐座位），其余 room.players 按顺序就是 1..n 号。所有玩家都用自己的手机。
// room.game = {
//   seats: [{ id, name, role, shown?, dead, ghost, rem: [] }],   // shown: 玩家自己看到的角色（疯子）
//   bluffs, night, phase: 'night'|'day', done: { [stepId]: 'done'|'skip' }, last: { [role]: [上次选的人] }, poReady: { [seatId]: true },
//   log: [{ n, phase, pub, icon, t, v?, sub?, tone? }],          // pub: 玩家也能看；其余只有说书人能看（结局后全部公开）
//   chats: [{ id, ch, from, at, night, kind?, ... }],
//   vote: { nominee, by, yes: [] } | null, noms: { by: [], of: [] }, block: { id|null, votes } | null, executed: bool,
//   align?: 'good'|'evil'（座位上，莽夫换阵营）；goonBy: 今晚第一个选莽夫的人；fakeEvil: { id, mates }（疯子的假密聊）；
//   mm: 主谋的额外一天是第几天；minstrel: 全员醉酒到第几天黄昏；snaps: { [stepId]: 这一步之前的标记 }，重做时用
//   diedToday: [], lastNight: { died: [], back: [] } | null, result: { winner, why } | null, step?: 'end',
// }
// 频道 ch：'dm:<玩家id>' 玩家↔说书人；'evil' 恶魔阵营（爪牙+恶魔+说书人）；'pm:<a>|<b>' 两个玩家私聊。
import { ORDER, ROLE, ROLES, STEP_META, counts, nightSteps, shuffle } from './roles';
import { wakeRoleOf } from './wake';

export const MAX_SEATS = 15;
export const MIN_SEATS = 5;
export const DM = 'dm'; // 说书人在消息里的 from

export const seatPlayers = room => room.players.filter(p => p.id !== room.hostId);

export function checkPicked(n, picked, shift) {
  if (n < MIN_SEATS) return `还差 ${MIN_SEATS - n} 人`;
  if (n > MAX_SEATS) return `最多 ${MAX_SEATS} 名玩家`;
  const want = counts(n, picked, shift);
  const labels = ['镇民', '外来者', '爪牙', '恶魔'];
  const have = ['town', 'out', 'minion', 'demon'].map(t => picked.filter(id => ROLE[id]?.team === t).length);
  const i = want.findIndex((w, k) => w !== have[k]);
  if (i < 0) return '';
  return want[i] > have[i] ? `还差 ${want[i] - have[i]} 个${labels[i]}` : `多了 ${have[i] - want[i]} 个${labels[i]}`;
}

export function startGame(r) {
  const ps = seatPlayers(r);
  const { picked = [], shift = 1 } = r.config || {};
  const err = checkPicked(ps.length, picked, shift);
  if (err) throw new Error(err);
  const roles = shuffle(picked);
  const demon = picked.find(id => ROLE[id].team === 'demon');
  const seats = ps.map((p, i) => {
    const s = { id: p.id, name: p.name, role: roles[i], dead: false, ghost: true, rem: [] };
    if (s.role === 'lunatic') s.shown = demon; // 疯子一开局就要以为自己是恶魔，不能等说书人来改
    return s;
  });
  r.game = {
    seats, bluffs: shuffle(goodNotInPlay(seats)).slice(0, 3),
    night: 1, phase: 'night', done: {}, last: {}, poReady: {}, log: [], chats: [],
    vote: null, noms: { by: [], of: [] }, block: null, executed: false, diedToday: [], lastNight: null, result: null,
  };
  pushNews(r.game, { kind: 'deal' });
  r.phase = 'game';
  return r;
}

// ---------------------------------------------------------------- 查询
// ---------------------------------------------------------------- 公告
// 大家都该看到的时刻（发身份、天黑、天亮、投票结果、处决）：每部手机弹一张卡，点一下表示看到了；
// 说书人看「看到 5/7」，不用一个个问。
export function pushNews(g, n) {
  g.news = { id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, seen: [], ...n };
}
export function seeNews(r, myId, nid) {
  const n = r.game.news;
  if (n && n.id === nid && !n.seen.includes(myId)) n.seen.push(myId);
  return r;
}
/** 还没看到公告的座位。 */
export const unseen = g => (g.news ? g.seats.filter(s => !g.news.seen.includes(s.id)).map(s => s.id) : []);

export const seatOf = (g, id) => g.seats.find(s => s.id === id);
export const noOf = (g, id) => g.seats.findIndex(s => s.id === id) + 1;
/** “5 阿杰” */
export const tagOf = (g, id) => `${noOf(g, id)} ${seatOf(g, id)?.name ?? '?'}`;
export const teamOf = s => ROLE[s.role]?.team;
export const isEvilSeat = s => ['minion', 'demon'].includes(teamOf(s));
/** 现在的阵营。角色阵营用 isEvilSeat（决定能不能进恶魔聊天室），胜负和展示用这个（莽夫会换）。 */
export const isEvil = s => (s.align ? s.align === 'evil' : isEvilSeat(s));
export const isDemon = s => teamOf(s) === 'demon';
export const inPlayOf = g => new Set(g.seats.map(s => s.role));
export const goodNotInPlay = seats => {
  const used = new Set(seats.map(s => s.role));
  return ROLES.filter(x => (x.team === 'town' || x.team === 'out') && x.id !== 'lunatic' && !used.has(x.id)).map(x => x.id); // 疯子当伪装没用
};
/** 有假身份的人（疯子以外）：以为自己是 X 的人，在 X 的位置多一步「假」步骤，照常叫醒但不生效。 */
export const fakeOf = s => (s.shown && s.shown !== s.role && s.role !== 'lunatic' ? s.shown : null);
export const stepsOf = g => {
  const first = g.night === 1;
  const real = nightSteps(first, inPlayOf(g), g.seats.length);
  const order = ORDER[first ? 'first' : 'other'];
  const fakes = g.seats.filter(fakeOf).filter(s => order.includes(fakeOf(s))).map(s => {
    const as = fakeOf(s), r = ROLE[as];
    return { id: `as:${s.id}`, fake: true, as, seat: s.id, name: `${r.name}（假）`, team: r.team,
      text: `${s.name}以为自己是${r.name}。照常叫醒，选什么都不生效；要给信息就给假的。` };
  });
  if (!fakes.length) return real;
  // 按行动顺序插进去：排在他以为的那个角色的位置
  const at = st => order.indexOf(st.fake ? st.as : st.id) + (st.fake ? 0.5 : 0);
  return [...real, ...fakes].sort((a, b) => at(a) - at(b));
};
export const curStep = g => stepsOf(g).find(s => !g.done[s.id]) || null;
/** 标记存成「角色:标记」，显示时只要后半截。 */
export const markText = m => m.slice(m.indexOf(':') + 1);

export const FAKE = '僵怖:假死';
export const fakeDead = s => s.dead && s.rem.includes(FAKE);
export const trulyDead = s => s.dead && !fakeDead(s);

/** 能力是不是失效了：'醉酒' | '中毒' | ''。 */
export function offOf(g, s) {
  if (s.role !== 'minstrel' && g.seats.some(x => x.rem.includes('吟游诗人:全员醉酒'))) return '醉酒';
  if (s.rem.some(m => markText(m).startsWith('中毒'))) return '中毒';
  return s.rem.some(m => markText(m).startsWith('醉酒')) ? '醉酒' : '';
}
const works = (g, s) => !s.dead && !offOf(g, s);

/** 茶艺师两边最近的活人都是善良的，他们就不会死。 */
export function teaSafe(g, id) {
  const n = g.seats.length;
  return g.seats.some((t, i) => {
    if (t.role !== 'tealady' || !works(g, t)) return false;
    const near = d => { for (let k = 1; k < n; k++) { const s = g.seats[(i + d * k + n * k) % n]; if (!s.dead) return s; } return null; };
    const a = near(1), b = near(-1);
    return !!a && !!b && !isEvil(a) && !isEvil(b) && (a.id === id || b.id === id);
  });
}

/** 这个人为什么可能不会死。sure = 规则上一定不死；false = 说书人决定。 */
export function whyLives(g, id, exec = false) {
  const s = seatOf(g, id), out = [];
  const add = (why, sure = true) => out.push({ why, sure });
  if (s.role === 'sailor' && !offOf(g, s)) add('水手不会死亡');
  if (s.role === 'fool' && !offOf(g, s) && !hasMark(s, '能力已用')) add('弄臣第一次不会死');
  if (teaSafe(g, id) || hasMark(s, '不会死亡')) add('茶艺师保护着他');
  if (!exec && hasMark(s, '保护')) add('今晚有保护');
  if (exec && hasMark(s, '免于处决')) add('魔鬼代言人让他免于处决');
  if (exec && !isEvil(s) && g.seats.some(x => x.role === 'pacifist' && works(g, x))) add('和平主义者在场，由你决定', false);
  return out;
}

export const aliveCount = g => g.seats.filter(s => !s.dead).length;
/** 处决门槛：存活人数一半（向上取整）。 */
export const threshold = g => Math.ceil(aliveCount(g) / 2);
/** 这次投票要几票才能上台：过半，并且比台上的人多。 */
export const votesNeeded = g => Math.max(threshold(g), (g.block?.votes || 0) + 1);
/** 能投票：活人，或还有最后一票的死人。 */
export const canVote = s => !s.dead || s.ghost;
/** 这次投票还没表态的人（活人，或还有鬼魂票的死人）。 */
export const undecided = g => (g.vote ? g.seats.filter(s => canVote(s) && !(g.vote.said || []).includes(s.id) && !g.vote.yes.includes(s.id)).map(s => s.id) : []);

/** 今天这个人能不能提名（返回原因，空 = 可以）。 */
export function nominateError(g, by, nominee) {
  const me = seatOf(g, by);
  if (!me) return '你不在座位上';
  if (g.result) return '这局已经结束了';
  if (g.phase !== 'day') return '白天才能提名';
  if (g.executed) return '今天已经处决过了';
  if (g.vote) return '正在投票';
  if (me.dead) return '死人不能提名';
  if (g.noms.by.includes(by)) return '今天已经提名过了';
  if (nominee && g.noms.of.includes(nominee)) return '他今天已经被提名过了';
  return '';
}

/** 提示说书人可以结束这局了。 */
export function endHint(g) {
  if (g.result) return null;
  const demons = g.seats.filter(isDemon);
  if (g.mm) { // 主谋：恶魔被处决后再玩一个白天
    if (g.night < g.mm || (g.night === g.mm && g.phase === 'night')) return { hold: true, why: '恶魔死了，但主谋还活着。别说出来，再玩一个白天' };
    if (g.executedId) return isEvil(seatOf(g, g.executedId)) ? { winner: 'good', why: '主谋的最后一天，处决了邪恶玩家' } : { winner: 'evil', why: '主谋的最后一天，处决了善良玩家' };
    if (g.phase === 'day') return { hold: true, why: '主谋的最后一天：谁被处决，谁的阵营输；没人被处决，善良赢' };
    return { winner: 'good', why: '主谋的最后一天，没有人被处决' };
  }
  if (demons.length && demons.every(trulyDead)) return { winner: 'good', why: '恶魔死了' };
  if (g.seats.filter(s => !trulyDead(s)).length <= 2) return { winner: 'evil', why: '只剩两人活着' };
  return null;
}

// ---------------------------------------------------------------- 频道和消息
export const pmKey = (a, b) => `pm:${[a, b].sort().join('|')}`;

/** 我能看到的频道（说书人看不到玩家之间的私聊）。 */
export function canSee(room, myId, ch) {
  const isDm = room.hostId === myId;
  if (ch.startsWith('dm:')) return isDm || ch === `dm:${myId}`;
  if (ch === 'evil') return isDm || (!!room.game.evilOpen && !!seatOf(room.game, myId) && isEvilSeat(seatOf(room.game, myId)));
  if (ch.startsWith('fake:')) return room.game.fakeEvil?.id === ch.slice(5) && (isDm || ch === `fake:${myId}`);
  if (ch.startsWith('pm:')) return !isDm && ch.slice(3).split('|').includes(myId);
  return false;
}

const rid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function push(g, msg) {
  g.chats.push({ id: rid(), at: Date.now(), night: g.night, phase: g.phase, ...msg });
  if (g.chats.length > 400) g.chats.splice(0, g.chats.length - 400);
}

export function send(r, myId, msg) {
  const g = r.game;
  if (!canSee(r, myId, msg.ch)) throw new Error('不能在这个频道说话');
  if (msg.ch.startsWith('pm:') && !seatOf(g, myId)) throw new Error('你不在座位上');
  push(g, { ...msg, from: r.hostId === myId ? DM : myId });
  return r;
}

/** 说书人给一个玩家看信息。lines: [{ label?, seats?, roles?, text? }]；夜里会在他手机上弹出来。 */
export function show(g, seatId, lines) {
  push(g, { from: DM, ch: `dm:${seatId}`, kind: 'info', lines, ack: false });
}
export function ackInfo(r, myId, id) {
  const m = r.game.chats.find(x => x.id === id);
  if (m && m.ch === `dm:${myId}`) m.ack = true;
  return r;
}

const asks = m => ['pick', 'wake'].includes(m.kind);
const closed = m => m.answered || m.expired;
/** 这个玩家手机上现在要弹出来的东西：没回答的选择，或夜里没看过的信息。 */
export function popupFor(g, myId) {
  const ch = `dm:${myId}`;
  return g.chats.find(m => m.ch === ch && ((asks(m) && !closed(m)) || (m.kind === 'info' && !m.ack))) || null;
}

const expireAsks = (g, seatId) => g.chats.forEach(m => { if (m.ch === `dm:${seatId}` && asks(m) && !closed(m)) m.expired = true; });

/** 说书人叫醒一个座位：发一张按角色定制的选择卡。role 是他手机上的角色，step 是说书人那边的步骤。 */
export function wake(r, seatId, role, step = role) {
  const g = r.game;
  if (g.phase === 'night') snap(g, step);
  expireAsks(g, seatId);
  const kind = role === 'po' && g.poReady[seatId] ? 'po3' : role;
  const ban = ['exorcist', 'devilsadvocate'].includes(role) ? g.last[role] || [] : [];
  push(g, { from: DM, ch: `dm:${seatId}`, kind: 'wake', role: kind, step, ban });
  return r;
}
export function askSeats(r, seatId, count) {
  expireAsks(r.game, seatId);
  push(r.game, { from: DM, ch: `dm:${seatId}`, kind: 'pick', count });
  return r;
}

/** 这一步最近一次叫醒（月之子是白天死的时候选，夜里才结算）。 */
export function wakeOf(g, step) {
  const from = step.id === 'moonchild' ? g.night - 1 : g.night;
  return g.chats.filter(m => m.kind === 'wake' && m.step === step.id && !m.expired && m.night >= from
    && (step.id === 'moonchild' || m.phase === 'night')).pop() || null;
}

/** 玩家回应「请选择」/ 叫醒卡。 */
export function answerPick(r, myId, reqId, seats, extra = {}) {
  const g = r.game;
  const req = g.chats.find(m => m.id === reqId);
  if (!req || !asks(req) || closed(req)) return r;
  if (req.ch !== `dm:${myId}`) throw new Error('这不是给你的');
  req.answered = true;
  req.answer = { seats, roles: extra.roles || [], skip: extra.skip || '' };
  if (req.kind === 'wake') {
    const role = req.role.replace(/3$/, '');
    g.last[role] = seats;
    if (role === 'po') g.poReady[myId] = !!extra.skip;
    if (g.phase === 'night') {
      const what = extra.skip || [seats.map(id => tagOf(g, id)).join('、'), (extra.roles || []).map(id => ROLE[id].name).join('、')].filter(Boolean).join('，猜');
      const holder = seatOf(g, myId);
      addLog(g, { icon: `r:${holder.role}`, t: `${ROLE[holder.role].name} ${extra.skip ? '' : '选了 '}${what}` });
    }
    if (role === 'moonchild') req.answer.good = seats[0] ? !isEvil(seatOf(g, seats[0])) : null; // 按选的那一刻的阵营算（莽夫晚上可能换阵营）
    if (g.phase === 'night' && req.step !== 'lunatic' && role !== 'moonchild' && !String(req.step).startsWith('as:')) goonHit(g, myId, seats); // 假身份、月之子都不算用能力选中莽夫
    if (role === 'moonchild' && seats[0]) addLog(g, { pub: true, icon: 'g:point', t: `${tagOf(g, myId)} 公开选了 ${tagOf(g, seats[0])}` });
  }
  return send(r, myId, { ch: req.ch, kind: 'answer', req: req.kind, seats, ...extra });
}

/** 莽夫：今晚第一个用能力选他的人醉酒，莽夫变成那个人的阵营。 */
function goonHit(g, by, seats) {
  const goon = g.seats.find(s => s.role === 'goon' && seats.includes(s.id));
  if (!goon || goon.id === by || g.goonBy || !works(g, goon) || fakeOf(goon)) return; // 以为自己是别的角色的莽夫没有能力
  const who = seatOf(g, by), was = isEvil(goon);
  g.goonBy = by;
  goon.align = isEvil(who) ? 'evil' : 'good';
  mark(g, by, '莽夫:醉酒');
  if (was !== isEvil(goon)) show(g, goon.id, [{ label: '你换阵营了，现在是', text: isEvil(goon) ? '邪恶' : '善良' }]);
  addLog(g, { icon: 'r:goon', t: `${tagOf(g, by)} 选了莽夫，醉酒`, sub: `莽夫现在是${isEvil(goon) ? '邪恶' : '善良'}阵营` });
}

// ---------------------------------------------------------------- 重做夜晚步骤
/** 记下这一步之前的标记和阵营。 */
export function snap(g, stepId) {
  g.snaps ??= {};
  g.snaps[stepId] ??= { rem: Object.fromEntries(g.seats.map(s => [s.id, [...s.rem]])), align: Object.fromEntries(g.seats.filter(s => s.align).map(s => [s.id, s.align])), last: { ...g.last }, poReady: { ...g.poReady }, goonBy: g.goonBy || null };
}
/** 回到这一步：它和后面步骤放的标记都撤掉，重新来。玩家已经看过的信息收不回来。 */
export function redoStep(r, stepId) {
  const g = r.game, ids = stepsOf(g).map(s => s.id), from = ids.indexOf(stepId);
  if (g.phase !== 'night' || from < 0) return r;
  const later = ids.slice(from), at = later.map(id => g.snaps?.[id]).find(Boolean);
  if (at) {
    const wasEvil = Object.fromEntries(g.seats.map(s => [s.id, isEvil(s)]));
    g.seats.forEach(s => { s.rem = [...(at.rem[s.id] || [])]; if (at.align[s.id]) s.align = at.align[s.id]; else delete s.align; });
    // 莽夫的阵营被重做改回去了：之前那张「你换阵营了」不算数，再告诉他一次
    g.seats.filter(s => s.role === 'goon' && wasEvil[s.id] !== isEvil(s)).forEach(s => show(g, s.id, [{ label: '更正：你现在是', text: isEvil(s) ? '邪恶阵营' : '善良阵营' }]));
    g.last = { ...at.last }; g.poReady = { ...at.poReady }; g.goonBy = at.goonBy;
  }
  g.chats.forEach(m => { if (m.kind === 'wake' && m.night === g.night && m.phase === 'night' && later.includes(m.step)) m.expired = true; });
  later.forEach(id => { delete g.done[id]; if (g.snaps) delete g.snaps[id]; });
  addLog(g, { icon: 'g:swap', t: `从「${(STEP_META[stepId] || ROLE[stepId]).name}」重做，前面的记录作废` });
  return r;
}

// ---------------------------------------------------------------- 记录和标记
export function addLog(g, line) { g.log.unshift({ n: g.night, phase: g.phase, pub: false, ...line }); }

export function mark(g, id, m) { const s = seatOf(g, id); if (s && !s.rem.includes(m)) s.rem.push(m); }
export function unmarkAll(g, m) { g.seats.forEach(s => { s.rem = s.rem.filter(x => x !== m); }); }
export const hasMark = (s, text) => s.rem.some(m => markText(m) === text);

// 天亮拿掉的标记 / 入夜拿掉的标记
const DAWN_OFF = new Set(['死亡', '复活', '攻击 1', '攻击 2', '攻击 3', '今天外来者死亡', '今天无人死亡', '3 次攻击', '旅店老板:保护']);
const DUSK_OFF = new Set(['旅店老板:醉酒', '水手:醉酒', '莽夫:醉酒', '魔鬼代言人:免于处决']);
const COURTIER = { '侍臣:醉酒 3': '侍臣:醉酒 2', '侍臣:醉酒 2': '侍臣:醉酒 1', '侍臣:醉酒 1': null };

// ---------------------------------------------------------------- 昼夜
/** 天亮：按说书人确认的名单公布死亡和复活。 */
export function dawn(r, died, back = []) {
  const g = r.game;
  if (g.phase !== 'night') return r;
  g.chats.forEach(m => { if (asks(m) && !closed(m)) m.expired = true; });
  g.phase = 'day';
  g.done = {}; g.vote = null; g.block = null; g.executed = false; g.noms = { by: [], of: [] }; g.diedToday = []; g.executedId = null; g.snaps = {};
  g.seats.forEach(s => { s.rem = s.rem.filter(m => !DAWN_OFF.has(m) && !DAWN_OFF.has(markText(m))); });
  g.lastNight = { died, back };
  died.forEach(id => setDead(r, id, true));
  back.forEach(id => setDead(r, id, false));
  g.diedToday = []; // 夜里死的不算「今天白天」
  const text = [died.length && `昨晚死亡：${died.map(id => tagOf(g, id)).join('、')}`, back.length && `复活：${back.map(id => tagOf(g, id)).join('、')}`].filter(Boolean).join('；');
  addLog(g, { pub: true, icon: died.length ? 'g:skull' : 'g:sun', t: text || '昨晚没有人死亡' });
  pushNews(g, { kind: 'dawn', night: g.night, died, back });
  return r;
}

export function dusk(r) {
  const g = r.game;
  if (g.phase !== 'day') return r;
  if (!g.executed) addLog(g, { pub: true, icon: 'g:heart', t: '没有人被处决' });
  g.chats.forEach(m => { if (asks(m) && !closed(m) && m.role !== 'moonchild') m.expired = true; });
  if (g.minstrel && g.night >= g.minstrel) { unmarkAll(g, '吟游诗人:全员醉酒'); g.minstrel = null; }
  g.phase = 'night'; g.night += 1; g.goonBy = null; g.snaps = {};
  g.done = {}; g.vote = null; g.block = null; g.lastNight = null;
  pushNews(g, { kind: 'dusk', night: g.night });
  g.seats.forEach(s => {
    s.rem = s.rem.filter(m => !DUSK_OFF.has(m)).map(m => (m in COURTIER ? COURTIER[m] : m)).filter(Boolean);
  });
  return r;
}

/** 立刻改变生死，所有人都看得到。夜里请用标记，天亮再公布。 */
export function setDead(r, id, dead) {
  const g = r.game;
  const s = seatOf(g, id);
  if (!s) return r;
  if (s.dead === dead) { if (dead) s.rem = s.rem.filter(m => m !== FAKE); return r; } // 假死的僵怖再死一次才是真的
  if (dead && s.role === 'zombuul' && !offOf(g, s)) s.rem.push(FAKE);
  if (!dead) s.rem = s.rem.filter(m => m !== FAKE);
  s.dead = dead;
  s.ghost = true;
  if (dead) {
    if (g.phase === 'day') g.diedToday.push(id);
    if (wakeRoleOf(s) === 'moonchild') wake(r, id, 'moonchild'); // 按他以为的角色：真月之子有假身份时不弹（会暴露），以为自己是月之子的才弹
  }
  return r;
}

// ---------------------------------------------------------------- 提名和投票
/** 提名后直接开始投票；说书人可以取消。 */
export function nominate(r, by, nominee) {
  const g = r.game;
  const err = nominateError(g, by, nominee);
  if (err) throw new Error(err);
  if (!seatOf(g, nominee)) throw new Error('没有这个座位');
  g.noms.by.push(by); g.noms.of.push(nominee);
  g.vote = { by, nominee, yes: [], said: [] };
  return r;
}

/** of：我是在投谁。网络慢的时候，避免把手举到下一个人的投票里。 */
export function raiseHand(r, id, up, of) {
  const g = r.game;
  const s = seatOf(g, id);
  if (!g.vote || (of && g.vote.nominee !== of)) throw new Error('这次投票已经结束了');
  if (!s || !canVote(s)) throw new Error('你没有票了');
  g.vote.yes = g.vote.yes.filter(x => x !== id);
  if (up) g.vote.yes.push(id);
  g.vote.said = [...new Set([...(g.vote.said || []), id])]; // 举手或「不举」都算表过态
  return r;
}

/** 取消这次提名：两个人今天的提名机会都还回去。 */
export function cancelVote(r) {
  const g = r.game;
  if (!g.vote) return r;
  const { by, nominee } = g.vote;
  g.noms.by = g.noms.by.filter(x => x !== by);
  g.noms.of = g.noms.of.filter(x => x !== nominee);
  g.vote = null;
  return r;
}

export function closeVote(r) {
  const g = r.game;
  const v = g.vote;
  if (!v) return r;
  const n = v.yes.length, floor = threshold(g), top = g.block?.votes || 0;
  let out = '不够', tone = '';
  if (n >= floor && n > top) { g.block = { id: v.nominee, votes: n }; out = '上台'; tone = 'gold'; }
  else if (n >= floor && n === top) { g.block = { id: null, votes: n }; out = '平票，台上没人'; }
  g.seats.forEach(s => { if (s.dead && v.yes.includes(s.id)) s.ghost = false; });
  const hands = g.seats.filter(s => v.yes.includes(s.id)).map(s => noOf(g, s.id));
  addLog(g, { pub: true, icon: 'g:scale', t: `${tagOf(g, v.by)} 提名 ${tagOf(g, v.nominee)}`, v: `${n} 票，${out}`, tone, sub: hands.length ? `举手：${hands.join('、')} 号` : '没有人举手' });
  pushNews(g, { kind: 'vote', by: v.by, nominee: v.nominee, n, need: Math.max(floor, top + 1), out, hands: v.yes });
  g.vote = null;
  return r;
}

/** 处决台上的人。dies = false：处决了但没有死（魔鬼代言人、弄臣、和平主义者…）。 */
export function execute(r, dies) {
  const g = r.game;
  if (g.phase !== 'day' || g.executed || g.vote || !g.block?.id) return r;
  const id = g.block.id;
  const s = seatOf(g, id), already = s.dead, minstrel = g.seats.some(x => x.role === 'minstrel' && x.id !== id && works(g, x));
  const mastermind = g.seats.some(x => x.role === 'mastermind' && x.id !== id && works(g, x));
  g.executed = true;
  g.executedId = id;
  if (dies) {
    const before = trulyDead(s);
    setDead(r, id, true);
    if (!before && trulyDead(s)) {
      if (isDemon(s) && mastermind && !g.mm) g.mm = g.night + 1;
      if (teamOf(s) === 'minion' && minstrel) { mark(g, g.seats.find(x => x.role === 'minstrel').id, '吟游诗人:全员醉酒'); g.minstrel = g.night + 1; }
    }
  } else if (s.role === 'fool' && !offOf(g, s) && !already) mark(g, id, '弄臣:能力已用');
  addLog(g, { pub: true, icon: 'g:skull', t: `${tagOf(g, id)} 被处决`, v: already ? '' : dies ? '死亡' : '没有死' });
  pushNews(g, { kind: 'exec', id, died: !already && !!dies, already });
  return r;
}

export function finish(r, winner, why) {
  const g = r.game;
  g.vote = null;
  g.chats.forEach(m => { if (asks(m) && !closed(m)) m.expired = true; });
  g.result = { winner, why };
  g.news = null; // 结果页自己会弹
  g.step = 'end';
  addLog(g, { pub: true, icon: winner === 'good' ? 'g:heart' : 'g:evil', t: winner === 'good' ? '善良获胜' : '邪恶获胜', v: why });
  return r;
}
