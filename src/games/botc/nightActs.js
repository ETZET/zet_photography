// 夜晚每一步：说书人这边显示什么、有哪些按钮。纯逻辑，不碰界面。
// planStep(g, step) → { holder, state, req, text, acts: [{ label, main?, run(r) } | { label, main?, tap: 标记 } | { label, main?, pick: 标记, seat }], hint }
//   run：直接改房间（之后这一步自动打勾，keep 的除外）；tap：让说书人点一个座位来放标记；pick：打开「给看信息」，发完放标记。
import { ROLE, ROLES, rolesOf, shuffle } from './roles';
import { WAKE, wakeRoleOf } from './wake';
import {
  FAKE, goodNotInPlay, heirOf, inPlayOf, passImp, scriptOf, tellHeir, hasMark, isDemon, isEvil, mark, markText, offOf, snap, whyLives, noOf, seatOf, show, tagOf, teamOf, unmarkAll, wakeOf, addLog, send,
} from './botcRules';

const DIE = id => `${ROLE[id].name}:死亡`;
const nos = (g, ids) => `${ids.map(id => noOf(g, id)).join('、')} 号`;
const isGood = s => !isEvil(s);
const DEMON_KILL = new Set(ROLES.filter(r => r.team === 'demon').map(r => `${r.name}:死亡`));
/** 今晚已经被标记死亡：后面的步骤不该再叫他。 */
const dying = s => !s.dead && s.rem.some(m => markText(m) === '死亡');
const oneShot = new Set(['courtier', 'professor', 'assassin']);

/** 这一步是谁的。小恶魔会传位，先找活着的；酒鬼算他以为的那个角色。 */
export const holderOf = (g, step) => {
  if (step.meta) return null;
  if (step.id === 'scarletwoman') return seatOf(g, g.heir) || null;
  const all = g.seats.filter(s => s.role === step.id);
  return all.find(s => !s.dead) || all[0] || g.seats.find(s => s.role === 'drunk' && s.shown === step.id) || null;
};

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
  if (h.dead && step.id !== 'moonchild' && !h.rem.includes(FAKE)) return '他已经死了';
  if (step.id === 'ravenkeeper') return dying(h) ? '' : '他今晚没有死';
  if (step.id === 'scarletwoman') return '';
  if (dying(h) && step.id !== 'moonchild') return '他今晚已经死了';
  if (step.id === 'undertaker' && !buried(g)) return '今天没有人死于处决';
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

/** 今天死于处决的人。 */
const buried = g => (g.executedId && g.diedToday.includes(g.executedId) ? seatOf(g, g.executedId) : null);

const next = { label: '下一步', main: true, run: () => {} };

