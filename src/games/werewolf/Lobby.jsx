import { useState } from 'react';
import PixelSprite, { Portrait } from '../pixel/PixelSprite';
import WolfTable from './WolfTable';
import { Panel, Sheet, Check } from './parts';
import { DeckLine, BalanceBar, balanceOf, verdictOf } from './deck';
import { RulesView } from './RulesView';
import { roomLink } from '../../route';
import { IS_LOCAL } from '../avalon/roomStore';
import { requestSwap, answerSwap, cancelSwap, hostSwap, pendingFrom, pendingTo } from '../room/seats';
import { Who, useConfirm } from '../avalon/ui';
import {
  ROLES, ROLE_BLURB, GODS, MIN_PLAYERS, MAX_PLAYERS, buildDeck, effectiveConfig, newGame,
  VARIANTS, DEFAULT_RULES, changedRules, PRESETS, presetRules, presetOf, CUPID_MIN, isBabyWin, jglPossible,
} from './wolfRules';
import { addBot } from './bots';
import { EFFECT_TABLE, EFFECT_GAMES } from './effectTable';
import PlanPicker, { previewCount, planMismatch } from '../room/PlanPicker';
import './werewolf.css';

const IS_DEV = import.meta.env.DEV;
const inviteLink = code => roomLink('werewolf', code);

