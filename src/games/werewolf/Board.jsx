import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PixelSprite, { Portrait } from '../pixel/PixelSprite';
import WolfTable from './WolfTable';
import { Who, WhoList, useConfirm, Confetti } from '../avalon/ui';
import { factsOf, FACT_ROWS, campOf, didWin, livesAtDawn, livesAfter, inDeck, newsNow } from './facts';
import { Heart, Arrow, Swap, LifeCards, Outcome, Card, CardBack, RoleTag, CampTag, Facts, Panel, Sheet, Modal, Tally } from './parts';
import { RulesView } from './RulesView';
import {
  ROLES, jglBlurb, canDouble, isJgl, activeCard, isAlive, isWolfCamp, lives, activeWolves, score, isNightWolf, isMuted, voters, canSelfSave,
  isBaby, babies, isBabyWin, nextSpeaker, speakerNow, candidates, FORCE_AFTER_MS, cupidOf, isLover, partnerOf, thirdParty, cupidAct,
  swapCards, lockCards, guardAct, wolfAct, seerAct, witchAct, ackLoss, settleNight, forceNight, startVote, castVote, nightfall,
  newGame, effectiveConfig,
  electSign, electCloseSign, electQuit, electStartVote, electVote, electVoters, electCandidates, sheriffOrder, passBadge, badgePending, seerSeesWolf, seerByCamp, wolfAim, wolfUnpick, jglPossible, CUPID_BLURB,
} from './wolfRules';
import './werewolf.css';

const WIN = {
  good: { zh: '好人胜利', cls: 'c-good', confetti: ['#4f7df0', '#8fb0ff', '#f5c542', '#fff6dc'] },
  wolf: { zh: '狼人胜利', cls: 'c-evil', confetti: ['#e04848', '#ff8a80', '#8b52d6', '#170f22'] },
  love: { zh: '情侣胜利', cls: 'c-pink', confetti: ['#f27aa8', '#ffd1e6', '#f5c542', '#fff6dc'] },
};
const isNight = step => step === 'night' || step === 'witch';
const SPEAK_HINT_S = 90;
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function useNow(active, ms = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

/** The action buttons sit right on top of the bottom bar, whatever its height is now (covered / shown). */
function useBarHeight() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const root = document.documentElement;
    const set = () => root.style.setProperty('--ww-bar', `${Math.ceil(window.innerHeight - el.getBoundingClientRect().top + 6)}px`);
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener('resize', set);
    set();
    return () => { ro.disconnect(); window.removeEventListener('resize', set); root.style.removeProperty('--ww-bar'); };
  }, []);
  return ref;
}

/** Keep phones awake during a game: a sleeping phone stalls the night. */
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

export default function Board({ room, myId, update, busy, shell }) {
  const confirm = useConfirm();
  const g = room.game;
  const isHost = room.hostId === myId;
  const byId = useMemo(() => Object.fromEntries(room.players.map(p => [p.id, p])), [room.players]);
  const seats = g.seats.map(id => byId[id] || { id, name: '?' });
  const mine = activeCard(g, myId);
  const [target, setTarget] = useState(null);
  const [mode, setMode] = useState(null); // witch: 'poison'
  const [pair, setPair] = useState([]); // 丘比特's two picks
  const [double, setDouble] = useState(false); // 金刚狼: strike both lives
  const [sheet, setSheet] = useState(null); // log | rules | cards | help | recap
  const [shownIn, setShownIn] = useState(null); // my identity stays covered until I ask, in each game anew
  const [seenLoss, setSeenLoss] = useState(null);
  const act = fn => update(r => { fn(r.game); return r; });
  const roomKey = `${room.code}:${room.round}`;
  const shown = shownIn === roomKey;
  const setShown = v => setShownIn(v ? roomKey : null);

  useEffect(() => { setTarget(null); setMode(null); setPair([]); setDouble(false); }, [g.step, g.night]);
  // a new game starts with no page from the last one left open
  useEffect(() => { setSheet(null); setSeenLoss(null); }, [roomKey]);
  useWakeLock(g.step !== 'end');

  // the host's phone ends each night once it's due (clock-driven, so night length leaks nothing)
  useEffect(() => {
    if (!isHost || g.step !== 'witch' || g.settleAt == null) return undefined;
    const go = () => act(x => settleNight(x));
    let again;
    // try again if that write is lost, or the night would never end
    const t = setTimeout(() => { go(); again = setInterval(go, 6000); }, Math.max(0, g.settleAt - Date.now()) + 50);
    return () => { clearTimeout(t); clearInterval(again); };
  }, [isHost, g.step, g.settleAt, g.night]); // eslint-disable-line react-hooks/exhaustive-deps

  const task = g.step === 'night' ? nightTask(g, myId) : null;
  const witching = g.step === 'witch' && mine === 'witch' && !g.acts.witchDone;
  const iConfirm = g.step === 'confirm' && g.confirm.ids.includes(myId) && !(myId in g.confirm.acked);
  const lossKey = `${roomKey}:${g.day}:${g.confirm?.then}:${g.dead[myId]}`;
  const lossOpen = seenLoss === lossKey;
  const pickBadge = iConfirm && badgePending(g, myId);
  const pickShot = iConfirm && !pickBadge && lossOpen && g.confirm.hunter === myId;

  // the table is waiting for me: put away whatever page I was reading, so I notice
  const needsMe = !!task || witching || iConfirm || speakerNow(g) === myId
    || (g.step === 'vote' && isAlive(g, myId) && voters(g).includes(myId) && !(myId in g.votes))
    || (g.step === 'elect' && ((g.elect.phase === 'sign' && !(myId in g.elect.sign)) || (g.elect.phase === 'vote' && electVoters(g).includes(myId) && !(myId in g.elect.votes))));
  useEffect(() => { if (needsMe) setSheet(null); }, [needsMe, g.step]);

  // which seats can I tap right now?
  const pickable = id => {
    if (!isAlive(g, id)) return false;
    switch (g.step) {
      case 'night': {
        if (task === 'cupid') return true;
        if (task === 'guard') return id !== g.guardLast;
        if (task === 'seer') return id !== myId;
        return task === 'wolf' || (isNightWolf(g, myId) && myId in g.acts.wolves);
      }
      case 'witch': return witching && mode === 'poison';
      case 'confirm': return (pickBadge || pickShot) && id !== myId;
      case 'elect': return g.elect.phase === 'vote' && electVoters(g).includes(myId) && electCandidates(g).includes(id);
      case 'vote': return isAlive(g, myId) && voters(g).includes(myId) && id !== myId && candidates(g).includes(id) && id !== partnerOf(g, myId);
      default: return false;
    }
  };
  const onSeat = id => {
    if (task === 'cupid') { setPair(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id].slice(-2))); return; }
    setTarget(id);
    // wolves point in the open (to the pack): tapping again after committing changes the pick
    if (g.step === 'night' && isNightWolf(g, myId) && (task === 'wolf' || myId in g.acts.wolves)) {
      act(x => { if (myId in x.acts.wolves) wolfUnpick(x, myId); wolfAim(x, myId, id); });
    }
  };
  // lovers and 丘比特 see the hearts; everyone does at the end
  const seesLove = g.lovers && (isLover(g, myId) || cupidOf(g) === myId || g.step === 'end');
  const wolfView = g.step === 'night' && isNightWolf(g, myId);
  const wolfMates = wolfView ? activeWolves(g) : [];

  const seatTag = id => {
    const n = (t, tone) => ({ text: t, tone });
    if (g.step === 'vote' && isMuted(g, id)) return n('禁票', 'grey');
    if (g.step === 'vote' && (g.pk || []).includes(id)) return n('PK', 'evil');
    if (g.step === 'vote' && id in g.votes) return n('已投', 'ok');
    if (wolfView) {
      const k = wolfMates.filter(w => g.acts.wolves[w] === id).length;
      const aimed = wolfMates.filter(w => !(w in g.acts.wolves) && g.acts.aim?.[w] === id).length;
      if (k) return n(`刀${k > 1 ? `×${k}` : ''}`, 'evil');
      if (aimed) return n(`瞄${aimed > 1 ? `×${aimed}` : ''}`, 'evil');
      if (id !== myId && wolfMates.includes(id)) return n('狼友', 'evil');
    }
    if (witching && g.potions.save && g.acts.kill === id) return n('被刀', 'evil');
    if (task === 'guard' && id === g.guardLast) return n('昨晚守过', 'grey');
    const e = g.step === 'elect' ? g.elect : null;
    if (e?.phase === 'vote' && electVoters(g).includes(id) && id in e.votes) return n('已投', 'ok');
    if (speakerNow(g) === id) return n(g.step === 'dusk' || (g.speak?.lastWords || []).includes(id) ? '遗言' : '发言', 'gold');
    if (e?.quit.includes(id)) return n('已退选', 'grey');
    if (e && e.phase !== 'sign' && electCandidates(g).includes(id)) return n('竞选', 'good');
    if (g.step === 'day' && g.speak?.pk && g.speak.order.includes(id)) return n('PK', 'evil');
    return null;
  };
  const pickTone = task === 'guard' ? 'guard' : task === 'cupid' ? 'love' : task === 'seer' || g.step === 'elect' || pickBadge ? 'picked' : 'target';
  const decorate = id => {
    const L = lives(g, id);
    return {
      top: (
        <>
          {L ? <LifeCards n={L} /> : <span className="ww-out">出局</span>}
          {L === 1 && <span className="ww-left1">剩1</span>}
          {g.sheriff === id && <PixelSprite name="badge" scale={1.8} title="警长" />}
          {seesLove && isLover(g, id) && <PixelSprite name="heart" scale={2} title="情侣" />}
        </>
      ),
      aria: L ? `剩 ${L} 条命` : '出局',
      tag: seatTag(id),
      cls: [!L && 'out', (target === id || pair.includes(id)) && pickTone].filter(Boolean).join(' '),
      role: g.step === 'end' ? ROLES[g.hands[id].cards[0]].sprite : null,
      clickable: pickable(id),
    };
  };

  const [heading, sub] = (() => {
    switch (g.step) {
      case 'night': case 'witch': {
        const who = task ? ROLES[task].zh : witching ? '女巫' : null;
        return [`第 ${g.night} 夜`, who ? `${who}行动中` : '天黑请闭眼'];
      }
      case 'elect': return [g.elect.pk ? '警长 PK' : g.elect.phase === 'vote' ? '警长投票' : '竞选警长', {
        sign: `${Object.keys(g.elect.sign).length}/${g.seats.filter(id => isAlive(g, id)).length} 已选`,
        speak: `${Math.min(g.elect.at + 1, g.elect.order.length)}/${g.elect.order.length} 发言`,
        vote: `${Object.keys(g.elect.votes).length}/${electVoters(g).length} 已投`,
      }[g.elect.phase]];
      case 'confirm': return ['请稍候', '掉命的人在看牌'];
      case 'day': {
        if (g.speak?.pk) return ['平票 PK', '再说一轮'];
        if (g.speak?.pick && !speakerNow(g)) return ['天亮了', '等警长决定'];
        const peace = !g.lastNight?.lost.length && g.rules?.peace === 'three' ? `平安夜 ${g.peaceStreak}/3` : null;
        return ['发言', peace || (g.speak ? `${Math.min(g.speak.at + 1, g.speak.order.length)}/${g.speak.order.length}` : '')];
      }
      case 'vote': return [g.pk ? 'PK 投票' : '放逐投票', `${Object.keys(g.votes).length}/${voters(g).length} 已投`];
      case 'dusk': return ['黄昏', speakerNow(g) ? '遗言' : '准备天黑'];
      default: return ['', ''];
    }
  })();
  const title = isNight(g.step) ? `第 ${g.night} 夜` : g.step === 'arrange' ? `开局 · ${g.seats.filter(id => g.hands[id].locked).length}/${g.seats.length} 人已排好` : g.step === 'end' ? '结局' : g.day ? `第 ${g.day} 天` : '开局';

  const cover = () => { setShown(false); setSheet(null); };
  const revealKey = { g, roomKey };
  const overlays = (
    <>
      <News {...revealKey} paused={!!sheet || !!shell.menuOpen} />
      <SeerReveal {...revealKey} myId={myId} />
      <LoveReveal {...revealKey} myId={myId} />
      {sheet === 'log' && <Sheet title="记录" onClose={() => setSheet(null)} testId="log-sheet" closeId="close-log"><PublicLog g={g} /></Sheet>}
      {sheet === 'rules' && <Sheet title="本局规则" onClose={() => setSheet(null)} testId="rules-sheet" closeId="close-rules"><RulesView n={g.seats.length} cfg={{ ...effectiveConfig(g.seats.length, room.config), rules: g.rules }} rules={g.rules} /></Sheet>}
      {sheet === 'cards' && <MyCards g={g} myId={myId} onClose={() => setSheet(null)} onCover={cover} onHelp={() => setSheet('help')} />}
      {sheet === 'help' && <RoleHelp g={g} myId={myId} onClose={() => setSheet(null)} />}
      {sheet === 'recap' && <Sheet title="每晚复盘" onClose={() => setSheet(null)} testId="timeline" closeId="close-recap"><NightTimeline g={g} /></Sheet>}
    </>
  );
  const header = (
    <div className="ww-head">
      <h1 className="c-gold whitespace-nowrap">{title}</h1>
      <span className="flex">
        {g.log.length > 0 && <button className="px-btn dark sm" onClick={() => setSheet('log')} data-testid="open-log">记录</button>}
        <button className="px-btn dark sm" onClick={() => setSheet('rules')} data-testid="open-rules">规则</button>
        <button className="px-btn dark sm" onClick={shell.openMenu} data-testid="open-menu">菜单</button>
      </span>
    </div>
  );

  if (g.step === 'arrange') return <div className="ww ww-page">{header}<Arrange {...{ g, myId, act, busy }} onHelp={() => setSheet('help')} />{overlays}</div>;
  if (g.step === 'end') return <div className="ww ww-page">{header}<EndPanel {...{ g, myId, isHost, update, busy, confirm }} onRecap={() => setSheet('recap')} />{overlays}<Confetti colors={WIN[g.winner].confetti} /></div>;
  // I just lost a life: the first page gives nothing away, the second has my new identity
  if (iConfirm && !pickBadge && !pickShot) {
    return (
      <div className="ww ww-page">
        {lossOpen ? <NewIdentity g={g} myId={myId} busy={busy} onAck={() => { cover(); act(x => ackLoss(x, myId)); }} /> : <LossCover g={g} myId={myId} onOpen={() => setSeenLoss(lossKey)} />}
        {overlays}
      </div>
    );
  }

  return (
    <div className={`ww ww-page ${g.seats.length > 8 ? 'crowd' : ''}`}>
      {isNight(g.step) && <div className="px-night" aria-hidden />}
      {header}
      <WolfTable seats={seats} myId={myId} decorate={decorate} onSeat={onSeat} heading={heading} sub={sub} />
      <div data-testid="action-panel" key={`${g.step}-${g.night}-${mode}`} className="px-slide">
        <ActionPanel {...{ g, myId, isHost, act, busy, target, setTarget, mode, setMode, confirm, task, witching, pair, pickBadge, pickShot, double, setDouble, cover }} />
      </div>
      {isHost && isNight(g.step) && <ForceDawn g={g} act={act} busy={busy} confirm={confirm} />}
      <div className="ww-dock"><IdentityBar g={g} myId={myId} shown={shown} setShown={setShown} onOpen={() => setSheet('cards')} /></div>
      {overlays}
    </div>
  );
}

