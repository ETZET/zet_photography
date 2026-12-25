import { TB_FIRST, TB_OTHER, TB_ROLES } from './rolesTB';

// 角色、配置表、夜晚顺序。这里是「暗月初升」的角色，「暗流涌动」的在 rolesTB.js。
// team: town 镇民 / out 外来者 / minion 爪牙 / demon 恶魔
// first / other: 首夜 / 其他夜晚 的说书人提示（没有就是那晚不叫醒）
// reminders: 魔典上可以放的标记

export const TEAMS = {
  town: { label: '镇民', color: '#4f7df0' },
  out: { label: '外来者', color: '#8fb0ff' },
  minion: { label: '爪牙', color: '#ff8a80' },
  demon: { label: '恶魔', color: '#e04848' },
};

const BMR_ROLES = [
  // ---------- 镇民 ----------
  { id: 'grandmother', name: '祖母', team: 'town', ability: '首夜你会得知一名善良玩家和他的角色。如果恶魔杀死了他，你也会死亡。',
    first: '指向祖母的孙子并展示其角色。', other: '如果孙子今晚被恶魔杀死，祖母也死亡。', reminders: ['孙子'] },
  { id: 'sailor', name: '水手', team: 'town', ability: '每个夜晚，选择一名存活玩家：你或他之一会醉酒直到下个黄昏。你不会死亡。',
    first: '水手选择一名存活玩家，决定谁醉酒。', other: '水手选择一名存活玩家，决定谁醉酒。', reminders: ['醉酒'] },
  { id: 'chambermaid', name: '侍女', team: 'town', ability: '每个夜晚，选择除你以外的两名存活玩家：你会得知他们中有几人今晚因自身能力被唤醒。',
    first: '侍女选两名玩家，告诉她其中几人今晚醒过。', other: '侍女选两名玩家，告诉她其中几人今晚醒过。', reminders: [] },
  { id: 'exorcist', name: '驱魔人', team: 'town', ability: '每个夜晚*，选择一名玩家（与上次不同）：如果你选中了恶魔，他会得知你是驱魔人，但他今晚不会醒来。',
    other: '驱魔人选择一名玩家（不能连续选同一人）。若选中恶魔：唤醒恶魔展示驱魔人，恶魔今晚不行动。', reminders: ['被选择'] },
  { id: 'innkeeper', name: '旅店老板', team: 'town', ability: '每个夜晚*，选择两名玩家：他们今晚不会死亡，但其中一人会醉酒直到下个黄昏。',
    other: '旅店老板选两名玩家保护，你决定其中一人醉酒。', reminders: ['保护', '保护', '醉酒'] },
  { id: 'gambler', name: '赌徒', team: 'town', ability: '每个夜晚*，选择一名玩家并猜测他的角色：如果你猜错了，你会死亡。',
    other: '赌徒选择一名玩家并猜角色，猜错则赌徒死亡。', reminders: ['死亡'] },
  { id: 'gossip', name: '造谣者', team: 'town', ability: '每个白天，你可以公开发表一个声明。如果该声明正确，在当晚会有一名玩家死亡。',
    other: '如果造谣者今天的声明为真，选择一名玩家死亡。', reminders: ['死亡'] },
  { id: 'courtier', name: '侍臣', team: 'town', ability: '每局游戏限一次，在夜晚时，选择一个角色：如果该角色在场，该角色之一会醉酒三天三夜。',
    first: '侍臣可以选一个角色（限一次）。', other: '侍臣可以选一个角色（限一次）。', reminders: ['醉酒 3', '醉酒 2', '醉酒 1', '能力已用'] },
  { id: 'professor', name: '教授', team: 'town', ability: '每局游戏限一次，在夜晚时*，选择一名死亡玩家：如果他是镇民，你会将他起死回生。',
    other: '教授可以选择一名死亡玩家（限一次），是镇民则复活。', reminders: ['复活', '能力已用'] },
  { id: 'minstrel', name: '吟游诗人', team: 'town', ability: '当一名爪牙死于处决时，除了你和旅行者以外的所有其他玩家醉酒直到明天黄昏。',
    reminders: ['全员醉酒'] },
  { id: 'tealady', name: '茶艺师', team: 'town', ability: '如果与你邻近的两名存活玩家是善良的，他们不会死亡。', reminders: ['不会死亡', '不会死亡'] },
  { id: 'pacifist', name: '和平主义者', team: 'town', ability: '被处决的善良玩家可能不会死亡。', reminders: [] },
  { id: 'fool', name: '弄臣', team: 'town', ability: '你第一次将要死亡时，你不会死亡。', reminders: ['能力已用'] },
  // ---------- 外来者 ----------
  { id: 'tinker', name: '修补匠', team: 'out', ability: '你随时可能死亡。', other: '如果你决定修补匠今晚死亡，标记死亡。', reminders: ['死亡'] },
  { id: 'moonchild', name: '月之子', team: 'out', ability: '当你得知你死亡时，你要公开选择一名存活玩家。如果他是善良的，在当晚他会死亡。',
    other: '如果月之子选中的玩家是善良的，他今晚死亡。', reminders: ['死亡'] },
  { id: 'goon', name: '莽夫', team: 'out', ability: '每个夜晚，首个使用其自身能力选择了你的玩家会醉酒直到下个黄昏。你会转变为他的阵营。', reminders: ['醉酒'] },
  { id: 'lunatic', name: '疯子', team: 'out', ability: '你以为你是一个恶魔，但其实你不是。恶魔知道你是疯子以及你在每个夜晚选择了哪些玩家。',
    first: '让疯子以为自己是恶魔（给假爪牙、假伪装），之后告诉真恶魔疯子是谁。', other: '疯子"攻击"；把他的选择告诉真恶魔。', reminders: ['攻击 1', '攻击 2', '攻击 3'],
    note: '人数不足 7 人时没有爪牙/恶魔信息，疯子首夜也只需告知“你是恶魔”。真恶魔每晚得知疯子的选择。' },
  // ---------- 爪牙 ----------
  { id: 'godfather', name: '教父', team: 'minion', ability: '首夜你会得知有哪些外来者角色在场。如果有外来者在白天死亡，你会在当晚被唤醒并且你要选择一名玩家：他死亡。[−1 或 +1 外来者]',
    first: '展示在场的外来者角色。', other: '如果今天有外来者死亡，教父选择一名玩家死亡。', reminders: ['今天外来者死亡', '死亡'], setup: true },
  { id: 'devilsadvocate', name: '魔鬼代言人', team: 'minion', ability: '每个夜晚，选择一名存活玩家（与上个夜晚不同）：如果明天白天他被处决，他不会死亡。',
    first: '魔鬼代言人选择一名存活玩家。', other: '魔鬼代言人选择一名存活玩家（不能连续同一人）。', reminders: ['免于处决'] },
  { id: 'assassin', name: '刺客', team: 'minion', ability: '每局游戏限一次，在夜晚时*，选择一名玩家：他死亡，即使因为任何原因让他不会死亡。',
    other: '刺客可以选择一名玩家（限一次），必定死亡。', reminders: ['死亡', '能力已用'] },
  { id: 'mastermind', name: '主谋', team: 'minion', ability: '如果恶魔死于处决而因此导致游戏结束时，再额外进行一个白天。在那个白天如果有玩家被处决，他的阵营落败。', reminders: [] },
  // ---------- 恶魔 ----------
  { id: 'zombuul', name: '僵怖', team: 'demon', ability: '每个夜晚*，如果今天白天没有人死亡，你要选择一名玩家：他死亡。当你首次死亡后，你仍存活，但会被当作死亡。',
    other: '如果今天白天没人死亡，僵怖选择一名玩家死亡。', reminders: ['今天无人死亡', '死亡'] },
  { id: 'pukka', name: '普卡', team: 'demon', ability: '每个夜晚，选择一名玩家：他中毒。上个因你的能力中毒的玩家会死亡并恢复健康。',
    first: '普卡选择一名玩家：他中毒。', other: '普卡选择一名玩家中毒；之前中毒的那位死亡。', reminders: ['中毒', '死亡'] },
  { id: 'shabaloth', name: '沙巴洛斯', team: 'demon', ability: '每个夜晚*，选择两名玩家：他们死亡。你上个夜晚选择过且当前死亡的玩家之一可能会被你反刍。',
    other: '沙巴洛斯选择两名玩家死亡；你可以让昨晚被杀的一人复活。', reminders: ['死亡', '死亡', '复活'] },
  { id: 'po', name: '珀', team: 'demon', ability: '每个夜晚*，你可以选择一名玩家：他死亡。如果你上次选择时没有选择任何玩家，当晚你要选择三名玩家：他们死亡。',
    other: '珀选择一名玩家，或不选（蓄力）；蓄过力则选三名。', reminders: ['死亡', '死亡', '死亡', '3 次攻击'] },
];

