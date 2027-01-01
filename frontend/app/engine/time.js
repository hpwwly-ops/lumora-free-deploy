// 出生地時間 → UTC → 真太陽時。夏令時間由瀏覽器內建的 IANA 時區資料處理。
import { pad } from './core.js';
const cache = {};
function offsetMin(tz, utc) {
  const f = cache[tz] ||= new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = Object.fromEntries(f.formatToParts(new Date(utc)).map((x) => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utc) / 60000);
}
/** 回傳 {utc, offset, issue}。夏令時間切換造成不存在或重複的時刻會標示出來 */
export function localToUtc(y, mo, d, h, mi, tz) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const hits = new Set();
  for (const probe of [-864e5, 0, 864e5]) {
    const off = offsetMin(tz, wall + probe), utc = wall - off * 60000;
    if (offsetMin(tz, utc) === off) hits.add(utc);
  }
  const list = [...hits].sort((a, b) => a - b);
  if (!list.length) { const off = offsetMin(tz, wall - 864e5); return { utc: wall - off * 60000, offset: off, issue: 'gap' }; }
  return { utc: list[0], offset: Math.round((wall - list[0]) / 60000), issue: list.length > 1 ? 'ambiguous' : null };
}
/** 均時差（分鐘），誤差約半分鐘內，足夠判斷時辰 */
export function equationOfTime(utc) {
  const n = utc / 864e5 - 10957.5, g = (357.529 + 0.98560028 * n) * Math.PI / 180;
  const q = 280.459 + 0.98564736 * n, L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI / 180;
  const e = (23.439 - 0.00000036 * n) * Math.PI / 180;
  let ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) * 180 / Math.PI;
  let t = (q - ra) % 360; if (t > 180) t -= 360; if (t < -180) t += 360;
  return t * 4;
}
export function trueSolar(utc, lon) {
  const eot = equationOfTime(utc);
  return { ms: utc + (lon * 4 + eot) * 60000, eot };
}
/** 以 UTC 欄位讀出的「牆上時間」 */
export const wall = (ms) => { const d = new Date(ms); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() }; };
export const hm = (w) => `${pad(w.h)}:${pad(w.mi)}`;
export const ymd = (w) => `${w.y}-${pad(w.m)}-${pad(w.d)}`;
export function todayIn(tz, now = Date.now()) { return wall(now + offsetMin(tz, now) * 60000); }
export const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei'; } catch { return 'Asia/Taipei'; } };
