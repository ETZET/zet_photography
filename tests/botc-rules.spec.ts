/**
 * 血染钟楼 rule scenarios from the per-role audit (runs the real rule code in the browser).
 *   npx playwright test tests/botc-rules.spec.ts
 */
import { test, expect } from '@playwright/test';

test('血染钟楼 per-role rule scenarios', async ({ page: p }) => {
  await p.goto('/game?local=1');
const res: any = await p.evaluate(async () => {
    const R = await import('/src/games/botc/botcRules.js');
    const N = await import('/src/games/botc/nightActs.js');
    const out = {};
    const mk = (roles, extra = {}) => {
      const r = { hostId: 'H', players: [{ id: 'H', name: 'DM' }, ...roles.map((x, i) => ({ id: 'p' + i, name: 'P' + i }))], config: { picked: roles, shift: 1 } };
      r.config.picked = roles;
      // bypass setup checks: build game by hand
      r.game = { seats: roles.map((role, i) => ({ id: 'p' + i, name: 'P' + i, role, dead: false, ghost: true, rem: [], ...(extra[role] || {}) })), bluffs: [], night: 2, phase: 'night', done: {}, last: {}, poReady: {}, log: [], chats: [], vote: null, noms: { by: [], of: [] }, block: null, executed: false, diedToday: [], lastNight: null, result: null };
      return r;
    };
    const step = (g, id) => R.stepsOf(g).find(s => s.id === id);
    const answer = (r, seatId, stepId, role, seats, extra) => { R.wake(r, seatId, role, stepId); const req = r.game.chats.filter(m => m.kind === 'wake').pop(); R.answerPick(r, seatId, req.id, seats, extra); };
    const runMain = (r, st) => { const plan = N.planStep(r.game, st); const a = plan.acts.find(x => x.main) || plan.acts[0]; N.finishStep(r, st, a); return plan.acts.map(x => x.label); };
    const dmMsgs = (r, id) => r.game.chats.filter(m => m.ch === 'dm:' + id && m.kind === 'info').map(m => JSON.stringify(m.lines));
    // 1 exorcist catches pukka; previous poison victim still dies
    { const r = mk(['exorcist', 'pukka', 'sailor', 'chambermaid', 'innkeeper', 'gambler', 'assassin']); r.game.seats[3].rem.push('普卡:中毒');
      answer(r, 'p0', 'exorcist', 'exorcist', ['p1']); runMain(r, step(r.game, 'exorcist'));
      out.pukkaExorcised = { victimMarks: r.game.seats[3].rem, pukkaSkipped: r.game.done.pukka }; }
    // 2 lunatic (thinks po) skips -> demon told
    { const r = mk(['lunatic', 'po', 'sailor', 'chambermaid', 'innkeeper', 'gambler', 'assassin'], { lunatic: { shown: 'po' } });
      answer(r, 'p0', 'lunatic', 'po', [], { skip: '不选（蓄力）' }); const labels = runMain(r, step(r.game, 'lunatic'));
      out.lunaticSkip = { labels, demonGot: dmMsgs(r, 'p1') }; }
    // 3 innkeeper makes himself drunk -> no protection
    { const r = mk(['innkeeper', 'po', 'sailor', 'chambermaid', 'fool', 'gambler', 'assassin']);
      answer(r, 'p0', 'innkeeper', 'innkeeper', ['p0', 'p2']); const plan = N.planStep(r.game, step(r.game, 'innkeeper'));
      const self = plan.acts.find(a => a.label.includes('自己')); N.finishStep(r, step(r.game, 'innkeeper'), self);
      out.innSelf = { labels: plan.acts.map(a => a.label), p0: r.game.seats[0].rem, p2: r.game.seats[2].rem }; }
    // 4 six players with lunatic, night 1: demon told who the lunatic is
    { const r = mk(['lunatic', 'imp', 'sailor', 'chambermaid', 'goon', 'godfather'].map(x => x === 'imp' ? 'zombuul' : x), { lunatic: { shown: 'zombuul' } }); r.game.night = 1;
      const labels = runMain(r, step(r.game, 'lunatic')); out.lunaticSmall = { labels, demonGot: dmMsgs(r, 'p1') }; }
    // 5 courtier used -> not woken
    { const r = mk(['courtier', 'po', 'sailor', 'chambermaid', 'fool', 'gambler', 'assassin']); r.game.seats[0].rem.push('侍臣:能力已用');
      out.courtierUsed = { canWake: N.canWakeAt(r.game, step(r.game, 'courtier'), r.game.seats[0]), hint: N.skipHint(r.game, step(r.game, 'courtier')) }; }
    // 6 real moonchild with fake identity dies -> no card; fake moonchild dies -> card
    { const r = mk(['moonchild', 'po', 'sailor', 'chambermaid', 'fool', 'gambler', 'assassin'], { moonchild: { shown: 'sailor' }, sailor: { shown: 'moonchild' } }); r.game.phase = 'day';
      R.setDead(r, 'p0', true); R.setDead(r, 'p2', true);
      out.moonchild = { realWithFakeCards: r.game.chats.filter(m => m.ch === 'dm:p0').length, fakeMoonCards: r.game.chats.filter(m => m.ch === 'dm:p2' && m.kind === 'wake').map(m => m.role) }; }
    // 7 goon with fake identity picked -> no card, no drunk
    { const r = mk(['sailor', 'po', 'goon', 'chambermaid', 'fool', 'gambler', 'assassin'], { goon: { shown: 'fool' } });
      answer(r, 'p1', 'po', 'po', ['p2']); out.goonFake = { goonCards: r.game.chats.filter(m => m.ch === 'dm:p2').length, poRem: r.game.seats[1].rem }; }
    // 8 bluffs never include the lunatic
    { let bad = 0; for (let i = 0; i < 200; i++) { const r = { hostId: 'H', players: [{ id: 'H' }, ...Array.from({ length: 7 }, (_, k) => ({ id: 'q' + k, name: 'Q' + k }))], config: { picked: ['grandmother', 'sailor', 'chambermaid', 'innkeeper', 'courtier', 'assassin', 'po'], shift: 1 } }; R.startGame(r); if (r.game.bluffs.includes('lunatic')) bad++; } out.bluffLunatic = bad; }
    // 9 pukka picks same target twice -> extra button
    { const r = mk(['pukka', 'po', 'sailor', 'chambermaid', 'fool', 'gambler', 'assassin'].map(x => x === 'po' ? 'exorcist' : x)); r.game.seats[2].rem.push('普卡:中毒');
      answer(r, 'p0', 'pukka', 'pukka', ['p2']); out.pukkaTwice = N.planStep(r.game, step(r.game, 'pukka')).acts.map(a => a.label); }
    // 10 gambler wrong but protected
    { const r = mk(['gambler', 'po', 'sailor', 'chambermaid', 'fool', 'innkeeper', 'assassin']); r.game.seats[0].rem.push('旅店老板:保护');
      answer(r, 'p0', 'gambler', 'gambler', ['p1'], { roles: ['sailor'] }); out.gamblerSafe = N.planStep(r.game, step(r.game, 'gambler')).acts.map(a => a.label); }
    // 11 professor picks a living, not-dying player
    { const r = mk(['professor', 'po', 'sailor', 'chambermaid', 'fool', 'innkeeper', 'assassin']);
      answer(r, 'p0', 'professor', 'professor', ['p2']); out.profAlive = N.planStep(r.game, step(r.game, 'professor')).acts.map(a => a.label); }
    // 12 shabaloth has regurgitate
    { const r = mk(['shabaloth', 'po', 'sailor', 'chambermaid', 'fool', 'innkeeper', 'assassin'].map(x => x === 'po' ? 'exorcist' : x));
      answer(r, 'p0', 'shabaloth', 'shabaloth', ['p2', 'p3']); out.shab = N.planStep(r.game, step(r.game, 'shabaloth')).acts.map(a => a.label); }
    return out;
  });

  expect(res.pukkaExorcised.victimMarks).toContain('普卡:死亡');
  expect(res.lunaticSkip.demonGot.join()).toContain('没有选人');
  expect(res.innSelf.p0).toEqual(['旅店老板:醉酒']);
  expect(res.innSelf.p2).toEqual([]);
  expect(res.lunaticSmall.demonGot.join()).toContain('疯子是');
  expect(res.courtierUsed.canWake).toBe(false);
  expect(res.moonchild).toEqual({ realWithFakeCards: 0, fakeMoonCards: ['moonchild'] });
  expect(res.goonFake).toEqual({ goonCards: 0, poRem: [] });
  expect(res.bluffLunatic).toBe(0);
  expect(res.pukkaTwice.join()).toContain('昨晚的毒也发作');
  expect(res.gamblerSafe[0]).toBe('猜错了，但他有保护');
  expect(res.profAlive).toEqual(['他没死，不生效']);
  expect(res.shab.join()).toContain('反刍');
});
