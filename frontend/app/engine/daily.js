import { BRANCHES, CHONG, tenGod, HIDDEN, branchRel, hourStem, dayPillar, ANIMAL } from './core.js';
import { termPillars, BJ, nobles } from './bazi.js';
import { score, dayLayers } from './score.js';
import { zh } from './almanac-zh.js';
import { PURPOSE } from './text.js';
/** 某日（以曆日正午取年月柱）的干支與黃曆 */
export function dayInfo(w) {
  const t = termPillars(Date.UTC(w.y, w.m - 1, w.d, 4)), L = globalThis.Solar.fromYmdHms(w.y, w.m, w.d, 12, 0, 0).getLunar();
  const day = dayPillar(w.y, w.m, w.d), cb = Object.keys(CHONG).find((k) => k[0] === day[1])[1];
  return { w, year: t.year, month: t.month, day, lunar: `${L.getMonthInChinese().replace('闰', '閏').replace('腊', '臘')}月${L.getDayInChinese()}`, term: t.prev.name, nextTerm: t.next,
    yi: L.getDayYi().map(zh).filter((x) => x !== '無'), ji: L.getDayJi().map(zh).filter((x) => x !== '無'), jian: zh(L.getZhiXing()), god: zh(L.getDayTianShen()), good: L.getDayTianShenLuck() === '吉',
    chong: cb, chongA: ANIMAL[cb], sha: zh(L.getDaySha()), cai: zh(L.getDayPositionCaiDesc()), xi: zh(L.getDayPositionXiDesc()), voids: null };
}
const YD = ['青龍', '明堂', '天刑', '朱雀', '金匱', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陳'], HUANG = ['青龍', '明堂', '金匱', '天德', '玉堂', '司命'];
/** 十二時辰：黃黑道加上跟本命日支、日主的關係 */
export function hours(c, di) {
  const start = (BRANCHES.indexOf(di.day[1]) % 6) * 2 + 8; // 寅申日子時起青龍，餘類推
  return BRANCHES.map((b, i) => {
    const g = hourStem(di.day[0], b) + b, god = YD[(i - start % 12 + 24) % 12], yel = HUANG.includes(god); let p = yel ? 2 : -1; const why = [`${god}${yel ? '黃道' : '黑道'}`];
    for (const r of branchRel(b, c.pillars.day.branch)) { const k = { chong: -3, xing: -1, hai: -1, he: 2, banhe: 1, gong: 1, same: 0 }[r.k]; if (k) { p += k; why.push(`${b}與日支${c.pillars.day.branch}${r.t}`); } }
    if (CHONG[b + di.day[1]]) { p -= 2; why.push('日破時'); }
    if (nobles(c.dm).includes(b)) { p += 2; why.push('天乙貴人'); }
    const tg = tenGod(c.dm, g[0]); const f = c.fav.good.length && c.fav.f; if (f) { const e = f[{ 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水' }[g[0]]]; if (e >= .5) { p += 1; why.push(`時干${g[0]}合所需`); } }
    return { b, gz: g, from: (i * 2 + 23) % 24, to: (i * 2 + 1) % 24, god, yel, tg, p, why };
  });
}
export const today = (c, w) => { const di = dayInfo(w); return { di, s: score(c, dayLayers(c, di)), h: hours(c, di), god: tenGod(c.dm, di.day[0]), bgod: tenGod(c.dm, HIDDEN[di.day[1]][0]), rel: branchRel(di.day[1], c.pillars.day.branch) }; };
/** 挑日子：先看黃曆有沒有宜，再刪掉沖自己的日子，最後用個人四面向排序 */
export function pickDays(c, purpose, from, n, dom) {
  const want = PURPOSE[purpose], base = Date.UTC(from.y, from.m - 1, from.d), ok = [], cut = { noYi: 0, ji: 0, chong: 0 };
  for (let i = 1; i <= n; i++) {
    const d = new Date(base + i * 864e5), w = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }, di = dayInfo(w), b = di.day[1];
    const hit = want.filter((x) => di.yi.includes(x)); if (!hit.length) { cut.noYi++; continue; }
    if (want.some((x) => di.ji.includes(x)) && hit.length < 2) { cut.ji++; continue; }
    if (CHONG[b + c.pillars.day.branch] || (c.pillars.year && CHONG[b + c.pillars.year.branch])) { cut.chong++; continue; }
    const s = score(c, dayLayers(c, di)), why = [`宜${hit.join('、')}`, `${di.jian}日，${di.god}${di.good ? '黃道' : '黑道'}`]; let p = s[dom].v + hit.length * 2 + (di.good ? 5 : 0);
    if (nobles(c.dm).includes(b)) { p += 4; why.push('逢天乙貴人'); }
    for (const r of branchRel(b, c.pillars.day.branch)) if (r.k === 'he') why.push(`與你的日支${c.pillars.day.branch}六合`);
    if (s[dom].why[0]) why.push(s[dom].why[0].t); ok.push({ w, di, p: Math.round(p), why, wd: '日一二三四五六'[d.getUTCDay()] });
  }
  return { list: ok.sort((a, b) => b.p - a.p).slice(0, 5), cut, n };
}
