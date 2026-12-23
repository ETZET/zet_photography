// 游戏中：说书人看魔典，玩家看自己的身份牌和公共座位圈。所有人都有 💬。
import { useMemo, useState } from 'react';
import G from './glyphs';
import { useConfirm } from '../avalon/ui';
import { Portrait } from '../pixel/PixelSprite';
import { ROLES, ROLE, TEAMS, GENERIC_REMINDERS, nightSteps, shuffle } from './roles';
import { RoleIcon } from './icons';
import { RoleSheet } from './Lobby';
import Chat, { useChannels } from './Chat';
import { advance, logLine, seatOf, threshold, canVote, pmKey, wake } from './botcRules';
import { WAKE, wakeRoleOf } from './wake';

export default function Board({ room, myId, update }) {
  const isDm = room.hostId === myId;
  const [chat, setChat] = useState(null); // null | true（列表）| 频道
  const unread = useChannels(room, myId).reduce((a, c) => a + c.unread, 0);
  const act = fn => update(r => { fn(r.game, r); return r; });
  return (
    <div className="botc space-y-4">
      <PhaseBar g={room.game} isDm={isDm} act={act} update={update} />
      {isDm ? <Grimoire room={room} act={act} openChat={setChat} /> : <PlayerView room={room} myId={myId} openChat={setChat} />}
      <button className="botc-fab" onClick={() => setChat(true)}><G n="chat" s={4} />{unread > 0 && <span className="botc-badge">{unread}</span>}</button>
      <Chat room={room} myId={myId} update={update} open={chat} onClose={() => setChat(null)} />
    </div>
  );
}

function PhaseBar({ g, isDm, act, update }) {
  const confirm = useConfirm();
  const alive = g.seats.filter(s => !s.dead).length;
  const votes = g.seats.filter(canVote).length;
  const night = g.phase === 'night';
  return (
    <div className={`px-frame pad botc-phase ${night ? 'night' : 'day'}`}>
      <G n={night ? 'moon' : 'sun'} s={5} />
      <div className="flex-1">
        <div className="fs-24">{night ? '夜' : '天'} {g.night}</div>
        <div className="botc-stats">
          <span title="存活"><G n="heart" /> {alive}/{g.seats.length}</span>
          <span title="可投票"><G n="hand" /> {votes}</span>
          <span title="处决需要票数"><G n="scale" /> ≥{threshold(g)}</span>
        </div>
      </div>
      {isDm && <div className="flex flex-col gap-2">
        <button className={`px-btn sm ${night ? 'gold' : 'night'}`} onClick={() => act(advance)}><G n={night ? 'sun' : 'moon'} /> {night ? '天亮' : '入夜'}</button>
        <button className="px-btn red sm" onClick={async () => (await confirm({ title: '结束这局，回到大厅？', ok: '结束', tone: 'danger' })) && update(r => { r.phase = 'lobby'; r.game = null; return r; })}>结束</button>
      </div>}
    </div>
  );
}

