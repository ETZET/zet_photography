// 说书人和玩家两边共用的界面零件。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import G from './glyphs';
import { ROLE, ROLES, TEAMS } from './roles';
import { RoleIcon } from './icons';
import { markText } from './botcRules';

export const isBadTeam = t => t === 'minion' || t === 'demon';
export const toneOf = role => (isBadTeam(ROLE[role].team) ? 'evil' : 'good');
const SHORT = { devilsadvocate: '代言人', pacifist: '和平主义' };
export const shortName = id => SHORT[id] || ROLE[id].name;

// 长按角色（图标或旁边的名字）看能力。图标带 data-role；按在名字上就往上找最近的、只含一个角色的那一块。
const LONG_MS = 450;
function roleAt(el) {
  if (!el?.closest || el.closest('.hold, .cover, .tip, input, textarea')) return null;
  const own = el.closest('[data-role]');
  if (own) return own.dataset.role;
  let box = el;
  for (let up = 0; up < 3 && box && !box.classList?.contains('bt'); up++, box = box.parentElement) {
    const ids = [...new Set([...box.querySelectorAll('[data-role]')].map(x => x.dataset.role))];
    if (ids.length === 1) return ids[0];
    if (ids.length > 1) return null;
  }
  return null;
}

export function RoleTip({ id, close }) {
  const r = ROLE[id];
  return (
    <div className="tip" data-testid="role-tip" onClick={close}>
      <div className="tipcard pop" onClick={close}>
        <div className="hrow"><span className={`tok ${isBadTeam(r.team) ? 'bad' : ''}`}><RoleIcon id={id} scale={2} /></span>
          <div><div className={`s24 ${toneOf(id)}`}>{r.name}</div><div className="dim">{TEAMS[r.team].label} · {isBadTeam(r.team) ? '邪恶' : '善良'}</div></div></div>
        <p style={{ lineHeight: '28px' }}>{r.ability}</p>
        <span className="dim s12">点任意处关闭</span>
      </div>
    </div>
  );
}

/** 全屏手机界面：盖住网站顶栏，桌面上居中。 */
export function Screen({ tone = '', children, ...rest }) {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add('px-immersive', 'bt-on');
    return () => html.classList.remove('px-immersive', 'bt-on');
  }, []);
  const [tip, setTip] = useState(null);
  const lp = useRef({});
  const stop = () => clearTimeout(lp.current.t);
  const down = e => {
    const id = roleAt(e.target);
    stop();
    lp.current = { x: e.clientX, y: e.clientY, fired: false };
    if (id) lp.current.t = setTimeout(() => { lp.current.fired = true; setTip(id); }, LONG_MS);
  };
  const move = e => { const st = lp.current; if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 10) stop(); };
  // 长按之后松手的那一下 click 不算点击（不然会顺手选上角色）
  const click = e => { if (lp.current.fired) { e.stopPropagation(); e.preventDefault(); lp.current.fired = false; } };
  return (
    <>
      <div className="bt-back" />
      <div className={`bt ${tone}`} {...rest} onPointerDownCapture={down} onPointerMoveCapture={move} onPointerUpCapture={stop} onPointerCancelCapture={stop}
        onClickCapture={click} onContextMenu={e => roleAt(e.target) && e.preventDefault()}>
        {children}
        {tip && <RoleTip id={tip} close={() => setTip(null)} />}
      </div>
    </>
  );
}

export function Bar({ icon, title, back, close, children }) {
  return (
    <div className="bar">
      {back && <button className="x44" aria-label="返回" onClick={back}><G n="back" s={3} /></button>}
      {icon && <G n={icon} s={3} />}
      <h1>{title}</h1>
      {children}
      {close && <button className="x44" aria-label="关闭" onClick={close}><G n="cross" s={3} /></button>}
    </div>
  );
}
export const Stat = ({ label, children }) => <div className="stat"><span className="s12 dim">{label}</span><span>{children}</span></div>;
export const More = ({ onClick }) => <button className="x44" aria-label="更多" data-testid="more" onClick={onClick}><span className="s24">⋯</span></button>;

export function Nav({ tabs, tab, setTab }) {
  return (
    <nav className="nav">
      {tabs.map(([k, icon, label, n]) => (
        <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} data-testid={`tab-${k}`} onClick={() => setTab(k)}>
          <G n={icon} />{label}{n > 0 && <span className="badge">{n}</span>}
        </button>
      ))}
    </nav>
  );
}

