// 扔臭鸡蛋: tap another player's name to lob a rotten egg at them, a nudge to
// hurry up. Eggs live in room.eggs ({ id, from, to, at }, seat numbers) so every
// phone sees the throw; each phone animates an egg the first time it shows up.
import { useEffect, useRef, useState } from 'react';
import PixelSprite from '../pixel/PixelSprite';
import { Who } from '../avalon/ui';
import { EGG, SPLAT } from './art';

export const EGG_COOLDOWN_MS = 15000; // one egg per player every 15 s
const FLY_MS = 650;
const SHOW_MS = 1900;
// where each seat sits on screen, by its place relative to the viewer (0 = me, 1 = right, 2 = top, 3 = left)
const POS = [[50, 74], [90, 40], [50, 14], [10, 40]];

/** Add an egg to the room (call inside update). */
export function throwEgg(r, from, to, now = Date.now()) {
  if (eggWait(r.eggs, from, now) > 0) throw new Error('鸡蛋还在冷却');
  const keep = (r.eggs || []).filter(e => now - e.at < EGG_COOLDOWN_MS + 5000).slice(-8);
  r.eggs = [...keep, { id: `${now}-${from}-${Math.random().toString(36).slice(2, 6)}`, from, to, at: now }];
  return r;
}

function splatSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (splatSound.ctx ||= new AC());
    if (c.state === 'suspended') c.resume().catch(() => {});
    const len = Math.floor(c.sampleRate * 0.18);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 700;
    const g = c.createGain();
    g.gain.value = 0.5;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(c.currentTime + FLY_MS / 1000);
  } catch { /* no audio */ }
}

export function EggLayer({ eggs = [], me, seats }) {
  const seen = useRef(null);
  const [live, setLive] = useState([]);
  useEffect(() => {
    const now = Date.now();
    if (!seen.current) { // first render: don't replay old eggs
      seen.current = new Set(eggs.map(e => e.id));
      return;
    }
    const fresh = eggs.filter(e => !seen.current.has(e.id) && Math.abs(now - e.at) < 10000);
    if (!fresh.length) return;
    fresh.forEach(e => seen.current.add(e.id));
    splatSound();
    setLive(l => [...l, ...fresh.map(e => ({ ...e, t0: now }))]);
    const t = setTimeout(() => setLive(l => l.filter(e => Date.now() - e.t0 < SHOW_MS)), SHOW_MS + 50);
    return () => clearTimeout(t);
  }, [eggs]);
  if (!live.length) return null;
  const rel = s => (s - me + 4) % 4;
  return (
    <div className="sj-eggs" aria-hidden data-testid="eggs">
      {live.map(e => {
        const [fx, fy] = POS[rel(e.from)];
        const [tx, ty] = POS[rel(e.to)];
        return (
          <div key={e.id}>
            <span className="sj-egg" style={{ '--fx': `${fx}%`, '--fy': `${fy}%`, '--tx': `${tx}%`, '--ty': `${ty}%`, '--fly': `${FLY_MS}ms` }}>
              <PixelSprite pixels={EGG} scale={3} />
            </span>
            <span className="sj-splat" style={{ left: `${tx}%`, top: `${ty}%`, animationDelay: `${FLY_MS}ms` }}>
              <PixelSprite pixels={SPLAT} scale={e.to === me ? 6 : 4} />
            </span>
            {e.to === me && (
              <div className="sj-egg-msg" style={{ animationDelay: `${FLY_MS}ms` }} data-testid="egg-hit">
                <Who id={seats[e.from]} /> 朝你扔了个臭鸡蛋：快出牌！
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** ms until this seat may throw again (0 = ready). */
export function eggWait(eggs = [], from, now = Date.now()) {
  const last = Math.max(0, ...eggs.filter(e => e.from === from).map(e => e.at));
  return Math.max(0, last + EGG_COOLDOWN_MS - now);
}

/** Local guard against double taps before the room catches up. */
export function useEggCooldown() {
  const last = useRef(0);
  return () => {
    const now = Date.now();
    if (now - last.current < 1000) return false;
    last.current = now;
    return true;
  };
}
