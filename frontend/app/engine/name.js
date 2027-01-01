// 姓名：熊崎式五格（康熙筆畫）、英文字母數、網名。名字只當線索，不當命運。
import { ST, SC } from '../data/strokes.js';
import { ELEMENTS, generates, controls } from './core.js';
const NUM = { 一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10 };
const TW = {}; for (let i = 0; i < SC.length; i += 2) TW[SC[i]] = SC[i + 1];
export const strokes = (ch) => NUM[ch] || (() => { const i = ch.codePointAt(0) - 0x4e00; if (i < 0 || i >= ST.length) return 0; return ST[i] === '~' ? 52 : ST.charCodeAt(i) - 40; })();
const TWO = '歐陽 司馬 上官 諸葛 司徒 東方 夏侯 皇甫 尉遲 公孫 慕容 長孫 宇文 鮮于 令狐 端木 南宮 范姜 張簡 軒轅 東郭 西門 獨孤 第五 司空 呼延 申屠 太史 公羊 澹臺 歸海 百里'.split(' ');
const E5 = (n) => '水木木火火土土金金水'[n % 10];
const GOOD = [1,3,5,6,7,8,11,13,15,16,17,18,21,23,24,25,29,31,32,33,35,37,39,41,45,47,48,52,57,61,63,65,67,68,81], HALF = [26,27,30,38,40,42,50,51,53,55,58,71,73,75,77,78];
const THEME = { 木: '成長、規劃、向外伸展', 火: '表達、熱度、被看見', 土: '承擔、穩定、可靠', 金: '決斷、標準、收斂', 水: '彈性、思考、流動' };
const lv = (n) => { const k = n > 81 ? (n - 1) % 80 + 1 : n; return GOOD.includes(k) ? '順' : HALF.includes(k) ? '平' : '留意'; };
export const isCJK = (s) => /^[\u4e00-\u9fa5]{2,5}$/.test(s);
export function wuge(full, compound) {
  const ch = [...full], note = [], conv = ch.map((c) => { const t = TW[c]; if (t && t !== c) { note.push(`「${c}」以正體「${t}」計算`); return t; } return c; });
  const two = compound ?? (ch.length > 2 && TWO.includes(conv.slice(0, 2).join(''))), s = conv.map(strokes); if (s.some((x) => !x)) return null;
  const sur = s.slice(0, two ? 2 : 1), giv = s.slice(two ? 2 : 1); if (!giv.length) return null;
  const sum = (a) => a.reduce((x, y) => x + y, 0), one = giv.length === 1;
  const v = { 天格: two ? sum(sur) : sur[0] + 1, 人格: sur[sur.length - 1] + giv[0], 地格: one ? giv[0] + 1 : sum(giv), 總格: sum(s) };
  v.外格 = two ? (one ? sur[0] + 1 : v.總格 - v.人格) : (one ? 2 : v.總格 - v.人格 + 1);
  const see = { 天格: '姓氏帶來的底色', 人格: '主要性格和做事方式', 地格: '早年與根基', 外格: '對外的樣子', 總格: '整體走向' };
  const g = ['天格', '人格', '地格', '外格', '總格'].map((k) => ({ k, n: v[k], e: E5(v[k]), lv: lv(v[k]), see: see[k], t: THEME[E5(v[k])] }));
  const rel = (a, b) => a === b ? '同類相助' : generates(a, b) ? `${a}生${b}` : generates(b, a) ? `${b}生${a}` : controls(a, b) ? `${a}剋${b}` : `${b}剋${a}`, [t, r, d] = g.map((x) => x.e);
  return { chars: conv.map((c, i) => ({ c, n: s[i] })), two, grids: g, three: { es: t + r + d, a: rel(t, r), b: rel(r, d), smooth: !/剋/.test(rel(t, r) + rel(r, d)) }, note };
}
/** 名字的五行跟命盤需要的五行對照 */
export function suits(w, c) { const need = c.fav.good, have = [w.grids[1].e, w.grids[2].e, w.grids[4].e], hit = [...new Set(have.filter((e) => need.includes(e)))], off = [...new Set(have.filter((e) => c.fav.f && c.fav.f[e] <= -.5))]; return { need, have, hit, off }; }
const L9 = (c) => (c.charCodeAt(0) - 97) % 9 + 1, red = (n, keep = true) => { while (n > 9 && !(keep && [11, 22, 33].includes(n))) n = [...String(n)].reduce((a, b) => a + +b, 0); return n; };
export const reduce = red;
export function letters(s) {
  const a = [...s.normalize('NFD').toLowerCase()].filter((c) => /[a-z]/.test(c)); if (a.length < 2) return null; const v = a.filter((c) => 'aeiou'.includes(c)), k = a.filter((c) => !'aeiou'.includes(c)), t = (x) => red(x.reduce((m, c) => m + L9(c), 0));
  return { all: t(a), soul: v.length ? t(v) : null, face: k.length ? t(k) : null };
}
/** 網名：只描述看得見的字面特徵，規則全部列出，不做人格或心理判定 */
export function handle(s) {
  const o = [], n = [...s].length; const add = (see, t) => o.push({ see, t });
  const d = (s.match(/\d+/g) || []).join(''); if (d) { const r = red(+[...d].reduce((a, b) => a + +b, 0)); add(`有數字 ${d}`, `加總是 ${r}。數字常記著日子或號碼，你可以想想它是哪一天`); }
  if (/[_\-.~·]/.test(s)) add('有分隔符號', '把名字切成幾塊，喜歡有條理、好辨認');
  if (/(.)\1\1/u.test(s)) add('有重複字元', '語氣放大，想讓人一眼記得'); if (/[\u4e00-\u9fa5]/.test(s) && /[a-z]/i.test(s)) add('中文和英文並用', '兩種場合都想用得順');
  if (/月|星|夜|moon|star|night|luna/i.test(s)) add('夜空意象', '安靜、有距離的美感，適合獨處時用的帳號'); if (/日|陽|光|sun|light|shine/i.test(s)) add('光的意象', '想帶給人明亮的第一印象'); if (/水|海|雨|雪|river|sea|ocean|rain|snow/i.test(s)) add('水的意象', '柔軟、會流動，適合分享心情或創作');
  if (/山|木|樹|花|草|林|leaf|tree|wood|flower/i.test(s)) add('草木意象', '慢慢長的感覺，適合長期經營的內容'); if (/王|神|帝|king|queen|lord|boss|god/i.test(s)) add('稱號意象', '氣勢先出來，適合要帶頭或競技的場合'); if (/貓|狗|熊|兔|cat|dog|bear|bunny|fox/i.test(s)) add('動物意象', '親近、好聊，陌生人比較敢開口');
  if (n <= 3) add(`只有 ${n} 個字`, '短而好記'); else if (n >= 12) add(`長達 ${n} 個字`, '資訊多，別人要花時間才記得住'); const l = letters(s); if (l) add(`字母合計 ${l.all}`, '可以對照下面的生命數字');
  return o.length ? o : [{ see: '字面很單純', t: '沒有明顯意象，別人會從你說的話認識你' }];
}