/** 按住才显示，松手（或切走）就盖上。 */
export function Hold({ children, label = '按住看身份', cover, onSeen }) {
  const [on, setOn] = useState(false);
  const ref = useRef(null);
  const [keep, setKeep] = useState(0);
  const off = () => setOn(false);
  useEffect(() => {
    if (!on) return undefined;
    window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off); window.addEventListener('blur', off); document.addEventListener('visibilitychange', off);
    return () => { window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', off); };
  }, [on]);
  const show = () => {
    const el = ref.current, app = el?.closest('.bt');
    if (cover && el && app) setKeep(app.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 10);
    setOn(true);
    onSeen?.();
  };
  return (
    <>
      {on && cover && <div className="cover" style={{ '--keep': `${keep}px` }}>{cover}</div>}
      <button ref={ref} className={`hold ${on ? 'on' : ''}`} style={on && cover ? { zIndex: 6, position: 'relative' } : undefined} data-testid="hold"
        onPointerDown={show} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } }} onKeyUp={off} onBlur={off}>
        {on && !cover ? children : <><G n="card" s={4} /><span>{on ? '松手就盖上' : label}</span></>}
      </button>
    </>
  );
}

/** align：莽夫换过阵营时用。 */
export function RoleFace({ id, align }) {
  const r = ROLE[id];
  const evil = align ? align === 'evil' : isBadTeam(r.team);
  return (
    <>
      <span className={`tok xl ${evil ? 'bad' : ''}`}><RoleIcon id={id} scale={5} /></span>
      <h1 className={`s48 ${toneOf(id)}`} style={{ marginTop: 12 }}>{r.name}</h1>
      <span className="s24">{TEAMS[r.team].label} · {evil ? '邪恶' : '善良'}阵营</span>
      <p className="s24" style={{ textAlign: 'left', lineHeight: '34px' }}>{r.ability}</p>
    </>
  );
}

// ---------------------------------------------------------------- 座位圈
// 座位沿屏幕边缘排开，1 号在上面中间，顺时针。[上排, 两侧各, 下排]
const SHAPE = { 5: [1, 2, 0], 6: [1, 2, 1], 7: [1, 3, 0], 8: [1, 3, 1], 9: [1, 3, 2], 10: [3, 3, 1], 11: [3, 3, 2], 12: [3, 3, 3], 13: [3, 4, 2], 14: [3, 4, 3], 15: [3, 4, 4] };

// 放不下时标记用的短写
const TIGHT = { 能力已用: '已用', 不会死亡: '不死', 免于处决: '免死', 今天外来者死亡: '外死', 今天无人死亡: '无死', 全员醉酒: '全醉', '3 次攻击': '3 次' };

/**
 * seats: g.seats；look(s, i) → { icon?, bad?, me?, now?, hand?, off?, sub?, subTone?, thinks?, rems? }
 * children 放在圈中间。
 */