// ---------------------------------------------------------------- 座位圈
function Circle({ g, token, onPick, center }) {
  const n = g.seats.length;
  return (
    <div className="botc-circle">
      <div className="botc-center">{center}</div>
      {g.seats.map((s, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const t = token(s, i);
        return (
          <button key={s.id} className={`botc-seat ${s.dead ? 'dead' : ''} ${t.cls || ''}`} onClick={() => onPick(s, i)}
            style={{ left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 41 * Math.sin(a)}%`, '--tc': t.color || '#6d6194' }}>
            <div className="botc-token">{t.icon}{s.dead && <span className="botc-shroud"><G n={s.ghost ? 'ghost' : 'skull'} /></span>}</div>
            <div className="botc-name"><b>{i + 1}</b>{s.name}</div>
            {t.rems?.length > 0 && <div className="botc-rems">{t.rems.map((m, k) => <span key={k}>{m}</span>)}</div>}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- 玩家
function PlayerView({ room, myId, openChat }) {
  const g = room.game;
  const me = seatOf(g, myId);
  const [peek, setPeek] = useState(false);
  const [info, setInfo] = useState(null);
  const [tab, setTab] = useState('seats');
  const inScript = ROLES;
  if (!me) return <div className="px-frame pad text-center c-dim">你在旁观</div>;
  const shown = ROLE[me.shown || me.role];
  return (
    <>
      <button className={`px-frame pad botc-mycard ${peek ? 'open' : ''}`} style={{ '--tc': TEAMS[shown.team].color }} onClick={() => setPeek(p => !p)}>
        {peek ? <>
          <RoleIcon id={shown.id} scale={4} />
          <div className="flex-1 text-left">
            <div className="fs-24" style={{ color: TEAMS[shown.team].color }}>{shown.name}</div>
            <div className="fs-12 c-dim">{TEAMS[shown.team].label}</div>
            <div className="fs-12 mt-1">{shown.ability}</div>
          </div>
        </> : <div className="flex-1 text-center"><G n="card" s={6} /><div className="fs-12 c-dim">点一下看身份（别让别人看到）</div></div>}
      </button>

      <div className="flex gap-2">
        <button className={`px-btn sm ${tab === 'seats' ? 'gold' : 'dark'}`} onClick={() => setTab('seats')}><G n="seat" /> 座位</button>
        <button className={`px-btn sm ${tab === 'roles' ? 'gold' : 'dark'}`} onClick={() => setTab('roles')}><G n="scroll" /> 角色表</button>
      </div>

      {tab === 'seats' && <>
        <Circle g={g}
          center={<Portrait role="botc" scale={3} />}
          token={s => ({ icon: s.id === myId && peek ? <RoleIcon id={shown.id} scale={2} /> : <span className="fs-18">{s.id === myId ? '我' : ''}</span>, cls: s.id === myId ? 'me' : '' })}
          onPick={s => s.id !== myId && !s.id.startsWith('off-') && openChat(pmKey(myId, s.id))} />
        <div className="fs-12 c-mute text-center">点别人的座位可以私聊</div>
      </>}
      {tab === 'roles' && <RoleTable onInfo={setInfo} roles={inScript} />}
      {info && <RoleSheet id={info} close={() => setInfo(null)} />}
    </>
  );
}

function RoleTable({ roles, inPlay, onInfo }) {
  return (
    <div className="px-frame pad space-y-3">
      {['town', 'out', 'minion', 'demon'].map(t => (
        <div key={t}>
          <div className="botc-teamhead" style={{ '--tc': TEAMS[t].color }}>{TEAMS[t].label}</div>
          {roles.filter(r => r.team === t).map(r => (
            <button key={r.id} className={`botc-roleline ${inPlay && !inPlay.has(r.id) ? 'off' : ''}`} onClick={() => onInfo?.(r.id)}>
              <RoleIcon id={r.id} scale={2} />
              <div className="flex-1 text-left">
                <div className="fs-18" style={{ color: TEAMS[t].color }}>{r.name}{inPlay?.has(r.id) && <span className="botc-inplay">在场</span>}</div>
                <div className="fs-12">{r.ability}</div>
              </div>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- 说书人
function Grimoire({ room, act, openChat }) {
  const g = room.game;
  const [tab, setTab] = useState('night');
  const [sel, setSel] = useState(null);
  const [reveal, setReveal] = useState(null);
  const inPlay = useMemo(() => new Set(g.seats.map(s => s.role)), [g.seats]);
  const setSeat = (i, patch) => act(gg => { Object.assign(gg.seats[i], patch); });
  const v = g.vote;

  const pickSeat = (s, i) => {
    if (v) { // 投票中：点座位 = 举手/放下
      if (!canVote(s) && !v.yes.includes(s.id)) return;
      act(gg => { const y = gg.vote.yes; gg.vote.yes = y.includes(s.id) ? y.filter(x => x !== s.id) : [...y, s.id]; });
      return;
    }
    setSel(i);
  };

  return (
    <>
      {v && <VoteBar g={g} act={act} />}
      <Circle g={g}
        center={<div className="text-center"><Portrait role="botc" scale={2} /><div className="botc-bluffs">{g.bluffs.map(id => <RoleIcon key={id} id={id} scale={1} />)}</div></div>}
        token={s => ({
          icon: <RoleIcon id={s.role} scale={2} />, color: TEAMS[ROLE[s.role].team].color, rems: s.rem,
          cls: [v?.yes.includes(s.id) && 'voted', v?.nominee === s.id && 'nominee', s.shown && 'shown'].filter(Boolean).join(' '),
        })}
        onPick={pickSeat} />

      <div className="botc-tabs">
        {[['night', 'moon', '顺序'], ['day', 'scale', '提名'], ['bluff', 'mask', '伪装'], ['ref', 'scroll', '角色'], ['log', 'pen', '记录']].map(([k, ic, l]) => (
          <button key={k} className={`px-btn sm ${tab === k ? 'gold' : 'dark'}`} onClick={() => setTab(k)}><G n={ic} /> {l}</button>
        ))}
      </div>

      {tab === 'night' && <NightList g={g} inPlay={inPlay} act={act} openChat={openChat} />}
      {tab === 'day' && <Nominate g={g} act={act} />}
      {tab === 'bluff' && (
        <div className="px-frame pad">
          <div className="flex gap-3 justify-center">
            {g.bluffs.map((id, k) => (
              <button key={k} className="botc-role on" style={{ '--tc': TEAMS[ROLE[id].team].color }} onClick={() => act(gg => {
                const pool = ROLES.filter(r => (r.team === 'town' || r.team === 'out') && !inPlay.has(r.id) && !gg.bluffs.includes(r.id));
                if (pool.length) gg.bluffs[k] = shuffle(pool)[0].id;
              })}><RoleIcon id={id} scale={3} /><span>{ROLE[id].name} <G n="swap" s={1} /></span></button>
            ))}
          </div>
          <div className="flex gap-2 mt-3 justify-center">
            <button className="px-btn blue sm" onClick={() => setReveal({ roles: g.bluffs })}><G n="phone" /> 全屏</button>
            {g.seats.filter(s => ROLE[s.role].team === 'demon').map(s => (
              <button key={s.id} className="px-btn red sm" disabled={s.id.startsWith('off-')} onClick={() => act((gg, r) => {
                gg.chats.push({ id: `b${Date.now().toString(36)}`, at: Date.now(), from: 'dm', ch: `dm:${s.id}`, kind: 'info', roles: [...gg.bluffs], text: '不在场' }); void r;
              })}><G n="chat" /> 发给恶魔 {s.name}</button>
            ))}
          </div>
        </div>
      )}
      {tab === 'ref' && <RoleTable roles={ROLES} inPlay={inPlay} />}
      {tab === 'log' && <div className="px-frame pad">{g.log.length ? g.log.map((l, i) => <div key={i} className="fs-12">{l}</div>) : <div className="c-mute fs-12">—</div>}</div>}

      {sel != null && <SeatSheet g={g} i={sel} inPlay={inPlay} setSeat={setSeat} act={act}
        close={() => setSel(null)} show={() => { setReveal({ seat: sel }); setSel(null); }}
        chat={() => { openChat(`dm:${g.seats[sel].id}`); setSel(null); }} />}
      {reveal && <Reveal g={g} r={reveal} close={() => setReveal(null)} />}
    </>
  );
}

function NightList({ g, inPlay, act, openChat }) {
  if (g.phase !== 'night') return <div className="px-frame pad text-center c-dim">白天：到「提名」页</div>;
  const steps = nightSteps(g.night === 1, inPlay, g.seats.length);
  return (
    <div className="px-frame pad space-y-2">
      {steps.map(st => {
        const holders = st.meta ? [] : g.seats.filter(s => s.role === st.id || (st.id === 'lunatic' && s.role === 'lunatic'));
        const dead = !st.meta && holders.every(s => s.dead);
        const done = g.done[st.id];
        return (
          <div key={st.id} className={`botc-step ${done ? 'done' : ''} ${dead ? 'dead' : ''}`}>
            <button className="botc-step-main" onClick={() => act(gg => { gg.done[st.id] = !gg.done[st.id]; })}>
              <span className="botc-check">{done && <G n="check" />}</span>
              {st.meta ? <G n={{ dusk: 'moon', dawn: 'sun', minioninfo: 'evil', demoninfo: 'evil' }[st.id] || 'book'} s={3} /> : <RoleIcon id={st.id} scale={2} />}
              <div className="flex-1 text-left">
                <div className="fs-18" style={{ color: st.meta ? 'var(--gold)' : TEAMS[st.team].color }}>{st.name}{dead && <G n="skull" />}</div>
                <div className="fs-12 c-dim">{st.text}</div>
              </div>
            </button>
            {holders.filter(s => !s.id.startsWith('off-')).map(s => (
              <button key={s.id} className="px-btn night sm" onClick={() => { if (WAKE[wakeRoleOf(s)]) act((gg, r) => { wake(r, s.id, wakeRoleOf(s)); }); openChat(`dm:${s.id}`); }}><G n="eye" /> {g.seats.indexOf(s) + 1}</button>
            ))}
            {st.id === 'minioninfo' || st.id === 'demoninfo' ? <button className="px-btn red sm" onClick={() => { if (!g.evilOpen) act(gg => { gg.evilOpen = true; logLine(gg, '恶魔阵营互认，聊天室开启'); }); openChat('evil'); }}><G n="evil" />{g.evilOpen ? '' : ' 开'}</button> : null}
          </div>
        );
      })}
    </div>
  );
}

function Nominate({ g, act }) {
  const [by, setBy] = useState(null);
  if (g.vote) return <div className="px-frame pad c-dim text-center">在座位圈上点举手的人</div>;
  return (
    <div className="px-frame pad">
      <div className="fs-12 c-dim mb-2">{by == null ? '① 谁提名？' : '② 提名谁？'}</div>
      <div className="botc-pickgrid">
        {g.seats.map((s, i) => (
          <button key={s.id} className={`botc-pickseat ${by === s.id ? 'on' : ''} ${s.dead ? 'dead' : ''}`}
            onClick={() => (by == null ? setBy(s.id) : act(gg => { gg.vote = { by, nominee: s.id, yes: [] }; logLine(gg, `${g.seats.findIndex(x => x.id === by) + 1}号 提名 ${i + 1}号`); }))}>
            <b>{i + 1}</b>{s.name}
          </button>
        ))}
      </div>
      {by != null && <button className="px-btn dark sm mt-2" onClick={() => setBy(null)}>重选</button>}
    </div>
  );
}

function VoteBar({ g, act }) {
  const v = g.vote;
  const nom = g.seats.findIndex(s => s.id === v.nominee);
  const need = threshold(g);
  const pass = v.yes.length >= need;
  const close = () => act(gg => {
    gg.seats.forEach(s => { if (s.dead && gg.vote.yes.includes(s.id)) s.ghost = false; });
    logLine(gg, `${nom + 1}号 得票 ${gg.vote.yes.length}/${need}${pass ? '，可处决' : ''}`);
    gg.vote = null;
  });
  return (
    <div className={`px-frame pad botc-votebar ${pass ? 'pass' : ''}`}>
      <span className="fs-18 flex items-center gap-2"><G n="scale" /> {nom + 1}号 {g.seats[nom].name}</span>
      <span className="fs-24 flex items-center gap-2"><G n="hand" s={3} /> {v.yes.length}/{need}</span>
      <button className="px-btn gold sm" onClick={close}><G n="check" /></button>
      <button className="px-btn dark sm" onClick={() => act(gg => { gg.vote = null; })}><G n="cross" /></button>
    </div>
  );
}

function SeatSheet({ g, i, inPlay, setSeat, act, close, show, chat }) {
  const s = g.seats[i];
  const r = ROLE[s.role];
  const rems = [...new Set([...ROLES.filter(x => inPlay.has(x.id)).flatMap(x => x.reminders.map(m => `${x.name}:${m}`)), ...GENERIC_REMINDERS])];
  const offline = s.id.startsWith('off-');
  return (
    <div className="botc-sheet" onClick={close}>
      <div className="px-frame pad botc-sheet-in" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <RoleIcon id={s.role} scale={3} />
          <div className="flex-1">
            <div className="fs-12 c-dim">{i + 1}号 {s.name}</div>
            <div className="fs-24" style={{ color: TEAMS[r.team].color }}>{r.name}</div>
          </div>
          <button className="px-btn dark sm" onClick={close}><G n="cross" /></button>
        </div>
        <div className="fs-12 mt-1">{r.ability}</div>

        <div className="botc-actions">
          <button className={`px-btn sm ${s.dead ? 'blue' : 'red'}`} onClick={() => act(gg => { gg.seats[i].dead = !s.dead; logLine(gg, `${i + 1}号 ${r.name} ${s.dead ? '复活' : '死亡'}`); })}><G n={s.dead ? 'heart' : 'skull'} /> {s.dead ? '复活' : '死亡'}</button>
          {s.dead && <button className="px-btn dark sm" onClick={() => setSeat(i, { ghost: !s.ghost })}><G n="ghost" /> {s.ghost ? '用票' : '还票'}</button>}
          <button className="px-btn gold sm" onClick={show}><G n="phone" /> 给看</button>
          {!offline && WAKE[wakeRoleOf(s)] && <button className="px-btn night sm" onClick={() => { act((gg, rr) => { wake(rr, s.id, wakeRoleOf(s)); }); chat(); }}><G n="eye" /> 叫醒</button>}
          {!offline && wakeRoleOf(s) === 'po' && <button className="px-btn night sm" onClick={() => { act((gg, rr) => { wake(rr, s.id, 'po3'); }); chat(); }}><G n="eye" /> 叫醒（选三名）</button>}
          {!offline && <button className="px-btn blue sm" onClick={chat}><G n="chat" /> 私聊</button>}
        </div>

        <div className="botc-chips mt-3">
          {s.rem.map((m, k) => <button key={k} className="botc-chip on" style={{ '--tc': '#f5c542' }} onClick={() => setSeat(i, { rem: s.rem.filter((_, j) => j !== k) })}>{m} <G n="cross" s={1} /></button>)}
        </div>
        <details className="mt-2"><summary className="fs-12 c-dim">＋ 标记</summary>
          <div className="botc-chips mt-2">
            {rems.map(m => <button key={m} className="botc-chip" style={{ '--tc': '#a99ccc' }} onClick={() => setSeat(i, { rem: [...s.rem, m] })}>{m}</button>)}
          </div>
        </details>
        <details className="mt-2"><summary className="fs-12 c-dim">换角色 / 他以为自己是…</summary>
          <div className="fs-12 c-dim mt-2">真实角色</div>
          <select className="botc-input" value={s.role} onChange={e => setSeat(i, { role: e.target.value })}>
            {ROLES.map(x => <option key={x.id} value={x.id}>{TEAMS[x.team].label} · {x.name}</option>)}
          </select>
          <div className="fs-12 c-dim mt-2">玩家手机上显示（疯子）</div>
          <select className="botc-input" value={s.shown || ''} onChange={e => setSeat(i, { shown: e.target.value || null })}>
            <option value="">= 真实角色</option>
            {ROLES.map(x => <option key={x.id} value={x.id}>{TEAMS[x.team].label} · {x.name}</option>)}
          </select>
        </details>
      </div>
    </div>
  );
}

function Reveal({ g, r, close }) {
  const seat = r.seat != null ? g.seats[r.seat] : null;
  const ids = seat ? [seat.shown || seat.role] : r.roles;
  return (
    <div className="botc-reveal" onClick={close}>
      {seat && <div className="fs-24 c-dim mb-4">{r.seat + 1}号 {seat.name}</div>}
      {ids.map(id => (
        <div key={id} className="mb-6 text-center">
          <RoleIcon id={id} scale={5} />
          <div className="fs-48 shadow-px" style={{ color: TEAMS[ROLE[id].team].color }}>{ROLE[id].name}</div>
          <div className="fs-18 mt-2 max-w-[520px]">{ROLE[id].ability}</div>
        </div>
      ))}
      <div className="fs-12 c-mute mt-6">点任意处关闭</div>
    </div>
  );
}
