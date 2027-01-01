// 合盤：列出兩張盤之間算得出來的關係，分四個面向，不給一個「契合度」總分。
import { SE, ELEMENTS, STEM_HE, STEM_CHONG, tenGod, branchRel, generates, controls, ANIMAL } from './core.js';
import { TG, STAR } from './text.js'; import { majors } from './ziwei.js';
const SEE = { 比肩:'像同伴，平起平坐',劫財:'既親近也會較勁',食神:'相處放鬆，願意表現自己',傷官:'會被激發，也容易想反駁',偏財:'覺得有趣、想靠近',正財:'想照顧、也想管細節',七殺:'有吸引力，也有壓力',正官:'會尊重對方，在意對方的標準',偏印:'覺得對方特別，帶來不同視角',正印:'覺得被照顧、可以依靠' };
export function match(a, b, za, zb) {
  const A = a.input.name || '你', B = b.input.name || '對方', asp = { draw: [], live: [], help: [], rub: [] }, add = (k, p, t, n) => asp[k].push({ p, t, n });
  const ga = tenGod(a.dm, b.dm), gb = tenGod(b.dm, a.dm);
  if (STEM_HE[a.dm + b.dm]) add('draw', 9, `日主${a.dm}${b.dm}相合`, '天干五合裡的一對，容易互相吸引，也容易為對方調整自己');
  else if (STEM_CHONG[a.dm + b.dm]) add('rub', -5, `日主${a.dm}${b.dm}相沖`, '做決定的直覺不同，先講理由再講結論');
  else if (generates(SE[a.dm], SE[b.dm])) add('help', 5, `日主${a.dm}生${b.dm}`, `${A}比較常是付出的一方，記得也開口要`);
  else if (generates(SE[b.dm], SE[a.dm])) add('help', 5, `日主${b.dm}生${a.dm}`, `${B}比較常是付出的一方，記得說謝謝`);
  else if (SE[a.dm] === SE[b.dm]) add('live', 4, `日主同屬${SE[a.dm]}`, '懂彼此在想什麼，也會在同一件事上卡住');
  else add('draw', 2, `日主${a.dm}${b.dm}相剋`, controls(SE[a.dm], SE[b.dm]) ? `${A}傾向主導，留一些事讓${B}決定` : `${B}傾向主導，留一些事讓${A}決定`);
  const pos = [['day', '日支（親密相處）', 1], ['month', '月支（生活習慣與工作）', .7], ['year', '年支（家族與成長背景）', .5]];
  for (const [r, zh, k] of pos) { const x = a.pillars[r], y = b.pillars[r]; if (!x || !y) continue;
    const qs = branchRel(x.branch, y.branch), ch = qs.some((q) => q.k === 'chong');
    for (const q of qs) { if (ch && q.k === 'xing') continue; const t = `${zh}${x.branch}${y.branch}${q.t}`;
      if (q.k === 'he') add('live', 8 * k, t, '作息和步調容易對上'); else if (q.k === 'banhe' || q.k === 'gong') add('live', 5 * k, t, '目標一致時特別合拍');
      else if (q.k === 'chong') add('rub', -8 * k, t, r === 'day' ? '同住時最需要各自的空間和時間' : '價值順序不同，大事先約好怎麼決定'); else if (q.k === 'xing') add('rub', -5 * k, t, '同一件小事會反覆吵，找出那件事寫下規則'); else if (q.k === 'hai') add('rub', -4 * k, t, '不滿常沒說出口，定期問一次就好'); else if (q.k === 'same') add('live', 2 * k, t, '背景相似，也容易一起鑽牛角尖'); } }
  for (const [x, y, n, m] of [[a, b, A, B], [b, a, B, A]]) { const need = x.fav.good.slice(0, 2), got = need.reduce((s, e) => s + y.strength.pct[e], 0);
    if (got >= 48) add('help', 7, `${m}的${need.join('、')}占 ${got}%`, `正好是${n}命局所需，${n}在${m}身邊比較補得到力氣`); else if (got <= 22) add('help', -3, `${m}的${need.join('、')}只占 ${got}%`, `${n}需要的力氣要從別處補，不能全靠${m}`); }
  add('live', 0, `${A}看${B}是${ga}`, SEE[ga]); add('live', 0, `${B}看${A}是${gb}`, SEE[gb]);
  if (za && zb) for (const [x, y, n, m] of [[za, zb, A, B], [zb, za, B, A]]) { const sp = majors(x, '夫妻宮'), me = majors(y, '命宮'), hit = sp.stars.find((s) => me.stars.some((t) => t.n === s.n));
    if (hit) add('draw', 7, `${n}夫妻宮與${m}命宮同見${hit.n}`, `${m}「${STAR[hit.n][0]}」的樣子，正是${n}容易投入的類型`);
    else add('draw', 0, `${n}夫妻宮：${sp.stars.map((s) => s.n).join('、') || '無主星'}；${m}命宮：${me.stars.map((s) => s.n).join('、') || '無主星'}`, sp.stars[0] ? `${n}在關係裡看重「${STAR[sp.stars[0].n][1]}」` : '');
    const ji = x.raw.palaces.flatMap((p) => [...p.majorStars, ...p.minorStars]).find((s) => s.mutagen === '忌'); const at = ji && y.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.n === ji.name)); if (at && ['命宮', '夫妻宮', '福德宮'].includes(at.name)) add('rub', -4, `${n}生年${ji.name}化忌，落在${m}的${at.name}`, `${n}放不下的事，${m}會最先感覺到`); }
  const sum = Object.fromEntries(Object.entries(asp).map(([k, v]) => [k, v.reduce((s, x) => s + x.p, 0)]));
  return { A, B, asp, lv: { draw: lv(sum.draw, 8, 3), live: lv(sum.live, 7, 2), help: lv(sum.help, 9, 3), rub: sum.rub <= -10 ? '偏多' : sum.rub <= -4 ? '有一些' : '不多' }, sum };
}
const lv = (v, h, m) => v >= h ? '明顯' : v >= m ? '有一些' : '要自己經營';
export const ASP = { draw: '吸引', live: '相處', help: '互補', rub: '摩擦' };
