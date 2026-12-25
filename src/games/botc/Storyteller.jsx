// 说书人：魔典。夜里一次做一步，白天看投票；其余操作都是盖在上面的整页。
import { useEffect, useState } from 'react';
import G from './glyphs';
import { useConfirm } from '../avalon/ui';
import { GENERIC_REMINDERS, ROLE, TEAMS, rolesOf, shuffle } from './roles';
import { RoleIcon } from './icons';
import { WAKE, wakeRoleOf } from './wake';
import {
  aliveCount, canReopenVote, canUndoDawn, canVote, cancelVote, closeVote, curStep, dawn, draftDawn, dusk, endHint, endShot, offOf, execute, finish, goodNotInPlay, isDemon, isEvil, mark, markText,
  noOf, nominate, nominateError, raiseHand, reopenVote, redoStep, scriptOf, seatOf, shotPlan, trulyDead, whyLives, setDead, stepsOf, tagOf, takeSeat, teamOf, threshold, undoDawn, virginStrike, votesNeeded, wake,
} from './botcRules';
import { REMINDER_GROUPS, TELLS, dawnGuess, dawnRows, finishStep, guarded, holderOf, planStep, sendDemonInfo, skipHint } from './nightActs';
import { Bar, More, Nav, Ring, RoleGroups, Screen, Stat, shortName, toneOf } from './parts';
import { ChatList, ShowPicker, Thread, useChannels } from './Chat';
import { LogView, RoleBook, answerText } from './Refs';

const STEP_ICON = { dusk: 'moon', dawn: 'sun', minioninfo: 'evil', demoninfo: 'evil' };
const StepIcon = ({ step, s = 2 }) => (step.meta ? <span style={{ width: 24 * s, textAlign: 'center', flex: 'none' }}><G n={STEP_ICON[step.id]} s={s * 2} /></span> : <RoleIcon id={step.id} scale={s} />);

export default function Storyteller({ room, myId, update, leave, busy }) {
  const g = room.game;
  const [tab, setTab] = useState('grim');
  const [ch, setCh] = useState(null);
  const [over, setOver] = useState(null); // { k: 'steps'|'seat'|'role'|'marks'|'end'|'show', ... }
  const chans = useChannels(room, myId);
  const unread = chans.reduce((a, c) => a + c.unread, 0);
  const act = fn => update(r => { fn(r); return r; });
  const close = () => setOver(null);
  useEffect(() => setOver(null), [g.phase, g.night]);
  const ctx = { room, g, act, busy, update, open: setOver, close, leave, chat: id => { setOver(null); setTab('chat'); setCh(`dm:${id}`); } };
  const go = t => { setTab(t); setCh(null); setOver(null); };

  return (
    <Screen tone={g.phase} data-testid="storyteller">
      {room.claims?.length > 0 && over?.k !== 'claim' && <button className="hrow" data-testid="claim" style={{ flex: 'none', minHeight: 48, padding: '0 14px', textAlign: 'left', background: '#f5c542', color: '#2a1a05' }} onClick={() => setOver({ k: 'claim' })}><span className="grow ell">{room.claims[0].name} 换了手机，想回到座位</span><span>处理</span></button>}
      {over ? <Overlay key={`${over.k}${over.id || ''}`} over={over} {...ctx} /> : ch ? <Thread room={room} myId={myId} update={update} ch={ch} back={() => setCh(null)} /> : <>
        {tab === 'grim' && (g.phase === 'night' ? <Night {...ctx} /> : <Day {...ctx} />)}
        {tab === 'chat' && <ChatList room={room} myId={myId} chans={chans} open={setCh} />}
        {tab === 'roles' && <RoleBook seats={g.seats} script={scriptOf(g)} />}
        {tab === 'log' && <LogView g={g} all />}
        <Nav tab={tab} setTab={go} tabs={[['grim', 'seat', '魔典'], ['chat', 'chat', '聊天', unread], ['roles', 'scroll', '角色'], ['log', 'pen', '记录']]} />
      </>}
    </Screen>
  );
}

function Overlay({ over, ...ctx }) {
  const { g, update, close, act } = ctx;
  if (over.k === 'steps') return <StepList {...ctx} />;
  if (over.k === 'seat') return <SeatPage id={over.id} {...ctx} />;
  if (over.k === 'role') return <ChangeRole id={over.id} tab0={over.tab} {...ctx} />;
  if (over.k === 'marks') return <Marks id={over.id} {...ctx} />;
  if (over.k === 'claim') return <ClaimPage {...ctx} />;
  if (over.k === 'exec') return <ExecPage {...ctx} />;
  if (over.k === 'show') return <ShowPicker g={g} seatId={over.id} update={update} close={close} tag={over.tag} say={over.say} done={over.step ? r => finishStep(r, over.step, {}) : undefined} />;
  return <EndPage {...ctx} act={act} />;
}

const face = s => ({ icon: s.role, bad: isEvil(s), sub: shortName(s.role), subTone: toneOf(s.role), thinks: !!s.shown && s.shown !== s.role, rems: s.rem });

