// 易學：大衍筮法（四營十八變）成卦，依朱熹七條取辭，再看互、錯、綜。
import { YI } from '../data/yi-text.js';
import { TRI, TRI_IMG, hexInfo, hexName } from './liuyao.js';
const BY = Object.fromEntries(YI.map((y) => [y[0], y]));
export const short = (name) => BY[name] ? name : name[1] === '為' ? name[0] : BY[name.slice(2)] ? name.slice(2) : name;
export const text = (bits) => BY[short(hexInfo(bits).name)];
const rand = (n) => { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
/** 一爻三變：分二、掛一、揲四、歸奇。pos(n) 回傳左手拿幾策 */
export function stalkLine(pick = (n) => 1 + rand(4) + 4 * rand(Math.floor((n - 2) / 4) - 1) + 4) {
  let n = 49; const steps = [];
  for (let k = 0; k < 3; k++) { const left = pick(n), right = n - left - 1, a = left % 4 || 4, b = right % 4 || 4, off = right <= 0 ? 1 + a : 1 + a + b; steps.push({ n, left, off }); n -= off; }
  return { v: n / 4, steps };
}
const rev = (b) => [...b].reverse().join(''), neg = (b) => [...b].map((x) => 1 - x).join('');
/** 朱熹《易學啟蒙》：看幾個爻變，決定讀哪一句 */
export function rule(lines) {
  const mv = lines.map((v, i) => (v === 6 || v === 9 ? i : -1)).filter((i) => i >= 0), st = [0, 1, 2, 3, 4, 5].filter((i) => !mv.includes(i)), a = lines.map((v) => v % 2).join(''), b = lines.map((v, i) => (mv.includes(i) ? 1 - (v % 2) : v % 2)).join(''), A = text(a), B = text(b), L = (T, i) => T[2][i];
  const say = { 0: ['六爻都不變，讀本卦卦辭', [A[1]]], 1: ['一爻變，讀本卦那一爻', [L(A, mv[0])]], 2: ['兩爻變，讀本卦兩個變爻，以上面那一爻為主', [L(A, mv[1]), L(A, mv[0])]], 3: ['三爻變，讀本卦和之卦的卦辭，以本卦為主', [A[1], B[1]]], 4: ['四爻變，讀之卦兩個不變的爻，以下面那一爻為主', [L(B, st[0]), L(B, st[1])]], 5: ['五爻變，讀之卦唯一不變的爻', [L(B, st[0])]], 6: A[3] ? ['六爻全變，讀用九或用六', [A[3]]] : ['六爻全變，讀之卦卦辭', [B[1]]] }[mv.length];
  return { mv, a, b, A, B, how: say[0], say: say[1] };
}
const W = [[/元吉|大吉/g, 3], [/無不利/g, 2], [/終吉/g, 2], [/貞吉|吉/g, 2], [/無咎|無悔|悔亡|無眚/g, 1], [/利(涉|見|有|建|用|貞|西南|牝|居|執)/g, 1], [/亨/g, 1], [/無攸利/g, -2], [/不利/g, -1], [/凶/g, -3], [/勿用|不可/g, -1], [/厲/g, -1], [/吝/g, -1], [/眚|災/g, -2], [/有悔|悔/g, -1], [/咎/g, -1]];
/** 只數經文自己的斷語，每一分都指得出是哪個字 */
export function weigh(t) { const why = []; let s = t; for (const [r, p] of W) s = s.replace(r, (m) => { why.push({ p, t: `經文說「${m}」` }); return '□'; }); return { v: why.reduce((a, x) => a + x.p, 0), why }; }
export function yi(lines) {
  const r = rule(lines), m = weigh(r.say[0]), s = r.say[1] ? weigh(r.say[1]) : { v: 0, why: [] }, v = m.v + s.v / 2, H = hexInfo(r.a), pos = (b) => { const h = hexInfo(b); return { bits: b, name: short(h.name), full: h.name, t: text(b)[4], up: TRI_IMG[h.up], low: TRI_IMG[h.low] }; }, mid = r.a.slice(1, 4) + r.a.slice(2, 5);
  return { kind: '易學', lines, ...r, hex: pos(r.a), to: r.mv.length ? pos(r.b) : null, mid: pos(mid), flip: pos(neg(r.a)), turn: pos(rev(r.a)), v, why: [...m.why, ...s.why].slice(0, 5), lean: v >= 2 ? '偏順' : v <= -2 ? '偏緩' : '看你怎麼做', mean: r.A[4], step: (r.mv.length >= 3 ? r.B : r.A)[5], palace: H.palace };
}
