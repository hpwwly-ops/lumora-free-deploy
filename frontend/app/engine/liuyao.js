// 六爻（納甲）與梅花易數。卦由擲錢或數字決定，裝卦全部由程式計算。
import { BRANCHES, STEMS, SE, BE, ELEMENTS, generates, controls, mod, voids, CHONG, HE6 } from './core.js';
// 三爻由下往上，1 陽 0 陰
export const TRI = { 乾:'111',兌:'110',離:'101',震:'100',巽:'011',坎:'010',艮:'001',坤:'000' };
const TRI_BY = Object.fromEntries(Object.entries(TRI).map(([k, v]) => [v, k]));
export const TRI_E = { 乾:'金',兌:'金',離:'火',震:'木',巽:'木',坎:'水',艮:'土',坤:'土' };
export const TRI_IMG = { 乾:'天',兌:'澤',離:'火',震:'雷',巽:'風',坎:'水',艮:'山',坤:'地' };
// 上卦在列、下卦在欄，順序 乾兌離震巽坎艮坤
const ORD = [...'乾兌離震巽坎艮坤'];
const NAMES = `乾為天 天澤履 天火同人 天雷無妄 天風姤 天水訟 天山遯 天地否
澤天夬 兌為澤 澤火革 澤雷隨 澤風大過 澤水困 澤山咸 澤地萃
火天大有 火澤睽 離為火 火雷噬嗑 火風鼎 火水未濟 火山旅 火地晉
雷天大壯 雷澤歸妹 雷火豐 震為雷 雷風恆 雷水解 雷山小過 雷地豫
風天小畜 風澤中孚 風火家人 風雷益 巽為風 風水渙 風山漸 風地觀
水天需 水澤節 水火既濟 水雷屯 水風井 坎為水 水山蹇 水地比
山天大畜 山澤損 山火賁 山雷頤 山風蠱 山水蒙 艮為山 山地剝
地天泰 地澤臨 地火明夷 地雷復 地風升 地水師 地山謙 坤為地`.split('\n').map((r) => r.split(' '));
export const hexName = (up, low) => NAMES[ORD.indexOf(up)][ORD.indexOf(low)];
// 納甲：內卦三爻、外卦三爻
const NAJIA = { 乾:['甲子甲寅甲辰','壬午壬申壬戌'], 坤:['乙未乙巳乙卯','癸丑癸亥癸酉'], 震:['庚子庚寅庚辰','庚午庚申庚戌'], 巽:['辛丑辛亥辛酉','辛未辛巳辛卯'],
  坎:['戊寅戊辰戊午','戊申戊戌戊子'], 離:['己卯己丑己亥','己酉己未己巳'], 艮:['丙辰丙午丙申','丙戌丙子丙寅'], 兌:['丁巳丁卯丁丑','丁亥丁酉丁未'] };
const flip = (s, idx) => [...s].map((c, i) => idx.includes(i) ? (c === '1' ? '0' : '1') : c).join('');
const SHI = [6, 1, 2, 3, 4, 5, 4, 3], GEN = ['本宮', '一世', '二世', '三世', '四世', '五世', '遊魂', '歸魂'];
const SEQ = [[], [0], [0, 1], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 4], [4]];
const PALACE = {};
for (const g of ORD) SEQ.forEach((ix, i) => { PALACE[flip(TRI[g] + TRI[g], ix)] = { palace: g, gen: i }; });
export const hexInfo = (bits) => { const low = TRI_BY[bits.slice(0, 3)], up = TRI_BY[bits.slice(3)], { palace, gen } = PALACE[bits]; return { bits, up, low, name: hexName(up, low), palace, gen: GEN[gen], shi: SHI[gen], ying: (SHI[gen] + 2) % 6 + 1 }; };
export const najia = (bits) => { const i = hexInfo(bits); return [0, 1, 2, 3, 4, 5].map((k) => NAJIA[k < 3 ? i.low : i.up][k < 3 ? 0 : 1].slice((k % 3) * 2, (k % 3) * 2 + 2)); };
export const kin = (pal, b) => { const a = TRI_E[pal], e = BE[b]; return a === e ? '兄弟' : generates(a, e) ? '子孫' : controls(a, e) ? '妻財' : controls(e, a) ? '官鬼' : '父母'; };
const BEASTS = ['青龍', '朱雀', '勾陳', '螣蛇', '白虎', '玄武'];
const beast0 = (s) => ({ 甲:0,乙:0,丙:1,丁:1,戊:2,己:3,庚:4,辛:4,壬:5,癸:5 })[s];

