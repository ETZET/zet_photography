// 聊天：玩家↔说书人、玩家↔玩家私聊、恶魔阵营聊天室。说书人可以发「请选择」卡和图标信息卡。
import { useEffect, useMemo, useRef, useState } from 'react';
import G from './glyphs';
import { ROLES, ROLE, TEAMS } from './roles';
import { RoleIcon } from './icons';
import { DM, canSee, pmKey, send, answerPick, seatOf, isEvilSeat } from './botcRules';
import { WAKE } from './wake';

const QUICK = {
  toDm: ['想私聊', '我要提名', '规则问题', '好的', '等一下'],
  pm: ['聊聊？', '我是好人', '你是什么角色？', '信你', '好'],
  evil: ['恶魔在这', '今晚杀谁？', '我报什么身份？', '别暴露', '好'],
  dm: ['睁眼', '闭眼', '是', '否', '0', '1', '2', '3', '不要说出去'],
};

const readKey = (code, ch) => `botc-read:${code}:${ch}`;
const lastRead = (code, ch) => Number(localStorage.getItem(readKey(code, ch)) || 0);

/** 我所有频道 + 未读数。 */
export function useChannels(room, myId) {
  const g = room.game;
  const isDm = room.hostId === myId;
  const me = seatOf(g, myId);
  return useMemo(() => {
    const list = [];
    if (isDm) {
      g.seats.forEach((s, i) => !s.id.startsWith('off-') && list.push({ ch: `dm:${s.id}`, label: `${i + 1} ${s.name}`, seat: s }));
      list.unshift({ ch: 'evil', label: '恶魔阵营', evil: true });
    } else if (me) {
      list.push({ ch: `dm:${myId}`, label: '说书人', dm: true });
      if (isEvilSeat(me) && g.evilOpen) list.push({ ch: 'evil', label: '恶魔阵营', evil: true });
      g.seats.forEach((s, i) => s.id !== myId && !s.id.startsWith('off-') && list.push({ ch: pmKey(myId, s.id), label: `${i + 1} ${s.name}`, seat: s }));
    }
    return list.map(c => {
      const msgs = g.chats.filter(m => m.ch === c.ch);
      const seen = lastRead(room.code, c.ch);
      const mine = isDm ? DM : myId;
      return { ...c, last: msgs[msgs.length - 1], unread: msgs.filter(m => m.at > seen && m.from !== mine).length };
    }).sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0) || 0);
  }, [g, isDm, me, myId, room.code]);
}

export default function Chat({ room, myId, update, open, onClose }) {
  const chans = useChannels(room, myId);
  const ch = open === true ? null : open; // open === true → 列表
  const [cur, setCur] = useState(ch);
  useEffect(() => setCur(ch), [ch, open]);
  if (!open) return null;
  return (
    <div className="botc-sheet" onClick={onClose}>
      <div className="px-frame botc-chat" onClick={e => e.stopPropagation()}>
        {cur && canSee(room, myId, cur)
          ? <Thread room={room} myId={myId} update={update} ch={cur} chan={chans.find(c => c.ch === cur)} back={() => setCur(null)} close={onClose} />
          : <List chans={chans} pick={setCur} close={onClose} />}
      </div>
    </div>
  );
}