/** Host-only, and only once a night has dragged on: someone's phone probably fell asleep. */
function ForceDawn({ g, act, busy, confirm }) {
  const now = useNow(true, 2000);
  if (now - g.nightStart < FORCE_AFTER_MS * (g.timeScale ?? 1) || g.acts.witchDone) return null; // done: dawn comes by itself
  const go = async () => {
    if (await confirm({ title: '不等了，直接天亮？', body: '还没行动的人，今晚当作没行动。已经选好的照常生效。', ok: '直接天亮', cancel: '再等等' })) act(x => forceNight(x));
  };
  return (
    <Panel className="tight" data-testid="force-dawn">
      <div className="ww-row"><span className="ww-note flex-1">有人很久没操作，可能锁屏或断网了</span><button className="px-btn dark sm" disabled={busy} onClick={go}>强制天亮</button></div>
    </Panel>
  );
}

/** What this player still has to do tonight: their skill first, then the wolf kill. */
function nightTask(g, id) {
  const card = activeCard(g, id);
  if (g.rules?.cupid === 'yes' && g.night === 1 && !g.lovers && cupidOf(g) === id && isAlive(g, id)) return 'cupid';
  if (card === 'guard' && !g.acts.guard) return 'guard';
  if (card === 'seer' && !g.acts.seer) return 'seer';
  if (isNightWolf(g, id) && !(id in g.acts.wolves)) return 'wolf';
  return null;
}


/** Group lost lives by player: 金刚狼 takes two at once. */
function groupLost(lost) {
  const m = new Map();
  lost.forEach(l => { const e = m.get(l.id) || { id: l.id, n: 0, cards: [] }; e.n += 1; if (l.card) e.cards.push(l.card); m.set(l.id, e); });
  return [...m.values()];
}


// ------------------------------------------------------- my identity ---
const useCards = (g, id) => ({ cards: g.hands[id].cards, d: g.dead[id] });

/** Always at the bottom of the screen; covered until I tap 显示. */
function IdentityBar({ g, myId, shown, setShown, onOpen }) {
  const { cards, d } = useCards(g, myId);
  const camp = campOf(g, myId);
  const ref = useBarHeight();
  return (
    <div ref={ref} className="ww-id" data-testid="my-hand" data-shown={shown}>
      {shown ? (
        <button className="ww-id-main" onClick={onOpen} data-testid="open-cards" aria-label="我的两张牌，点开看详情">
          <span className="ww-row">{cards.map((c, i) => <Card key={i} role={c} w={i === d ? 52 : 44} state={i < d ? 'dead' : i === d ? 'now' : 'wait'} />)}</span>
          <span className="min-w-0">
            <span className="block whitespace-nowrap">{d >= 2 ? '你已出局' : `现在是${ROLES[cards[d]].zh}`}</span>
            <span className={`block fs-12 ${{ wolf: 'c-evil', good: 'c-good', love: 'c-pink' }[camp.key]}`}>{camp.zh}{camp.extra ? ` · ${camp.extra}` : ''}</span>
            <span className="ww-note ww-tall block">{d === 0 ? `下一张：${ROLES[cards[1]].zh}` : d === 1 ? '最后一条命' : '可以看，不能说'} · 点开看</span>
          </span>
        </button>
      ) : (
        <span className="ww-id-main"><span className="ww-row"><CardBack w={44} h={52} /><CardBack w={44} h={52} /></span><span>身份已遮住{g.night === 1 && g.rules?.order === 'random' && <span className="ww-note block">点「显示」看你的两张牌</span>}</span></span>
      )}
      <button className="px-btn sm" onClick={() => setShown(!shown)} aria-pressed={shown} data-testid="toggle-hand">{shown ? '遮住' : '显示'}</button>
    </div>
  );
}

function MyCards({ g, myId, onClose, onCover, onHelp }) {
  const { cards, d } = useCards(g, myId);
  const checks = g.seerLog.filter(l => l.from === myId);
  const byCamp = seerByCamp(g.rules);
  return (
    <Sheet title="我的两张牌" onClose={onClose} testId="my-cards" closeId="close-cards" right={<button className="px-btn dark sm" onClick={onCover}>遮住</button>}>
      <div className="flex justify-center gap-6">
        {cards.map((c, i) => <div key={i} className="ww-mid"><Card role={c} w={118} state={i < d ? 'dead' : i === d ? 'now' : 'wait'} /><span className="ww-note">{ROLES[c].zh}，{i < d ? '没了' : i === d ? '正在用' : '还没生效'}</span></div>)}
      </div>
      <div className="ww-mid">
        <div className="ww-xl c-gold">{d >= 2 ? '你已出局' : `现在是${ROLES[cards[d]].zh}`}</div>
        <CampTag camp={campOf(g, myId)} />
      </div>
      {d < 2 && <Panel><Facts f={factsOf(g.rules, cards, d, g.night <= 1 && !g.day)} /></Panel>}
      {d === 1 && <div className="text-center c-dim">这是你最后一条命，再掉一条就出局。</div>}
      {checks.length > 0 && (
        <Panel data-testid="seer-history">
          <div className="c-gold">我验过的人</div>
          {checks.map(l => <div key={l.night} className="ww-row"><span className="ww-note">第 {l.night} 夜</span><Who id={l.to} size="lg" /><span className={`px-tag ${l.wolf ? 'evil' : 'good'}`}>{byCamp ? '' : '那时是'}{l.wolf ? '狼人' : '好人'}</span></div>)}
          <div className="ww-note">{byCamp ? '验的是阵营，掉命以后也不变。' : '显示的是当晚的结果，他们掉命换牌后可能不一样。但拿到过狼牌，就一定是狼人阵营。'}</div>
        </Panel>
      )}
      <BabyMates g={g} myId={myId} />
      <LoversNote g={g} myId={myId} />
      <div className="ww-foot"><button className="px-btn dark block" onClick={onHelp} data-testid="role-help-open">身份细则</button></div>
    </Sheet>
  );
}