export function planStep(g, step) {
  const holder = holderOf(g, step);
  const hint = skipHint(g, step);
  const off = holder && step.id !== 'lunatic' ? offOf(g, holder) : '';
  const base = { holder, hint, off, acts: [], text: step.text, note: noteFor(g, step, holder) };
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
  if (!off || TELLS.has(step.id)) return acts;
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
  if (step.id === 'lunatic') return g.seats.length >= 7 ? [fakeInfo(g, h)] : [{ ...next, label: '他手机上已经是恶魔，下一步' }];
  if (step.id === 'grandmother') {
    if (g.night === 1) return [{ label: '选孙子，给她看', main: true, pick: '祖母:孙子', seat: h.id }];
    const kid = g.seats.find(s => s.rem.includes('祖母:孙子'));
    if (kid && !h.dead && !offOf(g, h) && kid.rem.some(m => DEMON_KILL.has(m)) && !kid.dead) {
      return [{ label: '孙子死了，祖母也死', main: true, run: r => mark(r.game, h.id, DIE('grandmother')) }];
    }
    return [{ ...next, label: '孙子没事，下一步' }];
  }
  if (step.id === 'godfather') {
    const outs = g.seats.filter(s => teamOf(s) === 'out').map(s => s.role);
    return [{ label: '给他看外来者', main: true, run: r => show(r.game, h.id, [outs.length ? { label: '在场的外来者', roles: outs } : { text: '这局没有外来者' }]) }];
  }
  if (scriptOf(g) === 'tb') return tbInfo(g, step, h);
  if (step.id === 'gossip' && !offOf(g, h)) return [{ ...next, label: '声明是假的' }, { label: '是真的，选谁死', tap: DIE('gossip') }];
  if (offOf(g, h)) return [next];
  if (step.id === 'tinker') return [{ ...next, label: '他今晚不死' }, { label: '他今晚死', run: r => mark(r.game, h.id, DIE('tinker')) }];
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
  const id = step.id;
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
    case 'poisoner': return [{ label: '标记中毒，下一步', main: true, run: r => { unmarkAll(r.game, '投毒者:中毒'); mark(r.game, t.id, '投毒者:中毒'); } }];
    case 'monk': return [{ label: '标记保护，下一步', main: true, run: r => { unmarkAll(r.game, '僧侣:保护'); mark(r.game, t.id, '僧侣:保护'); } }];
    case 'butler': return [{ label: '记下主人，下一步', main: true, run: r => { unmarkAll(r.game, '管家:主人'); mark(r.game, t.id, '管家:主人'); } }];
    case 'fortuneteller': {
      const yes = ids.some(x => { const s = seatOf(g, x); return isDemon(s) || s.rem.includes('占卜师:干扰项'); }), off = offOf(g, h);
      return [['有恶魔', true], ['没有恶魔', false]].map(([l, v]) => ({ label: l, main: !off && v === yes, run: r => tell(r, step, h, [{ label: `${nos(g, ids)}里`, text: l }]) }));
    }
    case 'ravenkeeper': return cardActs(g, step, h, t, `${tagOf(g, t.id)} 是`);
    case 'imp': return impActs(g, h, t, kills);
    case 'po': case 'shabaloth': case 'zombuul': case 'godfather': return kills();
    case 'assassin': return [kill(used)];
    case 'moonchild': return isGood(t) ? (safe.length ? kills() : [{ ...kill(), label: '他是善良的，标记死亡' }]) : [{ ...next, label: '他是邪恶的，下一步' }];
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
      gg.seats.filter(isDemon).forEach(s => show(gg, s.id, [{ label: `疯子（${tagOf(gg, h.id)}）今晚选了`, seats: ids }]));
    } }];
    case 'sailor': return [...new Set([h.id, t.id])].map(x => ({ label: `${noOf(g, x)} 号醉酒`, run: r => { unmarkAll(r.game, '水手:醉酒'); mark(r.game, x, '水手:醉酒'); } }));
    case 'innkeeper': return ids.map(x => ({ label: `保护，${noOf(g, x)} 号醉酒`, run: r => { ids.forEach(y => mark(r.game, y, '旅店老板:保护')); mark(r.game, x, '旅店老板:醉酒'); } }));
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
    case 'chambermaid': return [0, 1, 2].map(n => ({ label: `告诉她 ${n}`, main: !offOf(g, h) && n === ids.filter(x => wokeTonight(g, x)).length, run: r => { show(r.game, h.id, [{ label: `${nos(g, ids)}里，今晚醒过的有`, text: `${n} 人` }]); addLog(r.game, { icon: 'r:chambermaid', t: `告诉侍女：${n} 人醒过` }); } }));
    default: return [next];
  }
}

// ---------------------------------------------------------------- 暗流涌动
/** 结果要告诉玩家的步骤：醉酒中毒时也得给个答案，不能只说「不生效」。 */
export const TELLS = new Set(['chambermaid', 'fortuneteller', 'ravenkeeper']);
const PAIR = { washerwoman: ['town', '镇民'], librarian: ['out', '外来者'], investigator: ['minion', '爪牙'] };

/** 按局、步骤和「换一组」的次数算出的固定随机数：每次重画都一样，不会自己跳。 */
function dice(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return n => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9; h ^= h >>> 13; return (h >>> 0) % n; };
}
const pickOne = (d, a) => a[d(a.length)];

