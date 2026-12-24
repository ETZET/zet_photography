// 游戏进行中，用新手机或别的浏览器点进来：等说书人把原来的座位还给他。
import G from './glyphs';
import { Bar, More, Screen, useAwake } from './parts';

export default function Late({ room, leave }) {
  useAwake();
  return (
    <Screen tone="night" data-testid="late">
      <Bar title={<>房间 <span className="gold">{room.code}</span></>}><More onClick={leave} /></Bar>
      <div className="body" style={{ alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
        <G n="seat" s={10} /><span className="s24">等说书人接你回座位</span>
        <p className="dim" style={{ lineHeight: '30px' }}>这局已经开始了。<br />告诉说书人你原来坐几号。</p>
      </div>
    </Screen>
  );
}
