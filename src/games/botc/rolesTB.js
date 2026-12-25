// 暗流涌动 Trouble Brewing 的角色和夜晚顺序。字段的意思见 roles.js。能力是用自己的话写的短说明。
export const TB_ROLES = [
  // ---------- 镇民 ----------
  { id: 'washerwoman', name: '洗衣妇', team: 'town', ability: '首夜，你会得知两名玩家，以及一个镇民角色：他们之中有一人是这个角色。',
    first: '给她看一个在场的镇民角色，和两名玩家（其中一人是他）。', reminders: ['镇民', '错误'] },
  { id: 'librarian', name: '图书管理员', team: 'town', ability: '首夜，你会得知两名玩家，以及一个外来者角色：他们之中有一人是这个角色。如果没有外来者，你会得知这一点。',
    first: '给他看一个在场的外来者角色，和两名玩家（其中一人是他）。', reminders: ['外来者', '错误'] },
  { id: 'investigator', name: '调查员', team: 'town', ability: '首夜，你会得知两名玩家，以及一个爪牙角色：他们之中有一人是这个角色。',
    first: '给他看一个在场的爪牙角色，和两名玩家（其中一人是他）。', reminders: ['爪牙', '错误'] },
  { id: 'chef', name: '厨师', team: 'town', ability: '首夜，你会得知有几对邪恶玩家坐在一起（三人连坐算两对）。',
    first: '告诉他有几对邪恶玩家相邻。', reminders: [] },
  { id: 'empath', name: '共情者', team: 'town', ability: '每个夜晚，你会得知左右最近的两名存活玩家里，有几人是邪恶的。',
    first: '告诉他两边最近的活人里有几个邪恶。', other: '告诉他两边最近的活人里有几个邪恶。', reminders: [] },
  { id: 'fortuneteller', name: '占卜师', team: 'town', ability: '每个夜晚，选择两名玩家：你会得知其中有没有恶魔。有一名善良玩家会一直被你当成恶魔。',
    first: '占卜师选两名玩家，告诉他里面有没有恶魔。', other: '占卜师选两名玩家，告诉他里面有没有恶魔。', reminders: ['干扰项'] },
  { id: 'undertaker', name: '送葬者', team: 'town', ability: '每个夜晚*，你会得知今天白天死于处决的玩家是什么角色。',
    other: '如果今天有人死于处决，给他看那个人的角色。', reminders: [] },
  { id: 'monk', name: '僧侣', team: 'town', ability: '每个夜晚*，选择除你以外的一名玩家：今晚恶魔伤害不了他。',
    other: '僧侣选择一名其他玩家，今晚恶魔杀不死他。', reminders: ['保护'] },
  { id: 'ravenkeeper', name: '守鸦人', team: 'town', ability: '如果你在夜里死亡，你会被唤醒并选择一名玩家：你会得知他的角色。',
    other: '如果守鸦人今晚死亡，叫醒他选一名玩家，给他看那个人的角色。', reminders: [] },
  { id: 'virgin', name: '贞洁者', team: 'town', ability: '你第一次被提名时，如果提名你的人是镇民，他会立刻被处决。', reminders: ['能力已用'] },
  { id: 'slayer', name: '猎手', team: 'town', ability: '每局游戏限一次，在白天公开选择一名玩家：如果他是恶魔，他死亡。', reminders: ['能力已用'] },
  { id: 'soldier', name: '士兵', team: 'town', ability: '恶魔伤害不了你。', reminders: [] },
  { id: 'mayor', name: '镇长', team: 'town', ability: '如果只剩三名玩家存活，而且当天没有人被处决，你的阵营获胜。如果你在夜里要死了，可能会换成别人死。', reminders: [] },
  // ---------- 外来者 ----------
  { id: 'butler', name: '管家', team: 'out', ability: '每个夜晚，选择除你以外的一名玩家做主人：明天白天，只有他投票时你才能投票。',
    first: '管家选择他的主人。', other: '管家选择他的主人。', reminders: ['主人'] },
  { id: 'drunk', name: '酒鬼', team: 'out', ability: '你不知道自己是酒鬼。你以为自己是某个镇民，但那个能力不会生效。', reminders: [] },
  { id: 'recluse', name: '陌客', team: 'out', ability: '别人的能力可能会把你当成邪恶玩家、爪牙或恶魔，哪怕你已经死亡。', reminders: [] },
  { id: 'saint', name: '圣徒', team: 'out', ability: '如果你死于处决，你的阵营落败。', reminders: [] },
  // ---------- 爪牙 ----------
  { id: 'poisoner', name: '投毒者', team: 'minion', ability: '每个夜晚，选择一名玩家：他在今晚和明天白天中毒。',
    first: '投毒者选择一名玩家中毒。', other: '投毒者选择一名玩家中毒。', reminders: ['中毒'] },
  { id: 'spy', name: '间谍', team: 'minion', ability: '每个夜晚，你能看到魔典。别人的能力可能会把你当成善良玩家、镇民或外来者，哪怕你已经死亡。',
    first: '把魔典发到间谍手机上。', other: '把魔典发到间谍手机上。', reminders: [] },
  { id: 'scarletwoman', name: '红唇女郎', team: 'minion', ability: '如果恶魔死亡时还有五名或更多玩家存活，你会变成那个恶魔。',
    other: '她今天变成了小恶魔，告诉她。', reminders: [] },
  { id: 'baron', name: '男爵', team: 'minion', ability: '会有更多外来者在场。[+2 外来者]', reminders: [], setup: true },
  // ---------- 恶魔 ----------
  { id: 'imp', name: '小恶魔', team: 'demon', ability: '每个夜晚*，选择一名玩家：他死亡。如果你选了自己，会有一名爪牙变成新的小恶魔。',
    other: '小恶魔选择一名玩家死亡；选自己的话，一名爪牙接班。', reminders: ['死亡'] },
];

export const TB_FIRST = ['dusk', 'minioninfo', 'demoninfo', 'poisoner', 'spy', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'butler', 'dawn'];
export const TB_OTHER = ['dusk', 'poisoner', 'monk', 'spy', 'scarletwoman', 'imp', 'ravenkeeper', 'undertaker', 'empath', 'fortuneteller', 'butler', 'dawn'];
