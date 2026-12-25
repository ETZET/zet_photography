// 玩家的手机。
import { useEffect, useState } from 'react';
import G from './glyphs';
import { useConfirm } from '../avalon/ui';
import { ROLE } from './roles';
import { WAKE } from './wake';
import { ackInfo, aliveCount, answerPick, canVote, nominate, nominateError, noOf, pmKey, popupFor, raiseHand, scriptOf, seatOf, shoot, shootError, tagOf, threshold, votesNeeded } from './botcRules';
import { Bar, Hold, More, Nav, Ring, RoleFace, RoleGroups, Screen, Stat } from './parts';
import { ChatList, Thread, useChannels } from './Chat';
import { InfoLines, LogView, RoleBook } from './Refs';

const newsKey = (room, g, me, k) => `botc-news:${room.code}:${g.id || ''}:${me.id}:${k}`;
const wasSeen = k => { try { return !!localStorage.getItem(k); } catch { return false; } };
/** 这台手机还没看过的大事：天亮的死讯，或者自己被处决。白天已经提名了就不再挡着。 */
function newsFor(room, g, me) {
  if (g.phase !== 'day' || !me) return null;
  if (g.executedId === me.id && me.dead && g.diedToday.includes(me.id)) return { k: newsKey(room, g, me, `x${g.night}`), mine: true, exec: true };
  if (me.dead && g.diedToday.includes(me.id)) return { k: newsKey(room, g, me, `d${g.night}`), mine: true, today: true };
  const nl = g.lastNight;
  if (!nl) return null;
  const mine = nl.died.includes(me.id) && me.dead;
  return mine || (!g.noms.by.length && !g.executed) ? { k: newsKey(room, g, me, `n${g.night}.${g.rev || 0}`), mine, back: nl.back.includes(me.id) } : null;
}

export default function Player({ room, myId, update, leave, busy }) {
  const g = room.game;
  const me = seatOf(g, myId);
  const [tab, setTab] = useState('seats');
  const [ch, setCh] = useState(null);
  const [peek, setPeek] = useState(false); // 夜里主动点开看座位和聊天
  const chans = useChannels(room, myId);
  const unread = chans.reduce((a, c) => a + c.unread, 0);
  const pop = me && popupFor(g, myId);
  const [, reseen] = useState(0);
  const news = newsFor(room, g, me);
  // 不震动：大家坐在一起，手机放在桌上一震就知道谁被叫醒了
  useEffect(() => { setPeek(false); setTab('seats'); setCh(null); }, [g.phase, g.night]);

  if (!me) return <Screen><Bar title={room.code}><More onClick={leave} /></Bar><div className="body"><span className="dim">你在旁观</span></div></Screen>;
  if (news && !wasSeen(news.k)) return <News g={g} news={news} ok={() => { try { localStorage.setItem(news.k, '1'); } catch { /* ignore */ } reseen(x => x + 1); }} />;
  if (pop) return pop.kind === 'info'
    ? <InfoPop key={pop.id} g={g} m={pop} ok={() => update(r => ackInfo(r, myId, pop.id))} />
    : <WakePop key={pop.id} g={g} m={pop} myId={myId} busy={busy} answer={(seats, extra) => update(r => answerPick(r, myId, pop.id, seats, extra))} />;
  if (g.phase === 'night' && (g.dawn?.say || g.dawn?.fix)) return <Hush fix={g.dawn.fix} />;
  if (g.phase === 'night' && !peek) return <Asleep g={g} me={me} open={() => setPeek(true)} />;

  const go = t => { setTab(t); setCh(null); };
  return (
    <Screen tone={g.phase} data-testid="player">
      {ch ? <Thread room={room} myId={myId} update={update} ch={ch} back={() => setCh(null)} /> : <>
        {tab === 'seats' && <Seats g={g} me={me} update={update} leave={leave} back={g.phase === 'night' ? () => setPeek(false) : null} chat={id => { setTab('chat'); setCh(pmKey(myId, id)); }} />}
        {tab === 'chat' && <ChatList room={room} myId={myId} chans={chans} open={setCh} />}
        {tab === 'roles' && <RoleBook script={scriptOf(g)} />}
        {tab === 'log' && <LogView g={g} myId={myId} />}
        <Nav tab={tab} setTab={go} tabs={[['seats', 'seat', '座位'], ['chat', 'chat', '聊天', unread], ['roles', 'scroll', '角色'], ['log', 'pen', '记录']]} />
      </>}
    </Screen>
  );
}