function tell(r, step, h, lines) {
  show(r.game, h.id, lines);
  const text = lines.map(l => [l.seats?.map(id => tagOf(r.game, id)).join('、'), l.roles?.map(id => ROLE[id].name).join('、'), l.text].filter(Boolean).join(' · ')).join('；');
  addLog(r.game, { icon: `r:${h.role}`, t: `告诉${ROLE[step.id].name}：${text}` });
}
const reroll = step => ({ label: '换一组', keep: true, run: r => { const g = r.game; g.rolls = { ...g.rolls, [step.id]: (g.rolls?.[step.id] || 0) + 1 }; } });
const byHand = (h, say) => ({ label: '自己选', show: true, seat: h.id, say });

/** 洗衣妇 / 图书管理员 / 调查员：一个角色 + 两个人。醉酒中毒时默认给假的。 */
export function pairFor(g, step, h) {
  const [team] = PAIR[step.id], d = dice(`${g.id}${step.id}${g.rolls?.[step.id] || 0}`), others = g.seats.filter(s => s.id !== h.id);
  const real = others.filter(s => teamOf(s) === team);
  const order = (a, b) => (d(2) ? [a.id, b.id] : [b.id, a.id]);
  if (offOf(g, h)) {
    const inPlay = inPlayOf(g), fake = rolesOf(scriptOf(g)).filter(x => x.team === team && !inPlay.has(x.id) && x.id !== 'drunk'); // 假的角色不在场，怎么看都不会碰巧说中
    if (!fake.length) return { none: true, fake: true };
    const a = pickOne(d, others), b = pickOne(d, others.filter(s => s !== a));
    return { role: pickOne(d, fake).id, seats: order(a, b), fake: true };
  }
  if (!real.length) return { none: true };
  const a = pickOne(d, real), b = pickOne(d, others.filter(s => s !== a));
  return { role: a.role, seats: order(a, b), right: a.id, wrong: b.id };
}

/** 左右最近的活人（今晚已经死的不算）。 */
export function neighbours(g, h) {
  const n = g.seats.length, i = g.seats.indexOf(h), near = d => { for (let k = 1; k < n; k++) { const s = g.seats[(i + d * k + n * k) % n]; if (!s.dead && !dying(s)) return s; } return null; };
  return [...new Set([near(-1), near(1)].filter(s => s && s !== h))];
}
const countEvil = (g, step, h) => (step.id === 'chef' ? g.seats.filter((s, i) => isEvil(s) && isEvil(g.seats[(i + 1) % g.seats.length])).length : neighbours(g, h).filter(isEvil).length);

/** 给一张角色牌：送葬者、守鸦人。 */
function cardActs(g, step, h, t, label) {
  const off = offOf(g, h), hand = byHand(h, label);
  if (off) {
    const d = dice(`${g.id}${step.id}${g.night}${g.rolls?.[step.id] || 0}`), fake = pickOne(d, rolesOf(scriptOf(g)).filter(x => x.id !== t.role));
    return [{ label: `发假的：${fake.name}`, run: r => tell(r, step, h, [{ label, roles: [fake.id] }]) }, { label: `发真的：${ROLE[t.role].name}`, run: r => tell(r, step, h, [{ label, roles: [t.role] }]) }, reroll(step)];
  }
  return [{ label: `给他看 ${ROLE[t.role].name}`, main: true, run: r => tell(r, step, h, [{ label, roles: [t.role] }]) }, ...(['recluse', 'spy'].includes(t.role) ? [hand] : [])];
}

function impActs(g, h, t, kills) {
  if (t.dead) return [{ ...next, label: '他已经死了，没有人死' }];
  if (t.id === h.id) {
    if (whyLives(g, h.id).length) return [{ ...next, label: '今晚有保护，没有人死' }];
    const heirs = g.seats.filter(s => teamOf(s) === 'minion' && !s.dead && !dying(s)), must = heirOf(g, h);
    if (!heirs.length) return [{ label: '没有爪牙接班，他死亡', main: true, run: r => mark(r.game, h.id, DIE('imp')) }];
    // 红唇女郎能接班时一定是她
    return (must ? [must] : heirs).map((s, i) => ({ label: `${noOf(g, s.id)} 号${ROLE[s.role].name}接班`, main: i === 0, run: r => passImp(r, h.id, s.id) }));
  }
  if (t.role === 'mayor' && !offOf(g, t) && !whyLives(g, t.id).length) return [{ label: '镇长死', main: true, run: r => mark(r.game, t.id, DIE('imp')) }, { label: '换别人死', tap: DIE('imp') }, { ...next, main: false, label: '没有人死' }];
  return kills();
}

