// 大厅：玩家进来坐好；说书人（房主）排座位、选角色、发身份。
import { useState } from 'react';
import G from './glyphs';
import { roomLink } from '../../route';
import { useConfirm } from '../avalon/ui';
import { hostSwap } from '../room/seats';
import { ROLE, SCRIPTS, TEAMS, SETUP, counts, randomPick, rolesOf } from './roles';
import { RoleIcon } from './icons';
import { MIN_SEATS, MAX_SEATS, seatPlayers, checkPicked, startGame } from './botcRules';
import { Bar, More, Ring, RoleCell, Screen, Stat, isBadTeam } from './parts';
import { RoleBook } from './Refs';

const TEAM_ORDER = ['town', 'out', 'minion', 'demon'];

export default function Lobby(props) {
  return props.room.hostId === props.myId ? <Host {...props} /> : <Waiting {...props} />;
}

function Waiting({ room, myId, leave }) {
  const [book, setBook] = useState(false);
  const ps = seatPlayers(room), n = ps.length, me = ps.findIndex(p => p.id === myId);
  if (book) return <Screen tone="night"><RoleBook script={room.config?.script} back={() => setBook(false)} /></Screen>;
  const side = d => { const i = (me + d + n) % n; return `${i + 1} ${ps[i].name}`; };
  return (
    <Screen tone="night" data-testid="waiting">
      <Bar title={<>房间 <span className="gold" data-testid="room-code">{room.code}</span></>}><Stat label="已加入">{room.config?.count ? `${n} / ${room.config.count}` : n} 人</Stat><More onClick={leave} /></Bar>
      {n >= MIN_SEATS ? <Ring seats={ps} look={p => ({ me: p.id === myId, sub: p.id === myId ? '我' : '' })}><span>你坐</span><span className="s72 gold">{me + 1} 号</span></Ring>
        : <div className="body" style={{ alignItems: 'center', justifyContent: 'center' }}><span>你坐</span><span className="s72 gold">{me + 1} 号</span><span className="dim">{ps.map((p, i) => `${i + 1} ${p.name}`).join('、')}</span></div>}
      <div className="dock last">
        {n > 2 && <div className="hrow" style={{ lineHeight: '27px' }}><G n="seat" s={4} /><span>你两边应该是 {side(-1)} 和 {side(1)}。坐错了就告诉说书人。</span></div>}
        <button className="btn w" onClick={() => setBook(true)}><G n="scroll" s={3} />先看看角色表</button>
        <span className="dim" style={{ textAlign: 'center' }}>等说书人发身份…</span>
      </div>
    </Screen>
  );
}