// ---------------------------------------------------------------- 夜晚
function Night(ctx) {
  const { g, act, open, busy } = ctx;
  const [tap, setTap] = useState(null); // 等说书人点一个座位放标记
  const step = curStep(g);
  const stepId = step?.id;
  useEffect(() => setTap(null), [stepId]);
  const title = `第 ${g.night} 夜`, end = endHint(g);
  const bar = <Bar icon="moon" title={title}><Stat label="存活">{aliveCount(g)} / {g.seats.length}</Stat><More onClick={() => open({ k: 'end' })} /></Bar>;
  const over = end && !end.hold && <div className="hrow"><span className="gold grow">{end.why}，可以结束这局了。</span><button className="btn sm go" onClick={() => open({ k: 'end' })}>结束</button></div>;
  if (!step || step.id === 'dawn') return <Dawn bar={bar} {...ctx} />;
  const steps = stepsOf(g);
  const plan = planStep(g, step);
  const { holder, state, acts, hint, off, note } = plan;
  const ans = state === 'answer' ? plan.req.answer : null;
  const chosen = ans?.seats || [];
  const done = a => act(r => finishStep(r, step, a));
  const run = a => {
    if (busy) return; // 上一下还没存好，别连点到下一步
    if (a.tap) setTap(a.tap);
    else if (a.pick) open({ k: 'show', id: a.seat, tag: a.pick, step });
    else if (a.show) open({ k: 'show', id: a.seat, say: a.say, step });
    else if (a.keep) act(a.run);
    else done(a);
  };
  const risky = step.id !== 'assassin' && acts.some(a => a.label.includes('标记死亡')) && step.id !== 'gambler' ? guarded(g, chosen) : [];
  const lunaticWoke = step.id === 'chambermaid' && chosen.some(id => seatOf(g, id).role === 'lunatic');
  const head = (
    <div className="hrow"><span className="gold grow" data-testid="step-no">第 {steps.findIndex(s => s.id === step.id) + 1} 步，共 {steps.length} 步</span>
      <button className="btn sm" data-testid="all-steps" onClick={() => open({ k: 'steps' })}>全部步骤</button></div>
  );
  if (step.id === 'demoninfo') return <>{bar}<DemonInfo g={g} act={act} /><div className="dock">{head}<div className="acts"><button className="btn" onClick={() => done(null)}>跳过</button><button className="btn go grow" data-testid="step-main" onClick={() => act(r => { sendDemonInfo(r); finishStep(r, step, {}); })}>发给恶魔，下一步</button></div></div></>;
  const main = acts.find(a => a.main);
  return (
    <>
      {bar}
      <Ring seats={g.seats} look={s => ({ ...face(s), now: tap ? '' : chosen.includes(s.id) ? '被选' : holder?.id === s.id ? (state === 'wait' ? '在选' : '轮到他') : '' })}
        pick={s => (tap ? done({ run: r => mark(r.game, s.id, tap) }) : open({ k: 'seat', id: s.id }))}>
        {tap ? <><span className="s24">点一个座位</span><span className="dim">标记{markText(tap)}</span><button className="btn sm" onClick={() => setTap(null)}>取消</button></>
          : ans ? <><span className="dim">{holder.name}{ans.skip ? '说' : '选了'}</span>
            {ans.skip ? <span className="s24">{ans.skip}</span> : <><span className="s36 gold">{chosen.map(id => noOf(g, id)).join('、')}{chosen.length ? ' 号' : ''}</span>{chosen.length === 1 && <span>{seatOf(g, chosen[0]).name} · {shortName(seatOf(g, chosen[0]).role)}</span>}{ans.roles.length > 0 && <span className="s24">{chosen.length ? '猜 ' : ''}{ROLE[ans.roles[0]].name}</span>}</>}</>
            : <Bluffs g={g} />}
      </Ring>
      <div className="dock" data-testid="step" data-step={step.id} data-state={state} data-off={off || undefined}>
        {over || head}
        <div className="hrow" style={{ alignItems: 'flex-start' }}><StepIcon step={step} />
          <div className="grow"><div className="s24"><span className={step.meta ? 'gold' : toneOf(step.id)}>{step.name}</span>{holder && ` · ${tagOf(g, holder.id)}`}</div>
            <div style={{ lineHeight: '25px' }}>{hint ? <span className="gold">{hint}，可以跳过。</span> : state === 'wait' ? '他的手机上正在选…' : off ? <span className="gold">他{off}了，能力不生效。{state === 'info' || TELLS.has(step.id) ? '可以给假信息。' : '照常让他选，别让他知道。'}</span> : lunaticWoke ? <span className="gold">选到了疯子，他今晚醒过算不算，由你决定。</span> : risky.length ? <span className="gold">{risky.map(id => `${noOf(g, id)} 号：${whyLives(g, id).map(w => w.why).join('、')}`).join('；')}</span> : step.text}</div>{note && !hint && state !== 'wait' && <div className="gold" style={{ lineHeight: '25px' }}>{note}。</div>}</div></div>
        <div className="acts">
          <button className="btn" data-testid="step-skip" onClick={() => !busy && done(null)}>{state === 'answer' && !off && /标记|醉酒|中毒|死/.test(acts[0]?.label) ? '不标记' : '跳过'}</button>
          {state === 'wake' && <button className={`btn grow ${hint ? '' : 'go'}`} data-testid="step-wake" onClick={() => act(r => wake(r, holder.id, wakeRoleOf(holder), step.id))}><G n="eye" s={3} /><span>叫醒 {holder.name}</span></button>}
          {state === 'wait' && <button className="btn grow" onClick={() => act(r => wake(r, holder.id, wakeRoleOf(holder), step.id))}>重新发一次</button>}
          {acts.map(a => <button key={a.label} className={`btn grow ${a === main && state !== 'wake' ? 'go' : ''}`} data-testid={a === main ? 'step-main' : undefined} onClick={() => run(a)}>{a.label}</button>)}
        </div>
      </div>
    </>
  );
}