/** 间谍看到的魔典。中毒时可以发一份打乱的。 */
function grimoire(g, mix) {
  const others = g.seats.filter(s => s.role !== 'spy'), roles = mix ? shuffle(others.map(s => s.role)) : others.map(s => s.role);
  return g.seats.map(s => { const i = others.indexOf(s); return { seat: s.id, role: i < 0 ? s.role : roles[i], ...(!mix && s.shown ? { shown: s.shown } : {}), ...(s.dead ? { dead: true } : {}), rem: mix ? [] : s.rem.map(markText) }; });
}

function tbInfo(g, step, h) {
  const off = offOf(g, h);
  if (step.id === 'scarletwoman') return [{ label: '告诉她，下一步', main: true, run: () => {} }];
  if (step.id === 'spy') {
    const send1 = (label, mix, main) => ({ label, main, run: r => { show(r.game, h.id, [{ label: `第 ${g.night} 夜的魔典`, grim: grimoire(r.game, mix) }]); addLog(r.game, { icon: 'r:spy', t: mix ? '给间谍看了打乱的魔典' : '给间谍看了魔典' }); } });
    return off ? [send1('发打乱的魔典', true, true), send1('发真的', false, false)] : [send1('把魔典发给他', false, true)];
  }
  if (PAIR[step.id]) {
    const p = pairFor(g, step, h), name = PAIR[step.id][1], hand = byHand(h, '这两人里有一个是');
    if (p.none) return [{ label: `告诉他没有${name}`, main: true, run: r => tell(r, step, h, [{ text: `这局没有${name}` }]) }, hand];
    return [{ label: `${p.fake ? '发假的：' : ''}${nos(g, p.seats)}，${ROLE[p.role].name}`, main: true, run: r => {
      tell(r, step, h, [{ label: '这两人里有一个是', seats: p.seats, roles: [p.role] }]);
      if (!p.fake) { mark(r.game, p.right, `${ROLE[step.id].name}:${name}`); mark(r.game, p.wrong, `${ROLE[step.id].name}:错误`); }
    } }, reroll(step), hand];
  }
  if (step.id === 'chef' || step.id === 'empath') {
    const truth = countEvil(g, step, h), max = step.id === 'empath' ? 2 : Math.min(4, Math.max(2, truth + 1));
    const label = step.id === 'chef' ? '坐在一起的邪恶玩家有' : `${nos(g, neighbours(g, h).map(s => s.id))}里，邪恶的有`, unit = step.id === 'chef' ? '对' : '人';
    return Array.from({ length: max + 1 }, (_, n) => ({ label: `${n} ${unit}`, main: !off && n === truth, run: r => tell(r, step, h, [{ label, text: `${n} ${unit}` }]) }));
  }
  if (step.id === 'undertaker') {
    const t = buried(g);
    return t ? cardActs(g, step, h, t, `今天被处决的 ${tagOf(g, t.id)} 是`) : [next];
  }
  return [next];
}

