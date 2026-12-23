// Deck chips and the simulated balance of a setup.
import { ROLES, GODS, balanceFor } from './wolfRules';
import { cardTone } from './facts';

export function DeckLine({ deck }) {
  const counts = deck.reduce((a, c) => ({ ...a, [c]: (a[c] || 0) + 1 }), {});
  return <span className="flex flex-wrap gap-1">{Object.entries(counts).map(([id, c]) => <span key={id} className={`px-tag ${cardTone(id)}`}>{ROLES[id].zh}{c > 1 ? `×${c}` : ''}</span>)}</span>;
}

/** Good-camp win % for this deck from the pre-computed simulation table (null if not covered). */
export function balanceOf(n, cfg) {
  const b = balanceFor(n, cfg.rules);
  if (!b) return null;
  const mask = GODS.reduce((m, id, i) => (cfg.gods.includes(id) ? m | (1 << i) : m), 0);
  const isRec = cfg.wolves === b.wolves && mask === GODS.reduce((m, id, i) => (b.gods.includes(id) ? m | (1 << i) : m), 0);
  let good = isRec ? b.good : b.grid[`${cfg.wolves}:${mask}`];
  // the simulation only covers up to half the table as wolf cards; beyond that wolves steamroll
  if (good == null && cfg.wolves > Math.ceil(n / 2)) return { good: 5, approx: true, rec: false, level: 'extreme' };
  if (good == null) return null;
  const off = Math.abs(good - 50);
  return { good, days: isRec ? b.days : null, rec: isRec, level: off >= 25 ? 'extreme' : off >= 15 ? 'warn' : 'ok' };
}

export const verdictOf = bal => {
  const side = bal.good > 50 ? '好人' : '狼人';
  return bal.level === 'ok' ? '均衡' : bal.level === 'warn' ? `偏${side}` : `${side}几乎必胜`;
};

export function BalanceBar({ bal, wolves, total, onFix, fixTo }) {
  if (!bal) return <div className="ww-note" data-testid="balance">这个牌组没有平衡估算。</div>;
  const { good, level } = bal;
  return (
    <div data-testid="balance" data-level={level}>
      <div className="ww-note ww-row"><span>平衡 <span className={level === 'ok' ? 'c-gold' : good > 50 ? 'c-good' : 'c-evil'}>{verdictOf(bal)}</span></span><span className="ml-auto">{bal.approx ? '好人胜率不到 10%' : `好人胜率约 ${good}%`}{bal.days ? ` · 平均 ${bal.days} 天` : ''}</span></div>
      <div className="px-balance" aria-hidden><i style={{ width: `${good}%` }} /></div>
      {level !== 'ok' && (
        <div className="mt-3 flex flex-col gap-2" data-testid="balance-warning">
          <div className={level === 'extreme' ? 'c-evil' : 'c-gold'}>
            {bal.rec ? '这套规则在这个人数下很难配平，建议换一个板子。' : wolves && bal.approx ? `${total} 张牌里有 ${wolves} 张狼牌，太多了。` : `这个配置${level === 'extreme' ? '非常' : ''}偏${good > 50 ? '好人' : '狼人'}。`}
          </div>
          {onFix && !bal.rec && <button className="px-btn dark" onClick={onFix} data-testid="fix-deck">恢复推荐牌组{fixTo ? `（${fixTo} 张狼牌）` : ''}</button>}
        </div>
      )}
    </div>
  );
}
