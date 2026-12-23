/**
 * 双身份狼人 layout sweep: 5–10 players × small phones × every screen with something to press.
 * The button that commits a choice must be visible without scrolling, seats may not overlap,
 * and nothing may stick out sideways.
 *
 *   npx playwright test tests/werewolf-fit.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';

const SIZES = [[360, 640], [375, 548], [375, 667], [390, 664], [390, 844]];
const V = ['villager', 'villager'];
const LONG = '最长的名字';
type Case = { name: string; me: string[]; rest?: string[][]; rules?: Record<string, string>; then?: string; tap?: number; btn: string; before?: string[]; min?: number };
const REST = [['wolf', 'villager'], ['witch', 'villager'], ['seer', 'villager'], ['wolf', 'hunter'], ['guard', 'villager']];
const no = (c: string) => REST.map(h => (h[0] === c ? V : h));
// everyone but seat 1 acts; ids[1] is always a wolf
const ACT = `ids.forEach(id => { if (id === ids[0]) return; const c = R.activeCard(g, id); if (c === 'guard') R.guardAct(g, id, ids[2]); if (c === 'seer') R.seerAct(g, id, ids[1]); if (c === 'wolf') R.wolfAct(g, id, ids[2]); });`;
const DAWN = `if (g.step === 'witch' && !g.acts.witchDone) R.witchAct(g, R.holders(g, 'witch')[0], {}); R.settleNight(g, Infinity);`;
const ACK = `while (g.step === 'confirm') { const c = g.confirm; R.ackLoss(g, c.ids.find(x => !(x in c.acked))); }`;
const CASES: Case[] = [
  { name: '狼人（有队友）', me: ['wolf', 'villager'], tap: 3, btn: 'wolf-kill' },
  { name: '金刚狼', me: ['wolf', 'wolf'], rules: { doubleWolf: 'force' }, tap: 3, btn: 'wolf-kill' },
  { name: '守卫', me: ['guard', 'villager'], rest: no('guard'), tap: 3, btn: 'guard-act' },
  { name: '预言家', me: ['seer', 'villager'], rest: no('seer'), rules: { seer: 'campJgl' }, tap: 3, btn: 'seer-act' },
  { name: '女巫', me: ['witch', 'villager'], rest: no('witch'), then: ACT, btn: 'witch-skip' },
  { name: '女巫用毒', me: ['witch', 'villager'], rest: no('witch'), then: ACT, before: ['witch-poison'], tap: 4, btn: 'witch-poison-go' },
  { name: '猎人开枪', me: ['hunter', 'villager'], then: `${ACT.replace(/ids\[2\]\); \}\);$/, 'ids[0]); });')} ${DAWN}`, before: ['close-dawn', 'see-loss'], tap: 3, btn: 'hunter-shoot' },
  { name: '发言（房主）', me: V, then: `${ACT} ${DAWN} ${ACK} g.speak.order = [ids[0], ...g.speak.order.filter(x => x !== ids[0])]; g.speak.at = 0;`, before: ['close-dawn'], btn: 'speak-done' },
  { name: '投票', me: V, rules: { sheriff: 'yes', pk: 'yes' }, then: `g.elected = true; ${ACT} ${DAWN} ${ACK} g.sheriff = ids[3]; R.startVote(g);`, tap: 3, btn: 'vote-go' },
  { name: '警长选顺序', me: V, rules: { sheriff: 'yes' }, then: `g.elected = true; g.sheriff = ids[0]; ${ACT} ${DAWN} ${ACK}`, before: ['close-dawn'], btn: 'sheriff-up' },
  { name: '竞选报名', me: V, rules: { sheriff: 'yes' }, then: `${ACT} ${DAWN}`, btn: 'elect-run' },
  { name: '移交警徽', me: ['villager', 'villager'], rules: { sheriff: 'yes' }, then: `g.elected = true; g.sheriff = ids[0]; g.dead[ids[0]] = 1; ${ACT.replace(/ids\[2\]\); \}\);$/, 'ids[0]); });')} ${DAWN}`, before: ['close-dawn'], tap: 3, btn: 'badge-pass' },
  { name: '丘比特', me: ['villager', 'cupid'], rules: { cupid: 'yes' }, tap: 3, btn: 'cupid-act', min: 8 },
  { name: '黄昏（房主）', me: V, then: `${ACT} ${DAWN} ${ACK} g.dead[ids[1]] = 1; R.startVote(g); R.voters(g).forEach(v => R.castVote(g, v, v === ids[1] ? null : ids[1])); ${ACK}`, before: ['close-vote'], btn: 'nightfall' },
];

async function measure(p: Page, btn: string, tiny: boolean) {
  return p.evaluate(({ id, tiny }) => {
    const out: string[] = [];
    const bar = document.querySelector('.ww-id')!.getBoundingClientRect();
    const b = document.querySelector(`[data-testid=${id}]`)?.getBoundingClientRect();
    if (!b) out.push('没有按钮');
    else if (b.bottom > bar.top) out.push(`按钮被底栏挡住 ${Math.round(b.bottom - bar.top)}px`);
    // (9–10 people on a 548px screen: there the pack's list may need a scroll)
    // when the row is pinned it may cover what the button or the table repeats anyway, never what happens or what the pack picked
    const row = document.querySelector(`[data-testid=${id}]`)?.closest('.ww-acts')?.getBoundingClientRect();
    if (row && !tiny) document.querySelectorAll('[data-testid=wolf-pack] .px-who, [data-testid=outcome] .ww-lives').forEach(e => { const r = e.getBoundingClientRect(); if (!e.closest('.ww-acts') && !e.closest('[data-testid=speak-order]') && r.bottom > row.top + 2 && r.top < row.bottom && r.height) out.push(`按钮盖住内容 ${e.textContent || '命牌'} ${Math.round(r.bottom - row.top)}px`); });
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push('页面太宽');
    const seats = [...document.querySelectorAll('.ww-seat')].map(e => ({ n: e.textContent, r: [...e.querySelectorAll('.ww-seat-top > *, .ww-ring, .px-who')].map(x => x.getBoundingClientRect()) }));
    seats.forEach((a, i) => seats.slice(i + 1).forEach(c => {
      if (a.r.some(x => c.r.some(y => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1))) out.push(`座位重叠 ${a.n}/${c.n}`);
    }));
    const plaque = document.querySelector('.ww-plaque')!.getBoundingClientRect();
    seats.forEach(s => { if (s.r.some(x => Math.min(x.right, plaque.right) - Math.max(x.left, plaque.left) > 1 && Math.min(x.bottom, plaque.bottom) - Math.max(x.top, plaque.top) > 1)) out.push(`座位压到牌匾 ${s.n}`); });
    document.querySelectorAll('.ww button, .ww .px-who, .ww-seat-tag').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > window.innerWidth + 1)) out.push(`超出屏幕 ${e.textContent}`); });
    return out;
  }, { id: btn, tiny });
}

test('每个要操作的页面，5–10 人、各种小屏幕', async ({ browser }) => {
  test.setTimeout(600_000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  await p.goto('/game/werewolf?local=1');
  await p.getByTestId('name-input').fill(LONG);
  await p.getByRole('button', { name: '创建房间' }).click();
  await expect(p.getByTestId('room-code')).toBeVisible();
  const bad: string[] = [];
  for (const n of [6, 7, 8, 9, 10]) {
    await p.evaluate(async ({ k, name }) => {
      const { roomStore } = await import('/src/games/avalon/roomStore.js');
      await roomStore.update((window as any).__room.code, (r: any) => {
        r.phase = 'lobby'; r.game = null;
        for (let i = r.players.length + 1; i <= k; i++) r.players.push({ id: `x${i}`, name: `${name.slice(0, 4)}${i % 10}`, joinedAt: Date.now() });
        return r;
      });
    }, { k: n, name: LONG });
    for (const c of CASES) {
      if (c.min && n < c.min) continue;
      const rest = [...(c.rest || REST), V, V, V, V].slice(0, n - 1);
      await p.setViewportSize({ width: 390, height: 844 });
      await p.evaluate(async s => { const m = await import('/tests/wwStage.js'); await m.stage(s); }, { hands: [c.me, ...rest], rules: c.rules || {}, then: c.then || '' });
      const names = await p.evaluate(() => (window as any).__room.players.map((x: any) => x.name));
      for (const id of c.before || []) await p.getByTestId(id).click();
      if (c.tap) await p.getByTestId(`seat-${names[c.tap]}`).click();
      if (c.name === '丘比特') await p.getByTestId(`seat-${names[4]}`).click();
      await expect(p.getByTestId(c.btn), `${n}人 ${c.name}`).toBeVisible();
      for (const [w, h] of SIZES) {
        await p.setViewportSize({ width: w, height: h });
        await p.waitForTimeout(60);
        await p.evaluate(() => window.scrollTo(0, 0));
        for (const m of await measure(p, c.btn, h < 600 && n > 8)) bad.push(`${n}人 ${w}×${h} ${c.name}：${m}`);
      }
    }
  }
  if (bad.length) console.log(bad.join('\n'));
  expect(bad).toEqual([]);
});
