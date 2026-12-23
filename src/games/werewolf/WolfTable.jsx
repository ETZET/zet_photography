// Round table for 双身份狼人. Seats run clockwise from seat 1 at the top; the side
// seats sit in even rows, so life cards never cover the neighbour's name tag
// (up to 10 players, down to a 548px-high phone screen).
import { useEffect, useState } from 'react';
import PixelSprite, { Portrait, SeatToken } from '../pixel/PixelSprite';
import { TABLE } from '../pixel/portraits';
import { Who } from '../avalon/ui';

function useVh() {
  const [vh, setVh] = useState(() => window.innerHeight);
  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vh;
}

/** Seat centres: x as a fraction of the half width (-1..1), y in px from the middle. */
export function seatSpots(n, height, seatH) {
  const ry = (height - seatH) / 2;
  const bottom = n % 2 === 0;
  const k = bottom ? (n - 2) / 2 : (n - 1) / 2;
  const gap = Math.max(seatH + 3, (height - seatH) / k);
  // an odd table has no bottom seat: the sides sit a little lower, if there is room
  const drop = bottom ? 0 : Math.max(0, Math.min(seatH * 0.12, ry - ((k - 1) / 2) * gap));
  const ys = Array.from({ length: k }, (_, i) => Math.max(-ry, Math.min(ry, (i - (k - 1) / 2) * gap + drop)));
  const side = ys.map((y, i) => [k > 2 && (i === 0 || i === k - 1) ? 0.87 : 1, y]);
  return [[0, -ry], ...side, ...(bottom ? [[0, ry]] : []), ...[...side].reverse().map(([x, y]) => [-x, y])];
}

const SIZES = { l: { h: 90, token: 2.25 }, m: { h: 80, token: 2 }, s: { h: 70, token: 1.5 } };

/** decorate(id) → { top, tag: { text, tone }, cls, role, clickable } */
export default function WolfTable({ seats, capacity = 0, myId, decorate, onSeat, heading, sub }) {
  const vh = useVh();
  const total = Math.max(seats.length, capacity);
  const size = vh < 600 || (vh < 720 && total > 8) ? 's' : vh < 720 || total > 7 ? 'm' : 'l';
  const S = SIZES[size];
  const rows = Math.floor((total - 1) / 2);
  // the plaque in the middle must clear the top and bottom seats
  const height = Math.max(2 * S.h + (size === 's' ? 56 : 74), Math.min(290, Math.max(196, Math.round(vh * 0.345))), rows * (S.h + 3));
  const spots = seatSpots(total, height, S.h);
  return (
    <div className={`ww-table ${size}`} style={{ height }}>
      <div className="ww-table-img" aria-hidden><PixelSprite pixels={TABLE} fluid /></div>
      <div className="ww-plaque"><div className="ww-plaque-t">{heading}</div>{sub && <div className="ww-note">{sub}</div>}</div>
      {spots.map(([x, y], i) => {
        const style = { left: `calc(50% + (50% - 44px) * ${x})`, top: height / 2 + y - S.h / 2, height: S.h };
        const p = seats[i];
        if (!p) {
          return (
            <div key={`empty-${i}`} className="ww-seat empty" style={style}>
              <div className="ww-seat-top" /><div className="ww-ring"><span className="ww-empty" style={{ width: 16 * S.token, height: 16 * S.token }}>空</span></div><span className="ww-note">{i + 1} 号</span>
            </div>
          );
        }
        const d = decorate(p.id, i) || {};
        const click = !!(onSeat && d.clickable);
        const Tag = click ? 'button' : 'div';
        const tag = d.tag || (p.id === myId ? { text: '你', tone: 'gold' } : null);
        return (
          <Tag key={p.id} type={click ? 'button' : undefined} style={style} onClick={click ? () => onSeat(p.id) : undefined}
            className={['ww-seat', x < 0 && 'left', click && 'click', d.cls].filter(Boolean).join(' ')}
            data-testid={`seat-${p.name}`} aria-label={`${i + 1}号 ${p.name}${d.aria ? `，${d.aria}` : ''}`}>
            <div className="ww-seat-top">{d.top}</div>
            <div className="ww-ring">
              {d.role ? <Portrait role={d.role} scale={S.token / 2} /> : <SeatToken seat={i} scale={S.token} />}
              {tag && <span className={`ww-seat-tag px-tag ${tag.tone || ''}`}>{tag.text}</span>}
            </div>
            <Who id={p.id} />
          </Tag>
        );
      })}
    </div>
  );
}
