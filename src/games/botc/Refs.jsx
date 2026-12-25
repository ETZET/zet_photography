// 查资料的两页：角色表（玩家版带行动顺序）和记录。
import { useState } from 'react';
import G from './glyphs';
import { ROLE, SCRIPTS, STEP_META, TEAMS, rolesOf } from './roles';
import { RoleIcon } from './icons';
import { Bar, Hold, RoleCell, shortName, toneOf } from './parts';
import { noOf, tagOf } from './botcRules';

const META_ICON = { dusk: 'moon', dawn: 'sun', minioninfo: 'evil', demoninfo: 'evil' };
const place = (k, id) => { const i = SCRIPTS[ROLE[id].script].order[k].indexOf(id); return i < 0 ? '不行动' : `第 ${i} 个`; };
const whenOf = id => (Object.values(SCRIPTS[ROLE[id].script].order).some(o => o.includes(id)) ? `首夜${place('first', id)}，其他夜晚${place('other', id)}` : '不行动');

/** seats 只有说书人才传：标出谁在场。 */
export function RoleBook({ seats, back, script = 'bmr' }) {
  const ROLES = rolesOf(script);
  const dm = !!seats;
  const [team, setTeam] = useState('town');
  const [view, setView] = useState('list');
  const [night, setNight] = useState('other');
  const holder = id => { const i = seats?.findIndex(s => s.role === id) ?? -1; return i < 0 ? null : { no: i + 1, name: seats[i].name }; };
  const firstOf = t => (ROLES.find(r => r.team === t && holder(r.id)) || ROLES.find(r => r.team === t)).id;
  const [id, setId] = useState(() => firstOf('town'));
  const r = ROLE[id], h = holder(id);
  const steps = SCRIPTS[script].order[night];
  return (
    <>
      <Bar icon={back ? null : 'scroll'} back={back} title={dm ? '角色表' : SCRIPTS[script].name}>
        {dm ? <span className="dim" style={{ marginRight: 10 }}>亮着的在场</span>
          : <div className="hrow" style={{ gap: 6, marginRight: 6 }}>{[['list', '角色'], ['order', '行动顺序']].map(([k, l]) => <button key={k} className={`seg ${view === k ? 'on' : ''}`} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>}
      </Bar>
      {view === 'order' ? (
        <div className="body">
          <div className="g2" style={{ gap: 6 }}>{[['first', '首夜'], ['other', '其他夜晚']].map(([k, l]) => <button key={k} className={`seg ${night === k ? 'on' : ''}`} aria-pressed={night === k} onClick={() => setNight(k)}>{l}</button>)}</div>
          <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: `repeat(${Math.ceil(steps.length / 2)}, 46px)`, gap: '5px 6px' }}>
            {steps.map((k, i) => {
              const m = STEP_META[k];
              return (
                <button key={k} className="hrow" disabled={!!m} style={{ gap: 8, padding: '0 8px', background: m ? '#150f29' : '#221a3c', whiteSpace: 'nowrap', overflow: 'hidden' }}
                  onClick={() => { setView('list'); setTeam(ROLE[k].team); setId(k); }}>
                  <span className="gold" style={{ width: 22, textAlign: 'right' }}>{['dusk', 'dawn'].includes(k) ? '' : i}</span>
                  {m ? <span style={{ width: 36, textAlign: 'center' }}><G n={META_ICON[k]} s={3} /></span> : <RoleIcon id={k} scale={1.5} />}
                  <span className={m ? 'gold' : toneOf(k)}>{m ? m.name : shortName(k)}</span>
                </button>
              );
            })}
          </div>
          <span className="dim" style={{ lineHeight: '25px' }}>{night === 'first' ? '7 人以上才有爪牙信息和恶魔信息。没列出的角色首夜不行动。' : '没列出的角色夜里不行动。点角色看能力。'}</span>
        </div>
      ) : (
        <>
          <div className="body">
            <div className="g4">{Object.keys(TEAMS).map(t => <button key={t} className={`seg ${team === t ? 'on' : ''}`} style={{ padding: 0 }} aria-pressed={team === t} onClick={() => { setTeam(t); setId(firstOf(t)); }}>{TEAMS[t].label} {ROLES.filter(x => x.team === t).length}</button>)}</div>
            <div className="g4">{ROLES.filter(x => x.team === team).map(x => <RoleCell key={x.id} id={x.id} on={x.id === id} off={dm && !holder(x.id)} badge={holder(x.id)?.no} onClick={() => setId(x.id)} />)}</div>
          </div>
          <div className="dock" aria-live="polite" style={{ minHeight: 220 }}>
            <div className="hrow"><RoleIcon id={id} scale={3} /><div><div className={`s24 ${toneOf(id)}`}>{r.name}</div><div className="dim">{TEAMS[r.team].label}{dm && (h ? `，${h.no} ${h.name}` : '，不在场')}</div></div></div>
            <div style={{ lineHeight: '27px' }}>{r.ability}</div>
            <div className="note"><span className="gold">夜里：</span>{dm ? r.other || r.first || '不行动' : whenOf(id)}</div>
          </div>
        </>
      )}
    </>
  );
}