const MyRole = ({ me }) => <Hold cover={<RoleFace id={me.shown || me.role} align={me.shown ? undefined : me.align} />} />;

/** 说书人正要宣布：手机上不剧透。 */
function Hush({ fix }) {
  return (
    <Screen tone="dark" data-testid="hush"><div className="body" style={{ alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
      <G n={fix ? 'pen' : 'sun'} s={12} /><h1 className="s48" style={{ marginTop: 18 }}>{fix ? '更正中' : '天快亮了'}</h1>
      <p className="dim" style={{ lineHeight: '30px' }}>{fix ? <>刚才的死讯有误，<br />听说书人重新宣布。</> : '抬头，听说书人宣布。'}</p></div></Screen>
  );
}

function News({ g, news, ok }) {
  const nl = g.lastNight, left = `还有 ${aliveCount(g)} 人活着。`;
  const [icon, head, body] = news.mine ? ['ghost', ['你死了'], <>你还能说话和私聊，但不能提名。<br />你还剩最后 1 票。</>]
    : news.back ? ['heart', ['你复活了'], '你又可以提名和投票了。']
      : nl.died.length ? ['skull', [...nl.died.map(id => `${noOf(g, id)} 号${seatOf(g, id).name}`), '死了'], left] : ['sun', ['没有人死'], left];
  return (
    <Screen tone="day" data-testid="news">
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center' }}>
        <G n={icon} s={12} /><span className="dim" style={{ marginTop: 12 }}>第 {g.night} 天{news.exec ? '，你被处决了' : news.today ? '' : '，昨晚'}</span>
        <h1 className={head.length > 4 ? 's36' : 's48'} style={{ whiteSpace: 'normal' }}>{head.map(x => <span key={x} style={{ display: 'block' }}>{x}</span>)}</h1>
        <span style={{ lineHeight: '30px' }}>{body}</span>
        {!news.back && nl?.back.length > 0 && !news.exec && !news.today && <span className="gold">{nl.back.map(id => tagOf(g, id)).join('、')} 复活了</span>}
      </div>
      <div className="dock last"><button className="btn go big w" data-testid="news-ok" onClick={ok}>知道了</button></div>
    </Screen>
  );
}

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
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}><div style={m.lines.some(l => l.grim) ? { width: '100%', margin: 'auto 0' } : undefined}><InfoLines g={g} lines={m.lines} big /></div></div>
      <div className="dock last"><button className="btn go big w" onClick={ok}>知道了</button><span className="dim" style={{ textAlign: 'center' }}>之后可以在「记录」里再看</span></div>
    </Screen>
  );
}

