import { useState } from 'react';
import PixelSprite from '../pixel/PixelSprite';
import RoundTable from '../avalon/RoundTable';
import { roomLink } from '../../route';
import { requestSwap, answerSwap, cancelSwap, hostSwap, pendingFrom, pendingTo } from '../room/seats';
import { Who, useConfirm } from '../avalon/ui';
import { THEMES } from './words.js';
import {
  MIN_PLAYERS, MAX_PLAYERS, TEAM_ZH, TIME_OPTS, ROUND_OPTS, LEVEL_OPTS, defaultConfig, themeStats, poolOf, teamOfSeat, newGame, freshCount,
} from './nishuoRules';
import { addBot } from './bots';

const IS_DEV = import.meta.env.DEV;
const TEAM_CLS = ['ns-team0', 'ns-team1'];

/** Difficulty bar: 5 pips for the score + a 简单/普通/难 split. */
export function DiffMeter({ t }) {
  const s = themeStats(t);
  return (
    <span className="ns-diff" title={`难度 ${s.score.toFixed(1)} / 5：简单 ${s.counts[0]} · 普通 ${s.counts[1]} · 难 ${s.counts[2]}`}>
      <span className="ns-pips" aria-hidden>{[1, 2, 3, 4, 5].map(i => <i key={i} className={s.score >= i - 0.25 ? 'on' : s.score >= i - 0.75 ? 'half' : ''} />)}</span>
      <b>{s.score.toFixed(1)}</b>
      <span className="ns-split" aria-hidden>
        <i className="e" style={{ flexGrow: s.share[0] }} /><i className="m" style={{ flexGrow: s.share[1] }} /><i className="h" style={{ flexGrow: s.share[2] }} />
      </span>
    </span>
  );
}

