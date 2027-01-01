// 天人之學與河洛：河洛理數（先天、後天、元堂、大限）、皇極經世（元會運世與值年卦）、太玄筮法、九宮年命。
import { BRANCHES, STEMS, BE, mod, yang, gz, generates, controls } from './core.js';
import { TRI, TRI_IMG, hexInfo } from './liuyao.js';
import { text, short, weigh } from './yi.js';
import { XUAN } from '../data/xuan-text.js';
/* ── 河洛理數 ── */
const SN = { 戊:1,乙:2,癸:2,庚:3,辛:4,壬:6,甲:6,丁:7,丙:8,己:9 }, BN = { 子:[1,6],亥:[1,6],寅:[3,8],卯:[3,8],巳:[2,7],午:[2,7],申:[4,9],酉:[4,9],辰:[5,10],戌:[5,10],丑:[5,10],未:[5,10] }, LS = { 1:'坎',2:'坤',3:'震',4:'巽',6:'乾',7:'兌',8:'艮',9:'離' };
const rest = (n, m) => { const r = n > m ? n - m : n; if (r === m) return m % 10 || m / 10; return r % 10 || r / 10; };
const pos = (b, up) => { const h = hexInfo(b); return { bits: b, full: h.name, name: short(h.name), t: text(b)[4], step: text(b)[5], up: TRI_IMG[h.up], low: TRI_IMG[h.low] }; };
/** 元堂：陽時先排陽爻、陰時先排陰爻，三爻以內排兩輪，四爻以上排一輪，剩下的由下往上排異類爻 */
export function yuantang(bits, hb, man) {
  const k = BRANCHES.indexOf(hb), y = k < 6, n = k % 6, same = [], diff = []; [...bits].forEach((x, i) => ((x === '1') === y ? same : diff).push(i));
  if (!diff.length || !same.length) { const s = same.length ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5]; return { i: y ? s[n % 3] : s[3 + (n % 3)], pure: true }; }
  const q = same.length <= 3 ? [...same, ...same, ...diff] : [...same, ...diff]; return { i: q[n], pure: false };
}
export function heluo(c, year) {
  const P = ['year', 'month', 'day', 'hour'].map((r) => c.pillars[r]?.gz); if (P.some((x) => !x)) return null;
  const all = P.flatMap((g) => [SN[g[0]], ...BN[g[1]]]), T = all.filter((n) => n % 2).reduce((a, b) => a + b, 0), D = all.filter((n) => n % 2 === 0).reduce((a, b) => a + b, 0), man = c.input.sex === '男', yy = yang(P[0][0]), by = c.by ?? c.input.y, epoch = by < 1864 ? 1 : Math.floor(mod(by - 1864, 180) / 60);
  const g = (n) => LS[n] || (epoch === 0 ? (man ? '艮' : '坤') : epoch === 2 ? (man ? '離' : '兌') : (yy === man ? '艮' : '坤')), tn = rest(T, 25), dn = rest(D, 30), tg = g(tn), dg = g(dn), up = yy === man ? tg : dg, low = yy === man ? dg : tg, bits = TRI[low] + TRI[up], yt = yuantang(bits, P[3][1], man);
  const flip = [...bits].map((x, i) => (i === yt.i ? String(1 - x) : x)).join(''), hou = flip.slice(3) + flip.slice(0, 3), hi = (yt.i + 3) % 6;
  // 大限：由元堂起往上，陽爻九年、陰爻六年；先天走完接後天
  const luck = []; let age = 1; for (const [b, s, w] of [[bits, yt.i, '先天'], [hou, hi, '後天']]) for (let k = 0; k < 6; k++) { const i = (s + k) % 6, n = b[i] === '1' ? 9 : 6, t = text(b); luck.push({ w, hex: short(hexInfo(b).name), i: i + 1, from: age, to: age + n - 1, y0: by + age - 1, y1: by + age + n - 2, line: t[2][i], v: weigh(t[2][i]).v }); age += n; }
  return { T, D, tn, dn, tg, dg, epoch: '上中下'[epoch], xian: pos(bits), hou: pos(hou), yt: yt.i + 1, hyt: hi + 1, pure: yt.pure, ytLine: text(bits)[2][yt.i], luck, cur: luck.find((l) => year >= l.y0 && year <= l.y1) || null };
}
/* ── 九宮年命（立春換年） ── */
const STAR9 = { 1:['一白','水','流動、學習、往來'],2:['二黑','土','照顧、身體要顧'],3:['三碧','木','衝勁、口舌'],4:['四綠','木','文書、名聲、旅行'],5:['五黃','土','站在中間，動作放小'],6:['六白','金','責任、權力'],7:['七赤','金','說話、花費、聚會'],8:['八白','土','累積、轉折、房產'],9:['九紫','火','曝光、喜事、看清楚'] };
export const starName = (n) => STAR9[n];
export const yearStar = (y) => mod(11 - mod(y, 9) - 1, 9) + 1;
export const lifeStar = (y, man) => { const s = yearStar(y); return man ? s : mod(15 - s - 1, 9) + 1; };
const PAL9 = { 1:'北方坎宮',2:'西南坤宮',3:'東方震宮',4:'東南巽宮',5:'中宮',6:'西北乾宮',7:'西方兌宮',8:'東北艮宮',9:'南方離宮' };
const PT = { 1:[-1,'收著、補底子，少開新戰線'],2:[0,'慢慢打底，配合別人'],3:[1,'開始冒頭，適合起步'],4:[1,'談得成、走得遠，顧好信用'],5:[-1,'站在正中間，動作放小'],6:[1,'責任變大，能做出成績'],7:[1,'有進帳有聚會，也花得快'],8:[0,'轉折點，換方向前先停一下'],9:[1,'被看見，也要分清真假'] };
/** 年星入中順飛，看自己的年命星落在哪一宮 */
export function nine(birthY, man, year) { const star = lifeStar(birthY, true), c = yearStar(year), p = mod(star - c + 5 - 1, 9) + 1; return { star, name: STAR9[star], kua: kua(birthY, man), center: c, pal: p, palN: PAL9[p], p: PT[p][0], t: PT[p][1] }; }
export const kua = (y, man) => { const s = man ? yearStar(y) : lifeStar(y, false); return s === 5 ? (man ? 2 : 8) : s; };
/** 某一年（或月）的九宮飛星：center 入中，順飛 */
export const fly = (center, back = false) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => [p, mod(center + (back ? -1 : 1) * (p - 5) - 1, 9) + 1]));
/* ── 皇極經世 ── */
const ORD = [...'坤艮坎巽震離兌乾'], YEARG = ORD.flatMap((l) => ORD.map((u) => TRI[l] + TRI[u])).filter((b) => !['111111', '000000', '010010', '101101'].includes(b));
export function huangji(y) {
  const n = y + 67017, hui = Math.ceil(n / 10800), a = n - (hui - 1) * 10800, yun = Math.ceil(a / 360), b = a - (yun - 1) * 360, shi = Math.ceil(b / 30), k = b - (shi - 1) * 30, i0 = YEARG.indexOf(TRI['坤'] + TRI['巽']), in60 = y >= 1984 && y <= 2043, g = in60 ? pos(YEARG[mod(i0 + y - 1984, 60)]) : null;
  return { y, gz: gz(y - 4), hui: BRANCHES[hui - 1], huiN: hui, yun, yunAll: (hui - 1) * 30 + yun, shi: BRANCHES[shi - 1], shiN: shi, k, yunFrom: y - b + 1, yunTo: y - b + 360, shiFrom: y - k + 1, shiTo: y - k + 30, g };
}
/* ── 太玄 ── */
const rand = (n) => { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
/** 三十六策虛三、掛一，兩次三數之，餘策除以三得七八九，配一二三 */
export const xuanPart = (r = () => 1 + rand(3)) => { let n = 32; for (let i = 0; i < 2; i++) { const a = r(), b = mod(n - a, 3) || 3; n -= a + b; } return n / 3 - 6; };
const ZAN = '初一 次二 次三 次四 次五 次六 次七 次八 上九'.split(' ');
/** 旦筮用一五七、日中夜中用二六九、夕筮用三四八；陽首奇贊為晝、陰首偶贊為晝，逢晝為休、逢夜為咎 */
export function taixuan(parts, hour) {
  const i = (parts[0] - 1) * 27 + (parts[1] - 1) * 9 + (parts[2] - 1) * 3 + parts[3] - 1, [n, h, z, p] = XUAN[i], yg = i % 2 === 0, w = hour >= 5 && hour < 11 ? ['旦', [1, 5, 7]] : hour >= 15 && hour < 23 ? ['夕', [3, 4, 8]] : ['中', [2, 6, 9]], t = w[1].map((k, j) => ({ k, n: ZAN[k - 1], t: z[k - 1] || '（缺）', day: yg ? k % 2 === 1 : k % 2 === 0, pos: ['開始', '中間', '結尾'][j] })), v = t.reduce((a, x, j) => a + (x.day ? 1 : -1) * [1, 1, 1.5][j], 0);
  return { kind: '太玄', title: `${n}首`, i: i + 1, name: n, head: h, plain: p, parts, when: w[0], yg, three: t, v, lean: v >= 1.5 ? '偏順' : v <= -1.5 ? '偏緩' : '看你怎麼做' };
}
/** 今天落在八十一首的哪一首：由冬至時刻起，四日半一首 */
export function xuanDay(now, solstice) { const d = (now - solstice) / 864e5, i = Math.min(80, Math.floor(d / 4.5)), k = Math.min(9, Math.floor((d - i * 4.5) * 2) + 1); return { i: i + 1, name: XUAN[i][0], head: XUAN[i][1], plain: XUAN[i][3], zan: ZAN[k - 1], t: XUAN[i][2][k - 1] }; }
