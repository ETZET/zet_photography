// What a card does for its holder under this game's house rules, in a few words.
// Used wherever a player has to compare "now" with "after losing a life".
import { ROLES, isWolfCamp, isJgl, thirdParty } from './wolfRules';

const NIGHT = { wolf: '睁眼刀人', seer: '查验一个人', witch: '用解药或毒药', guard: '守护一个人' };

/** hand: the two cards in order; i: which one is in use; first: the first night isn't over yet. → { night, seer, lost } */
export function factsOf(rules, hand, i, first = false) {
  const r = rules || {};
  const card = hand[i];
  const wolfLeft = hand.slice(i).includes('wolf');
  const jgl = hand.every(c => c === 'wolf');
  let night = NIGHT[card] || '不睁眼';
  // 隐狼: a wolf card that isn't in use yet wakes too
  if (r.wake === 'all' && wolfLeft && card !== 'wolf') night = NIGHT[card] ? `${NIGHT[card]}，还能刀人` : '睁眼刀人';
  if (first && card === 'cupid') night = '第一晚连情侣'; // from either position
  const camp = hand.includes('wolf');
  const seenWolf = r.seer === 'campJgl' ? camp && !jgl : r.seer === 'camp' ? camp : card === 'wolf';
  return { night, seer: seenWolf ? '显示狼人' : '显示好人', lost: card === 'hunter' ? '可以开枪' : '没有技能' };
}
export const FACT_ROWS = [['night', '夜里'], ['seer', '被验'], ['lost', '失去时']];

/** Which side I'm on right now, as the player themself knows it. */
export function campOf(g, id) {
  if (thirdParty(g).includes(id)) return { key: 'love', zh: '丘比特阵营' };
  if (isJgl(g, id)) return { key: 'wolf', zh: '狼人阵营', extra: '金刚狼' };
  return isWolfCamp(g, id) ? { key: 'wolf', zh: '狼人阵营' } : { key: 'good', zh: '好人阵营' };
}

/** Did `id` win? */
export function didWin(g, id) {
  const tp = thirdParty(g).includes(id);
  if (g.winner === 'love') return tp;
  return !tp && (g.winner === 'wolf') === isWolfCamp(g, id);
}

export const cardTone = c => (ROLES[c].team === 'wolf' ? 'evil' : c === 'cupid' ? 'pink' : ROLES[c].god ? 'gold' : 'good');

/** Lives `id` had left right after an event, whatever happened to them since. */
export const livesAtDawn = (g, id, night) => 2 - g.graveyard.filter(x => x.id === id && (x.night ? x.night <= night : x.day < night)).length;
export function livesAfter(g, id, cause, day) {
  const mine = g.graveyard.filter(x => x.id === id);
  const k = mine.map(x => x.cause === cause && x.day === day).lastIndexOf(true);
  return k < 0 ? 2 - g.dead[id] : 1 - k;
}
/** Is this card in the game at all? (The deck is public.) */
export const inDeck = (g, card) => g.seats.some(id => g.hands[id].cards.includes(card));

/** Public news to show in the middle of every phone, in the order it happened. → indexes into g.log */
export function newsNow(g) {
  if (['arrange', 'night', 'witch', 'vote'].includes(g.step)) return [];
  const e = g.elect;
  if (g.step === 'elect' && e.phase !== 'speak') return [];
  const today = g.log.map((l, i) => [l, i]).filter(([l]) => (l.type === 'night' ? l.night : l.day) === g.day);
  // once a vote is counted, the morning's news is old
  const from = today.map(([l]) => l.type).lastIndexOf('vote');
  return today.slice(Math.max(0, from)).filter(([l]) => l.type !== 'shot' || l.to).map(([, i]) => i);
}
