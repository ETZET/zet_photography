// 你说我猜 rules engine (pure; room.game is the shared state).
//
// Two teams take turns. The guesser holds their phone on their forehead and sees
// nothing; teammates describe / act the word out (never saying a character of it).
// Tilt down = got it, tilt up = skip (no limit). Anyone on the other team can
// call 犯规 from their phone: the word is void (no point) and the next one comes up.
//
// game: {
//   seats: [id], teams: { id: 0|1 }, rules, order: [seat index…] (turn order),
//   deck: [[word, d, themeId]…], next: index into deck,
//   turnNo: index into order, step: 'ready' | 'play' | 'end',
//   turn: { seat, team, startAt, endAt, words: [{ w, d, t, r: 'ok'|'skip'|'foul'|'time'|null, by? }], skips } | null,
//   history: [turn…], score: [n, n]
// }
import { THEMES } from './words.js';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;
export const COUNTDOWN_MS = 3000; // "举到额头" before the clock starts
export const TEAM_ZH = ['甲队', '乙队'];

export const TIME_OPTS = [[90, '90 秒'], [60, '60 秒'], [120, '120 秒']];
export const ROUND_OPTS = [[1, '每人 1 次'], [2, '每人 2 次']];
// which difficulties go in the deck
export const LEVEL_OPTS = [
  ['mix', '混合', [1, 2, 3], '简单、普通、难都有'],
  ['easy', '轻松', [1, 2], '只出简单和普通的词'],
  ['hard', '烧脑', [2, 3], '只出普通和难的词'],
];
export const D_ZH = { 1: '简单', 2: '普通', 3: '难' };

export const THEME_BY_ID = Object.fromEntries(THEMES.map(t => [t.id, t]));

/**
 * How hard a theme is, quantified from its words: score 1.0–5.0 (mean difficulty
 * mapped from 1–3), plus the share of 简单 / 普通 / 难 words.
 */
export function themeStats(t) {
  const n = t.words.length || 1;
  const c = [0, 0, 0];
  t.words.forEach(([, d]) => { c[d - 1] += 1; });
  const mean = (c[0] + 2 * c[1] + 3 * c[2]) / n;
  return { n: t.words.length, score: Math.round((1 + (mean - 1) * 2) * 10) / 10, share: c.map(x => x / n), counts: c };
}

export const defaultConfig = () => ({
  rules: { time: 90, rounds: 1, level: 'mix', themes: THEMES.slice(0, 4).map(t => t.id) },
});

/** Words a config draws from. */
export function poolOf(rules) {
  const lv = (LEVEL_OPTS.find(o => o[0] === rules.level) || LEVEL_OPTS[0])[2];
  const ids = (rules.themes || []).filter(id => THEME_BY_ID[id]);
  return ids.flatMap(id => THEME_BY_ID[id].words.filter(([, d]) => lv.includes(d)).map(([w, d]) => [w, d, id]));
}

/** Seat i (0-based, room order) plays for team i % 2. */
export const teamOfSeat = i => i % 2;

/** Turn order: alternate teams; within a team go by seat; the smaller team cycles. */
export function turnOrder(n, rounds = 1) {
  const t = [[], []];
  for (let i = 0; i < n; i++) t[teamOfSeat(i)].push(i);
  const per = Math.max(t[0].length, t[1].length);
  const out = [];
  for (let r = 0; r < rounds; r++) {
    for (let k = 0; k < per; k++) {
      out.push(t[0][(r * per + k) % t[0].length]);
      out.push(t[1][(r * per + k) % t[1].length]);
    }
  }
  return out;
}

function shuffle(a, rnd = Math.random) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/**
 * Words this room has already put on a forehead, oldest first (room.seen). Call after
 * every change to room.game so a later game in the same room can avoid them.
 */
export const SEEN_CAP = 4000;
export function noteSeen(r) {
  const g = r.game;
  if (!g) return r;
  const seen = r.seen || [];
  const have = new Set(seen);
  const add = [];
  [...(g.turn?.words || []), ...(g.history[g.history.length - 1]?.words || [])].forEach(({ w }) => {
    if (!have.has(w)) { have.add(w); add.push(w); }
  });
  if (add.length) r.seen = [...seen, ...add].slice(-SEEN_CAP);
  return r;
}

/** How many words of a pool this room hasn't seen yet. */
export const freshCount = (pool, seen = []) => { const s = new Set(seen); return pool.filter(([w]) => !s.has(w)).length; };

