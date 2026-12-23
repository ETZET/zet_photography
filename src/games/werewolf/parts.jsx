// Building blocks shared by the 双身份狼人 lobby and board.
import { Portrait } from '../pixel/PixelSprite';
import { Who, WhoList } from '../avalon/ui';
import { ROLES } from './wolfRules';
import { FACT_ROWS, cardTone } from './facts';

const px = (vb, d) => function Px({ s = 14, c = 'currentColor' }) {
  return <svg width={s} height={s} viewBox={`0 0 ${vb} ${vb}`} shapeRendering="crispEdges" aria-hidden className="shrink-0"><path d={d} fill={c} /></svg>;
};
export const Heart = px(7, 'M1 1h2v1h1v-1h2v1h1v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-2h1z');
export const Cross = px(7, 'M0 0h2v1h1v1h1v-1h1v-1h2v2h-1v1h-1v1h1v1h1v2h-2v-1h-1v-1h-1v1h-1v1h-2v-2h1v-1h1v-1h-1v-1h-1z');
export const Arrow = px(7, 'M0 3h4v-2h1v1h1v1h1v1h-1v1h-1v1h-1v-2h-4z');
export const Check = px(7, 'M6 1h1v2h-1v1h-1v1h-1v1h-2v-1h-1v-1h-1v-2h1v1h1v1h1v-1h1v-1h1v-1h1z');
export const Swap = px(9, 'M2 1h1v7h-1zM1 2h1v1h-1zM3 2h1v1h-1zM6 1h1v7h-1zM5 6h1v1h-1zM7 6h1v1h-1z');

/** Two life cards: heart = still there, cross = gone. */
export function LifeCards({ n, size = 'sm' }) {
  const s = { sm: [10, 7], md: [20, 14], lg: [60, 49] }[size];
  return (
    <span className={`ww-lives ${size}`} role="img" aria-label={n ? `剩 ${n} 条命` : '出局'}>
      {[0, 1].map(i => <i key={i} className={i < n ? 'on' : ''}>{i < n ? <Heart s={s[0]} c="#d23a44" /> : <Cross s={s[1]} c="#a99ccc" />}</i>)}
    </span>
  );
}

/** What an action does to someone's lives, before it's confirmed. */
export function Outcome({ left, text, why }) {
  return (
    <div className="ww-row" data-testid="outcome">
      <LifeCards n={left} size="md" />
      <span className="min-w-0"><span className="block">{text}</span>{why && <span className="ww-note ww-why block">{why}</span>}</span>
    </div>
  );
}

/** An identity card. state: now | wait | dead. */
export function Card({ role, w = 96, state = 'now' }) {
  const r = ROLES[role];
  const art = w >= 120 ? 3.5 : w >= 90 ? 2.5 : w >= 56 ? 1.5 : 1;
  return (
    <span className={`ww-card ${r.team} ${role === 'cupid' ? 'cupid' : ''} ${state}`} style={{ width: w, height: Math.round(w * 1.26) }} role="img" aria-label={`${r.zh}${state === 'dead' ? '（没了）' : ''}`}>
      <Portrait role={r.sprite} scale={art} />
      {state === 'dead' && <span className="ww-card-x"><Cross s={Math.floor(w / 11) * 7} c="#ff8a80" /></span>}
    </span>
  );
}
export const CardBack = ({ w = 52, h }) => <span className="ww-back" style={{ width: w, height: h || Math.round(w * 1.26) }} aria-hidden />;

export const RoleTag = ({ card, dead }) => <span className={`px-tag ${cardTone(card)} ${dead ? 'lost' : ''}`}>{ROLES[card].zh}</span>;
export const CampTag = ({ camp }) => <span className={`px-tag solid ${{ wolf: 'evil', good: 'good', love: 'pink' }[camp.key]}`}>{camp.zh}{camp.extra ? ` · ${camp.extra}` : ''}</span>;

export function Facts({ f }) {
  return <div className="ww-facts">{FACT_ROWS.map(([k, zh]) => <span key={k} className="contents"><span className="c-dim">{zh}</span><span>{f[k]}</span></span>)}</div>;
}

export const Panel = ({ parch, className = '', children, ...p }) => <div className={`ww-panel ${parch ? 'parch' : ''} ${className}`} {...p}>{children}</div>;

/** Full-screen page over the table. */
export function Sheet({ title, onClose, right, children, testId, closeId }) {
  return (
    <div className="ww-sheet" data-testid={testId} role="dialog" aria-label={title}>
      <div className="ww-sheet-in">
        <div className="ww-head">
          <button className="px-btn dark sm" onClick={onClose} data-testid={closeId}>返回</button>
          <h2 className="ww-l c-gold flex-1">{title}</h2>
          {right}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Announcement in the middle of the screen. */
export function Modal({ tone = '', onClose, children, foot, testId }) {
  return (
    <div className="px-overlay ww ww-modal" onClick={onClose} data-testid={testId}>
      <div className={`ww-modal-box px-pop ${tone}`} onClick={e => e.stopPropagation()}>{children}</div>
      {foot && <div className="ww-modal-foot">{foot}</div>}
    </div>
  );
}

/** Votes as bars: who got how many, and from whom. The 警长's vote counts 1.5. */
export function Tally({ votes, sheriff, out }) {
  const by = {};
  Object.entries(votes).forEach(([v, t]) => { if (t) (by[t] ||= []).push(v); });
  const none = Object.keys(votes).filter(v => !votes[v]);
  const weight = vs => vs.reduce((n, v) => n + (v === sheriff ? 1.5 : 1), 0);
  const total = Math.max(1, weight(Object.keys(votes)));
  const rows = Object.entries(by).sort((a, b) => weight(b[1]) - weight(a[1]));
  return (
    <div className="flex flex-col gap-3">
      {rows.map(([t, vs]) => (
        <div key={t}>
          <div className="ww-row"><Who id={t} size="lg" /><span className="ww-bar"><i className={t === out ? 'top' : ''} style={{ width: `${(weight(vs) / total) * 100}%` }} /></span><span className={t === out ? 'c-evil' : ''}>{weight(vs)} 票</span></div>
          <div className="ww-note flex flex-wrap items-center gap-x-1"><span>投他的人</span><WhoList ids={vs} />{vs.includes(sheriff) && <span>（警长算 1.5 票）</span>}</div>
        </div>
      ))}
      {none.length > 0 && <div className="ww-note flex flex-wrap items-center gap-x-1"><span>弃票</span><WhoList ids={none} /></div>}
    </div>
  );
}