function Host({ room, update, busy, leave }) {
  const confirm = useConfirm();
  const ps = seatPlayers(room), n = ps.length;
  const { picked = [], shift = 1, count, script = 'bmr' } = room.config || {};
  const ROLES = rolesOf(script);
  // 说书人可以先定人数、排好阵容，再等人进来；没定就跟着实际人数走
  const size = count || Math.max(MIN_SEATS, Math.min(MAX_SEATS, n));
  const [plan, setPlan] = useState(!!count || picked.length > 0);
  const [copied, setCopied] = useState(false);
  const [sel, setSel] = useState(null); // 点一个玩家，再点另一个 = 换座
  const [info, setInfo] = useState(null);
  const base = SETUP[size];
  const want = counts(size, picked, shift);
  const have = TEAM_ORDER.map(t => picked.filter(id => ROLE[id].team === t).length);
  const err = checkPicked(size, picked, shift) || (n < size ? `阵容好了，等 ${size - n} 人进来` : n > size ? `多了 ${n - size} 人，先改人数` : '');
  const setCfg = patch => update(r => { r.config = { picked: [], shift: 1, ...r.config, ...patch }; return r; });
  const step = d => update(r => { const c = { picked: [], shift: 1, ...r.config }; const now = c.count || Math.max(MIN_SEATS, Math.min(MAX_SEATS, seatPlayers(r).length)); r.config = { ...c, count: Math.max(MIN_SEATS, Math.min(MAX_SEATS, now + d)) }; return r; });
  const copy = async () => {
    try { await navigator.clipboard.writeText(roomLink('botc', room.code)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { await confirm({ title: '复制不了，请手动复制', body: roomLink('botc', room.code), ok: '好' }); }
  };
  const chosen = ps.find(p => p.id === sel);
  const tapSeat = p => {
    if (!chosen) return setSel(p.id);
    if (sel !== p.id) update(r => hostSwap(r, sel, p.id));
    setSel(null);
  };
  const kick = async () => { if (await confirm({ title: `请 ${chosen.name} 离开？`, ok: '移出', tone: 'danger' })) { update(r => { r.players = r.players.filter(x => x.id !== chosen.id); return r; }); setSel(null); } };
  const toggle = id => { setInfo(id); setCfg({ picked: picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id] }); };
  const big = n < MIN_SEATS && !plan;
  const invite = <button className={`btn ${big ? 'go big w' : 'sm'}`} onClick={copy}><G n={copied ? 'check' : 'link'} s={big ? 3 : 2} />{copied ? '已复制' : big ? '复制邀请链接' : '邀请'}</button>;
  const seats = <div className="g4">{ps.map((p, i) => <button key={p.id} className={`pl ${sel === p.id ? 'on' : ''}`} aria-pressed={sel === p.id} data-testid={`lobby-seat-${i + 1}`} onClick={() => tapSeat(p)}><span className="gold">{i + 1}</span> {p.name}</button>)}</div>;
  const seatHint = chosen ? <div className="hrow"><span className="grow">再点一个人，和 {chosen.name} 换座位</span><button className="btn sm red" onClick={kick}>移出</button></div> : <span className="dim">{n ? `${n} 名玩家，按坐的顺序排。点两个人可以换座位` : '还没有人进来。阵容可以先排好'}</span>;

  if (big) return (
    <Screen tone="night" data-testid="lobby-host">
      <Bar title="等玩家进来"><More onClick={leave} /></Bar>
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <span className="dim">房间号</span><span className="gold" data-testid="room-code" style={{ fontSize: 96, lineHeight: 1, letterSpacing: 8, paddingLeft: 8 }}>{room.code}</span>{invite}<span className="dim">发到群里，大家点开就能加入</span>
      </div>
      <div className="dock last">{n > 0 && <>{seatHint}{seats}</>}<button className="btn w" data-testid="plan" onClick={() => setPlan(true)}>先定人数，排阵容</button></div>
    </Screen>
  );
  const flex = picked.includes('godfather');
  return (
    <Screen tone="night" data-testid="lobby-host">
      <Bar title={<>房间 <span className="gold" data-testid="room-code">{room.code}</span></>}>{invite}<More onClick={leave} /></Bar>
      <div className="body">
        {seatHint}{n > 0 && seats}
        <div className="g2" style={{ gap: 6 }}>{Object.values(SCRIPTS).map(x => <button key={x.id} className={`seg ${script === x.id ? 'on' : ''}`} aria-pressed={script === x.id} data-testid={`script-${x.id}`} style={{ minHeight: 56, lineHeight: '22px' }} onClick={() => x.id !== script && (setInfo(null), setCfg({ script: x.id, picked: [], shift: 1 }))}>{x.name}<br /><span style={{ opacity: 0.8 }}>{x.hint}</span></button>)}</div>
        <div className="hrow" style={{ padding: '6px 6px 6px 12px', background: '#221a3c' }}>
          <span className="grow" style={{ lineHeight: '25px' }}>按几个人排<br /><span className={n > size ? 'gold' : 'dim'}>{n > size ? `来了 ${n} 人` : n < size ? `还差 ${size - n} 人` : '人齐了'}</span></span>
          {count && n >= MIN_SEATS && n <= MAX_SEATS && n !== size && <button className="btn sm go" data-testid="count-fit" onClick={() => setCfg({ count: null })}>改成 {n} 人</button>}
          <button className="btn sm" aria-label="少一个人" data-testid="count-less" disabled={size <= MIN_SEATS} onClick={() => step(-1)}>−</button>
          <span className="s24" data-testid="count" aria-live="polite" style={{ minWidth: 30, textAlign: 'center' }}>{size}</span>
          <button className="btn sm" aria-label="多一个人" data-testid="count-more" disabled={size >= MAX_SEATS} onClick={() => step(1)}>+</button>
        </div>
        {flex && <div className="hrow" style={{ padding: '6px 6px 6px 12px', background: '#4a3a12' }}><RoleIcon id="godfather" scale={1.5} /><span className="grow">教父：外来者 {want[1] - base[1] > 0 ? '+1' : '−1'}</span>{base[1] > 0 ? <button className="btn sm" onClick={() => setCfg({ shift: -shift })}><G n="swap" />换</button> : <span className="dim">这个人数只能 +1</span>}</div>}
        {picked.includes('baron') && <div className="hrow" style={{ padding: '6px 12px', background: '#4a3a12' }}><RoleIcon id="baron" scale={1.5} /><span>男爵：外来者 +2，镇民 −2</span></div>}
        {TEAM_ORDER.map((t, i) => <div key={t}>
          <div className="hrow" style={{ marginBottom: 6 }}><span className={`grow ${isBadTeam(t) ? 'evil' : 'good'}`}>{TEAMS[t].label}</span><span style={{ color: have[i] === want[i] ? '#8fe084' : '#f5c542' }}>{have[i]} / {want[i]}</span></div>
          <div className="g4">{ROLES.filter(r => r.team === t).map(r => <RoleCell key={r.id} id={r.id} tick on={picked.includes(r.id)} off={!picked.includes(r.id)} onClick={() => toggle(r.id)} />)}</div>
        </div>)}
      </div>
      <div className="dock last">
        <div className="peek">{info ? <><span className={isBadTeam(ROLE[info].team) ? 'evil' : 'good'}>{ROLE[info].name}</span> {ROLE[info].ability}</> : <span className="dim">点角色选上或拿掉，能力会显示在这里</span>}</div>
        <div className="g4" style={{ textAlign: 'center' }}>{TEAM_ORDER.map((t, i) => <div key={t} style={{ lineHeight: 1.25 }}><div className={isBadTeam(t) ? 'evil' : 'good'}>{TEAMS[t].label}</div><div className="s24" style={{ color: have[i] === want[i] ? '#8fe084' : '#f5c542' }}>{have[i]} / {want[i]}</div></div>)}</div>
        <div className="acts"><button className="btn" data-testid="random" onClick={() => { const p = randomPick(size, script); setInfo(null); setCfg({ picked: p.roles, shift: p.shift }); }}><G n="dice" s={3} />随机</button><button className="btn go grow" data-testid="start" disabled={!!err || busy} onClick={() => update(r => startGame(r))}>{err || '发身份，开局'}</button></div>
      </div>
    </Screen>
  );
}
