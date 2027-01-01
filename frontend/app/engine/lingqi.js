// 靈棋：十二枚棋子，上中下各四枚，一面有字、一面空白。同時擲下，數每組朝上的字。
// 象曰與詩曰是《靈棋經》原文；後面的白話是引路人自己寫的，兩者在畫面上分開放。
import { LQT } from '../data/lingqi-text.js';
export const LQ = Object.fromEntries(LQT.map(([k, name, img, v, x, po]) => [k, { name, img, v, x, po }]));
// 死象、送終等舊名保留給想查原典的人，畫面上改用不嚇人的說法
const SOFT = { 400: '收勢', 404: '慎言', '004': '收尾', 104: '虛耗', '044': '雜訊', 140: '欠安', 440: '抽身', 212: '收斂', 444: '止步', 141: '獨行', 411: '缺援', 400: '收勢', 442: '轉弱', 244: '休整', 122: '留心', 441: '將養', '000': '未成形', '024': '留心', 302: '雨勢', 303: '久旱', 202: '不合', 402: '失序' };
const YY = [['空', '沒有著力', '這一層目前沒有訊號，先別把希望放在這裡'], ['少陽', '剛起頭', '有苗頭，還嫩，適合小步試'], ['少陰', '平穩', '能配合、能承接，不宜急'], ['太陽', '正旺', '力量最足，主動去做會有回應'], ['太陰', '過滿', '太沉、太多，先減再動']];
const POS = [['上', '外面的條件和時機'], ['中', '你自己和人的因素'], ['下', '手上的根基與資源']];
export const throw12 = (rnd = (n) => crypto.getRandomValues(new Uint8Array(n))) => { const r = [...rnd(12)].map((x) => x & 1); return [0, 1, 2].map((i) => r.slice(i * 4, i * 4 + 4)); };
/** faces：三組四枚，1 表示有字的一面朝上 */
export function lingqi(faces) {
  const n = faces.map((g) => g.reduce((a, b) => a + b, 0)), k = n.join(''), g = LQ[k];
  const parts = n.map((x, i) => ({ pos: POS[i][0], see: POS[i][1], n: x, yy: YY[x][0], st: YY[x][1], t: YY[x][2] }));
  const weak = [...parts].sort((a, b) => [3, 1, 1, 0, 2][a.n] < [3, 1, 1, 0, 2][b.n] ? 1 : -1)[0], good = parts.find((p) => p.n === 3) || parts.find((p) => p.n === 1) || parts.find((p) => p.n === 2);
  return { kind: '靈棋', key: k, name: SOFT[k] || g.name, old: g.name, img: g.img, x: g.x, po: g.po, v: g.v, lean: g.v > 0 ? '偏順' : g.v < 0 ? '偏緩' : '再等等', faces, n, parts,
    line: g.v > 0 ? `可以動。${good ? `從「${good.see}」這一邊使力最省力。` : ''}` : g.v < 0 ? `先別急，這件事現在推不太動。先看「${weak.see}」這一層：${weak.t}。` : `還沒定。先把「${weak.see}」理清楚，再決定。` };
}
