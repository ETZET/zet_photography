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
import { ROLE, STEP_META, counts, nightSteps, rolesOf, scriptOfRole, shuffle } from './roles';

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
  const script = scriptOfRole(demon);
  const seats = ps.map((p, i) => {
    const s = { id: p.id, name: p.name, role: roles[i], dead: false, ghost: true, rem: [] };
    if (s.role === 'lunatic') s.shown = demon; // 疯子一开局就要以为自己是恶魔，不能等说书人来改
    return s;
  });
  // 酒鬼以为自己是一个不在场的镇民
  const drunk = seats.find(s => s.role === 'drunk');
  if (drunk) drunk.shown = shuffle(rolesOf(script).filter(x => x.team === 'town' && !picked.includes(x.id)))[0].id;
  // 占卜师的干扰项：一名善良玩家
  if (picked.includes('fortuneteller')) shuffle(seats.filter(s => !isEvilSeat(s)))[0].rem.push('占卜师:干扰项');
  r.claims = [];
  r.game = {
    id: rid(), script, seats, bluffs: shuffle(goodNotInPlay(seats)).slice(0, 3),
    night: 1, phase: 'night', done: {}, last: {}, poReady: {}, log: [], chats: [],
    vote: null, noms: { by: [], of: [] }, block: null, executed: false, diedToday: [], lastNight: null, result: null,
  };
  r.phase = 'game';
  return r;
}

// ---------------------------------------------------------------- 查询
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
/** 可以拿来伪装的善良角色。酒鬼以为的角色和「酒鬼」本身都不给。 */
export const goodNotInPlay = seats => {
  const used = new Set([...seats.flatMap(s => [s.role, s.shown]), 'drunk']);
  return rolesOf(scriptOfRole(seats[0]?.role)).filter(x => (x.team === 'town' || x.team === 'out') && !used.has(x.id)).map(x => x.id);
};
export const scriptOf = g => g.script || 'bmr';
export const stepsOf = g => {
  const act = new Set(g.seats.flatMap(s => (s.role === 'drunk' ? [s.shown] : [s.role]))); // 酒鬼照他以为的角色叫醒
  if (g.heir) act.add('scarletwoman'); else act.delete('scarletwoman'); // 接班了才需要告诉她
  return nightSteps(g.night === 1, act, g.seats.length, scriptOf(g));
};
export const curStep = g => stepsOf(g).find(s => !g.done[s.id]) || null;
/** 标记存成「角色:标记」，显示时只要后半截。 */
export const markText = m => m.slice(m.indexOf(':') + 1);

export const FAKE = '僵怖:假死';
export const fakeDead = s => s.dead && s.rem.includes(FAKE);
export const trulyDead = s => s.dead && !fakeDead(s);

/** 能力是不是失效了：'醉酒' | '中毒' | ''。 */
export function offOf(g, s) {
  if (s.role === 'drunk') return '醉酒';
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
  if (!exec && s.role === 'soldier' && !offOf(g, s)) add('士兵不会被恶魔杀死');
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

/** 今天这个人能不能提名（返回原因，空 = 可以）。 */
export function nominateError(g, by, nominee) {
  const me = seatOf(g, by);
  if (!me) return '你不在座位上';
  if (g.result) return '这局已经结束了';
  if (g.phase !== 'day') return '白天才能提名';
  if (g.executed) return '今天已经处决过了';
  if (g.vote) return '正在投票';
  if (g.shot) return '有人开枪了，等说书人宣布结果';
  if (me.dead) return '死人不能提名';
  if (g.noms.by.includes(by)) return '今天已经提名过了';
  if (nominee && g.noms.of.includes(nominee)) return '他今天已经被提名过了';
  return '';
}

const mayorReady = g => aliveCount(g) === 3 && g.seats.some(s => s.role === 'mayor' && !isEvil(s) && works(g, s));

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
  if (g.saint) return { winner: 'evil', why: '圣徒被处决了' };
  if (g.mayorWin) return { winner: 'good', why: '只剩 3 人，没有人被处决，镇长获胜' };
  if (demons.length && demons.every(trulyDead)) return { winner: 'good', why: '恶魔死了' };
  if (g.seats.filter(s => !trulyDead(s)).length <= 2) return { winner: 'evil', why: '只剩两人活着' };
  if (g.phase === 'day' && !g.executed && mayorReady(g)) return { hold: true, why: '只剩 3 人：今天没有人被处决的话，镇长让善良获胜' };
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

export const rid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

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
    if (g.phase === 'night' && req.step !== 'lunatic') goonHit(g, myId, seats);
    if (role === 'moonchild' && g.phase === 'day') addLog(g, { pub: true, icon: 'g:point', t: `${tagOf(g, myId)} 公开选了 ${tagOf(g, seats[0])}` });
  }
  return send(r, myId, { ch: req.ch, kind: 'answer', req: req.kind, seats, ...extra });
}

