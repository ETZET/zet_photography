// 聊天：玩家↔说书人、玩家↔玩家私聊、恶魔阵营（玩家那边叫「密聊」，免得列表被旁边的人瞄到就暴露身份）。
import { Fragment, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import G from './glyphs';
import { ROLE, rolesOf } from './roles';
import { RoleIcon } from './icons';
import { DM, askSeats, canSee, inPlayOf, isEvil, isEvilSeat, mark, noOf, pmKey, seatOf, send, show, tagOf, unmarkAll, scriptOf } from './botcRules';
import { Bar, RoleCell, isBadTeam, toneOf } from './parts';
import { InfoLines, answerText } from './Refs';

const QUICK = {
  toDm: ['想私聊', '规则问题', '好的', '等一下'],
  pm: ['聊聊？', '我是好人', '你是什么角色？', '信你', '好'],
  evil: ['恶魔在这', '今晚杀谁？', '别暴露', '我报什么身份？', '好'],
  dm: ['是', '否', '0', '1', '2', '3', '好的', '过来一下', '不要说出去'],
};

const readKey = (code, me, ch) => `botc-read:${code}:${me}:${ch}`;
const lastRead = (code, me, ch) => { try { return localStorage.getItem(readKey(code, me, ch)) || ''; } catch { return ''; } };
const READ_EVT = 'botc-read';
// 这些会在手机上弹出来 / 直接显示在魔典上，不算未读
const quiet = m => ['wake', 'pick', 'info'].includes(m.kind) || (m.kind === 'answer' && m.req === 'wake');

/** 我所有频道 + 未读数。 */
export function useChannels(room, myId) {
  const [tick, bump] = useReducer(x => x + 1, 0);
  useEffect(() => { window.addEventListener(READ_EVT, bump); return () => window.removeEventListener(READ_EVT, bump); }, []);
  const g = room.game;
  const isDm = room.hostId === myId;
  return useMemo(() => {
    const me = seatOf(g, myId);
    const list = [];
    if (isDm) {
      list.push({ ch: 'evil', evil: true });
      if (g.fakeEvil) list.push({ ch: `fake:${g.fakeEvil.id}`, fake: true });
      g.seats.forEach(s => list.push({ ch: `dm:${s.id}`, seat: s }));
    } else if (me) {
      list.push({ ch: `dm:${myId}`, dm: true });
      if (isEvilSeat(me) && g.evilOpen) list.push({ ch: 'evil', evil: true });
      if (g.fakeEvil?.id === myId) list.push({ ch: `fake:${myId}`, evil: true }); // 和真的密聊长得一样
      g.seats.forEach(s => s.id !== myId && list.push({ ch: pmKey(myId, s.id), seat: s }));
    }
    const mine = isDm ? DM : myId;
    return list.map(c => {
      const msgs = g.chats.filter(m => m.ch === c.ch);
      const seen = msgs.findIndex(m => m.id === lastRead(room.code, myId, c.ch)); // 按顺序数，不比时间：每台手机的时钟不一样
      return { ...c, last: msgs[msgs.length - 1], unread: msgs.filter((m, i) => i > seen && m.from !== mine && !quiet(m)).length };
    });
    // tick：看过之后重新数
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, isDm, myId, room.code, tick]);
}

function preview(g, m, isDm, myId) {
  if (!m) return '还没聊过';
  const who = m.from === (isDm ? DM : myId) ? '你：' : m.as ? `${tagOf(g, m.as)}：` : m.ch === 'evil' && m.from !== DM ? `${tagOf(g, m.from)}：` : '';
  if (m.kind === 'answer') return `${who}${m.skip ? '' : '选了 '}${answerText(g, m)}`;
  if (m.kind === 'wake' || m.kind === 'pick') return m.answered ? `${who}已回答` : m.expired ? `${who}没有回答` : `${who}等他选…`;
  if (m.kind === 'info') return `${who}给看了信息`;
  return `${who}${m.text}`;
}

export function ChatList({ room, myId, chans, open }) {
  const g = room.game, isDm = room.hostId === myId;
  const byTime = (a, b) => (b.last?.at || 0) - (a.last?.at || 0);
  const row = c => (
    <button key={c.ch} className="row tight" data-testid={`chan-${c.fake ? 'fake' : c.evil ? 'evil' : c.dm ? 'dm' : noOf(g, c.seat.id)}`} style={isDm && c.unread ? { boxShadow: 'inset 0 0 0 3px #f5c542' } : undefined} onClick={() => open(c.ch)}>
      {c.seat && isDm ? <span className={`tok ${isEvil(c.seat) ? 'bad' : ''}`} style={{ width: 44, height: 44, margin: '0 4px' }}><RoleIcon id={c.seat.role} scale={1.5} /></span>
        : c.seat ? <span className={`tok pub ${c.seat.dead ? 'dead' : ''}`} style={{ width: 44, height: 44, margin: '0 4px' }}>{noOf(g, c.seat.id)}</span>
          : <span className="x44" style={{ margin: '0 4px' }}><G n={c.dm ? 'book' : isDm ? 'evil' : 'chat'} s={4} /></span>}
      <span className="grow">
        {c.dm ? '说书人' : c.fake ? <><span className="gold">疯子的假密聊</span> 你来扮爪牙</> : c.evil ? (isDm ? <><span className="evil">恶魔阵营</span>{!g.evilOpen && <span className="dim"> 还没开启</span>}</> : '密聊') : isDm ? <>{tagOf(g, c.seat.id)} <span className={toneOf(c.seat.role)}>{ROLE[c.seat.role].name}</span></> : c.seat.name}
        <span className={`ell ${c.unread ? '' : 'dim'}`}>{preview(g, c.last, isDm, myId)}</span>
      </span>
      {c.unread > 0 && <span className="badge">{c.unread}</span>}
    </button>
  );
  const fresh = chans.filter(c => c.unread).sort(byTime), rest = chans.filter(c => !c.unread).sort(byTime);
  return (
    <>
      <Bar icon="chat" title="聊天" />
      <div className="body" style={{ gap: 6 }}>
        {isDm ? <>
          {fresh.length > 0 && <span className="gold">等你看</span>}{fresh.map(row)}
          {fresh.length > 0 && <span className="dim">看过了</span>}{rest.map(row)}
        </> : <>
          {chans.filter(c => !c.seat).map(row)}
          <span className="dim">私聊，说书人看不到</span>
          {chans.filter(c => c.seat).map(row)}
        </>}
      </div>
    </>
  );
}

export function Thread({ room, myId, update, ch, back }) {
  const g = room.game;
  const isDm = room.hostId === myId;
  const msgs = g.chats.filter(m => m.ch === ch);
  const [text, setText] = useState('');
  const [mode, setMode] = useState(null); // 'pick' | 'show'
  const [as, setAs] = useState(null); // 假密聊里，说书人扮哪个爪牙
  const fake = ch.startsWith('fake:'), secret = ch === 'evil' || fake;
  const end = useRef(null);
  const lastId = msgs[msgs.length - 1]?.id || '';
  useEffect(() => {
    try { localStorage.setItem(readKey(room.code, myId, ch), lastId); } catch { /* ignore */ }
    window.dispatchEvent(new Event(READ_EVT));
    end.current?.scrollIntoView({ block: 'end' });
  }, [lastId, room.code, myId, ch]);
  if (!canSee(room, myId, ch)) return null;
  const post = t => update(r => send(r, myId, { ch, text: t, ...(isDm && fake && as ? { as } : {}) }));
  const seat = ch.startsWith('dm:') ? (isDm ? seatOf(g, ch.slice(3)) : null) : ch.startsWith('pm:') ? seatOf(g, ch.slice(3).split('|').find(x => x !== myId)) : null;
  const quick = secret ? QUICK.evil : isDm ? QUICK.dm : ch.startsWith('dm:') ? QUICK.toDm : QUICK.pm;
  const team = fake ? [g.fakeEvil.id, ...g.fakeEvil.mates].map(id => seatOf(g, id)) : g.seats.filter(s => isEvilSeat(s));
  const title = seat ? (isDm ? <>{tagOf(g, seat.id)} <span className={toneOf(seat.role)}>{ROLE[seat.role].name}</span></> : tagOf(g, seat.id)) : secret ? (isDm ? (fake ? '疯子的假密聊' : '恶魔阵营') : '密聊') : '说书人';
  if (mode === 'show') return <ShowPicker g={g} seatId={seat.id} update={update} close={() => setMode(null)} />;
  let last = '';
  return (
    <>
      <Bar back={back} title={title} />
      {secret && <div className="dim" style={{ padding: '6px 14px', background: '#150f29' }}>{[...team.map(s => (s.id === myId ? '你' : tagOf(g, s.id))), isDm ? null : '说书人'].filter(Boolean).join('、')}</div>}
      <div className="msgs">
        {!msgs.length && <span className="sep" style={{ marginTop: 40 }}>还没有消息</span>}
        {msgs.map(m => {
          const mine = m.from === (isDm ? DM : myId);
          const when = `第 ${m.night} ${m.phase === 'day' ? '天' : '夜'}`;
          const sep = when !== last; last = when;
          return (
            <Fragment key={m.id}>
              {sep && <span className="sep">{when}</span>}
              {secret && (!mine || m.as) && <span className="gold" style={{ marginBottom: -8, alignSelf: mine ? 'flex-end' : undefined }}>{m.as ? tagOf(g, m.as) : m.from === DM ? '说书人' : tagOf(g, m.from)}</span>}
              <Bubble m={m} g={g} mine={mine} isDm={isDm} />
            </Fragment>
          );
        })}
        <span ref={end} />
      </div>
      <div className="dock last" style={{ gap: 12 }}>
        {seat && isDm && (mode === 'pick'
          ? <div className="acts">{[1, 2, 3].map(n => <button key={n} className="btn grow" onClick={() => { update(r => askSeats(r, seat.id, n)); setMode(null); }}>选 {n} 人</button>)}<button className="btn" onClick={() => setMode(null)}><G n="cross" /></button></div>
          : <div className="g2"><button className="btn" onClick={() => setMode('pick')}><G n="point" s={3} />请他选人</button><button className="btn" onClick={() => setMode('show')}><G n="eye" s={3} />给他看</button></div>)}
        {isDm && fake && <div className="quick"><span className="dim" style={{ alignSelf: 'center' }}>你扮</span>{[null, ...g.fakeEvil.mates].map(id => <button key={id || 'dm'} className={`mark ${as === id ? 'on' : ''}`} aria-pressed={as === id} onClick={() => setAs(id)}>{id ? tagOf(g, id) : '说书人'}</button>)}</div>}
        <div className="quick">{quick.map(q => <button key={q} className="mark" onClick={() => post(q)}>{q}</button>)}</div>
        <form style={{ display: 'flex', gap: 12 }} onSubmit={e => { e.preventDefault(); if (text.trim()) { post(text.trim()); setText(''); } }}>
          <input className="fld" aria-label="消息" value={text} maxLength={200} onChange={e => setText(e.target.value)} placeholder="说点什么…" />
          <button className="btn go">发送</button>
        </form>
      </div>
    </>
  );
}

function Bubble({ m, g, mine, isDm }) {
  const side = mine ? 'mine' : '';
  if (m.kind === 'info') return <div className="msg card" style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}><InfoLines g={g} lines={m.lines} /></div>;
  if (m.kind === 'wake' || m.kind === 'pick') {
    const what = m.kind === 'pick' ? `请选 ${m.count} 人` : `${isDm ? '叫醒' : '轮到你'} · ${ROLE[m.role.replace(/3$/, '')].name}`;
    return <div className={`msg ${side}`}>{what} <span style={{ opacity: 0.8 }}>{m.answered ? '已回答' : m.expired ? '已过期' : '等待回答'}</span></div>;
  }
  if (m.kind === 'answer') return <div className={`msg ${side}`}>{m.skip ? '' : '选了 '}{answerText(g, m)}</div>;
  return <div className={`msg ${side}`}>{m.text}</div>;
}

