/* global process */
// 血染钟楼 rules tests + a full-game fuzz.
//   npx tsx scripts/botcTest.js [games=500]
import * as R from '../src/games/botc/botcRules';
import { ROLES, ROLE, randomPick, rolesOf, SCRIPTS } from '../src/games/botc/roles';
import { WAKE } from '../src/games/botc/wake';
import { dawnGuess, dawnRows, finishStep, noteFor, pairFor, planStep, sendDemonInfo } from '../src/games/botc/nightActs';

let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.error('FAIL', msg); } };
const throws = (fn, msg) => { let t = false; try { fn(); } catch { t = true; } ok(t, msg); };

function room(roles) {
  const r = { code: 'TEST', hostId: 'h', players: [{ id: 'h', name: 'DM' }, ...roles.map((_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }))], config: (p => ({ picked: p.roles, shift: p.shift }))(randomPick(roles.length)) }; // 先合法开局，再换成要测的角色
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
  ok(SCRIPTS.bmr.order.other.every(id => ROLE[id] || ['dusk', 'dawn'].includes(id)), 'order ids exist');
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
  seat(p, 2).rem = []; // 解毒，不然教授的能力不生效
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

// --- what a phone shows must match what that player should believe
const next = r => { R.dawn(r, []); R.dusk(r); };
const pick = (r, p, role, st, seats, extra) => { R.wake(r, p, role, st); R.answerPick(r, p, R.popupFor(r.game, p).id, seats, extra); return planStep(r.game, step(r, st)); };
const mainOf = plan => plan.acts.find(a => a.main);
{ // the lunatic lives the same first night as the demon
  const r = room(SEVEN), g = r.game;
  for (const id of ['minioninfo', 'lunatic']) finishStep(r, step(r, id), planStep(g, step(r, id)).acts[0]);
  sendDemonInfo(r);
  const inbox = p => g.chats.filter(m => R.canSee(r, p, m.ch) && !m.ch.startsWith('pm:'));
  const lun = inbox('p4');
  ok(!JSON.stringify(lun.map(({ lines, text, role }) => ({ lines, text, role }))).match(/疯子|lunatic/), 'nothing on the lunatic phone says lunatic');
  const labels = p => inbox(p).filter(m => m.lines).flatMap(m => m.lines.map(l => l.label));
  ok(labels('p4').join() === labels('p2').filter(l => !l.startsWith('疯子')).join(), 'same info labels as the demon');
  ok(R.canSee(r, 'p4', 'fake:p4') && !R.canSee(r, 'p4', 'evil') && !R.canSee(r, 'p3', 'fake:p4') && !R.canSee(r, 'p2', 'fake:p4'), 'lunatic has his own fake chat, nobody else sees it');
  ok(g.fakeEvil.mates.length === 1 && g.fakeEvil.mates[0] !== 'p2', 'as many fake minions as real ones, never the real demon');
}
{ // under 7 players nobody gets evil info, so the lunatic must not either
  const r = room(['grandmother', 'sailor', 'fool', 'lunatic', 'godfather', 'po']);
  const plan = planStep(r.game, step(r, 'lunatic'));
  finishStep(r, step(r, 'lunatic'), plan.acts[0]);
  ok(!r.game.fakeEvil && !r.game.chats.length, 'no fake info in small games');
}
{ // a lunatic who thinks he is the Pukka acts on night 1: fake info first, then the pick
  const r = room(['grandmother', 'pukka', 'godfather', 'lunatic', 'chambermaid', 'innkeeper', 'courtier']), g = r.game, st = step(r, 'lunatic');
  const a = planStep(g, st).acts[0]; ok(a.keep, 'info does not finish the step'); a.run(r);
  ok(g.fakeEvil && planStep(g, st).state === 'wake', 'then he is woken');
  R.ackInfo(r, 'p4', R.popupFor(g, 'p4').id);
  const plan = pick(r, 'p4', 'pukka', 'lunatic', ['p1']); finishStep(r, st, mainOf(plan));
  ok(!dawnGuess(g).died.length && !R.hasMark(seat(r, 1), '中毒') && R.popupFor(g, 'p2').lines[0].label.includes('疯子'), 'his pick only tells the demon');
}
{ // drunk / poisoned: nothing happens by default, and the player is not told
  const r = room(SEVEN), g = r.game; next(r);
  R.mark(g, 'p2', '侍臣:醉酒 3');
  const plan = pick(r, 'p2', 'po', 'po', ['p5']);
  ok(plan.off === '醉酒' && mainOf(plan).label.includes('不生效'), 'drunk demon does nothing by default');
  finishStep(r, step(r, 'po'), mainOf(plan));
  ok(!dawnGuess(g).died.length, 'nobody dies'); ok(!R.popupFor(g, 'p2'), 'demon is not told');
}
{ // killed earlier tonight → not woken later tonight
  const r = room(SEVEN), g = r.game; next(r);
  const plan = pick(r, 'p2', 'po', 'po', ['p5']); finishStep(r, step(r, 'po'), mainOf(plan));
  ok(planStep(g, step(r, 'chambermaid')).hint.includes('已经死了'), 'dead chambermaid is not woken');
}
{ // protection
  const r = room(['innkeeper', 'shabaloth', 'assassin', 'sailor', 'fool', 'tealady', 'professor']), g = r.game; next(r);
  R.mark(g, 'p1', '旅店老板:保护');
  ok(R.whyLives(g, 'p5').some(w => w.why.includes('茶艺师')) && R.teaSafe(g, 'p7'), 'tea lady protects good neighbours');
  R.mark(g, 'p6', '醉酒'); ok(!R.teaSafe(g, 'p7'), 'not when drunk');
  let plan = pick(r, 'p2', 'shabaloth', 'shabaloth', ['p1', 'p7']);
  ok(planStep(g, step(r, 'shabaloth')) && mainOf(plan).label.includes('7 号'), 'only the unprotected one');
  finishStep(r, step(r, 'shabaloth'), mainOf(plan));
  plan = pick(r, 'p3', 'assassin', 'assassin', ['p4']); ok(mainOf(plan).label.startsWith('标记死亡'), 'assassin ignores the sailor');
  // 重做：后面的标记撤掉
  finishStep(r, step(r, 'assassin'), mainOf(plan));
  R.redoStep(r, 'shabaloth');
  ok(!dawnGuess(g).died.length && !g.done.shabaloth && !g.done.assassin && !seat(r, 3).rem.length && seat(r, 1).rem.length === 1, 'redo rolls the marks back');
  ok(planStep(g, step(r, 'shabaloth')).state === 'wake', 'and asks again');
}
{ // goon
  const r = room(['goon', 'po', 'godfather', 'sailor', 'fool', 'gambler', 'professor']), g = r.game; next(r);
  pick(r, 'p4', 'sailor', 'sailor', ['p1']); ok(R.offOf(g, seat(r, 4)) === '醉酒' && !R.isEvil(seat(r, 1)), 'sailor picked the goon first: drunk, goon stays good');
  pick(r, 'p2', 'po', 'po', ['p1']); ok(!R.offOf(g, seat(r, 2)) && !R.isEvil(seat(r, 1)), 'only the first one');
  next(r); const plan = pick(r, 'p2', 'po', 'po', ['p1']);
  ok(R.isEvil(seat(r, 1)) && plan.off && R.popupFor(g, 'p1').lines[0].text === '邪恶', 'goon turns evil and is told');
  ok(!R.canSee({ ...r, game: { ...g, evilOpen: true } }, 'p1', 'evil'), 'but does not learn who is evil');
}
const vote = (r, by, of) => { R.nominate(r, by, of); r.game.seats.filter(R.canVote).forEach(s => R.raiseHand(r, s.id, true)); R.closeVote(r); };
{ // zombuul fakes the first death
  const r = room(['grandmother', 'zombuul', 'godfather', 'sailor', 'fool', 'gambler', 'professor']), g = r.game;
  R.dawn(r, []); vote(r, 'p1', 'p2'); R.execute(r, true);
  ok(seat(r, 2).dead && !R.trulyDead(seat(r, 2)) && !R.endHint(g), 'looks dead, game goes on');
  ok(!g.log.some(l => l.pub && l.t.includes('假死')), 'the public log does not give it away');
  R.dusk(r); R.dawn(r, []); R.dusk(r);
  ok(planStep(g, step(r, 'zombuul')).state === 'wake' && !planStep(g, step(r, 'zombuul')).hint, 'still acts at night');
  R.dawn(r, []); vote(r, 'p1', 'p2'); R.execute(r, true);
  ok(R.trulyDead(seat(r, 2)) && R.endHint(g).winner === 'good', 'second death is real');
}
{ // mastermind
  const mk = () => { const r = room(['grandmother', 'po', 'mastermind', 'minstrel', 'fool', 'gambler', 'professor']); R.dawn(r, []); vote(r, 'p1', 'p2'); R.execute(r, true); return r; };
  let r = mk(); ok(R.endHint(r.game).hold, 'demon executed but the game goes on');
  R.dusk(r); R.dawn(r, []); ok(R.endHint(r.game).hold, 'one more day');
  vote(r, 'p1', 'p6'); R.execute(r, true); ok(R.endHint(r.game).winner === 'evil', 'good executed: evil wins');
  r = mk(); R.dusk(r); R.dawn(r, []); vote(r, 'p1', 'p3'); R.execute(r, true); ok(R.endHint(r.game).winner === 'good', 'evil executed: good wins');
  r = mk(); R.dusk(r); R.dawn(r, []); R.dusk(r); ok(R.endHint(r.game).winner === 'good', 'nobody executed: good wins');
}
{ // minstrel lasts through the next day
  const r = room(['grandmother', 'po', 'godfather', 'minstrel', 'fool', 'gambler', 'professor']), g = r.game;
  R.dawn(r, []); vote(r, 'p1', 'p3'); R.execute(r, true);
  R.dusk(r); ok(R.offOf(g, seat(r, 2)) && !R.offOf(g, seat(r, 4)), 'everyone else drunk');
  R.dawn(r, []); ok(R.offOf(g, seat(r, 2)), 'still drunk next day'); R.dusk(r); ok(!R.offOf(g, seat(r, 2)), 'sober at dusk');
}
{ // slow phones and double taps
  const r = room(SEVEN), g = r.game; R.dawn(r, []);
  R.nominate(r, 'p1', 'p2'); R.closeVote(r); R.nominate(r, 'p3', 'p6');
  throws(() => R.raiseHand(r, 'p4', true, 'p2'), 'a late hand never lands in the next vote');
  R.cancelVote(r); R.dusk(r);
  const st = step(r, 'dusk'); finishStep(r, st, null); const n = g.log.length; finishStep(r, st, { run: x => R.addLog(x.game, { icon: 'g:sun', t: 'x' }) });
  ok(g.log.length === n, 'double tap runs once');
}