/** 莽夫：今晚第一个用能力选他的人醉酒，莽夫变成那个人的阵营。 */
function goonHit(g, by, seats) {
  const goon = g.seats.find(s => s.role === 'goon' && seats.includes(s.id));
  if (!goon || goon.id === by || g.goonBy || !works(g, goon)) return;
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
  g.snaps[stepId] ??= { rem: Object.fromEntries(g.seats.map(s => [s.id, [...s.rem]])), align: Object.fromEntries(g.seats.filter(s => s.align).map(s => [s.id, s.align])), last: { ...g.last }, poReady: { ...g.poReady }, goonBy: g.goonBy || null,
    role: Object.fromEntries(g.seats.map(s => [s.id, [s.role, s.shown || null]])), heir: g.heir || null };
}
/** 回到这一步：它和后面步骤放的标记都撤掉，重新来。玩家已经看过的信息收不回来。 */
export function redoStep(r, stepId) {
  const g = r.game, ids = stepsOf(g).map(s => s.id), from = ids.indexOf(stepId);
  if (g.phase !== 'night' || from < 0) return r;
  delete g.dawn;
  const later = ids.slice(from), at = later.map(id => g.snaps?.[id]).find(Boolean);
  if (at) {
    g.seats.forEach(s => { s.rem = [...(at.rem[s.id] || [])]; if (at.align[s.id]) s.align = at.align[s.id]; else delete s.align; });
    g.last = { ...at.last }; g.poReady = { ...at.poReady }; g.goonBy = at.goonBy;
    if (at.role) { g.seats.forEach(s => { const [role, shown] = at.role[s.id] || [s.role, s.shown]; s.role = role; if (shown) s.shown = shown; else delete s.shown; }); g.heir = at.heir; }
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
const DAWN_OFF = new Set(['死亡', '复活', '攻击 1', '攻击 2', '攻击 3', '今天外来者死亡', '今天无人死亡', '3 次攻击', '旅店老板:保护', '僧侣:保护']);
const DUSK_OFF = new Set(['旅店老板:醉酒', '水手:醉酒', '莽夫:醉酒', '魔鬼代言人:免于处决', '投毒者:中毒', '管家:主人']);
const COURTIER = { '侍臣:醉酒 3': '侍臣:醉酒 2', '侍臣:醉酒 2': '侍臣:醉酒 1', '侍臣:醉酒 1': null };

// ---------------------------------------------------------------- 昼夜
// 天亮分三步：说书人核对名单（手机还是黑夜）→ 念出来（手机上「天快亮了」）→ 同步到手机（dawn）。
// g.dawn = { say, fix, died, back }：核对中的名单；fix = 宣布错了，正在更正。
export function draftDawn(r, patch, guess) {
  const g = r.game;
  if (g.phase === 'night') g.dawn = { say: false, fix: false, ...guess, ...g.dawn, ...patch };
  return r;
}
const UNDO_KEYS = ['seats', 'done', 'vote', 'block', 'noms', 'diedToday', 'executed', 'executedId', 'snaps', 'last', 'poReady', 'lastNight', 'heir', 'shot'];
/** 刚宣布完，白天还什么都没发生：可以收回来更正。 */
export const canUndoDawn = g => g.phase === 'day' && !g.result && !!g.undo && !g.vote && !g.executed && !g.noms.by.length && !g.block && g.undo.after === JSON.stringify(g.seats);
export function undoDawn(r) {
  const g = r.game;
  if (!canUndoDawn(g)) throw new Error('白天已经开始了，改不了。可以点座位单独改');
  const { before, died, back } = g.undo;
  UNDO_KEYS.forEach(k => { if (before[k] === undefined) delete g[k]; else g[k] = before[k]; });
  g.phase = 'night';
  g.log = g.log.filter(l => l.dawn !== g.night);
  expireAsksAll(g);
  delete g.undo;
  g.dawn = { say: false, fix: true, died, back };
  return r;
}
const expireAsksAll = g => g.chats.forEach(m => { if (asks(m) && !closed(m)) m.expired = true; });

/** 天亮：按说书人确认的名单公布死亡和复活。 */
export function dawn(r, died, back = []) {
  const g = r.game;
  if (g.phase !== 'night') return r;
  const before = structuredClone(Object.fromEntries(UNDO_KEYS.map(k => [k, g[k]])));
  delete g.dawn;
  g.chats.forEach(m => { if (asks(m) && !closed(m)) m.expired = true; });
  g.phase = 'day';
  g.done = {}; g.vote = null; g.block = null; g.executed = false; g.noms = { by: [], of: [] }; g.diedToday = []; g.executedId = null; g.snaps = {};
  g.seats.forEach(s => { s.rem = s.rem.filter(m => !DAWN_OFF.has(m) && !DAWN_OFF.has(markText(m))); });
  g.lastNight = { died, back };
  died.forEach(id => setDead(r, id, true));
  back.forEach(id => setDead(r, id, false));
  g.diedToday = []; // 夜里死的不算「今天白天」
  const text = [died.length && `昨晚死亡：${died.map(id => tagOf(g, id)).join('、')}`, back.length && `复活：${back.map(id => tagOf(g, id)).join('、')}`].filter(Boolean).join('；');
  addLog(g, { pub: true, dawn: g.night, icon: died.length ? 'g:skull' : 'g:sun', t: text || '昨晚没有人死亡' });
  g.rev = (g.rev || 0) + 1; // 更正后重新宣布，手机要再弹一次
  g.undo = { before, died, back, after: JSON.stringify(g.seats) };
  return r;
}

export function dusk(r) {
  const g = r.game;
  if (g.phase !== 'day') return r;
  if (!g.executed) addLog(g, { pub: true, icon: 'g:heart', t: '没有人被处决' });
  g.chats.forEach(m => { if (asks(m) && !closed(m) && m.role !== 'moonchild') m.expired = true; });
  if (g.minstrel && g.night >= g.minstrel) { unmarkAll(g, '吟游诗人:全员醉酒'); g.minstrel = null; }
  if (!g.executed && mayorReady(g)) g.mayorWin = true;
  delete g.undo; delete g.voteUndo; delete g.shot;
  g.phase = 'night'; g.night += 1; g.goonBy = null; g.snaps = {};
  g.done = {}; g.vote = null; g.block = null; g.lastNight = null;
  g.seats.forEach(s => {
    s.rem = s.rem.filter(m => !DUSK_OFF.has(m)).map(m => (m in COURTIER ? COURTIER[m] : m)).filter(Boolean);
  });
  return r;
}

/** 恶魔（马上要）死了：还有 5 人以上活着的话，红唇女郎接班。返回她的座位。 */
export const heirOf = (g, demon) => (isDemon(demon) && aliveCount(g) >= 5 ? g.seats.find(s => s.role === 'scarletwoman' && s.id !== demon.id && works(g, s)) || null : null);
function takeOver(r, s) {
  const g = r.game;
  if (g.seats.some(x => x.id !== s.id && isDemon(x) && !x.dead)) return; // 小恶魔夜里已经传给别人了
  const h = heirOf(g, s);
  if (!h) return;
  h.role = s.role;
  h.shown = 'scarletwoman'; // 夜里正式告诉她之前，手机上还是红唇女郎
  g.heir = h.id;
  addLog(g, { icon: 'r:scarletwoman', t: `${tagOf(g, h.id)} 接班，变成${ROLE[s.role].name}`, sub: '今晚会告诉她' });
}
/** 告诉红唇女郎她现在是恶魔。 */
export function tellHeir(r) {
  const g = r.game, h = seatOf(g, g.heir);
  if (h) { delete h.shown; show(g, h.id, [{ label: '恶魔死了。你现在是', roles: [h.role] }]); }
  g.heir = null;
}
/** 小恶魔选了自己：他今晚死，这名爪牙变成小恶魔。 */
export function passImp(r, fromId, toId) {
  const g = r.game, to = seatOf(g, toId);
  mark(g, fromId, '小恶魔:死亡');
  if (to.role === 'poisoner') unmarkAll(g, '投毒者:中毒');
  to.role = 'imp';
  delete to.shown;
  show(g, toId, [{ label: '小恶魔把位置传给了你。你现在是', roles: ['imp'] }]);
  addLog(g, { icon: 'r:imp', t: `${tagOf(g, fromId)} 选了自己，${tagOf(g, toId)} 变成小恶魔` });
}

/** 立刻改变生死，所有人都看得到。夜里请用标记，天亮再公布。 */
export function setDead(r, id, dead) {
  const g = r.game;
  const s = seatOf(g, id);
  if (!s) return r;
  if (s.dead === dead) { if (dead) s.rem = s.rem.filter(m => m !== FAKE); return r; } // 假死的僵怖再死一次才是真的
  if (dead && s.role === 'zombuul' && !offOf(g, s)) s.rem.push(FAKE);
  if (!dead) s.rem = s.rem.filter(m => m !== FAKE);
  if (dead) takeOver(r, s);
  s.dead = dead;
  s.ghost = true;
  if (dead) {
    if (g.phase === 'day') g.diedToday.push(id);
    if (s.role === 'moonchild') wake(r, id, 'moonchild');
    if (s.role === 'poisoner') unmarkAll(g, '投毒者:中毒'); // 投毒者死了，毒就没了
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
  delete g.undo;
  g.noms.by.push(by); g.noms.of.push(nominee);
  delete g.voteUndo;
  g.vote = { by, nominee, yes: [] };
  const v = seatOf(g, nominee);
  if (v.role === 'virgin' && !v.dead && !hasMark(v, '能力已用')) {
    const who = seatOf(g, by);
    // 第一次被提名就用掉了，不管有没有生效。hit：说书人那边会提示处决提名人；间谍可以当成镇民
    g.vote.virgin = offOf(g, v) ? 'off' : teamOf(who) === 'town' ? 'hit' : who.role === 'spy' ? 'spy' : 'no';
    mark(g, nominee, '贞洁者:能力已用');
  }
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
  return r;
}

/** 结束投票点早了：还没有别的提名、处决、入夜之前，可以接着投。 */
export const canReopenVote = g => g.phase === 'day' && !g.result && !g.vote && !g.executed && !!g.voteUndo;
export function reopenVote(r) {
  const g = r.game;
  if (!canReopenVote(g)) throw new Error('已经不能接着投了');
  const u = g.voteUndo;
  g.vote = u.vote; g.block = u.block || null;
  g.seats.forEach(s => { if (s.dead && u.spent.includes(s.id)) s.ghost = true; });
  g.log = g.log.filter(l => l.k !== u.k);
  delete g.voteUndo;
  return r;
}

/** 取消这次提名：两个人今天的提名机会都还回去。 */
export function cancelVote(r) {
  const g = r.game;
  if (!g.vote) return r;
  const { by, nominee } = g.vote;
  g.noms.by = g.noms.by.filter(x => x !== by);
  g.noms.of = g.noms.of.filter(x => x !== nominee);
  if (g.vote.virgin) seatOf(g, nominee).rem = seatOf(g, nominee).rem.filter(m => m !== '贞洁者:能力已用');
  g.vote = null;
  return r;
}

export function closeVote(r) {
  const g = r.game;
  const v = g.vote;
  if (!v) return r;
  const n = v.yes.length, floor = threshold(g), top = g.block?.votes || 0;
  let out = '不够', tone = '';
  const before = g.block, k = rid();
  if (n >= floor && n > top) { g.block = { id: v.nominee, votes: n }; out = '上台'; tone = 'gold'; }
  else if (n >= floor && n === top) { g.block = { id: null, votes: n }; out = '平票，台上没人'; }
  const spent = g.seats.filter(s => s.dead && s.ghost && v.yes.includes(s.id)).map(s => s.id);
  g.seats.forEach(s => { if (spent.includes(s.id)) s.ghost = false; });
  const hands = g.seats.filter(s => v.yes.includes(s.id)).map(s => noOf(g, s.id));
  g.voteUndo = { k, vote: v, block: before, spent, n, out };
  addLog(g, { k, pub: true, icon: 'g:scale', t: `${tagOf(g, v.by)} 提名 ${tagOf(g, v.nominee)}`, v: `${n} 票，${out}`, tone, sub: hands.length ? `举手：${hands.join('、')} 号` : '没有人举手' });
  g.vote = null;
  return r;
}

/** 贞洁者生效：提名她的镇民立刻被处决，今天的提名结束。 */
export function virginStrike(r) {
  const g = r.game, v = g.vote;
  if (!v || !['hit', 'spy'].includes(v.virgin)) return r;
  g.vote = null;
  g.block = { id: v.by, votes: 0 };
  addLog(g, { pub: true, icon: 'g:scale', t: `${tagOf(g, v.by)} 提名 ${tagOf(g, v.nominee)}`, v: '提名人被处决' });
  return execute(r, true);
}

// ---------------------------------------------------------------- 猎手
// 谁都可以喊自己是猎手开一枪（不然按钮本身就暴露身份），有没有用由说书人宣布。
export function shootError(g, by) {
  const me = seatOf(g, by);
  if (scriptOf(g) !== 'tb' || !me) return '这局没有猎手';
  if (g.phase !== 'day' || g.result) return '白天才能开枪';
  if (me.dead) return '死人不能开枪';
  if (g.vote) return '正在投票';
  if (g.shot) return '已经有人在开枪';
  if (g.shots?.includes(by)) return '你已经开过枪了';
  return '';
}
export function shoot(r, by, at) {
  const g = r.game, err = shootError(g, by);
  if (err) throw new Error(err);
  if (!seatOf(g, at)) throw new Error('没有这个座位');
  delete g.undo; delete g.voteUndo;
  g.shots = [...(g.shots || []), by];
  g.shot = { by, at };
  return r;
}
/** 这一枪按规则会不会打死人。maybe：说书人可以决定打死（陌客）。 */
export function shotPlan(g) {
  const { by, at } = g.shot, s = seatOf(g, by), t = seatOf(g, at);
  if (s.role !== 'slayer') return { hit: false, why: `他其实是${ROLE[s.role].name}，没有用` };
  if (hasMark(s, '能力已用')) return { hit: false, why: '猎手的能力已经用过了' };
  if (offOf(g, s)) return { hit: false, why: `猎手${offOf(g, s)}了，没有用` };
  if (t.dead) return { hit: false, why: '他已经死了' };
  if (isDemon(t)) return { hit: true, why: '他是恶魔' };
  if (t.role === 'recluse') return { hit: false, maybe: true, why: '陌客可以被当成恶魔，由你决定' };
  return { hit: false, why: '他不是恶魔' };
}
export function endShot(r, dies) {
  const g = r.game;
  if (!g.shot) return r;
  const { by, at } = g.shot;
  delete g.shot;
  if (seatOf(g, by).role === 'slayer') mark(g, by, '猎手:能力已用');
  if (dies) setDead(r, at, true);
  addLog(g, { pub: true, icon: 'g:point', t: `${tagOf(g, by)} 说自己是猎手，射向 ${tagOf(g, at)}`, v: dies ? '死亡' : '没有事发生' });
  return r;
}

/** 处决台上的人。dies = false：处决了但没有死（魔鬼代言人、弄臣、和平主义者…）。 */
export function execute(r, dies) {
  const g = r.game;
  if (g.phase !== 'day' || g.executed || g.vote || !g.block?.id) return r;
  const id = g.block.id;
  const s = seatOf(g, id), already = s.dead, minstrel = g.seats.some(x => x.role === 'minstrel' && x.id !== id && works(g, x));
  const mastermind = g.seats.some(x => x.role === 'mastermind' && x.id !== id && works(g, x));
  delete g.voteUndo;
  g.executed = true;
  g.executedId = id;
  if (dies) {
    const before = trulyDead(s);
    if (s.role === 'saint' && works(g, s)) g.saint = true;
    setDead(r, id, true);
    if (!before && trulyDead(s)) {
      if (isDemon(s) && mastermind && !g.mm) g.mm = g.night + 1;
      if (teamOf(s) === 'minion' && minstrel) { mark(g, g.seats.find(x => x.role === 'minstrel').id, '吟游诗人:全员醉酒'); g.minstrel = g.night + 1; }
    }
  } else if (s.role === 'fool' && !offOf(g, s) && !already) mark(g, id, '弄臣:能力已用');
  addLog(g, { pub: true, icon: 'g:skull', t: `${tagOf(g, id)} 被处决`, v: already ? '' : dies ? '死亡' : '没有死' });
  return r;
}

export function finish(r, winner, why) {
  const g = r.game;
  delete g.undo; delete g.dawn; delete g.voteUndo; delete g.shot;
  g.vote = null;
  g.chats.forEach(m => { if (asks(m) && !closed(m)) m.expired = true; });
  g.result = { winner, why };
  g.step = 'end';
  addLog(g, { pub: true, icon: winner === 'good' ? 'g:heart' : 'g:evil', t: winner === 'good' ? '善良获胜' : '邪恶获胜', v: why });
  return r;
}

// ---------------------------------------------------------------- 换手机接回座位
/** 手机没电、换了浏览器：用新的身份接回原来的座位。旧手机变成旁观。 */
export function takeSeat(r, claimId, seatId) {
  if (!seatOf(r.game, seatId) || !(r.claims || []).some(c => c.id === claimId)) return r;
  if (r.players.some(p => p.id === claimId)) throw new Error('他已经在房间里了');
  const swap = x => JSON.parse(JSON.stringify(x).split(seatId).join(claimId));
  r.game = swap(r.game);
  r.players = swap(r.players);
  r.game.chats.forEach(m => { if (m.ch.startsWith('pm:')) m.ch = pmKey(...m.ch.slice(3).split('|')); });
  r.claims = r.claims.filter(c => c.id !== claimId);
  return r;
}
