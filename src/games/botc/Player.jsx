// 玩家的手机。
import { useEffect, useState } from 'react';
import G from './glyphs';
import { ROLES } from './roles';
import { WAKE } from './wake';
import NewsPop from './News';
import { seeNews, ackInfo, aliveCount, answerPick, canVote, nominate, nominateError, noOf, pmKey, popupFor, raiseHand, seatOf, tagOf, threshold, votesNeeded } from './botcRules';
import { Bar, Hold, More, Nav, Ring, RoleFace, RoleGroups, Screen, Stat } from './parts';
import { ChatList, Thread, useChannels } from './Chat';
import { InfoLines, LogView, RoleBook } from './Refs';

export default function Player({ room, myId, update, leave }) {
  const g = room.game;
  const me = seatOf(g, myId);
  const [tab, setTab] = useState('seats');
  const [ch, setCh] = useState(null);
  const [peek, setPeek] = useState(false); // 夜里主动点开看座位和聊天
  const chans = useChannels(room, myId);
  const unread = chans.reduce((a, c) => a + c.unread, 0);
  const pop = me && popupFor(g, myId);
  // 不震动：大家坐在一起，手机放在桌上一震就知道谁被叫醒了
  useEffect(() => { setPeek(false); setTab('seats'); setCh(null); }, [g.phase, g.night]);

  if (!me) return <Screen><Bar title={room.code}><More onClick={leave} /></Bar><div className="body"><span className="dim">你在旁观</span></div></Screen>;
  if (pop) return pop.kind === 'info'
    ? <InfoPop key={pop.id} g={g} m={pop} ok={() => update(r => ackInfo(r, myId, pop.id))} />
    : <WakePop key={pop.id} g={g} m={pop} myId={myId} answer={(seats, extra) => update(r => answerPick(r, myId, pop.id, seats, extra))} />;
  const news = g.news && !g.news.seen.includes(myId) ? g.news : null;
  if (news) return <NewsPop key={news.id} g={g} me={me} news={news} ok={() => update(r => seeNews(r, myId, news.id))} />;
  if (g.phase === 'night' && !peek) return <Asleep g={g} me={me} open={() => setPeek(true)} />;

  const go = t => { setTab(t); setCh(null); };
  return (
    <Screen tone={g.phase} data-testid="player">
      {ch ? <Thread room={room} myId={myId} update={update} ch={ch} back={() => setCh(null)} /> : <>
        {tab === 'seats' && <Seats g={g} me={me} update={update} leave={leave} back={g.phase === 'night' ? () => setPeek(false) : null} chat={id => { setTab('chat'); setCh(pmKey(myId, id)); }} />}
        {tab === 'chat' && <ChatList room={room} myId={myId} chans={chans} open={setCh} />}
        {tab === 'roles' && <RoleBook />}
        {tab === 'log' && <LogView g={g} myId={myId} />}
        <Nav tab={tab} setTab={go} tabs={[['seats', 'seat', '座位'], ['chat', 'chat', '聊天', unread], ['roles', 'scroll', '角色'], ['log', 'pen', '记录']]} />
      </>}
    </Screen>
  );
}

const MyRole = ({ me }) => <Hold cover={<RoleFace id={me.shown || me.role} align={me.shown ? undefined : me.align} />} />;