function List({ chans, pick, close }) {
  return (
    <>
      <div className="botc-chat-head"><span className="fs-18 flex items-center gap-2"><G n="chat" /> 聊天</span><button className="px-btn dark sm" onClick={close}><G n="cross" /></button></div>
      <div className="botc-chat-body">
        {chans.map(c => (
          <button key={c.ch} className={`botc-chan ${c.evil ? 'evil' : ''} ${c.dm ? 'dm' : ''}`} onClick={() => pick(c.ch)}>
            <span className="botc-chan-ic"><G n={c.evil ? 'evil' : c.dm ? 'book' : c.seat?.dead ? 'ghost' : 'seat'} /></span>
            <span className="flex-1 text-left">{c.label}</span>
            {c.unread > 0 && <span className="botc-badge">{c.unread}</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function Thread({ room, myId, update, ch, chan, back, close }) {
  const g = room.game;
  const isDm = room.hostId === myId;
  const msgs = g.chats.filter(m => m.ch === ch);
  const [text, setText] = useState('');
  const [picker, setPicker] = useState(null); // 'roles' | 'seats' | 'pick'
  const end = useRef(null);
  useEffect(() => { localStorage.setItem(readKey(room.code, ch), String(Date.now())); end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length, room.code, ch]);
  const post = msg => update(r => send(r, myId, { ch, ...msg }));
  const quick = isDm ? (ch === 'evil' ? QUICK.evil : QUICK.dm) : ch.startsWith('dm:') ? QUICK.toDm : ch === 'evil' ? QUICK.evil : QUICK.pm;
  const nameOf = from => (from === DM ? '说书人' : `${g.seats.findIndex(s => s.id === from) + 1} ${seatOf(g, from)?.name || '?'}`);
  const mine = m => m.from === (isDm ? DM : myId);

  return (
    <>
      <div className="botc-chat-head">
        <button className="px-btn dark sm" onClick={back}><G n="back" /></button>
        <span className="fs-18 flex-1 text-center" style={{ color: ch === 'evil' ? 'var(--evil)' : undefined }}>{chan?.label || ''}</span>
        <button className="px-btn dark sm" onClick={close}><G n="cross" /></button>
      </div>
      <div className="botc-chat-body">
        {msgs.length === 0 && <div className="c-mute fs-12 text-center mt-6">还没有消息</div>}
        {msgs.map(m => (
          <div key={m.id} className={`botc-msg ${mine(m) ? 'mine' : ''}`}>
            {(ch === 'evil') && !mine(m) && <div className="fs-12 c-dim">{nameOf(m.from)}</div>}
            <Bubble m={m} g={g} isDm={isDm} myId={myId}
              onAnswer={(seats, extra) => update(r => answerPick(r, myId, m.id, seats, extra))} />
          </div>
        ))}
        <div ref={end} />
      </div>

      {picker && <Picker kind={picker} g={g} close={() => setPicker(null)} onSend={msg => { post(msg); setPicker(null); }} />}

      <div className="botc-quick">
        {isDm && ch.startsWith('dm:') && <>
          <button className="botc-q gold" onClick={() => setPicker('pick')}><G n="point" /> 请选择</button>
          <button className="botc-q gold" onClick={() => setPicker('roles')}><G n="mask" /> 给看角色</button>
          <button className="botc-q gold" onClick={() => setPicker('seats')}><G n="seat" /> 给看玩家</button>
        </>}
        {quick.map(q => <button key={q} className="botc-q" onClick={() => post({ text: q })}>{q}</button>)}
      </div>
      <form className="botc-compose" onSubmit={e => { e.preventDefault(); if (text.trim()) { post({ text: text.trim() }); setText(''); } }}>
        <input className="botc-input" value={text} maxLength={200} onChange={e => setText(e.target.value)} placeholder="说点什么…" />
        <button className="px-btn blue sm">发送</button>
      </form>
    </>
  );
}

function SeatChips({ g, ids }) {
  return <span className="botc-seatchips">{ids.map(id => {
    const i = g.seats.findIndex(s => s.id === id);
    return <span key={id} className="botc-seatchip"><b>{i + 1}</b>{g.seats[i]?.name}</span>;
  })}</span>;
}

function Bubble({ m, g, isDm, myId, onAnswer }) {
  const [sel, setSel] = useState([]);
  if (m.kind === 'pick') {
    const mineToAnswer = !isDm && m.ch === `dm:${myId}` && !m.answered;
    return (
      <div className="botc-bubble card">
        <div className="fs-18 flex items-center gap-2"><G n="point" /> 选择 {m.count} 名玩家{m.text ? ` · ${m.text}` : ''}</div>
        {mineToAnswer ? <>
          <div className="botc-pickgrid">
            {g.seats.map((s, i) => (
              <button key={s.id} className={`botc-pickseat ${sel.includes(s.id) ? 'on' : ''} ${s.dead ? 'dead' : ''}`}
                onClick={() => setSel(x => (x.includes(s.id) ? x.filter(y => y !== s.id) : [...x, s.id].slice(-m.count)))}>
                <b>{i + 1}</b>{s.name}
              </button>
            ))}
          </div>
          <button className="px-btn gold sm block mt-2" disabled={sel.length !== m.count} onClick={() => onAnswer(sel)}>确认</button>
        </> : <div className="fs-12 c-dim">{m.answered ? '已回答' : '等待回答'}</div>}
      </div>
    );
  }
  if (m.kind === 'wake') return <WakeCard m={m} g={g} isDm={isDm} myId={myId} onAnswer={onAnswer} />;
  if (m.kind === 'answer') {
    return (
      <div className="botc-bubble flex items-center gap-2 flex-wrap"><G n="point" />
        {m.skip ? <span>{m.skip}</span> : <>
          {m.seats?.length > 0 && <SeatChips g={g} ids={m.seats} />}
          {m.roles?.map(id => <span key={id} className="botc-seatchip flex items-center gap-1"><RoleIcon id={id} scale={1} />{ROLE[id].name}</span>)}
        </>}
      </div>
    );
  }
  if (m.kind === 'info') {
    return (
      <div className="botc-bubble card">
        {m.roles?.length > 0 && <div className="botc-inforoles">{m.roles.map(id => (
          <div key={id} className="text-center"><RoleIcon id={id} scale={3} /><div className="fs-12" style={{ color: TEAMS[ROLE[id].team].color }}>{ROLE[id].name}</div></div>
        ))}</div>}
        {m.seats?.length > 0 && <SeatChips g={g} ids={m.seats} />}
        {m.text && <div className="fs-18 mt-1">{m.text}</div>}
      </div>
    );
  }
  return <div className="botc-bubble">{m.text}</div>;
}

/** 说书人发卡：请选择 N 人 / 给看角色 / 给看玩家。 */
function Picker({ kind, g, close, onSend }) {
  const [sel, setSel] = useState([]);
  const tog = id => setSel(x => (x.includes(id) ? x.filter(y => y !== id) : [...x, id]));
  if (kind === 'pick') {
    return (
      <div className="botc-picker">
        {[1, 2, 3].map(n => <button key={n} className="px-btn gold sm" onClick={() => onSend({ kind: 'pick', count: n })}>选 {n} 人</button>)}
        <button className="px-btn dark sm" onClick={close}><G n="cross" /></button>
      </div>
    );
  }
  return (
    <div className="botc-picker col">
      <div className="botc-picker-scroll">
        {kind === 'roles'
          ? ROLES.map(r => (
            <button key={r.id} className={`botc-role sm ${sel.includes(r.id) ? 'on' : ''}`} style={{ '--tc': TEAMS[r.team].color }} onClick={() => tog(r.id)}>
              <RoleIcon id={r.id} scale={1} /><span>{r.name}</span>
            </button>))
          : g.seats.map((s, i) => (
            <button key={s.id} className={`botc-pickseat ${sel.includes(s.id) ? 'on' : ''}`} onClick={() => tog(s.id)}><b>{i + 1}</b>{s.name}</button>))}
      </div>
      <div className="flex gap-2 mt-2">
        <button className="px-btn gold sm flex-1" disabled={!sel.length} onClick={() => onSend({ kind: 'info', [kind]: sel })}>发送 {sel.length}</button>
        <button className="px-btn dark sm" onClick={close}><G n="cross" /></button>
      </div>
    </div>
  );
}

/** 按角色定制的叫醒卡：角色图标 + 要做什么 + 座位/角色选择 + 可选的「不用」。 */
function WakeCard({ m, g, isDm, myId, onAnswer }) {
  const spec = WAKE[m.role] || { prompt: '睁眼', seats: 0 };
  const r = ROLE[m.role.replace(/3$/, '')];
  const [sel, setSel] = useState([]);
  const [roles, setRoles] = useState([]);
  const mine = !isDm && m.ch === `dm:${myId}` && !m.answered && !m.expired;
  const okSeat = s => (spec.who === 'alive' ? !s.dead : spec.who === 'dead' ? s.dead : true) && !(spec.notSelf && s.id === myId);
  const ready = sel.length === spec.seats && roles.length === (spec.role || 0);
  return (
    <div className="botc-bubble card botc-wake" style={{ '--tc': TEAMS[r.team].color }}>
      <div className="flex items-center gap-3">
        <RoleIcon id={r.id} scale={3} />
        <div><div className="fs-18" style={{ color: TEAMS[r.team].color }}>{r.name} · 睁眼</div><div className="fs-12">{spec.prompt}</div></div>
      </div>
      {mine ? <>
        {spec.seats > 0 && <div className="botc-pickgrid">
          {g.seats.map((s, i) => (
            <button key={s.id} disabled={!okSeat(s)} className={`botc-pickseat ${sel.includes(s.id) ? 'on' : ''} ${s.dead ? 'dead' : ''}`}
              onClick={() => setSel(x => (x.includes(s.id) ? x.filter(y => y !== s.id) : [...x, s.id].slice(-spec.seats)))}>
              <b>{i + 1}</b>{s.name}
            </button>
          ))}
        </div>}
        {spec.role > 0 && <div className="botc-picker-scroll mt-2">
          {ROLES.map(x => (
            <button key={x.id} className={`botc-role sm ${roles.includes(x.id) ? 'on' : ''}`} style={{ '--tc': TEAMS[x.team].color }}
              onClick={() => setRoles(v => (v.includes(x.id) ? [] : [x.id]))}><RoleIcon id={x.id} scale={1} /><span>{x.name}</span></button>
          ))}
        </div>}
        <div className="flex gap-2 mt-2">
          <button className="px-btn gold sm flex-1" disabled={!ready} onClick={() => onAnswer(sel, { roles })}>确认</button>
          {spec.skip && <button className="px-btn dark sm" onClick={() => onAnswer([], { skip: spec.skip })}>{spec.skip}</button>}
        </div>
      </> : <div className="fs-12 c-dim mt-1">{m.answered ? '已回答' : m.expired ? '已过期' : '等待回答'}</div>}
    </div>
  );
}
