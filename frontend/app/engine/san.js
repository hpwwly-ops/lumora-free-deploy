// 三式：奇門遁甲（時家、拆補、轉盤）、大六壬（九宗門、涉害數剋）、太乙神數（太乙統宗，年計與月計）。
import { STEMS, BRANCHES, SE, BE, gz, gzIndex, mod, voids, generates, controls, CHONG, HE6 } from './core.js';
const HORSE = { 申:'寅',子:'寅',辰:'寅',寅:'申',午:'申',戌:'申',亥:'巳',卯:'巳',未:'巳',巳:'亥',酉:'亥',丑:'亥' };
const at = (a, x) => a.indexOf(x);
/* ───── 奇門 ───── */
const JU = { 冬至:'174',小寒:'285',大寒:'396',立春:'852',雨水:'963',驚蟄:'174',春分:'396',清明:'417',穀雨:'528',立夏:'417',小滿:'528',芒種:'639',夏至:'936',小暑:'825',大暑:'714',立秋:'258',處暑:'147',白露:'936',秋分:'714',寒露:'693',霜降:'582',立冬:'693',小雪:'582',大雪:'471' };
const YIN = '夏至小暑大暑立秋處暑白露秋分寒露霜降立冬小雪大雪', RING = [1, 8, 3, 4, 9, 2, 7, 6], STAR = { 1:'天蓬',8:'天任',3:'天沖',4:'天輔',9:'天英',2:'天芮',7:'天柱',6:'天心',5:'天禽' }, DOOR = { 1:'休門',8:'生門',3:'傷門',4:'杜門',9:'景門',2:'死門',7:'驚門',6:'開門' }, GOD = '值符 螣蛇 太陰 六合 白虎 玄武 九地 九天'.split(' ');
export const GE = { 1:'水',2:'土',3:'木',4:'木',5:'土',6:'金',7:'金',8:'土',9:'火' }, DIR = { 1:'北',2:'西南',3:'東',4:'東南',5:'中',6:'西北',7:'西',8:'東北',9:'南' }, GUA9 = { 1:'坎',2:'坤',3:'震',4:'巽',5:'中',6:'乾',7:'兌',8:'艮',9:'離' };
const BP = { 子:1,丑:8,寅:8,卯:3,辰:4,巳:4,午:9,未:2,申:2,酉:7,戌:6,亥:6 }, DE = { 休門:'水',生門:'土',傷門:'木',杜門:'木',景門:'火',死門:'土',驚門:'金',開門:'金' };
const DV = { 休門:[2,'休息、談和、見人'],生門:[2,'求財、開始、養育'],傷門:[-1,'競爭、催討，容易碰傷和氣'],杜門:[0,'收著、保密、暫時堵住'],景門:[1,'文書、曝光、考試'],死門:[-2,'停住、收尾，不宜開新的'],驚門:[-1,'口舌、驚擾'],開門:[2,'開張、談事、公開'] };
const SV = { 天輔:2,天禽:2,天心:2,天沖:1,天任:1,天英:0,天柱:-1,天蓬:-1,天芮:-1 }, GV = { 值符:[1,'有人罩'],螣蛇:[-1,'變來變去'],太陰:[1,'暗中有助'],六合:[1,'談得攏'],白虎:[-1,'硬碰硬'],玄武:[-1,'有話沒說清楚'],九地:[0,'慢、穩'],九天:[1,'可以放大、走遠'] };
export function qimen(day, hour, term) {
  const di = gzIndex(day), fu = gz(di - di % 5), yuan = '子午卯酉'.includes(fu[1]) ? 0 : '寅申巳亥'.includes(fu[1]) ? 1 : 2, yin = YIN.includes(term), ju = +JU[term][yuan], step = (n, k) => mod(n - 1 + (yin ? -k : k), 9) + 1, home = (p) => (p === 5 ? 2 : p);
  const earth = {}; [...'戊己庚辛壬癸丁丙乙'].forEach((s, k) => { earth[step(ju, k)] = s; }); const where = (s) => +Object.keys(earth).find((p) => earth[p] === s);
  const hi = gzIndex(hour), n = hi % 10, head = gz(hi - n), yi = '戊己庚辛壬癸'[Math.floor(hi / 10)], p0 = where(yi), hs = hour[0] === '甲' ? yi : hour[0], ps = home(where(hs)), pd = home(step(p0, n)), a = at(RING, home(p0)), sR = at(RING, ps) - a, dR = at(RING, pd) - a, dirR = yin ? -1 : 1;
  const pal = {}; RING.forEach((p, i) => { const sh = RING[mod(i - sR, 8)], dh = RING[mod(i - dR, 8)], gk = mod((i - at(RING, ps)) * dirR, 8); pal[p] = { p, dir: DIR[p], gua: GUA9[p], e: GE[p], earth: earth[p] + (p === 2 ? earth[5] : ''), star: STAR[sh], sky: earth[sh] + (sh === 2 ? earth[5] : ''), qin: sh === 2, door: DOOR[dh], god: GOD[gk] }; });
  const vo = voids(hour), ma = HORSE[hour[1]];
  for (const q of Object.values(pal)) { q.void = [...vo].some((b) => BP[b] === q.p); q.horse = BP[ma] === q.p; const de = DE[q.door]; q.press = controls(de, q.e); }
  return { kind: '奇門', title: `${yin ? '陰' : '陽'}遁${ju}局`, term, yuan: '上中下'[yuan], yin, ju, day, hour, head: head + yi, zf: STAR[p0], zs: DOOR[home(p0)], zfP: ps, zsP: pd, earth, pal, vo, ma };
}
const QWANT = { work: ['開門', '工作看開門'], money: ['生門', '錢財看生門'], love: ['六合', '感情看六合'], exam: ['景門', '文書考試看景門'], people: ['hour', '對方看時干'], child: ['休門', '晚輩看休門'], self: ['day', '自己看日干'] };
export function readQimen(q, topic) {
  const L = Object.values(q.pal), sp = (g) => { const s = g[0] === '甲' ? '戊己庚辛壬癸'[Math.floor(gzIndex(g) / 10)] : g[0]; return L.find((x) => x.sky.includes(s)); }, me = sp(q.day), w = QWANT[topic] || QWANT.self, u = w[0] === 'hour' ? sp(q.hour) : w[0] === 'day' ? me : L.find((x) => x.door === w[0] || x.god === w[0]), why = [], add = (p, t) => why.push({ p, t });
  if (w[0] !== u.door) add(DV[u.door][0], `${u.door}：${DV[u.door][1]}`); // 本來就以這個門為準時，不重複加分
  add(SV[u.star], `${u.star}星`); add(GV[u.god][0], `${u.god}：${GV[u.god][1]}`); for (const s of '乙丙丁') if (u.sky.includes(s)) add(1, `得${s}奇`);
  if (u.void) add(-2, '落空亡，還沒落實'); if (u.horse) add(0, '有驛馬，會動得快'); if (u.press) add(-1, `${u.door}剋所在的宮，門迫，做起來費力`);
  if (u !== me) { const a = u.e, b = me.e; generates(a, b) ? add(2, `這件事的宮位生你的宮位`) : generates(b, a) ? add(-1, `你要為這件事付出`) : controls(a, b) ? add(-2, `這件事壓著你`) : controls(b, a) ? add(1, `你管得住這件事`) : add(1, `這件事和你同氣`); }
  const sum = why.reduce((s, x) => s + x.p, 0), good = L.filter((x) => ['開門', '休門', '生門'].includes(x.door) && !x.void).sort((a, b) => SV[b.star] + GV[b.god][0] + /[乙丙丁]/.test(b.sky) - SV[a.star] - GV[a.god][0] - /[乙丙丁]/.test(a.sky));
  return { u, me, label: w[1], door: DV[u.door][1], sum, why: why.filter((x) => x.p), lean: sum >= 4 ? '偏成' : sum >= 1 ? '可為，要加把勁' : sum >= -2 ? '未定，先看條件' : '偏難，先緩', dir3: sum >= 2 ? 1 : sum <= -2 ? -1 : 0, good, avoid: L.filter((x) => ['死門', '驚門'].includes(x.door)).map((x) => x.dir) };
}
/* ───── 六壬 ───── */
const JIANG = [['雨水', '亥', '登明'], ['春分', '戌', '河魁'], ['穀雨', '酉', '從魁'], ['小滿', '申', '傳送'], ['夏至', '未', '小吉'], ['大暑', '午', '勝光'], ['處暑', '巳', '太乙'], ['秋分', '辰', '天罡'], ['霜降', '卯', '太沖'], ['小雪', '寅', '功曹'], ['冬至', '丑', '大吉'], ['大寒', '子', '神后']];
const TERMS = Object.keys(JU); // 冬至起
export const jiangOf = (term) => { let i = at(TERMS, term); if (i % 2) i--; return JIANG.find((x) => x[0] === TERMS[i]); };
const JI = { 甲:'寅',乙:'辰',丙:'巳',丁:'未',戊:'巳',己:'未',庚:'申',辛:'戌',壬:'亥',癸:'丑' }, NOBLE = { 甲:'丑未',戊:'丑未',庚:'丑未',乙:'子申',己:'子申',丙:'亥酉',丁:'亥酉',壬:'巳卯',癸:'巳卯',辛:'午寅' }, GEN = '貴人 螣蛇 朱雀 六合 勾陳 青龍 天空 白虎 太常 玄武 太陰 天后'.split(' ');
const GM = { 貴人:[1,'有人幫、有面子'],螣蛇:[-1,'心慌、虛驚'],朱雀:[-1,'口舌、文書'],六合:[1,'談得攏、有媒介'],勾陳:[-1,'拖住、糾纏'],青龍:[1,'喜事、錢財'],天空:[-1,'說了不算、落空'],白虎:[-1,'急、衝突'],太常:[1,'衣食、安穩'],玄武:[-1,'不明、暗中'],太陰:[0,'私下、細水長流'],天后:[1,'柔軟、女性貴人'] };
const B = (i) => BRANCHES[mod(i, 12)], bi = (b) => at(BRANCHES, b), isY = (x) => (STEMS.includes(x) ? at(STEMS, x) : bi(x)) % 2 === 0, E = (x) => SE[x] || BE[x], ke = (a, b) => controls(E(a), E(b));
export function liuren(day, hour, term, jiang = jiangOf(term)) {
  const d = day[0], z = day[1], off = bi(jiang[1]) - bi(hour[1]), sky = (g) => B(bi(g) + off), gr = JI[d], un = (s) => B(bi(s) - off);
  const k1 = sky(gr), k2 = sky(k1), k3 = sky(z), k4 = sky(k3), ks = [[k1, d], [k2, k1], [k3, z], [k4, k3]], pass = (x) => [x, sky(x), sky(sky(x))], uniq = (a) => [...new Set(a)];
  const zei = uniq(ks.filter(([u, l]) => ke(l, u)).map((k) => k[0])), kes = uniq(ks.filter(([u, l]) => ke(u, l)).map((k) => k[0])), y = isY(d);
  // 涉害：從所臨地盤順行回本家，逐位數受剋（賊）或剋下（剋），寄干同算
  const inG = (b) => STEMS.filter((s) => JI[s] === b), depth = (x, down) => { let n = 0; for (let i = bi(un(x)); ; i++) { const b = B(i); if (b === x) break; for (const t of [b, ...inG(b)]) if (down ? ke(t, x) : ke(x, t)) n++; } return n; };
  const choose = (c, down, name) => { if (c.length === 1) return [c[0], name]; const same = c.filter((x) => isY(x) === y); if (same.length === 1) return [same[0], '知一']; const s = same.length ? same : c, dp = s.map((x) => [x, depth(x, down)]), mx = Math.max(...dp.map((a) => a[1])), t = dp.filter((a) => a[1] === mx).map((a) => a[0]); if (t.length === 1) return [t[0], '涉害'];
    const meng = t.filter((x) => '寅申巳亥'.includes(un(x))), zhong = t.filter((x) => '子午卯酉'.includes(un(x))); if (meng.length) return [meng[0], '見機']; if (zhong.length) return [zhong[0], '察微']; return [y ? (t.includes(k1) ? k1 : t[0]) : (t.includes(k3) ? k3 : t[0]), '綴瑕']; };
  const XING = { 子:'卯',卯:'子',寅:'巳',巳:'申',申:'寅',丑:'戌',戌:'未',未:'丑',辰:'辰',午:'午',酉:'酉',亥:'亥' }; let tr, ge; const ba = gr === z, fu = off % 12 === 0, fan = mod(off, 12) === 6;
  if (fu) { const c = zei.length ? zei : kes; let a = c.length ? c[0] : y ? k1 : k3; ge = c.length ? '伏吟' : y ? '伏吟（自任）' : '伏吟（自信）'; const nx = (x) => XING[x]; let b = nx(a) === a ? (a === k1 ? k3 : k1) : nx(a), e = nx(b) === b || nx(b) === a ? CHONGB(b) : nx(b); if (nx(a) !== a && nx(b) === a) e = CHONGB(b); tr = [a, b, e]; }
  else if (zei.length) { const [a, n] = choose(zei, true, '重審'); tr = pass(a); ge = n; }
  else if (kes.length) { const [a, n] = choose(kes, false, '元首'); tr = pass(a); ge = n; }
  else if (fan) { tr = [HORSE[z], k3, k1]; ge = '返吟（無親）'; }
  else if (ba) { const a = y ? B(bi(k1) + 2) : B(bi(k4) - 2); tr = [a, k1, k1]; ge = '八專'; }
  else { const sh = uniq(ks.slice(1).map((k) => k[0])), h = sh.filter((x) => ke(x, d)), t = sh.filter((x) => ke(d, x));
    if (h.length || t.length) { const c = h.length ? h : t, [a] = choose(c, h.length ? false : true, ''); tr = pass(a); ge = h.length ? '遙剋（蒿矢）' : '遙剋（彈射）'; }
    else if (uniq(ks.map((k) => k[0])).length === 3) { const a = y ? sky(JI[HES[d]]) : HEZ(z); tr = [a, k1, k1]; ge = '別責'; }
    else { const a = y ? sky('酉') : un('酉'); tr = y ? [a, k3, k1] : [a, k1, k3]; ge = y ? '昴星（虎視）' : '昴星（掩目）'; } }
  if (fan && (zei.length || kes.length)) ge = '返吟' + (ge === '重審' || ge === '元首' ? '' : `（${ge}）`);
  const dayT = '卯辰巳午未申'.includes(hour[1]), nb = NOBLE[d][dayT ? 0 : 1], ng = un(nb), fw = '亥子丑寅卯辰'.includes(ng), gen = (s) => GEN[mod((bi(un(s)) - bi(ng)) * (fw ? 1 : -1), 12)], vo = voids(day), kin = (b) => { const a = SE[d], e = BE[b]; return a === e ? '兄弟' : generates(a, e) ? '子孫' : controls(a, e) ? '妻財' : controls(e, a) ? '官鬼' : '父母'; }, h0 = gzIndex(day) - at(STEMS, d), dun = (b) => { const i = mod(bi(b) - bi(gz(h0)[1]), 12); return i < 10 ? STEMS[i] : ''; };
  const item = (b) => ({ b, gen: gen(b), kin: kin(b), dun: dun(b), void: vo.includes(b) });
  return { kind: '六壬', title: `${ge}課`, day, hour, term, jiang, ge, ks: ks.map(([u, l]) => ({ u, l, gen: gen(u) })), tr: tr.map(item), plate: BRANCHES.map((g) => ({ g, s: sky(g), gen: gen(sky(g)) })), vo, dayT, nb };
}
const CHONGB = (b) => B(bi(b) + 6), HES = { 甲:'己',己:'甲',乙:'庚',庚:'乙',丙:'辛',辛:'丙',丁:'壬',壬:'丁',戊:'癸',癸:'戊' }, HEZ = (z) => { const g = { 申:'申子辰',子:'子辰申',辰:'辰申子',亥:'亥卯未',卯:'卯未亥',未:'未亥卯',寅:'寅午戌',午:'午戌寅',戌:'戌寅午',巳:'巳酉丑',酉:'酉丑巳',丑:'丑巳酉' }[z]; return g[1]; };
const LWANT = { work: '官鬼', money: '妻財', love: '妻財', exam: '父母', people: '', child: '子孫', self: '' };
export function readLiuren(r, topic, sex) {
  const want = topic === 'love' && sex === '女' ? '官鬼' : LWANT[topic], d = r.day[0], why = [], add = (p, t) => why.push({ p, t }), nm = ['開頭', '中間', '最後'], wt = [1, 1, 2];
  r.tr.forEach((x, i) => { const e = BE[x.b], m = SE[d], p = e === m || generates(e, m) ? 1 : controls(e, m) ? -1 : 0; if (p) add(p * wt[i], `${nm[i]}${x.b}${p > 0 ? '扶助你' : '壓著你'}`); if (x.void) add(i === 2 ? -2 : -1, `${nm[i]}${x.b}落空，還沒成形`); if (GM[x.gen][0]) add(GM[x.gen][0], `${nm[i]}乘${x.gen}：${GM[x.gen][1]}`); });
  const hit = want && r.tr.find((x) => x.kin === want); if (want) add(hit ? 1 : -1, hit ? `要看的${want}有出現在過程裡` : `要看的${want}沒有出現，條件還沒浮上來`);
  const sum = why.reduce((s, x) => s + x.p, 0), last = r.tr[2]; return { want, sum, why, lean: sum >= 4 ? '偏成' : sum >= 1 ? '可為，要加把勁' : sum >= -2 ? '未定，先看條件' : '偏難，先緩', dir3: sum >= 2 ? 1 : sum <= -2 ? -1 : 0, flow: r.tr.map((x, i) => `${nm[i]}是${GM[x.gen][1]}`), when: last.void ? `${last.b}日出空之後` : `${last.b}日或${Object.keys(HE6).find((k) => k[0] === last.b)[1]}日` };
}
/* ───── 太乙 ───── */
const S16 = [...'子丑艮寅卯辰巽巳午未坤申酉戌乾亥'], TG9 = { 乾:1,午:2,艮:3,卯:4,酉:6,坤:7,子:8,巽:9 }, TY = [1, 2, 3, 4, 6, 7, 8, 9], TN = { 1:'乾',2:'離',3:'艮',4:'震',6:'兌',7:'坤',8:'坎',9:'巽' }, WC = [...'申酉戌乾乾亥子丑艮寅卯辰巽巳午未坤坤'], TDIR = { 1:'西北',2:'南',3:'東北',4:'東',6:'西',7:'西南',8:'北',9:'東南' };
const roll = (from, to, x) => S16[mod(at(S16, x) + at(S16, to) - at(S16, from), 16)];
const suan = (x, ty) => { let i = at(S16, x), n = 0; if (TG9[x] === ty) return ty; if (!TG9[x]) n = 1; for (let k = 0; k < 16; k++) { const g = TG9[S16[mod(i + k, 16)]]; if (!g) continue; if (g === ty) break; n += g; } return n; };
const big = (n) => n % 10 || 5, can = (n) => big(n) * 3 % 10 || 5;
/** acc：積年或積月；b：太歲或月建地支 */
export function taiyiBy(acc, b) {
  const k = acc % 72 || 72, ty = TY[Math.floor((k - 1) / 3) % 8], yr = ['理天', '理地', '理人'][(k - 1) % 3], ji = B(2 - bi(b)), wc = WC[(k - 1) % 18], sj = roll(ji, '艮', wc), he = B(1 - bi(b)), ding = roll(he, b, wc), zhu = suan(wc, ty), ke2 = suan(sj, ty), di = suan(ding, ty), g = (x) => TG9[x] || null, ring = TY.slice(0), near = (p, q) => Math.abs(at(RT, p) - at(RT, q)) % 6 === 1 && at(RT, p) !== at(RT, q);
  const tags = []; if (g(sj) === ty) tags.push(['掩', '外面的變動直接蓋到中心，先守再說']); if (g(wc) === ty) tags.push(['囚', '帶頭的自己綁手綁腳']); if (g(wc) && near(g(wc), ty)) tags.push(['迫', '內部壓力靠得很近']); if (g(sj) && near(g(sj), ty)) tags.push(['擊', '外部壓力靠得很近']); if (ty !== 5 && g(wc) !== ty && RT[mod(at(RT, ty) + 4, 8)] === g(sj)) tags.push(['對', '內外正面相對，要先協商']);
  return { k, title: `陽遁${k}局`, ty, tyN: TN[ty], dir: TDIR[ty], yr, ji, wc, sj, he, ding, zhu, ke: ke2, di, zg: big(zhu), zc: can(zhu), kg: big(ke2), kc: can(ke2), tags };
}
const RT = [1, 8, 3, 4, 9, 2, 7, 6];
export const taiyiYear = (y) => ({ y, gz: gz(y - 4), acc: 10153917 + y, ...taiyiBy(10153917 + y, BRANCHES[mod(y - 4, 12)]) });
export function readTaiyi(t) {
  const d = t.zhu - t.ke, side = d > 3 ? 1 : d < -3 ? -1 : 0, long = (n) => n >= 11, odd = (n) => n % 2; return { side, who: side > 0 ? '守住既有的、按原計畫走的一方比較有利' : side < 0 ? '主動改變、從外面進來的一方比較有利' : '守和變差不多，看誰準備得細', pace: long(t.zhu) ? '步調可以放長，適合做需要時間的事' : '步調偏短，先做看得到結果的小段', bal: odd(t.zhu) === odd(t.ke) ? '兩邊的數同奇或同偶，容易僵住，要多留一條溝通的路' : '兩邊的數一奇一偶，還談得來', tags: t.tags };
}