/** 夜里所有人的屏幕都长这样，看不出谁有行动。 */
function Asleep({ g, me, open }) {
  return (
    <Screen tone="dark" data-testid="asleep">
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
        <span style={{ opacity: 0.6 }}><G n="moon" s={12} /></span>
        <span className="dim">第 {g.night} 夜</span>
        <h1 className="s48">天黑了</h1>
        <p className="dim" style={{ lineHeight: '30px' }}>只看自己的手机，先别说话。<br />轮到你时，会自动弹出来。</p>
      </div>
      <div style={{ padding: '0 14px calc(20px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <MyRole me={me} />
        <button className="dim w" style={{ minHeight: 48, textDecoration: 'underline' }} onClick={open}>看座位和聊天</button>
      </div>
    </Screen>
  );
}

function InfoPop({ g, m, ok }) {
  return (
    <Screen tone="night" data-testid="info-pop">
      <Bar icon="eye" title="说书人给你看" />
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}><div><InfoLines g={g} lines={m.lines} big /></div></div>
      <div className="dock last"><button className="btn go big w" onClick={ok}>知道了</button><span className="dim" style={{ textAlign: 'center' }}>之后可以在「记录」里再看</span></div>
    </Screen>
  );
}

function WakePop({ g, m, myId, answer }) {
  const spec = m.kind === 'pick' ? { prompt: '说书人请你选择', seats: m.count, who: 'any' } : WAKE[m.role] || { prompt: '', seats: 0 };
  const [sel, setSel] = useState([]);
  const [roles, setRoles] = useState([]);
  const [page, setPage] = useState(spec.seats ? 'seats' : 'roles');
  const can = s => (spec.who === 'alive' ? !s.dead : spec.who === 'dead' ? s.dead : true) && !(spec.notSelf && s.id === myId) && !m.ban?.includes(s.id);
  const left = g.seats.filter(can).length;
  const stuck = left < spec.seats; // 没有足够的人可选
  const pick = s => setSel(x => (x.includes(s.id) ? x.filter(y => y !== s.id) : [...x, s.id].slice(-spec.seats)));
  const needRole = (spec.role || 0) > 0;
  const seatsOk = sel.length === spec.seats, ready = seatsOk && (!needRole || roles.length === 1);
  const toRoles = page === 'seats' && needRole && seatsOk;
  const names = sel.map(id => `${noOf(g, id)} 号`).join('、');
  const roleName = roles.map(id => ROLES.find(r => r.id === id).name).join('');
  const label = toRoles ? '下一步，猜角色' : ready ? `确认${names ? `选 ${names}` : ''}${needRole ? `${names ? '，' : ''}${roleName}` : ''}` : page === 'roles' ? '选一个角色' : `还要选 ${spec.seats - sel.length} 人`;
  const head = page === 'roles' ? (spec.seats ? `猜 ${names} 的角色` : '轮到你了，选 1 个角色') : `轮到你了，选 ${spec.seats} 人`;
  return (
    <Screen tone="night" data-testid="wake-pop">
      <Bar icon="eye" title={head} back={page === 'roles' && spec.seats ? () => setPage('seats') : null} />
      <p style={{ padding: '10px 16px', lineHeight: '25px', background: '#221a3c' }}>{spec.prompt}</p>
      {page === 'seats'
        ? <Ring seats={g.seats} pick={pick} look={s => ({ me: s.id === myId, off: !can(s), now: sel.includes(s.id) ? '已选' : '' })}><span className="dim">你选了</span><span className="s36">{names || '—'}</span>{sel.length === 1 && <span>{seatOf(g, sel[0]).name}</span>}</Ring>
        : <div className="body"><span className="dim s12">长按角色看能力</span><RoleGroups has={id => roles.includes(id)} pick={id => setRoles([id])} /></div>}
      <div className="dock last" style={{ gap: 14 }}>
        <button className="btn go big w" data-testid="wake-ok" disabled={!ready && !toRoles} onClick={() => (toRoles ? setPage('roles') : answer(sel, { roles }))}>{label}</button>
        {(spec.skip || stuck) && <button className="btn w" data-testid="wake-skip" onClick={() => answer([], { skip: spec.skip || '没有人可选' })}>{spec.skip || '没有人可选'}</button>}
      </div>
    </Screen>
  );
}

function Seats({ g, me, update, leave, chat, back }) {
  const [sel, setSel] = useState(null);
  const v = g.vote, day = g.phase === 'day';
  const voteKey = v && `${v.by}${v.nominee}`;
  useEffect(() => setSel(null), [voteKey]);
  const nl = g.lastNight;
  const look = s => ({
    me: s.id === me.id, sub: s.id === me.id ? '我' : '', hand: v?.yes.includes(s.id),
    now: v ? (v.nominee === s.id ? '被提名' : '') : sel === s.id ? '已选' : '',
  });
  const block = g.block?.id ? `台上是 ${tagOf(g, g.block.id)}，${g.block.votes} 票。` : g.block ? `平票，台上没人。要超过 ${g.block.votes} 票。` : '台上还没有人。';
  const need = v && votesNeeded(g), n = v?.yes.length, up = v?.yes.includes(me.id), said = up || v?.said?.includes(me.id);
  const why = sel && nominateError(g, me.id, sel);
  return (
    <>
      <Bar icon={day ? 'sun' : 'moon'} title={`第 ${g.night} ${day ? '天' : '夜'}`} back={back}>
        <Stat label="存活">{aliveCount(g)} / {g.seats.length}</Stat>
        {day && <Stat label="处决至少">{threshold(g)} 票</Stat>}
        <More onClick={leave} />
      </Bar>
      <Ring seats={g.seats} look={look} pick={v ? null : s => setSel(s.id === sel ? null : s.id)}>
        {v ? <><span className="opt">正在投 {tagOf(g, v.nominee)}</span><span><span className="s72">{n}</span><span className="s24"> / {need} 票</span></span><span>{n >= need ? '票数够了' : g.block && n === g.block.votes && n >= threshold(g) ? '和台上平票' : `还差 ${need - n} 票`}</span></>
          : day ? (g.executed ? <span className="s24">今天已经<br />处决过了</span> : <>
            {nl && <span>{nl.died.length ? <>昨晚死亡<br /><span className="s24">{nl.died.map(id => tagOf(g, id)).join('、')}</span></> : '昨晚没有人死亡'}{nl.back.length > 0 && <><br />复活 {nl.back.map(id => tagOf(g, id)).join('、')}</>}</span>}
            <span className="dim">点一个人，<br />提名或私聊</span></>)
            : <span className="dim">点一个人私聊</span>}
      </Ring>
      <div className="dock">
        {v ? <>
          <span style={{ lineHeight: '25px' }}>{tagOf(g, v.by)} 提名了 {tagOf(g, v.nominee)}。{block}</span>
          {canVote(me)
            ? said
              ? <div className="hrow"><span className={`grow s24 ${up ? 'good' : 'dim'} pop`} key={String(up)}>{up ? <><G n="hand" s={3} /> 你举手了</> : '你没有举手'}</span>
                <button className="btn" data-testid="hand" aria-pressed={up} onClick={() => update(r => raiseHand(r, me.id, !up, v.nominee))}>{up ? '放下' : '改成举手'}</button></div>
              : <div className="acts"><button className="btn big go grow" data-testid="hand" aria-pressed={false} onClick={() => update(r => raiseHand(r, me.id, true, v.nominee))}><G n="hand" s={4} />{me.dead ? '用掉最后一票' : '举手'}</button>
                <button className="btn big grow" data-testid="no-hand" onClick={() => update(r => raiseHand(r, me.id, false, v.nominee))}>不举</button></div>
            : <button className="btn big w" disabled>你的最后一票用掉了</button>}
        </> : sel ? <>
          <div style={{ lineHeight: '27px' }}><span className="s24">{sel === me.id ? '你自己' : tagOf(g, sel)}</span> <span className="dim">{why || '你今天还能提名一次'}</span></div>
          <div className="acts">{sel !== me.id && <button className="btn" onClick={() => chat(sel)}><G n="chat" s={3} />私聊</button>}
            <button className="btn red grow" data-testid="nominate" disabled={!!why} onClick={() => { update(r => nominate(r, me.id, sel)); setSel(null); }}>提名，马上投票</button></div>
        </> : day && <span style={{ lineHeight: '25px' }}>{g.executed ? '等说书人宣布入夜。' : block}</span>}
        <MyRole me={me} />
      </div>
    </>
  );
}

