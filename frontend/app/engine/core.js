// 干支、五行、十神、刑沖合害：全部是固定規則表，不經過模型。
export const STEMS = [...'甲乙丙丁戊己庚辛壬癸'];
export const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥'];
export const ELEMENTS = [...'木火土金水'];
export const SE = { 甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水' };
export const BE = { 子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水' };
export const ANIMAL = Object.fromEntries(BRANCHES.map((b, i) => [b, [...'鼠牛虎兔龍蛇馬羊猴雞狗豬'][i]]));
export const HIDDEN = { 子:'癸',丑:'己癸辛',寅:'甲丙戊',卯:'乙',辰:'戊乙癸',巳:'丙庚戊',午:'丁己',未:'己丁乙',申:'庚壬戊',酉:'辛',戌:'戊辛丁',亥:'壬甲' };
const NAYIN = '海中金 爐中火 大林木 路旁土 劍鋒金 山頭火 澗下水 城頭土 白蠟金 楊柳木 泉中水 屋上土 霹靂火 松柏木 長流水 沙中金 山下火 平地木 壁上土 金箔金 覆燈火 天河水 大驛土 釵釧金 桑柘木 大溪水 沙中土 天上火 石榴木 大海水'.split(' ');

export const mod = (n, m) => ((n % m) + m) % m;
export const gz = (i) => STEMS[mod(i, 10)] + BRANCHES[mod(i, 12)];
export const gzIndex = (s) => { const a = STEMS.indexOf(s[0]), b = BRANCHES.indexOf(s[1]); return mod(6 * a - 5 * b, 60); };
export const yang = (s) => STEMS.indexOf(s) % 2 === 0;
export const nayin = (p) => NAYIN[Math.floor(gzIndex(p) / 2)];
export const voids = (p) => { const s = gzIndex(p) - STEMS.indexOf(p[0]); return BRANCHES[mod(s + 10, 12)] + BRANCHES[mod(s + 11, 12)]; };
export const generates = (a, b) => ELEMENTS[(ELEMENTS.indexOf(a) + 1) % 5] === b;
export const controls = (a, b) => ELEMENTS[(ELEMENTS.indexOf(a) + 2) % 5] === b;

/** 以 me 為我，other 是什麼十神 */
export function tenGod(me, other) {
  const a = SE[me], b = SE[other], same = yang(me) === yang(other);
  if (a === b) return same ? '比肩' : '劫財';
  if (generates(a, b)) return same ? '食神' : '傷官';
  if (controls(a, b)) return same ? '偏財' : '正財';
  if (controls(b, a)) return same ? '七殺' : '正官';
  return same ? '偏印' : '正印';
}
export const GROUP = { 比肩:'比劫',劫財:'比劫',食神:'食傷',傷官:'食傷',偏財:'財星',正財:'財星',七殺:'官殺',正官:'官殺',偏印:'印星',正印:'印星' };

const pairs = (s) => { const m = {}; s.split(' ').forEach((p) => { m[p[0] + p[1]] = m[p[1] + p[0]] = p.slice(2) || true; }); return m; };
export const STEM_HE = pairs('甲己土 乙庚金 丙辛水 丁壬木 戊癸火');
export const STEM_CHONG = pairs('甲庚 乙辛 丙壬 丁癸');
export const HE6 = pairs('子丑土 寅亥木 卯戌火 辰酉金 巳申水 午未土');
export const CHONG = pairs('子午 丑未 寅申 卯酉 辰戌 巳亥');
export const HAI = pairs('子未 丑午 寅巳 卯辰 申亥 酉戌');
const XING = pairs('寅巳 巳申 寅申 丑戌 戌未 丑未 子卯');
const SELF_XING = '辰午酉亥';
export const SANHE = { 水:'申子辰', 木:'亥卯未', 火:'寅午戌', 金:'巳酉丑' };
export const SANHUI = { 水:'亥子丑', 木:'寅卯辰', 火:'巳午未', 金:'申酉戌' };

/** 兩支之間的關係，由重到輕 */
export function branchRel(a, b) {
  const r = [];
  if (CHONG[a + b]) r.push({ t: '六沖', k: 'chong' });
  if (HE6[a + b]) r.push({ t: '六合', k: 'he', e: HE6[a + b] });
  for (const [e, g] of Object.entries(SANHE)) {
    if (a !== b && g.includes(a) && g.includes(b)) r.push(a === g[1] || b === g[1] ? { t: '半三合', k: 'banhe', e } : { t: '拱合', k: 'gong', e });
  }
  if (XING[a + b]) r.push({ t: '相刑', k: 'xing' });
  if (a === b && SELF_XING.includes(a)) r.push({ t: '自刑', k: 'xing' });
  else if (a === b) r.push({ t: '伏吟', k: 'same' });
  if (HAI[a + b]) r.push({ t: '相害', k: 'hai' });
  return r;
}

/** 五虎遁：年干起月干；五鼠遁：日干起時干 */
export const monthPillar = (yearStem, branch) => { const n = mod(BRANCHES.indexOf(branch) - 2, 12); return STEMS[mod((STEMS.indexOf(yearStem) % 5) * 2 + 2 + n, 10)] + branch; };
export const hourStem = (dayStem, branch) => STEMS[mod((STEMS.indexOf(dayStem) % 5) * 2 + BRANCHES.indexOf(branch), 10)];

/** 儒略日數（正午），日柱直接由日數推得 */
export function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
export const dayPillar = (y, m, d) => gz(jdn(y, m, d) + 49);
export const pad = (n) => String(n).padStart(2, '0');
