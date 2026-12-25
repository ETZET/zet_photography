// 夜晚每一步：说书人这边显示什么、有哪些按钮。纯逻辑，不碰界面。
// planStep(g, step) → { holder, state, req, text, acts: [{ label, main?, run(r) } | { label, main?, tap: 标记 } | { label, main?, pick: 标记, seat }], hint }
//   run：直接改房间（之后这一步自动打勾，keep 的除外）；tap：让说书人点一个座位来放标记；pick：打开「给看信息」，发完放标记。
import { ROLE, ROLES, shuffle } from './roles';
import { WAKE, wakeRoleOf } from './wake';
import {
  FAKE, fakeOf, goodNotInPlay, hasMark, isDemon, isEvil, mark, markText, offOf, snap, whyLives, noOf, seatOf, show, tagOf, teamOf, unmarkAll, wakeOf, addLog, send,
} from './botcRules';

const DIE = id => `${ROLE[id].name}:死亡`;
const nos = (g, ids) => `${ids.map(id => noOf(g, id)).join('、')} 号`;
const isGood = s => !isEvil(s);
const DEMON_KILL = new Set(ROLES.filter(r => r.team === 'demon').map(r => `${r.name}:死亡`));
/** 今晚已经被标记死亡：后面的步骤不该再叫他。 */
const dying = s => !s.dead && s.rem.some(m => markText(m) === '死亡');
const oneShot = new Set(['courtier', 'professor', 'assassin']);

export const holderOf = (g, step) => (step.meta ? null : step.fake ? seatOf(g, step.seat) : g.seats.find(s => s.role === step.id) || null);

/** 这一步能不能发「叫醒」卡。 */
export function canWakeAt(g, step, holder) {
  if (!holder || !WAKE[wakeRoleOf(holder)]) return false;
  if (!step.fake && fakeOf(holder)) return false; // 他以为自己是别的角色：真角色这一步不叫他，在假身份那一步叫
  const id = step.fake ? step.as : step.id;
  if (oneShot.has(id) && hasMark(holder, '能力已用')) return false; // 侍臣、教授、刺客用过就不再叫
  if (g.night > 1) return !['gossip', 'tinker', 'moonchild', 'grandmother'].includes(id);
  if (step.fake) return id !== 'godfather';
  if (step.id === 'godfather') return false; // 首夜只看信息
  if (step.id === 'lunatic') return !!ROLE[wakeRoleOf(holder)].first; // 疯子以为的恶魔首夜要行动才叫
  return true;
}

/** 为什么这一步多半可以跳过。 */
export function skipHint(g, step) {
  const h = holderOf(g, step);
  if (!h) return '';
  if (!step.fake && fakeOf(h)) return `他以为自己是${ROLE[fakeOf(h)].name}，在那一步叫他`;
  if (h.dead && step.id !== 'moonchild' && !h.rem.includes(FAKE)) return '他已经死了';
  if (dying(h) && step.id !== 'moonchild') return '他今晚已经死了';
  if (step.id === 'professor' && !g.seats.some(s => s.dead)) return '还没有人死亡';
  if (step.id === 'chambermaid' && g.seats.filter(s => !s.dead && !dying(s) && s.id !== h.id).length < 2) return '活着的人不够两个';
  if (step.id === 'lunatic' && h.shown === 'zombuul' && g.diedToday.length) return '今天白天有人死了，他以为的僵怖今晚不会醒';
  if (oneShot.has(step.id) && hasMark(h, '能力已用')) return '能力已经用过了';
  if (g.night > 1 && step.id === 'godfather' && !g.diedToday.some(id => teamOf(seatOf(g, id)) === 'out')) return '今天没有外来者死亡';
  if (step.id === 'zombuul' && g.diedToday.length) return '今天白天有人死了';
  if (step.id === 'moonchild' && !wakeOf(g, step)?.answered) return '月之子没有选人';
  if (isDemon(h) && g.seats.some(s => s.id === h.id && s.rem.includes('驱魔人:被选择')) && g.done.exorcist) return '被驱魔人选中，今晚不行动';
  return '';
}

const next = { label: '下一步', main: true, run: () => {} };