function Bluffs({ g }) {
  return <><span className="dim">恶魔的伪装</span><span style={{ display: 'flex', gap: 4 }}>{g.bluffs.map(id => <span key={id} className="bluff"><RoleIcon id={id} scale={1.5} /><span className="s12" style={{ display: 'block' }}>{shortName(id)}</span></span>)}</span></>;
}

function DemonInfo({ g, act }) {
  const demon = g.seats.find(isDemon);
  const swap = k => act(r => {
    const pool = goodNotInPlay(r.game.seats).filter(id => !r.game.bluffs.includes(id));
    if (pool.length) r.game.bluffs[k] = shuffle(pool)[0];
  });
  const line = (label, s, extra) => <div key={s.id} className="row tight"><span className={`tok ${isEvil(s) ? 'bad' : ''}`} style={{ width: 44, height: 44, margin: '0 4px' }}><RoleIcon id={s.role} scale={1.5} /></span><span><span className="dim">{label}</span><br />{tagOf(g, s.id)}{extra}</span></div>;
  return (
    <div className="body">
      <div className="s24">告诉 {demon ? tagOf(g, demon.id) : '恶魔'}</div>
      {g.seats.filter(s => teamOf(s) === 'minion').map(s => line('他的爪牙是', s))}
      {g.seats.filter(s => s.role === 'lunatic').map(s => line('疯子是', s, '，以为自己是恶魔'))}
      <div style={{ background: '#221a3c', padding: 12 }}>
        <div className="dim" style={{ marginBottom: 8 }}>不在场的角色，可以拿来伪装</div>
        <div className="g3">{g.bluffs.map((id, k) => <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 6px', background: '#150f29' }}><RoleIcon id={id} scale={2.5} /><span>{shortName(id)}</span><button className="btn sm w" onClick={() => swap(k)}><G n="swap" />换</button></div>)}</div>
      </div>
    </div>
  );
}

function StepList({ g, act, close }) {
  const confirm = useConfirm();
  const redo = async s => { if (await confirm({ title: `从「${s.name}」重做？`, body: '这一步和后面步骤放的标记都会撤掉，重新来。玩家已经看过的信息收不回来。', ok: '重做', tone: 'danger' })) { act(r => redoStep(r, s.id)); close(); } };
  const steps = stepsOf(g), cur = curStep(g);
  return (
    <>
      <Bar icon="moon" title={`第 ${g.night} 夜的步骤`} close={close} />
      <div className="body" style={{ gap: 6 }}>
        {steps.map((s, i) => {
          const h = holderOf(g, s), d = g.done[s.id], now = s.id === cur?.id;
          const req = h && planStep(g, s).req;
          const note = req?.answered ? `${req.answer.skip ? '' : '选了 '}${answerText(g, req.answer)}` : d === 'skip' ? '跳过了' : skipHint(g, s) || s.text;
          return (
            <button key={s.id} className={`step ${now ? 'now' : d ? 'past' : ''}`} disabled={!d && !now} onClick={() => (d ? redo(s) : close())}>
              <span style={{ width: 28, textAlign: 'center' }}>{d === 'done' ? <G n="check" s={3} /> : d ? '–' : i + 1}</span><StepIcon step={s} s={1.5} />
              <span className="grow"><span className={s.meta ? 'gold' : toneOf(s.id)}>{s.name}</span> {h && tagOf(g, h.id)}<span className={`ell ${now ? '' : 'dim'}`}>{note}</span></span>
            </button>
          );
        })}
        <span className="dim">点做过的步骤可以从那里重做。</span>
      </div>
      <div className="dock last"><button className="btn go w" onClick={close}>回到现在这一步</button></div>
    </>
  );
}

const seg = (on, c) => ({ minHeight: 44, background: on ? (c === 'red' ? '#b92f38' : '#2f7a2a') : '#150f29', color: on ? '#fff' : '#b9addb', boxShadow: `inset 0 0 0 3px ${on ? (c === 'red' ? '#e86a6a' : '#6fd063') : '#3b2f6c'}` });
/** 天亮：先核对，念完再同步到大家手机。 */
function Dawn({ g, act, bar, open, busy }) {
  const guess = dawnGuess(g), { died, back, say, fix } = { ...guess, ...g.dawn };
  const rows = dawnRows(g), listed = new Set(rows.map(x => x.id));
  const flip = (a, x) => (a.includes(x) ? a.filter(y => y !== x) : [...a, x]);
  const set = (k, id, on) => act(r => { const d = { ...dawnGuess(r.game), ...r.game.dawn }; if (d[k].includes(id) !== on) draftDawn(r, { [k]: flip(d[k], id) }, dawnGuess(r.game)); });
  const names = ids => g.seats.filter(s => ids.includes(s.id)).map(s => `${noOf(g, s.id)} 号${s.name}`);
  const ds = names(died), bs = names(back);
  if (say) return (
    <>
      <Bar icon="moon" title="宣布死讯" />
      <div className="body" style={{ justifyContent: 'center', gap: 24, padding: '0 24px' }} data-testid="dawn-words">
        <span className="gold">念给大家听</span>
        <span style={{ fontSize: 36, lineHeight: 1.4 }}>{fix ? '更正一下。' : '天亮了。'}<br />{ds.length ? <>昨晚，{ds.map((n, i) => <span key={n} style={{ display: 'block' }}>{n}{i < ds.length - 1 ? '、' : '死了。'}</span>)}</> : '昨晚没有人死。'}{bs.map(n => <span key={n} style={{ display: 'block' }}>{n}复活了。</span>)}</span>
        <span className="dim">只念这些，别说是怎么死的。</span>
      </div>
      <div className="dock" data-testid="dawn">
        <div className="hrow"><G n="phone" s={3} /><span>大家的手机还没显示死讯</span></div>
        <div className="acts"><button className="btn" onClick={() => act(r => draftDawn(r, { say: false }))}>改名单</button><button className="btn go grow" data-testid="dawn-go" disabled={busy} onClick={() => act(r => { const d = r.game.dawn; if (d) dawn(r, d.died, d.back); })}>念完了，同步到手机</button></div>
      </div>
    </>
  );
  return (
    <>
      {bar}
      <div className="body" data-testid="dawn-check">
        <div className="hrow"><span className="s24 grow">核对昨晚谁死了</span><button className="btn sm" onClick={() => open({ k: 'steps' })}>步骤</button></div>
        {!rows.length && <span className="dim">昨晚没有人被攻击。</span>}
        {rows.map(x => {
          const s = seatOf(g, x.id), k = x.dead ? 'back' : 'died', on = (x.dead ? back : died).includes(x.id), n = noOf(g, x.id);
          return (
            <div key={x.id} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, background: '#221a3c' }}>
              <div className="hrow" style={{ lineHeight: '25px' }}><span className={`tok ${isEvil(s) ? 'bad' : ''}`} style={{ margin: '0 4px' }}><RoleIcon id={s.role} scale={2} /></span><span className="grow"><span className="gold">{n}</span> {s.name} <span className={toneOf(s.role)}>{shortName(s.role)}</span><br />{x.why}{x.doubt && <span className="gold"><br />注意：{x.doubt}</span>}</span></div>
              <div className="g2" style={{ gap: 6 }}>{(x.dead ? [['复活', true, 'green'], ['还是死的', false, 'red']] : [['死亡', true, 'red'], ['活着', false, 'green']]).map(([l, v, c]) => <button key={l} aria-pressed={on === v} data-testid={`dawn-${v ? 'yes' : 'no'}-${n}`} style={seg(on === v, c)} onClick={() => set(k, x.id, v)}>{l}</button>)}</div>
            </div>
          );
        })}
        <span className="dim" style={{ marginTop: 4 }}>还有别人死了或复活？点他</span>
        <div className="g3" style={{ gap: 6 }}>{g.seats.filter(s => !listed.has(s.id)).map(s => { const k = s.dead ? 'back' : 'died', on = (s.dead ? back : died).includes(s.id); return <button key={s.id} className="ell" aria-pressed={on} data-testid={`dawn-other-${noOf(g, s.id)}`} style={{ ...seg(on, s.dead ? 'green' : 'red'), padding: '0 4px' }} onClick={() => set(k, s.id, !on)}>{noOf(g, s.id)} {s.name}{on ? (s.dead ? ' 复活' : ' 死') : s.dead ? '（已死）' : ''}</button>; })}</div>
      </div>
      <div className="dock" data-testid="dawn">
        <span className="s24" aria-live="polite">{[ds.length ? `${ds.join('、')}会死` : '昨晚没有人死', bs.length && `${bs.join('、')}复活`].filter(Boolean).join('，')}</span>
        <span className="dim">{fix ? '大家的手机上写着「更正中」' : '大家的手机还是黑夜，看不到结果'}</span>
        <button className="btn go w" data-testid="dawn-say" onClick={() => act(r => draftDawn(r, { say: true }, dawnGuess(r.game)))}>核对好了，去宣布</button>
      </div>
    </>
  );
}

