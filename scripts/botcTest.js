/* global process */
// 血染钟楼 rules tests + a full-game fuzz.
//   npx tsx scripts/botcTest.js [games=500]
import * as R from '../src/games/botc/botcRules';
import { ROLES, ROLE, randomPick, ORDER } from '../src/games/botc/roles';
import { WAKE } from '../src/games/botc/wake';
import { dawnGuess, finishStep, planStep, sendDemonInfo } from '../src/games/botc/nightActs';

let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.error('FAIL', msg); } };
const throws = (fn, msg) => { let t = false; try { fn(); } catch { t = true; } ok(t, msg); };

function room(roles) {
  const r = { code: 'TEST', hostId: 'h', players: [{ id: 'h', name: 'DM' }, ...roles.map((_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }))], config: { picked: roles, shift: 1 } };
  R.startGame(r);
  roles.forEach((id, i) => { const s = r.game.seats[i]; s.role = id; if (id === 'lunatic') s.shown = roles.find(x => ROLE[x].team === 'demon'); else delete s.shown; });
  r.game.bluffs = R.goodNotInPlay(r.game.seats).slice(0, 3);
  return r;
}
const step = (r, id) => R.stepsOf(r.game).find(s => s.id === id);
const seat = (r, n) => r.game.seats[n - 1];
const SEVEN = ['grandmother', 'po', 'godfather', 'lunatic', 'chambermaid', 'innkeeper', 'courtier'];

