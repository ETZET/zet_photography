// Room page for games that draw their own top bar: code, invite link, narrator, leaving.
// It stays mounted while hidden, because the narrator lives inside it and must keep talking.
import { useState } from 'react';
import Narrator from './Narrator';
import { roomLink } from '../../route';

export default function RoomMenu({ open, onClose, room, spec, myId, update, leave, exit }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(roomLink(spec.id, room.code)); } catch { /* ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="ww ww-sheet" hidden={!open} role="dialog" aria-label="房间" data-testid="room-menu">
      <div className="ww-sheet-in">
        <div className="ww-head"><button className="px-btn dark sm" onClick={onClose} data-testid="close-menu">返回</button><h2 className="ww-l c-gold flex-1">房间</h2></div>
        <div className="ww-mid">
          <div className="ww-note">房间号</div>
          <div className="c-gold tracking-[0.15em]" style={{ fontSize: 48, lineHeight: 1.2 }}>{room.code}</div>
          <div className="c-dim">掉线了，用原来的链接就能回来。</div>
        </div>
        <button className="px-btn blue" onClick={copy}>{copied ? '已复制' : '复制邀请链接'}</button>
        {spec.narrate && <div className="ww-row"><span className="flex-1">手机念旁白<span className="ww-note block">同一时间只有一台手机说话。</span></span><Narrator narrate={spec.narrate} room={room} myId={myId} update={update} /></div>}
        <button className="px-btn dark" onClick={exit}>回游戏厅</button>
        <div className="ww-foot"><button className="px-btn red block" onClick={leave} data-testid="leave">离开房间</button></div>
      </div>
    </div>
  );
}