export default function Lobby({ room, myId, update, busy, shell }) {
  const confirm = useConfirm();
  const isHost = room.hostId === myId;
  const n = room.players.length;
  // the host can preview a planned head count before everyone has joined
  const tableN = previewCount(room, MIN_PLAYERS, MAX_PLAYERS);
  const cfg = effectiveConfig(tableN, room.config);
  const deck = buildDeck(tableN, cfg);
  const missing = Math.max(0, MIN_PLAYERS - n);
  // what a start right now would actually deal (the real head count)
  const realDeck = n >= MIN_PLAYERS ? buildDeck(n, effectiveConfig(n, room.config)) : null;
  const bal = deck.error ? null : balanceOf(tableN, cfg);
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState(null); // boards | rules | diy | cupid
  const preset = presetOf(room.config);
  // the board a DIY edit started from: setting win rates are measured against it
  const base = basePreset(room.config);
  const [ruleKey, setRuleKey] = useState(null); // the one house rule being changed
  // the 丘比特 mode sits on top of whichever board is picked
  const withMode = rules => ({ ...rules, cupid: cfg.rules.cupid || 'no' });
  const pickPreset = id => isHost && update(r => { r.config = { preset: id, auto: true, rules: { ...presetRules(id), cupid: r.config.rules?.cupid || 'no' } }; return r; });

  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteLink(room.code)); } catch { /* ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const custom = fn => isHost && update(r => {
    const cur = effectiveConfig(tableN, r.config);
    r.config = { ...r.config, base: basePreset(r.config), preset: 'custom', rules: cur.rules, wolves: cur.wolves, gods: [...cur.gods], auto: false };
    fn(r.config);
    return r;
  });
  const toggleGod = id => custom(c => { c.gods = c.gods.includes(id) ? c.gods.filter(x => x !== id) : GODS.filter(x => x === id || c.gods.includes(x)); });
  // seat swapping (seat 1 stays the host)
  const [picked, setPicked] = useState(null);
  const outgoing = pendingFrom(room, myId);
  const incoming = pendingTo(room, myId);
  const name = id => room.players.find(p => p.id === id)?.name || '?';
  const seatNo = id => room.players.findIndex(p => p.id === id) + 1;
  const onSeat = async id => {
    if (isHost) {
      if (!picked) { setPicked(id); return; }
      if (picked !== id) update(r => hostSwap(r, picked, id));
      setPicked(null);
      return;
    }
    const ok = await confirm({ title: '请求换位', body: <>和 <Who id={id} size="lg" /> 换位？他同意后，你坐 {seatNo(id)} 号，他坐 {seatNo(myId)} 号。</>, ok: '发送请求' });
    if (ok) update(r => requestSwap(r, myId, id));
  };
  const canTapSeat = id => id !== room.hostId && (isHost || (id !== myId && seatNo(myId) > 1));
  const kick = async id => {
    const ok = await confirm({ title: '移出房间', body: <>确定把 <Who id={id} /> 移出房间吗？</>, ok: '移出', tone: 'danger' });
    if (ok) { setPicked(null); update(r => { r.players = r.players.filter(p => p.id !== id); return r; }); }
  };
  const start = async () => {
    const mismatch = planMismatch(room);
    if (mismatch && !await confirm(mismatch)) return;
    // judge the deck that is really dealt: the people here now, not the planned head count
    const real = effectiveConfig(n, room.config);
    const odds = balanceOf(n, real);
    if (odds?.level === 'extreme' && !await confirm({
      title: `这样开局${odds.good > 50 ? '好人' : '狼人'}几乎必胜`,
      body: <>{real.wolves} 张狼牌，共 {2 * n} 张牌，好人胜率{odds.approx ? '不到 10%' : `约 ${odds.good}%`}。{odds.rec ? '这套规则在这个人数下很难配平，可以换一个板子。' : '可以选一个常用板子，牌组是调好的。'}</>,
      ok: '仍然开局', cancel: '回去调整', tone: 'danger',
    })) return;
    doStart();
  };
  const doStart = () => update(r => {
    // local multi-tab testing runs nights fast; real rooms use real-time pacing
    const timeScale = window.__wwTimeScale ?? (IS_LOCAL ? 0.15 : 1);
    r.game = newGame(r.players, { ...effectiveConfig(r.players.length, r.config), timeScale });
    r.phase = 'game';
    r.round = (r.round || 0) + 1;
    return r;
  });


  const boardName = PRESETS.find(p => p.id === preset)?.zh || '自定义';
  const cupidOn = cfg.rules.cupid === 'yes';
  const canStart = missing === 0 && !deck.error && !realDeck?.error;
  const recommended = effectiveConfig(tableN, { auto: true, rules: cfg.rules });
  const fixDeck = () => update(r => { r.config = { ...r.config, auto: true, rules: effectiveConfig(tableN, r.config).rules }; delete r.config.wolves; delete r.config.gods; return r; });
  const heading = missing > 0 ? `还差 ${missing} 人` : '人齐了';

  return (
    <div className="ww ww-page">
      <div className="ww-head">
        <h1 className="c-gold">村庄 · {n} 人</h1>
        <span className="ww-row"><span className="ww-l c-gold tracking-[0.12em]" data-testid="room-code">{room.code}</span><button className="px-btn dark sm" onClick={shell.openMenu} data-testid="open-menu">菜单</button></span>
      </div>
      <WolfTable seats={room.players} capacity={MIN_PLAYERS} myId={myId} onSeat={onSeat} heading={heading}
        sub={isHost ? (missing > 0 ? '把链接发给朋友' : '可以开局') : '等房主开局'}
        decorate={id => ({
          top: id === room.hostId ? <PixelSprite name="crown" scale={2} title="房主" /> : null,
          clickable: canTapSeat(id),
          cls: picked === id || outgoing?.to === id || incoming.some(s => s.from === id) ? 'picked' : '',
        })} />

      {incoming.map(s => (
        <Panel key={s.from} className="gold" data-testid="swap-request">
          <div className="ww-row flex-wrap"><Who id={s.from} size="lg" />想和你换位</div>
          <div className="ww-note">同意后，你坐 {seatNo(s.from)} 号，他坐 {seatNo(myId)} 号。</div>
          <div className="ww-half">
            <button className="px-btn dark" disabled={busy} onClick={() => update(r => answerSwap(r, myId, s.from, false))} data-testid="swap-no">拒绝</button>
            <button className="px-btn gold" disabled={busy} onClick={() => update(r => answerSwap(r, myId, s.from, true))} data-testid="swap-yes">同意</button>
          </div>
        </Panel>
      ))}
      {outgoing ? (
        <Panel className="tight" data-testid="seat-hint"><div className="ww-row flex-wrap">等 <Who id={outgoing.to} size="lg" /> 同意换位<button className="px-btn dark sm ml-auto" onClick={() => update(r => cancelSwap(r, myId))} data-testid="swap-cancel">取消请求</button></div></Panel>
      ) : picked && room.players.some(p => p.id === picked) ? (
        <Panel data-testid="seat-hint">
          <div className="ww-row flex-wrap">已选 <Who id={picked} size="lg" /></div>
          <div>再点一个座位，两个人就换位。</div>
          <div className="ww-half">
            <button className="px-btn dark" onClick={() => setPicked(null)} data-testid="pick-cancel">取消选择</button>
            <button className="px-btn red" disabled={busy} onClick={() => kick(picked)} data-testid="kick">移出房间</button>
          </div>
        </Panel>
      ) : incoming.length === 0 && (
        <>
          <button className="px-btn blue" onClick={copy} data-testid="copy-link">{copied ? <><Check />已复制</> : '复制邀请链接'}</button>
          {n > 2 && <div className="ww-note text-center" data-testid="seat-hint">{isHost ? '点一个座位，可以给他换位或移出房间。' : '点别人的座位，可以请求换位。1 号固定是房主。'}</div>}
        </>
      )}
      {isHost && IS_DEV && n < MAX_PLAYERS && <button className="px-btn dark sm" onClick={() => update(addBot)} data-testid="add-bot">+ 机器人（仅本地）</button>}

      <Panel data-testid="board">
        <div className="ww-row"><span className="c-gold flex-1 min-w-0" data-testid="board-name">{boardName}{tableN !== n ? `（按 ${tableN} 人）` : ''}</span>
          {isHost && <button className="px-btn dark sm" onClick={() => setView('boards')} data-testid="open-boards">换板子</button>}
          <button className="px-btn dark sm" onClick={() => setView('rules')} data-testid="toggle-rules">规则</button>
        </div>
        {deck.cards && <div data-testid="deck"><DeckLine deck={deck.cards} /></div>}
        {deck.error && <div className="c-evil">{deck.error}</div>}
        {!deck.error && realDeck?.error && <div className="c-evil" data-testid="real-deck-error">现在 {n} 人还开不了：{realDeck.error}</div>}
        {!deck.error && <BalanceBar bal={bal} wolves={cfg.wolves} total={2 * tableN} />}
        {!isHost && room.plan && <PlanPicker room={room} min={MIN_PLAYERS} max={MAX_PLAYERS} isHost={false} update={update} />}
      </Panel>

      <div className="ww-dock">
        {isHost
          ? <button className="px-btn gold lg block" disabled={busy || !canStart} onClick={start} data-testid="start-game">{missing > 0 ? `还差 ${missing} 人` : '发牌开局'}</button>
          : <Panel className="text-center c-dim">等 {name(room.hostId)} 开局</Panel>}
      </div>

      {view === 'rules' && <Sheet title="本局规则" onClose={() => setView(null)} testId="rules-sheet" closeId="close-rules"><RulesView n={tableN} cfg={cfg} rules={cfg.rules} /></Sheet>}
      {view === 'boards' && (
        <Sheet title="选板子" onClose={() => setView(null)} testId="presets" closeId="close-boards">
          <PlanPicker room={room} min={MIN_PLAYERS} max={MAX_PLAYERS} isHost={isHost} update={update} />
          <div>
            {PRESETS.map(p => {
              const pc = effectiveConfig(tableN, { auto: true, rules: withMode(presetRules(p.id)) });
              const short = !!p.min && tableN < p.min;
              return { p, short, pb: short ? null : balanceOf(tableN, pc) };
            })
              // balanced boards first; boards that can't be balanced (or need more players) sink to the bottom
              .sort((a, b) => ((a.short || a.pb?.level !== 'ok') - (b.short || b.pb?.level !== 'ok')))
              .map(({ p, pb, short }) => {
                const on = preset === p.id;
                const off = short || (pb && pb.level !== 'ok');
                return (
                  <button key={p.id} className={`ww-opt ${on ? 'on' : ''} ${off ? 'off' : ''}`} aria-pressed={on} onClick={() => pickPreset(p.id)} data-testid={`preset-${p.id}`}>
                    <span className="ww-row"><span>{p.zh}</span>
                      <span className={`ww-note ml-auto ${off ? 'c-evil' : ''}`} data-testid={short ? `preset-min-${p.id}` : undefined}>{short ? `至少 ${p.min} 人` : pb ? (off ? `${pb.good}%，${verdictOf(pb)}` : `好人胜率 ${pb.good}%`) : ''}</span></span>
                    <span className="ww-note">{p.desc}</span>
                  </button>
                );
              })}
            {preset === 'custom' && <div className="ww-opt on" data-testid="preset-custom"><span>自定义</span><span className="ww-note">在「自定义」里改过的牌组或规则。</span></div>}
          </div>
          <div className="ww-half">
            <button className="px-btn dark" onClick={() => setView('diy')} data-testid="toggle-diy">自定义</button>
            <button className="px-btn dark" onClick={() => setView('cupid')} data-testid="open-cupid"><PixelSprite name="heart" scale={2} />丘比特模式</button>
          </div>
          <div className="ww-foot"><button className="px-btn gold lg block" onClick={() => setView(null)} data-testid="use-board">用{boardName}</button></div>
        </Sheet>
      )}
      {view === 'cupid' && <CupidMode rules={cfg.rules} n={tableN} update={update} base={base} on={cupidOn} onClose={() => setView('boards')} />}
      {view === 'diy' && (ruleKey ? <RuleEditor k={ruleKey} rules={cfg.rules} update={update} n={tableN} base={base} onClose={() => setRuleKey(null)} /> : (
        <Sheet title="自定义" onClose={() => setView('boards')} testId="diy" closeId="close-diy"
          right={(preset === 'custom' || changedRules({ ...cfg.rules, cupid: 'no' }).length > 0) && <button className="px-btn dark sm" onClick={() => update(r => { r.config = { preset: 'standard', auto: true, rules: { ...DEFAULT_RULES, cupid: r.config.rules?.cupid || 'no' } }; return r; })} data-testid="reset-rules">恢复标准</button>}>
          <div className="ww-row">
            <span style={{ background: '#7a1f2c' }} className="shrink-0"><Portrait role="wolf" scale={2} /></span>
            <span><span className="block">狼人牌</span><span className="ww-note block">一共 {2 * tableN} 张牌</span></span>
            <span className="ww-row ml-auto">
              <button className="px-btn dark" disabled={cfg.wolves <= 1} onClick={() => custom(c => { c.wolves -= 1; })} aria-label="减少狼牌" data-testid="wolf-minus">－</button>
              <span className={`ww-xl text-center ${bal?.level === 'extreme' && bal.good < 50 ? 'c-evil' : ''}`} style={{ minWidth: 28 }} data-testid="wolf-count">{cfg.wolves}</span>
              <button className="px-btn dark" disabled={cfg.wolves >= tableN - 1} onClick={() => custom(c => { c.wolves += 1; })} aria-label="增加狼牌" data-testid="wolf-plus">＋</button>
            </span>
          </div>
          <div className="grid grid-cols-4 gap-3">
            {GODS.map(id => {
              const on = cfg.gods.includes(id);
              return <button key={id} className={`ww-god ${on ? 'on' : ''}`} onClick={() => toggleGod(id)} title={ROLE_BLURB[id]} aria-pressed={on} data-testid={`god-${id}`}><Portrait role={ROLES[id].sprite} scale={1.5} /><span>{ROLES[id].zh}</span><span className={on ? 'c-gold' : 'c-dim'}>{on ? '有' : '没有'}</span></button>;
            })}
          </div>
          {deck.error ? <Panel className="tight c-evil">{deck.error}</Panel> : <Panel className="tight"><BalanceBar bal={bal} wolves={cfg.wolves} total={2 * tableN} onFix={fixDeck} fixTo={recommended.wolves} /></Panel>}
          <div data-testid="variants">
            <div className="c-gold mb-2">规则</div>
            {VARIANTS.filter(v => !v.mode && (v.key !== 'babyMeet' || isBabyWin(cfg.rules)) && (v.key !== 'jglSkill' || jglPossible(cfg.rules))).map(v => {
              const o = v.opts.find(x => x[0] === cfg.rules[v.key]) || v.opts[0];
              return <button key={v.key} className="ww-set" onClick={() => setRuleKey(v.key)} data-testid={`rule-row-${v.key}`}><span className="ww-note">{v.zh}</span><b className={o[0] !== v.opts[0][0] ? 'mod' : ''}>{o[1]}</b></button>;
            })}
            <div className="ww-note mt-2">黄底的是改过的。各地玩法不一样，开局前和大家商量好再改。</div>
          </div>
          <div className="ww-foot"><button className="px-btn gold lg block" onClick={() => setView(null)} data-testid="use-diy">用这个配置</button></div>
        </Sheet>
      ))}
    </div>
  );
}

/** One house rule: what each option means and how much it shifts the balance. */
function RuleEditor({ k, rules, update, n, base, onClose }) {
  const v = VARIANTS.find(x => x.key === k);
  const eff = EFFECT_TABLE[base]?.[n];
  const baseRules = presetRules(base);
  const baseName = PRESETS.find(p => p.id === base)?.zh;
  const pct = val => (val === baseRules[k] ? eff.base : eff.opts[`${k}:${val}`]);
  const known = val => eff && (val === baseRules[k] || `${k}:${val}` in eff.opts);
  const set = val => update(r => { r.config = { ...r.config, base: basePreset(r.config), preset: 'custom', rules: { ...DEFAULT_RULES, ...(r.config.rules || {}), [k]: val } }; delete r.config.order; return r; });
  return (
    <Sheet title={v.zh} onClose={onClose} testId="rule-editor" closeId="close-rule">
      <div role="radiogroup" aria-label={v.zh} data-testid={`effect-${k}`}>
        {v.opts.map(([val, label, desc], i) => (
          <button key={val} role="radio" aria-checked={rules[k] === val} className={`ww-opt ${rules[k] === val ? 'on' : ''}`} onClick={() => set(val)} data-testid={`rule-${k}-${val}`}>
            <span className="ww-row"><span>{label}</span><span className="ww-note ml-auto">{i === 0 ? '常用　' : ''}{val === baseRules[k] ? '（板子）' : ''}{known(val) && <EffectPct v={pct(val)} base={eff.base} />}</span></span>
            {desc && <span className="ww-note">{desc}</span>}
          </button>
        ))}
      </div>
      {eff ? <div className="ww-note" data-testid="effect-note">百分比是「{baseName}」{n} 人推荐牌组只改这一条时的好人胜率，不改是 {eff.base}%。电脑模拟，每项 {EFFECT_GAMES} 局，差 2% 以内算误差。同时改好几条，效果不一定等于相加。</div>
        : <div className="ww-note">{n} 人没有这个板子的模拟数据。</div>}
      <div className="ww-foot"><button className="px-btn gold lg block" onClick={onClose} data-testid="rule-done">确定</button></div>
    </Sheet>
  );
}

/** 丘比特模式 sits on top of whichever board is picked. */
function CupidMode({ rules, n, update, base, on, onClose }) {
  const eff = EFFECT_TABLE[base]?.[n];
  const withCupid = eff?.opts['cupid:yes'];
  const tooFew = n < CUPID_MIN;
  const cfg = effectiveConfig(n, { auto: true, rules });
  const deck = on ? buildDeck(n, cfg) : null;
  const toggle = () => update(r => { r.config = { ...r.config, rules: { ...DEFAULT_RULES, ...(r.config.rules || {}), cupid: on ? 'no' : 'yes' } }; return r; });
  const Line = ({ children }) => <div className="ww-row items-start"><PixelSprite name="heart" scale={3} className="mt-1 shrink-0" /><span>{children}</span></div>;
  return (
    <Sheet title="丘比特模式" onClose={onClose} testId="cupid-mode" closeId="close-cupid">
      <div className="ww-mid"><Portrait role="cupid" scale={4.5} className={on ? 'px-bob' : ''} /><div>多一张丘比特牌（一定是好人阵营）。第一晚丘比特连两个人做情侣，可以连自己。</div></div>
      <Panel>
        <Line>一个人出局，另一个跟着殉情。</Line>
        <Line>情侣不能投对方出局。</Line>
        <Line>一好一狼的情侣，会和丘比特组成第三个阵营，活到只剩自己人才赢。情侣殉情后，丘比特也不回好人阵营。</Line>
      </Panel>
      {deck?.cards && <Panel className="tight"><DeckLine deck={deck.cards} /><BalanceBar bal={balanceOf(n, cfg)} /></Panel>}
      {withCupid != null && <div className="ww-note" data-testid="cupid-effect">{n} 人标准牌组，开启后好人胜率 {eff.base}% → <EffectPct v={withCupid} base={eff.base} />。电脑模拟，只作参考。</div>}
      <div className="ww-foot"><button className={`px-btn ${on ? 'dark' : 'pink'} lg block`} onClick={toggle} disabled={!on && tooFew} aria-pressed={on} data-testid="toggle-cupid">{on ? '关闭丘比特模式' : tooFew ? `还差 ${CUPID_MIN - n} 人（要 ${CUPID_MIN} 人）` : '开启丘比特模式'}</button></div>
    </Sheet>
  );
}

/** The preset a config came from (a DIY edit remembers it). */
function basePreset(cfg = {}) {
  if (cfg.base) return cfg.base;
  const p = presetOf(cfg);
  return p === 'custom' ? 'standard' : p;
}

/** A simulated good-camp win %, coloured by which side the change helps (±2 is noise). */
function EffectPct({ v, base }) {
  if (v == null) return <span className="c-mute">不能配</span>;
  const d = Math.round(v - base);
  const cls = d >= 3 ? 'c-good' : d <= -3 ? 'c-evil' : 'c-dim';
  return <span className={cls}>{Math.round(v)}%{Math.abs(d) >= 3 ? (d > 0 ? `（偏好人 +${d}）` : `（偏狼 ${d}）`) : ''}</span>;
}


