// 每个角色被叫醒时，玩家手机上要做的选择。
// seats: 选几名玩家；who: 'alive' | 'dead' | 'any'；notSelf；role: 同时选几个角色；skip: 可以不用能力（按钮文字）
// 没有条目的角色晚上不用自己选（信息由说书人发卡，或者是被动能力）。
export const WAKE = {
  sailor: { prompt: '选择一名存活玩家：你或他之一醉酒', seats: 1, who: 'alive' },
  chambermaid: { prompt: '选择除你以外的两名存活玩家', seats: 2, who: 'alive', notSelf: true },
  exorcist: { prompt: '选择一名玩家（不能和上次相同）', seats: 1, who: 'any' },
  innkeeper: { prompt: '选择两名玩家：他们今晚不会死亡', seats: 2, who: 'any' },
  gambler: { prompt: '选择一名玩家，并猜他的角色', seats: 1, who: 'any', role: 1 },
  courtier: { prompt: '选择一个角色：在场的话会醉酒三天三夜', seats: 0, role: 1, skip: '今晚不用' },
  professor: { prompt: '选择一名死亡玩家：是镇民就复活', seats: 1, who: 'dead', skip: '今晚不用' },
  godfather: { prompt: '今天有外来者死亡：选择一名玩家，他死亡', seats: 1, who: 'any' },
  devilsadvocate: { prompt: '选择一名存活玩家（不能和昨晚相同）：明天他被处决不会死', seats: 1, who: 'alive' },
  assassin: { prompt: '选择一名玩家：他死亡，任何保护都无效', seats: 1, who: 'any', skip: '今晚不用' },
  moonchild: { prompt: '你死了：公开选择一名存活玩家', seats: 1, who: 'alive', notSelf: true },
  zombuul: { prompt: '今天没有人死亡：选择一名玩家，他死亡', seats: 1, who: 'any' },
  pukka: { prompt: '选择一名玩家：他中毒（上一个中毒的人死亡）', seats: 1, who: 'any' },
  shabaloth: { prompt: '选择两名玩家：他们死亡', seats: 2, who: 'any' },
  po: { prompt: '选择一名玩家：他死亡。也可以不选，下次选三名', seats: 1, who: 'any', skip: '不选（蓄力）' },
  // 暗流涌动
  poisoner: { prompt: '选择一名玩家：他今晚和明天中毒', seats: 1, who: 'any' },
  fortuneteller: { prompt: '选择两名玩家：你会得知其中有没有恶魔', seats: 2, who: 'any' },
  monk: { prompt: '选择除你以外的一名玩家：今晚恶魔杀不死他', seats: 1, who: 'any', notSelf: true },
  ravenkeeper: { prompt: '你死了：选择一名玩家，你会得知他的角色', seats: 1, who: 'any' },
  butler: { prompt: '选择一名玩家做主人：明天只有他投票时你才能投票', seats: 1, who: 'any', notSelf: true },
  imp: { prompt: '选择一名玩家：他死亡。选自己的话，一名爪牙会接替你', seats: 1, who: 'any' },
  po3: { prompt: '你上次没有选：选择三名玩家，他们死亡', seats: 3, who: 'any' },
};

/** 被叫醒的人按哪个角色出卡（疯子按他以为的恶魔，酒鬼按他以为的镇民）。 */
export const wakeRoleOf = seat => seat.shown || seat.role;