/** 两个剧本的角色放在一起，id 不重复。列给人看时用 rolesOf(script)。 */
export const ROLES = [...BMR_ROLES.map(r => ({ ...r, script: 'bmr' })), ...TB_ROLES.map(r => ({ ...r, script: 'tb' }))];
export const rolesOf = script => ROLES.filter(r => r.script === script);

export const ROLE = Object.fromEntries(ROLES.map(r => [r.id, r]));

// 所有角色都会用到的通用标记
export const GENERIC_REMINDERS = ['醉酒', '中毒', '死亡', '保护', '?'];

// 人数 → [镇民, 外来者, 爪牙, 恶魔]
export const SETUP = {
  5: [3, 0, 1, 1], 6: [3, 1, 1, 1], 7: [5, 0, 1, 1], 8: [5, 1, 1, 1], 9: [5, 2, 1, 1],
  10: [7, 0, 2, 1], 11: [7, 1, 2, 1], 12: [7, 2, 2, 1], 13: [9, 0, 3, 1], 14: [9, 1, 3, 1], 15: [9, 2, 3, 1],
};

const META = {
  dusk: { id: 'dusk', name: '黄昏', meta: true, text: '大家的手机都黑屏了。看一眼标记对不对。' },
  minioninfo: { id: 'minioninfo', name: '爪牙信息', meta: true, text: '让爪牙和恶魔互相认识，并开启他们的密聊。' },
  demoninfo: { id: 'demoninfo', name: '恶魔信息', meta: true, text: '告诉恶魔他的爪牙，再给 3 个不在场的善良角色作伪装。' },
  dawn: { id: 'dawn', name: '黎明', meta: true, text: '公布昨晚死亡的玩家。' },
};

