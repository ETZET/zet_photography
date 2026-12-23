// 夜晚每一步：说书人这边显示什么、有哪些按钮。纯逻辑，不碰界面。
// planStep(g, step) → { holder, state, req, text, acts: [{ label, main?, run(r) } | { label, main?, tap: 标记 } | { label, main?, pick: 标记, seat }], hint }
//   run：直接改房间（之后这一步自动打勾）；tap：让说书人点一个座位来放标记；pick：打开「给看信息」，发完放标记。
import { ROLE, ROLES, shuffle } from './roles';
import { WAKE, wakeRoleOf } from './wake';
import {
  goodNotInPlay, hasMark, isDemon, isEvilSeat, mark, markText, noOf, seatOf, show, tagOf, teamOf, unmarkAll, wakeOf, addLog, send,
} from './botcRules';

const DIE = id => `${ROLE[id].name}:死亡`;
const nos = (g, ids) => `${ids.map(id => noOf(g, id)).join('、')} 号`;
const isGood = s => !isEvilSeat(s);
const oneShot = new Set(['courtier', 'professor', 'assassin']);
/** 有这些标记的人可能死不了，提醒说书人。 */
const SAFE = ['保护', '不会死亡'];

export const holderOf = (g, step) => (step.meta ? null : g.seats.find(s => s.role === step.id) || null);

/** 这一步能不能发「叫醒」卡。 */
export function canWakeAt(g, step, holder) {
  if (!holder || !WAKE[wakeRoleOf(holder)]) return false;
  if (g.night > 1) return !['gossip', 'tinker', 'moonchild', 'grandmother'].includes(step.id);
  if (step.id === 'godfather') return false; // 首夜只看信息
  if (step.id === 'lunatic') return !!ROLE[wakeRoleOf(holder)].first; // 疯子以为的恶魔首夜要行动才叫
  return true;
}

/** 为什么这一步多半可以跳过。 */
export function skipHint(g, step) {
  const h = holderOf(g, step);
  if (!h) return '';
  if (h.dead && step.id !== 'moonchild') return '他已经死了';
  if (oneShot.has(step.id) && hasMark(h, '能力已用')) return '能力已经用过了';
  if (g.night > 1 && step.id === 'godfather' && !g.diedToday.some(id => teamOf(seatOf(g, id)) === 'out')) return '今天没有外来者死亡';
  if (step.id === 'zombuul' && g.diedToday.length) return '今天白天有人死了';
  if (step.id === 'moonchild' && !wakeOf(g, step)) return '月之子没有选人';
  if (isDemon(h) && g.seats.some(s => s.id === h.id && s.rem.includes('驱魔人:被选择')) && g.done.exorcist) return '被驱魔人选中，今晚不行动';
  return '';
}

const next = { label: '下一步', main: true, run: () => {} };

export function planStep(g, step) {
  const holder = holderOf(g, step);
  const hint = skipHint(g, step);
  const base = { holder, hint, acts: [], text: step.text };
  if (step.meta) return { ...base, state: step.id, acts: metaActs(g, step) };
  const req = wakeOf(g, step);
  if (req && !req.answered) return { ...base, state: 'wait', req };
  if (req) return { ...base, state: 'answer', req, acts: answerActs(g, step, holder, req.answer) };
  if (canWakeAt(g, step, holder)) return { ...base, state: 'wake', acts: step.id === 'lunatic' && g.night === 1 ? [fakeInfo(g, holder)] : [] };
  return { ...base, state: 'info', acts: infoActs(g, step, holder) };
}

