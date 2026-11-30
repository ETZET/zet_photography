// 你说我猜 in-game screens:
//  - the guesser: a full-screen forehead display (huge word, nod down = 猜对, head back = 跳过)
//  - their teammates: clock + "看他额头上的手机" (the word is only on the forehead)
//  - the other team: clock + a big 犯规 button
//  - between turns: last turn's words revealed + scoreboard; the next guesser taps 准备
import { useEffect, useRef, useState } from 'react';
import { Who, useConfirm, Confetti } from '../avalon/ui';
import { useImmersive } from '../room/immersive';
import { askMotion, useTilt, useCalibrate } from './tilt';
import {
  TEAM_ZH, D_ZH, THEME_BY_ID, currentId, curWord, ready, mark, foul, finishTurn, teamTurns, winner, leaders, newGame, noteSeen,
} from './nishuoRules';

const TEAM_CLS = ['ns-team0', 'ns-team1'];

function useNow(active, ms = 200) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let dead = false;
    const get = () => navigator.wakeLock.request('screen').then(l => { if (dead) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; document.removeEventListener('visibilitychange', vis); lock?.release().catch(() => {}); };
  }, [on]);
}

let actx = null;
function beep(kind) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx ||= new AC();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    const o = actx.createOscillator();
    const g = actx.createGain();
    const t = actx.currentTime;
    const [f1, f2, type, len] = { ok: [660, 990, 'square', 0.18], skip: [440, 330, 'triangle', 0.15], foul: [180, 140, 'sawtooth', 0.35], tick: [880, 880, 'square', 0.05], end: [520, 260, 'square', 0.6] }[kind];
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.linearRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.12, t);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + len + 0.02);
  } catch { /* no audio */ }
  try { navigator.vibrate?.(kind === 'foul' ? [80, 60, 80] : kind === 'ok' ? 40 : kind === 'end' ? 300 : 0); } catch { /* ignore */ }
}

const R_ZH = { ok: '猜对', skip: '跳过', foul: '犯规', time: '没猜完' };

function Scores({ g, me }) {
  const turns = teamTurns(g);
  return (
    <div className="ns-scores" data-testid="scores">
      {[0, 1].map(t => (
        <div key={t} className={`ns-score ${TEAM_CLS[t]} ${g.teams[me] === t ? 'mine' : ''}`}>
          <span className="fs-12">{TEAM_ZH[t]}{g.teams[me] === t ? '（你）' : ''}</span>
          <b className="fs-32">{g.score[t]}</b>
          {turns[0] !== turns[1] && <span className="fs-12 c-dim">每次 {(g.score[t] / turns[t]).toFixed(1)}</span>}
        </div>
      ))}
    </div>
  );
}

/** One finished turn's words, revealed. */
function TurnWords({ g, t }) {
  return (
    <div className="ns-turn" data-testid="turn-words">
      <div className="fs-12 mb-1"><Who id={g.seats[t.seat]} /> <span className={TEAM_CLS[t.team]}>{TEAM_ZH[t.team]}</span> 猜对 <b className="c-gold">{t.ok}</b> 个</div>
      <div className="ns-words">
        {t.words.map((x, i) => (
          <span key={i} className={`ns-w ${x.r}`} title={`${THEME_BY_ID[x.t]?.zh || ''} · ${D_ZH[x.d]}`}>
            {x.w}<small>{R_ZH[x.r]}{x.r === 'foul' && x.by ? <> · <Who id={x.by} /></> : ''}</small>
          </span>
        ))}
      </div>
    </div>
  );
}

