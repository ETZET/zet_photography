import './nishuo.css';
import { Portrait } from '../pixel/PixelSprite';
import RoomGame from '../room/RoomGame';
import { MAX_PLAYERS, defaultConfig } from './nishuoRules';
import Lobby from './Lobby';
import Board from './Board';
import { useBots } from './bots';
import './art';

const SPEC = {
  id: 'nishuo',
  title: '你说我猜',
  subtitle: 'HEADS UP · GUESS',
  enterTitle: '进入房间',
  placeholder: '猜词王',
  maxPlayers: MAX_PLAYERS,
  ownDealFx: true, // no cards to deal
  emblem: <Portrait role="nishuo" scale={4} className="px-bob" />,
  art: [<Portrait key="a" role="nishuo" scale={2} />],
  howTo: [
    '起个名字，创建房间，把链接发给朋友（4–12 人，单号甲队、双号乙队）',
    '房主选主题：每个主题都标了难度分，可以多选',
    '轮到你时把手机横着举到额头上：队友描述或比划，你来猜；猜对往下翻，跳过往上翻',
    '不能说出词里的字！对方队可以在自己手机上按「犯规」。所有人上过场后比总分',
  ],
  newRoom: () => ({ config: defaultConfig() }),
  Lobby, Board, useBots,
};

export default function NishuoGame({ onExit }) {
  return <RoomGame spec={SPEC} onExit={onExit} />;
}