export function planStep(g, step) {
  const holder = holderOf(g, step);
  const hint = skipHint(g, step);
  const off = holder && step.id !== 'lunatic' ? offOf(g, holder) : '';
  const base = { holder, hint, off, acts: [], text: step.text };
  if (step.meta) return { ...base, state: step.id, acts: metaActs(g, step) };
  const req = wakeOf(g, step);
  if (req && !req.answered) return { ...base, state: 'wait', req };
  if (req) return { ...base, state: 'answer', req, acts: sober(answerActs(g, step, holder, req.answer), off, step, holder) };
  // 以为自己是普卡的疯子首夜两样都要：先收假信息（不算做完），再叫醒他选人
  const can = canWakeAt(g, step, holder);
  if (can && step.id === 'lunatic' && g.night === 1 && g.seats.length >= 7 && !g.fakeEvil) return { ...base, state: 'info', acts: [{ ...fakeInfo(g, holder), keep: true }] };
  if (can) return { ...base, state: 'wake' };
  return { ...base, state: 'info', acts: infoActs(g, step, holder) };
}

/** 醉酒 / 中毒：玩家照常选，但什么都不会发生。把「不生效」放成主按钮，原来的留着给说书人改主意。 */
function sober(acts, off, step, h) {
  if (!off || step.id === 'chambermaid') return acts;
  const quiet = { label: `他${off}了，不生效`, main: true, run: r => { if (oneShot.has(step.id) && !wakeOf(r.game, step)?.answer?.skip) mark(r.game, h.id, `${ROLE[step.id].name}:能力已用`); } };
  return [quiet, ...acts.map(a => ({ ...a, main: false, label: a.label.replace('，下一步', '') }))].filter((a, i, all) => i === 0 || all.length > 1);
}

const evilHello = (demons, minions) => `恶魔是 ${demons.join('、')}，爪牙是 ${minions.join('、')}。你们可以在这里商量。`;

function metaActs(g, step) {
  if (step.id === 'minioninfo') {
    return [{ label: '让他们互相认识', main: true, run: r => {
      const gg = r.game;
      const demons = gg.seats.filter(isDemon).map(s => tagOf(gg, s.id));
      const minions = gg.seats.filter(s => teamOf(s) === 'minion').map(s => tagOf(gg, s.id));
      gg.evilOpen = true;
      send(r, r.hostId, { ch: 'evil', text: evilHello(demons, minions) });
      gg.seats.filter(s => teamOf(s) === 'minion').forEach(s => show(gg, s.id, [
        { label: '恶魔是', seats: gg.seats.filter(isDemon).map(x => x.id) },
        ...(minions.length > 1 ? [{ label: '其他爪牙', seats: gg.seats.filter(x => teamOf(x) === 'minion' && x.id !== s.id).map(x => x.id) }] : []),
      ]));
      addLog(gg, { icon: 'g:evil', t: '恶魔和爪牙互相认识，密聊开启' });
    } }];
  }
  if (step.id === 'demoninfo') return []; // 有自己的页面
  return [next];
}

/** 恶魔信息：爪牙、疯子、三个伪装，一次发过去。 */
export function sendDemonInfo(r) {
  const g = r.game;
  const minions = g.seats.filter(s => teamOf(s) === 'minion').map(s => s.id);
  const lunatics = g.seats.filter(s => s.role === 'lunatic').map(s => s.id);
  g.evilOpen = true;
  g.seats.filter(isDemon).forEach(s => show(g, s.id, [
    { label: '你的爪牙', seats: minions },
    ...(lunatics.length ? [{ label: '疯子是（他以为自己是恶魔）', seats: lunatics }] : []),
    { label: '不在场，可以拿来伪装', roles: [...g.bluffs] },
  ]));
  addLog(g, { icon: 'g:mask', t: `给恶魔的伪装：${g.bluffs.map(id => ROLE[id].name).join('、')}` });
}