/** 丘比特模式: what the lovers (and 丘比特) know. */
function loveText(g, myId) {
  if (!g.lovers) return null;
  const tp = thirdParty(g);
  if (isLover(g, myId)) {
    const mate = partnerOf(g, myId);
    return { mate, line: tp.length
      ? '你们一个是好人阵营、一个是狼人阵营（人狼恋），和丘比特一起变成丘比特阵营：要活到场上只剩你们自己人。'
      : `你们都是${isWolfCamp(g, myId) ? '狼人' : '好人'}阵营，继续为本阵营赢。一人出局，另一人殉情。` };
  }
  if (cupidOf(g) === myId) return { pair: g.lovers, line: tp.length ? '他们是人狼恋：你和这对情侣组成丘比特阵营，要活到只剩你们。情侣殉情后你也不回好人阵营。' : `他们同阵营，你还是${isWolfCamp(g, myId) ? '狼人' : '好人'}阵营。` };
  return null;
}

function LoversNote({ g, myId }) {
  const t = loveText(g, myId);
  if (!t) return null;
  return (
    <Panel data-testid="lovers-note">
      <div className="ww-row flex-wrap"><span className="px-tag solid pink">{t.mate ? '情侣' : '丘比特'}</span>{t.mate ? <>你的情侣 <Who id={t.mate} size="lg" /></> : <>你连了 <WhoList ids={t.pair} size="lg" /></>}</div>
      <div>{t.line}</div>
    </Panel>
  );
}

/** 金宝宝 variant: players holding two villager cards know each other from the start. */
function BabyMates({ g, myId }) {
  if (!isBabyWin(g.rules) || !isBaby(g, myId)) return null;
  const mates = babies(g).filter(id => id !== myId);
  const lose = g.rules.win === 'babyOnly' ? '金宝宝全部出局，狼人就赢。' : '金宝宝全部出局，或好人的神牌全没了，狼人就赢。';
  return (
    <Panel data-testid="baby-mates">
      {g.rules.babyMeet === 'no' ? <div>你是金宝宝。这局金宝宝互相不认识，你不知道还有谁。</div>
        : mates.length ? <div className="ww-row flex-wrap">其他金宝宝 <WhoList ids={mates} size="lg" /></div> : <div>场上只有你一个金宝宝。</div>}
      <div>{lose}</div>
    </Panel>
  );
}

// ----------------------------------------------------------- arrange ---
function Arrange({ g, myId, act, busy, onHelp }) {
  const h = g.hands[myId];
  const same = h.cards[0] === h.cards[1];
  const camp = campOf(g, myId);
  const r = g.rules || {};
  const jgl = isJgl(g, myId);
  const baby = same && isBabyWin(r);
  const note = camp.key === 'wolf'
    ? `${same ? '' : '怎么排都不变。'}场上狼牌全没了，你们就输。`
    : same ? '白天靠发言和投票找狼。' : h.cards.includes('cupid') ? '丘比特放前放后，第一晚都会连情侣。' : '有技能的牌先用，第一晚就能用上。';
  return (
    <>
      <div className="px-1">
        <div className={`ww-l ${jgl ? 'c-evil' : 'c-gold'}`}>{jgl ? '你是金刚狼' : baby ? '你是金宝宝' : same ? '两张都是村民' : '哪张牌先用？'}</div>
        <div className="c-dim">{same ? '两张牌一样，不用排顺序。' : '先用的那张没了，后面那张才生效。'}</div>
      </div>
      <div data-testid="arrange-cards">
        {h.cards.map((c, i) => (
          <div key={i}>
            <div className={`ww-slot ${i ? '' : 'now'}`}>
              <Card role={c} w={104} state={i ? 'wait' : 'now'} />
              <div className="flex-1 min-w-0">
                <div className={`fs-12 ${i ? 'c-dim' : 'c-gold'}`}>{i ? '第二条命 · 第一条没了才生效' : '第一条命 · 开局就生效'}</div>
                <div className="ww-l">{ROLES[c].zh}</div>
                <Facts f={factsOf(r, h.cards, i, true)} />
              </div>
            </div>
            {i === 0 && !same && !h.locked && <div className="flex justify-center"><button className="px-btn" disabled={busy} onClick={() => act(x => swapCards(x, myId))} data-testid="swap"><Swap />交换顺序</button></div>}
          </div>
        ))}
      </div>
      <Panel className="tight"><div className="ww-row"><CampTag camp={{ ...camp, extra: null }} /><span>{note}</span></div></Panel>
      {jgl && <Panel className="tight">{r.jglSkill !== 'no' ? <><div className="c-evil">技能：一刀两命</div><div>整局一次，一刀砍掉一个人的两条命。守卫和解药都挡不住。你掉过一条命就不能用了。</div></> : <div>{jglBlurb(r).replace(/^金刚狼：/, '')}</div>}</Panel>}
      <BabyMates g={g} myId={myId} />
      <button className="ww-note underline self-center" onClick={onHelp}>看我的身份细则</button>
      <div className="ww-dock">
        {h.locked
          ? <div className="ww-panel text-center" data-testid="locked"><span className="ww-row justify-center c-good">已锁定，等其他人排好</span></div>
          : <button className="px-btn gold lg block" disabled={busy} onClick={() => act(x => lockCards(x, myId))} data-testid="lock">{same ? '知道了' : `锁定，${ROLES[h.cards[0]].zh}先用`}</button>}
      </div>
    </>
  );
}

// ------------------------------------------------------ losing a life ---
const myLosses = (g, id) => g.confirm.lost.filter(l => l.id === id);

/** Same page for everyone who lost a life, so nobody nearby learns anything from it. */
function LossCover({ g, myId, onOpen }) {
  const mineLost = myLosses(g, myId);
  const out = !isAlive(g, myId);
  const cause = mineLost[mineLost.length - 1]?.cause;
  return (
    <div className="ww-mid" style={{ gap: 24, paddingTop: 72 }} data-testid="loss-cover">
      <div>
        <div className="c-evil">{cause === 'love' ? '你的情侣出局了，你殉情' : cause === 'vote' ? '你被投票了' : cause === 'shot' ? '有人开枪打中了你' : `第 ${g.night} 夜`}</div>
        <div className="ww-xl c-gold">{out ? '你出局了' : '你掉了一条命'}</div>
      </div>
      <div className="flex gap-5"><CardBack w={112} /><CardBack w={112} /></div>
      <div>{out ? '两条命都没了。' : '还剩 1 条，你还在场。第二张牌现在生效。'}</div>
      <div className="ww-note">下一页会显示你的牌，先确认旁边没有人。</div>
      <div className="ww-dock"><button className="px-btn gold lg block" onClick={onOpen} data-testid="see-loss">看我的牌</button></div>
    </div>
  );
}

function NewIdentity({ g, myId, busy, onAck }) {
  const { cards, d } = useCards(g, myId);
  const mineLost = myLosses(g, myId);
  const love = mineLost.some(l => l.cause === 'love');
  const noGun = mineLost.some(l => l.card === 'hunter' && ['poison', 'love'].includes(l.cause));
  const camp = campOf(g, myId);
  const button = <div className="ww-dock"><button className="px-btn gold lg block" disabled={busy} onClick={onAck} data-testid="ack-loss">知道了，遮住身份</button></div>;
  if (d >= 2) {
    return (
      <div className="ww-mid" style={{ gap: 20, paddingTop: 40 }} data-testid="new-identity">
        <div className={`ww-xl ${love ? 'c-pink' : 'c-evil'}`}>{love ? '你殉情了' : '你出局了'}</div>
        {love && <div className="ww-row">你的情侣 <Who id={partnerOf(g, myId)} size="lg" /> 出局了</div>}
        <div className="flex gap-5">{cards.map((c, i) => <Card key={i} role={c} w={104} state="dead" />)}</div>
        <CampTag camp={camp} />
        {noGun && <div>你失去了猎人牌，这次不能开枪。</div>}
        <div className="c-dim">你的两条命都没了。之后可以看，不能说。</div>
        {button}
      </div>
    );
  }
  const a = factsOf(g.rules, cards, 0);
  const b = factsOf(g.rules, cards, 1);
  const same = cards[0] === cards[1];
  return (
    <div className="flex flex-col gap-4 pt-3" data-testid="new-identity">
      <div className="text-center"><div className="c-evil">你失去了{ROLES[cards[0]].zh}牌</div><div className="ww-xl c-gold">你{same ? '还' : '现在'}是{ROLES[cards[1]].zh}</div></div>
      <div className="flex items-center justify-center gap-5"><Card role={cards[0]} w={96} state="dead" /><Arrow s={28} c="#f5c542" /><Card role={cards[1]} w={126} /></div>
      <div className="flex flex-col gap-1">
        <div className="ww-change"><span className="ww-note">阵营</span><span className={{ wolf: 'c-evil', good: 'c-good', love: 'c-pink' }[camp.key]}>{camp.zh}</span><span className="ww-note">没变</span></div>
        {FACT_ROWS.map(([k, zh]) => (a[k] === b[k]
          ? <div key={k} className="ww-change"><span className="ww-note">{zh}</span><span>{a[k]}</span><span className="ww-note">没变</span></div>
          : <div key={k} className="ww-change diff"><span className="ww-note">{zh}</span><span className="c-dim">{a[k]}</span><Arrow c="#f5c542" /><span>{b[k]}</span></div>))}
      </div>
      <div className="c-dim">{noGun ? '这次你不能开枪。' : ''}这是你最后一条命。{g.rules?.reveal === 'show' ? '别人看到了你失去的是哪张牌，看不到你现在这张。' : '别人只看到你剩 1 条，看不到是什么牌。'}{cards[1] === 'hunter' ? '被毒时不能开枪。' : ''}</div>
      {button}
    </div>
  );
}

