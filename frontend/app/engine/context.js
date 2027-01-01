// 把「問題」對到命盤裡該看的位置，湊出可核對的依據；模型只負責把依據說成人話。
import { GROUP, ELEMENTS, SE, tenGod } from './core.js';
import { luckAt, yearPillar, monthsOf, ROLE_ZH } from './bazi.js';
import { score, yearLayers, monthLayers, level } from './score.js';
import { majors, flow, starText } from './ziwei.js';
import { DM, TG, STAR, PALACE, HUA, DOMAIN } from './text.js';
import { meihua } from './liuyao.js';
import { BRANCHES } from './core.js';

const KEY = [
  ['love', /感情|戀|愛|婚|伴侶|老公|老婆|先生|太太|男友|女友|對象|曖昧|分手|復合|桃花|另一半|家人|爸|媽|小孩|孩子|朋友|人際|love|marri|partner/i],
  ['money', /錢|財|薪|收入|投資|股|債|貸|買房|房子|預算|生意|獎金|money|salary|invest/i],
  ['self', /身體|健康|睡|累|壓力|心情|情緒|焦慮|休息|自己|迷惘|意義|快樂|health|stress|tired/i],
  ['work', /工作|換|職|公司|老闆|主管|同事|升|創業|事業|學業|考|讀書|申請|專案|面試|offer|career|job|study/i],
];
export function domainOf(q, prev) {
  const n = KEY.map(([d, r]) => [d, (q.match(new RegExp(r.source, 'gi')) || []).length]).sort((a, b) => b[1] - a[1]);
  return n[0][1] ? n[0][0] : prev || 'self';
}
export const shapeOf = (q) => /什麼時候|何時|哪個月|幾月|哪年|多久|when/i.test(q) ? 'when' : /該不該|要不要|還是|選|適合嗎|可以嗎|能不能|should/i.test(q) ? 'choose' : /為什麼|怎麼會|why/i.test(q) ? 'why' : /怎麼|如何|how/i.test(q) ? 'how' : 'open';
const PAL = { work: ['官祿宮', '父母宮', '遷移宮', '命宮'], money: ['財帛宮', '田宅宮', '兄弟宮', '福德宮'], love: ['夫妻宮', '福德宮', '交友宮', '子女宮'], self: ['福德宮', '命宮', '疾厄宮', '遷移宮'] };
const GRP = { work: ['官殺', '印星', '食傷'], money: ['財星', '食傷', '比劫'], love: null, self: ['印星', '食傷', '比劫'] };