export default function Lobby({ room, myId, update, busy }) {
  const confirm = useConfirm();
  const isHost = room.hostId === myId;
  const n = room.players.length;
  const missing = Math.max(0, MIN_PLAYERS - n);
  const rules = { ...defaultConfig().rules, ...(room.config?.rules || {}) };
  const pool = poolOf(rules);
  const fresh = freshCount(pool, room.seen);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState(null);
  const outgoing = pendingFrom(room, myId);
  const incoming = pendingTo(room, myId);
  const seatNo = id => room.players.findIndex(p => p.id === id) + 1;
  const name = id => room.players.find(p => p.id === id)?.name || '?';

  const copy = async () => {
    try { await navigator.clipboard.writeText(roomLink('nishuo', room.code)); } catch { /* ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const onSeat = async id => {
    if (isHost) {
      if (!picked) { setPicked(id); return; }
      if (picked !== id) update(r => hostSwap(r, picked, id));
      setPicked(null);
      return;
    }
    const ok = await confirm({ title: '请求换位', body: <>想和 <Who id={id} /> 换位吗？换了位置就换了队。对方同意后生效。</>, ok: '发送请求' });
    if (ok) update(r => requestSwap(r, myId, id));
  };
  const canTapSeat = id => id !== room.hostId && (isHost || (id !== myId && seatNo(myId) > 1));
  const kick = async id => {
    const ok = await confirm({ title: '移出房间', body: <>确定把 <Who id={id} /> 移出房间吗？</>, ok: '移出', tone: 'danger' });
    if (ok) update(r => { r.players = r.players.filter(p => p.id !== id); return r; });
  };
  const setRule = (key, val) => isHost && update(r => { r.config = { ...(r.config || {}), rules: { ...defaultConfig().rules, ...(r.config?.rules || {}), [key]: val } }; return r; });
  const toggleTheme = id => {
    const cur = rules.themes || [];
    setRule('themes', cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  };
  const start = () => update(r => {
    r.game = newGame(r.players, { ...defaultConfig().rules, ...(r.config?.rules || {}) }, { seen: r.seen });
    r.phase = 'game';
    r.round = (r.round || 0) + 1;
    return r;
  });
  const teamSize = [0, 1].map(t => room.players.filter((_, i) => teamOfSeat(i) === t).length);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr] items-start">
      <div className="px-frame pad">
        <div className="px-title">房间 · {n}/{MAX_PLAYERS} 人</div>
        <RoundTable
          seats={room.players}
          capacity={Math.max(MIN_PLAYERS, n)}
          myId={myId}
          onSeatClick={onSeat}
          decorate={id => {
            const t = teamOfSeat(room.players.findIndex(p => p.id === id));
            return {
              top: <>{id === room.hostId && <PixelSprite name="crown" scale={2} title="房主" />}<span className={`px-tag ${TEAM_CLS[t]}`}>{TEAM_ZH[t]}</span></>,
              clickable: canTapSeat(id),
              cls: picked === id || outgoing?.to === id ? 'picked' : '',
              corner: isHost && id !== myId
                ? <span className="px-kick" role="button" tabIndex={0} onClick={e => { e.stopPropagation(); kick(id); }} title="移出房间" aria-label="移出房间" data-testid="kick">✕</span>
                : null,
            };
          }}
          center={
            <>
              <div className="fs-24 c-gold shadow-px">{missing > 0 ? `还差 ${missing} 人` : '可以开始了！'}</div>
              <div className="fs-12 c-dim">单号<span className="ns-team0">甲队</span> {teamSize[0]} 人 · 双号<span className="ns-team1">乙队</span> {teamSize[1]} 人</div>
            </>
          }
        />
        {incoming.map(s => (
          <div key={s.from} className="px-frame gold pad flex flex-wrap items-center justify-between gap-2 mt-2" data-testid="swap-request">
            <span><Who id={s.from} />（{seatNo(s.from)} 号）想和你换位</span>
            <span className="flex gap-2">
              <button className="px-btn dark sm" disabled={busy} onClick={() => update(r => answerSwap(r, myId, s.from, false))}>拒绝</button>
              <button className="px-btn gold sm" disabled={busy} onClick={() => update(r => answerSwap(r, myId, s.from, true))}>同意</button>
            </span>
          </div>
        ))}
        <div className="fs-12 c-dim text-center mt-2">
          {outgoing
            ? <>已请求和 {name(outgoing.to)} 换位，等对方同意… <button className="underline" onClick={() => update(r => cancelSwap(r, myId))}>取消</button></>
            : isHost
              ? (picked ? <>已选 {name(picked)}，再点一个座位和他换</> : '单号是甲队、双号是乙队；点两个座位给他们换')
              : '单号甲队、双号乙队；点别人请求换位（换位就换队）'}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
          <button className="px-btn blue" onClick={copy}>{copied ? '已复制 ✓' : '复制邀请链接'}</button>
          {isHost && IS_DEV && n < MAX_PLAYERS && <button className="px-btn dark sm" onClick={() => update(addBot)} data-testid="add-bot">+ 机器人（仅本地）</button>}
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="px-frame pad" data-testid="themes">
          <div className="px-title">{isHost ? '选主题' : '本局主题'}</div>
          <p className="fs-12 c-dim mb-3">可以多选。难度 1–5 分按主题里每个词的难度算出来；下面的色条是 <span className="ns-e">简单</span> · <span className="ns-m">普通</span> · <span className="ns-h">难</span> 的比例。</p>
          <div className="ns-themes">
            {THEMES.map(t => {
              const on = rules.themes.includes(t.id);
              return (
                <button key={t.id} className={`ns-theme ${on ? 'on' : ''}`} disabled={!isHost} aria-pressed={on} onClick={() => toggleTheme(t.id)} data-testid={`theme-${t.id}`}>
                  <span className="flex items-center justify-between gap-2 w-full"><span className="fs-18">{on ? '● ' : '○ '}{t.zh}</span><span className="fs-12 c-mute">{t.words.length} 词</span></span>
                  <span className="fs-12 c-dim text-left w-full">{t.desc}</span>
                  <DiffMeter t={t} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-frame pad" data-testid="settings">
          <div className="px-title">规则</div>
          {[
            ['level', '难度', LEVEL_OPTS.map(o => [o[0], o[1]]), (LEVEL_OPTS.find(o => o[0] === rules.level) || LEVEL_OPTS[0])[3]],
            ['time', '每人上场时间', TIME_OPTS, '时间到自动换下一位'],
            ['rounds', '轮数', ROUND_OPTS, '两队轮流上场，所有人都上过场后比总分'],
          ].map(([key, label, opts, note]) => (
            <div key={key} className="mb-3">
              <div className="fs-12 mb-1">{label}</div>
              <div className="px-seg" role="radiogroup" aria-label={label}>
                {opts.map(([val, zh], i) => (
                  <button key={val} role="radio" aria-checked={rules[key] === val} disabled={!isHost} className={rules[key] === val ? 'on' : ''}
                    onClick={() => setRule(key, val)} data-testid={`rule-${key}-${val}`}>{zh}{i === 0 && <sup className="px-star-rec">★</sup>}</button>
                ))}
              </div>
              <div className="fs-12 c-dim mt-1">{note}</div>
            </div>
          ))}
          <ul className="fs-12 c-dim leading-relaxed list-disc pl-5">
            <li>猜的人把手机横着举在额头上；猜对往下翻，跳过往上翻（跳过不限次数）。</li>
            <li>队友可以说也可以比划，但不能说出词里的任何一个字。</li>
            <li>对方队发现犯规就在自己手机上按「犯规」：这个词作废，不扣分。</li>
          </ul>
        </div>

        {isHost ? (
          <div className="px-sticky-cta">
            <button className="px-btn gold lg block" disabled={busy || missing > 0 || pool.length < 30} onClick={start} data-testid="start-game">
              {missing > 0 ? `还差 ${missing} 人` : pool.length < 30 ? '多选几个主题' : `开始 · ${rules.themes.length} 个主题 ${pool.length} 词`}
            </button>
            {room.seen?.length > 0 && <div className="fs-12 c-dim text-center mt-1" data-testid="fresh">这个房间已经出过 {room.seen.length} 个词；这次选的词里还有 {fresh} 个没出过，会先出这些</div>}
          </div>
        ) : (
          <div className="px-frame pad text-center c-dim">等待房主开始…</div>
        )}
      </div>
    </div>
  );
}