// ------------------------------------------------------- role rules ---
/** Detailed rules for the cards in my own hand, under this game's house rules. */
function cardRules(g, card) {
  const r = g.rules || {};
  const seerLine = r.seer === 'campJgl' ? '验的是阵营：对方发到过狼牌就显示狼人，狼牌出局了也算；但金刚狼验出来永远是好人，亮过一张狼牌也一样。'
    : r.seer === 'camp' ? '验的是阵营：对方发到过狼牌就显示狼人，狼牌出局了也算。'
      : '验的是对方正在用的那张牌：那张是狼牌才显示狼人，排在后面的狼牌验不出来。';
  switch (card) {
    case 'wolf': return [
      r.wake === 'all' ? '本局狼牌排在前面还是后面，晚上都睁眼和队友一起刀人。' : '这张狼牌正在用的时候，晚上和队友一起睁眼刀人；还没生效时不睁眼。',
      '每晚狼队一起刀一个人，被刀的人掉一条命。你点的人队友能实时看到，所有狼确认后才出刀；意见不一致按多数，一样多时听座位号最小的狼。',
      '守卫守住或女巫用解药可以挡住狼刀。',
    ];
    case 'villager': return ['没有技能。白天靠发言和投票找狼。', ...(isBabyWin(r) ? ['两张都是村民的人是「金宝宝」，狼人怎么赢和金宝宝有关（见后面）。'] : [])];
    case 'seer': return [
      '每晚查验一个还在场的其他人，结果只有你自己看得到。',
      seerLine,
      '这张牌正在用的时候才能查验。',
    ];
    case 'witch': return [
      '一瓶解药、一瓶毒药，整局各用一次；同一晚只能用一瓶。',
      `解药还在时，每晚会告诉你狼刀了谁，你决定救不救；解药用掉以后就看不到刀口了。自救：${({ never: '不能', first: '只有第一晚能', always: '可以' })[r.selfSave] || '不能'}。`,
      ...(jglPossible(r) && r.jglSkill !== 'no' ? ['金刚狼的一刀两命救不了。'] : []),
      '毒药让对方掉一条命；被毒的猎人不能开枪。',
      `守卫和你救同一个人：${r.guardSave === 'lives' ? '不掉命' : '还是会掉一条命（奶穿）'}。`,
    ];
    case 'hunter': return [
      '猎人这张牌被狼刀或被投票出局时，可以开枪带走一个人的一条命，也可以不开。',
      '被女巫毒掉、或殉情时不能开枪。',
      r.reveal === 'show' ? '本局出局亮牌，开枪会被所有人看到。' : '本局不亮牌，别人看不出你有没有枪。',
    ];
    case 'guard': return [
      '每晚守护一个人不被狼刀，可以守自己。',
      '不能连续两晚守同一个人。',
      `守卫和女巫救同一个人：${r.guardSave === 'lives' ? '不掉命' : '还是会掉一条命（奶穿）'}。`,
      ...(jglPossible(r) && r.jglSkill !== 'no' ? ['挡不住金刚狼的一刀两命。'] : []),
    ];
    case 'cupid': return [
      '第一晚连两个人做情侣（可以连自己）。丘比特排在前面还是后面，第一晚都会发动。',
      '情侣一人彻底出局，另一人殉情；情侣放逐投票时不能投对方。',
      '情侣一好一狼（人狼恋）时，情侣和你一起变成丘比特阵营：要活到场上只剩你们自己人才赢。情侣同阵营则各自照常。',
    ];
    default: return [];
  }
}


function RoleHelp({ g, myId, onClose }) {
  const h = g.hands[myId];
  const r = g.rules || {};
  const d = g.dead[myId];
  const camp = isWolfCamp(g, myId);
  const Part = ({ tone = 'c-gold', title, children }) => <section><div className={`mb-1 ${tone}`}>{title}</div>{children}</section>;
  const same = h.cards[0] === h.cards[1];
  return (
    <Sheet title="身份细则" onClose={onClose} testId="role-help" closeId="close-role-help">
      <div className="ww-row"><Card role={h.cards[0]} w={64} state={d > 0 ? 'dead' : 'now'} /><Card role={h.cards[1]} w={64} state={d > 1 ? 'dead' : d === 1 ? 'now' : 'wait'} /><div><div className="ww-l mb-1">{ROLES[h.cards[0]].zh} + {ROLES[h.cards[1]].zh}</div><CampTag camp={campOf(g, myId)} /></div></div>
      <Part title="两张牌就是两条命"><p>正在用的那张没了，后面那张才生效。{camp ? '拿到过狼牌就一直是狼人阵营，狼牌没了也不变。' : '你手里没有狼牌，是好人阵营。'}</p></Part>
      {(same ? [0] : [0, 1]).map(i => {
        const c = h.cards[i];
        return <Part key={i} tone={ROLES[c].team === 'wolf' ? 'c-evil' : ROLES[c].god ? 'c-gold' : 'c-good'} title={`${ROLES[c].zh}${same ? '' : i < d ? '（没了）' : i === d ? '（正在用）' : '（第二条命）'}`}><ul className="list-disc pl-5 flex flex-col gap-1">{cardRules(g, c).map((t, k) => <li key={k}>{t}</li>)}</ul></Part>;
      })}
      {isJgl(g, myId) && (
        <Part tone="c-evil" title="金刚狼">
          <p>{jglBlurb(r).replace(/^金刚狼：/, '')}</p>
          {r.jglSkill !== 'no' && <p>狼刀时打开「用一刀两命」。最后狼队刀的必须是你选的人才生效，没生效不算用掉。{g.jglUsed ? '你已经用过了。' : ''}</p>}
          {r.seer === 'campJgl' && <p>本局预言家验你，不管你掉没掉命，都显示好人。</p>}
        </Part>
      )}
      {isBabyWin(r) && isBaby(g, myId) && <Part title="金宝宝"><p>{r.win === 'babyOnly' ? '狼人只有杀光所有金宝宝才能赢（神、民全没了都不算）。' : '金宝宝全部出局，或好人的神牌全没了，狼人就赢。'}{r.babyMeet === 'no' ? '本局金宝宝互相不认识。' : '金宝宝开局互相认识。'}</p></Part>}
      {(isLover(g, myId) || cupidOf(g) === myId) && g.lovers && <Part tone="c-pink" title="情侣"><p>{loveText(g, myId)?.line}</p></Part>}
      {r.sheriff === 'yes' && <Part title={`警长${g.sheriff === myId ? '（你是警长）' : ''}`}><p>第一天天亮、公布死讯之前竞选。警长的票算 1.5 票，每天选从哪边开始发言，自己最后说；出局时把警徽交给一个人或撕掉。</p></Part>}
      <Part title="怎么算赢">
        <p>好人：场上狼牌全没了{r.peace === 'three' ? '，或连续三个平安夜' : ''}。看的是狼牌，不是人。</p>
        <p>狼人：{({ city: '好人阵营全部出局。', baby: '金宝宝全部出局，或好人的神牌全没了。', babyOnly: '金宝宝全部出局（神、民全没了都不算）。' })[r.win] || '好人的村民牌全没了，或神牌全没了。'}</p>
        {r.cupid === 'yes' && <p className="ww-note mt-2">{CUPID_BLURB}</p>}
      </Part>
      {isAlive(g, myId) && <Panel className="tight"><div className="ww-note">现在有预言家验你，会显示{seerSeesWolf(g, myId) ? '狼人' : '好人'}。这只是规则说明，不代表有人验过你。</div></Panel>}
      <div className="ww-foot"><button className="px-btn gold lg block" onClick={onClose}>知道了</button></div>
    </Sheet>
  );
}

// ------------------------------------------------------------- panels ---
const Go = ({ tone = 'gold', children, ...p }) => <button className={`px-btn ${tone} lg block`} {...p}>{children}</button>;
const Mute = ({ children, ...p }) => <button className="px-btn dark lg" {...p}>{children}</button>;
const Name = ({ id }) => <Who id={id} size="lg" />;
const Moon = ({ title, children }) => <Panel data-testid="night-panel"><div className="ww-row"><PixelSprite name="moon" scale={3} /><span className="ww-l c-gold">{title}</span></div>{children}</Panel>;
const NONE = '先在圆桌上点一个人';

/** "still in" or "out" once `n` lives are gone. */
function After({ g, id, n = 1, pre = '', still = '人还在场', gone = '会出局', why }) {
  const have = lives(g, id);
  const left = Math.max(0, have - n);
  return <Outcome left={left} text={left ? `${pre}还剩 ${left} 条，${still}` : `${pre}${gone}`} why={why ?? (have === 1 ? '他只剩最后一条命' : n > 1 ? '他现在有 2 条命，一刀全没' : '他现在有 2 条命')} />;
}

/** Speaking order as a row of tags; the ones who are done fade out. */
function Order({ order, at, lastWords = [] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-2" data-testid="speak-order">
      {order.map((id, i) => (
        <span key={id} className={`inline-flex items-center ${i < at ? 'opacity-45' : ''}`}>
          <Who id={id} tone={i === at ? 'gold' : undefined} />{lastWords.includes(id) && <span className="fs-12 mr-1">遗言</span>}{i < order.length - 1 && <Arrow s={12} c="#8a5a1a" />}
        </span>
      ))}
    </div>
  );
}
const Clock = ({ s }) => <span className={`ml-auto ww-l ${s > SPEAK_HINT_S ? 'text-[#a3262f]' : 'text-[#7a4a12]'}`}>{fmt(s)}</span>;

