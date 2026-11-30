// Phone-on-forehead tilt detection.
// Held upright with the screen facing out, gravity lies in the screen plane, so the
// screen-normal component (z) of accelerationIncludingGravity is ~0. Tipping the top
// of the phone forward/down turns the screen to the floor, back/up turns it to the
// ceiling. iOS reports the axes with the opposite sign to the W3C spec (and Android),
// so we normalise to "spec": z > 0 = screen faces up, z < 0 = screen faces down.
// The player can still flip the mapping from the screen if a phone disagrees.
import { useEffect, useRef } from 'react';

const IOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
const FIRE = 6.5; // m/s² of z to count as a tilt (≈ 40°)
const REARM = 3.5; // back near upright before the next tilt counts

/** Must be called from a tap on iOS (permission prompt). Resolves true if motion is available. */
export async function askMotion() {
  try {
    const D = window.DeviceMotionEvent;
    if (!D) return false;
    if (typeof D.requestPermission === 'function') return (await D.requestPermission()) === 'granted';
    return true;
  } catch { return false; }
}

/** Calls onTilt('down' | 'up') once per tilt while `on`. flip swaps the two. */
export function useTilt(on, onTilt, flip = false) {
  const cb = useRef(onTilt);
  cb.current = onTilt;
  useEffect(() => {
    if (!on) return undefined;
    let armed = false; // must be held upright first (it may start flat on the table)
    const h = e => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.z == null) return;
      let z = IOS ? -a.z : a.z;
      if (flip) z = -z;
      if (!armed) { if (Math.abs(z) < REARM) armed = true; return; }
      if (z <= -FIRE) { armed = false; cb.current('down'); }
      else if (z >= FIRE) { armed = false; cb.current('up'); }
    };
    window.addEventListener('devicemotion', h);
    return () => window.removeEventListener('devicemotion', h);
  }, [on, flip]);
}
