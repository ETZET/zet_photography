/**
 * 双身份狼人: what one phone shows must match what the rules are about to do.
 * One real page plays seat 1; the other seats are driven straight through the store.
 *
 *   npx playwright test tests/werewolf-truth.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, actionTimeout: 8000 });

const OUT = 'test-results/ww-truth';
const NIGHT = "R.settleNight(g, Infinity);";
type Spec = { hands: string[][]; rules?: Record<string, string>; then?: string };
const stage = (p: Page, spec: Spec) => p.evaluate(async s => { const m = await import('/tests/wwStage.js'); await m.stage(s); }, spec);
/** Run engine calls on the live game: `R`, `g`, `ids`. */
const run = (p: Page, code: string) => p.evaluate(async c => {
  const R = await import('/src/games/werewolf/wolfRules.js');
  const { roomStore } = await import('/src/games/avalon/roomStore.js');
  // eslint-disable-next-line no-new-func
  await roomStore.update((window as any).__room.code, (r: any) => { new Function('R', 'g', 'ids', c)(R, r.game, r.game.seats); return r; });
}, code);
const tap = (p: Page, i: number) => p.getByTestId(`seat-玩家${i}`).click();
const shot = async (p: Page, name: string) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${name}.png` }); };

async function open(p: Page, n = 6) {
  await p.goto('/game/werewolf?local=1');
  await p.getByTestId('name-input').fill('玩家1');
  await p.getByRole('button', { name: '创建房间' }).click();
  await expect(p.getByTestId('room-code')).toBeVisible();
  await p.evaluate(async k => {
    const { roomStore } = await import('/src/games/avalon/roomStore.js');
    await roomStore.update((window as any).__room.code, (r: any) => { for (let i = 2; i <= k; i++) r.players.push({ id: `x${i}`, name: `玩家${i}`, joinedAt: Date.now() }); return r; });
  }, n);
}
const V = ['villager', 'villager'];

test('女巫：轮到她之前不说「不用行动」；同一人又刀又毒，预览是出局', async ({ page: p }) => {
  await open(p);
  await stage(p, { hands: [['witch', 'villager'], ['wolf', 'villager'], V, ['guard', 'villager'], ['wolf', 'hunter'], V] });
  await expect(p.getByTestId('night-panel')).toContainText('最后轮到你');
  await shot(p, 'witch-wait');
  await run(p, "R.guardAct(g, ids[3], ids[3]); R.wolfAct(g, ids[1], ids[2]); R.wolfAct(g, ids[4], ids[2]);");
  await expect(p.getByTestId('night-panel')).toContainText('没人救就还剩 1 条');
  await expect(p.getByTestId('night-panel')).toContainText('用解药他反而会掉命');
  await shot(p, 'witch');
  await p.getByTestId('witch-poison').click();
  await tap(p, 3);
  await expect(p.getByTestId('outcome')).toContainText('会出局');
  await tap(p, 6);
  await expect(p.getByTestId('outcome')).toContainText('还剩 1 条');
});

test('隐狼守卫：守完人，刀人那一页不会预选刚守的人', async ({ page: p }) => {
  await open(p);
  await stage(p, { hands: [['guard', 'wolf'], ['wolf', 'villager'], V, ['witch', 'villager'], ['seer', 'villager'], V], rules: { wake: 'all' } });
  await tap(p, 3);
  await expect(p.getByTestId('night-panel')).toContainText('女巫也救他的话，他还是会掉命');
  await shot(p, 'guard');
  await p.getByTestId('guard-act').click();
  await expect(p.getByTestId('wolf-kill')).toBeDisabled();
  await tap(p, 3);
  await p.getByTestId('wolf-kill').click();
  await run(p, "R.wolfAct(g, ids[1], ids[2]);");
  await expect(p.getByTestId('night-panel')).toContainText('等其他人行动完就出刀');
});

test('改成弃票以后，页面显示弃票', async ({ page: p }) => {
  await open(p);
  await stage(p, { hands: [V, ['wolf', 'villager'], V, ['witch', 'villager'], ['seer', 'wolf'], ['hunter', 'villager']],
    then: `R.seerAct(g, ids[4], ids[0]); R.wolfAct(g, ids[1], ids[2]); R.witchAct(g, ids[3], { save: true }); ${NIGHT} R.startVote(g);` });
  await tap(p, 2);
  await p.getByTestId('vote-go').click();
  await expect(p.getByTestId('action-panel')).toContainText('你投了');
  await p.getByTestId('vote-skip').click();
  await expect(p.getByTestId('action-panel')).toContainText('弃票');
  await expect(p.getByTestId('vote-go')).toHaveCount(0);
});

test('警长兼猎人：交完警徽，枪口不会预先对着新警长', async ({ page: p }) => {
  await open(p);
  await stage(p, { hands: [['villager', 'hunter'], ['wolf', 'villager'], V, ['witch', 'villager'], ['seer', 'villager'], ['wolf', 'villager']],
    then: `g.dead[ids[0]] = 1; g.sheriff = ids[0]; g.elected = true; R.seerAct(g, ids[4], ids[2]); R.wolfAct(g, ids[1], ids[0]); R.wolfAct(g, ids[5], ids[0]); R.witchAct(g, ids[3], {}); ${NIGHT}` });
  await p.getByTestId('close-dawn').click();
  await tap(p, 3);
  await p.getByTestId('badge-pass').click();
  await expect(p.getByTestId('badge-reveal')).toContainText('玩家3');
  await shot(p, 'badge');
  await p.getByTestId('close-badge').click();
  await p.getByTestId('see-loss').click();
  await expect(p.getByTestId('hunter-shoot')).toBeDisabled();
});

test('公告一条一条来，夜里结束也先公布死讯；翻着规则页时轮到我会自动收起', async ({ page: p }) => {
  await open(p);
  const hands = [['hunter', 'villager'], ['wolf', 'villager'], V, ['witch', 'villager'], ['seer', 'villager'], ['wolf', 'villager']];
  // someone else is still confirming: the shot waits behind the dawn news
  await stage(p, { hands: [V, ['wolf', 'villager'], ['hunter', 'villager'], ['witch', 'villager'], ['seer', 'villager'], ['wolf', 'villager']],
    then: `R.seerAct(g, ids[4], ids[2]); R.wolfAct(g, ids[1], ids[2]); R.wolfAct(g, ids[5], ids[2]); R.witchAct(g, ids[3], {}); ${NIGHT} R.ackLoss(g, ids[2], { shoot: ids[1] });` });
  await expect(p.getByTestId('dawn-reveal')).toBeVisible();
  await expect(p.getByTestId('shot-reveal')).toHaveCount(0);
  await p.getByTestId('close-dawn').click();
  await expect(p.getByTestId('shot-reveal')).toBeVisible();
  await p.getByTestId('close-shot').click();
  await p.getByTestId('open-rules').click();
  await run(p, "R.ackLoss(g, ids[1]); g.speak.order = [ids[0], ...g.speak.order.filter(x => x !== ids[0])]; g.speak.at = 0;");
  await expect(p.getByTestId('speak-done')).toBeVisible();
  await expect(p.getByTestId('rules-sheet')).toHaveCount(0);
  // the last god card falls at night
  await stage(p, { hands, then: `g.dead[ids[3]] = 2; g.dead[ids[4]] = 2; g.potions.save = false; R.wolfAct(g, ids[1], ids[0]); R.wolfAct(g, ids[5], ids[0]); ${NIGHT}` });
  await expect(p.getByTestId('winner')).toBeVisible();
  await expect(p.getByTestId('dawn-reveal')).toContainText('掉了 1 条命');
  await shot(p, 'end-dawn');
  await p.getByTestId('close-dawn').click();
  await expect(p.getByText('狼人手里的村民牌不算')).toBeVisible();
});

test('选出警长要公布；丘比特排牌时写明第一晚行动', async ({ page: p }) => {
  await open(p, 8);
  const hands = [['villager', 'cupid'], ['wolf', 'villager'], V, ['witch', 'villager'], ['seer', 'villager'], ['wolf', 'villager'], V, V];
  await p.evaluate(async h => { const m = await import('/tests/wwStage.js'); await m.stage({ hands: h, rules: { cupid: 'yes' }, lock: false }); }, hands);
  await expect(p.getByTestId('arrange-cards')).toContainText('第一晚连情侣');
  await stage(p, { hands, rules: { sheriff: 'yes' }, then: `R.seerAct(g, ids[4], ids[2]); R.wolfAct(g, ids[1], ids[2]); R.wolfAct(g, ids[5], ids[2]); R.witchAct(g, ids[3], {}); ${NIGHT}
    ids.forEach(id => R.electSign(g, id, id === ids[2] || id === ids[3])); R.electStartVote(g, true); R.electVoters(g).forEach((v, i) => R.electVote(g, v, i < 4 ? ids[2] : ids[3]));` });
  await expect(p.getByTestId('sheriff-reveal')).toContainText('当选警长');
  await shot(p, 'sheriff');
  await p.getByTestId('close-sheriff').click();
  await expect(p.getByTestId('dawn-reveal')).toBeVisible();
});