function ActionPanel({ g, myId, isHost, act, busy, target, setTarget, mode, setMode, confirm, task, witching, pair, pickBadge, pickShot, double, setDouble, cover }) {
  const alive = isAlive(g, myId);
  const now = useNow(['day', 'dusk', 'elect'].includes(g.step));
  const seat = id => g.seats.indexOf(id) + 1;
  const nameBtn = id => <Who id={id} size="lg" />;

  switch (g.step) {
    case 'night': case 'witch': {
      if (!alive) return <Moon title="你已出局"><div>安静观战，不要出声。</div></Moon>;
      if (task === 'cupid') return (
        <Panel data-testid="night-panel">
          <div className="c-pink">选两个人做情侣</div>
          <div className="ww-row justify-center flex-wrap">{pair[0] ? <Name id={pair[0]} /> : <span className="c-dim">还没选</span>}<PixelSprite name="heart" scale={4} />{pair[1] ? <Name id={pair[1]} /> : <span className="c-dim">还没选</span>}</div>
          <div className="ww-note text-center">一个出局，另一个跟着殉情。可以选自己。{activeCard(g, myId) !== 'cupid' && '你的丘比特牌在后面，也照样在第一晚发动。'}</div>
          <div className="ww-acts"><Go tone="pink" disabled={busy || pair.length !== 2} onClick={() => act(x => cupidAct(x, myId, pair[0], pair[1]))} data-testid="cupid-act">{pair.length === 2 ? '连成情侣' : `还差 ${2 - pair.length} 个人`}</Go></div>
        </Panel>
      );
      if (task === 'guard') return (
        <Panel data-testid="night-panel">
          <div className="c-gold">今晚守护谁？</div>
          {target && <div className="ww-row">守 <Name id={target} /></div>}
          <div className="ww-row"><Heart s={28} c="#7fa0f5" /><span><span className="block">今晚普通狼刀不会让他掉命</span><span className="ww-note block">毒药{jglPossible(g.rules) && g.rules.jglSkill !== 'no' ? '和一刀两命' : ''}挡不住。{inDeck(g, 'witch') && g.rules?.guardSave !== 'lives' && '女巫也救他的话，他还是会掉命。'}可以守自己{g.guardLast ? <>，不能连着守 {seat(g.guardLast)} 号</> : null}。</span></span></div>
          <div className="ww-acts"><Go tone="blue" disabled={busy || !target} onClick={() => { setTarget(null); act(x => guardAct(x, myId, target)); }} data-testid="guard-act">{target ? <>守护 {nameBtn(target)}</> : NONE}</Go></div>
        </Panel>
      );
      if (task === 'seer') {
        const byCamp = seerByCamp(g.rules);
        return (
          <Panel data-testid="night-panel">
            <div className="c-gold">今晚查验谁？</div>
            {target && <div className="ww-row">验 <Name id={target} /></div>}
            <div>{byCamp ? '看他是哪个阵营' : '看他正在用的那张牌'}<span className="ww-note block">{g.rules?.seer === 'campJgl' ? '拿到过狼牌就显示狼人，但金刚狼永远显示好人。' : byCamp ? '拿到过狼牌就显示狼人，狼牌没了也算。' : '另一张牌看不到。'}</span></div>
            <div className="ww-acts"><Go disabled={busy || !target} onClick={() => act(x => seerAct(x, myId, target))} data-testid="seer-act">{target ? <>查验 {nameBtn(target)}</> : NONE}</Go></div>
          </Panel>
        );
      }
      if (g.step === 'night' && isNightWolf(g, myId)) return <WolfPanel {...{ g, myId, act, busy, target, double, setDouble }} />;
      if (witching) {
        const kill = g.acts.kill;
        const canSave = g.potions.save && kill && !g.acts.doubleKill && (kill !== myId || canSelfSave(g));
        const know = g.potions.save && kill;
        if (mode === 'poison') return (
          <Panel data-testid="night-panel">
            <div className="ww-row"><span className="c-gold">毒药用在谁身上？</span><span className="ww-note ml-auto">整局只有一瓶</span></div>
            
            <div className="ww-acts">{target && (know && kill === target && !g.acts.doubleKill && lives(g, target) === 2 ? <Outcome left={0} text="没人守他的话，会出局" why="他今晚也被狼刀了，两条命都没" /> : <After g={g} id={target} why="被毒的猎人不能开枪" />)}<div className="ww-pair"><Mute onClick={() => { setMode(null); setTarget(null); }}>返回</Mute><Go tone="red" disabled={busy || !target} onClick={() => act(x => witchAct(x, myId, { poison: target }))} data-testid="witch-poison-go">{target ? <>毒 {nameBtn(target)}</> : '先点一个人'}</Go></div></div>
          </Panel>
        );
        return (
          <Panel data-testid="night-panel">
            {know ? <>
              <div className="ww-row flex-wrap">今晚被刀的是 <Name id={kill} /></div>
              
            </> : <div className="c-gold">{g.potions.save ? '今晚狼人没有刀人' : '解药用过了，看不到今晚刀了谁'}</div>}
            <div className="ww-acts trio">{know && (g.acts.doubleKill ? <After g={g} id={kill} n={2} why="金刚狼用了一刀两命，解药救不了" /> : <After g={g} id={kill} pre="没人救就" gone="出局" />)}<button className="px-btn blue lg block" disabled={busy || !canSave} onClick={() => act(x => witchAct(x, myId, { save: true }))} data-testid="witch-save">{!g.potions.save ? '解药已经用过' : canSave ? <>用解药救 {nameBtn(kill)}</> : '今晚不能用解药'}</button>
            {know && kill === myId && !canSelfSave(g) && <div className="ww-note">{g.rules?.selfSave === 'first' ? '女巫只有第一晚能救自己。' : '女巫不能救自己。'}</div>}
            <div className="ww-half">
              <button className="px-btn red" disabled={busy || !g.potions.poison} onClick={() => setMode('poison')} data-testid="witch-poison">{g.potions.poison ? '用毒药' : '毒药已用'}</button>
              <button className="px-btn dark" disabled={busy} onClick={() => act(x => witchAct(x, myId, {}))} data-testid="witch-skip">今晚不用药</button>
            </div></div>
            <div className="ww-note">解药、毒药整局各一瓶，一晚只能用一瓶。{canSave && inDeck(g, 'guard') && (g.rules?.guardSave !== 'lives' ? '要是守卫也守了他，用解药他反而会掉命。' : '守卫也可能已经守了他。')}</div>
          </Panel>
        );
      }
      const mine = activeCard(g, myId);
      const check = mine === 'seer' && g.acts.seer && g.seerLog.find(x => x.night === g.night && x.from === myId);
      const done = mine === 'guard' && g.acts.guard ? <>你今晚守护了 <Name id={g.acts.guard} /></>
        : check ? <><Name id={check.to} /> {seerByCamp(g.rules) ? '是' : '现在是'}{check.wolf ? '狼人' : '好人'}</>
        : mine === 'witch' && g.acts.witchDone && g.step === 'witch' ? '你今晚已经决定好了'
        : isNightWolf(g, myId) && g.acts.wolves[myId] ? '狼队已经出刀'
        : g.night === 1 && g.lovers && cupidOf(g) === myId ? <>你连了 <WhoList ids={g.lovers} size="lg" /></> : null;
      // the 女巫 acts last: don't tell her she has nothing to do while the others are still busy
      const soon = g.step === 'night' && mine === 'witch' && (g.potions.save || g.potions.poison);
      const mate = partnerOf(g, myId);
      return (
        <Moon title={soon ? '等一下，最后轮到你' : done ? '等天亮' : '今晚你不用行动'}>
          {done && <div className="ww-row flex-wrap">{done}</div>}
          {mate && <div className="ww-row">你的情侣 <Name id={mate} /></div>}
          <div className="ww-note">{soon ? '其他人行动完，就轮到你决定用不用药。先别放下手机。' : '等有行动的人操作完就天亮，会自动进入下一步。'}</div>
        </Moon>
      );
    }

    case 'confirm': {
      if (pickBadge) return (
        <Panel>
          <div className="ww-row"><PixelSprite name="badge" scale={3} /><span className="c-gold">你出局了，警徽给谁？</span></div>
          {target && <div className="ww-row flex-wrap">给 <Name id={target} /><span>他的票之后算 1.5 票</span></div>}
          <div className="ww-pair ww-acts">
            <Mute disabled={busy} onClick={async () => { if (await confirm({ title: '撕掉警徽？', body: '这局就没有警长了。', ok: '撕掉', tone: 'danger' })) { setTarget(null); act(x => passBadge(x, myId, null)); } }} data-testid="badge-tear">撕掉</Mute>
            <Go disabled={busy || !target} onClick={() => { setTarget(null); act(x => passBadge(x, myId, target)); }} data-testid="badge-pass">{target ? <>交给 {nameBtn(target)}</> : '先点一个人'}</Go>
          </div>
          <div className="ww-note">撕掉的话，这局就没有警长了。</div>
        </Panel>
      );
      if (pickShot) {
        const next = activeCard(g, myId);
        return (
          <Panel>
            <div className="c-gold">你的猎人牌没了，可以开枪</div>
            
            <div className="ww-acts">{target && <After g={g} id={target} />}<div className="ww-pair">
              <Mute disabled={busy} onClick={() => { cover(); act(x => ackLoss(x, myId)); }} data-testid="hunter-skip">不开枪</Mute>
              <Go tone="red" disabled={busy || !target} data-testid="hunter-shoot"
                onClick={async () => { if (await confirm({ title: '开枪？', body: <>打掉 <Who id={target} size="lg" /> 的一条命。</>, ok: '开枪', tone: 'danger' })) { cover(); setTarget(null); act(x => ackLoss(x, myId, { shoot: target })); } }}>
                {target ? <>打 {nameBtn(target)}</> : '先点一个人'}
              </Go>
            </div></div>
            <div className="ww-note">{g.rules?.reveal === 'show' ? '本局亮牌，开枪会公布是你。' : '别人只会看到有人开枪，不知道是你。'}{next ? `你接着用${ROLES[next].zh}牌，还是${campOf(g, myId).zh}。` : '你已经出局。'}</div>
          </Panel>
        );
      }
      return <Panel><div className="c-gold">掉命的人正在看自己的牌</div><div>他们看完就继续。你不用操作。</div></Panel>;
    }

    case 'elect': return <ElectPanel {...{ g, myId, isHost, act, busy, target, setTarget, now }} />;

    case 'day': {
      const sp = g.speak;
      const spk = speakerNow(g);
      const secs = sp ? Math.max(0, Math.floor((now - (sp.since || now)) / 1000)) : 0;
      const left = sp ? sp.order.length - sp.at : 0;
      const after = spk && sp.order[sp.at + 1];
      const lost = groupLost(g.lastNight?.lost || []);
      const words = spk && (sp.lastWords || []).includes(spk);
      return (
        <Panel parch>
          {sp?.pick && !spk && (
            <div data-testid="sheriff-order">
              {(g.sheriff === myId || isHost) ? <>
                <div className="ww-l mb-2">{g.sheriff === myId ? '你是警长，从哪边开始？' : '警长没反应时，房主可以代选'}</div>
                <div className="ww-half ww-acts">
                  {['down', 'up'].map(dir => {
                    const n = g.seats.length; const at = g.seats.indexOf(g.sheriff); const d = dir === 'up' ? 1 : -1;
                    let k = 1; while (k < n && !isAlive(g, g.seats[(((at + d * k) % n) + n) % n])) k++;
                    return <button key={dir} className="px-btn gold" style={{ minHeight: 68, flexDirection: 'column' }} disabled={busy} onClick={() => act(x => sheriffOrder(x, myId, dir, isHost))} data-testid={`sheriff-${dir}`}>
                      从 {(((at + d * k) % n) + n) % n + 1} 号开始<span className="fs-12">号码{dir === 'up' ? '从小到大' : '从大到小'}</span>
                    </button>;
                  })}
                </div>
                <div className="ww-note mt-1">警长最后一个发言。</div>
              </> : <div className="ww-row flex-wrap">等警长 <Name id={g.sheriff} /> 决定从哪边开始发言</div>}
            </div>
          )}
          {spk === myId ? <>
            <div className="ww-row"><span className="ww-l">轮到你{words ? '留遗言' : '发言'}</span><Clock s={secs} /></div>
            <div className="ww-acts"><Go disabled={busy} onClick={() => act(x => nextSpeaker(x, myId, false, Date.now(), myId))} data-testid="speak-done">我说完了</Go></div>
          </> : spk ? <div className="ww-row"><Name id={spk} />{words ? '在留遗言' : '正在发言'}<Clock s={secs} /></div>
            : sp && !sp.pick && <div className="ww-l">所有人都说完了</div>}
          {sp && sp.order.length > 0 && <Order order={sp.order} at={sp.at} lastWords={sp.lastWords} />}
          {isHost && (
            <div className="ww-half">
              <button className="px-btn dark" disabled={busy || !spk} onClick={() => act(x => nextSpeaker(x, myId, true, Date.now(), spk))} data-testid="speak-skip">下一位</button>
              <button className={`px-btn ${left ? 'dark' : 'gold'}`} disabled={busy || !!sp?.pick} onClick={() => act(startVote)} data-testid="start-vote">{sp?.pk ? '开始 PK 投票' : '开始投票'}</button>
            </div>
          )}
          {isHost && left > 0 && !sp?.pick && <div className="ww-note">还有 {left} 个人没说完。现在投票，他们就不能说了。</div>}
          {sp?.pk ? <div>平票的 {sp.order.length} 个人各再说一轮，然后其他人只在他们之中投。</div> : (
            <div className="ww-note">
              {spk === myId && after && <>你说完轮到 {seat(after)} 号。</>}
              {lost.length ? <>昨晚 {lost.map(l => <span key={l.id} className="mr-1"><Who id={l.id} />{l.cards.map((c, i) => <CardTag key={i} card={c} />)}{l.n > 1 ? '掉两条命' : '掉一条命'}</span>)}。</> : '昨晚是平安夜，没人掉命。'}
              {sp && <span data-testid="speak-rule">{sp.sheriff
                ? (sp.pick ? '' : `警长选了号码${sp.dir === 'up' ? '从小到大' : '从大到小'}，警长最后发言归票。`)
                : `${sp.after ? `从 ${seat(sp.after)} 号旁边开始` : `随机从 ${seat(sp.order[(sp.lastWords || []).length] || sp.order[0])} 号开始`}，号码${sp.dir === 'up' ? '从小到大' : '从大到小'}。`}</span>}
              {!isHost && '说完后由房主开始投票。'}
            </div>
          )}
        </Panel>
      );
    }

    case 'vote': {
      if (!alive) return <Panel parch><div className="ww-l">你已出局，不能投票</div></Panel>;
      if (isMuted(g, myId)) return <Panel parch><div className="ww-l">今天你不能投票</div><div>你昨晚掉了第一条命。这局的规则是当天禁票，明天恢复。</div><div className="ww-note">你今天也可能被投。</div></Panel>;
      if ((g.pk || []).includes(myId)) return <Panel parch><div className="ww-l">你在 PK 台上</div><div>这一轮你不投票，等其他人投完。</div></Panel>;
      const voted = myId in g.votes;
      const my = g.votes[myId];
      const changing = target && target !== my;
      const waiting = voters(g).filter(v => !(v in g.votes));
      const foot = <div className="ww-note">{g.pk ? '再平票就没人掉命。' : g.rules?.pk === 'yes' ? '平票就再说一轮、再投一次。' : '平票没人掉命。'}所有人投完前都可以改票。{isLover(g, myId) && '你不能投你的情侣。'}{g.sheriff && isAlive(g, g.sheriff) && `警长 ${seat(g.sheriff)} 号的票算 1.5 票。`}</div>;
      if (voted && !changing) return (
        <Panel parch>
          <div className="ww-row flex-wrap">你投了 {my ? <Name id={my} /> : '弃票'}</div>
          <div className="ww-row flex-wrap">还差 <WhoList ids={waiting} size="lg" /></div>
          <div className="ww-note">想改票，在圆桌上点另一个人。投完一起公布，现在看不到谁投了谁。</div>
          {my !== null && <button className="px-btn dark" disabled={busy} onClick={() => { setTarget(null); act(x => castVote(x, myId, null)); }} data-testid="vote-skip">改成弃票</button>}
        </Panel>
      );
      return (
        <Panel parch>
          <div className="ww-row flex-wrap">{g.pk ? <>只能投 <WhoList ids={g.pk} size="lg" /></> : target ? <>投给 <Name id={target} /></> : NONE}</div>
          
          <div className="ww-acts">{target && <After g={g} id={target} pre="票最高就" still="人还在场" gone="出局" />}<div className="ww-pair">
            <Mute disabled={busy || (voted && my === null)} onClick={() => { setTarget(null); act(x => castVote(x, myId, null)); }} data-testid="vote-skip">弃票</Mute>
            <Go disabled={busy || !target} onClick={() => act(x => castVote(x, myId, target))} data-testid="vote-go">{target ? <>投 {nameBtn(target)}</> : '先点一个人'}</Go>
          </div></div>
          {foot}
        </Panel>
      );
    }

    case 'dusk': {
      const d = g.dusk;
      const spk = speakerNow(g);
      const last = [...g.log].reverse().find(e => e.type === 'vote');
      const secs = Math.max(0, Math.floor((now - (d.since || now)) / 1000));
      return (
        <Panel parch>
          {spk === myId ? <>
            <div className="ww-row"><span className="ww-l">轮到你留遗言</span><Clock s={secs} /></div>
            <div className="ww-acts"><Go disabled={busy} onClick={() => act(x => nextSpeaker(x, myId, false, Date.now(), myId))} data-testid="last-words-done">遗言说完了</Go></div>
            <div>你已经出局。说完后等房主宣布天黑，之后可以看，不能说。</div>
          </> : <>
            {last?.out ? <><div className="ww-row flex-wrap"><Name id={last.out} />被投掉一条命</div><Outcome left={lives(g, last.out)} text={lives(g, last.out) ? `还剩 ${lives(g, last.out)} 条，人还在场` : '出局了'} /></> : <div className="ww-l">{last?.tie ? '平票，没人掉命' : '没人掉命'}</div>}
          </>}
          {d.order.length > 0 && spk !== myId && <div className="ww-row flex-wrap" data-testid="last-words">{spk ? <>请 <Name id={spk} /> 留遗言<Clock s={secs} /></> : '遗言说完了。'}</div>}
          {isHost
            ? <div className="ww-acts"><button className={`px-btn ${spk ? 'dark' : 'gold'} lg block`} disabled={busy} onClick={() => act(x => nightfall(x, myId, true))} data-testid="nightfall">天黑请闭眼</button></div>
            : <div className="ww-note">等房主宣布天黑。</div>}
        </Panel>
      );
    }
    default: return null;
  }
}