function LineIcon({ icon }) {
  const [k, id] = icon.split(':');
  return k === 'r' ? <RoleIcon id={id} scale={1.125} /> : <G n={id} s={3} />;
}

/** all：说书人，或结局之后。玩家平时只看得到公开的。 */
export function LogView({ g, all, myId, back }) {
  const parts = [];
  g.log.filter(l => all || l.pub).forEach(l => {
    const key = `${l.phase}${l.n}`;
    const p = parts[parts.length - 1];
    if (p?.key === key) p.rows.push(l); else parts.push({ key, phase: l.phase, n: l.n, rows: [l] });
  });
  return (
    <>
      <Bar icon={back ? null : 'pen'} back={back} title="记录"><span className="dim" style={{ marginRight: 10 }}>{all ? '最新的在上面' : '大家都能看到'}</span></Bar>
      <div className="body" data-testid="log">
        {!parts.length && <span className="dim" style={{ textAlign: 'center', marginTop: 40 }}>还没有记录</span>}
        {parts.map(p => (
          <section key={p.key} className={`lg ${p.phase === 'day' ? 'd' : ''}`}>
            <h2><G n={p.phase === 'day' ? 'sun' : 'moon'} />第 {p.n} {p.phase === 'day' ? '天' : '夜'}</h2>
            <div>{p.rows.map((l, i) => (
              <div key={i} className="hrow" style={{ alignItems: 'flex-start' }}><LineIcon icon={l.icon} />
                <div className="grow"><div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 }}><span>{l.t}</span>{l.v && <span className={l.tone || 'dim'}>{l.v}</span>}</div>{l.sub && <div className="dim">{l.sub}</div>}</div>
              </div>
            ))}</div>
          </section>
        ))}
      </div>
      {!all && myId && <div className="dock"><span className="dim">只有我能看到</span><Hold label="按住看我的线索" cover={<Clues g={g} myId={myId} />} /></div>}
    </>
  );
}

/** 说书人给过我的信息 + 我自己选过谁。 */
function Clues({ g, myId }) {
  const ms = g.chats.filter(m => m.ch === `dm:${myId}` && (m.kind === 'info' || m.kind === 'answer'));
  if (!ms.length) return <span className="s24">还没有线索</span>;
  return (
    <div style={{ alignSelf: 'stretch', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
      {ms.slice(-8).map(m => (
        <div key={m.id} className="note"><div className="dim">第 {m.night} {m.phase === 'day' ? '天' : '夜'}，{m.kind === 'info' ? '说书人告诉我' : '我选了'}</div>
          {m.kind === 'info' ? <InfoLines g={g} lines={m.lines} /> : <span>{answerText(g, m)}</span>}</div>
      ))}
    </div>
  );
}

/** 间谍看到的魔典。 */
const Grim = ({ g, rows }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left', width: '100%' }}>
    {rows.map(x => <div key={x.seat} className="hrow" style={{ gap: 8, padding: '4px 8px', background: '#150f29', lineHeight: '22px' }}><span className="gold" style={{ width: 22 }}>{noOf(g, x.seat)}</span><RoleIcon id={x.role} scale={1.25} />
      <span className="grow"><span className="ell" style={{ display: 'block' }}>{tagOf(g, x.seat).replace(/^\d+ /, '')} <span className={toneOf(x.role)}>{ROLE[x.role].name}</span>{x.dead ? '，已死' : ''}</span>{(x.shown || x.rem.length > 0) && <span className="dim">{[x.shown && `以为自己是${ROLE[x.shown].name}`, ...x.rem].filter(Boolean).join('、')}</span>}</span></div>)}
  </div>
);

export const answerText = (g, m) => m.skip || [(m.seats || []).map(id => tagOf(g, id)).join('、'), (m.roles || []).map(id => ROLE[id].name).join('、')].filter(Boolean).join('，猜 ');

export function InfoLines({ g, lines, big }) {
  return lines.map((l, i) => (
    <div key={i} style={{ marginTop: i ? 10 : 0 }}>
      {l.label && <div style={{ opacity: 0.8 }}>{l.label}</div>}
      {l.seats?.length > 0 && <div className={big ? 's36' : 's24'}>{l.seats.map(id => tagOf(g, id)).join('、')}</div>}
      {l.roles?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: big ? 'center' : 'flex-start' }}>
        {l.roles.map(id => <span key={id} style={{ textAlign: 'center' }}><RoleIcon id={id} scale={big ? 4 : 2} /><span style={{ display: 'block' }} className={big ? 's24' : ''}>{ROLE[id].name}</span></span>)}</div>}
      {l.grim && <Grim g={g} rows={l.grim} />}
      {l.text && <div className={big ? 's36' : 's24'}>{l.text}</div>}
    </div>
  ));
}
