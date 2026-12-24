// 血染钟楼 · 暗月初升。房主就是说书人（DM），其余玩家用自己的手机加入，界面全部是整屏的手机布局。
import './botc.css';
import RoomGame from '../room/RoomGame';
import Entry from './Entry';
import Lobby from './Lobby';
import Board from './Board';
import Late from './Late';
import { MAX_SEATS } from './botcRules';
import './art';

const SPEC = {
  id: 'botc',
  title: '血染钟楼',
  subtitle: 'BAD MOON RISING · 暗月初升',
  maxPlayers: MAX_SEATS + 1,
  ownDealFx: true,
  ownChrome: true,
  newRoom: () => ({ config: { picked: [], shift: 1 } }),
  keepSeat: true, // 玩家中途离开不结束这局，座位留着
  Entry, Lobby, Board, Late,
};

export default function BotcGame({ onExit }) {
  return <RoomGame spec={SPEC} onExit={onExit} />;
}
