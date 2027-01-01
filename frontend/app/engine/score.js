// 四面向計分：同一套規則用在日、月、年。分數只表示「跟自己其他日子相比」，每一分都附出處。
import { SE, BE, HIDDEN, tenGod, branchRel, GROUP, gz } from './core.js';
import { luckAt, yearPillar, peach, nobles } from './bazi.js';
import { PILLAR_AREA, REL } from './text.js';
export const DOMS = ['work', 'money', 'love', 'self'];
const G = {
  work: { 正官:8,七殺:3,正印:6,偏印:3,食神:5,傷官:1,正財:3,偏財:3,比肩:0,劫財:-3 },
  money: { 正財:8,偏財:7,食神:5,傷官:4,比肩:-4,劫財:-8,正官:2,七殺:-3,正印:-1,偏印:-2 },
  loveM: { 正財:7,偏財:4,食神:3,傷官:1,比肩:-2,劫財:-6,正官:1,七殺:-2,正印:2,偏印:-2 },
  loveF: { 正官:7,七殺:3,食神:3,傷官:-6,比肩:-2,劫財:-3,正財:2,偏財:1,正印:2,偏印:-2 },
  self: { 正印:7,食神:7,偏印:3,比肩:3,劫財:-1,正財:0,偏財:-1,傷官:-3,正官:-2,七殺:-7 },
};
const REL_P = { chong:-7, xing:-4, hai:-3, he:5, banhe:3, gong:2, same:-1 };
const REL_DOM = { year: { love: .4, self: .4 }, month: { work: 1, self: .5 }, day: { love: 1, self: 1 }, hour: { money: .6, work: .4 } };

/** 這張盤在六十甲子上的平均，用來把「跟自己比」的基準拉回 50 */
function baseline(chart) {
  if (chart._base) return chart._base;
  const sum = Object.fromEntries(DOMS.map((d) => [d, 0]));
  for (let i = 0; i < 60; i++) { const o = raw(chart, [{ name: '流日', gz: gz(i), w: 1 }]); DOMS.forEach((d) => { sum[d] += o[d].v - 50; }); }
  return (chart._base = Object.fromEntries(DOMS.map((d) => [d, sum[d] / 60])));
}
/** layers: [{name:'流日', gz, w}] */
export function score(chart, layers) {
  const out = raw(chart, layers), b = baseline(chart), w = layers.reduce((s, x) => s + x.w, 0);
  for (const d of DOMS) {
    const o = out[d], adj = Math.round(-b[d] * w * 10) / 10; o.v += adj; o.why.sort((x, y) => Math.abs(y.p) - Math.abs(x.p));
    if (Math.abs(adj) >= .5) o.why.push({ p: adj, t: '扣回你自己的長期平均', key: 'base' });
    o.v = Math.round(Math.max(10, Math.min(95, o.v)));
  }
  out.all = Math.round(DOMS.reduce((s, d) => s + out[d].v, 0) / 4);
  return out;
}
function raw(chart, layers) {
  const out = Object.fromEntries(DOMS.map((d) => [d, { v: 50, why: [] }])), strong = ['偏強', '極強'].includes(chart.strength.label), weak = ['偏弱', '極弱'].includes(chart.strength.label);
  const add = (d, p, t, key) => { p = Math.round(p * 10) / 10; if (Math.abs(p) >= .5) { out[d].v += p; out[d].why.push({ p, t, key }); } };
  for (const L of layers) {
    const [s, b] = L.gz, gs = tenGod(chart.dm, s), gb = tenGod(chart.dm, HIDDEN[b][0]);
    for (const [g, k, c] of [[gs, 1, s], [gb, .8, b]]) for (const d of DOMS) {
      let p = G[d === 'love' ? (chart.input.sex === '女' ? 'loveF' : 'loveM') : d][g] * k * L.w, note = '';
      const f = chart.fav.f[SE[c] || SE[HIDDEN[c][0]]];
      if (g === '七殺' && strong && p < 0) { p *= .3; note = '，身強扛得住'; }
      else if (g === '七殺' && weak && d === 'work') { p = -4 * k * L.w; note = '，身弱先減量'; }
      else if (p > 0 && f <= -.5) { p *= .4; note = '，但命局不缺這個，打折'; }
      else if (p < 0 && f >= .5) { p *= .4; note = '，合命局所需，影響小'; }
      add(d, p, `${L.name}${c}是${g}${note}`, 'g:' + g);
    }
    for (const [e, k, c] of [[SE[s], 1, s], [BE[b], 1, b]]) { const f = chart.fav.f[e]; if (Math.abs(f) >= .5) for (const d of DOMS) add(d, f * 3 * k * L.w, `${L.name}${c}屬${e}，${f > 0 ? '合' : '不合'}命局所需`, 'e:' + e); }
    for (const r of ['year', 'month', 'day', 'hour']) {
      const p = chart.pillars[r]; if (!p) continue;
      const rs = branchRel(b, p.branch), ch = rs.some((x) => x.k === 'chong');
      for (const x of rs) if (!(ch && x.k === 'xing')) for (const [d, k] of Object.entries(REL_DOM[r])) add(d, REL_P[x.k] * k * L.w, `${L.name}${b}與${PILLAR_AREA[r].slice(0, 2)}${p.branch}${x.t}`, 'r:' + x.k + r);
    }
    if (L.name !== '大運') {
      if (nobles(chart.dm).includes(b)) { add('work', 3 * L.w, `${L.name}${b}是天乙貴人`, 'n'); add('love', 2 * L.w, `${L.name}${b}是天乙貴人`, 'n'); }
      if (peach(chart.pillars.day.branch) === b) add('love', 4 * L.w, `${L.name}${b}是桃花`, 'p');
      if (chart.voids.includes(b)) add('work', -2 * L.w, `${L.name}${b}落日柱旬空`, 'v');
    }
  }
  return out;
}
export const level = (v) => v >= 65 ? '很順' : v >= 55 ? '順' : v >= 45 ? '平' : v >= 35 ? '緩' : '收';
const luckL = (c, y, m, w) => { const l = luckAt(c, y, m); return l ? [{ name: '大運', gz: l.gz, w }] : []; };
export const dayLayers = (c, t) => [{ name: '流日', gz: t.day, w: 1.25 }, { name: '流月', gz: t.month, w: .5 }, { name: '流年', gz: t.year, w: .35 }];
export const monthLayers = (c, y, mo) => [{ name: '流月', gz: mo.gz, w: 1.1 }, { name: '流年', gz: yearPillar(y), w: .6 }, ...luckL(c, mo.y, mo.m, .35)];
export const yearLayers = (c, y) => [{ name: '流年', gz: yearPillar(y), w: 1.2 }, ...luckL(c, y, 7, .7)];
export { REL };
