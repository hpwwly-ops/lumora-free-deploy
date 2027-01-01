// 沒有連上模型時的離線解讀：只用算出來的依據組句，換問法會換依據。
import { DOMAIN, TG } from './text.js';
import { level } from './score.js';
const LEAN = { 1: '偏順', 0: '不明顯', '-1': '偏緩' };
export function offline(q, dom, shape, ev) {
  const g = (s) => ev.filter((e) => e.sys === s), b = g('八字')[0], z = g('紫微')[0], t = g('時運'), best = t.find((x) => x.id.endsWith('best')), other = t.find((x) => !/best|low/.test(x.id)), low = t.find((x) => x.id.endsWith('low'));
  const P = [], D = DOMAIN[dom][0];
  if (shape === 'when') P.push(best ? `先看時間。${best.t}。${best.n ? `原因是${best.n}。` : ''}` : '', low ? `${low.t}，那段時間適合收尾和檢查。` : '', b ? `本命這邊，${b.t}：${b.n}。` : '');
  else if (shape === 'choose') P.push(other ? `先看現在的條件：${other.t}。${other.n}。` : '', z ? `你在這件事上的習慣是，${z.t}。${z.n}。` : b ? `${b.t}：${b.n}。` : '', `兩個選項都先問同一題：它讓你比較靠近還是遠離自己${D}上最想保住的那一項？寫下來再選。`);
  else if (shape === 'why') P.push(b ? `根源比較像在本命：${b.t}。${b.n}。` : '', z ? `紫微也看得到，${z.t}。${z.n}。` : '', other ? `現在會特別明顯，是因為${other.t}，${other.n}。` : '');
  else P.push(b ? `${b.t}。${b.n}。` : '', z ? `${z.t}。${z.n}。` : '', other ? `放到現在來看，${other.t}，${other.n}。` : '', best && shape === 'how' ? `要動手，${best.t}。` : '');
  return P.filter(Boolean).join('\n\n').replace(/。+/g, '。').replace(/；。/g, '。');
}
export const offlineCouncil = (cc, dom) => ({ total: cc.verdict === '分歧' ? `幾套看法不同，${DOMAIN[dom][0]}這件事現在還有變數，先做可以回頭的那一步。` : `${cc.rows.length} 套看下來${cc.verdict}。${cc.pos > cc.neg ? '可以往前走，把條件談清楚。' : cc.neg ? '先把腳步放慢，補上缺的條件。' : '結果多半看你怎麼做，不是看時機。'}`,
  views: cc.rows.map((r) => ({ sys: r.sys, text: `${r.fact}，看起來${LEAN[r.lean]}。` })), same: cc.pos && cc.neg ? '' : cc.verdict, diff: cc.pos && cc.neg ? cc.rows.filter((r) => r.lean).map((r) => `${r.sys}${LEAN[r.lean]}`).join('，') : '', risk: '', when: '', step: '' });
export function dayLine(t) {
  const d = ['work', 'money', 'love', 'self'].sort((a, b) => t.s[b].v - t.s[a].v), hi = d[0], lo = d[3], g = TG[t.god], h = TG[t.bgod];
  const head = t.s.all >= 56 ? { 比肩:'今天有人同行，事情別自己扛',劫財:'今天敢拚，先把上限講好',食神:'今天適合把作品拿出來',傷官:'今天點子多，挑一個講清楚',偏財:'今天門會多開幾扇',正財:'今天做多少，收多少',七殺:'今天有壓力，也有速度',正官:'今天適合把事情談定',偏印:'今天適合想通一件事',正印:'今天有人願意教你' }[t.god]
    : t.s.all >= 46 ? { 比肩:'今天各走各的，也要對一下方向',劫財:'今天顧好錢和時間的邊界',食神:'今天慢一點，把手上的做完',傷官:'今天先寫下來，晚點再說',偏財:'今天機會多，只挑一個',正財:'今天照表操課就好',七殺:'今天先處理最急的那一件',正官:'今天照規矩走最省力',偏印:'今天想得多，先定個期限',正印:'今天適合補課，不急著交卷' }[t.god]
    : { 比肩:'今天不用跟別人比步調',劫財:'今天別急著答應，也別急著付錢',食神:'今天留一段空白給自己',傷官:'今天少說一句，省一件事',偏財:'今天看看就好，不必馬上跟',正財:'今天先守住手上的',七殺:'今天把事情切小，一次一塊',正官:'今天標準別拉太高',偏印:'今天先睡飽，明天再決定',正印:'今天可以開口請人幫忙' }[t.god];
  return { head, hi, lo, do: g[3], dont: h[2], hiL: level(t.s[hi].v), loL: level(t.s[lo].v) };
}