function WolfPanel({ g, myId, act, busy, target, double, setDouble }) {
  const pack = activeWolves(g);
  const mates = pack.filter(id => id !== myId);
  const my = g.acts.wolves[myId];
  const picks = pack.map(w => g.acts.wolves[w]).filter(Boolean);
  const split = new Set(picks).size > 1;
  const lead = mates.map(w => g.acts.wolves[w]).find(Boolean);
  const can = canDouble(g, myId);
  const two = can && double;
  const mateDouble = g.acts.double && g.acts.double !== myId ? g.acts.wolves[g.acts.double] : null;
  const aim = my || target;
  const kill = (id, opt) => act(x => wolfAct(x, myId, id, opt));
  return (
    <Panel data-testid="night-panel">
      <div className={`ww-row flex-wrap ${!my && target ? 'ww-dup' : ''}`}><span className="c-gold">{my ? '你确认了' : '今晚刀谁？'}</span>{aim && <><Arrow c="#f5c542" /><Name id={aim} /></>}</div>
      {mates.length === 0
        ? <div className="ww-note">今晚只有你行动{g.seats.some(id => id !== myId && isWolfCamp(g, id)) ? '，其他狼牌还没生效或已经没了' : ''}。</div>
        : <div className="flex flex-col gap-1" data-testid="wolf-pack">
            {mates.map(w => (
              <div key={w} className="ww-row fs-12 flex-wrap"><Who id={w} />{g.acts.wolves[w] ? <>确认刀 <Who id={g.acts.wolves[w]} tone="evil" /></> : g.acts.aim?.[w] ? <>瞄着 <Who id={g.acts.aim[w]} /> 还没确认</> : '还没选'}</div>
            ))}
            {split && <div className="fs-12 c-evil" data-testid="wolf-split">意见不一样：全部确认后按多数，一样多时听座位号最小的狼。</div>}
          </div>}
      {can && !my && (
        <button type="button" className={`ww-opt ${two ? 'on' : ''}`} aria-pressed={two} onClick={() => setDouble(!double)} data-testid="jgl-toggle"><span>{two ? '● ' : '○ '}用一刀两命</span><span className="ww-note">整局一次，守卫和解药都挡不住</span></button>
      )}
      {my ? (
        <div className="ww-acts">{aim && <After g={g} id={aim} n={two || g.acts.double === myId || mateDouble === aim ? 2 : 1} pre="刀中后" />}<div className="ww-row"><span className="flex-1 c-dim">{mates.some(w => !(w in g.acts.wolves)) ? '等队友确认后一起出刀' : '等其他人行动完就出刀，现在还能改'}</span><button className="px-btn dark" disabled={busy} onClick={() => act(x => wolfUnpick(x, myId))} data-testid="wolf-unpick">改刀</button></div></div>
      ) : !target && lead && isAlive(g, lead)
        ? <><div className="ww-acts">{aim && <After g={g} id={aim} n={two || g.acts.double === myId || mateDouble === aim ? 2 : 1} pre="刀中后" />}<Go tone="red" disabled={busy} onClick={() => kill(lead, { double: two })} data-testid="wolf-follow">跟队友一样，刀 <Name id={lead} /></Go></div><div className="ww-note">也可以在圆桌上点别人。</div></>
        : <div className="ww-acts">{aim && <After g={g} id={aim} n={two || g.acts.double === myId || mateDouble === aim ? 2 : 1} pre="刀中后" />}<Go tone="red" disabled={busy || !target} onClick={() => kill(target, { double: two })} data-testid="wolf-kill">{target ? <>{two ? '一刀两命' : '确认刀'} <Name id={target} /></> : NONE}</Go></div>}
      {mates.length > 0 && <div className="ww-note">你点的人，队友马上能看到。所有狼都确认后才出刀。</div>}
    </Panel>
  );
}

/** 警长竞选 (day 1): sign up → speeches (dropping out allowed) → vote → maybe one PK. */
function ElectPanel({ g, myId, isHost, act, busy, target, setTarget, now }) {
  const e = g.elect;
  const alive = isAlive(g, myId);
  const spk = speakerNow(g);
  const secs = Math.max(0, Math.floor((now - (e.since || now)) / 1000));
  if (e.phase === 'sign') {
    const mine = e.sign[myId];
    return (
      <Panel parch>
        <div className="ww-l">你要竞选警长吗？</div>
        <div>警长的票算 1.5 票，每天决定从哪边开始发言，自己最后说。竞选的人不能投警长票。</div>
        {alive && <>
          {myId in e.sign && <div>你选了<b>{mine ? '竞选' : '不竞选'}</b>，大家选完前可以改。</div>}
          <div className="ww-half ww-acts">
            <Mute disabled={busy || mine === false} onClick={() => act(x => electSign(x, myId, false))} data-testid="elect-no">不竞选</Mute>
            <button className="px-btn gold lg" disabled={busy || mine === true} onClick={() => act(x => electSign(x, myId, true))} data-testid="elect-run">竞选</button>
          </div>
        </>}
        <div className="ww-note">大家都选完才公布谁竞选。昨晚的死讯在选完警长后公布。</div>
        {isHost && <button className="px-btn dark sm" disabled={busy} onClick={() => act(x => electCloseSign(x, true))} data-testid="elect-close">不等了，没选的算不竞选</button>}
      </Panel>
    );
  }
  const running = electCandidates(g);
  if (e.phase === 'speak') {
    const done = e.at >= e.order.length;
    return (
      <Panel parch>
        {spk === myId ? <>
          <div className="ww-row"><span className="ww-l">轮到你竞选发言</span><Clock s={secs} /></div>
          <div className="ww-acts"><Go disabled={busy} onClick={() => act(x => nextSpeaker(x, myId, false, Date.now(), myId))} data-testid="speak-done">我说完了</Go></div>
        </> : spk ? <div className="ww-row"><Name id={spk} />正在竞选发言<Clock s={secs} /></div> : <div className="ww-l">竞选发言结束</div>}
        <Order order={e.order} at={e.at} />
        {isHost && (
          <div className="ww-half">
            <button className="px-btn dark" disabled={busy || !spk} onClick={() => act(x => nextSpeaker(x, myId, true, Date.now(), spk))} data-testid="speak-skip">下一位</button>
            <button className={`px-btn ${done ? 'gold' : 'dark'}`} disabled={busy} onClick={() => act(x => electStartVote(x, true))} data-testid="elect-start-vote">开始投票</button>
          </div>
        )}
        {running.includes(myId) && !e.pk && <><button className="px-btn dark" disabled={busy} onClick={() => act(x => electQuit(x, myId))} data-testid="elect-quit">退出竞选</button><div className="ww-note">退出后，你也不能投警长票。</div></>}
        {e.pk && <div className="ww-note">平票的人再各说一轮，再投一次；还平票，这局没有警长。</div>}
        {!isHost && <div className="ww-note">说完后由房主开始投票。</div>}
      </Panel>
    );
  }
  const my = e.votes[myId];
  const voted = myId in e.votes;
  if (!electVoters(g).includes(myId)) return <Panel parch><div className="ww-l">{alive ? '你竞选过，这一轮不投票' : '你已出局，不能投票'}</div></Panel>;
  return (
    <Panel parch>
      {voted && <div className="ww-row flex-wrap">你投了 {my ? <Name id={my} /> : '弃票'}，可以改</div>}
      <div className="ww-row flex-wrap">{target ? <>选 <Name id={target} /> 当警长</> : <>从 <WhoList ids={running} size="lg" /> 里选</>}</div>
      <div className="ww-pair ww-acts">
        <Mute disabled={busy || (voted && my === null)} onClick={() => { setTarget(null); act(x => electVote(x, myId, null)); }} data-testid="elect-vote-skip">弃票</Mute>
        <Go disabled={busy || !target || my === target} onClick={() => act(x => electVote(x, myId, target))} data-testid="elect-vote-go">{target ? <>选 {<Who id={target} size="lg" />}</> : '先点一个人'}</Go>
      </div>
      <div className="ww-note">{e.pk ? '还平票，这局没有警长。' : '平票就再说一轮、再投一次。'}</div>
    </Panel>
  );
}