/** lines：由初爻到上爻，6 老陰、7 少陽、8 少陰、9 老陽 */
export function liuyao(lines, monthGz, dayGz) {
  const bits = lines.map((v) => v % 2).join(''), moved = lines.map((v, i) => (v === 6 || v === 9 ? i : -1)).filter((i) => i >= 0);
  const a = hexInfo(bits), cBits = flip(bits, moved), c = hexInfo(cBits), na = najia(bits), nc = najia(cBits), pure = najia(TRI[a.palace] + TRI[a.palace]);
  const vo = voids(dayGz), b0 = beast0(dayGz[0]);
  const yao = lines.map((v, i) => ({ i: i + 1, yang: v % 2 === 1, moving: moved.includes(i), gz: na[i], kin: kin(a.palace, na[i][1]), e: BE[na[i][1]], beast: BEASTS[(b0 + i) % 6],
    shi: a.shi === i + 1, ying: a.ying === i + 1, void: vo.includes(na[i][1]), to: moved.includes(i) ? { gz: nc[i], kin: kin(a.palace, nc[i][1]) } : null }));
  const present = new Set(yao.map((y) => y.kin));
  ['父母', '兄弟', '妻財', '官鬼', '子孫'].filter((k) => !present.has(k)).forEach((k) => { const i = pure.findIndex((g) => kin(a.palace, g[1]) === k); if (i >= 0) yao[i].hide = { gz: pure[i], kin: k }; });
  return { kind: '六爻', lines, hex: a, to: moved.length ? c : null, yao, moved: moved.map((i) => i + 1), month: monthGz, day: dayGz, voids: vo };
}
export const toss = () => { const r = new Uint8Array(3); crypto.getRandomValues(r); return r.reduce((s, x) => s + (x & 1 ? 3 : 2), 0); };