export function Ring({ seats, look, pick, children, wait = [], waitText = '没看' }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 390, h: 500 });
  useLayoutEffect(() => {
    const el = box.current;
    const measure = () => setSize({ w: Math.min(430, el.clientWidth), h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = seats.length;
  const [t, s, b] = SHAPE[n] || SHAPE[7];
  const rows = 1 + s + (b ? 1 : 0);
  const h = Math.min(620, Math.max(size.h, rows * 68 + 8));
  const pitch = (h - 8) / rows;
  const dense = n > 9 || pitch < 122; // 放不下就缩小，标记改放到圈内侧
  const tk = dense ? Math.min(46, Math.max(38, pitch - 34)) : 56;
  const w = dense ? 80 : 98;
  const W = size.w;
  const slots = [];
  for (let i = 0; i < t; i++) slots.push([W / 2 + (i - (t - 1) / 2) * 92, 0, 'top']);
  for (let i = 0; i < s; i++) slots.push([W - 3 - w / 2, i + 1, 'right']);
  for (let i = b - 1; i >= 0; i--) slots.push([W / 2 + (i - (b - 1) / 2) * (b > 3 ? (W - 26) / 4 : 100), s + 1, 'bottom']);
  for (let i = s - 1; i >= 0; i--) slots.push([3 + w / 2, i + 1, 'left']);
  const inward = {
    left: { position: 'absolute', left: w - 14, top: 2, flexDirection: 'column', alignItems: 'flex-start' },
    right: { position: 'absolute', right: w - 14, top: 2, flexDirection: 'column', alignItems: 'flex-end' },
  };
  return (
    <div className="stage" ref={box}>
      <div className={`circle ${dense ? 'dense' : ''}`} style={{ height: h }}>
        {seats.map((p, i) => {
          const [x, row, side] = slots[(i + (t >> 1)) % n];
          const v = look(p, i);
          const rems = [v.now && ['now', v.now], wait.includes(p.id) && ['wait', waitText], p.dead && ['gone', dense ? (p.ghost ? '剩1票' : '无票') : p.ghost ? '死 · 剩1票' : '死 · 无票'], ...(v.rems || []).map(m => ['', dense ? TIGHT[markText(m)] || markText(m) : markText(m)])].filter(Boolean);
          const max = dense ? 2 : 3;
          const cls = ['tok', v.icon ? (v.bad ? 'bad' : '') : v.me ? 'me' : 'pub', p.dead && 'dead', v.hand && 'up', v.now && 'now', v.off && 'no', wait.includes(p.id) && 'wait'].filter(Boolean).join(' ');
          return (
            <button key={p.id} className="seat" data-testid={`seat-${i + 1}`} disabled={!pick || v.off} aria-pressed={v.now ? true : undefined}
              aria-label={`${i + 1}号 ${p.name}${v.icon ? ` ${ROLE[v.icon].name}` : ''}${p.dead ? ' 已死亡' : ''}${v.hand ? ' 已举手' : ''}${v.now ? ` ${v.now}` : ''}`}
              style={{ left: x - w / 2, top: 8 + row * pitch, width: w }} onClick={() => pick?.(p, i)}>
              <span className={cls} style={{ width: tk, height: tk }}>
                {v.icon ? <span className="face"><RoleIcon id={v.icon} scale={dense ? (tk > 42 ? 1.5 : 1.25) : 2} /></span> : <span>{i + 1}</span>}
                {v.hand && <span className="tag hand"><G n="hand" /></span>}
                {p.dead && <span className="tag skull"><G n="skull" /></span>}
                {v.thinks && <span className="tag mask"><G n="mask" /></span>}
              </span>
              <span className="nm ell" style={{ maxWidth: w }}><b>{i + 1}</b>{p.name}</span>
              {!dense && v.sub && <span className={`rl ${v.subTone || 'dim'}`}>{v.sub}</span>}
              {rems.length > 0 && <span className="rems" style={dense ? inward[side] : { alignSelf: { left: 'flex-start', right: 'flex-end' }[side] }}>
                {rems.slice(0, max).map(([k, m], j) => <span key={j} className={`chip ${k}`}>{j === max - 1 && rems.length > max ? `+${rems.length - max + 1}` : m}</span>)}
              </span>}
            </button>
          );
        })}
        {children && <div className="mid" style={{ width: W - 2 * w - (dense ? 76 : 10) }}>{children}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 角色格子
export function RoleCell({ id, on, off, badge, onClick, tick, disabled }) {
  const bad = isBadTeam(ROLE[id].team);
  return (
    <button className={`cell ${on ? 'on' : off ? 'off' : ''} ${bad ? 'bad' : ''}`} aria-pressed={!!on} disabled={disabled} data-testid={`role-${id}`} onClick={onClick}>
      <RoleIcon id={id} scale={2} /><span>{shortName(id)}</span>
      {badge && <span className="badge">{badge}</span>}
      {tick && on && <span className="tick"><G n="check" /></span>}
    </button>
  );
}

/** 按阵营分组的全部角色。 */
export function RoleGroups({ order = ['town', 'out', 'minion', 'demon'], has, pick }) {
  return order.map(t => (
    <div key={t}>
      <div className={isBadTeam(t) ? 'evil' : 'good'} style={{ marginBottom: 6 }}>{TEAMS[t].label}</div>
      <div className="g4">{ROLES.filter(r => r.team === t).map(r => <RoleCell key={r.id} id={r.id} on={has(r.id)} onClick={() => pick(r.id)} />)}</div>
    </div>
  ));
}
