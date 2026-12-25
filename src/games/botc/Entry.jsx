// 进入：创建房间（说书人）或加入（玩家）。逻辑在 room/RoomGame 的 useEntry 里，和其他游戏共用。
import { useState } from 'react';
import G from './glyphs';
import { Portrait } from '../pixel/PixelSprite';
import { Bar, Screen } from './parts';

const HOW = [
  ['link', '创建房间的人是说书人，不占座位。把链接发给 5–15 名玩家。'],
  ['card', '说书人选好角色，开局后随机发身份。每人只看得到自己的。'],
  ['moon', '夜里只看自己的手机。轮到你时会自动弹出来，点座位回答。'],
  ['sun', '白天讨论，在手机上提名、举手。票数够了，得票最多的被处决。'],
  ['skull', '死了也能说话，还能再投一票。'],
  ['scale', '恶魔死了，善良赢。只剩两人活着，邪恶赢。'],
];

export default function Entry({ entry: e, exit }) {
  const [how, setHow] = useState(false);
  if (how) return (
    <Screen tone="night"><Bar icon="book" title="怎么玩" close={() => setHow(false)} />
      <div className="body" style={{ gap: 16, padding: 18 }}>{HOW.map(([ic, t]) => <div key={ic} style={{ display: 'flex', gap: 14, lineHeight: '27px' }}><G n={ic} s={4} /><span className="grow">{t}</span></div>)}</div>
      <div className="dock last"><button className="btn go w" onClick={() => setHow(false)}>知道了</button></div></Screen>
  );
  const name = (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span>你的名字</span>
      <span style={{ display: 'flex', gap: 12 }}><input className="fld" data-testid="name-input" placeholder="最多 10 个字" {...e.nameProps} onKeyDown={ev => ev.key === 'Enter' && e.joining && e.join()} /><button type="button" className="btn" data-testid="random-name" onClick={e.roll}><G n="dice" s={3} />随机</button></span></label>
  );
  const err = e.error && <span className="evil" role="alert">{e.error}</span>;
  return (
    <Screen tone="night" data-testid="entry">
      <div className="hrow" style={{ padding: '8px 14px', justifyContent: 'space-between' }}><button className="btn sm" onClick={exit}><G n="back" />游戏厅</button><button className="btn sm" onClick={() => setHow(true)}>怎么玩</button></div>
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <Portrait role="botc" scale={e.joining ? 3 : 4} />
        {e.joining ? <><span className="dim">血染钟楼，房间号</span><span className="s72 gold" style={{ letterSpacing: 8, paddingLeft: 8 }}>{e.joining}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 18 }}>{[['seat', '座位号按加入先后排，请按坐的顺序加入。'], ['card', '身份只给自己看，别让旁边看到。'], ['eye', '夜里轮到你，手机会自己弹出来。']].map(([ic, t]) => <div key={ic} className="hrow" style={{ lineHeight: '26px' }}><G n={ic} s={4} /><span className="grow">{t}</span></div>)}</div></>
          : <><h1 className="s48 gold">血染钟楼</h1><span className="dim">暗流涌动 · 暗月初升</span></>}
      </div>
      <div className="dock last" style={{ gap: 14 }}>
        {name}{err}
        {e.joining ? <button className="btn go big w" disabled={e.busy} onClick={e.join}>加入房间</button> : <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><label htmlFor="botc-code">我是玩家，有房间号</label><span style={{ display: 'flex', gap: 12 }}><input id="botc-code" className="fld" style={{ fontSize: 24, letterSpacing: 6 }} maxLength={4} autoCapitalize="characters" autoComplete="off" placeholder="4 个字母" {...e.codeProps} onKeyDown={ev => ev.key === 'Enter' && e.join()} /><button className="btn go" disabled={e.busy} onClick={e.join}>加入</button></span></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span>我来主持这局</span><button className="btn w" disabled={e.busy} onClick={e.create}><G n="book" s={3} />当说书人，创建房间</button></div></>}
      </div>
    </Screen>
  );
}