/** 换了手机或浏览器的人想回来：说书人认出他，指给他原来的座位。 */
function ClaimPage({ room, g, act, close }) {
  const confirm = useConfirm();
  const c = room.claims?.[0];
  if (!c) return <><Bar title="接回座位" close={close} /><div className="body"><span className="dim">没有人在等。</span></div></>;
  const give = async s => { if (await confirm({ title: `让他坐回 ${tagOf(g, s.id)}？`, body: '他会看到这个座位的身份和聊天。原来那台手机会变成旁观。', ok: '是他，接回' })) { act(r => takeSeat(r, c.id, s.id)); close(); } };
  return (
    <>
      <Bar icon="seat" title={`${c.name} 想回来`} close={close} />
      <div className="body"><span style={{ lineHeight: '27px' }}>他换了手机或浏览器。先当面确认是谁，再点他原来的座位。</span>
        <div className="g2" style={{ gap: 6 }}>{g.seats.map((s, i) => <button key={s.id} className="pl" style={{ minHeight: 52 }} data-testid={`claim-${i + 1}`} onClick={() => give(s)}><span className="gold">{i + 1}</span> {s.name}</button>)}</div></div>
      <div className="dock last"><button className="btn w" onClick={() => { act(r => { r.claims = r.claims.filter(x => x.id !== c.id); }); close(); }}>不认识，拒绝</button></div>
    </>
  );
}