// --- setup
{
  const r = room(SEVEN);
  ok(R.stepsOf(r.game).map(s => s.id).join() === 'dusk,minioninfo,lunatic,demoninfo,courtier,godfather,grandmother,chambermaid,dawn', 'first night order');
  const s = { hostId: 'h', players: [{ id: 'h' }, ...SEVEN.map((_, i) => ({ id: `p${i}`, name: 'x' }))], config: { picked: SEVEN, shift: 1 } };
  R.startGame(s);
  const lun = s.game.seats.find(x => x.role === 'lunatic');
  ok(lun.shown === 'po', 'lunatic is shown a demon from the very start');
  throws(() => R.startGame({ hostId: 'h', players: s.players, config: { picked: SEVEN.slice(1) } }), 'wrong counts rejected');
  ok(ORDER.other.every(id => ROLE[id] || ['dusk', 'dawn'].includes(id)), 'order ids exist');
}
// --- night deaths stay private until dawn
{
  const r = room(SEVEN), g = r.game;
  R.dawn(r, []); R.dusk(r);
  ok(g.night === 2 && g.phase === 'night', 'night 2');
  const st = step(r, 'po');
  ok(planStep(g, st).state === 'wake', 'po must be woken');
  R.wake(r, 'p2', 'po', 'po');
  ok(R.popupFor(g, 'p2')?.role === 'po', 'demon phone pops');
  ok(!R.popupFor(g, 'p1'), 'other phones stay quiet');
  R.answerPick(r, 'p2', R.popupFor(g, 'p2').id, ['p5']);
  const plan = planStep(g, st);
  ok(plan.state === 'answer' && plan.acts[0].main, 'answer shown to storyteller');
  finishStep(r, st, plan.acts[0]);
  ok(!seat(r, 5).dead && R.hasMark(seat(r, 5), '死亡'), 'only marked at night');
  ok(g.log.every(l => l.pub || l.phase === 'night'), 'night lines are private');
  ok(!g.log.some(l => l.pub && l.t.includes('选了')), 'choices never public');
  const guess = dawnGuess(g);
  ok(guess.died.join() === 'p5', 'dawn preselects');
  R.dawn(r, guess.died, guess.back);
  ok(seat(r, 5).dead && !R.hasMark(seat(r, 5), '死亡'), 'dead at dawn, mark cleared');
  ok(g.log[0].pub && !ROLES.some(x => g.log[0].t.includes(x.name)), 'public death line has no role');
}
// --- votes
{
  const r = room(SEVEN), g = r.game;
  R.dawn(r, ['p5']);
  ok(R.threshold(g) === 3, 'half of 6 alive');
  throws(() => R.nominate(r, 'p5', 'p1'), 'dead cannot nominate');
  R.nominate(r, 'p1', 'p6');
  ok(!!g.vote, 'nomination starts the vote at once');
  throws(() => R.nominate(r, 'p2', 'p3'), 'one vote at a time');
  R.cancelVote(r);
  ok(!g.vote && !g.noms.by.length && !g.noms.of.length, 'cancel gives the nomination back');
  R.nominate(r, 'p1', 'p6');
  ['p1', 'p3', 'p4'].forEach(p => R.raiseHand(r, p, true));
  R.raiseHand(r, 'p3', true);
  ok(g.vote.yes.length === 3, 'no double hands');
  R.closeVote(r);
  ok(g.block.id === 'p6' && R.votesNeeded(g) === 4, '6 on the block, next needs 4');
  throws(() => R.nominate(r, 'p1', 'p2'), 'nominate once a day');
  throws(() => R.nominate(r, 'p2', 'p6'), 'nominated once a day');
  R.nominate(r, 'p3', 'p2');
  ['p1', 'p3', 'p7', 'p5'].forEach(p => R.raiseHand(r, p, true));
  R.closeVote(r);
  ok(g.block.id === 'p2', '2 replaces 6');
  ok(!seat(r, 5).ghost, 'ghost vote spent');
  R.nominate(r, 'p4', 'p7');
  throws(() => R.raiseHand(r, 'p5', true), 'no second ghost vote');
  ['p1', 'p2', 'p3', 'p4'].forEach(p => R.raiseHand(r, p, true));
  R.closeVote(r);
  ok(g.block.id === null && g.block.votes === 4, 'tie clears the block');
  R.execute(r, true);
  ok(!g.executed, 'nobody to execute after a tie');
  R.nominate(r, 'p6', 'p3');
  ['p1', 'p2', 'p3', 'p4', 'p6'].forEach(p => R.raiseHand(r, p, true));
  R.closeVote(r); R.execute(r, false);
  ok(g.executed && !seat(r, 3).dead, 'executed but survives');
  throws(() => R.nominate(r, 'p2', 'p4'), 'no nominations after execution');
}
// --- po charge, pukka, exorcist, professor, courtier, lunatic
{
  const r = room(SEVEN), g = r.game;
  R.dawn(r, []); R.dusk(r);
  R.wake(r, 'p2', 'po', 'po');
  R.answerPick(r, 'p2', R.popupFor(g, 'p2').id, [], { skip: '不选（蓄力）' });
  R.dawn(r, []); R.dusk(r);
  R.wake(r, 'p2', 'po', 'po');
  ok(R.popupFor(g, 'p2').role === 'po3', 'charged po picks three');
  R.answerPick(r, 'p2', R.popupFor(g, 'p2').id, ['p1', 'p3', 'p5']);
  R.dawn(r, []); R.dusk(r); R.wake(r, 'p2', 'po', 'po');
  ok(R.popupFor(g, 'p2').role === 'po', 'back to one');

  const l = room(SEVEN); R.dawn(l, []); R.dusk(l);
  R.wake(l, 'p4', 'po', 'lunatic');
  R.answerPick(l, 'p4', R.popupFor(l.game, 'p4').id, ['p3']);
  const st = step(l, 'lunatic');
  finishStep(l, st, planStep(l.game, st).acts[0]);
  ok(R.popupFor(l.game, 'p2')?.lines[0].seats[0] === 'p3', 'demon learns the lunatic pick');

  const p = room(['exorcist', 'professor', 'sailor', 'courtier', 'fool', 'assassin', 'pukka']), q = p.game;
  R.wake(p, 'p7', 'pukka', 'pukka'); R.answerPick(p, 'p7', R.popupFor(q, 'p7').id, ['p1']);
  finishStep(p, step(p, 'pukka'), planStep(q, step(p, 'pukka')).acts[0]);
  R.wake(p, 'p4', 'courtier', 'courtier'); R.answerPick(p, 'p4', R.popupFor(q, 'p4').id, [], { roles: ['sailor'] });
  finishStep(p, step(p, 'courtier'), planStep(q, step(p, 'courtier')).acts[0]);
  ok(seat(p, 3).rem.includes('侍臣:醉酒 3'), 'courtier drunk 3');
  R.dawn(p, []); R.dusk(p);
  ok(seat(p, 3).rem.includes('侍臣:醉酒 2'), 'counts down at dusk');
  R.wake(p, 'p7', 'pukka', 'pukka'); R.answerPick(p, 'p7', R.popupFor(q, 'p7').id, ['p2']);
  finishStep(p, step(p, 'pukka'), planStep(q, step(p, 'pukka')).acts[0]);
  ok(dawnGuess(q).died.join() === 'p1' && R.hasMark(seat(p, 2), '中毒') && !R.hasMark(seat(p, 1), '中毒'), 'pukka: previous dies');
  R.dawn(p, ['p1']); R.dusk(p);
  R.wake(p, 'p2', 'professor', 'professor'); R.answerPick(p, 'p2', R.popupFor(q, 'p2').id, ['p1']);
  finishStep(p, step(p, 'professor'), planStep(q, step(p, 'professor')).acts[0]);
  ok(seat(p, 1).dead && dawnGuess(q).back.join() === 'p1', 'revived only at dawn');
  R.dawn(p, [], ['p1']);
  ok(!seat(p, 1).dead, 'alive again'); R.dusk(p);
  R.wake(p, 'p1', 'exorcist', 'exorcist'); R.answerPick(p, 'p1', R.popupFor(q, 'p1').id, ['p7']);
  finishStep(p, step(p, 'exorcist'), planStep(q, step(p, 'exorcist')).acts[0]);
  ok(q.done.pukka === 'skip', 'exorcised demon does not act');
  R.dawn(p, []); R.dusk(p); R.wake(p, 'p1', 'exorcist', 'exorcist');
  ok(R.popupFor(q, 'p1').ban.join() === 'p7', 'exorcist cannot repeat');
}
// --- channel privacy
{
  const r = room(SEVEN);
  ok(!R.canSee(r, 'p2', 'evil'), 'evil chat closed at first');
  finishStep(r, step(r, 'minioninfo'), planStep(r.game, step(r, 'minioninfo')).acts[0]);
  ok(R.canSee(r, 'p2', 'evil') && R.canSee(r, 'p3', 'evil'), 'open for evil');
  ok(!R.canSee(r, 'p4', 'evil') && !R.canSee(r, 'p1', 'evil'), 'lunatic and good stay out');
  ok(!R.canSee(r, 'h', R.pmKey('p1', 'p2')), 'storyteller cannot read private chats');
}