/** 疯子首夜：假爪牙和假伪装，看起来要和真恶魔收到的一样。 */
function fakeInfo(g, holder) {
  return { label: '给他假爪牙和假伪装', main: g.night === 1, run: r => {
    const gg = r.game;
    if (gg.fakeEvil) return;
    const k = Math.max(1, gg.seats.filter(s => teamOf(s) === 'minion').length);
    const others = shuffle(gg.seats.filter(s => s.id !== holder.id && !isDemon(s)).map(s => s.id)).slice(0, k);
    const roles = shuffle(goodNotInPlay(gg.seats)).slice(0, 3);
    show(gg, holder.id, [{ label: '你的爪牙', seats: others }, { label: '不在场，可以拿来伪装', roles }]);
    // 真恶魔有密聊，疯子也得有一个，不然一看聊天列表就知道自己是疯子
    gg.fakeEvil = { id: holder.id, mates: others };
    send(r, r.hostId, { ch: `fake:${holder.id}`, text: evilHello([tagOf(gg, holder.id)], others.map(id => tagOf(gg, id))) });
    addLog(gg, { icon: 'r:lunatic', t: `疯子的假爪牙：${others.map(id => tagOf(gg, id)).join('、')}`, sub: `假伪装：${roles.map(id => ROLE[id].name).join('、')}` });
  } };
}

/** 不用玩家选的步骤。 */
function infoActs(g, step, h) {
  if (step.fake) return [{ label: '给他看假信息', main: true, show: true, seat: h.id }, { ...next, label: '不给，下一步' }];
  if (step.id === 'lunatic') {
    if (g.seats.length >= 7) return [fakeInfo(g, h)];
    // 不到 7 人没有恶魔信息，但疯子的能力写着「恶魔知道你是疯子」：首夜单独告诉恶魔
    if (g.night === 1) return [{ label: '告诉恶魔谁是疯子', main: true, run: r => r.game.seats.filter(isDemon).forEach(s => show(r.game, s.id, [{ label: '疯子是（他以为自己是恶魔）', seats: [h.id] }])) }];
    return [{ ...next, label: '他手机上已经是恶魔，下一步' }];
  }
  if (step.id === 'grandmother') {
    if (g.night === 1) return [{ label: '选孙子，给她看', main: true, pick: '祖母:孙子', seat: h.id }];
    const kid = g.seats.find(s => s.rem.includes('祖母:孙子'));
    if (kid && !h.dead && !offOf(g, h) && kid.rem.some(m => DEMON_KILL.has(m)) && !kid.dead) {
      const die = { label: '孙子死了，祖母也死', main: true, run: r => mark(r.game, h.id, DIE('grandmother')) };
      return guarded(g, [h.id]).length ? [{ ...next, label: '孙子死了，但祖母有保护' }, { ...die, main: false }] : [die];
    }
    return [{ ...next, label: '孙子没事，下一步' }];
  }
  if (step.id === 'godfather') {
    const outs = g.seats.filter(s => teamOf(s) === 'out').map(s => s.role);
    const off = offOf(g, h);
    return [{ label: '给他看外来者', main: !off, run: r => show(r.game, h.id, [outs.length ? { label: '在场的外来者', roles: outs } : { text: '这局没有外来者' }]) },
      ...(off ? [{ label: `他${off}了，给假信息`, main: true, show: true, seat: h.id }] : [])];
  }
  if (step.id === 'gossip' && !offOf(g, h)) return [{ ...next, label: '声明是假的' }, { label: '是真的，选谁死', tap: DIE('gossip') }];
  if (offOf(g, h)) return [next];
  if (step.id === 'tinker') return [{ ...next, label: '他今晚不死' }, { label: guarded(g, [h.id]).length ? '他今晚死（但他有保护）' : '他今晚死', run: r => mark(r.game, h.id, DIE('tinker')) }];
  return [next];
}

/** 会死但有保护的人（刺客无视保护）。 */
export const guarded = (g, ids) => ids.filter(id => !seatOf(g, id).rem.includes('刺客:死亡') && whyLives(g, id).length);

/** 今晚因为自己的能力醒过的人（侍女用）。疯子算不算，规则没写，由说书人定。 */
export function wokeTonight(g, id) {
  const s = seatOf(g, id);
  if (g.chats.some(m => m.kind === 'wake' && m.ch === `dm:${id}` && m.night === g.night && m.phase === 'night' && m.step === s.role)) return true;
  return g.night === 1 && ['grandmother', 'godfather'].includes(s.role) && g.done[s.role] === 'done';
}

