// Dev-only bots so one person can try a whole game locally (the host tab drives them).
import { useEffect } from 'react';
import { MAX_PLAYERS, MAX_SKIPS, currentId, ready, mark, foul } from './nishuoRules.js';

const IS_DEV = !!import.meta.env?.DEV;
const BOT_NAMES = ['阿猫', '阿狗', '大壮', '小葵', '老王', '豆豆', '七七', '饺子', '团子', '奶茶', '可乐'];

export function addBot(r) {
  if (r.players.length >= MAX_PLAYERS) return r;
  const used = new Set(r.players.map(p => p.name));
  const name = BOT_NAMES.find(b => !used.has(b)) || `玩家${r.players.length + 1}`;
  r.players.push({ id: `bot-${crypto.randomUUID()}`, name, isBot: true, joinedAt: Date.now() });
  return r;
}

/** One bot move; returns the delay before it should happen, or null. */
export function botPlan(room, now = Date.now()) {
  const g = room.game;
  if (room.phase !== 'game' || !g) return null;
  const isBot = id => room.players.find(p => p.id === id)?.isBot;
  const cur = currentId(g);
  if (g.step === 'ready' && isBot(cur)) return { delay: 1200, run: r => ready(r.game, cur, Date.now()) };
  if (g.step === 'play' && now < g.turn.endAt) {
    const wait = Math.max(0, g.turn.startAt - now) + 1800 + Math.random() * 2500;
    if (isBot(cur)) {
      return { delay: wait, run: r => { const t = r.game.turn; if (!t) return; mark(r.game, cur, Math.random() < 0.75 || t.skips >= MAX_SKIPS ? 'ok' : 'skip', Date.now()); } };
    }
    const opp = g.seats.find(id => isBot(id) && g.teams[id] !== g.turn.team);
    if (opp && Math.random() < 0.08) return { delay: wait, run: r => foul(r.game, opp, Date.now()) };
  }
  return null;
}

export function useBots(room, isHost, update) {
  useEffect(() => {
    if (!IS_DEV || !isHost || !room?.players.some(p => p.isBot)) return undefined;
    const p = botPlan(room);
    if (!p) return undefined;
    const t = setTimeout(() => update(r => { try { p.run(r); } catch { /* stale */ } return r; }), p.delay);
    return () => clearTimeout(t);
  }, [room, isHost, update]);
}