// ---------------------------------------------------------------- end ---
function EndPanel({ g, myId, isHost, update, busy, confirm, onRecap }) {
  const s = score(g);
  const won = didWin(g, myId);
  const tp = thirdParty(g);
  const again = async () => {
    if (!await confirm({ title: '再来一局？', body: '同一批人、同样的座位重新发牌。', ok: '开新一局' })) return;
    update(r => { r.game = newGame(r.players, { ...effectiveConfig(r.players.length, r.config), timeScale: r.game?.timeScale }); r.round += 1; return r; });
  };
  const lobby = () => update(r => { r.phase = 'lobby'; r.game = null; return r; });
  return (
    <>
      <div className="ww-mid">
        <div className={`${WIN[g.winner].cls} shadow-px`} style={{ fontSize: 48, lineHeight: 1.2 }} data-testid="winner">{WIN[g.winner].zh}</div>
        <div>{g.reason}</div>
        <span className={`px-tag solid ${won ? 'ok' : 'evil'}`} data-testid="my-result">{won ? '你赢了' : '你输了'} · {campOf(g, myId).zh}</span>
      </div>
      <div>
        <div className="ww-row mb-2"><span className="c-gold">所有人的牌</span><span className="ww-note ml-auto">划掉的是没了的牌</span></div>
        <div data-testid="reveal-all">
          {g.seats.map(id => (
            <div key={id} className="ww-line">
              <Who id={id} size="lg" />
              {g.hands[id].cards.map((c, i) => <RoleTag key={i} card={c} dead={i < g.dead[id]} />)}
              {isLover(g, id) && <PixelSprite name="heart" scale={2} title="情侣" />}
              {tp.includes(id) && <span className="px-tag pink">丘比特阵营</span>}
              {isBabyWin(g.rules) && isBaby(g, id) && <span className="px-tag gold">金宝宝</span>}
              {!isAlive(g, id) && <span className="ww-out fs-12 ml-auto">出局</span>}
            </div>
          ))}
        </div>
        <div className="ww-note mt-1">场上还剩：狼牌 {s.wolves} · {isBabyWin(g.rules) ? `金宝宝 ${s.babies} 人` : `好人的村民牌 ${s.villagers}`} · 好人的神牌 {s.gods}{!isBabyWin(g.rules) && '。狼人手里的村民牌不算'}</div>
      </div>
      {(g.history || []).length > 0 && <button className="px-btn dark" onClick={onRecap} data-testid="open-recap">看每晚发生了什么</button>}
      <div className="ww-dock">
        {isHost ? (
          <div className="ww-half">
            <button className="px-btn dark lg" disabled={busy} onClick={lobby} data-testid="to-lobby">回大厅</button>
            <button className="px-btn gold lg" disabled={busy} onClick={again} data-testid="play-again">再来一局</button>
          </div>
        ) : <Panel className="text-center c-dim">等房主开新一局</Panel>}
      </div>
    </>
  );
}

/** 复盘: what really happened each night. */
function NightTimeline({ g }) {
  const Line = ({ l, children }) => <div className="ww-row flex-wrap"><span className="ww-note" style={{ width: 44 }}>{l}</span>{children}</div>;
  return (g.history || []).map(h => {
    const lost = groupLost(g.log.find(e => e.type === 'night' && e.night === h.night)?.lost || []);
    return (
      <Panel key={h.night} className="tight">
        <div className="c-gold">第 {h.night} 夜{h.forced ? '（房主强制天亮）' : ''}</div>
        {h.lovers && <Line l="丘比特">连了 <WhoList ids={h.lovers} size="lg" /></Line>}
        {h.guard && <Line l="守卫">守 <Name id={h.guard} /></Line>}
        {h.seer && <Line l="预言家">验 <Name id={h.seer.to} /><span className={`px-tag ${h.seer.wolf ? 'evil' : 'good'}`}>{h.seer.wolf ? '狼人' : '好人'}</span></Line>}
        <Line l="狼人">{h.kill ? <>{h.double ? '一刀两命' : '刀'} <Name id={h.kill} /></> : '没有刀人'}</Line>
        {h.save && <Line l="女巫">救了 <Name id={h.save} /></Line>}
        {h.poison && <Line l="女巫">毒了 <Name id={h.poison} /></Line>}
        <Line l="结果">{lost.length ? lost.map(l => <span key={l.id} className="ww-row"><Name id={l.id} />{l.n > 1 ? '掉两条命' : '掉一条命'}</span>) : '平安夜，没人掉命'}</Line>
      </Panel>
    );
  });
}

// ---------------------------------------------------------------- log ---
const CardTag = ({ card }) => <RoleTag card={card} />;

function PublicLog({ g }) {
  const items = [...g.log].reverse();
  const Loss = ({ id, n = 1, cards = [], text }) => <div className="ww-row flex-wrap"><Name id={id} /><span>{text || (n > 1 ? '掉两条命' : '掉一条命')}</span>{cards.map((c, i) => <CardTag key={i} card={c} />)}</div>;
  const love = ids => ids && ids.map(id => <Loss key={id} id={id} text="殉情出局" />);
  return (
    <div className="flex flex-col gap-5" data-testid="log">
      <div className="ww-note">大家都看得到，只记公开的事。</div>
      {items.map((e, i) => {
        const box = (t, body) => <div key={i} className="flex flex-col gap-2"><div className="ww-rule">{t}</div>{body}</div>;
        if (e.type === 'night') return box(`第 ${e.night} 夜`, e.lost.length ? groupLost(e.lost).map(l => <Loss key={l.id} {...l} />) : <div>平安夜，没人掉命</div>);
        if (e.type === 'sheriff') return box(`第 ${e.day} 天竞选警长`, <><div className="ww-row flex-wrap">{e.to ? <><Name id={e.to} /> 当选警长{e.reason === 'only' ? '（只剩他竞选）' : ''}</> : ({ none: '没人竞选，这局没有警长', novoters: '所有人都竞选，警徽流失', tie: '再次平票，警徽流失', abstain: '全员弃票，警徽流失' })[e.reason] || '警徽流失'}</div>{e.votes && <Tally votes={e.votes} out={e.to} />}</>);
        if (e.type === 'sheriffTie') return box(`第 ${e.day} 天竞选警长`, <><div>平票，再说一轮</div><Tally votes={e.votes} /></>);
        if (e.type === 'badge') return box(`第 ${e.day} 天`, <div className="ww-row flex-wrap">警长 <Name id={e.from} /> {e.to ? <>把警徽交给 <Name id={e.to} /></> : '撕掉了警徽'}</div>);
        if (e.type === 'shot') return box(`第 ${e.day} 天开枪`, <>{e.from ? <div className="ww-row flex-wrap">猎人 <Name id={e.from} />{e.to ? '开枪' : '没有开枪'}</div> : <div>有人开枪</div>}{e.to && <Loss id={e.to} cards={e.card ? [e.card] : []} />}{love(e.love)}</>);
        if (e.type === 'vote') return box(`第 ${e.day} 天${e.pk ? ' PK' : ''}投票`, <>{e.out ? <Loss id={e.out} cards={e.card ? [e.card] : []} /> : <div>{e.tie ? '平票，没人掉命' : '没人掉命'}</div>}{love(e.love)}<Tally votes={e.votes} sheriff={e.sheriff} out={e.out} /></>);
        return null;
      })}
    </div>
  );
}

// ------------------------------------------------------- announcements ---
function useDismissed(key) {
  const [, force] = useState(0);
  const isDone = !key || (() => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } })();
  const done = () => { try { sessionStorage.setItem(key, '1'); } catch { /* ignore */ } force(n => n + 1); };
  return [isDone, done];
}
/** One player's loss, big: who, which lives are left, still in or out. */
function BigLoss({ id, left, text, cards = [] }) {
  return (
    <div className="ww-mid">
      <Who id={id} size="lg" />
      <LifeCards n={left} size="lg" />
      <div className={`ww-xl ${left ? 'text-[#ffcf8f]' : 'c-evil'}`}>{left ? '人还在场' : '出局'}</div>
      <div>{text}</div>
      {cards.length > 0 && <div className="ww-row">亮出的牌 {cards.map((c, i) => <CardTag key={i} card={c} />)}</div>}
    </div>
  );
}
const SmallLoss = ({ id, left, text, cards = [] }) => <div className="ww-row flex-wrap justify-center"><Who id={id} size="lg" /><LifeCards n={left} size="md" /><span className={left ? '' : 'c-evil'}>{text}{left ? '' : '，出局'}</span>{cards.map((c, i) => <CardTag key={i} card={c} />)}</div>;
const InPlay = ({ g }) => <>场上还有 {g.seats.filter(id => isAlive(g, id)).length} 人</>;

