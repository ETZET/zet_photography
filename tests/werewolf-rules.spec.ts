/**
 * 双身份狼人 rules engine, no browser: seer checks by 阵营, 金刚狼 hiding, illegal deals.
 *
 *   npx playwright test tests/werewolf-rules.spec.ts
 */
import { test, expect } from '@playwright/test';
import * as W from '../src/games/werewolf/wolfRules.js';

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}` }));

/** An 8-player 村规金宝宝 game in the night, with hands set by hand (seat order p1..p8). */
function villageGame(hands: string[][]) {
  const rules = W.presetRules('village');
  const cfg = { ...W.effectiveConfig(8, { rules }), timeScale: 0 };
  let g: any;
  // keep dealing until there is a 金刚狼 (a real shuffle: some deals), then overwrite the hands
  for (let i = 0; i < 200 && !g?.seats.some((id: string) => W.isJgl(g, id)); i++) g = W.newGame(players(8), cfg);
  g.seats.forEach((id: string, i: number) => { g.hands[id].cards = hands[i]; });
  g.step = 'night';
  g.night = 2;
  g.acts = { guard: null, wolves: {}, aim: {}, seer: null, kill: null, save: false, poison: null, witchDone: false, double: null, doubleKill: false, forced: false };
  return g;
}
const HANDS = [
  ['seer', 'villager'],   // p1 预言家
  ['wolf', 'wolf'],       // p2 金刚狼
  ['wolf', 'villager'],   // p3 普通狼, 狼牌在上
  ['villager', 'villager'], // p4 金宝宝
  ['witch', 'villager'],
  ['hunter', 'villager'],
  ['guard', 'villager'],
  ['villager', 'villager'],
];

test('验阵营: 狼牌已出局的普通狼还是狼人阵营，验出狼人', () => {
  const g = villageGame(HANDS);
  expect(W.seerSeesWolf(g, 'p3')).toBe(true);
  g.dead.p3 = 1; // 狼牌那条命没了，只剩村民牌
  expect(W.isWolfCamp(g, 'p3')).toBe(true);
  expect(W.seerSeesWolf(g, 'p3')).toBe(true);
});

test('村规: 金刚狼永远验成好人，亮过一张狼牌也一样', () => {
  const g = villageGame(HANDS);
  expect(W.seerSeesWolf(g, 'p2')).toBe(false);
  g.dead.p2 = 1;
  expect(W.canDouble(g, 'p2')).toBe(false); // 一刀两命没了
  expect(W.seerSeesWolf(g, 'p2')).toBe(false); // 隐身还在
  expect(W.seerSeesWolf(g, 'p4')).toBe(false);
});

test('预言家一晚只能验一个人', () => {
  const g = villageGame(HANDS);
  W.seerAct(g, 'p1', 'p3'); // 守卫和狼还没行动，夜晚没结束
  expect(g.step).toBe('night');
  expect(() => W.seerAct(g, 'p1', 'p2')).toThrow('今晚已经查验过了');
  expect(g.seerLog.filter((l: any) => l.night === g.night)).toHaveLength(1);
});

test('发不出合规手牌的牌组不开局（不会硬发一副违规的牌）', () => {
  // 金刚狼关掉时 4 张狼牌分给 4 个人，5 人里只剩 1 个纯好人：怎么洗都不合规
  const rules = { ...W.DEFAULT_RULES, win: 'baby', doubleWolf: 'no' };
  const cfg = { wolves: 4, gods: ['seer', 'witch', 'hunter', 'guard'], auto: false, rules };
  expect(W.buildDeck(5, cfg).error).toBeUndefined();
  expect(() => W.newGame(players(5), cfg)).toThrow('发不出合规的手牌');
});

test('金刚狼没有「一半机会」了：旧房间的设置当成像线下洗牌一样随机', () => {
  expect(W.VARIANTS.find(v => v.key === 'doubleWolf')!.opts.map(o => o[0])).toEqual(['no', 'maybe', 'force']);
  expect(W.rulesOf({ rules: { doubleWolf: 'half' } }).doubleWolf).toBe('maybe');
  expect(W.effectiveConfig(8, { rules: { ...W.presetRules('village'), doubleWolf: 'half' } }).rules.doubleWolf).toBe('maybe');
});
