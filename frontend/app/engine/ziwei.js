// 紫微斗數：安星採 iztro（MIT），這裡只做設定、整理與時辰比對。
import { BRANCHES } from './core.js';
const A = () => globalThis.iztro.astro;
export const timeIndex = (h) => h === 23 ? 12 : Math.floor((h + 1) / 2);
const FULL = { 官祿: '官祿宮', 僕役: '交友宮', 命宮: '命宮' };
export const palaceName = (n) => FULL[n] || n + '宮';

export function ziwei(chart, hourIdx = null) {
  if (chart.unknown && hourIdx === null) return null;
  const u = chart.used, b = chart.input, zi = b.zi === 'zi23' ? 'forward' : 'current';
  A().config({ yearDivide: 'normal', horoscopeDivide: 'normal', dayDivide: zi });
  const a = A().bySolar(`${u.y}-${u.m}-${u.d}`, hourIdx ?? timeIndex(u.h), b.sex, true, 'zh-TW');
  const palaces = a.palaces.map((p) => ({
    name: palaceName(p.name), branch: p.earthlyBranch, stem: p.heavenlyStem, body: p.isBodyPalace, range: p.decadal.range,
    major: p.majorStars.map(star), minor: p.minorStars.map(star), adj: p.adjectiveStars.map((x) => x.name),
  }));
  return { raw: a, palaces, lunar: a.lunarDate, ju: a.fiveElementsClass, soul: a.soul, bodyStar: a.body, get: (n) => palaces.find((p) => p.name === n) };
}
const star = (s) => ({ n: s.name, b: s.brightness || '', m: s.mutagen || '' });
export const starText = (s) => s.n + (s.b ? `(${s.b})` : '') + (s.m ? `化${s.m}` : '');
/** 一宮的主星；空宮借對宮 */
export function majors(z, name) {
  const p = z.get(name); if (p.major.length) return { p, stars: p.major, borrowed: false };
  const o = z.palaces.find((x) => x.branch === BRANCHES[(BRANCHES.indexOf(p.branch) + 6) % 12]);
  return { p, stars: o.major, borrowed: true };
}
/** 大限、流年、流月、流日各落在本命哪一宮，並列出該層四化 */
export function flow(z, w) {
  const h = z.raw.horoscope(`${w.y}-${w.m}-${w.d}`, 6), out = {};
  for (const [k, zh] of [['decadal', '大限'], ['yearly', '流年'], ['monthly', '流月'], ['daily', '流日']]) {
    const x = h[k]; if (!x || x.index < 0) continue;
    const hua = ['祿', '權', '科', '忌'].map((m, i) => ({ m, star: x.mutagen[i], at: z.palaces.find((p) => [...p.major, ...p.minor].some((s) => s.n === x.mutagen[i]))?.name || null }));
    out[k] = { zh, palace: z.palaces[x.index].name, stem: x.heavenlyStem, branch: x.earthlyBranch, hua, names: x.palaceNames.map(palaceName) };
  }
  return out;
}