function WakePop({ g, m, myId, busy, answer }) {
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
  const roleName = roles.map(id => ROLE[id].name).join('');
  const label = toRoles ? '下一步，猜角色' : ready ? `确认${names ? `选 ${names}` : ''}${needRole ? `${names ? '，' : ''}${roleName}` : ''}` : page === 'roles' ? '选一个角色' : `还要选 ${spec.seats - sel.length} 人`;
  const head = page === 'roles' ? (spec.seats ? `猜 ${names} 的角色` : '轮到你了，选 1 个角色') : `轮到你了，选 ${spec.seats} 人`;
  return (
    <Screen tone="night" data-testid="wake-pop">
      <Bar icon="eye" title={head} back={page === 'roles' && spec.seats ? () => setPage('seats') : null} />
      <p style={{ padding: '10px 16px', lineHeight: '25px', background: '#221a3c' }}>{spec.prompt}</p>
      {page === 'seats'
        ? <Ring seats={g.seats} pick={pick} look={s => ({ me: s.id === myId, off: !can(s), now: sel.includes(s.id) ? '已选' : '' })}><span className="dim">你选了</span><span className="s36">{names || '—'}</span>{sel.length === 1 && <span>{seatOf(g, sel[0]).name}</span>}</Ring>
        : <div className="body"><RoleGroups script={scriptOf(g)} has={id => roles.includes(id)} pick={id => setRoles([id])} /></div>}
      <div className="dock last" style={{ gap: 14 }}>
        <button className="btn go big w" data-testid="wake-ok" disabled={busy || (!ready && !toRoles)} onClick={() => (toRoles ? setPage('roles') : answer(sel, { roles }))}>{busy ? '正在发送…' : label}</button>
        {(spec.skip || stuck) && <button className="btn w" data-testid="wake-skip" disabled={busy} onClick={() => answer([], { skip: spec.skip || '没有人可选' })}>{spec.skip || '没有人可选'}</button>}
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
  const need = v && votesNeeded(g), up = v?.yes.includes(me.id);
  // 很多人同时举手时要排队几秒：先让自己看到按下了
  const [sending, setSending] = useState(null);
  const n = v?.yes.length;
  const hand = async () => { if (sending !== null) return; setSending(!up); await update(r => raiseHand(r, me.id, !up, v.nominee)); setSending(null); };
  const why = sel && nominateError(g, me.id, sel);
  const confirm = useConfirm(), shot = g.shot;
  const canShoot = sel && sel !== me.id && !shootError(g, me.id);
  const fire = async () => { if (await confirm({ title: `说自己是猎手，射 ${tagOf(g, sel)}？`, body: '谁都可以这样说，所有人都会看到。整局只能用一次。', ok: '开枪', cancel: '算了' })) { update(r => shoot(r, me.id, sel)); setSel(null); } };
  const master = me.role === 'butler' && g.seats.find(s => s.rem.includes('管家:主人'));
  return (
    <>
      <Bar icon={day ? 'sun' : 'moon'} title={`第 ${g.night} ${day ? '天' : '夜'}`} back={back}>
        <Stat label="存活">{aliveCount(g)} / {g.seats.length}</Stat>
        {day && <Stat label="处决至少">{threshold(g)} 票</Stat>}
        <More onClick={leave} />
      </Bar>
      <Ring seats={g.seats} look={look} pick={v ? null : s => setSel(s.id === sel ? null : s.id)}>
        {v ? <><span className="opt">正在投 {tagOf(g, v.nominee)}</span><span><span className="s72">{n}</span><span className="s24"> / {need} 票</span></span><span>{n >= need ? '票数够了' : g.block && n === g.block.votes && n >= threshold(g) ? '和台上平票' : `还差 ${need - n} 票`}</span></>
          : shot ? <><span>{tagOf(g, shot.by)}</span><span className="dim">说自己是猎手，射向</span><span className="s24">{tagOf(g, shot.at)}</span><span className="dim">听说书人宣布</span></>
          : day ? (g.executed ? <span className="s24">今天已经<br />处决过了</span> : <>
            {nl && <span>{nl.died.length ? <>昨晚死亡<br /><span className="s24">{nl.died.map(id => tagOf(g, id)).join('、')}</span></> : '昨晚没有人死亡'}{nl.back.length > 0 && <><br />复活 {nl.back.map(id => tagOf(g, id)).join('、')}</>}</span>}
            <span className="dim">点一个人，<br />提名或私聊</span></>)
            : <span className="dim">点一个人私聊</span>}
      </Ring>
      <div className="dock">
        {v ? <>
          <span style={{ lineHeight: '25px' }}>{tagOf(g, v.by)} 提名了 {tagOf(g, v.nominee)}。{block}</span>
          {master && !me.dead && <span className="gold" data-testid="master">你的主人是 {tagOf(g, master.id)}，{v.yes.includes(master.id) ? '他举手了，你可以投。' : '他举手了你才能投。'}</span>}
          {canVote(me)
            ? <button className={`btn big w ${up ? 'up' : 'go'}`} data-testid="hand" aria-pressed={up} onClick={hand}><G n="hand" s={4} />{sending !== null ? (sending ? '正在举手…' : '正在放下…') : up ? '已举手，点一下放下' : me.dead ? '用掉最后一票' : '举手，处决他'}</button>
            : <button className="btn big w" disabled>你的最后一票用掉了</button>}
        </> : sel ? <>
          <div style={{ lineHeight: '27px' }}><span className="s24">{sel === me.id ? '你自己' : tagOf(g, sel)}</span> <span className="dim">{why || '你今天还能提名一次'}</span></div>
          <div className="acts">{sel !== me.id && <button className="btn" onClick={() => chat(sel)}><G n="chat" s={3} />私聊</button>}
            {canShoot && <button className="btn" data-testid="shoot" onClick={fire}>开枪</button>}
            <button className="btn red grow" data-testid="nominate" disabled={!!why} onClick={() => { update(r => nominate(r, me.id, sel)); setSel(null); }}>提名，马上投票</button></div>
        </> : day && <span style={{ lineHeight: '25px' }}>{g.executed ? '等说书人宣布入夜。' : block}</span>}
        <MyRole me={me} />
      </div>
    </>
  );
}

