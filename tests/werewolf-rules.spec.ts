/**
 * 双身份狼人 rules engine, no browser: seer checks by 阵营, 金刚狼 hiding, illegal deals.
 *
 *   npx playwright test tests/werewolf-rules.spec.ts
 */
import { test, expect } from '@playwright/test';
import * as W from '../src/games/werewolf/wolfRules.js';
import { narrate } from '../src/games/werewolf/narrate.js';
import { newsNow } from '../src/games/werewolf/facts.js';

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

// ------------------------------------------------ what players are told vs what happened ---
/** A standard game waiting on night 1; hands in seat order. */
function game(hands: string[][], rules: Record<string, string> = {}) {
  const full: any = { ...W.DEFAULT_RULES, ...rules };
  const cfg = { ...W.effectiveConfig(hands.length, { auto: true, rules: { ...full, cupid: 'no', win: 'side' } }), timeScale: 0 };
  const g: any = W.newGame(players(hands.length), cfg);
  g.rules = full;
  g.seats.forEach((id: string, i: number) => { g.hands[id] = { cards: hands[i], locked: false }; });
  g.goodGodsAtStart = W.score(g).gods;
  g.seats.forEach((id: string) => W.lockCards(g, id));
  return g;
}
const TABLE = [
  ['hunter', 'villager'], // p1
  ['wolf', 'villager'],   // p2
  ['witch', 'villager'],  // p3
  ['villager', 'seer'],   // p4
  ['villager', 'wolf'],   // p5
  ['villager', 'villager'],
];
const dawn = (g: any) => { g.settleAt = 0; W.settleNight(g); };
const seat = (id: string) => `${id.slice(1)}号`;
const spoken = (g: any) => narrate(g, { seat }).map((c: any) => [c.say].flat().join('')).join('\n');

test('确认过一次又被猎人打中：再收到一次提示，猎人不能再开第二枪', () => {
  const g = game(TABLE);
  W.wolfAct(g, 'p2', 'p1');
  W.witchAct(g, 'p3', { poison: 'p4' });
  dawn(g);
  W.ackLoss(g, 'p4'); // p4 掉第一条命，看完了
  W.ackLoss(g, 'p1', { shoot: 'p4' }); // 猎人又打掉 p4 最后一条
  expect(W.isAlive(g, 'p4')).toBe(false);
  expect(g.step).toBe('confirm');
  expect('p4' in g.confirm.acked).toBe(false);
  expect(g.confirm.hunter).toBe(null);
  W.ackLoss(g, 'p4');
  expect(g.step).toBe('day');
  expect(g.speak.order[0]).toBe('p4'); // 白天被打出局，有遗言
});

test('确认过的警长又被打出局：先移交警徽才继续', () => {
  const g = game(TABLE);
  g.sheriff = 'p4';
  W.wolfAct(g, 'p2', 'p1');
  W.witchAct(g, 'p3', { poison: 'p4' });
  dawn(g);
  W.ackLoss(g, 'p4');
  W.ackLoss(g, 'p1', { shoot: 'p4' });
  expect(() => W.ackLoss(g, 'p4')).toThrow('先决定警徽');
  W.passBadge(g, 'p4', 'p6');
  W.ackLoss(g, 'p4');
  expect(g.sheriff).toBe('p6');
  expect(g.step).toBe('day');
});

test('猎人打死自己的情侣：自己殉情也有提示，不会再问一次开枪', () => {
  const g = game(TABLE);
  g.lovers = ['p1', 'p4'];
  W.wolfAct(g, 'p2', 'p1');
  W.witchAct(g, 'p3', { poison: 'p4' });
  dawn(g);
  W.ackLoss(g, 'p1', { shoot: 'p4' });
  expect(W.isAlive(g, 'p1')).toBe(false);
  expect('p1' in g.confirm.acked).toBe(false);
  expect(() => W.ackLoss(g, 'p1', { shoot: 'p6' })).toThrow('你不能开枪');
  W.ackLoss(g, 'p1');
  W.ackLoss(g, 'p4');
  expect(g.speak.order.slice(0, 2).sort()).toEqual(['p1', 'p4']);
});

test('白天殉情的人也有遗言', () => {
  const g = game(TABLE);
  g.lovers = ['p4', 'p6'];
  W.wolfAct(g, 'p2', 'p4');
  W.witchAct(g, 'p3', {});
  dawn(g);
  W.ackLoss(g, 'p4');
  W.startVote(g);
  g.seats.forEach((id: string) => W.castVote(g, id, id === 'p4' || id === 'p6' ? null : 'p4'));
  expect(g.step).toBe('confirm');
  g.confirm.ids.forEach((id: string) => W.ackLoss(g, id));
  expect(g.dusk.order).toEqual(['p4', 'p6']);
});

test('说完和「下一位」同时点，不会跳过下一个人', () => {
  const g = game(TABLE);
  W.wolfAct(g, 'p2', 'p6');
  W.witchAct(g, 'p3', { save: true });
  dawn(g);
  const [a, b] = g.speak.order;
  W.nextSpeaker(g, a, false, Date.now(), a);
  W.nextSpeaker(g, 'p1', true, Date.now(), a); // 房主晚了一步
  expect(W.speakerNow(g)).toBe(b);
});

test('旁白：掉一条命不说成出局，开枪也会念', () => {
  const g = game(TABLE);
  W.wolfAct(g, 'p2', 'p1');
  W.witchAct(g, 'p3', {});
  dawn(g);
  expect(spoken(g)).toContain('1号失去了一条命，还剩一条');
  W.ackLoss(g, 'p1', { shoot: 'p6' });
  expect(spoken(g)).toContain('有人开枪，6号失去了一条命，还剩一条');
  W.ackLoss(g, 'p6');
  W.startVote(g);
  g.seats.forEach((id: string) => W.castVote(g, id, id === 'p6' ? null : 'p6'));
  expect(spoken(g)).toContain('6号失去最后一条命，出局');
  expect(spoken(g)).not.toContain('投票出局');
});

test('公告按发生顺序排，投票后不再重放早上的消息', () => {
  const g = game(TABLE);
  W.wolfAct(g, 'p2', 'p1');
  W.witchAct(g, 'p3', {});
  dawn(g);
  W.ackLoss(g, 'p1', { shoot: 'p6' });
  const kinds = () => newsNow(g).map((i: number) => g.log[i].type);
  expect(kinds()).toEqual(['night', 'shot']);
  W.ackLoss(g, 'p6');
  W.startVote(g);
  expect(kinds()).toEqual([]);
  g.seats.forEach((id: string) => W.castVote(g, id, null));
  expect(kinds()).toEqual(['vote']);
});
