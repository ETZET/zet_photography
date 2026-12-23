// Spoken guide for 双身份狼人 (see room/Narrator.jsx). Nights here are played
// silently on phones at the same time, so the voice calls the shared beats —
// 天黑 / 女巫 / 天亮 + who lost a life / speaking order / vote / 遗言 / result —
// all of which every phone already shows publicly.

import { livesAtDawn, livesAfter } from './facts';

/** "3号失去了一条命，还剩一条" / "3号失去最后一条命，出局" — losing a life is not the same as being out. */
const lifeLine = (who, n, left) => (left ? `${who}失去了一条命，还剩一条` : n > 1 ? `${who}失去了两条命，出局` : `${who}失去最后一条命，出局`);

function dawn(g, seat) {
  const n = g.lastNight?.night;
  if (!n || n !== g.day) return null;
  const lost = {};
  (g.lastNight.lost || []).forEach(l => { lost[l.id] = (lost[l.id] || 0) + 1; });
  const ids = Object.keys(lost);
  const news = ids.length ? `昨晚，${ids.map(id => lifeLine(seat(id), lost[id], livesAtDawn(g, id, n))).join('；')}。` : '昨晚是平安夜。';
  // with a 警长 election, 天亮了 was already said before it; now only the news
  const afterElection = n === 1 && g.elected;
  return { key: `dawn${n}`, say: afterElection ? ['现在公布昨晚的情况。', news] : ['天亮了，所有人请睁眼。', news] };
}

/** 警长竞选 result, said once when the election ends. */
function sheriffCue(g, seat) {
  const el = (g.log || []).find(l => l.type === 'sheriff');
  if (!el || el.day !== g.day) return null;
  return { key: `sheriff${el.day}`, say: el.to ? `${seat(el.to)}当选警长。` : '本局没有警长。' };
}

function voteResult(g, seat) {
  const v = [...(g.log || [])].reverse().find(l => l.type === 'vote' && l.day === g.day);
  if (!v) return null;
  const love = (v.love || []).map(id => `${seat(id)}殉情出局。`).join('');
  const say = v.out ? `投票结束，${lifeLine(seat(v.out), 1, livesAfter(g, v.out, 'vote', v.day))}。${love}` : v.tie ? '平票，没有人失去生命。' : '没有人被投出去。';
  return { key: `vr${g.day}${v.pk ? 'pk' : ''}${v.tie && !v.pk ? 't' : ''}`, say };
}

/** 猎人 shots so far today (who fired stays secret unless cards are shown). */
const shotCues = (g, seat) => (g.log || []).map((l, i) => [l, i]).filter(([l]) => l.type === 'shot' && l.to && l.day === g.day)
  .map(([l, i]) => ({ key: `sh${i}`, say: `有人开枪，${lifeLine(seat(l.to), 1, livesAfter(g, l.to, 'shot', l.day))}。${(l.love || []).map(id => `${seat(id)}殉情出局。`).join('')}` }));

export function narrate(g, { seat }) {
  const cues = [];
  switch (g.step) {
    case 'night': {
      const say = [`第 ${g.night} 夜，天黑请闭眼。`];
      if (g.night === 1 && g.rules?.cupid === 'yes') say.push('丘比特请先连两名情侣。');
      say.push('请大家低头看手机，按提示行动。');
      cues.push({ key: `n${g.night}`, say });
      break;
    }
    case 'witch':
      cues.push({ key: `n${g.night}`, say: `第 ${g.night} 夜，天黑请闭眼。` });
      cues.push({ key: `w${g.night}`, say: '女巫请睁眼，决定今晚是否用药。' });
      break;
    case 'confirm': {
      const sc = sheriffCue(g, seat);
      if (sc && g.confirm?.then === 'day') cues.push(sc);
      if (g.confirm?.then === 'day') { const d = dawn(g, seat); if (d) cues.push(d); }
      else { const v = voteResult(g, seat); if (v) cues.push(v); }
      cues.push({ key: `cf${g.day}${g.confirm?.then}`, say: '请失去生命的玩家在手机上确认。' });
      cues.push(...shotCues(g, seat));
      const bp = [...(g.log || [])].reverse().find(l => l.type === 'badge' && l.day === g.day);
      if (bp) cues.push({ key: `bp${g.day}${bp.from}`, say: bp.to ? `警长把警徽交给了${seat(bp.to)}。` : '警长撕掉了警徽。' });
      break;
    }
    case 'elect': {
      const e = g.elect;
      if (!e) break;
      cues.push({ key: `de${g.day}`, say: '天亮了，所有人请睁眼。' });
      if (e.phase === 'sign') cues.push({ key: `es${g.day}`, say: '现在竞选警长。想上警的玩家，请在手机上选择上警。' });
      if (e.pk) cues.push({ key: `epk${g.day}`, say: '警长竞选平票，请平票的玩家再发言一次。' });
      if (e.phase === 'speak') {
        const id = e.order[e.at];
        if (id) cues.push({ key: `esp${g.day}${e.pk ? 'pk' : ''}-${e.order.join('')}-${e.at}`, say: `请${seat(id)}竞选发言。` });
      }
      if (e.phase === 'vote') cues.push({ key: `ev${g.day}${e.pk ? 'pk' : ''}`, say: '警上发言结束，请警下的玩家投票选警长。' });
      break;
    }
    case 'day': {
      const sp = g.speak;
      if (!sp) break;
      const sc = sheriffCue(g, seat);
      if (sc && !sp.pk) cues.unshift(sc);
      if (!sp.pk) { const d = dawn(g, seat); if (d) cues.push(d); cues.push(...shotCues(g, seat)); }
      else { const v = voteResult(g, seat); if (v) cues.push({ ...v, key: `${v.key}-pk` }); cues.push({ key: `pk${g.day}`, say: '平票，请 PK 台上的玩家再发言一次。' }); }
      if (sp.pick && !sp.order[sp.at]) cues.push({ key: `pick${g.day}`, say: `请警长${seat(sp.sheriff)}选择从哪边开始发言。` });
      const id = sp.order[sp.at];
      if (id) {
        const lw = (sp.lastWords || []).includes(id);
        cues.push({ key: `s${g.day}${sp.pk ? 'pk' : ''}-${sp.at}`, say: lw ? `请${seat(id)}发表遗言。` : `请${seat(id)}发言。` });
      }
      break;
    }
    case 'vote':
      cues.push({ key: `v${g.day}${g.pk ? 'pk' : ''}`, say: g.pk ? '请对 PK 台上的玩家重新投票。' : '发言结束，请大家投票。' });
      break;
    case 'dusk': {
      const v = voteResult(g, seat);
      if (v) cues.push(v);
      cues.push(...shotCues(g, seat));
      const id = g.dusk?.order[g.dusk.at];
      if (id) cues.push({ key: `l${g.day}-${g.dusk.at}`, say: `请${seat(id)}发表遗言。` });
      else cues.push({ key: `dk${g.day}`, say: '请房主宣布天黑。' });
      break;
    }
    case 'end': {
      const who = { good: '好人阵营', wolf: '狼人阵营', love: '丘比特阵营' }[g.winner] || '';
      // the loss that ended the game first, then the result
      const voted = voteResult(g, seat);
      const news = voted || dawn(g, seat);
      if (news) cues.push(news);
      cues.push(...shotCues(g, seat));
      cues.push({ key: 'end', say: `游戏结束，${who}获胜。${g.reason || ''}` });
      break;
    }
    default:
  }
  return cues;
}
