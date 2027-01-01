// 八字排盤。年月柱以節氣的實際時刻（UTC+8 曆表）為界，日時柱以出生地時間為準。
import { BRANCHES, STEMS, SE, BE, HIDDEN, ELEMENTS, mod, gz, gzIndex, yang, nayin, voids, tenGod, GROUP, generates, controls, hourStem, monthPillar, dayPillar, branchRel, STEM_HE, STEM_CHONG, SANHE, SANHUI } from './core.js';
import { localToUtc, trueSolar, wall, hm, ymd } from './time.js';

export const BJ = 8 * 3600e3;
const solarOf = (w) => globalThis.Solar.fromYmdHms(w.y, w.m, w.d, w.h, w.mi, w.s || 0);
const solarMs = (s) => Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond());
const TRAD = { 惊蛰: '驚蟄', 谷雨: '穀雨', 小满: '小滿', 芒种: '芒種', 处暑: '處暑' };
export const termName = (n) => TRAD[n] || n;

/** utc 時刻的年柱、月柱與前後節 */
export function termPillars(utc) {
  const l = solarOf(wall(utc + BJ)).getLunar(), p = l.getPrevJie(), n = l.getNextJie();
  return { year: l.getYearInGanZhiExact(), month: l.getMonthInGanZhiExact(),
    prev: { name: termName(p.getName()), utc: solarMs(p.getSolar()) - BJ }, next: { name: termName(n.getName()), utc: solarMs(n.getSolar()) - BJ } };
}

const ROLE = ['year', 'month', 'day', 'hour'];
export const ROLE_ZH = { year: '年柱', month: '月柱', day: '日柱', hour: '時柱' };
export const ROLE_MEAN = { year: '祖上與外緣', month: '父母與工作環境', day: '自己與伴侶', hour: '晚輩與晚年' };

/**
 * b: {y,m,d,h,mi, unknown, tz, lon, sex:'男'|'女', solar:true(用真太陽時), zi:'midnight'|'zi23'}
 */
export function bazi(b) {
  const unknown = !!b.unknown, notes = [];
  const loc = localToUtc(b.y, b.m, b.d, unknown ? 12 : b.h, unknown ? 0 : b.mi, b.tz);
  if (!unknown && loc.issue === 'gap') notes.push('這個時刻落在夏令時間跳過的一小時，請再確認出生時間。');
  if (!unknown && loc.issue === 'ambiguous') notes.push('這個時刻在夏令時間結束當天出現兩次，這裡採較早的一次。');
  const clock = { y: b.y, m: b.m, d: b.d, h: unknown ? 12 : b.h, mi: unknown ? 0 : b.mi, s: 0 };
  const sun = trueSolar(loc.utc, b.lon), sunWall = wall(sun.ms);
  const use = !unknown && b.solar !== false ? sunWall : clock;
  const t = termPillars(loc.utc);
  let day = dayPillar(use.y, use.m, use.d), hour = null;
  let zYear = t.year, zMonth = t.month;
  if (unknown) {
    const a = termPillars(loc.utc - 12 * 3600e3), z = termPillars(loc.utc + 11.99 * 3600e3);
    if (a.year !== z.year) { zYear = null; notes.push('出生當天交立春，年柱要看時辰才能定。'); }
    if (a.month !== z.month) { zMonth = null; notes.push(`出生當天交${z.prev.name}，月柱要看時辰才能定。`); }
  } else {
    const hb = BRANCHES[Math.floor(mod(use.h + 1, 24) / 2)], late = use.h === 23;
    const next = gz(gzIndex(day) + 1);
    if (late && b.zi === 'zi23') day = next;
    hour = hourStem(late ? next[0] : day[0], hb) + hb;
    const clockHb = BRANCHES[Math.floor(mod(b.h + 1, 24) / 2)];
    if (b.solar !== false && clockHb !== hb) notes.push(`鐘錶時間是${clockHb}時，換成真太陽時落在${hb}時，兩張盤不同，建議兩張都對照。`);
    const mins = use.h * 60 + use.mi, edge = Math.min(mod(mins - 60, 120), 120 - mod(mins - 60, 120));
    if (edge <= 8) notes.push('離時辰交界不到 8 分鐘，出生時間差一點就會換時柱。');
    if (late) notes.push(b.zi === 'zi23' ? '晚子時，日柱採 23 點換日。' : '晚子時，日柱採零點換日，時干以次日起。');
    const near = Math.min(Math.abs(loc.utc - t.prev.utc), Math.abs(t.next.utc - loc.utc)) / 3600e3;
    if (near < 3) notes.push('出生時刻離交節不到 3 小時，月柱請特別核對。');
  }
  const p = { year: zYear, month: zMonth, day, hour }, dm = day[0];
  const pillars = Object.fromEntries(ROLE.map((r) => [r, p[r] && {
    gz: p[r], stem: p[r][0], branch: p[r][1], god: r === 'day' ? '日主' : tenGod(dm, p[r][0]),
    hidden: [...HIDDEN[p[r][1]]].map((s) => ({ s, god: tenGod(dm, s) })), nayin: nayin(p[r]), role: r,
  }]));
  const chart = { input: b, unknown, notes, utc: loc.utc, offset: loc.offset, clock, sun: sunWall, eot: sun.eot, used: use, usedText: `${ymd(use)} ${hm(use)}`,
    pillars, dm, dmE: SE[dm], voids: voids(day), terms: t };
  chart.strength = strength(chart);
  chart.pattern = pattern(chart);
  chart.fav = favour(chart);
  chart.relations = relations(chart);
  chart.stars = shensha(chart);
  chart.luck = zYear && zMonth ? luck(chart) : null;
  return chart;
}