export function pool(c, z, dom, w) {
  const out = [], add = (sys, id, t, n) => out.push({ sys, id: sys + ':' + id, t, n });
  const s = c.strength, all = ['year', 'month', 'day', 'hour'].filter((r) => c.pillars[r]);
  const gods = all.flatMap((r) => [...(r === 'day' ? [] : [{ g: c.pillars[r].god, at: ROLE_ZH[r][0] + '干' + c.pillars[r].stem, top: true }]), ...c.pillars[r].hidden.map((h, i) => ({ g: h.god, at: ROLE_ZH[r][0] + '支藏' + h.s, top: false, main: !i }))]);
  add('八字', 'dm', `日主${c.dm}（${DM[c.dm][0]}）`, `${DM[c.dm][1]}盲點：${DM[c.dm][2]}`);
  add('八字', 'str', `身${s.label}，同黨占 ${s.support}%${s.ju ? `，${s.ju}成形` : ''}`, `${c.fav.why}；初步取${c.fav.good.join('、')}${c.fav.climate ? '，' + c.fav.climate : ''}`);
  add('八字', 'pat', c.pattern.name, c.pattern.why + (c.pattern.god ? `${c.pattern.god}代表${TG[c.pattern.god][0]}` : ''));
  const grp = GRP[dom] || [c.input.sex === '女' ? '官殺' : '財星', '食傷', '比劫'];
  for (const g of grp) { const hit = gods.filter((x) => GROUP[x.g] === g); const first = hit[0];
    if (!hit.length) add('八字', g, `四柱不見${g}`, `${g === '財星' ? '資源' : g === '官殺' ? '外在要求' : g === '印星' ? '支援與學習' : g === '食傷' ? '表達與產出' : '同伴'}這一塊要靠大運流年或後天安排補上`);
    else add('八字', g, `${g}：${hit.slice(0, 2).map((x) => `${x.g}在${x.at}`).join('、')}`, `${TG[first.g][0]}：${hit.some((x) => x.top) ? TG[first.g][1] : '藏而不透，要自己主動拿出來用'}；容易卡在「${TG[first.g][2]}」`); }
  if (dom === 'love' || dom === 'self') { const d = c.pillars.day; add('八字', 'day', `日支${d.branch}，坐${d.hidden[0].god}`, `親近的人面前，你比較像「${TG[d.hidden[0].god][0]}」的狀態`); }
  for (const r of c.relations.slice(0, 3)) add('八字', 'rel' + r.t, r.t, { chong: '這兩個位置代表的事容易互相拉扯', he: '這兩個位置代表的事容易綁在一起', banhe: '力量往同一邊靠', gong: '暗中相助', xing: '這裡容易反覆為同一件事耗神', hai: '不滿常沒說出口', same: '同一種模式重複出現' }[r.k]);
  for (const x of c.stars.filter((x) => (dom === 'love' ? ['桃花', '天乙貴人'] : dom === 'work' ? ['驛馬', '文昌', '天乙貴人', '羊刃'] : ['華蓋', '祿神', '天乙貴人']).includes(x.n)).slice(0, 2)) add('八字', 'st' + x.n, `${x.at}帶${x.n}`, { 桃花: '人緣是資源，也要分清界線', 天乙貴人: '開口就有人幫，別悶著', 驛馬: '移動、外派、換環境有助力', 文昌: '寫得清楚就有機會', 羊刃: '衝勁強，先定好停損點', 華蓋: '需要獨處才補得回來', 祿神: '靠自己的本事站得住' }[x.n]);
  if (z) {
    for (const n of PAL[dom]) { const m = majors(z, n), st = m.stars.map(starText).join('、') || '無主星', k = m.stars[0]; add('紫微', n, `${n}${m.borrowed ? '無主星，借對宮' : ''}：${st}`, k ? `${PALACE[n]}：${STAR[k.n][0]}，強在${STAR[k.n][1]}，留意${STAR[k.n][2]}` : PALACE[n]); }
    for (const h of ['祿', '忌']) { const p = z.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.m === h)), st = p && [...p.major, ...p.minor].find((s) => s.m === h); if (p) add('紫微', '生年' + h, `生年${st.n}化${h}在${p.name}`, `一輩子的${HUA[h]}在「${PALACE[p.name]}」`); }
    const f = flow(z, w); if (f.decadal) add('時運', 'zdec', `紫微大限走到${f.decadal.palace}`, `這十年的主題是${PALACE[f.decadal.palace]}`);
    if (f.yearly) { add('時運', 'zyr', `${w.y} 農曆流年命宮在本命${f.yearly.palace}`, `今年注意力會放在${PALACE[f.yearly.palace]}`); const j = f.yearly.hua.find((h) => h.m === '忌'), l = f.yearly.hua.find((h) => h.m === '祿'); if (j?.at) add('時運', 'zyj', `流年${j.star}化忌入${j.at}`, `今年${PALACE[j.at]}這塊要多留餘地`); if (l?.at) add('時運', 'zyl', `流年${l.star}化祿入${l.at}`, `今年${PALACE[l.at]}這塊比較流動`); }
  }
  const by = baziYear(w), yp = yearPillar(by), ys = score(c, yearLayers(c, by))[dom], lk = luckAt(c, w.y, w.m);
  if (lk) add('時運', 'luck', `大運${lk.gz}（${lk.from} 至 ${lk.to}），${lk.god}`, `${TG[lk.god][1]}；也要防${TG[lk.god][2]}`);
  add('時運', 'yr' + by, `${by} ${yp}年，${tenGod(c.dm, yp[0])}，${DOMAIN[dom][0]}面${level(ys.v)}`, agree(ys).slice(0, 2).map((x) => x.t).join('；'));
  const ms = nextMonths(c, w, 12).map((m) => ({ ...m, s: score(c, monthLayers(c, m.by, m))[dom] })), hi = [...ms].sort((a, b) => b.s.v - a.s.v), ml = (m) => `${m.y} 年 ${m.from.m}/${m.from.d} 到 ${m.to.m}/${m.to.d}`;
  add('時運', 'best', `接下來一年${DOMAIN[dom][0]}面較順：${hi.slice(0, 2).sort((a, b) => a.y - b.y || a.m - b.m).map((m) => `${ml(m)}（${m.gz}月）`).join('、')}`, hi[0].s.why.filter((x) => x.p > 0 && x.key !== 'base').slice(0, 2).map((x) => x.t).join('；'));
  const lo = hi[hi.length - 1]; add('時運', 'low', `較需要放慢：${ml(lo)}（${lo.gz}月）`, lo.s.why.filter((x) => x.p < 0 && x.key !== 'base').slice(0, 2).map((x) => x.t).join('；'));
  return out;
}
/** 先列跟結論同方向的理由 */
const agree = (o) => { const k = o.why.filter((x) => x.key !== 'base'), up = o.v >= 50; return [...k.filter((x) => (x.p > 0) === up), ...k.filter((x) => (x.p > 0) !== up)]; };
export const baziYear = (w) => (w.m < 2 || (w.m === 2 && w.d < 4)) ? w.y - 1 : w.y;
export function nextMonths(c, w, n) { const by = baziYear(w), t = Date.UTC(w.y, w.m - 1, w.d); return [by, by + 1].flatMap((y) => monthsOf(y).map((m) => ({ ...m, by: y }))).filter((m) => Date.UTC(m.to.y, m.to.m - 1, m.to.d) > t).slice(0, n); }
/** 沒用過的依據優先，三種來源輪流取，避免每次都講同一件事 */
export function pick(list, used, shape, n = 7) {
  const order = shape === 'when' ? ['時運', '時運', '八字', '紫微'] : shape === 'why' ? ['八字', '紫微', '八字', '時運'] : ['八字', '紫微', '時運'];
  const q = {}; for (const s of ['八字', '紫微', '時運']) q[s] = list.filter((x) => x.sys === s).map((x, i) => [x, (used[x.id] || 0) * 100 + i]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const out = []; for (let i = 0; out.length < n && i < 40; i++) { const x = q[order[i % order.length]].shift(); if (x) out.push(x); }
  if (shape === 'when') for (const id of ['時運:best', '時運:low']) { const x = list.find((y) => y.id === id); if (x && !out.includes(x)) out.unshift(x); }
  return out;
}
/** 紫微某一面向目前的順逆：宮內星曜加上流年四化 */
export function zwLean(z, dom, w) {
  const name = PAL[dom][0], m = majors(z, name), p = m.p, why = []; let v = 0; const add = (x, t) => { v += x; why.push({ p: x, t }); };
  for (const s of m.stars) { if ('廟旺'.includes(s.b) && s.b) add(1, `${s.n}${s.b}`); if (s.b === '陷') add(-1, `${s.n}落陷`); if (s.m) add({ 祿: 2, 權: 1, 科: 1, 忌: -2 }[s.m], `${s.n}化${s.m}`); }
  for (const s of p.minor) { if (['左輔', '右弼', '文昌', '文曲', '天魁', '天鉞', '祿存', '天馬'].includes(s.n)) add(.7, `會${s.n}`); else add(-.8, `見${s.n}`); if (s.m) add({ 祿: 1, 權: 1, 科: 1, 忌: -2 }[s.m], `${s.n}化${s.m}`); }
  for (const h of flow(z, w).yearly?.hua || []) if (h.at === name) add({ 祿: 2, 權: 1, 科: 1, 忌: -2.5 }[h.m], `流年${h.star}化${h.m}入宮`);
  return { v, lean: v >= 1.5 ? 1 : v <= -1.5 ? -1 : 0, why, name, stars: m.stars.map(starText).join('、') || '無主星' };
}
export const lunarNums = (w, h) => { const L = globalThis.Solar.fromYmdHms(w.y, w.m, w.d, 12, 0, 0).getLunar(), yb = BRANCHES.indexOf(L.getYearZhi()) + 1, hb = Math.floor(((h + 1) % 24) / 2) + 1, a = yb + Math.abs(L.getMonth()) + L.getDay(); return { up: a, low: a + hb, mv: a + hb, how: `以發問的時間起卦：年支數${yb}＋農曆${Math.abs(L.getMonth())}月＋${L.getDay()}日得${a}，加時辰數${hb}得${a + hb}` }; };
/** 三術會參：三套算法各自給方向，由程式比對一致或分歧 */
export function council(c, z, dom, w, h) {
  const by = baziYear(w), ys = score(c, yearLayers(c, by))[dom], rows = [];
  rows.push({ sys: '八字', see: '本命與流年', lean: ys.v >= 55 ? 1 : ys.v < 45 ? -1 : 0, fact: `${by} ${yearPillar(by)}年，${DOMAIN[dom][0]}面 ${ys.v}，${level(ys.v)}`, why: agree(ys).slice(0, 3).map((x) => `${x.t}（${x.p > 0 ? '+' : ''}${x.p}）`) });
  if (z) { const k = zwLean(z, dom, w); rows.push({ sys: '紫微', see: k.name, lean: k.lean, fact: `${k.name}：${k.stars}`, why: k.why.slice(0, 4).map((x) => `${x.t}（${x.p > 0 ? '+' : ''}${x.p}）`) }); }
  const n = lunarNums(w, h), g = meihua(n.up, n.low, n.mv, n.how); rows.push({ sys: '梅花', see: '發問當下', lean: g.sum >= 1.5 ? 1 : g.sum <= -1.5 ? -1 : 0, fact: `${g.hex.name}之${g.to.name}，體${g.body}${g.bodyE}、用${g.use}${g.useE}`, why: g.parts.map((p) => `${p.w}${p.t}${p.rel}`), gua: g });
  const ls = rows.map((r) => r.lean), pos = ls.filter((x) => x > 0).length, neg = ls.filter((x) => x < 0).length;
  const verdict = pos && neg ? '分歧' : pos === ls.length ? '一致偏順' : neg === ls.length ? '一致偏緩' : pos ? '大致偏順' : neg ? '大致偏緩' : '都不明顯';
  return { rows, verdict, pos, neg };
}
export { ELEMENTS, SE };
