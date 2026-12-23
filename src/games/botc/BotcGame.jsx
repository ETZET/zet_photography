// 血染钟楼 · 暗月初升。房主就是说书人（DM），其余玩家用手机加入。
import './botc.css';
import { Portrait } from '../pixel/PixelSprite';
import RoomGame from '../room/RoomGame';
import Lobby from './Lobby';
import Board from './Board';
import { MAX_SEATS } from './botcRules';
import './art';

const SPEC = {
  id: 'botc',
  title: '血染钟楼',
  subtitle: 'BAD MOON RISING · 暗月初升',
  enterTitle: '进入钟楼',
  placeholder: '说书人',
  maxPlayers: MAX_SEATS + 1,
  ownDealFx: true,
  emblem: <Portrait role="botc" scale={4} className="px-bob" />,
  art: [<Portrait key="a" role="botc" scale={2} />],
  howTo: [
    '创建房间的人就是说书人（DM），不占座位；把链接发给 5–15 名玩家',
    '说书人选角色，点开始后随机发身份；每人手机上只看到自己的角色',
    '晚上说书人按夜晚顺序「叫醒」玩家：手机上弹出选择卡，点座位回答',
    '右下角聊天按钮：可以私聊说书人、私聊其他玩家；爪牙和恶魔有自己的聊天室',
  ],
  newRoom: () => ({ config: { picked: [], shift: 1 } }),
  Lobby, Board,
};

export default function BotcGame({ onExit }) {
  return <RoomGame spec={SPEC} onExit={onExit} />;
}