function metaActs(g, step) {
  if (step.id === 'minioninfo') {
    return [{ label: '让他们互相认识', main: true, run: r => {
      const gg = r.game;
      const demons = gg.seats.filter(isDemon).map(s => tagOf(gg, s.id));
      const minions = gg.seats.filter(s => teamOf(s) === 'minion').map(s => tagOf(gg, s.id));
      gg.evilOpen = true;
      send(r, r.hostId, { ch: 'evil', text: `恶魔是 ${demons.join('、')}，爪牙是 ${minions.join('、')}。你们可以在这里商量。` });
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
    const k = Math.max(1, gg.seats.filter(s => teamOf(s) === 'minion').length);
    const others = shuffle(gg.seats.filter(s => s.id !== holder.id).map(s => s.id)).slice(0, k);
    const roles = shuffle(goodNotInPlay(gg.seats)).slice(0, 3);
    show(gg, holder.id, [{ label: '你的爪牙', seats: others }, { label: '不在场，可以拿来伪装', roles }]);
    addLog(gg, { icon: 'r:lunatic', t: `疯子的假爪牙：${others.map(id => tagOf(gg, id)).join('、')}`, sub: `假伪装：${roles.map(id => ROLE[id].name).join('、')}` });
  } };
}

/** 不用玩家选的步骤。 */
function infoActs(g, step, h) {
  if (step.id === 'lunatic') return [fakeInfo(g, h)];
  if (step.id === 'grandmother') {
    if (g.night === 1) return [{ label: '选孙子，给她看', main: true, pick: '祖母:孙子', seat: h.id }];
    const kid = g.seats.find(s => s.rem.includes('祖母:孙子'));
    if (kid && !h.dead && kid.rem.some(m => m !== '祖母:死亡' && markText(m) === '死亡')) {
      return [{ label: '孙子死了，祖母也死', main: true, run: r => mark(r.game, h.id, DIE('grandmother')) }];
    }
    return [{ ...next, label: '孙子没事，下一步' }];
  }
  if (step.id === 'godfather') {
    const outs = g.seats.filter(s => teamOf(s) === 'out').map(s => s.role);
    return [{ label: '给他看外来者', main: true, run: r => show(r.game, h.id, [outs.length ? { label: '在场的外来者', roles: outs } : { text: '这局没有外来者' }]) }];
  }
  if (step.id === 'gossip') return [{ ...next, label: '声明是假的' }, { label: '是真的，选谁死', tap: DIE('gossip') }];
  if (step.id === 'tinker') return [{ ...next, label: '他今晚不死' }, { label: '他今晚死', run: r => mark(r.game, h.id, DIE('tinker')) }];
  return [next];
}

/** 会死但可能被保护的人。 */
export const guarded = (g, ids) => ids.filter(id => { const s = seatOf(g, id); return SAFE.some(t => hasMark(s, t)) || s.role === 'sailor' || (s.role === 'fool' && !hasMark(s, '能力已用')); });

function answerActs(g, step, h, a) {
  const id = step.id;
  if (a.skip) return [{ ...next, label: '知道了，下一步' }];
  const ids = a.seats || [];
  const t = seatOf(g, ids[0]);
  const used = r => mark(r.game, h.id, `${ROLE[id].name}:能力已用`);
  const kill = extra => ({ label: ids.length > 1 ? '都标记死亡' : '标记死亡，下一步', main: true, run: r => { ids.forEach(x => mark(r.game, x, DIE(id))); extra?.(r); } });
  switch (id) {
    case 'po': case 'shabaloth': case 'zombuul': case 'godfather': return [kill()];
    case 'assassin': return [kill(used)];
    case 'moonchild': return isGood(t) ? [{ ...kill(), label: '他是善良的，标记死亡' }] : [{ ...next, label: '他是邪恶的，下一步' }];
    case 'pukka': {
      const prev = g.seats.find(s => s.rem.includes('普卡:中毒') && s.id !== t.id);
      return [{ label: prev ? `${noOf(g, prev.id)} 号死，${noOf(g, t.id)} 号中毒` : '标记中毒，下一步', main: true, run: r => {
        unmarkAll(r.game, '普卡:中毒');
        if (prev) mark(r.game, prev.id, DIE('pukka'));
        mark(r.game, t.id, '普卡:中毒');
      } }];
    }
    case 'lunatic': return [{ label: '告诉恶魔，下一步', main: true, run: r => {
      const gg = r.game;
      ids.forEach((x, i) => mark(gg, x, `疯子:攻击 ${i + 1}`));
      gg.seats.filter(isDemon).forEach(s => show(gg, s.id, [{ label: '疯子今晚选了', seats: ids }]));
    } }];
    case 'sailor': return [...new Set([h.id, t.id])].map((x, i) => ({ label: `${noOf(g, x)} 号醉酒`, main: i === 0, run: r => { unmarkAll(r.game, '水手:醉酒'); mark(r.game, x, '水手:醉酒'); } }));
    case 'innkeeper': return ids.map((x, i) => ({ label: `保护，${noOf(g, x)} 号醉酒`, main: i === 0, run: r => { ids.forEach(y => mark(r.game, y, '旅店老板:保护')); mark(r.game, x, '旅店老板:醉酒'); } }));
    case 'exorcist': return [{ label: isDemon(t) ? '是恶魔，他今晚不行动' : '不是恶魔，下一步', main: true, run: r => {
      const gg = r.game;
      unmarkAll(gg, '驱魔人:被选择'); mark(gg, t.id, '驱魔人:被选择');
      if (isDemon(t)) {
        show(gg, t.id, [{ label: '驱魔人选中了你，今晚你不行动', seats: [h.id], roles: ['exorcist'] }]);
        gg.done[t.role] = 'skip';
      }
    } }];
    case 'gambler': {
      const hit = t.role === a.roles[0];
      return [{ label: hit ? '猜对了，下一步' : '猜错了，标记赌徒死亡', main: true, run: r => { if (!hit) mark(r.game, h.id, DIE('gambler')); } }];
    }
    case 'courtier': {
      const x = g.seats.find(s => s.role === a.roles[0]);
      return [{ label: x ? `${noOf(g, x.id)} 号醉酒三天` : '不在场，下一步', main: true, run: r => { if (x) mark(r.game, x.id, '侍臣:醉酒 3'); used(r); } }];
    }
    case 'professor': return [{ label: teamOf(t) === 'town' ? '是镇民，天亮复活' : '不是镇民，下一步', main: true, run: r => { if (teamOf(t) === 'town') mark(r.game, t.id, '教授:复活'); used(r); } }];
    case 'devilsadvocate': return [{ label: '标记免于处决', main: true, run: r => { unmarkAll(r.game, '魔鬼代言人:免于处决'); mark(r.game, t.id, '魔鬼代言人:免于处决'); } }];
    case 'chambermaid': return [0, 1, 2].map(n => ({ label: `告诉她 ${n}`, run: r => { show(r.game, h.id, [{ label: `${nos(g, ids)}里，今晚醒过的有`, text: `${n} 人` }]); addLog(r.game, { icon: 'r:chambermaid', t: `告诉侍女：${n} 人醒过` }); } }));
    default: return [next];
  }
}

/** 做完一步。act 为空 = 跳过。 */
export function finishStep(r, step, act) {
  const g = r.game;
  act?.run?.(r);
  g.chats.forEach(m => { if (m.kind === 'wake' && m.step === step.id && !m.answered) m.expired = true; });
  g.done[step.id] = act ? 'done' : 'skip';
  return r;
}

/** 天亮时按标记预选：谁死、谁复活。 */
export function dawnGuess(g) {
  const dying = s => !s.dead && s.rem.some(m => markText(m) === '死亡');
  return {
    died: g.seats.filter(dying).map(s => s.id),
    back: g.seats.filter(s => s.dead && s.rem.includes('教授:复活')).map(s => s.id),
  };
}

export const REMINDER_GROUPS = g => {
  const inPlay = new Set(g.seats.map(s => s.role));
  return ROLES.filter(r => inPlay.has(r.id) && r.reminders.length)
    .map(r => ({ id: r.id, name: r.name, marks: [...new Set(r.reminders)].map(m => `${r.name}:${m}`) }));
};