const FIRST = ['dusk', 'minioninfo', 'lunatic', 'demoninfo', 'sailor', 'courtier', 'godfather', 'devilsadvocate', 'pukka', 'grandmother', 'chambermaid', 'dawn'];
const OTHER = ['dusk', 'sailor', 'courtier', 'innkeeper', 'gambler', 'devilsadvocate', 'lunatic', 'exorcist', 'zombuul', 'pukka', 'shabaloth', 'po', 'assassin', 'godfather', 'gossip', 'professor', 'tinker', 'moonchild', 'grandmother', 'chambermaid', 'dawn'];

/** order：整个剧本的行动顺序（给玩家看的，不说谁在场）。 */
export const SCRIPTS = {
  tb: { id: 'tb', name: '暗流涌动', hint: '入门', order: { first: TB_FIRST, other: TB_OTHER } },
  bmr: { id: 'bmr', name: '暗月初升', hint: '进阶，死人多', order: { first: FIRST, other: OTHER } },
};
export const scriptOfRole = id => ROLE[id]?.script || 'bmr';
export const STEP_META = META;

/** 今晚要叫的步骤（只列在场的角色）。 */
export function nightSteps(first, inPlay, playerCount, script = 'bmr') {
  return SCRIPTS[script].order[first ? 'first' : 'other'].flatMap(id => {
    if (META[id]) {
      if ((id === 'minioninfo' || id === 'demoninfo') && playerCount < 7) return [];
      return [META[id]];
    }
    if (!inPlay.has(id)) return [];
    const r = ROLE[id];
    return [{ id, name: r.name, team: r.team, text: first ? r.first : r.other }];
  });
}

/** 这局的 [镇民, 外来者, 爪牙, 恶魔]，考虑教父 ±1、男爵 +2。godfatherShift: -1 | 1 */
export function counts(n, roleIds, godfatherShift = 1) {
  const c = [...(SETUP[n] || SETUP[5])];
  if (roleIds.includes('godfather')) {
    if (c[1] === 0) godfatherShift = 1; c[1] += godfatherShift; c[0] -= godfatherShift; }
  if (roleIds.includes('baron')) { c[1] += 2; c[0] -= 2; }
  if (c[1] < 0) { c[0] += c[1]; c[1] = 0; }
  return c;
}

function shuffle(a, rnd = Math.random) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

const byTeam = (t, script) => rolesOf(script).filter(r => r.team === t).map(r => r.id);

/** 随机选一套合规角色。 */
export function randomPick(n, script = 'bmr') {
  const minions = shuffle(byTeam('minion', script)).slice(0, SETUP[n][2]);
  const demon = shuffle(byTeam('demon', script)).slice(0, 1);
  // 基础外来者为 0 时教父只能 +1
  const shift = SETUP[n][1] === 0 ? 1 : (Math.random() < 0.5 ? -1 : 1);
  const [t, o] = counts(n, minions, shift);
  return { roles: [...shuffle(byTeam('town', script)).slice(0, t), ...shuffle(byTeam('out', script)).slice(0, o), ...minions, ...demon], shift };
}

export const isAlignmentGood = role => !!role && (role.team === 'town' || role.team === 'out');

export { shuffle };