/** 说书人这一步可以拿主意的地方：陌客、间谍会被认错，酒鬼以为自己是谁。 */
export function noteFor(g, step, h) {
  if (scriptOf(g) !== 'tb') return '';
  const no = s => `${noOf(g, s.id)} 号${ROLE[s.role].name}`;
  if (step.id === 'dusk' && g.night === 1) {
    const d = g.seats.find(s => s.role === 'drunk');
    return d ? `${noOf(g, d.id)} 号是酒鬼，以为自己是${ROLE[d.shown]?.name}。想换就点他的座位` : '';
  }
  if (!h || offOf(g, h)) return '';
  const odd = g.seats.filter(s => s !== h && ['recluse', 'spy'].includes(s.role));
  const say = (s, as) => `${no(s)}可以算${as}，由你决定`;
  if (step.id === 'chef' && odd.length) return odd.map(s => say(s, s.role === 'spy' ? '善良' : '邪恶')).join('；');
  if (step.id === 'empath') return neighbours(g, h).filter(s => odd.includes(s)).map(s => say(s, s.role === 'spy' ? '善良' : '邪恶')).join('；');
  if (step.id === 'washerwoman' || step.id === 'librarian') return odd.filter(s => s.role === 'spy').map(s => say(s, PAIR[step.id][1])).join('；');
  if (step.id === 'investigator') return odd.filter(s => s.role === 'recluse').map(s => say(s, '爪牙')).join('；');
  const ids = wakeOf(g, step)?.answer?.seats || (step.id === 'undertaker' && buried(g) ? [buried(g).id] : []), t = odd.find(s => ids.includes(s.id));
  if (step.id === 'fortuneteller') return t?.role === 'recluse' ? say(t, '恶魔') : '';
  if (['ravenkeeper', 'undertaker'].includes(step.id) && t) return `${no(t)}可以显示成别的角色，由你决定`;
  if (step.id === 'imp' && ids.length && seatOf(g, ids[0]).role === 'mayor') return '镇长夜里要死时，可以换别人死，由你决定';
  return '';
}

/** 做完一步。act 为空 = 跳过。 */
export function finishStep(r, step, act) {
  const g = r.game;
  if (g.phase !== 'night' || g.done[step.id]) return r; // 连点两下 / 两台设备同时点
  snap(g, step.id);
  if (step.id === 'scarletwoman') tellHeir(r); // 跳过也得告诉她，不然她不知道自己是恶魔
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

const KILLERS = ['po', 'shabaloth', 'zombuul', 'godfather', 'assassin', 'moonchild', 'imp'];
const CAUSE = { 祖母: '孙子死了，跟着死', 赌徒: '猜错了角色', 修补匠: '你决定他今晚死', 造谣者: '造谣者说对了', 月之子: '被月之子选中', 普卡: '普卡的毒发作了' };
/** 天亮前要核对的人：会死的、被攻击但活下来的、要复活的，都带上原因。 */
export function dawnRows(g) {
  const rows = [];
  g.seats.forEach(s => {
    if (s.dead) { if (s.rem.some(m => markText(m) === '复活')) rows.push({ id: s.id, dead: true, why: '教授让他复活' }); return; }
    const marks = s.rem.filter(m => markText(m) === '死亡');
    const why = marks.map(m => (m === '死亡' ? '你标记了死亡' : m === '小恶魔:死亡' && isDemon(s) ? '小恶魔选了自己，位置传给了爪牙' : CAUSE[m.split(':')[0]] || `被${m.split(':')[0]}攻击`));
    const lives = whyLives(g, s.id).map(w => w.why);
    if (marks.length) { rows.push({ id: s.id, why: why.join('，'), doubt: guarded(g, [s.id]).length ? lives.join('，') : '' }); return; }
    const hit = g.chats.filter(m => m.kind === 'wake' && m.night === g.night && m.phase === 'night' && m.answered && !m.expired && KILLERS.includes(m.step) && m.answer?.seats?.includes(s.id)).pop();
    if (!hit) return;
    const by = g.seats.find(x => x.role === hit.step), off = by && offOf(g, by);
    rows.push({ id: s.id, why: `被${ROLE[hit.step].name}攻击，${off ? `但${ROLE[hit.step].name}${off}了` : lives.length ? `但${lives.join('，')}` : '你没有标记死亡'}` });
  });
  return rows;
}

export const REMINDER_GROUPS = g => {
  const inPlay = inPlayOf(g);
  return ROLES.filter(r => inPlay.has(r.id) && r.reminders.length)
    .map(r => ({ id: r.id, name: r.name, marks: [...new Set(r.reminders)].map(m => `${r.name}:${m}`) }));
};

