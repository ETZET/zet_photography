// Phone-on-forehead tilt detection.
//
// Geometry. accelerationIncludingGravity points *up* (it is the reaction to gravity),
// and z is the axis coming out of the screen. With the phone held landscape on the
// forehead, screen facing out, the screen is vertical, so z ~ 0. When the guesser
// nods down (往下翻, 猜对) the forehead and the screen turn toward the floor: z
// points down, against the "up" vector, so z goes strongly negative. Leaning the
// head back (往上翻, 跳过) turns the screen to the ceiling: z goes positive. Which
// landscape side is up does not matter: that only swaps x and y.
//
// Sign. Browsers have not always agreed on the sign of these readings (WebKit on
// iOS has been reported both ways), and guessing wrong swaps 猜对 and 跳过. So we
// measure it instead: while someone is reading the phone in their hand (the ready
// screen, and the first moment after tapping 准备好了) the screen faces up-ish, and
// whatever sign z has then *is* "screen up" on this device. It is kept per device.
// The manual flip on the forehead screen stays as a last resort.
//
// accelerationIncludingGravity also carries the hand's own motion: a quick flick
// spikes z both ways (speeding up, then braking), which could fire a second,
// opposite tilt right after the real one. So: drop samples taken while the phone is
// being jerked around (|a| far from g), smooth z, require the tilt to be held for a
// moment, then a cooldown and a steady return to upright before the next one counts.
import { useEffect, useRef } from 'react';

const SIGN_KEY = 'nishuo:zsign';
// +1: raw z > 0 means screen up (W3C spec); -1: this device reports it inverted
let zsign = (() => { try { return localStorage.getItem(SIGN_KEY) === '-1' ? -1 : 1; } catch { return 1; } })();
const G = 9.81;
const FIRE = 6.5; // m/s² of smoothed z to count as a tilt (≈ 40°)
const REARM = 3.5; // back near upright (≈ 20°) before the next tilt counts
const SHAKE = 3.5; // ignore samples whose |a| is this far from g (hand moving fast)
const SMOOTH = 0.25; // EMA weight of each new sample
const HOLD_MS = 120; // a tilt must last this long
const COOL_MS = 600; // after a tilt, ignore everything for this long
const STEADY_MS = 250; // and stay upright this long to re-arm
const CAL_Z = 4.5; // |z| while reading the phone (screen tilted ≥ ~27° toward the sky)
const CAL_MS = 300;

const steadyZ = a => (a && a.z != null && Math.abs(Math.hypot(a.x || 0, a.y || 0, a.z) - G) <= SHAKE ? a.z : null);

/** While `on` (the player is looking at the phone in their hand), learn which sign of z is "screen up". */
export function useCalibrate(on) {
  useEffect(() => {
    if (!on) return undefined;
    let zf = null; let cand = 0; let since = 0;
    const h = e => {
      const z = steadyZ(e.accelerationIncludingGravity);
      if (z == null) return;
      zf = zf == null ? z : zf + SMOOTH * (z - zf);
      const s = zf >= CAL_Z ? 1 : zf <= -CAL_Z ? -1 : 0;
      const now = performance.now();
      if (s !== cand) { cand = s; since = now; return; }
      if (s && now - since >= CAL_MS && s !== zsign) {
        zsign = s;
        try { localStorage.setItem(SIGN_KEY, String(s)); } catch { /* ignore */ }
      }
    };
    window.addEventListener('devicemotion', h);
    return () => window.removeEventListener('devicemotion', h);
  }, [on]);
}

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
    let zf = null; // smoothed z
    let armed = false; // must be held upright first (it may start flat on the table)
    let since = 0; // when the current condition (upright / tilted) began
    let dir = null; // tilt direction being held
    let coolUntil = 0;
    const h = e => {
      const raw = steadyZ(e.accelerationIncludingGravity);
      if (raw == null) return;
      let z = raw * zsign;
      if (flip) z = -z;
      zf = zf == null ? z : zf + SMOOTH * (z - zf);
      const now = performance.now();
      if (now < coolUntil) { since = 0; dir = null; return; }
      if (!armed) {
        if (Math.abs(zf) < REARM) {
          if (!since) since = now;
          if (now - since >= STEADY_MS) { armed = true; since = 0; }
        } else since = 0;
        return;
      }
      const d = zf <= -FIRE ? 'down' : zf >= FIRE ? 'up' : null;
      if (d !== dir) { dir = d; since = now; return; }
      if (d && now - since >= HOLD_MS) {
        armed = false; dir = null; since = 0; coolUntil = now + COOL_MS;
        cb.current(d);
      }
    };
    window.addEventListener('devicemotion', h);
    return () => window.removeEventListener('devicemotion', h);
  }, [on, flip]);
}