export const ASK = { work: ['官鬼', '工作、名位'], money: ['妻財', '錢財、買賣'], love: ['', '感情'], exam: ['父母', '考試、文書、合約、房屋'], self: ['世', '自己的狀況'], people: ['應', '對方、合作對象'], child: ['子孫', '晚輩、寵物'] };
const LINE = ['初', '二', '三', '四', '五', '上'];
/** 依用神旺衰給出傾向，每一分都有出處 */
export function judge(g, topic, sex) {
  const want = topic === 'love' ? (sex === '女' ? '官鬼' : '妻財') : ASK[topic][0];
  const mB = g.month[1], dB = g.day[1], mE = BE[mB], dE = BE[dB];
  let y = want === '世' ? g.yao.find((x) => x.shi) : want === '應' ? g.yao.find((x) => x.ying) : null, hidden = false;
  if (!y) {
    const c = g.yao.filter((x) => x.kin === want);
    y = c.sort((a, b) => (b.moving - a.moving) || (b.shi - a.shi) || (a.void - b.void))[0];
    if (!y) { const h = g.yao.find((x) => x.hide?.kin === want); hidden = true; y = { ...h, gz: h.hide.gz, e: BE[h.hide.gz[1]], kin: want, moving: false, to: null, void: g.voids.includes(h.hide.gz[1]), over: h }; }
  }
  const b = y.gz[1], e = y.e, why = []; const add = (p, t) => why.push({ p, t });
  const label = `用神${y.kin}${y.gz}${hidden ? `伏在${LINE[y.i - 1]}爻下` : `在${LINE[y.i - 1]}爻`}`;
  if (mB === b) add(3, `臨月建${mB}，當令有力`); else if (CHONG[mB + b]) add(-3, `月建${mB}沖，逢月破`);
  else if (mE === e) add(2, `月建${mB}同氣，得月令扶`); else if (generates(mE, e)) add(2, `月建${mB}來生`); else if (controls(mE, e)) add(-2, `月建${mB}來剋`); else if (generates(e, mE)) add(-1, `洩氣於月建${mB}`); else add(-1, `月令${mB}時節偏弱`);
  if (dB === b) add(3, `臨日辰${dB}`); else if (HE6[dB + b]) add(1, `日辰${dB}來合`); else if (CHONG[dB + b]) add(y.moving ? -2 : why[0].p > 0 ? 1 : -2, why[0].p > 0 && !y.moving ? `日辰${dB}沖，旺而暗動` : `日辰${dB}沖散`);
  else if (generates(dE, e)) add(2, `日辰${dB}來生`); else if (controls(dE, e)) add(-2, `日辰${dB}來剋`); else if (dE === e) add(1, `日辰${dB}比扶`);
  if (y.void) add(-1, '旬空，事情還沒落實，要等出空');
  if (hidden) { add(-1, '用神不上卦，條件還沒浮出來'); const f = BE[y.over.gz[1]]; if (generates(f, e)) add(1, `飛神${y.over.gz}生伏神`); else if (controls(f, e)) add(-1, `飛神${y.over.gz}剋伏神`); }
  for (const m of g.yao.filter((x) => x.moving && x !== y && x.i !== (hidden ? -1 : y.i))) {
    if (generates(m.e, e)) add(2, `${LINE[m.i - 1]}爻${m.kin}${m.gz}發動來生`); else if (controls(m.e, e)) add(-2, `${LINE[m.i - 1]}爻${m.kin}${m.gz}發動來剋`);
  }
  if (y.to) { const te = BE[y.to.gz[1]]; if (generates(te, e)) add(2, `動而回頭生（化${y.to.gz}）`); else if (controls(te, e)) add(-3, `動而回頭剋（化${y.to.gz}）`); else if (CHONG[y.to.gz[1] + b]) add(-1, `化出反沖（${y.to.gz}）`); else if (te === e && y.to.gz[1] !== b) add(ADV[b] === y.to.gz[1] ? 1 : ADV[y.to.gz[1]] === b ? -1 : 0, ADV[b] === y.to.gz[1] ? '化進神' : '化退神'); }
  const sum = why.reduce((s, x) => s + x.p, 0);
  const lean = sum >= 4 ? '偏成' : sum >= 1 ? '可為，要加把勁' : sum >= -2 ? '未定，先看條件' : '偏難，先緩';
  const w = []; if (y.void) w.push(`${b}日出空填實`); if (CHONG[mB + b]) w.push(`出${mB}月之後`); w.push(y.moving ? `動爻逢合或逢值：${Object.keys(HE6).find((k) => k[0] === b)[1]}日、${b}日` : `靜爻逢值或逢沖：${b}日、${Object.keys(CHONG).find((k) => k[0] === b)[1]}日`);
  return { want: y.kin, label, sum, lean, why: why.filter((x) => x.p), when: w, y };
}
const ADV = { 寅:'卯', 巳:'午', 申:'酉', 亥:'子', 丑:'辰', 辰:'未', 未:'戌', 戌:'丑' };

/** 梅花：上卦數、下卦數、動爻數（一般由年月日、時或報數而來） */
export function meihua(up, low, mv, how) {
  const T = [...'坤乾兌離震巽坎艮'], U = T[mod(up, 8)], L = T[mod(low, 8)], k = mod(mv, 6) || 6, bits = TRI[L] + TRI[U];
  const mid = bits.slice(1, 4) + bits.slice(2, 5), chg = flip(bits, [k - 1]);
  const bodyUp = k <= 3, body = bodyUp ? U : L, use = bodyUp ? L : U, rel = (x) => { const a = TRI_E[body], e = TRI_E[x]; return a === e ? ['比和', 1] : generates(e, a) ? ['生體', 2] : generates(a, e) ? ['體生', -1] : controls(a, e) ? ['體剋', 1] : ['剋體', -2]; };
  const h = hexInfo(bits), m = hexInfo(mid), c = hexInfo(chg), useC = bodyUp ? c.low : c.up;
  const parts = [['起始（用卦）', use], ['過程（互卦）', m.low], ['過程（互卦）', m.up], ['結果（變卦）', useC]].map(([w, t]) => ({ w, t, e: TRI_E[t], rel: rel(t)[0], p: rel(t)[1] }));
  const sum = parts[0].p * 1.5 + (parts[1].p + parts[2].p) / 2 + parts[3].p * 1.5;
  return { kind: '梅花', how, hex: h, mid: m, to: c, moving: k, body, bodyE: TRI_E[body], use, useE: TRI_E[use], parts, sum, lean: sum >= 3 ? '偏成' : sum >= .5 ? '可為，要加把勁' : sum >= -2 ? '未定，先看條件' : '偏難，先緩' };
}