export function newGame(players, rules, { rnd = Math.random, seen = [] } = {}) {
  if (players.length < MIN_PLAYERS) throw new Error(`至少 ${MIN_PLAYERS} 个人（每队 2 人）`);
  const pool = poolOf(rules);
  if (pool.length < 30) throw new Error('选的主题词太少了，多选几个主题');
  const seats = players.map(p => p.id);
  return {
    seats,
    teams: Object.fromEntries(seats.map((id, i) => [id, teamOfSeat(i)])),
    rules: { ...rules },
    order: turnOrder(seats.length, rules.rounds || 1),
    // words this room already played go last (oldest first), only if the fresh ones run out
    deck: (() => {
      const at = new Map(seen.map((w, i) => [w, i]));
      const fresh = pool.filter(([w]) => !at.has(w));
      const old = pool.filter(([w]) => at.has(w)).sort((a, b) => at.get(a[0]) - at.get(b[0]));
      return [...shuffle(fresh, rnd), ...old];
    })(),
    next: 0,
    turnNo: 0,
    step: 'ready',
    turn: null,
    history: [],
    score: [0, 0],
  };
}

export const currentSeat = g => g.order[g.turnNo];
export const currentId = g => g.seats[currentSeat(g)];
export const curWord = g => (g.step === 'play' ? g.turn.words.find(x => !x.r) : null);

function draw(g) {
  if (g.next >= g.deck.length) { g.deck = shuffle(g.deck); g.next = 0; } // ran out: reuse
  const [w, d, t] = g.deck[g.next++];
  g.turn.words.push({ w, d, t, r: null });
}

/** The guesser is ready (phone on forehead): 3-2-1, then the clock runs. */
export function ready(g, id, now = Date.now()) {
  if (g.step !== 'ready') throw new Error('现在不能开始');
  if (id !== currentId(g)) throw new Error('还没轮到你');
  const seat = currentSeat(g);
  const startAt = now + COUNTDOWN_MS;
  g.turn = { seat, team: teamOfSeat(seat), startAt, endAt: startAt + g.rules.time * 1000, words: [], skips: 0 };
  draw(g);
  g.step = 'play';
  return g;
}

/** Guesser tilts: 'ok' (down) or 'skip' (up). */
export function mark(g, id, r, now = Date.now()) {
  if (g.step !== 'play' || id !== currentId(g)) return g;
  if (now < g.turn.startAt || now > g.turn.endAt + 500) return g;
  const cur = curWord(g);
  if (!cur) return g;
  if (r === 'skip') g.turn.skips += 1;
  cur.r = r;
  cur.at = now;
  draw(g);
  return g;
}

/** Someone on the other team calls a foul on the word being described. */
export function foul(g, id, now = Date.now()) {
  if (g.step !== 'play') return g;
  if (g.teams[id] == null || g.teams[id] === g.turn.team) throw new Error('只有对方队能判犯规');
  if (now < g.turn.startAt) return g;
  const cur = curWord(g);
  if (!cur) return g;
  cur.r = 'foul';
  cur.by = id;
  cur.at = now;
  draw(g);
  return g;
}

/** Time's up (idempotent; anyone may call after endAt). */
export function finishTurn(g, now = Date.now()) {
  if (g.step !== 'play' || now < g.turn.endAt) return g;
  const t = g.turn;
  const last = t.words.find(x => !x.r);
  if (last) last.r = 'time';
  const ok = t.words.filter(x => x.r === 'ok').length;
  g.score[t.team] += ok;
  g.history.push({ ...t, ok });
  g.turn = null;
  g.turnNo += 1;
  g.step = g.turnNo >= g.order.length ? 'end' : 'ready';
  return g;
}

/** Turns each team played (teams can differ in size → compare per-turn average too). */
export function teamTurns(g) {
  const c = [0, 0];
  g.order.forEach(s => { c[teamOfSeat(s)] += 1; });
  return c;
}

/** Winner: 0 | 1 | null (tie). Uneven turn counts compare points per turn. */
export function winner(g) {
  const [a, b] = teamTurns(g);
  const x = a === b ? g.score[0] : g.score[0] / a;
  const y = a === b ? g.score[1] : g.score[1] / b;
  if (x === y) return null;
  return x > y ? 0 : 1;
}

/** Best guessers: [{ id, ok }] sorted. */
export function leaders(g) {
  const m = {};
  g.history.forEach(t => { const id = g.seats[t.seat]; m[id] = (m[id] || 0) + t.ok; });
  return Object.entries(m).map(([id, ok]) => ({ id, ok })).sort((a, b) => b.ok - a.ok);
}