const W = { year: [7, 8], month: [10, 40], day: [0, 15], hour: [8, 12] };
const SHARE = { 1: [1], 2: [.7, .3], 3: [.6, .3, .1] };
function strength(c) {
  const e = Object.fromEntries(ELEMENTS.map((x) => [x, 0])); let total = 0;
  // 三支俱全的三合、三會局，讓參與的地支有四成力量轉向局氣
  const have = ROLE.map((r) => c.pillars[r]?.branch).filter(Boolean);
  const ju = [...Object.entries(SANHUI), ...Object.entries(SANHE)].find(([, g]) => [...g].every((b) => have.includes(b)));
  for (const r of ROLE) {
    const x = c.pillars[r]; if (!x) continue;
    e[SE[x.stem]] += W[r][0]; total += W[r][0] + W[r][1];
    const k = ju && ju[1].includes(x.branch) ? .4 : 0; if (k) e[ju[0]] += W[r][1] * k;
    x.hidden.forEach((h, i) => { e[SE[h.s]] += W[r][1] * (1 - k) * SHARE[x.hidden.length][i]; });
  }
  const pct = Object.fromEntries(ELEMENTS.map((x) => [x, Math.round(e[x] / total * 100)]));
  const me = c.dmE, mother = ELEMENTS[mod(ELEMENTS.indexOf(me) - 1, 5)], support = Math.round((e[me] + e[mother]) / total * 100);
  const m = c.pillars.month, mainE = m && SE[HIDDEN[m.branch][0]];
  const ling = m ? (mainE === me || mainE === mother) : null;
  const roots = ROLE.filter((r) => c.pillars[r]?.hidden.some((h) => SE[h.s] === me)).map((r) => ROLE_ZH[r][0] + '支' + c.pillars[r].branch);
  const helpers = ROLE.filter((r) => r !== 'day' && c.pillars[r] && [me, mother].includes(SE[c.pillars[r].stem])).map((r) => c.pillars[r].stem);
  const label = support >= 80 ? '極強' : support >= 55 ? '偏強' : support >= 45 ? '中和' : support > 18 ? '偏弱' : '極弱';
  return { pct, support, label, ling, roots, helpers, mother, ju: ju ? `${ju[1]}${ju[0]}局` : null };
}
function pattern(c) {
  const m = c.pillars.month; if (!m) return { name: '月柱未定', why: '月柱要看時辰，先不取格。' };
  const main = m.hidden[0], g = main.god;
  if (g === '比肩') return { name: '建祿格', why: `月令${m.branch}本氣${main.s}與日主同氣同性。` };
  if (g === '劫財') return yang(c.dm) && '子午卯酉'.includes(m.branch) ? { name: '月刃格', why: `月令${m.branch}是${c.dm}的刃。` } : { name: '月劫格', why: `月令${m.branch}本氣${main.s}是劫財。` };
  const out = ['month', 'year', 'hour'].map((r) => c.pillars[r]?.stem).filter(Boolean);
  const hit = m.hidden.find((h) => out.includes(h.s) && GROUP[h.god] !== '比劫');
  const pick = hit || main, n = GROUP[pick.god] === '比劫' ? main : pick;
  return { name: n.god + '格', god: n.god, why: hit ? `月令${m.branch}藏${hit.s}，透出天干。` : `月令${m.branch}藏干沒有透出，取本氣${main.s}。` };
}
/** 扶抑為主、調候為輔的初步取用，供參考 */
function favour(c) {
  const { label, mother } = c.strength, me = c.dmE, i = ELEMENTS.indexOf(me);
  const out = ELEMENTS[mod(i + 1, 5)], wealth = ELEMENTS[mod(i + 2, 5)], officer = ELEMENTS[mod(i + 3, 5)];
  const f = {}; const set = (a, b, x, w, o) => { f[me] = a; f[mother] = b; f[out] = x; f[wealth] = w; f[officer] = o; };
  if (label === '極強') set(.6, .5, .6, -.2, -.8);
  else if (label === '偏強') set(-1, -.6, .8, .8, 1);
  else if (label === '中和') set(0, .1, .3, .3, .2);
  else if (label === '偏弱') set(.8, 1, -.5, -.6, -.8);
  else set(-.5, -.5, .5, .6, .6);
  const why = { 極強: '一氣偏旺，順勢多於逆勢，先看能不能從旺或專旺', 偏強: '身偏強，取官殺、財星、食傷來疏導', 中和: '強弱接近，以調候和當年需要為主', 偏弱: '身偏弱，取印星、比劫來扶助', 極弱: '幫身極少，可能從勢，先順著旺神看' }[label];
  const mb = c.pillars.month?.branch; let climate = null;
  if (mb && '亥子丑'.includes(mb)) { f.火 = Math.min(1, f.火 + .5); climate = `${mb}月天寒，調候加看火`; }
  if (mb && '巳午未'.includes(mb)) { f.水 = Math.min(1, f.水 + .5); climate = `${mb}月天熱，調候加看水`; }
  const order = [...ELEMENTS].sort((a, b) => f[b] - f[a]);
  return { f, good: order.filter((e) => f[e] >= .5).length ? order.filter((e) => f[e] >= .5) : order.slice(0, 2), bad: order.filter((e) => f[e] <= -.5).reverse(), why, climate };
}
function relations(c) {
  const out = [], rs = ROLE.filter((r) => c.pillars[r]);
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = c.pillars[rs[i]], b = c.pillars[rs[j]], where = ROLE_ZH[rs[i]][0] + ROLE_ZH[rs[j]][0];
    if (STEM_HE[a.stem + b.stem]) out.push({ t: `${where}干${a.stem}${b.stem}合`, k: 'he' });
    if (STEM_CHONG[a.stem + b.stem]) out.push({ t: `${where}干${a.stem}${b.stem}沖`, k: 'chong' });
    for (const r of branchRel(a.branch, b.branch)) out.push({ t: `${where}支${a.branch}${b.branch}${r.t}`, k: r.k });
  }
  const bs = new Set(rs.map((r) => c.pillars[r].branch));
  for (const [e, g] of Object.entries(SANHE)) if ([...g].every((x) => bs.has(x))) out.unshift({ t: `地支${g}三合${e}局`, k: 'he' });
  for (const [e, g] of Object.entries(SANHUI)) if ([...g].every((x) => bs.has(x))) out.unshift({ t: `地支${g}三會${e}方`, k: 'he' });
  return out;
}
const GUI = { 甲:'丑未',戊:'丑未',庚:'丑未',乙:'子申',己:'子申',丙:'亥酉',丁:'亥酉',壬:'巳卯',癸:'巳卯',辛:'午寅' };
const WEN = { 甲:'巳',乙:'午',丙:'申',丁:'酉',戊:'申',己:'酉',庚:'亥',辛:'子',壬:'寅',癸:'卯' };
const LU = { 甲:'寅',乙:'卯',丙:'巳',丁:'午',戊:'巳',己:'午',庚:'申',辛:'酉',壬:'亥',癸:'子' };
const REN = { 甲:'卯',丙:'午',戊:'午',庚:'酉',壬:'子' };
const tri = (b) => Object.values(SANHE).find((g) => g.includes(b));
export const peach = (b) => ({ 申子辰:'酉', 寅午戌:'卯', 巳酉丑:'午', 亥卯未:'子' })[tri(b)];
export const horse = (b) => ({ 申子辰:'寅', 寅午戌:'申', 巳酉丑:'亥', 亥卯未:'巳' })[tri(b)];
export const canopy = (b) => tri(b)[2];
export const nobles = (s) => GUI[s];
function shensha(c) {
  const out = [], rs = ROLE.filter((r) => c.pillars[r]), add = (n, set, why) => rs.forEach((r) => { if (set.includes(c.pillars[r].branch)) out.push({ n, at: ROLE_ZH[r], why }); });
  add('天乙貴人', GUI[c.dm], `${c.dm}日見${GUI[c.dm]}`); add('文昌', WEN[c.dm], `${c.dm}日見${WEN[c.dm]}`); add('祿神', LU[c.dm], `${c.dm}祿在${LU[c.dm]}`);
  if (REN[c.dm]) add('羊刃', REN[c.dm], `${c.dm}刃在${REN[c.dm]}`);
  const seen = new Set();
  for (const base of ['day', 'year']) {
    const b = c.pillars[base]?.branch; if (!b) continue;
    for (const [n, f] of [['桃花', peach], ['驛馬', horse], ['華蓋', canopy]]) rs.forEach((r) => {
      if (r !== base && c.pillars[r].branch === f(b) && !seen.has(n + r)) { seen.add(n + r); out.push({ n, at: ROLE_ZH[r], why: `${ROLE_ZH[base][0]}支${b}起，見${f(b)}` }); }
    });
  }
  return out;
}
/** 大運：陽男陰女順行，陰男陽女逆行；三天折一歲 */
function luck(c) {
  const fwd = yang(c.pillars.year.stem) === (c.input.sex === '男'), t = c.terms;
  const days = Math.abs((fwd ? t.next.utc : t.prev.utc) - c.utc) / 864e5, months = days * 4;
  const start = new Date(c.utc); const s = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + Math.floor(months), start.getUTCDate() + Math.round((months % 1) * 30)));
  const mi = gzIndex(c.pillars.month.gz), list = [];
  for (let i = 0; i < 9; i++) {
    const g = gz(mi + (fwd ? i + 1 : -(i + 1))), y = s.getUTCFullYear() + i * 10;
    list.push({ gz: g, from: y, to: y + 9, age: y - c.input.y + 1, god: tenGod(c.dm, g[0]), bgod: tenGod(c.dm, HIDDEN[g[1]][0]) });
  }
  return { fwd, years: Math.floor(months / 12), months: Math.floor(months % 12), start: { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1 }, list, approx: c.unknown };
}
export const yearPillar = (y) => gz(y - 4);
export const luckAt = (c, y, m = 7) => c.luck?.list.filter((l) => y > l.from || (y === l.from && m >= c.luck.start.m)).pop() || null;

/** 某立春年的十二個節氣月 */
export function monthsOf(y) {
  return Array.from({ length: 12 }, (_, i) => {
    const w = { y: y + (i === 11 ? 1 : 0), m: (i + 1) % 12 + 1, d: 20, h: 12, mi: 0 }, t = termPillars(Date.UTC(w.y, w.m - 1, 20, 4));
    const a = wall(t.prev.utc + BJ), z = wall(t.next.utc + BJ);
    return { gz: t.month, term: t.prev.name, from: a, to: z, label: `${a.m}/${a.d}`, m: a.m, y: a.y };
  });
}
export { controls, generates };