// ---------------------------------------------------------------- 白天
function Day({ g, act, open }) {
  const confirm = useConfirm();
  const [by, setBy] = useState(null); // null | '?' | 座位 id：说书人代人提名
  const v = g.vote;
  useEffect(() => { if (v) setBy(null); }, [v]);
  const hint = endHint(g);
  const bl = g.block;
  if (v) {
    const need = votesNeeded(g), n = v.yes.length, ok = n >= need;
    const butler = g.seats.find(s => s.role === 'butler' && !s.dead && v.yes.includes(s.id) && !offOf(g, s)), master = butler && g.seats.find(s => s.rem.includes('管家:主人'));
    const tie = !ok && bl && n === bl.votes && n >= threshold(g);
    return (
      <>
        <Bar icon="scale" title={`${tagOf(g, v.by)} 提名 ${tagOf(g, v.nominee)}`}><button className="btn sm" data-testid="vote-cancel" onClick={async () => { if (await confirm({ title: '取消这次提名？', body: '两个人今天的提名机会都会还回去。', ok: '取消提名', cancel: '继续投票' })) act(cancelVote); }}>取消</button></Bar>
        <Ring seats={g.seats} look={s => ({ ...face(s), hand: v.yes.includes(s.id), now: v.nominee === s.id ? '被提名' : '' })} pick={s => (canVote(s) || v.yes.includes(s.id)) && act(r => raiseHand(r, s.id, !r.game.vote?.yes.includes(s.id), v.nominee))}>
          <span><span className="s72" data-testid="vote-count" style={{ color: ok ? '#8fe084' : undefined }}>{n}</span><span className="s24"> / {need} 票</span></span>
          <span>{ok ? '票数够了' : `还差 ${need - n} 票`}</span><span className="dim opt">玩家自己举手，<br />你也可以帮他点</span>
        </Ring>
        <div className="dock">
          <div className="bar4">{Array.from({ length: need }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</div>
          <span style={{ lineHeight: '25px' }}>{bl?.id ? `台上是 ${tagOf(g, bl.id)}，${bl.votes} 票。` : bl ? `之前平票，要超过 ${bl.votes} 票。` : '台上还没有人。'}</span>
          {master && !v.yes.includes(master.id) && <span className="gold" style={{ lineHeight: '25px' }}>管家举手了，但主人 {tagOf(g, master.id)} 没举，这票不算。点他的座位可以放下。</span>}
          {['hit', 'spy'].includes(v.virgin) && <div className="hrow"><span className="gold grow" style={{ lineHeight: '25px' }}>{v.virgin === 'hit' ? `贞洁者第一次被提名，${noOf(g, v.by)} 号是镇民，要立刻处决。` : `贞洁者第一次被提名。${noOf(g, v.by)} 号是间谍，算不算镇民由你决定。`}</span><button className={`btn sm ${v.virgin === 'hit' ? 'go' : 'red'}`} data-testid="virgin" onClick={() => act(virginStrike)}>处决 {noOf(g, v.by)} 号</button></div>}
          <button className={`btn w ${v.virgin === 'hit' ? '' : 'go'}`} data-testid="vote-close" onClick={() => act(closeVote)}>结束投票，{ok ? `${noOf(g, v.nominee)} 号上台` : tie ? '平票，台上没人' : bl?.id ? `${noOf(g, bl.id)} 号留在台上` : '没有人上台'}</button>
        </div>
      </>
    );
  }
  if (g.shot) {
    const p = shotPlan(g), { by: from, at } = g.shot;
    return (
      <>
        <Bar icon="point" title="有人开枪" />
        <Ring seats={g.seats} look={s => ({ ...face(s), now: s.id === from ? '开枪' : s.id === at ? '目标' : '' })}><span>{tagOf(g, from)}</span><span className="dim">射向</span><span className="s24">{tagOf(g, at)}</span></Ring>
        <div className="dock" data-testid="shot">
          <span style={{ lineHeight: '25px' }}>先当众宣布，再点按钮。<span className="gold">{p.why}。</span></span>
          <div className="acts"><button className={`btn grow ${p.hit ? '' : 'go'}`} data-testid="shot-miss" onClick={() => act(r => endShot(r, false))}>没有事发生</button>{(p.hit || p.maybe) && <button className={`btn grow ${p.hit ? 'go' : 'red'}`} data-testid="shot-hit" onClick={() => act(r => endShot(r, true))}>{noOf(g, at)} 号死亡</button>}</div>
        </div>
      </>
    );
  }
  const picking = by !== null;
  const off = s => (by === '?' ? !!nominateError(g, s.id) : by ? g.noms.of.includes(s.id) : false);
  const night = async () => {
    if (g.executed || await confirm({ title: '不处决，直接入夜？', body: `${bl?.id ? `${tagOf(g, bl.id)} 还在台上。` : '今天没有人被处决。'}入夜后回不到白天。`, ok: '入夜', cancel: '留在白天' })) act(dusk);
  };
  return (
    <>
      <Bar icon="sun" title={`第 ${g.night} 天`}><Stat label="存活">{aliveCount(g)} / {g.seats.length}</Stat><Stat label="处决至少">{threshold(g)} 票</Stat><More onClick={() => open({ k: 'end' })} /></Bar>
      <Ring seats={g.seats} look={s => ({ ...face(s), off: picking && off(s), now: by === s.id ? '提名人' : !picking && bl?.id === s.id && !g.executed ? '台上' : '' })}
        pick={s => (by === '?' ? setBy(s.id) : by ? act(r => nominate(r, by, s.id)) : open({ k: 'seat', id: s.id }))}>
        {picking ? <><span className="s24">{by === '?' ? '谁提名？' : '提名谁？'}</span><button className="btn sm" onClick={() => setBy(null)}>取消</button></>
          : <><span className="s24">{g.executed ? '已经处决过了' : '等玩家提名'}</span>{!g.executed && <span className="dim">今天提名了 {g.noms.by.length} 次</span>}</>}
      </Ring>
      <div className="dock" data-testid="day">
        {hint ? <div className="hrow"><span className="gold grow">{hint.why}{hint.hold ? '。' : '，可以结束这局了。'}</span>{!hint.hold && <button className="btn sm go" data-testid="end-hint" onClick={() => open({ k: 'end' })}>结束</button>}</div>
          : <div className="hrow"><span className="grow"><span className="gold">台上</span> {bl?.id ? `${tagOf(g, bl.id)}，${bl.votes} 票` : bl ? '平票，没有人' : '还没有人'}</span>{!g.executed && !picking && <button className="btn sm" onClick={() => setBy('?')}>代人提名</button>}</div>}
        {canUndoDawn(g) && !picking && <div className="hrow"><span className="grow">死讯已经显示在大家手机上</span><button className="btn sm" data-testid="dawn-undo" onClick={() => act(undoDawn)}>宣布错了</button></div>}
        {canReopenVote(g) && !picking && <div className="hrow"><span className="grow">刚才投 {noOf(g, g.voteUndo.vote.nominee)} 号：{g.voteUndo.n} 票</span><button className="btn sm" data-testid="vote-reopen" onClick={() => act(reopenVote)}>接着投</button></div>}
        <div className="acts">
          <button className={`btn grow ${g.executed ? 'go' : ''}`} data-testid="dusk" onClick={night}><G n="moon" s={3} />{g.executed ? '入夜' : bl?.id ? '不处决' : '不处决，入夜'}</button>
          {bl?.id && !g.executed && <button className="btn red grow" data-testid="execute" onClick={() => open({ k: 'exec' })}>处决 {noOf(g, bl.id)} 号</button>}
        </div>
      </div>
    </>
  );
}

function ExecPage({ g, act, close }) {
  const s = seatOf(g, g.block?.id);
  if (!s) return null;
  const lives = s.dead ? [] : whyLives(g, s.id, true), sure = lives.some(w => w.sure);
  const fake = s.role === 'zombuul' && !s.dead;
  const why = [...lives.map(w => w.why), s.role === 'saint' && !s.dead && !offOf(g, s) && '圣徒死于处决，邪恶会获胜', fake && '僵怖第一次只是假死：大家看到他死了，其实还活着', s.dead && !trulyDead(s) && '假死的僵怖再被处决，就真的死了'].filter(Boolean);
  const go = dies => { act(r => execute(r, dies)); close(); };
  return (
    <>
      <Bar icon="scale" title={`处决 ${tagOf(g, s.id)}`} close={close} />
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <span className={`tok xl ${isEvil(s) ? 'bad' : ''}`}><RoleIcon id={s.role} scale={5} /></span><span className={`s36 ${toneOf(s.role)}`} style={{ marginTop: 10 }}>{ROLE[s.role].name}</span><span className="dim">{g.block.votes} 票</span>
        {why.map(w => <span key={w} className="gold">{w}</span>)}
      </div>
      <div className="dock last" style={{ gap: 14 }}><button className={`btn ${sure ? '' : 'red big'} w`} data-testid="exec-die" onClick={() => go(true)}><G n="skull" s={3} />他死了</button>{!s.dead && <button className={`btn ${sure ? 'go big' : ''} w`} data-testid="exec-live" onClick={() => go(false)}>处决了，但他没有死</button>}</div>
    </>
  );
}

// ---------------------------------------------------------------- 一个座位
function SeatPage({ id, g, act, open, close, chat }) {
  const confirm = useConfirm();
  const s = seatOf(g, id), n = g.seats.length, i = g.seats.indexOf(s);
  const r = ROLE[s.role], night = g.phase === 'night';
  const side = d => g.seats[(i + d + n) % n];
  const wr = wakeRoleOf(s);
  const toggle = m => act(rr => { const x = seatOf(rr.game, id); x.rem = x.rem.includes(m) ? x.rem.filter(y => y !== m) : [...x.rem, m]; });
  const quick = [...new Set([...s.rem, ...GENERIC_REMINDERS])];
  const marked = s.rem.includes('死亡');
  const kill = async () => {
    if (night && !s.dead) return toggle('死亡');
    if (await confirm({ title: s.dead ? `复活 ${tagOf(g, id)}？` : `${tagOf(g, id)} 死亡？`, body: '所有人马上就能看到。', ok: s.dead ? '复活' : '死亡', tone: s.dead ? undefined : 'danger' })) {
      act(rr => { setDead(rr, id, !s.dead); rr.game.log.unshift({ n: g.night, phase: g.phase, pub: true, icon: s.dead ? 'g:heart' : 'g:skull', t: `${tagOf(g, id)} ${s.dead ? '复活' : '死亡'}` }); });
    }
  };
  return (
    <>
      <Bar icon={night ? 'moon' : 'sun'} title={`${i + 1} ${s.name}`} close={close} />
      <div className="body" data-testid="seat-page">
        <div className="hrow" style={{ justifyContent: 'space-between' }}>
          <button className="btn sm" aria-label="上一个座位" onClick={() => open({ k: 'seat', id: side(-1).id })}><G n="back" />{noOf(g, side(-1).id)}</button>
          <div className="hrow"><span className={`tok ${isEvil(s) ? 'bad' : ''} ${s.dead ? 'dead' : ''}`}><span className="face"><RoleIcon id={s.role} scale={2} /></span></span><div><div className={`s24 ${toneOf(s.role)}`}>{r.name}</div><div className="dim">{TEAMS[r.team].label}{s.dead ? '，已死' : ''}</div></div></div>
          <button className="btn sm" aria-label="下一个座位" onClick={() => open({ k: 'seat', id: side(1).id })}>{noOf(g, side(1).id)}<span style={{ transform: 'scaleX(-1)' }}><G n="back" /></span></button>
        </div>
        <div style={{ lineHeight: '25px' }}>{r.ability}</div>
        {r.note && <div className="note dim">{r.note}</div>}
        <div className="g2" style={{ padding: 3 }}>
          {WAKE[wr] && (night || s.role === 'moonchild') && <button className="btn go" onClick={() => { act(rr => wake(rr, id, wr, s.role)); close(); }}><G n="eye" s={3} />叫醒</button>}
          <button className="btn red" data-testid="kill" onClick={kill}><G n={s.dead ? 'heart' : 'skull'} s={3} />{s.dead ? '复活' : night ? (marked ? '取消死亡' : '标记死亡') : '死亡'}</button>
          <button className="btn" onClick={() => chat(id)}><G n="chat" s={3} />私聊</button>
          {s.dead && <button className="btn" onClick={() => act(rr => { const x = seatOf(rr.game, id); x.ghost = !x.ghost; })}><G n="ghost" s={3} />{s.ghost ? '用掉他的票' : '还他一票'}</button>}
        </div>
        <span className="dim">标记（点一下加上或拿掉）</span>
        <div className="quick">{quick.map(m => <button key={m} className={`mark ${s.rem.includes(m) ? 'on' : ''}`} aria-pressed={s.rem.includes(m)} onClick={() => toggle(m)}>{markText(m)}</button>)}<button className="mark" onClick={() => open({ k: 'marks', id })}>全部…</button></div>
        <div className="hrow" style={{ padding: '4px 4px 4px 10px', background: '#150f29' }}><span className="dim grow">阵营</span><span className={isEvil(s) ? 'evil' : 'good'}>{isEvil(s) ? '邪恶' : '善良'}</span><button className="btn sm" aria-label="换阵营" onClick={() => act(rr => { const x = seatOf(rr.game, id); x.align = isEvil(x) ? 'good' : 'evil'; })}>换</button></div>
        {[['真实角色', 'real', s.role], ['手机上显示', 'shown', wr]].map(([l, k, x]) => <div key={k} className="hrow" style={{ padding: '4px 4px 4px 10px', background: '#150f29' }}><span className="dim grow">{l}</span><RoleIcon id={x} scale={1.5} /><span>{ROLE[x].name}</span><button className="btn sm" aria-label={`换${l}`} onClick={() => open({ k: 'role', id, tab: k })}>换</button></div>)}
      </div>
    </>
  );
}

function Marks({ id, g, act, open }) {
  const s = seatOf(g, id);
  const back = () => open({ k: 'seat', id });
  const toggle = m => act(r => { const x = seatOf(r.game, id); x.rem = x.rem.includes(m) ? x.rem.filter(y => y !== m) : [...x.rem, m]; });
  return (
    <>
      <Bar title={`给 ${tagOf(g, id)} 加标记`} back={back} />
      <div className="body">{[...REMINDER_GROUPS(g), { id: null, name: '通用', marks: GENERIC_REMINDERS }].map(x => (
        <div key={x.name} style={{ display: 'flex', gap: 12, padding: '10px 12px', background: '#221a3c' }}><span style={{ width: 36 }}>{x.id ? <RoleIcon id={x.id} scale={1.5} /> : <G n="pen" s={4} />}</span>
          <div className="grow"><div className="dim">{x.name}</div><div className="quick">{x.marks.map(m => <button key={m} className={`mark ${s.rem.includes(m) ? 'on' : ''}`} aria-pressed={s.rem.includes(m)} onClick={() => toggle(m)}>{markText(m)}</button>)}</div></div></div>
      ))}</div>
      <div className="dock last"><div><span className="dim">现在有</span> {s.rem.map(markText).join('、') || '没有标记'}</div><button className="btn go w" onClick={back}>好了</button></div>
    </>
  );
}

function ChangeRole({ id, tab0, g, act, open }) {
  const s = seatOf(g, id);
  const [v, setV] = useState({ real: s.role, shown: wakeRoleOf(s) });
  const [tab, setTab] = useState(tab0 || 'real');
  const back = () => open({ k: 'seat', id });
  const name = x => ROLE[x].name;
  const town = shuffle(rolesOf(scriptOf(g)).filter(r => r.team === 'town' && !g.seats.some(y => y.role === r.id)))[0]?.id;
  const demon = g.seats.find(isDemon)?.role || 'po';
  // 改成疯子时，手机上必须是恶魔，不能让他看到「疯子」；酒鬼同理，手机上必须是镇民
  const choose = x => setV(o => (tab === 'shown' ? { ...o, shown: x } : x === 'lunatic' ? { real: x, shown: o.shown !== o.real ? o.shown : demon } : x === 'drunk' ? { real: x, shown: ROLE[o.shown].team === 'town' ? o.shown : town } : { real: x, shown: x }));
  const save = () => { act(r => { const x = seatOf(r.game, id); x.role = v.real; if (v.shown === v.real) delete x.shown; else x.shown = v.shown; delete x.align;
    const pool = shuffle(goodNotInPlay(r.game.seats)); // 伪装里不能有在场的角色
    r.game.bluffs = r.game.bluffs.map(b => (r.game.seats.some(y => y.role === b) ? pool.find(p => !r.game.bluffs.includes(p)) || b : b));
  }); back(); };
  return (
    <>
      <Bar title={`${tagOf(g, id)} 的角色`} back={back} />
      <div className="g2" style={{ padding: '12px 12px 0', gap: 6 }}>{[['real', '真实角色'], ['shown', '手机上显示']].map(([k, l]) => <button key={k} className="hrow" aria-pressed={tab === k} style={{ minHeight: 64, padding: '0 10px', textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', background: tab === k ? '#4a3a12' : '#221a3c', boxShadow: `inset 0 0 0 3px ${tab === k ? '#f5c542' : '#3b2f6c'}` }} onClick={() => setTab(k)}><RoleIcon id={v[k]} scale={1.5} /><span style={{ lineHeight: '25px' }}>{l}<br />{shortName(v[k])}</span></button>)}</div>
      <div className="body"><RoleGroups script={scriptOf(g)} order={['demon', 'minion', 'out', 'town']} has={x => v[tab] === x} pick={choose} /></div>
      <div className="dock last"><span aria-live="polite">{v.real === v.shown ? `${s.name}是${name(v.real)}，手机上也这样显示。` : `${s.name}其实是${name(v.real)}，但以为自己是${name(v.shown)}。`}</span><button className="btn go w" onClick={save}>保存</button></div>
    </>
  );
}

// ---------------------------------------------------------------- 结束
function EndPage({ g, act, update, close, leave }) {
  const confirm = useConfirm();
  const hint = endHint(g);
  const [w, setW] = useState(hint?.winner || null);
  const demons = g.seats.filter(isDemon);
  const WHY = { good: '恶魔死了', evil: '只剩两人活着' };
  const lobby = async () => { if (await confirm({ title: '不公布身份，直接回大厅？', ok: '回大厅', tone: 'danger' })) update(r => { r.phase = 'lobby'; r.game = null; return r; }); };
  const end = async () => { if (await confirm({ title: `公布${w === 'good' ? '善良' : '邪恶'}获胜？`, body: '所有人的身份会公开，这局就结束了。', ok: '公布', cancel: '再等等' })) act(r => finish(r, w, hint?.winner === w ? hint.why : '')); };
  return (
    <>
      <Bar icon="scale" title="结束这局" close={close} />
      <div className="body" style={{ gap: 14 }}>
        <div className="note">{demons.map(s => `恶魔 ${tagOf(g, s.id)} ${trulyDead(s) ? '已经死了' : s.dead ? '是假死，其实还活着' : '还活着'}`).join('，')}，还有 {g.seats.filter(s => !trulyDead(s)).length} 人活着。{hint?.hold && <span className="gold"> {hint.why}。</span>}</div>
        <span className="s24">哪边赢了？</span>
        {[['good', '善良获胜', 'heart'], ['evil', '邪恶获胜', 'evil']].map(([k, l, ic]) => <button key={k} className={`cell ${w === k ? 'on' : ''} ${k === 'evil' ? 'bad' : ''}`} style={{ flexDirection: 'row', justifyContent: 'flex-start', gap: 16, padding: '0 18px', minHeight: 88 }} aria-pressed={w === k} data-testid={`win-${k}`} onClick={() => setW(k)}><G n={ic} s={5} /><span style={{ textAlign: 'left', lineHeight: '27px' }}><span className="s24">{l}</span><br />{hint?.winner === k ? hint.why : `通常是因为${WHY[k]}`}</span></button>)}
        <button className="btn go big w" data-testid="finish" disabled={!w} onClick={end}>公布结果和身份</button>
      </div>
      <div className="dock last"><span className="dim">其他</span><div className="acts"><button className="btn grow" onClick={lobby}>不公布，回大厅</button><button className="btn" onClick={leave}>离开房间</button></div></div>
    </>
  );
}