/** The guesser's forehead screen. */
function Forehead({ g, me, act, now }) {
  useImmersive();
  const [flip, setFlip] = useState(() => { try { return localStorage.getItem('nishuo:flip2') === '1'; } catch { return false; } });
  const t = g.turn;
  const counting = now < t.startAt;
  const left = Math.max(0, Math.ceil((t.endAt - now) / 1000));
  const cur = curWord(g);
  const resolved = t.words.filter(x => x.r).length;
  // flash on every resolved word (mine or a foul from the other team)
  const [flash, setFlash] = useState(null);
  const seen = useRef(resolved);
  useEffect(() => {
    if (resolved > seen.current) {
      const r = t.words[resolved - 1].r;
      setFlash(r); beep(r);
      const tm = setTimeout(() => setFlash(null), 700);
      seen.current = resolved;
      return () => clearTimeout(tm);
    }
    seen.current = resolved;
    return undefined;
  }, [resolved]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastTick = useRef(null);
  useEffect(() => {
    const s = counting ? Math.ceil((t.startAt - now) / 1000) : left <= 5 ? left : null;
    if (s != null && s !== lastTick.current && s > 0) beep('tick');
    lastTick.current = s;
  }, [counting, left, now, t.startAt]);
  // right after 准备好了 the phone is still in hand, being looked at: learn the z sign
  const [cal, setCal] = useState(true);
  useEffect(() => { const tm = setTimeout(() => setCal(false), 1200); return () => clearTimeout(tm); }, []);
  useCalibrate(cal && counting);
  const live = !counting && left > 0;
  const doMark = r => live && act(x => mark(x, me, r, Date.now()));
  useTilt(live, dir => {
    doMark(dir === 'down' ? 'ok' : 'skip');
  }, flip);
  const ok = t.words.filter(x => x.r === 'ok').length;
  return (
    <div className={`ns-forehead ${flash ? `flash-${flash}` : ''}`} data-testid="forehead">
      {counting ? (
        <div className="ns-count">
          <div className="ns-big">{Math.max(1, Math.ceil((t.startAt - now) / 1000))}</div>
          <div className="fs-18">把手机横着举到额头上，屏幕朝外</div>
          <div className="fs-12 c-dim mt-2">猜对：低头往下翻 · 跳过：仰头往上翻</div>
        </div>
      ) : left <= 0 ? (
        <div className="ns-count"><div className="ns-big fs-48">时间到！</div></div>
      ) : (
        <>
          <div className="ns-hud"><span className={left <= 10 ? 'c-evil' : ''} data-testid="fh-clock">{left}″</span><span>猜对 {ok}</span><span>跳过 {t.skips}</span></div>
          <div className="ns-word" data-testid="fh-word">{flash === 'ok' ? '猜对！' : flash === 'skip' ? '跳过' : flash === 'foul' ? '犯规！' : cur?.w}</div>
          <div className="ns-taps">
            <button onClick={() => doMark('skip')} data-testid="tap-skip">跳过</button>
            <button onClick={() => doMark('ok')} data-testid="tap-ok">猜对</button>
          </div>
          <button className="ns-flip" onClick={() => { const v = !flip; setFlip(v); try { localStorage.setItem('nishuo:flip2', v ? '1' : '0'); } catch { /* ignore */ } }}>
            {flip ? '方向：已反转' : '翻的方向反了？'}
          </button>
        </>
      )}
    </div>
  );
}

export default function Board({ room, myId, update, busy }) {
  const confirm = useConfirm();
  const g = room.game;
  const isHost = room.hostId === myId;
  const act = fn => update(r => { fn(r.game, r); return noteSeen(r); });
  const playing = g.step === 'play';
  const now = useNow(playing, 200);
  useWakeLock(g.step !== 'end');
  const guesser = currentId(g);
  const meGuess = guesser === myId;
  const myTeam = g.teams[myId];
  const t = g.turn;
  useCalibrate(g.step === 'ready' && meGuess); // reading the 准备好了 screen: phone in hand, screen up

  // time's up: the guesser's phone ends the turn; the host steps in a bit later if it's asleep
  useEffect(() => {
    if (!playing) return undefined;
    const late = meGuess ? 0 : isHost ? 2500 : null;
    if (late == null) return undefined;
    const tm = setTimeout(() => act(x => { finishTurn(x, Date.now()); }), Math.max(0, t.endAt - Date.now()) + late + 50);
    return () => clearTimeout(tm);
  }, [playing, t?.endAt, meGuess, isHost]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastFoul = useRef(0);
  const callFoul = () => {
    if (Date.now() - lastFoul.current < 1200) return; // one tap = one foul
    lastFoul.current = Date.now();
    beep('foul');
    act(x => foul(x, myId, Date.now()));
  };
  const toLobby = async () => {
    if (g.step !== 'end' && !await confirm({ title: '回大厅？', body: '这一局会作废，所有人回到大厅。', ok: '回大厅', tone: 'danger' })) return;
    update(r => { r.phase = 'lobby'; r.game = null; return r; });
  };

  if (playing && meGuess) return <Forehead g={g} me={myId} act={act} now={now} />;

  const last = g.history[g.history.length - 1];
  const left = playing ? Math.max(0, Math.ceil((t.endAt - now) / 1000)) : 0;
  const counting = playing && now < t.startAt;

  if (g.step === 'end') {
    const w = winner(g);
    const top = leaders(g);
    return (
      <div className="flex flex-col gap-4 max-w-[720px] mx-auto" data-testid="end">
        {w != null && w === myTeam && <Confetti colors={['#f5c542', '#7fe0c8', '#fff6dc', '#d63c34']} />}
        <div className="px-frame gold pad text-center">
          <div className="fs-32 c-gold shadow-px">{w == null ? '平局！' : `${TEAM_ZH[w]}赢了！`}</div>
          <Scores g={g} me={myId} />
          {top[0]?.ok > 0 && <div className="fs-12 mt-2">最佳猜手：<Who id={top[0].id} /> 猜对 {top[0].ok} 个</div>}
        </div>
        <div className="px-frame pad">
          <div className="px-title">所有的词</div>
          <div className="flex flex-col gap-3">{g.history.map((h, i) => <TurnWords key={i} g={g} t={h} />)}</div>
        </div>
        {isHost ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="px-btn dark" onClick={toLobby} data-testid="to-lobby">回大厅</button>
            <button className="px-btn gold" disabled={busy} data-testid="again"
              onClick={() => update(r => { r.game = newGame(r.players, g.rules, { seen: r.seen }); r.round = (r.round || 0) + 1; return r; })}>再来一局</button>
          </div>
        ) : <div className="px-frame pad text-center c-dim">等房主开下一局…</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 max-w-[720px] mx-auto" data-testid="ns-board" data-step={g.step}>
      <Scores g={g} me={myId} />
      <div className="fs-12 c-dim text-center">第 {g.turnNo + 1} / {g.order.length} 位 · 下一位：{g.order[g.turnNo + 1] != null ? <Who id={g.seats[g.order[g.turnNo + 1]]} /> : '没有了'}</div>

      {g.step === 'ready' && (
        meGuess ? (
          <div className="px-frame gold pad text-center" data-testid="my-turn">
            <div className="fs-32 c-gold shadow-px">轮到你猜了！</div>
            <p className="fs-12 c-dim mt-2">点「准备好了」后倒数 3 秒，把手机横着举到额头上，屏幕朝外。<br />队友描述或比划，你来猜：猜对就低头把手机往下翻，跳过就仰头往上翻（不限次数）。<br />也可以直接点屏幕左右两边。</p>
            <button className="px-btn gold lg mt-4" disabled={busy} data-testid="ready"
              onClick={async () => { await askMotion(); beep('tick'); act(x => ready(x, myId, Date.now())); }}>准备好了</button>
          </div>
        ) : (
          <div className="px-frame pad text-center" data-testid="wait-ready">
            <div className="fs-18">等 <Who id={guesser} /> 准备…</div>
            <div className="fs-12 c-dim mt-1">{g.teams[guesser] === myTeam ? '他是你的队友：等下看他额头上的手机，描述给他听' : '他是对方的人：等下盯着他的队友，有人说了词里的字就按「犯规」'}</div>
          </div>
        )
      )}

      {playing && (
        <div className={`px-frame pad text-center ns-watch ${myTeam === t.team ? 'mate' : 'opp'}`} data-testid="watch">
          <div className="fs-12"><Who id={guesser} /> 在猜 · <span className={TEAM_CLS[t.team]}>{TEAM_ZH[t.team]}</span></div>
          <div className={`ns-big ${!counting && left <= 10 ? 'c-evil' : ''}`} data-testid="clock">{counting ? '准备' : `${left}″`}</div>
          <div className="fs-12 c-dim">这一轮猜对 <b className="c-gold">{t.words.filter(x => x.r === 'ok').length}</b> 个 · 跳过 {t.skips} 个</div>
          {myTeam === t.team ? (
            <div className="fs-18 mt-3">看他额头上的手机，描述给他听！<div className="fs-12 c-dim mt-1">不能说出词里的任何一个字，可以比划</div></div>
          ) : (
            <>
              <button className="ns-foul mt-4" onClick={callFoul} disabled={counting} data-testid="foul">犯规！</button>
              <div className="fs-12 c-dim mt-2">对方说了词里的字就按，这个词作废（不扣分）</div>
            </>
          )}
        </div>
      )}

      {g.step === 'ready' && last && (
        <div className="px-frame pad">
          <div className="px-title">刚才的词</div>
          <TurnWords g={g} t={last} />
        </div>
      )}

      {isHost && <button className="underline fs-12 c-mute self-center" onClick={toLobby} data-testid="to-lobby">回大厅（结束这局）</button>}
    </div>
  );
}
