// 世界通則：把不同文明的曆法與占法照各自的規則算一次。星體位置用 Astronomy Engine（MIT）。
import * as W from '../data/world-text.js';
import { jdn, mod, BRANCHES, voids } from './core.js';
import { reduce, letters } from './name.js';
const A = () => globalThis.Astronomy, N360 = (x) => mod(x, 360), R = Math.PI / 180;
/* ── 星體 ── */
// 轉成當日黃道座標（含歲差章動）
const ect = (b, t) => { const E = A(), v = E.RotateVector(E.Rotation_EQJ_ECT(t), E.GeoVector(b, t, true)); return N360(Math.atan2(v.y, v.x) / R); };
export const BODIES = Object.keys(W.BODY);
export const skyAt = (utc) => { const t = A().MakeTime(new Date(utc)); return Object.fromEntries(BODIES.map((b) => [b, b === 'Sun' ? A().SunPosition(t).elon : b === 'Moon' ? A().EclipticGeoMoon(t).lon : ect(b, t)])); };
/** 月亮平均交點（黃經） */
export const node = (utc) => { const T = (utc / 864e5 + 2440587.5 - 2451545) / 36525; return N360(125.0445479 - 1934.1362891 * T + .0020754 * T * T); };
const obl = (utc) => 23.4392911 - .0130042 * ((utc / 864e5 + 2440587.5 - 2451545) / 36525);
export function angles(utc, lat, lon) {
  const r = N360(A().SiderealTime(A().MakeTime(new Date(utc))) * 15 + lon) * R, e = obl(utc) * R, f = lat * R;
  return { asc: N360(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(e) + Math.tan(f) * Math.sin(e))) / R), mc: N360(Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(e)) / R) };
}
const place = (l) => ({ l, s: Math.floor(l / 30), d: Math.floor(l % 30), sign: W.SIGN[Math.floor(l / 30)][0] });
export function western(c) {
  const sky = skyAt(c.utc), pr = skyAt(c.utc - 432e5), nx = skyAt(c.utc + 432e5), known = !c.unknown, ang = known && c.input.lat != null ? angles(c.utc, c.input.lat, c.input.lon) : null, asc = ang && place(ang.asc);
  const list = BODIES.map((b) => { const p = place(sky[b]), sp = mod(nx[b] - pr[b] + 180, 360) - 180; return { b, n: W.BODY[b][0], see: W.BODY[b][1], ...p, retro: sp < 0, house: asc ? mod(p.s - asc.s, 12) + 1 : null, unsure: !known && Math.floor(pr[b] / 30) !== Math.floor(nx[b] / 30) }; });
  const asp = []; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const d = Math.abs(mod(list[i].l - list[j].l + 180, 360) - 180); for (const [g, o, n, t] of W.ASPECT) if (Math.abs(d - g) <= o) asp.push({ a: list[i].n, b: list[j].n, n, t, orb: Math.abs(d - g), good: g === 60 || g === 120 ? 1 : g === 0 ? 0 : -1 }); }
  return { list, asc, mc: ang && place(ang.mc), asp: asp.sort((a, b) => a.orb - b.orb).slice(0, 8) };
}
/* ── 印度月宿（Lahiri 歲差） ── */
export const ayan = (utc) => 23.85709 + .013968877 * ((utc / 864e5 + 2440587.5 - 2451545) / 365.25) ;
const YR = 365.25 * 864e5;
export function vedic(c, now = Date.now()) {
  const l = N360(skyAt(c.utc).Moon - ayan(c.utc)), w = 360 / 27, k = Math.floor(l / w), fr = l / w - k, lord = k % 9; let t = c.utc - fr * W.DASHA[lord][2] * YR, cur = null; const list = [];
  for (let i = 0; i < 10; i++) { const d = W.DASHA[(lord + i) % 9], e = t + d[2] * YR, x = { n: d[1], t: d[3], from: t, to: e }; if (now >= t && now < e) cur = x; list.push(x); t = e; }
  const edge = Math.min(fr, 1 - fr) * w; return { k, name: W.NAK[k][0], t: W.NAK[k][1], pada: Math.floor(fr * 4) + 1, sign: W.SIGN[Math.floor(l / 30)][0], list, cur, unsure: c.unknown && edge < 7 };
}
/* ── 瑪雅與阿茲特克（GMT 584283） ── */
export function maya(y, m, d) {
  const n = jdn(y, m, d) - 584283, lc = [144000, 7200, 360, 20, 1].reduce((a, k) => { a.v.push(Math.floor(a.r / k)); a.r %= k; return a; }, { v: [], r: n }).v, tone = mod(n + 3, 13) + 1, si = mod(n + 19, 20), h = mod(n + 348, 365), s = W.TZOLKIN[si];
  return { lc: lc.join('.'), tone, sign: s[0], t: s[1], toneT: W.TONE[tone - 1], haab: `${h % 20} ${W.HAAB[Math.floor(h / 20)]}`, aztec: `${tone} ${W.AZTEC[si]}`, si };
}
/* ── 生命靈數 ── */
export function numbers(y, m, d, year, name) {
  const life = reduce(reduce(y) + reduce(m) + reduce(d)), py = reduce(reduce(m, false) + reduce(d, false) + reduce(year, false), false); return { life, birth: reduce(d), py, lt: W.LIFE[life], pt: W.PYEAR[py], name: name ? letters(name) : null };
}
/* ── 六星占術：日柱旬空定星人，生年支陰陽定正負 ── */
export function six(c, year) {
  const v = voids(c.pillars.day.gz), yb = c.pillars.year.branch, plus = BRANCHES.indexOf(yb) % 2 === 0, b = mod(year - 4, 12), stop = BRANCHES.indexOf(v[plus ? 0 : 1]), i = mod(b - stop + 10, 12), x = W.SIX[i];
  return { star: W.SIXSTAR[v] + (plus ? '（＋）' : '（－）'), v, now: x[0], p: x[1], t: x[2], i, next: Array.from({ length: 6 }, (_, k) => ({ y: year + k, n: W.SIX[(i + k) % 12][0], p: W.SIX[(i + k) % 12][1] })) };
}
/* ── 人類圖算法：出生時刻與太陽倒退 88 度的時刻 ── */
const gate = (l) => { const x = N360(l - 302) / 5.625; return { g: W.WHEEL[Math.floor(x)], line: Math.floor((x % 1) * 6) + 1 }; };
export function design(c) {
  if (c.unknown) return null; const E = A(), s0 = skyAt(c.utc).Sun, t = E.SearchSunLongitude(N360(s0 - 88), E.MakeTime(new Date(c.utc - 96 * 864e5)), 20), ut2 = t.date.getTime();
  const side = (u) => { const s = skyAt(u), n = node(u); return [...BODIES.map((b) => ({ n: W.BODY[b][0], ...gate(s[b]) })), { n: '地球', ...gate(s.Sun + 180) }, { n: '北交', ...gate(n) }, { n: '南交', ...gate(n + 180) }]; }, P = side(c.utc), D = side(ut2), on = new Set([...P, ...D].map((x) => x.g)), ch = W.CHANNEL.filter(([a, b]) => on.has(a) && on.has(b)), cen = (g) => Object.keys(W.CENTER).find((k) => W.CENTER[k].includes(g));
  const link = ch.map(([a, b]) => [cen(a), cen(b)]), def = new Set(link.flat()), reach = (k) => { const S = new Set([k]); let go = 1; while (go) { go = 0; for (const [a, b] of link) if (S.has(a) !== S.has(b)) { S.add(a); S.add(b); go = 1; } } return S; };
  const motor = def.has('喉') && ['意志', '情緒', '薦骨', '根'].some((m) => def.has(m) && reach(m).has('喉')), type = !def.size ? '反映者' : def.has('薦骨') ? (motor ? '顯示生產者' : '生產者') : motor ? '顯示者' : '投射者';
  const auth = ['情緒', '薦骨', '直覺', '意志', '自我'].find((k) => def.has(k)) || (def.size ? '外在' : '月亮');
  return { type, tt: W.HDTYPE[type], auth, at: W.HDAUTH[auth], profile: `${P[0].line}/${D[0].line}`, P, D, ch: ch.map((x) => x.join('-')), def: [...def], open: Object.keys(W.CENTER).filter((k) => !def.has(k)), when: ut2 };
}
/* ── 塔羅、盧恩、Ifá ── */
const rand = (n) => { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const draw = (n, k) => { const a = Array.from({ length: n }, (_, i) => i); return Array.from({ length: k }, (_, i) => { const j = i + rand(n - i); [a[i], a[j]] = [a[j], a[i]]; return { i: a[i], r: rand(2) === 1 }; }); };
const SUIT = Object.keys(W.MINOR), RANK = '一 二 三 四 五 六 七 八 九 十 侍者 騎士 王后 國王'.split(' ');
export const card = (i) => { if (i < 22) { const m = W.MAJOR[i]; return { n: m[0], up: m[1], dn: m[2], big: true, see: '大方向' }; } const k = i - 22, s = SUIT[Math.floor(k / 14)], x = W.MINOR[s][1].split(',')[k % 14].split('|'); return { n: `${s}${RANK[k % 14]}`, up: x[0], dn: x[1], see: W.MINOR[s][0] }; };
const GOODC = new Set([1, 3, 4, 6, 7, 8, 10, 11, 14, 17, 19, 20, 21]), BADC = new Set([12, 13, 15, 16, 18]), BADM = { 權杖: [5, 7, 10], 聖杯: [4, 5, 7, 8], 寶劍: [2, 3, 5, 7, 8, 9, 10], 錢幣: [4, 5, 7] };
const cv = (i, r) => { const b = i < 22 ? (GOODC.has(i) ? 2 : BADC.has(i) ? -2 : 0) : BADM[SUIT[Math.floor((i - 22) / 14)]].includes((i - 22) % 14 + 1) ? -1 : 1; return r ? (b > 0 ? -b / 2 : -b / 2) : b; };
const POS = ['眼前的情況', '卡住的地方', '可以走的方向'];
export function tarot(d = draw(78, 3)) { const cards = d.map(({ i, r }, k) => { const c = card(i), v = cv(i, r); return { ...c, i, r, pos: POS[k], t: r ? c.dn : c.up, v }; }), v = cards[0].v + cards[2].v * 1.5 - Math.max(0, -cards[1].v) * .5; return { kind: '塔羅', cards, v, lean: v >= 1.5 ? '偏順' : v <= -1.5 ? '偏緩' : '看你怎麼做' }; }
const RV = { 0: 1, 1: 1, 2: -1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: -2, 9: -1, 10: -1, 11: 2, 12: 0, 13: 0, 14: 1, 15: 2, 16: 1, 17: 1, 18: 1, 19: 1, 20: 1, 21: 1, 22: 2, 23: 1 };
export function runes(d = draw(24, 3)) { const cards = d.map(({ i, r }, k) => { const [g, n, up, dn] = W.RUNE[i], rv = r && !!dn; return { g, n, r: rv, t: rv ? dn : up, pos: ['起因', '現在', '接下來'][k], i, v: rv ? -Math.abs(RV[i] || 1) : RV[i] }; }), v = cards[0].v * .5 + cards[1].v + cards[2].v * 1.5; return { kind: '盧恩', cards, v, lean: v >= 2 ? '偏順' : v <= -1.5 ? '偏緩' : '看你怎麼做' }; }
export function ifa(b = Array.from({ length: 8 }, () => 1 + rand(2))) { const f = (k) => W.ODU.find((o) => o[1] === b.slice(k, k + 4).join('')), r = f(0), l = f(4); return { kind: 'Ifá', marks: b, right: r, left: l, name: r === l ? `${r[0]} Meji` : `${r[0]} ${l[0]}` }; }
/** 同一張盤放進各系統，只收能互相對照的共同主題 */
export function world(c, year, name, cal = year) { const { y, m, d } = c.input; return { west: western(c), ved: vedic(c), maya: maya(y, m, d), num: numbers(y, m, d, cal, name), six: six(c, year), hd: design(c) }; }