/** What everyone should see, one at a time and in the order it happened (never two on top of each other). */
function News({ g, roomKey, paused }) {
  const [, force] = useState(0);
  const keyOf = i => `ww:news:${roomKey}:${i}`;
  const seen = i => { try { return sessionStorage.getItem(keyOf(i)) === '1'; } catch { return false; } };
  const i = newsNow(g).find(k => !seen(k)) ?? -1;
  const e = g.log[i];
  const done = () => { try { sessionStorage.setItem(keyOf(i), '1'); } catch { /* ignore */ } force(n => n + 1); };
  const ms = { night: 7000, vote: 9000, sheriffTie: 7000 }[e?.type] || 6000;
  useEffect(() => {
    if (i < 0 || paused) return undefined; // hidden behind an open page: wait until I can see it
    const t = setTimeout(done, ms);
    return () => clearTimeout(t);
  }, [roomKey, i, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return null;
  const View = { night: DawnNews, vote: VoteNews, shot: ShotNews, sheriff: SheriffNews, sheriffTie: SheriffNews, badge: BadgeNews }[e.type];
  return View ? <View key={i} g={g} e={e} done={done} /> : null;
}

function DawnNews({ g, e, done }) {
  const lost = groupLost(e.lost);
  const show3 = g.rules?.peace === 'three';
  const one = lost.length === 1 ? lost[0] : null;
  const mute = g.rules?.mute === 'yes';
  const left = l => livesAtDawn(g, l.id, e.night); // a hunter may shoot while this is up
  const gone = lost.filter(l => !left(l));
  const over = g.step === 'end';
  return (
    <Modal onClose={done} testId="dawn-reveal" foot={<InPlay g={g} />}>
      <div className="ww-mid"><PixelSprite name="sun" scale={5} className="px-rise" /><div className="c-dim">第 {e.night} 夜过去了</div></div>
      {one ? <>
        <BigLoss id={one.id} left={left(one)} cards={one.cards} text={one.n > 1 ? (e.double ? '一刀两命，两条命都没了' : '一晚掉了两条命') : left(one) ? '掉了 1 条命，还剩 1 条' : '最后一条命也没了'} />
        {!over && <div className="text-center c-dim">{left(one) ? <>他照常发言{mute ? '，今天不能投票' : '和投票'}。{g.rules?.reveal !== 'show' && <><br />掉的是哪张牌，只有他自己知道。</>}</> : `他不能再投票。${e.night === 1 ? '第一晚出局，可以留遗言。' : '也不再发言。'}`}</div>}
      </> : lost.length ? <>
        <div className="ww-l c-gold text-center">昨晚 {lost.length} 个人掉命</div>{lost.map(l => <SmallLoss key={l.id} id={l.id} left={left(l)} cards={l.cards} text={l.n > 1 ? '掉两条命' : '掉一条命'} />)}
        {e.double && <div className="text-center c-evil">金刚狼用了一刀两命</div>}
        {!over && ((mute && gone.length < lost.length) || gone.length > 0) && <div className="text-center c-dim">{mute && gone.length < lost.length && '还在场的，今天不能投票。'}{gone.length > 0 && (e.night === 1 ? '出局的可以留遗言。' : '出局的不再发言和投票。')}</div>}
      </> : <>
        <div className="ww-xl c-good text-center">平安夜</div>
        <div className="text-center">昨晚没有人掉命。</div>
        {show3 && <><div className="flex justify-center gap-3">{[0, 1, 2].map(i => <span key={i} className={`ww-q ${i < g.peaceStreak ? 'good' : ''}`} style={{ width: 60, height: 60, opacity: i < g.peaceStreak ? 1 : 0.45 }}><PixelSprite name="moon" scale={3} /></span>)}</div><div className="text-center c-dim">连续 3 个平安夜，好人直接赢。现在是第 {g.peaceStreak} 个。</div></>}
      </>}
      <button className="px-btn gold lg block" onClick={done} data-testid="close-dawn">继续</button>
    </Modal>
  );
}

function VoteNews({ g, e, done }) {
  const left = e.out ? livesAfter(g, e.out, 'vote', e.day) : 0;
  return (
    <Modal onClose={done} testId="vote-reveal" foot={e.out ? <InPlay g={g} /> : null}>
      <div className="text-center c-dim">第 {e.day} 天{e.pk ? ' PK' : ''}投票</div>
      <Tally votes={e.votes} sheriff={e.sheriff} out={e.out} />
      <div style={{ height: 3, background: '#3b356d' }} />
      {e.out ? <>
        <div className="ww-mid"><span className="ww-row"><Who id={e.out} size="lg" /><LifeCards n={left} size="md" /></span><div className={`ww-l ${left > 0 ? 'text-[#ffcf8f]' : 'c-evil'}`}>{left > 0 ? '掉一条命，人还在场' : '出局'}</div>{e.card && <div className="ww-row">亮出的牌 <CardTag card={e.card} /></div>}</div>
        <LoveOut ids={e.love} />
      </> : <div className="ww-l c-gold text-center">{e.tie ? (g.step === 'day' && g.speak?.pk ? '平票，再说一轮再投' : '平票，没人掉命') : '没人掉命'}</div>}
      <button className="px-btn gold lg block" onClick={done} data-testid="close-vote">继续</button>
    </Modal>
  );
}
const LoveOut = ({ ids }) => (ids || []).map(id => <div key={id} className="ww-row justify-center c-pink"><PixelSprite name="heart" scale={3} /><Who id={id} size="lg" />殉情出局</div>);

function ShotNews({ g, e, done }) {
  const left = livesAfter(g, e.to, 'shot', e.day);
  return (
    <Modal onClose={done} testId="shot-reveal">
      <div className="ww-xl c-evil text-center">{e.from ? '猎人开枪' : '有人开枪'}</div>
      <BigLoss id={e.to} left={left} cards={e.card ? [e.card] : []} text={left ? '掉了 1 条命，还剩 1 条' : '最后一条命也没了'} />
      <LoveOut ids={e.love} />
      <div className="ww-row justify-center c-dim">{e.from ? <>开枪的是 <Who id={e.from} size="lg" /></> : '不公布是谁开的枪。'}</div>
      <button className="px-btn gold lg block" onClick={done} data-testid="close-shot">继续</button>
    </Modal>
  );
}

const NO_SHERIFF = { none: '没人竞选', novoters: '所有人都竞选，没人能投票', tie: '再次平票', abstain: '全员弃票' };
function SheriffNews({ e, done }) {
  return (
    <Modal onClose={done} testId="sheriff-reveal">
      <div className="ww-mid"><PixelSprite name="badge" scale={5} /><div className="c-dim">竞选警长{e.pk ? ' PK' : ''}</div></div>
      {e.votes && <Tally votes={e.votes} out={e.to} />}
      {e.type === 'sheriffTie' ? <div className="ww-l c-gold text-center">平票，再说一轮再投</div>
        : e.to ? <div className="ww-mid"><Who id={e.to} size="lg" /><div className="ww-l c-gold">当选警长</div><div className="c-dim">{e.reason === 'only' ? '只剩他竞选，直接当选。' : ''}他的票算 1.5 票。</div></div>
          : <div className="ww-mid"><div className="ww-l c-gold">这局没有警长</div><div className="c-dim">{NO_SHERIFF[e.reason]}</div></div>}
      <button className="px-btn gold lg block" onClick={done} data-testid="close-sheriff">继续</button>
    </Modal>
  );
}

function BadgeNews({ e, done }) {
  return (
    <Modal onClose={done} testId="badge-reveal">
      <div className="ww-mid"><PixelSprite name="badge" scale={5} />
        <div className="ww-row flex-wrap justify-center">警长 <Who id={e.from} size="lg" /> 出局</div>
        {e.to ? <><div className="ww-l c-gold">警徽交给</div><Who id={e.to} size="lg" /><div className="c-dim">他的票之后算 1.5 票。</div></> : <div className="ww-l c-gold">警徽撕掉了，这局不再有警长</div>}</div>
      <button className="px-btn gold lg block" onClick={done} data-testid="close-badge">继续</button>
    </Modal>
  );
}

function SeerReveal({ g, myId, roomKey }) {
  const last = g.seerLog[g.seerLog.length - 1];
  const mineNow = last && last.from === myId && last.night === g.night && isNight(g.step);
  const [isDone, done] = useDismissed(mineNow ? `ww:seer:${roomKey}:${last.night}` : null);
  if (!mineNow || isDone) return null;
  const byCamp = seerByCamp(g.rules);
  const word = last.wolf ? '狼人' : '好人';
  const first = lives(g, last.to) === 2;
  const known = <div className="ww-mid"><span className={`ww-q now ${last.wolf ? 'wolf' : 'good'}`}>{word}</span><span className="ww-note">正在用的牌</span></div>;
  const other = <div className="ww-mid"><span className="ww-q">?</span><span className="ww-note">{first ? '后面那张没验到' : '没了的那张没验到'}</span></div>;
  const note = byCamp
    ? (last.wolf ? '验的是阵营，掉命以后也不变。' : g.rules.seer === 'campJgl' && jglPossible(g.rules) ? '但金刚狼也会显示好人。' : '验的是阵营，掉命以后也不变。')
    : last.wolf ? '拿到过狼牌就是狼人阵营，所以他一定是狼人阵营。'
      : first ? '他后面那张还可能是狼牌，不能保证他是好人阵营。' : '他没了的那张可能是狼牌，不能保证他是好人阵营。';
  return (
    <Modal onClose={done} tone={last.wolf ? 'evil' : 'good'} testId="seer-reveal">
      <div className="ww-mid"><div className="ww-note">只有你看得到</div><Who id={last.to} size="lg" /></div>
      {byCamp ? <div className="flex justify-center"><Portrait role="seer" scale={3} className="px-bob" /></div> : <div className="flex justify-center gap-5">{first ? <>{known}{other}</> : <>{other}{known}</>}</div>}
      <div className={`ww-xl text-center ${last.wolf ? 'c-evil' : 'c-good'}`}>{byCamp ? `${word}阵营` : `现在是${word}`}</div>
      <div className="text-center">{note}</div>
      <button className="px-btn gold lg block" onClick={done} data-testid="close-seer">知道了</button>
    </Modal>
  );
}

function LoveReveal({ g, myId, roomKey }) {
  const t = loveText(g, myId);
  const key = t && g.night === 1 && isNight(g.step) ? `ww:love:${roomKey}` : null;
  const [isDone, done] = useDismissed(key);
  if (!key || isDone) return null;
  const [a, b] = t.mate ? [myId, t.mate] : t.pair;
  return (
    <Modal onClose={done} tone="love" testId="love-reveal">
      <div className="ww-mid"><div className="ww-note">只有你看得到</div><Portrait role="cupid" scale={3} className="px-bob" /><div className="ww-l c-pink">{t.mate ? '你被丘比特连成了情侣' : '情侣连好了'}</div>
        <span className="ww-row"><Who id={a} size="lg" /><PixelSprite name="heart" scale={4} /><Who id={b} size="lg" /></span></div>
      <Panel className="tight">{t.line}</Panel>
      {t.mate && <div className="text-center c-dim">他出局，你也会殉情。投票不能投他。</div>}
      <button className="px-btn pink lg block" onClick={done} data-testid="close-love">知道了</button>
    </Modal>
  );
}
