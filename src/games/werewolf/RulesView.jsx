// 本局规则: this game's rules in plain words, plus the recommended deck for every head count.
import { useMemo, useState } from 'react';
import { Card, Arrow, Panel } from './parts';
import { DeckLine, balanceOf } from './deck';
import { CUPID_BLURB, DEFAULT_RULES, RECOMMENDED, buildDeck, changedRules, effectiveConfig, jglBlurb, jglDealChance, jglPossible } from './wolfRules';

const Rule = ({ t, tone = 'c-gold', children }) => <section><div className={tone}>{t}</div><p>{children}</p></section>;

export function RulesView({ n, cfg, rules = DEFAULT_RULES }) {
  const [tab, setTab] = useState('rules');
  const jglPct = useMemo(() => {
    const p = rules.doubleWolf === 'maybe' && cfg && n ? jglDealChance(n, cfg) : null;
    return p == null ? null : Math.round(p * 100);
  }, [n, cfg?.wolves, cfg?.gods?.join(), JSON.stringify(rules)]); // eslint-disable-line react-hooks/exhaustive-deps
  const camp = rules.seer === 'camp' || rules.seer === 'campJgl';
  const changed = changedRules(rules);
  return (
    <>
      <div className="ww-half">
        <button className={`px-btn ${tab === 'rules' ? 'gold' : 'dark'}`} onClick={() => setTab('rules')} aria-pressed={tab === 'rules'}>规则</button>
        <button className={`px-btn ${tab === 'decks' ? 'gold' : 'dark'}`} onClick={() => setTab('decks')} aria-pressed={tab === 'decks'} data-testid="tab-decks">几个人怎么配</button>
      </div>
      {tab === 'decks' ? <Decks n={n} rules={rules} /> : (
        <div className="flex flex-col gap-4" data-testid="rule-card">
          <Panel><div className="ww-row"><Card role="wolf" w={60} state="dead" /><Arrow s={21} c="#f5c542" /><Card role="hunter" w={60} /><span>两张牌就是两条命。第一张没了，第二张才生效。</span></div></Panel>
          {changed.length > 0 && <Panel className="tight" data-testid="house-rules"><div className="c-gold">这局改了的规则</div><div className="flex flex-wrap gap-2">{changed.map(r => <span key={r.key} className="px-tag gold">{r.zh}：{r.val}</span>)}</div></Panel>}
          <Rule t="排牌">{rules.order === 'random' ? '牌的先后随机，不能换。' : '发牌后自己决定哪张先用。'}</Rule>
          <Rule t="阵营" tone="c-evil">拿到过狼牌就是狼人阵营，狼牌没了也不变。</Rule>
          <Rule t="夜里">{rules.wake === 'all' ? '拿着狼牌的人晚上都睁眼刀人，狼牌排在后面也一样。' : '狼牌正在用的人，晚上才睁眼刀人。'}预言家验到的是{camp ? '阵营' : '对方正在用的那张牌'}{rules.seer === 'campJgl' ? '，但金刚狼验出来是好人' : ''}。</Rule>
          <Rule t="掉命">{rules.reveal === 'show' ? '掉一条命时亮出那张牌。' : '只公布谁掉了一条命，不公布是哪张牌。'}{rules.mute === 'yes' ? '夜里掉第一条命的人，当天不能投票。' : ''}</Rule>
          <Rule t="好人赢" tone="c-good">场上所有狼牌都没了{rules.peace === 'three' ? '，或连续三个平安夜' : ''}。</Rule>
          <Rule t="狼人赢" tone="c-evil">{({
            city: '好人阵营全部出局。',
            baby: `金宝宝（两张都是村民的人，${rules.babyMeet === 'no' ? '开局不互认' : '开局互相认识'}）全部出局，或好人的神牌全没了。`,
            babyOnly: `金宝宝（两张都是村民的人，每局 1–3 个，${rules.babyMeet === 'no' ? '开局不互认' : '开局互相认识'}）全部出局。神、民全没了都不算。`,
          })[rules.win] || '好人的村民牌全没了，或神牌全没了。'}</Rule>
          {jglPossible(rules) && <Rule t="金刚狼" tone="c-evil">{({ maybe: `可能有人拿到两张狼牌${jglPct != null ? `（${n} 人 ${cfg.wolves} 张狼牌，大约 ${jglPct}% 的局会有）` : ''}，大家不知道这局有没有。`, force: '保证有一人拿两张狼牌。' })[rules.doubleWolf]}{jglBlurb(rules).replace(/^金刚狼：/, '')}</Rule>}
          {rules.cupid === 'yes' && <Rule t="丘比特模式" tone="c-pink">{CUPID_BLURB}</Rule>}
          {rules.sheriff === 'yes' && <Rule t="警长">第一天天亮、公布死讯之前先竞选警长，昨晚被刀的人也能参加。竞选的人发言，可以中途退出；没竞选的人投票，平票再投一次。警长的票算 1.5 票，每天选从哪边开始发言，自己最后说；出局时把警徽交给别人或撕掉。</Rule>}
          <p className="ww-note">
            {rules.sheriff === 'yes' ? '' : '没有警长，发言顺序由手机决定。'}{rules.pk === 'yes' ? '平票的人再说一轮，再投一次。' : '平票没人掉命。'}女巫{({ never: '不能救自己', first: '只有第一晚能救自己', always: '可以救自己' })[rules.selfSave]}，一晚只能用一瓶药。
            守卫不能连着守同一个人；守卫和女巫救同一个人，他{rules.guardSave === 'dies' ? '还是会掉命' : '不会掉命'}。
          </p>
        </div>
      )}
    </>
  );
}

function Decks({ n, rules }) {
  return (
    <div className="flex flex-col gap-3" data-testid="deck-table">
      <div className="ww-note">这套规则下每个人数的推荐牌组。胜率是电脑模拟的，只作参考。</div>
      {Object.keys(RECOMMENDED).map(k => {
        const c = effectiveConfig(Number(k), { auto: true, rules });
        const b = balanceOf(Number(k), c);
        const d = buildDeck(Number(k), c);
        return (
          <div key={k} className={`ww-opt ${Number(k) === n ? 'on' : ''}`}>
            <span className="ww-row"><span>{k} 人</span>{Number(k) === n && <span className="fs-12 c-gold">现在</span>}<span className="ww-note ml-auto">{b ? `好人胜率 ${b.good}%` : ''}</span></span>
            {d.cards ? <DeckLine deck={d.cards} /> : <span className="fs-12 c-evil">{d.error}</span>}
          </div>
        );
      })}
    </div>
  );
}
