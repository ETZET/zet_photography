// 大厅：玩家进来坐好；说书人（房主）选角色、发身份、开局。
import { useState } from 'react';
import G from './glyphs';
import { roomLink } from '../../route';
import { useConfirm } from '../avalon/ui';
import { ROLES, ROLE, TEAMS, counts, randomPick } from './roles';
import { RoleIcon } from './icons';
import { MIN_SEATS, MAX_SEATS, seatPlayers, checkPicked, startGame } from './botcRules';

const TEAM_ORDER = ['town', 'out', 'minion', 'demon'];

export default function Lobby({ room, myId, update, busy }) {
  const confirm = useConfirm();
  const isDm = room.hostId === myId;
  const ps = seatPlayers(room);
  const n = ps.length;
  const { picked = [], shift = 1 } = room.config || {};
  const [copied, setCopied] = useState(false);
  const [info, setInfo] = useState(null);
  const want = counts(Math.max(MIN_SEATS, Math.min(MAX_SEATS, n)), picked, shift);
  const have = TEAM_ORDER.map(t => picked.filter(id => ROLE[id].team === t).length);
  const err = checkPicked(n, picked, shift);
  const setCfg = patch => update(r => { r.config = { picked: [], shift: 1, ...r.config, ...patch }; return r; });

  const copy = async () => {
    try { await navigator.clipboard.writeText(roomLink('botc', room.code)); } catch { /* ignore */ }
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };
  const addOffline = () => update(r => {
    const k = r.players.filter(p => p.isBot).length + 1;
    r.players.push({ id: `off-${Date.now().toString(36)}`, name: `线下${k}`, isBot: true });
    return r;
  });
  const kick = async p => {
    if (await confirm({ title: `请 ${p.name} 离开？`, ok: '移出', tone: 'danger' })) update(r => { r.players = r.players.filter(x => x.id !== p.id); return r; });
  };
  const toggle = id => setCfg({ picked: picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id] });

  return (
    <div className="botc space-y-4">
      {/* 座位 */}
      <section className="px-frame pad">
        <div className="flex items-center justify-between mb-3">
          <div className="fs-18 flex items-center gap-2"><G n="seat" /> {n}<span className="c-dim fs-12"> / {MIN_SEATS}–{MAX_SEATS}</span></div>
          <button className="px-btn blue sm" onClick={copy}>{copied ? <><G n="check" /> 已复制</> : <><G n="link" /> 邀请</>}</button>
        </div>
        <div className="botc-lobby-seats">
          <div className="botc-lobby-seat dm"><span className="botc-num"><G n="book" /></span>{room.players.find(p => p.id === room.hostId)?.name}</div>
          {ps.map((p, i) => (
            <button key={p.id} className={`botc-lobby-seat ${p.id === myId ? 'me' : ''}`} disabled={!isDm} onClick={() => kick(p)}>
              <span className="botc-num">{i + 1}</span>{p.isBot && <G n="nophone" />}{p.name}
            </button>
          ))}
          {isDm && n < MAX_SEATS && <button className="botc-lobby-seat add" onClick={addOffline}><G n="plus" /><G n="nophone" /></button>}
        </div>
      </section>

      {/* 角色 */}
      <section className="px-frame pad">
        <div className="flex items-center justify-between mb-2">
          <div className="botc-need">
            {TEAM_ORDER.map((t, i) => (
              <span key={t} className={have[i] === want[i] ? 'ok' : ''} style={{ '--tc': TEAMS[t].color }}>{TEAMS[t].label} {have[i]}/{want[i]}</span>
            ))}
          </div>
          {isDm && <button className="px-btn blue sm" disabled={n < MIN_SEATS} onClick={() => { const p = randomPick(n); setCfg({ picked: p.roles, shift: p.shift }); }}><G n="dice" /> 随机</button>}
        </div>
        {picked.includes('godfather') && (
          <button className="botc-chip on mb-2" style={{ '--tc': TEAMS.minion.color }} disabled={!isDm} onClick={() => setCfg({ shift: -shift })}>
            教父：外来者 {shift > 0 ? '+1' : '−1'} <G n="swap" />
          </button>
        )}
        {TEAM_ORDER.map(t => (
          <div key={t} className="botc-role-grid mb-2">
            {ROLES.filter(r => r.team === t).map(r => (
              <button key={r.id} className={`botc-role ${picked.includes(r.id) ? 'on' : ''}`} style={{ '--tc': TEAMS[t].color }}
                onClick={() => (isDm ? toggle(r.id) : setInfo(r.id))} onContextMenu={e => { e.preventDefault(); setInfo(r.id); }}>
                <RoleIcon id={r.id} scale={2} />
                <span>{r.name}</span>
              </button>
            ))}
          </div>
        ))}
        <div className="fs-12 c-mute">{isDm ? '点选角色 · 长按看能力' : '点角色看能力'}</div>
      </section>

      {isDm
        ? <button className="px-btn gold lg block" disabled={!!err || busy} onClick={() => update(r => startGame(r))}>{err || '发身份 · 开局'}</button>
        : <div className="px-frame pad text-center c-dim">等说书人发身份…</div>}

      {info && <RoleSheet id={info} close={() => setInfo(null)} />}
    </div>
  );
}

export function RoleSheet({ id, close }) {
  const r = ROLE[id];
  return (
    <div className="botc-sheet" onClick={close}>
      <div className="px-frame pad botc-sheet-in text-center" onClick={e => e.stopPropagation()}>
        <RoleIcon id={id} scale={4} />
        <div className="fs-24 mt-2" style={{ color: TEAMS[r.team].color }}>{r.name}</div>
        <div className="fs-12 c-dim">{TEAMS[r.team].label}</div>
        <div className="fs-18 mt-2 text-left">{r.ability}</div>
        <button className="px-btn dark sm mt-3" onClick={close}>关闭</button>
      </div>
    </div>
  );
}