function answerActs(g, step, h, a) {
  if (step.fake) { // 假身份：选什么都不生效；侍女那种要回答的就给个假数字
    if (step.as === 'chambermaid') return [0, 1, 2].map(n => ({ label: `告诉她 ${n}`, main: n === 0, run: r => show(r.game, h.id, [{ label: `${nos(g, a.seats || [])}里，今晚醒过的有`, text: `${n} 人` }]) }));
    return [{ ...next, label: '不生效，下一步' }, { label: '给他看假信息', show: true, seat: h.id }];
  }
  const id = step.id;
  if (a.skip && id === 'lunatic') { // 恶魔每晚都知道疯子选了什么，没选也要说
    return [{ label: '告诉恶魔他没选人，下一步', main: true, run: r => r.game.seats.filter(isDemon).forEach(s => show(r.game, s.id, [{ label: `疯子（${tagOf(r.game, h.id)}）今晚`, text: '没有选人' }])) }];
  }
  if (a.skip) return [{ ...next, label: '知道了，下一步' }];
  const ids = a.seats || [];
  const t = seatOf(g, ids[0]);
  const used = r => mark(r.game, h.id, `${ROLE[id].name}:能力已用`);
  const safe = id === 'assassin' ? [] : guarded(g, ids), hit = ids.filter(x => !safe.includes(x));
  const kill = (extra, who = ids, label = who.length > 1 ? '都标记死亡' : '标记死亡，下一步', main = true) => ({ label, main, run: r => {
    who.forEach(x => mark(r.game, x, DIE(id)));
    ids.filter(x => !who.includes(x) && seatOf(r.game, x).role === 'fool').forEach(x => { if (!whyLives(r.game, x).some(w => w.why !== '弄臣第一次不会死')) mark(r.game, x, '弄臣:能力已用'); });
    extra?.(r);
  } });
  /** 有人有保护时，主按钮只标记真的会死的人。 */
  const kills = extra => (!safe.length ? [kill(extra)] : [
    kill(extra, hit, hit.length ? `只有 ${nos(g, hit)}死` : '有保护，没有人死'), kill(extra, ids, '还是都标记死亡', false),
  ]);
  switch (id) {
    case 'shabaloth': return [...kills(), { label: '反刍：复活一人', tap: '沙巴洛斯:复活' }]; // 说书人可以把昨晚被吃的人吐回来
    case 'po': case 'zombuul': case 'godfather': return kills();
    case 'assassin': return [kill(used)];
    case 'moonchild': return (a.good ?? isGood(t)) ? (safe.length ? kills() : [{ ...kill(), label: '他是善良的，标记死亡' }]) : [{ ...next, label: '他是邪恶的，下一步' }];
    case 'pukka': {
      const prev = g.seats.find(s => s.rem.includes('普卡:中毒') && s.id !== t.id);
      const again = t.rem.includes('普卡:中毒'); // 连着两晚选同一个人
      const safe = prev && guarded(g, [prev.id]).length; // 有保护：不死，毒也解了
      const acts = [{ label: prev ? (safe ? `${noOf(g, prev.id)} 号有保护不死，${noOf(g, t.id)} 号中毒` : `${noOf(g, prev.id)} 号死，${noOf(g, t.id)} 号中毒`) : '标记中毒，下一步', main: true, run: r => {
        unmarkAll(r.game, '普卡:中毒');
        if (prev && !safe) mark(r.game, prev.id, DIE('pukka'));
        mark(r.game, t.id, '普卡:中毒');
      } }];
      if (safe) acts.push({ label: `还是让 ${noOf(g, prev.id)} 号死`, run: r => { unmarkAll(r.game, '普卡:中毒'); mark(r.game, prev.id, DIE('pukka')); mark(r.game, t.id, '普卡:中毒'); } });
      if (again) acts.push({ label: `${noOf(g, t.id)} 号昨晚的毒也发作，让他死`, run: r => mark(r.game, t.id, DIE('pukka')) });
      return acts;
    }
    case 'lunatic': return [{ label: '告诉恶魔，下一步', main: true, run: r => {
      const gg = r.game;
      ids.forEach((x, i) => mark(gg, x, `疯子:攻击 ${i + 1}`));
      gg.seats.filter(isDemon).forEach(s => show(gg, s.id, [{ label: `疯子（${tagOf(gg, h.id)}）今晚选了`, seats: ids }]));
    } }];
    case 'sailor': return [...new Set([h.id, t.id])].map(x => ({ label: `${noOf(g, x)} 号醉酒`, run: r => { unmarkAll(r.game, '水手:醉酒'); mark(r.game, x, '水手:醉酒'); } }));
    // 旅店老板让自己醉酒：两个人的保护都不生效
    case 'innkeeper': return ids.map(x => ({ label: x === h.id ? '他自己醉酒，保护不生效' : `保护，${noOf(g, x)} 号醉酒`, run: r => { if (x !== h.id) ids.forEach(y => mark(r.game, y, '旅店老板:保护')); mark(r.game, x, '旅店老板:醉酒'); } }));
    case 'exorcist': return [{ label: isDemon(t) ? '是恶魔，他今晚不行动' : '不是恶魔，下一步', main: true, run: r => {
      const gg = r.game;
      unmarkAll(gg, '驱魔人:被选择'); mark(gg, t.id, '驱魔人:被选择');
      if (isDemon(t)) {
        show(gg, t.id, [{ label: '驱魔人选中了你，今晚你不行动', seats: [h.id], roles: ['exorcist'] }]);
        gg.done[t.role] = 'skip';
        // 普卡不醒，但上一个中毒的人照样死、解毒
        if (t.role === 'pukka') { const prev = gg.seats.find(s => s.rem.includes('普卡:中毒')); unmarkAll(gg, '普卡:中毒'); if (prev && !guarded(gg, [prev.id]).length) mark(gg, prev.id, DIE('pukka')); }
      }
    } }];
    case 'gambler': {
      const hit = t.role === a.roles[0];
      if (!hit && guarded(g, [h.id]).length) return [{ ...next, label: '猜错了，但他有保护' }, { label: '还是标记赌徒死亡', run: r => mark(r.game, h.id, DIE('gambler')) }];
      return [{ label: hit ? '猜对了，下一步' : '猜错了，标记赌徒死亡', main: true, run: r => { if (!hit) mark(r.game, h.id, DIE('gambler')); } }];
    }
    case 'courtier': {
      const x = g.seats.find(s => s.role === a.roles[0]);
      return [{ label: x ? `${noOf(g, x.id)} 号醉酒三天` : '不在场，下一步', main: true, run: r => { if (x) mark(r.game, x.id, '侍臣:醉酒 3'); used(r); } }];
    }
    case 'professor': if (!t.dead && !dying(t)) return [{ label: '他没死，不生效', main: true, run: used }];
      return [{ label: teamOf(t) === 'town' ? '是镇民，天亮复活' : '不是镇民，下一步', main: true, run: r => { if (teamOf(t) === 'town') mark(r.game, t.id, '教授:复活'); used(r); } }];
    case 'devilsadvocate': return [{ label: '标记免于处决', main: true, run: r => { unmarkAll(r.game, '魔鬼代言人:免于处决'); mark(r.game, t.id, '魔鬼代言人:免于处决'); } }];
    case 'chambermaid': return [0, 1, 2].map(n => ({ label: `告诉她 ${n}`, main: !offOf(g, h) && n === ids.filter(x => wokeTonight(g, x)).length, run: r => { show(r.game, h.id, [{ label: `${nos(g, ids)}里，今晚醒过的有`, text: `${n} 人` }]); addLog(r.game, { icon: 'r:chambermaid', t: `告诉侍女：${n} 人醒过` }); } }));
    default: return [next];
  }
}

/** 做完一步。act 为空 = 跳过。 */
export function finishStep(r, step, act) {
  const g = r.game;
  if (g.phase !== 'night' || g.done[step.id]) return r; // 连点两下 / 两台设备同时点
  snap(g, step.id);
  act?.run?.(r);
  g.chats.forEach(m => { if (m.kind === 'wake' && m.step === step.id && !m.answered) m.expired = true; });
  g.done[step.id] = act ? 'done' : 'skip';
  return r;
}

/** 天亮时按标记预选：谁死、谁复活。 */
export function dawnGuess(g) {
  return {
    died: g.seats.filter(dying).map(s => s.id),
    back: g.seats.filter(s => s.dead && s.rem.some(m => markText(m) === '复活')).map(s => s.id),
  };
}

export const REMINDER_GROUPS = g => {
  const inPlay = new Set(g.seats.map(s => s.role));
  return ROLES.filter(r => inPlay.has(r.id) && r.reminders.length)
    .map(r => ({ id: r.id, name: r.name, marks: [...new Set(r.reminders)].map(m => `${r.name}:${m}`) }));
};

