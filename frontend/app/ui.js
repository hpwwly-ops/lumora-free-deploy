// 共用小工具與圖
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const sign = (p) => (p > 0 ? '+' : '') + p;
export const whyList = (why, n = 99) => `<ul class="why">${why.slice(0, n).map((x) => `<li><b class="${x.p > 0 ? 'up' : 'dn'}">${sign(x.p)}</b><span>${esc(x.t)}</span></li>`).join('')}</ul>`;
export const evList = (ev) => `<ul class="ev">${ev.map((e) => `<li><b>${e.sys}</b>${esc(e.t)}${e.n ? `<br><span class="muted">${esc(e.n)}</span>` : ''}</li>`).join('')}</ul>`;
let tt; export const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); };
export function sheet(html) { const d = $('#sheet'); d.innerHTML = `<div class="bd">${html}</div>`; if (!d.open) d.showModal(); d.scrollTop = 0; }
export const closeSheet = () => $('#sheet').close();
const I = { today: '<path d="M12 3v2M8 7h8l1.5 10h-11zM7 20h10M12 10c2 2 2 3.5 0 5-2-1.500-2-3 0-5z"/>', chart: '<path d="M4 4h16v16H4zM4 9.500h16M4 14.500h16M9.500 4v16M14.500 4v16"/>', ask: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', gua: '<path d="M4 6h16M4 12h6M14 12h6M4 18h16"/>', back: '<path d="M6 3h12v18l-6-4-6 4zM9 8h6M9 12h4"/>', send: '<path d="M12 20V5M5.500 11.500 12 5l6.500 6.500"/>', stop: '<rect x="7" y="7" width="10" height="10" fill="currentColor"/>' };
export const icon = (n) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const lantern = (x, y, k, g, cls = '') => `<g transform="translate(${x} ${y}) scale(${k})"><circle r="${34 + g * 62}" fill="url(#gl)" opacity="${.25 + g * .75}"/><path d="M0-34v9M-12-22h24l3 5h-30zM-15 21h30l-3 5h-24z" stroke="#c9a77c" stroke-width="2" fill="#5a3517"/><path d="M-14-17h28l3 19-3 19h-28l-3-19z" fill="#f5d9ab" fill-opacity="${.18 + g * .5}" stroke="#c9a77c" stroke-width="1.6"/><g class="flame ${cls}"><path d="M0 ${-6 - g * 9}c7 8 8 13 5 18-2 4-8 4-10 0-3-5-2-10 5-18z" fill="#ffb45c"/><path d="M0 ${1 - g * 3}c3 4 4 7 2 10-1 2-3 2-4 0-2-3-1-6 2-10z" fill="#fff3d6"/></g></g>`;
/** 山稜往兩側鏡射接上，寬螢幕才不會露出邊緣 */
const wide = (d, fill, r) => ['', `translate(-1600 0) scale(-1 1)`, `translate(${2 * r} 0) scale(-1 1)`].map((t) => `<path d="${d}" fill="${fill}"${t ? ` transform="${t}"` : ''}/>`).join('');
/** 夜山路：四個面向是路上的四盞燈，亮度就是當天的分數 */
export function scene(lamps) {
  const at = [[92, 404, .78], [286, 352, .64], [150, 290, .52], [246, 240, .42]];
  return `<svg viewBox="0 0 390 480" preserveAspectRatio="xMidYMax meet" role="group" aria-label="今天的四盞燈"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07101f"/><stop offset=".62" stop-color="#13264a"/><stop offset="1" stop-color="#1c3358"/></linearGradient><radialGradient id="gl"><stop offset="0" stop-color="#ffb45c" stop-opacity=".85"/><stop offset=".45" stop-color="#e8923f" stop-opacity=".28"/><stop offset="1" stop-color="#e8923f" stop-opacity="0"/></radialGradient></defs>
<rect x="-2600" width="5600" height="480" fill="url(#sk)"/><g fill="#f5efe6">${[[352, 34], [318, 120], [22, 176], [370, 190], [286, 176], [60, 205], [-120, 60], [-260, 130], [520, 70], [620, 150], [-60, 180], [460, 190]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${1 + i % 3 * .5}" opacity="${.35 + i % 3 * .2}"/>`).join('')}</g>
${wide('M-800 300l150-60 120 40 160-90 130 70 90-50 70 34 62-46 58 30 54-44 70 40 60-26 90 46 120-70 160 80 140-50 106 60v300h-1740z', '#16294b', 940)}${wide('M-800 350l220-50 160 36 190-60 140 50 110-44 90 26 80-38 96 36 90-34 120 50 170-56 200 60 84-20v240h-1750z', '#0f1e3b', 950)}
<path d="M40 490C60 430 250 425 262 372 272 330 128 326 134 290 139 262 232 268 236 238L246 238C250 274 166 272 166 292 168 318 322 322 318 376 313 436 190 440 196 490z" fill="#2b4270"/>${wide('M-800 470c300-30 560-26 840-14 120 6 240-20 420-6 260 18 500-6 740 6v40h-2000z', '#091428', 1200)}
${lamps.map((l, i) => { const [x, y, k] = at[i], g = Math.max(0, Math.min(1, (l.v - 22) / 56)), right = x > 195; return `<g class="post" role="button" tabindex="0" data-a="why" data-v="${l.d}" aria-label="${l.name}，${l.lv}，點開看理由"><path d="M${x} ${y - 30 * k}v${44 * k}" stroke="#3b2413" stroke-width="${4 * k}"/>${lantern(x, y - 40 * k, k, g)}<circle class="ring" cx="${x}" cy="${y - 40 * k}" r="36" fill="transparent"/><text x="${right ? x + 30 : x - 34}" y="${y - 36}" font-size="17" font-weight="700" text-anchor="${right ? 'start' : 'end'}">${l.name}</text><text x="${right ? x + 30 : x - 34}" y="${y - 16}" font-size="15" fill-opacity=".86" text-anchor="${right ? 'start' : 'end'}">${l.lv}</text></g>`; }).join('')}</svg>`;
}
/** 折線：點一格看當月理由 */
export function lineChart(el, pts, sel, color = '#b4541a') {
  const W = el.clientWidth || 340, H = 230, l = 34, r = 10, t = 16, b = 46, x = (i) => l + (W - l - r) * (pts.length === 1 ? .5 : i / (pts.length - 1)), lo = Math.min(28, ...pts.map((p) => p.v - 4)), hi = Math.max(74, ...pts.map((p) => p.v + 4)), y = (v) => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
  const step = pts.length > 10 && W < 420 ? 2 : 1;
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.innerHTML = `${[[65, '很順'], [50, '平常'], [35, '放緩']].map(([v, n]) => `<path d="M${l} ${y(v)}H${W - r}" stroke="#dccfbb" ${v === 50 ? '' : 'stroke-dasharray="3 5"'}/><text x="0" y="${y(v) + 4}">${n}</text>`).join('')}
<path d="M${x(0)} ${y(50)}${pts.map((p, i) => `L${x(i)} ${y(p.v)}`).join('')}L${x(pts.length - 1)} ${y(50)}z" fill="${color}" opacity=".13"/><path d="M${pts.map((p, i) => `${x(i)} ${y(p.v)}`).join('L')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
${pts.map((p, i) => `<g data-a="mon" data-v="${i}" style="cursor:pointer"><rect x="${x(i) - (W - l - r) / pts.length / 2}" y="0" width="${(W - l - r) / pts.length}" height="${H}" fill="transparent"/><circle cx="${x(i)}" cy="${y(p.v)}" r="${i === sel ? 7 : 4}" fill="${i === sel ? color : '#f5efe6'}" stroke="${color}" stroke-width="2.5"/>${i % step === 0 || i === sel ? `<text x="${x(i)}" y="${H - 24}" text-anchor="middle" ${i === sel ? 'style="font-weight:700;fill:#1c2338"' : ''}>${esc(p.a)}</text><text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.b)}</text>` : ''}</g>`).join('')}`;
}