// --- fuzz: random legal games through the same functions the UI calls
const rnd = a => a[Math.floor(Math.random() * a.length)];
const GAMES = Number(process.argv[2] || 500);
for (let k = 0; k < GAMES; k++) {
  const n = 5 + (k % 11);
  const pick = randomPick(n);
  const r = { code: 'F', hostId: 'h', players: [{ id: 'h', name: 'DM' }, ...Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }))], config: { picked: pick.roles, shift: pick.shift } };
  R.startGame(r);
  const g = r.game;
  for (let turn = 0; turn < 12 && !g.result; turn++) {
    for (let guard = 0; ; guard++) {
      if (guard > 60) { ok(false, `night loop stuck ${g.done}`); break; }
      const st = R.curStep(g);
      ok(st, 'night always ends with dawn');
      if (!st || st.id === 'dawn') break;
      if (st.id === 'demoninfo') { sendDemonInfo(r); finishStep(r, st, {}); continue; }
      let plan = planStep(g, st);
      if (plan.state === 'wake' && !plan.hint) {
        const role = plan.holder.shown || plan.holder.role;
        R.wake(r, plan.holder.id, role, st.id);
        const m = g.chats[g.chats.length - 1], spec = WAKE[m.role];
        const pool = g.seats.filter(s => (spec.who === 'alive' ? !s.dead : spec.who === 'dead' ? s.dead : true) && !(spec.notSelf && s.id === plan.holder.id) && !m.ban.includes(s.id));
        if (pool.length < spec.seats || (spec.skip && Math.random() < 0.3)) R.answerPick(r, plan.holder.id, m.id, [], { skip: spec.skip || '跳过' });
        else R.answerPick(r, plan.holder.id, m.id, [...pool].sort(() => Math.random() - 0.5).slice(0, spec.seats).map(s => s.id), { roles: spec.role ? [rnd(ROLES).id] : [] });
        plan = planStep(g, st);
        ok(plan.state === 'answer', `answered ${st.id}: ${plan.state}`);
      }
      ok(plan.hint || plan.acts.length || plan.state === 'wait', `no buttons for ${st.id} ${plan.state}`);
      finishStep(r, st, plan.hint || plan.state === 'wait' ? null : rnd(plan.acts));
    }
    const d = dawnGuess(g); R.dawn(r, d.died, d.back);
    for (let v = 0; v < 3; v++) {
      const by = rnd(g.seats).id, of = rnd(g.seats).id;
      if (R.nominateError(g, by, of)) continue;
      R.nominate(r, by, of);
      g.seats.filter(R.canVote).forEach(s => { if (Math.random() < 0.6) R.raiseHand(r, s.id, true); });
      R.closeVote(r);
    }
    R.execute(r, Math.random() < 0.85);
    const e = R.endHint(g);
    if (e) R.finish(r, e.winner, e.why); else R.dusk(r);
  }
  ok(JSON.stringify(r).length < 350_000, 'room fits a DynamoDB row');
}
console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
