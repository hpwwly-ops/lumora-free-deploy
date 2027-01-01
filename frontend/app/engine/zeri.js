// 擇日：黃曆宜忌之外，逐條檢查通書常用的忌日，兩個人也能一起挑。
import { BRANCHES, CHONG, HE6, mod } from './core.js';
import { nobles } from './bazi.js';
import { score, dayLayers } from './score.js';
import { dayInfo, hours } from './daily.js';
import { zh } from './almanac-zh.js';
const PENG = Object.fromEntries('甲不開倉 乙不栽植 丙不修灶 丁不剃頭 戊不受田 己不破券 庚不經絡 辛不合醬 壬不汲水 癸不詞訟 子不問卜 丑不冠帶 寅不祭祀 卯不穿井 辰不哭泣 巳不遠行 午不苫蓋 未不服藥（藥照醫囑吃，這條不用管） 申不安床 酉不會客 戌不吃犬 亥不嫁娶'.split(' ').map((x) => [x[0], x]));
import { PURPOSE } from './text.js';
export const GROUPS = { 婚嫁: ['結婚登記', '訂婚提親'], 家居: ['搬家入宅', '安床', '裝修動工'], 事業: ['簽約談合作', '開市開張', '就職報到'], 大事: ['買房買車', '出行遠門', '入學考試'], 祭祀: ['祭拜祈福', '掃墓修墳'], 日常: ['剪髮', '整理斷捨離', '看診檢查'] };
export const DOM = { 簽約談合作: 'work', 開市開張: 'money', 搬家入宅: 'self', 安床: 'self', 結婚登記: 'love', 訂婚提親: 'love', 出行遠門: 'self', 裝修動工: 'self', 就職報到: 'work', 買房買車: 'money', 入學考試: 'work', 祭拜祈福: 'self', 掃墓修墳: 'self', 剪髮: 'self', 整理斷捨離: 'self', 看診檢查: 'self' };
const YANG = ['1.13', '2.11', '3.9', '4.7', '5.5', '6.3', '7.1', '7.29', '8.27', '9.25', '10.23', '11.21', '12.19'];
const TRI4 = (b) => BRANCHES.indexOf(b) % 4, SAN3 = [['申子辰', '南'], ['巳酉丑', '東'], ['寅午戌', '北'], ['亥卯未', '西']], DIR12 = { 子:'正北', 丑:'東北偏北', 寅:'東北偏東', 卯:'正東', 辰:'東南偏東', 巳:'東南偏南', 午:'正南', 未:'西南偏南', 申:'西南偏西', 酉:'正西', 戌:'西北偏西', 亥:'西北偏北' };
export const yearDirs = (b) => ({ tai: DIR12[b], po: DIR12[BRANCHES[mod(BRANCHES.indexOf(b) + 6, 12)]], san: SAN3.find((x) => x[0].includes(b))[1] });
const lunar = (w) => globalThis.Solar.fromYmdHms(w.y, w.m, w.d, 12, 0, 0).getLunar();
/** 四離：二分二至前一日；四絕：四立前一日 */
export function gapDay(w) { const d = new Date(Date.UTC(w.y, w.m - 1, w.d + 1)), n = zh(lunar({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }).getJieQi() || ''); return /春分|秋分|夏至|冬至/.test(n) ? '四離' : /^立/.test(n) ? '四絕' : ''; }
export function dayMore(w, di = dayInfo(w)) { const L = lunar(w), bad = []; if (di.jian === '破') bad.push('月破'); if (CHONG[di.day[1] + di.year[1]]) bad.push('歲破'); const g = gapDay(w); if (g) bad.push(g); if (YANG.includes(`${Math.abs(L.getMonth())}.${L.getDay()}`)) bad.push('楊公忌'); return { bad, xiu: [L.getXiu(), L.getZheng(), L.getAnimal()].map(zh).join('').replace(/[娄马鸡龙猪乌张参]/g, (x) => ({ 娄: '婁', 马: '馬', 鸡: '雞', 龙: '龍', 猪: '豬', 乌: '烏', 张: '張', 参: '參' })[x]), xiuGood: L.getXiuLuck() === '吉', peng: [...di.day].map((x) => PENG[x]), w: new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay() }; }
const WHY = { 月破: '當月的沖日，做事容易中途改', 歲破: '和今年太歲相沖', 四離: '分至前一天，氣在換手', 四絕: '換季前一天', 楊公忌: '民間流傳的十三個忌日' };
const DAILY = ['剪髮', '整理斷捨離', '看診檢查', '掃墓修墳'];
/** people：一到兩個人的盤。日常小事只避沖，不用滿盤忌日 */
export function choose(people, purpose, from, n, { weekend } = {}) {
  const want = PURPOSE[purpose], base = Date.UTC(from.y, from.m - 1, from.d), ok = [], cut = { 黃曆不宜: 0, 沖到你們: 0, 忌日: 0, 平日: 0 }, big = !DAILY.includes(purpose), [c] = people, dom = DOM[purpose];
  if (people.length < 2) { cut.沖到你 = 0; delete cut.沖到你們; } const ck = people.length < 2 ? '沖到你' : '沖到你們';
  for (let i = 1; i <= n; i++) {
    const d = new Date(base + i * 864e5), w = { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }, di = dayInfo(w), b = di.day[1], m = dayMore(w, di), hit = want.filter((x) => di.yi.includes(x));
    if (weekend && m.w % 6) { cut.平日++; continue; } if (!hit.length || (want.some((x) => di.ji.includes(x)) && hit.length < 2)) { cut.黃曆不宜++; continue; }
    if (people.some((c) => CHONG[b + c.pillars.day.branch] || (c.pillars.year && CHONG[b + c.pillars.year.branch]))) { cut[ck]++; continue; } if (big && m.bad.length) { cut.忌日++; continue; }
    const why = [`宜${hit.join('、')}`, `${di.jian}日，${di.god}${di.good ? '黃道' : '黑道'}，${m.xiu}宿${m.xiuGood ? '吉' : ''}`]; let p = hit.length * 2 + (di.good ? 5 : 0) + (m.xiuGood ? 2 : 0);
    people.forEach((c, k) => { const s = score(c, dayLayers(c, di)), who = people.length > 1 ? (k ? '對方' : '你') : ''; p += s[dom].v / people.length; if (nobles(c.dm).includes(b)) { p += 4; why.push(`${who}逢天乙貴人`); } if (HE6[b + c.pillars.day.branch]) { p += 3; why.push(`與${who || '你'}的日支${c.pillars.day.branch}六合`); } if (!k) { const t = s[dom].why.find((x) => !/六合/.test(x.t)); if (t) why.push(t.t); } });
    const hs = people.map((c) => hours(c, di)), best = hs[0].map((h, j) => ({ b: h.b, from: h.from, to: h.to, p: hs.reduce((a, x) => a + x[j].p, 0) })).filter((h) => !'子丑寅亥'.includes(h.b) && h.p >= 2).sort((a, b) => b.p - a.p).slice(0, 2);
    ok.push({ w, di, m, p: Math.round(p), why, best, wd: '日一二三四五六'[m.w] });
  }
  return { list: ok.sort((a, b) => b.p - a.p).slice(0, 5), cut, n, big };
}
export const badWhy = (x) => WHY[x];