/**
 * 给一个玩家看「谁 / 什么角色」。
 * tag：发完给选中的人放这个标记（祖母的孙子），只能选一个人，角色自动带上。
 */
export function ShowPicker({ g, seatId, update, close, tag, done, say }) {
  const ROLES = rolesOf(scriptOf(g));
  const [seats, setSeats] = useState([]);
  const [roles, setRoles] = useState([]);
  const flip = (a, x) => (a.includes(x) ? a.filter(y => y !== x) : [...a, x]);
  const inPlay = inPlayOf(g);
  const pickSeat = s => {
    if (!tag) return setSeats(flip(seats, s.id));
    setSeats([s.id]); setRoles([s.role]);
  };
  const none = tag ? !seats.length : !seats.length && !roles.length;
  const text = [seats.map(id => tagOf(g, id)).join('、'), roles.map(id => ROLE[id].name).join('、')].filter(Boolean).join(' · ');
  const go = () => {
    update(r => {
      show(r.game, seatId, [{ label: tag ? '你的孙子是' : say, seats, roles }]);
      if (tag) { unmarkAll(r.game, tag); mark(r.game, seats[0], tag); }
      done?.(r);
      return r;
    });
    close();
  };
  return (
    <>
      <Bar icon="eye" title={`给 ${tagOf(g, seatId)} 看什么`} close={close} />
      <div className="body">
        <span className="dim">{tag ? '选一名善良玩家' : '玩家'}</span>
        <div className="g4">{g.seats.map((s, i) => <button key={s.id} className={`pl ${seats.includes(s.id) ? 'on' : ''}`} aria-pressed={seats.includes(s.id)} data-testid={`show-seat-${i + 1}`} disabled={!!tag && (s.id === seatId || isEvil(s))} onClick={() => pickSeat(s)}>{i + 1} {s.name}</button>)}</div>
        {[['在场的角色', ROLES.filter(r => inPlay.has(r.id))], ['不在场的角色', ROLES.filter(r => !inPlay.has(r.id))]].map(([l, rs]) => (
          <Fragment key={l}><span className="dim">{l}</span><div className="g4">{rs.map(r => <RoleCell key={r.id} id={r.id} on={roles.includes(r.id)} onClick={() => setRoles(tag ? [r.id] : flip(roles, r.id))} disabled={!!tag && isBadTeam(r.team)} />)}</div></Fragment>
        ))}
      </div>
      <div className="dock last">
        <div className="hrow" style={{ minHeight: 52 }}>{roles.slice(0, 3).map(id => <RoleIcon key={id} id={id} scale={2} />)}<div className="grow"><div className="dim">他会看到</div><div>{text || '还没有选'}</div></div></div>
        <button className="btn go w" data-testid="show-send" disabled={none} onClick={go}>发给 {tagOf(g, seatId)}</button>
      </div>
    </>
  );
}
