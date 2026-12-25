// 公告卡：大家都该看到的时刻，每部手机弹一张，带一个小动画，点一下表示看到了。
// 说书人那边会看到「看到 5/7」，没看的人座位上标「没看」。
import { useState } from 'react';
import G from './glyphs';
import { seatOf, tagOf } from './botcRules';
import { Hold, RoleFace, Screen } from './parts';

const Seat = ({ g, id, i = 0, cls = '' }) => (
  <span className={`newsseat drop ${cls}`} style={{ animationDelay: `${0.35 + i * 0.25}s` }}>{tagOf(g, id)}</span>
);

export default function NewsPop({ g, me, news, ok }) {
  const [held, setHeld] = useState(false);
  const n = news;
  let tone = 'night', icon = null, head = '', body = null, btn = '知道了', need = false;

  if (n.kind === 'deal') {
    icon = <span className="flip"><G n="card" s={10} /></span>;
    head = '身份发好了';
    body = <><p className="dim">按住下面的按钮看一眼，别让旁边的人看到。</p>
      <Hold label="按住看身份" cover={<RoleFace id={me.shown || me.role} align={me.shown ? undefined : me.align} />} onSeen={() => setHeld(true)} /></>;
    btn = held ? '记住了' : '先按住看一眼';
    need = !held;
  } else if (n.kind === 'dusk') {
    tone = 'dark';
    icon = <span className="moonfall"><G n="moon" s={10} /></span>;
    head = `第 ${n.night} 夜，天黑了`;
    body = <p className="dim">放下手机，闭上眼睛。<br />轮到你时手机会自己弹出来。</p>;
    btn = '闭眼';
  } else if (n.kind === 'dawn') {
    tone = 'day';
    icon = <span className="sunrise"><G n="sun" s={10} /></span>;
    head = `天亮了 · 第 ${n.night} 天`;
    const meDied = n.died.includes(me.id);
    body = <>
      {n.died.length
        ? <div className="newslist"><span className="dim">昨晚死亡</span>{n.died.map((id, i) => <Seat key={id} g={g} id={id} i={i} cls="bad" />)}</div>
        : <div className="newslist"><span className="drop" style={{ animationDelay: '0.35s' }}><G n="heart" s={4} /></span><span className="s24">昨晚没有人死亡</span></div>}
      {n.back.length > 0 && <div className="newslist"><span className="dim">复活</span>{n.back.map((id, i) => <Seat key={id} g={g} id={id} i={i + n.died.length} />)}</div>}
      {meDied && <p className="gold">你死了。可以继续说话，还剩最后一票。</p>}
    </>;
  } else if (n.kind === 'vote') {
    tone = 'day';
    const up = n.out === '上台';
    icon = <span className="drop"><G n="scale" s={8} /></span>;
    head = `${tagOf(g, n.nominee)} 得 ${n.n} 票`;
    body = <>
      <div className={`stamp ${up ? 'bad' : ''}`}>{up ? '上台' : n.out}</div>
      <p className="dim">{n.hands.length ? `举手：${n.hands.map(id => `${g.seats.findIndex(s => s.id === id) + 1}`).join('、')} 号` : '没有人举手'}{n.hands.includes(me.id) && seatOf(g, me.id).dead ? '（你的最后一票用掉了）' : ''}</p>
    </>;
  } else if (n.kind === 'exec') {
    tone = 'day';
    icon = <span className="stampin"><G n="skull" s={10} /></span>;
    head = `${tagOf(g, n.id)} 被处决`;
    body = <>
      <div className={`stamp ${n.died ? 'bad' : ''}`}>{n.already ? '本来就死了' : n.died ? '死亡' : '没有死'}</div>
      {n.id === me.id && n.died && <p className="gold">你死了。可以继续说话，还剩最后一票。</p>}
      <p className="dim">今天不能再提名了，等说书人宣布入夜。</p>
    </>;
  }

  return (
    <Screen tone={tone} data-testid="news" data-kind={n.kind}>
      <div className="body newsbody">
        <div className="newsicon">{icon}</div>
        <h1 className="s36 pop">{head}</h1>
        {body}
      </div>
      <div className="dock last">
        <button className="btn go big w" data-testid="news-ok" disabled={need} onClick={ok}>{btn}</button>
      </div>
    </Screen>
  );
}