// --- fuzz: random legal games through the same functions the UI calls
const rnd = a => a[Math.floor(Math.random() * a.length)];
const GAMES = Number(process.argv[2] || 500);
for (let k = 0; k < GAMES; k++) {
  const n = 5 + (k % 11), script = k % 22 < 11 ? 'bmr' : 'tb';
  const pick = randomPick(n, script);
  const r = { code: 'F', hostId: 'h', players: [{ id: 'h', name: 'DM' }, ...Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }))], config: { script, picked: pick.roles, shift: pick.shift } };
  R.startGame(r);
  const g = r.game;
  ok(g.script === script && [...pick.roles, ...g.bluffs].every(x => ROLE[x].script === script), 'one script only');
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
        else R.answerPick(r, plan.holder.id, m.id, [...pool].sort(() => Math.random() - 0.5).slice(0, spec.seats).map(s => s.id), { roles: spec.role ? [rnd(rolesOf(script)).id] : [] });
        plan = planStep(g, st);
        ok(plan.state === 'answer', `answered ${st.id}: ${plan.state}`);
      }
      ok(plan.hint || plan.acts.length || plan.state === 'wait', `no buttons for ${st.id} ${plan.state}`);
      const acts = plan.acts.filter(a => !a.keep || a.run);
      let act = plan.hint || plan.state === 'wait' ? null : rnd(acts);
      if (act?.label === '换一组') { act.run(r); act = planStep(g, st).acts[0]; }
      finishStep(r, st, act);
    }
    const d = dawnGuess(g); R.dawn(r, d.died, d.back);
    for (let v = 0; v < 3; v++) {
      const by = rnd(g.seats).id, of = rnd(g.seats).id;
      if (R.nominateError(g, by, of)) continue;
      R.nominate(r, by, of);
      g.seats.filter(R.canVote).forEach(s => { if (Math.random() < 0.6) R.raiseHand(r, s.id, true); });
      R.closeVote(r);
      if (Math.random() < 0.2) { R.reopenVote(r); R.closeVote(r); }
    }
    if (script === 'tb') {
      const by = rnd(g.seats).id;
      if (!R.shootError(g, by)) { R.shoot(r, by, rnd(g.seats).id); throws(() => R.nominate(r, rnd(g.seats).id, rnd(g.seats).id), 'no nomination while a shot is pending'); R.endShot(r, R.shotPlan(g).hit); }
    }
    R.execute(r, Math.random() < 0.85);
    const e = R.endHint(g);
    ok(script === 'bmr' || (g.seats.filter(x => x.role === 'imp' && !x.dead).length <= 1 && (e?.winner || g.seats.some(x => x.role === 'imp' && !x.dead))), 'exactly one living imp, or the game is over');
    if (e && !e.hold) R.finish(r, e.winner, e.why); else R.dusk(r);
  }
  ok(JSON.stringify(r).length < 350_000, 'room fits a DynamoDB row');
}
// --- dawn: check → say → sync → take back
{
  const r = room(SEVEN), g = r.game;
  g.night = 2; r.config = null;
  R.mark(g, 'p5', '珀:死亡'); R.mark(g, 'p1', '祖母:死亡'); R.mark(g, 'p1', '旅店老板:保护');
  const rows = dawnRows(g);
  ok(rows.length === 2 && rows.find(x => x.id === 'p5').why === '被珀攻击', 'dawn rows say why');
  ok(rows.find(x => x.id === 'p1').doubt.includes('保护'), 'a protected victim is flagged');
  const was = JSON.stringify(g.seats), logs = g.log.length;
  R.dawn(r, ['p5'], []);
  ok(seat(r, 5).dead && R.canUndoDawn(r.game), 'can be taken back');
  R.undoDawn(r);
  ok(JSON.stringify(r.game.seats) === was && r.game.log.length === logs && r.game.phase === 'night' && r.game.dawn.fix, 'undo restores the night exactly');
  ok(r.game.dawn.died.join() === 'p5', 'the draft is kept');
  R.dawn(r, [], []); R.nominate(r, 'p2', 'p3');
  ok(!R.canUndoDawn(r.game), 'not after a nomination'); throws(() => R.undoDawn(r), 'undo refused');
}
// the moonchild dies at dawn: undo withdraws the question on the phone
{
  const r = room(['moonchild', 'po', 'godfather', 'fool', 'chambermaid', 'innkeeper', 'courtier']);
  R.dawn(r, ['p1'], []); ok(R.popupFor(r.game, 'p1'), 'moonchild asked');
  R.undoDawn(r); ok(!R.popupFor(r.game, 'p1'), 'question withdrawn');
}
// --- a new phone takes the seat over
{
  const r = room(SEVEN), g = r.game;
  R.send(r, 'p3', { ch: R.pmKey('p3', 'p5'), text: 'hi' }); R.show(g, 'p3', [{ seats: ['p3'] }]);
  r.claims = [{ id: 'a-new', name: 'x' }];
  R.takeSeat(r, 'a-new', 'p3');
  ok(r.game.seats[2].id === 'a-new' && r.players[3].id === 'a-new' && !r.claims.length, 'seat moved');
  ok(r.game.chats.some(m => m.ch === R.pmKey('a-new', 'p5')) && R.popupFor(r.game, 'a-new') && !JSON.stringify(r).includes('"p3"'), 'chats follow');
}
// --- a vote closed too early can go on
{
  const r = room(SEVEN); R.dawn(r, ['p6'], []);
  R.nominate(r, 'p1', 'p2'); ['p6', 'p3', 'p4', 'p5'].forEach(id => R.raiseHand(r, id, true));
  const logs = r.game.log.length;
  R.closeVote(r); ok(!seat(r, 6).ghost && r.game.block.id === 'p2' && R.canReopenVote(r.game), 'closed');
  R.reopenVote(r); ok(seat(r, 6).ghost && !r.game.block && r.game.vote.yes.length === 4 && r.game.log.length === logs, 'reopened exactly');
  R.closeVote(r); R.nominate(r, 'p3', 'p4'); R.closeVote(r); R.reopenVote(r);
  ok(r.game.block.id === 'p2', 'the earlier block is kept'); R.closeVote(r);
  R.execute(r, true); ok(!R.canReopenVote(r.game), 'not after an execution'); throws(() => R.reopenVote(r), 'refused');
}
// ================================================================ 暗流涌动
const TB7 = ['washerwoman', 'empath', 'fortuneteller', 'monk', 'imp', 'poisoner', 'soldier'];
const tb = (roles, night = 1) => {
  const p = randomPick(roles.length, 'tb');
  const r = { code: 'T', hostId: 'h', players: [{ id: 'h', name: 'DM' }, ...roles.map((_, i) => ({ id: `p${i + 1}`, name: `玩家${i + 1}` }))], config: { script: 'tb', picked: p.roles, shift: 1 } };
  R.startGame(r);
  roles.forEach((id, i) => { const s = r.game.seats[i]; s.role = id; s.rem = []; delete s.shown; });
  r.game.night = night;
  return r;
};
const dead = (r, ...ns) => ns.forEach(n => { seat(r, n).dead = true; });
const doStep = (r, id, picks, choose = a => a.main) => {
  const st = step(r, id); ok(st, `${id} is on the list`);
  if (picks) { const h = planStep(r.game, st).holder; R.wake(r, h.id, h.shown || h.role, id); R.answerPick(r, h.id, R.popupFor(r.game, h.id).id, picks); }
  const plan = planStep(r.game, st), act = plan.acts.find(choose);
  ok(act, `${id}: ${plan.acts.map(a => a.label)}`);
  finishStep(r, st, act);
  return plan;
};
const told = (r, id) => r.game.chats.filter(m => m.ch === `dm:${id}` && m.kind === 'info').pop()?.lines;
{ // 配置：男爵、酒鬼、干扰项、伪装
  for (let i = 0; i < 300; i++) {
    const n = 5 + (i % 11), p = randomPick(n, 'tb');
    ok(!R.checkPicked(n, p.roles, p.shift), `legal ${n} ${p.roles}`);
    const r = { hostId: 'h', players: [{ id: 'h' }, ...Array.from({ length: n }, (_, j) => ({ id: `p${j}`, name: 'x' }))], config: { script: 'tb', picked: p.roles } };
    R.startGame(r);
    const g = r.game, d = g.seats.find(s => s.role === 'drunk'), red = g.seats.filter(s => s.rem.includes('占卜师:干扰项'));
    ok(!d || (ROLE[d.shown].team === 'town' && !p.roles.includes(d.shown) && !g.bluffs.includes(d.shown)), 'the drunk thinks he is a townsfolk nobody has');
    ok(!g.bluffs.includes('drunk') && g.bluffs.length === 3, 'usable bluffs');
    ok(red.length === (p.roles.includes('fortuneteller') ? 1 : 0) && red.every(s => !R.isEvil(s)), 'one good red herring');
  }
  ok(!R.checkPicked(7, ['chef', 'empath', 'monk', 'saint', 'butler', 'baron', 'imp'], 1), 'baron: 3/2/1/1 for seven');
}
{ // 顺序
  const r = tb(TB7);
  ok(R.stepsOf(r.game).map(s => s.id).join() === 'dusk,minioninfo,demoninfo,poisoner,washerwoman,empath,fortuneteller,dawn', 'tb first night');
  r.game.night = 2;
  ok(R.stepsOf(r.game).map(s => s.id).join() === 'dusk,poisoner,monk,imp,empath,fortuneteller,dawn', 'tb other nights');
}
{ // 首夜信息
  const r = tb(TB7), g = r.game;
  doStep(r, 'poisoner', ['p7']);
  const w = doStep(r, 'washerwoman'), t = told(r, 'p1')[0];
  ok(t.seats.length === 2 && !t.seats.includes('p1') && t.seats.some(x => seat(r, +x.slice(1)).role === t.roles[0]) && ROLE[t.roles[0]].team === 'town', 'washerwoman told the truth');
  ok(w.acts[0].label === planStep(tbSame(r), step(r, 'washerwoman')).acts[0].label, 'the suggestion does not jump between renders');
  doStep(r, 'empath'); ok(told(r, 'p2')[0].text === '0 人', 'empath 0');
  R.mark(g, 'p4', '占卜师:干扰项');
  doStep(r, 'fortuneteller', ['p4', 'p1']); ok(told(r, 'p3')[0].text === '有恶魔', 'red herring reads as demon');
}
function tbSame(r) { return { ...r.game, done: {} }; }
{ // 中毒的信息是假的，而且不会碰巧说中
  for (let i = 0; i < 60; i++) {
    const r = tb(TB7); R.mark(r.game, 'p1', '投毒者:中毒');
    const p = pairFor(r.game, step(r, 'washerwoman'), seat(r, 1));
    ok(p.fake && !p.seats.some(x => seat(r, +x.slice(1)).role === p.role), 'poisoned washerwoman gets something false');
  }
  const r = tb(['librarian', 'chef', 'imp', 'poisoner', 'spy', 'monk', 'mayor']);
  doStep(r, 'librarian'); ok(told(r, 'p1')[0].text === '这局没有外来者', 'no outsiders');
  const c = doStep(r, 'chef'); ok(told(r, 'p2')[0].text === '2 对', 'three evil in a row are two pairs');
  ok(c.note.includes('间谍'), 'the spy may register as good');
  doStep(r, 'spy'); ok(told(r, 'p5')[0].grim.length === 7 && told(r, 'p5')[0].grim[2].role === 'imp', 'spy sees the grimoire');
}
{ // 酒鬼
  const r = tb(['drunk', 'chef', 'imp', 'poisoner', 'recluse', 'monk', 'mayor']); seat(r, 1).shown = 'empath';
  const st = step(r, 'empath'), plan = planStep(r.game, st);
  ok(plan.holder.id === 'p1' && plan.off === '醉酒' && !plan.acts.some(a => a.main), 'the drunk is woken as an empath, no gold answer');
  ok(noteFor(r.game, { id: 'dusk' }).includes('共情者'), 'the storyteller is told what the drunk thinks');
  r.game.night = 2; r.game.executedId = 'p1'; r.game.diedToday = ['p1']; dead(r, 1); seat(r, 2).role = 'undertaker';
  doStep(r, 'undertaker'); ok(told(r, 'p2')[0].roles[0] === 'drunk', 'the undertaker sees the drunk');
}
{ // 共情者跳过死人和今晚刚死的人
  const r = tb(['empath', 'monk', 'imp', 'poisoner', 'chef', 'saint', 'soldier'], 2); dead(r, 2);
  doStep(r, 'empath'); ok(told(r, 'p1')[0].text === '1 人', 'skips the dead');
  const q = tb(['empath', 'monk', 'imp', 'poisoner', 'chef', 'saint', 'soldier'], 2);
  doStep(q, 'imp', ['p2']); doStep(q, 'empath'); ok(told(q, 'p1')[0].text === '1 人', 'skips tonight’s victim');
}
{ // 小恶魔：士兵、僧侣、守鸦人、镇长
  const kill = (r, id) => { const p = doStep(r, 'imp', [id]); return [dawnGuess(r.game).died.join(), p]; };
  ok(kill(tb(TB7, 2), 'p7')[0] === '', 'soldier lives');
  const p = tb(TB7, 2); R.mark(p.game, 'p7', '投毒者:中毒'); ok(kill(p, 'p7')[0] === 'p7', 'a poisoned soldier dies');
  const m = tb(TB7, 2); doStep(m, 'monk', ['p2']); ok(kill(m, 'p2')[0] === '', 'the monk protects');
  R.dawn(m, [], []); ok(!R.hasMark(seat(m, 2), '保护'), 'protection ends at dawn');
  const o = tb(TB7, 2); R.mark(o.game, 'p5', '投毒者:中毒'); ok(kill(o, 'p2')[0] === '', 'a poisoned imp kills nobody');
  const v = tb(['ravenkeeper', 'empath', 'imp', 'poisoner', 'monk', 'chef', 'mayor'], 2);
  ok(planStep(v.game, step(v, 'ravenkeeper')).hint, 'ravenkeeper sleeps unless he dies');
  kill(v, 'p1'); ok(!planStep(v.game, step(v, 'ravenkeeper')).hint, 'now he wakes');
  doStep(v, 'ravenkeeper', ['p3']); ok(told(v, 'p1')[0].roles[0] === 'imp', 'and learns the role');
  const y = tb(['ravenkeeper', 'empath', 'imp', 'poisoner', 'monk', 'chef', 'mayor'], 2);
  const [, plan] = kill(y, 'p7'); ok(plan.acts.some(a => a.tap) && plan.acts.length === 3, 'the mayor can bounce');
}
{ // 传位
  const r = tb(['chef', 'empath', 'imp', 'poisoner', 'monk', 'soldier', 'mayor'], 2), g = r.game;
  R.mark(g, 'p1', '投毒者:中毒');
  doStep(r, 'imp', ['p3']);
  ok(seat(r, 4).role === 'imp' && !seat(r, 1).rem.length && told(r, 'p4')[0].roles[0] === 'imp', 'a minion becomes the imp, his poison ends');
  ok(dawnRows(g)[0].why.includes('传给'), 'dawn explains it');
  R.redoStep(r, 'imp'); ok(seat(r, 4).role === 'poisoner' && !R.hasMark(seat(r, 3), '死亡'), 'redo gives the role back');
  doStep(r, 'imp', ['p3']);
  R.dawn(r, ['p3'], []); ok(!R.endHint(g), 'the game goes on');
  R.dusk(r); ok(planStep(g, step(r, 'imp')).holder.id === 'p4', 'the new imp is the one who wakes');
  const s = tb(['chef', 'empath', 'imp', 'poisoner', 'scarletwoman', 'soldier', 'mayor', 'monk', 'saint', 'virgin'], 2);
  doStep(s, 'imp', ['p3']); ok(seat(s, 5).role === 'imp' && seat(s, 4).role === 'poisoner', 'the scarlet woman goes first');
}
const hang = (r, id) => { r.game.phase = 'day'; r.game.block = { id, votes: 4 }; R.execute(r, true); };
{ // 红唇女郎
  const S = ['chef', 'empath', 'imp', 'scarletwoman', 'monk', 'soldier', 'undertaker'];
  const r = tb(S, 2), g = r.game; hang(r, 'p3');
  ok(seat(r, 4).role === 'imp' && seat(r, 4).shown === 'scarletwoman' && !R.endHint(g), 'she takes over, her phone does not say so yet');
  R.dusk(r); ok(step(r, 'scarletwoman'), 'she is told tonight');
  finishStep(r, step(r, 'scarletwoman'), null);
  ok(!seat(r, 4).shown && told(r, 'p4')[0].roles[0] === 'imp' && !step(r, 'scarletwoman'), 'even when the step is skipped');
  const q = tb(S, 2); dead(q, 1, 2, 5); hang(q, 'p3'); ok(R.endHint(q.game).winner === 'good', 'not with four alive');
  const x = tb(S, 2); R.mark(x.game, 'p4', '投毒者:中毒'); hang(x, 'p3'); ok(R.endHint(x.game).winner === 'good', 'not when poisoned');
}
{ // 圣徒、镇长
  const S = ['saint', 'mayor', 'imp', 'poisoner', 'chef', 'monk', 'soldier'];
  const r = tb(S, 2); hang(r, 'p1'); ok(R.endHint(r.game).winner === 'evil', 'saint executed');
  const q = tb(S, 2); R.mark(q.game, 'p1', '投毒者:中毒'); hang(q, 'p1'); ok(!R.endHint(q.game), 'a poisoned saint is safe to hang');
  const m = tb(S, 3); dead(m, 1, 4, 5, 6); m.game.phase = 'day';
  ok(R.endHint(m.game).hold, 'the mayor is about to win'); R.dusk(m); ok(R.endHint(m.game).winner === 'good', 'the mayor wins');
}
{ // 贞洁者
  const V = ['virgin', 'chef', 'imp', 'spy', 'saint', 'monk', 'soldier'];
  const r = tb(V, 2), g = r.game; g.phase = 'day';
  R.nominate(r, 'p2', 'p1'); ok(g.vote.virgin === 'hit', 'a townsfolk nominated her');
  R.cancelVote(r); ok(!R.hasMark(seat(r, 1), '能力已用'), 'cancelling gives it back');
  R.nominate(r, 'p2', 'p1'); R.virginStrike(r);
  ok(seat(r, 2).dead && g.executed && !seat(r, 1).dead && R.nominateError(g, 'p3', 'p5'), 'the nominator is executed, no more nominations');
  const q = tb(V, 2); q.game.phase = 'day'; R.nominate(q, 'p5', 'p1'); ok(q.game.vote.virgin === 'no' && R.hasMark(seat(q, 1), '能力已用'), 'an outsider uses it up');
  const s = tb(V, 2); s.game.phase = 'day'; R.nominate(s, 'p4', 'p1'); ok(s.game.vote.virgin === 'spy', 'spy: storyteller decides');
}
{ // 猎手
  const S = ['slayer', 'chef', 'imp', 'spy', 'recluse', 'monk', 'soldier'];
  const r = tb(S, 2), g = r.game; g.phase = 'day';
  R.shoot(r, 'p2', 'p3'); ok(!R.shotPlan(g).hit, 'a bluffer does nothing'); R.endShot(r, false);
  throws(() => R.shoot(r, 'p2', 'p3'), 'once per game');
  R.shoot(r, 'p1', 'p3'); ok(R.shotPlan(g).hit, 'the slayer hits'); R.endShot(r, true);
  ok(R.endHint(g).winner === 'good' && !g.executed, 'the demon is dead, nobody was executed');
  ok(g.log.filter(l => l.pub).every(l => !l.t.includes('厨师')), 'public log leaks no role');
  const q = tb(S, 2); q.game.phase = 'day'; R.shoot(q, 'p1', 'p5'); ok(R.shotPlan(q.game).maybe, 'recluse: storyteller decides');
}
{ // 毒到第二天黄昏
  const r = tb(TB7, 2); doStep(r, 'poisoner', ['p7']);
  R.dawn(r, [], []); ok(R.offOf(r.game, seat(r, 7)) === '中毒', 'poisoned all day');
  R.dusk(r); ok(!R.offOf(r.game, seat(r, 7)), 'gone at dusk');
}
console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
