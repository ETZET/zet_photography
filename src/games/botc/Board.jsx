// 游戏中：说书人看魔典，玩家看自己的手机；结束后所有人看同一张结果。
import { useState } from 'react';
import G from './glyphs';
import { isDemon, isEvil, tagOf } from './botcRules';
import { Ring, Screen, shortName, toneOf, useAwake } from './parts';
import { LogView } from './Refs';
import Storyteller from './Storyteller';
import Player from './Player';

export default function Board(props) {
  const { room, myId } = props;
  useAwake();
  if (room.game.result) return <Result {...props} />;
  return room.hostId === myId ? <Storyteller {...props} /> : <Player {...props} />;
}

function Result({ room, myId, update, leave }) {
  const g = room.game, good = g.result.winner === 'good';
  const [log, setLog] = useState(false);
  if (log) return <Screen tone="night"><LogView g={g} all back={() => setLog(false)} /></Screen>;
  return (
    <Screen tone="day" data-testid="result">
      <div style={{ flex: 'none', padding: '14px 0', textAlign: 'center', color: '#fff', background: good ? '#2c4aa8' : '#8c2030', borderBottom: '3px solid #07050e' }}><h1 className="s48">{good ? '善良获胜' : '邪恶获胜'}</h1>{g.result.why && <span>{g.result.why}</span>}</div>
      <Ring seats={g.seats} look={s => ({ icon: s.role, bad: isEvil(s), sub: shortName(s.role), subTone: toneOf(s.role), thinks: !!s.shown && s.shown !== s.role, rems: s.align ? [isEvil(s) ? '变邪恶' : '变善良'] : [] })}>
        <span className="dim">恶魔是</span><span className="s24">{g.seats.filter(isDemon).map(s => tagOf(g, s.id)).join('、')}</span><span className="dim">圆的是善良<br />方的是邪恶</span>
      </Ring>
      <div className="dock last" style={{ gap: 14 }}>
        <button className="btn w" onClick={() => setLog(true)}><G n="pen" s={3} />看每一夜发生了什么</button>
        {room.hostId === myId ? <button className="btn go big w" data-testid="again" onClick={() => update(r => { r.phase = 'lobby'; r.game = null; return r; })}>再来一局</button>
          : <div className="hrow"><span className="dim grow">等说书人开下一局</span><button className="btn sm" onClick={leave}>离开</button></div>}
      </div>
    </Screen>
  );
}
