import { $, esc, sign, whyList, evList, toast, sheet, closeSheet, icon, scene, lineChart } from './ui.js';
import * as store from './store.js';
import * as ai from './ai.js';
import { GROUPS, find } from './places.js';
import { BRANCHES, ELEMENTS, SE, BE, tenGod, HIDDEN, pad } from './engine/core.js';
import { bazi, luckAt, yearPillar, ROLE_ZH, ROLE_MEAN } from './engine/bazi.js';
import { ziwei, majors, flow, starText } from './engine/ziwei.js';
import { score, level, yearLayers, monthLayers, DOMS } from './engine/score.js';
import { today } from './engine/daily.js';
import { choose, dayMore, yearDirs, badWhy, GROUPS as PG } from './engine/zeri.js';
import { qimen, readQimen, liuren, readLiuren } from './engine/san.js';
import { taixuan, xuanPart } from './engine/tianren.js';
import { place, hill, edge } from './engine/place.js';
import { kua } from './engine/tianren.js';
import { look } from './engine/look.js';
import { dream } from './engine/dream.js';
import { match, ASP } from './engine/match.js';
import { liuyao, judge, toss, meihua, ASK } from './engine/liuyao.js';
import { pool, pick, council, domainOf, shapeOf, baziYear, nextMonths, lunarNums, moment, sky, nowQimen, nowLiuren } from './engine/context.js';
import { offline, offlineCouncil, dayLine } from './engine/compose.js';
import { DM, TG, STAR, PALACE, HUA, DOMAIN } from './engine/text.js';
import { yi, stalkLine } from './engine/yi.js';
import { lingqi, throw12 } from './engine/lingqi.js';
import { guard, MOOD, MOOD_PRE, three, confidence, ABC } from './engine/guard.js';
import { world, tarot, runes } from './engine/world.js';
import { wuge, suits, letters, handle, isCJK } from './engine/name.js';
import * as M from './more.js';
import { todayIn, localTz, wall, localToUtc } from './engine/time.js';

const DEMO = [
  { id: 'demo1', kind: 'profile', demo: true, name: '小林', sex: '男', y: 1990, m: 2, d: 14, h: 8, mi: 25, place: '台北', at: 2 },
  { id: 'demo2', kind: 'profile', demo: true, name: '阿晴', sex: '女', y: 1992, m: 8, d: 19, h: 20, mi: 10, place: '台南', at: 1 },
];
const now = () => todayIn(localTz()), key = (w) => `${w.y}-${w.m}-${w.d}`, addDay = (w, n) => wall(Date.UTC(w.y, w.m - 1, w.d + n)), WD = [...'日一二三四五六'], wd = (w) => WD[new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay()];
const S = { tab: 'today', seg: 'all', pid: null, day: now(), hour: null, luck: null, pal: '命宮', dom: 'work', span: 'm', mon: 0, other: null, deep: false, busy: null, turns: [], used: {}, g: null, mode: 'liuyao', trial: {} };
Object.assign(S, window.claude?.hot?.data || {}, { busy: null });
window.claude?.hot?.snapshot?.(() => ({ tab: S.tab, seg: S.seg, pid: S.pid, turns: S.turns, used: S.used, other: S.other, mode: S.mode, draft: $('#q')?.value || '' }));

const profiles = () => { const p = store.all('profile'); return p.length ? p : DEMO; };
const everyone = () => { const p = store.all('profile'); return p.length > 1 ? p : [...p, ...DEMO]; };
const person = (id) => everyone().find((p) => p.id === id) || DEMO.find((p) => p.id === id);
const P = () => person(S.pid) || profiles()[0];
const memo = {};
function chartOf(p) {
  const t = S.trial[p.id], k = JSON.stringify([p, t]); if (memo[p.id]?.k === k) return memo[p.id].v;
  const c0 = find(p.place) || { tz: p.tz, lon: p.lon }, b = { name: p.name, sex: p.sex, y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, unknown: p.unknown, tz: p.tz || c0.tz, lon: p.lon ?? c0.lon, lat: p.lat ?? c0.lat, solar: p.solar !== false, zi: p.zi || 'midnight' };
  if (p.unknown && t != null) Object.assign(b, { unknown: false, h: (t * 2) % 24, mi: 0, solar: false });
  const c = bazi(b), z = c.unknown ? null : ziwei(c), v = { c, z, trial: p.unknown && t != null }; memo[p.id] = { k, v }; return v;
}
const wmemo = {}, worldOf = (c) => { const k = c.utc + '|' + c.input.lat + c.unknown + c.input.sex + now().y; return (wmemo.k === k ? wmemo.v : (Object.assign(wmemo, { k, v: world(c, baziYear(now()), null, now().y) }), wmemo.v)); };
const X = (c) => { const m = moment(); return { sky: sky(c, now()), q: nowQimen(m), l: nowLiuren(m) }; };
const dst = (c) => { const y = c.input.y, o = [1, 7].map((m) => localToUtc(y, m, 1, 12, 0, c.input.tz).offset); return o[0] !== o[1] && c.offset === Math.max(...o); };
const dateOf = (p) => `${p.y}/${p.m}/${p.d} ${p.unknown ? '時辰未知' : `${pad(p.h)}:${pad(p.mi)}`}，${p.place}`;
const lineOf = (c, z) => `四柱 ${['year', 'month', 'day', 'hour'].map((r) => c.pillars[r]?.gz || '未知').join(' ')}，日主${c.dm}${c.dmE}，身${c.strength.label}，${c.pattern.name}${z ? `；紫微命宮${majors(z, '命宮').stars.map((s) => s.n).join('、') || '無主星'}，${z.ju}` : '；時辰未知，沒有時柱和紫微盤，不可推測'}`;
const facts = (c, z) => { const w = now(); return { today: `${w.y}-${pad(w.m)}-${pad(w.d)}`, line: lineOf(c, z) }; };
const whoOf = (p) => `${p.demo ? '虛構人物' : ''}${p.name}，${p.sex}，${now().y - p.y} 歲上下`;

const NAV = [['today', '今日', 'today'], ['chart', '命盤', 'chart'], ['ask', '問', 'ask'], ['gua', '占卜', 'gua'], ['back', '回看', 'back']];
function render(keep) {
  const y = scrollY, p = P();
  $('#top').innerHTML = `<b>引路人</b><button class="who" data-a="people" aria-label="切換或新增命盤，目前是${esc(p.name)}"><span>${esc(p.name)}${p.demo ? '（虛構範例）' : ''}</span>▾</button>`;
  $('#nav').innerHTML = NAV.map(([k, n, i]) => `<button data-a="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(i)}${n}</button>`).join('');
  $('#view').innerHTML = { today: vToday, chart: vChart, ask: vAsk, gua: vGua, back: vBack }[S.tab]();
  if (S.tab === 'chart') { if (S.seg === 'year') drawYear(); const b = $('.seg.many'), on = b && $('[aria-pressed=true]', b); if (on) b.scrollLeft = on.offsetLeft - b.offsetLeft - (b.clientWidth - on.offsetWidth) / 2; }
  if (S.tab === 'ask') { const q = $('#q'); grow(q); if (!keep && S.turns.length) scrollTo(0, 1e6); }
  if (keep) scrollTo(0, y); else if (S.tab !== 'ask' || !S.turns.length) scrollTo(0, 0);
}
const go = (tab, o = {}) => { Object.assign(S, { tab }, o); render(); };
const demoNote = (p) => p.demo ? `<div class="card"><h3>這是虛構人物的示範盤</h3><p class="small">換成自己的生日，四盞燈、命盤和問答都會照你的盤重算。</p><p style="margin-top:12px"><button class="btn" data-a="edit">建立我的命盤</button></p></div>` : '';

/* ───── 今日 ───── */
function vToday() {
  const p = P(), { c } = chartOf(p), w = S.day, t = today(c, w), L = dayLine(t), isToday = key(w) === key(now()), nowB = BRANCHES[Math.floor(((new Date().getHours() + 1) % 24) / 2)];
  const head = isToday ? L.head : L.head.replace(/^今天/, `${w.m}/${w.d} `), best = [...t.h].sort((a, b) => b.p - a.p).filter((h) => h.p >= 2 && !['子', '丑', '寅'].includes(h.b)).slice(0, 2).map((h) => h.b), hr = t.h.find((h) => h.b === (S.hour || (isToday ? nowB : best[0] || '午')));
  const wk = Array.from({ length: 7 }, (_, i) => { const d = addDay(now(), i); return { d, s: today(c, d).s.all }; });
  return `<section class="hero"><div class="in">${scene(DOMS.map((d) => ({ d, name: DOMAIN[d][0], v: t.s[d].v, lv: level(t.s[d].v) })))}<div class="head"><p class="date">${w.m} 月 ${w.d} 日，星期${wd(w)}，農曆${t.di.lunar}，${t.di.day}日</p><h1>${esc(head)}</h1></div></div></section>
<div class="wrap stack" style="margin-top:16px"><div class="week" role="group" aria-label="接下來七天">${wk.map(({ d, s }, i) => `<button data-a="day" data-v="${key(d)}" aria-pressed="${key(d) === key(w)}" aria-label="${d.m}月${d.d}日，${level(s)}"><span>${i ? '週' + wd(d) : '今天'}</span><i style="--g:${Math.max(0, Math.min(1, (s - 35) / 30)).toFixed(2)}"></i><span>${d.m}/${d.d}</span></button>`).join('')}</div>
<div class="cols"><div class="stack"><div class="card"><div class="duo"><div><b>可以做的一步</b><p>${L.do}</p></div><div><b>先放一邊</b><p>${L.dont}</p></div></div><p class="small muted" style="margin-top:12px">流日${t.di.day}對日主${c.dm}是${t.god}，地支${t.di.day[1]}是${t.bgod}。${t.rel.length ? `與日支${c.pillars.day.branch}${t.rel.map((r) => r.t).join('、')}。` : ''}</p><p style="margin-top:12px" class="row"><button class="btn" data-a="askq" data-v="${isToday ? '今天' : `${w.m}/${w.d}`}這樣的日子，我最該把力氣放在哪裡？">問今天的事</button><button class="btn alt" data-a="pick">挑日子</button></p></div>${demoNote(p)}</div>
<div class="stack"><div class="card"><h2>十二時辰</h2><p class="small muted">橘色是今天比較適合辦事的時段。</p><div class="hours" role="group">${t.h.map((h) => `<button data-a="hour" data-v="${h.b}" class="${best.includes(h.b) ? 'hi' : h.p < 0 ? 'lo' : ''}" aria-pressed="${h.b === hr.b}"><b>${h.b}</b>${h.from} 點起</button>`).join('')}</div><p class="small" style="margin-top:12px"><b>${hr.gz}時</b>，${hr.why.join('，')}。</p></div>
<div class="card"><h2>黃曆</h2><dl class="yj"><dt>宜</dt><dd>${t.di.yi.slice(0, 12).join('、') || '諸事不宜'}</dd><dt>忌</dt><dd>${t.di.ji.slice(0, 10).join('、') || '沒有特別忌諱'}</dd></dl><p class="small muted" style="margin-top:10px">${t.di.jian}日，${t.di.god}${t.di.good ? '黃道' : '黑道'}，沖${t.di.chongA}煞${t.di.sha}，財神${t.di.cai}，喜神${t.di.xi}。</p>${((m) => `<details><summary>更多曆書上的說法</summary><p class="small">${m.xiu}宿值日，${m.peng.join('，')}。${m.bad.length ? `今天是${m.bad.map((x) => `${x}（${badWhy(x)}）`).join('、')}，大事可以改天，日常照過。` : '沒有特別的忌日。'}</p></details>`)(dayMore(w, t.di))}</div></div></div>
${foot()}</div>`;
}
const foot = () => `<p class="foot">命理內容供文化與自我反思參考，不能保證未來，也不能代替醫療、法律或投資專業意見。${ai.VISITOR ? '<br><a href="/try/help">使用說明</a>　<a href="/try/privacy">隱私</a>　<a href="/try/terms">使用條款</a>' : ''}</p>`;

/* ───── 命盤 ───── */
const SEGS = [['all', '總覽'], ['bazi', '八字'], ['zw', '紫微'], ['year', '年運'], ['match', '合盤'], ['he', '河洛'], ['sky', '天人'], ['place', '風水'], ['look', '神相'], ['world', '世界'], ['name', '姓名']];
function threeOf(c, z) {
  const w = now(), by = baziYear(w), lk = luckAt(c, w.y, w.m), ys = c.luck && score(c, yearLayers(c, by)), m = c.luck && nextMonths(c, w, 1)[0], ms = m && score(c, monthLayers(c, m.by, m)), top = (s) => [...DOMS].sort((a, b) => s[b].v - s[a].v);
  return three(c, { ming: `${DM[c.dm][0]}，${DM[c.dm][1]}要替自己留意的是${DM[c.dm][2]}。`, yun: ys ? `${lk ? `這十年（${lk.from} 到 ${lk.to}）的主題是${TG[lk.god][0]}。` : ''}${by} 年整體${level(ys.all)}，${DOMAIN[top(ys)[0]][0]}比較有力，${DOMAIN[top(ys)[3]][0]}要多留餘地。` : '出生當天交節，要先確定時辰。', shi: ms ? `${m.from.m}/${m.from.d} 到 ${m.to.m}/${m.to.d} 這一段${level(ms.all)}，先顧${DOMAIN[top(ms)[0]][0]}。` : '要先確定時辰。' });
}
function vAll(p, c, z) {
  const W = worldOf(c), m = z && majors(z, '命宮').stars, rows = [{ n: '八字', v: 'bazi', t: `日主${c.dm}${c.dmE}，身${c.strength.label}，${c.pattern.name}。先取${c.fav.good.join('、')}。` }, { n: '紫微斗數', v: 'zw', t: z ? `命宮${m.map((s) => s.n).join('、') || '無主星'}，${z.ju}。${m[0] ? STAR[m[0].n][0] + '。' : ''}` : '要有時辰才能排。' }, ...(({ he, nine: n, hj }) => [{ n: '河洛理數', v: 'he', t: he ? `先天${he.xian.full}，後天${he.hou.full}。${he.cur ? `現在走${he.cur.hex}第 ${he.cur.i} 爻。` : ''}` : '要有時辰才能算。' }, { n: '天人之學', v: 'sky', t: `${n ? `年命${n.name[0]}，今年走到${n.palN}。` : ''}${hj.g ? `值年卦${hj.g.full}。` : ''}還有太乙和太玄。` }, { n: '風水', v: 'place', t: '你的四個好方位、今年要少動的地方、家裡常見的問題。' }, { n: '神相', v: 'look', t: '自己照鏡子選，看相書怎麼說、今年看哪一塊。' }])(sky(c, now())), { n: '世界通則', v: 'world', t: `太陽${W.west.list[0].sign}，月宿${W.ved.name.split(' ')[0]}，瑪雅 ${W.maya.tone} ${W.maya.sign}，生命數 ${W.num.life}。` }, { n: '姓名', v: 'name', t: '五格、字母數和網名，想看再填。' }, { n: '年運', v: 'year', t: '十二個月和十年的起伏。' }, { n: '合盤', v: 'match', t: '兩個人在哪裡合、在哪裡卡。' }];
  const a = ABC[S.dom] || ABC.work;
  return `${M.overview(rows, threeOf(c, z))}<div class="card"><h2>卡住的時候，拆成三段</h2><div class="chips">${DOMS.map((d) => `<button class="chip" data-a="dom" data-v="${d}" aria-pressed="${S.dom === d}">${DOMAIN[d][0]}</button>`).join('')}</div>${M.kv([['起因', `常見的是${a[0]}`], ['反應', `很多人會${a[1]}`], ['後果', a[2]], ['換一句', a[3]]]).replace('"kv"', '"kv" style="margin-top:12px"')}<p class="small muted" style="margin-top:10px">這是一般人常見的循環，不是從你的盤推出來的。像你就拿去用，不像就跳過。</p></div>`;
}
const vHe = (p, c) => M.heHtml(sky(c, now()).he, now().y), vSky = (p, c) => M.skyHtml(sky(c, now()));
const pf = (p, k) => (S[k]?.pid === p.id ? S[k] : (S[k] = { pid: p.id, ...(p[k] || {}) })), keepP = (p, k) => { const { pid, err, open, ...f } = S[k]; if (!p.demo) { store.put({ ...p, [k]: f }); } };
function vPlace(p, c) { const f = pf(p, 'pl'), b = sky(c, now()).b, man = c.input.sex === '男', dg = f.deg !== '' && f.deg != null ? +f.deg : null; f.yun ||= 8; f.edge = dg != null && !f.err && edge(dg); return (c.pillars.year ? '' : '<div class="card small">出生當天交立春，命卦先以國曆年計算，確定時辰後會更準。</div>') + M.placeHtml(f, place({ k: kua(b, man), face: dg != null && !f.err ? hill(dg) : null, yun: f.yun, year: baziYear(now()) })); }
function vLook(p) { const f = pf(p, 'lk'); return M.lookHtml(f, look(f, now().y - p.y + 1)); }
const vWorld = (p, c) => M.worldHtml(worldOf(c), baziYear(now()), now().y, c.unknown);
function vName(p, c) { const f = S.nm?.pid === p.id ? S.nm : (S.nm = { pid: p.id, ...(p.nm || {}) }); const w = f.cn && isCJK(f.cn) ? wuge(f.cn) : null; return M.nameHtml(f, { w, s: w && suits(w, c), l: f.en && letters(f.en), h: f.hd && handle(f.hd) }); }
function vChart() {
  const p = P(), { c, z, trial } = chartOf(p);
  return `<div class="wrap stack"><div class="plain"><h1 style="font-size:30px">${esc(p.name)}</h1><p class="small muted">${esc(dateOf(p))}${c.unknown || trial ? '' : `<br>${c.input.solar ? `換成真太陽時 ${c.usedText}（${dst(c) ? '扣掉夏令時間，加上' : ''}經度與均時差，共 ${sign(Math.round((Date.UTC(c.sun.y, c.sun.m - 1, c.sun.d, c.sun.h, c.sun.mi) - Date.UTC(c.clock.y, c.clock.m - 1, c.clock.d, c.clock.h, c.clock.mi)) / 6e4))} 分）` : '採鐘錶時間'}`}</p>${trial ? `<p class="small" style="margin-top:6px">目前試用${BRANCHES[S.trial[p.id]]}時。<button class="link" data-a="untry">回到時辰未知</button></p>` : ''}<button class="link small" data-a="edit" data-v="${p.demo ? '' : p.id}">${p.demo ? '建立我的命盤' : '修改出生資料'}</button></div>
<div class="seg many" role="group" aria-label="命盤分頁">${SEGS.map(([k, n]) => `<button data-a="seg" data-v="${k}" aria-pressed="${S.seg === k}">${n}</button>`).join('')}</div>
${c.notes.length ? `<div class="card small">${c.notes.map(esc).join('<br>')}</div>` : ''}${{ all: vAll, bazi: vBazi, zw: vZw, he: vHe, sky: vSky, place: vPlace, look: vLook, world: vWorld, name: vName, year: vYear, match: vMatch }[S.seg](p, c, z)}${foot()}</div>`;
}
function vBazi(p, c) {
  const s = c.strength, w = now(), cur = luckAt(c, w.y, w.m), lk = c.luck?.list[S.luck ?? Math.max(0, c.luck.list.indexOf(cur))];
  const col = (r) => { const x = c.pillars[r]; return x ? `<div class="${r === 'day' ? 'day' : ''}"><small>${ROLE_ZH[r]}</small><small>${x.god}</small><strong class="e${SE[x.stem]}">${x.stem}</strong><strong class="e${BE[x.branch]}">${x.branch}</strong><small>${x.hidden.map((h) => `${h.s} ${h.god}`).join('<br>')}</small><small style="margin-top:4px">${x.nayin}</small></div>` : `<div><small>${ROLE_ZH[r]}</small><small>未定</small><span class="x">不猜填</span></div>`; };
  return `<div class="cols"><div class="stack"><div class="card"><div class="pillars">${['hour', 'day', 'month', 'year'].map(col).join('')}</div><p class="small muted" style="margin-top:10px">日柱旬空${c.voids}。${c.relations.length ? c.relations.map((r) => r.t).join('，') + '。' : '四柱之間沒有明顯的合沖。'}</p></div>${c.unknown ? vRectify(p) : ''}
<div class="card"><h2>${DM[c.dm][0]}一樣的${c.dm}${c.dmE}</h2><p>${DM[c.dm][1]}${DM[c.dm][2]}，是要替自己留意的地方。</p><dl class="kv" style="margin-top:14px"><div><dt>強弱</dt><dd>身${s.label}，生助日主的力量占 ${s.support}%。${s.ling === null ? '' : s.ling ? '得月令。' : '不得月令。'}${s.roots.length ? `根在${s.roots.join('、')}。` : '地支沒有同類的根。'}${s.ju ? `${s.ju}成形，已算進比例。` : ''}</dd></div><div><dt>格局</dt><dd>${c.pattern.name}。${c.pattern.why}</dd></div><div><dt>取用</dt><dd>先看${c.fav.good.join('、')}。${c.fav.why}${c.fav.climate ? `；${c.fav.climate}` : ''}。</dd></div>${c.stars.length ? `<div><dt>神煞</dt><dd>${c.stars.map((x) => `${x.at}${x.n}`).join('、')}</dd></div>` : ''}</dl></div></div>
<div class="stack"><div class="card"><h2>五行分布</h2><ul class="bars">${ELEMENTS.map((e) => `<li class="e${e}"><span>${e} ${{ 0: '比劫', 1: '食傷', 2: '財星', 3: '官殺', 4: '印星' }[(ELEMENTS.indexOf(e) - ELEMENTS.indexOf(c.dmE) + 5) % 5]}</span><span><i style="width:${s.pct[e]}%"></i></span><em>${s.pct[e]}%</em></li>`).join('')}</ul><details><summary>怎麼算的</summary><p class="small muted">月支占 40 分、日支 15、時支 12、年支 8，月干 10、時干 8、年干 7；地支再按本氣、中氣、餘氣分配。三合或三會俱全時，四成轉向局氣。取用採扶抑為主、調候為輔，是初步判斷。</p></details></div>
${c.luck ? `<div class="card"><h2>大運</h2><p class="small muted">${c.luck.approx ? '時辰未知，起運時間以正午估算。' : ''}${c.luck.fwd ? '順行' : '逆行'}，出生後 ${c.luck.years} 年 ${c.luck.months} 個月起運。</p><div class="scroll"><div class="luck">${c.luck.list.map((l, i) => `<button data-a="luck" data-v="${i}" class="${l === cur ? 'now' : ''}" aria-pressed="${l === lk}">${l.age} 歲起<strong>${l.gz}</strong>${l.god}<br>${l.from}</button>`).join('')}</div></div><p style="margin-top:12px"><b>${lk.gz}運，${lk.from} 到 ${lk.to}。</b>${TG[lk.god][1]}。要防${TG[lk.god][2]}。</p><div class="scroll" style="margin-top:12px"><div class="luck">${Array.from({ length: 10 }, (_, i) => lk.from + i).map((y) => { const g = yearPillar(y), v = score(c, yearLayers(c, y)).all; return `<button data-a="yr" data-v="${y}" class="${y === baziYear(w) ? 'now' : ''}">${y}<strong>${g}</strong>${tenGod(c.dm, g[0])}<br>${level(v)}</button>`; }).join('')}</div></div></div>` : ''}</div></div>`;
}
function vRectify(p) {
  const rows = BRANCHES.map((b, i) => { const c = bazi({ ...chartOf(p).c.input, unknown: false, h: (i * 2) % 24, mi: 0, solar: false }), z = ziwei(c), m = majors(z, '命宮').stars[0]; return { b, i, c, z, m }; });
  return `<div class="card"><h2>時辰比對</h2><p class="small">不知道時辰就不猜。下面把十二個時辰各排一次，挑一句最像的試看看，再用過去發生的事核對。</p><ul class="list">${rows.map((r) => `<li><button class="it" data-a="try" data-v="${r.i}"><b>${r.b}時，時柱${r.c.pillars.hour.gz}，命宮${r.m?.n || '無主星'}</b><span class="small muted">${r.m ? STAR[r.m.n][0] : '命宮無主星，借對宮'}</span></button></li>`).join('')}</ul></div>`;
}
const POS = { 巳: '1/1', 午: '1/2', 未: '1/3', 申: '1/4', 辰: '2/1', 酉: '2/4', 卯: '3/1', 戌: '3/4', 寅: '4/1', 丑: '4/2', 子: '4/3', 亥: '4/4' };
function vZw(p, c, z) {
  if (!z) return `<div class="card"><h2>紫微要有時辰才能排</h2><p>命宮由農曆月份和出生時辰決定。可以到八字頁用時辰比對，先挑一個時辰試看。</p><p style="margin-top:12px"><button class="btn" data-a="seg" data-v="bazi">去時辰比對</button></p></div>`;
  const w = now(), f = flow(z, w), sel = z.get(S.pal) || z.get('命宮'), m = majors(z, sel.name), hua = (n) => f.yearly.hua.filter((h) => h.at === n), B = (s) => s.m ? `<u class="${s.m}">${s.m}</u>` : '';
  return `<div class="cols"><div class="stack"><div class="zw">${z.palaces.map((x) => `<button data-a="pal" data-v="${x.name}" aria-pressed="${x === sel}" style="grid-area:${POS[x.branch]}">${x.major.map((s) => `<strong>${s.n}${B(s)}</strong>`).join('')}<span class="mi">${x.minor.map((s) => s.n + B(s)).join(' ')}</span>${f.yearly.palace === x.name ? '<span class="tag">流年命宮</span>' : ''}${f.decadal?.palace === x.name ? '<span class="tag">大限</span>' : ''}${x.body ? '<span class="tag">身宮</span>' : ''}<span class="ft">${x.name === '命宮' ? '命宮' : x.name.replace('宮', '')}<span>${x.stem}${x.branch}</span></span></button>`).join('')}<div class="mid say"><p style="font-size:21px;font-weight:700">${z.ju}</p><p>農曆${z.lunar}</p><p>命主${z.soul}，身主${z.bodyStar}</p></div></div><p class="small muted">安星採 iztro，庚年四化用太陽、武曲、太陰、天同。</p></div>
<div class="stack"><div class="card"><h2>${sel.name}，看${PALACE[sel.name]}</h2><p class="small muted">${sel.stem}${sel.branch}，大限 ${sel.range[0]} 到 ${sel.range[1]} 歲</p>${m.borrowed ? '<p class="small">這一宮沒有主星，借對宮來看。</p>' : ''}<dl class="kv" style="margin-top:12px">${m.stars.map((s) => `<div><dt>${s.n}</dt><dd>${s.b ? s.b + '。' : ''}${STAR[s.n][0]}。強在${STAR[s.n][1]}，留意${STAR[s.n][2]}。${s.m ? `生年化${s.m}：${HUA[s.m]}。` : ''}</dd></div>`).join('')}${sel.minor.length ? `<div><dt>輔星</dt><dd>${sel.minor.map(starText).join('、')}</dd></div>` : ''}${sel.adj.length ? `<div><dt>雜曜</dt><dd>${sel.adj.join('、')}</dd></div>` : ''}${hua(sel.name).length ? `<div><dt>流年</dt><dd>${hua(sel.name).map((h) => `${h.star}化${h.m}，${HUA[h.m]}`).join('；')}</dd></div>` : ''}</dl><p style="margin-top:14px"><button class="btn" data-a="askq" data-v="從${sel.name}看，${PALACE[sel.name]}這一塊我最該注意什麼？">問這一宮</button></p></div></div></div>`;
}
/* 年運 */
function yearData(c) {
  const w = now();
  if (S.span === 'm') return nextMonths(c, w, 12).map((m) => ({ m, s: score(c, monthLayers(c, m.by, m)), a: `${m.m}月`, b: m.gz, title: `${m.y} 年 ${m.from.m}/${m.from.d} 到 ${m.to.m}/${m.to.d}，${m.gz}月` }));
  const y0 = baziYear(w); return Array.from({ length: 10 }, (_, i) => ({ s: score(c, yearLayers(c, y0 + i)), a: String(y0 + i).slice(2), b: yearPillar(y0 + i), title: `${y0 + i} ${yearPillar(y0 + i)}年，立春起算` }));
}
function vYear(p, c) {
  if (!c.luck) return '<div class="card">出生當天交節氣，要先確定時辰才能看大運和流年走勢。</div>';
  const D = yearData(c); S.mon = Math.min(S.mon, D.length - 1); const x = D[S.mon], o = x.s[S.dom], rep = store.all('report').filter((r) => r.pid === p.id)[0];
  return `<div class="card"><div class="row sp"><h2>${DOMAIN[S.dom][0]}的走勢</h2><div class="chips"><button class="chip" data-a="span" data-v="m" aria-pressed="${S.span === 'm'}">十二個月</button><button class="chip" data-a="span" data-v="y" aria-pressed="${S.span === 'y'}">十年</button></div></div><div class="chips" style="margin-top:12px">${DOMS.map((d) => `<button class="chip" data-a="dom" data-v="${d}" aria-pressed="${S.dom === d}">${DOMAIN[d][0]}</button>`).join('')}</div><svg class="chart" id="yc" role="img" aria-label="${DOMAIN[S.dom][0]}走勢折線圖" style="margin-top:12px"></svg><p class="small muted">高低只跟你自己比，不跟別人比。點任何一格看理由。</p></div>
<div class="cols"><div class="card" id="yw">${yearWhy(x, o)}</div><div class="card"><h2>年度報告</h2>${rep ? `<p class="small muted">${new Date(rep.at).toLocaleDateString('zh-TW')} 寫成</p><p>${esc(rep.data.theme)}</p><p class="row" style="margin-top:12px"><button class="btn" data-a="rep" data-v="${rep.id}">打開報告</button><button class="btn alt" data-a="mkrep">重寫一份</button></p>` : `<p>把這十二個月寫成一份報告：年度主題、四個面向、每一季的節奏，和三件可以先做的事。日期和依據都來自上面的計算。</p><p style="margin-top:12px"><button class="btn" data-a="mkrep" ${ai.current() === 'offline' ? 'disabled' : ''}>寫我的年度報告</button></p>${ai.current() === 'offline' ? '<p class="small muted" style="margin-top:8px">這裡沒有連上模型，報告暫時不能寫。走勢和理由不受影響。</p>' : ''}`}</div></div>`;
}
const yearWhy = (x, o) => `<h2>${x.title}</h2><p>${DOMAIN[S.dom][0]}${level(o.v)}，${o.v} 分。</p>${whyList(o.why, 8)}`;
function drawYear() { const el = $('#yc'); if (!el) return; const { c } = chartOf(P()); lineChart(el, yearData(c).map((d) => ({ v: d.s[S.dom].v, a: d.a, b: d.b })), S.mon); }
const yro = new ResizeObserver(() => S.tab === 'chart' && S.seg === 'year' && drawYear()); yro.observe($('#view'));
/* 合盤 */
function vMatch(p, c, z) {
  const others = everyone().filter((x) => x.id !== p.id), o = person(S.other) && S.other !== p.id ? person(S.other) : null;
  const pickr = `<div class="card"><h2>跟誰合盤</h2><div class="chips">${others.map((x) => `<button class="chip" data-a="other" data-v="${x.id}" aria-pressed="${o?.id === x.id}">${esc(x.name)}${x.demo ? '（虛構）' : ''}</button>`).join('')}<button class="chip" data-a="edit" data-v="" data-o="1">＋ 新增一個人</button></div><p class="small muted" style="margin-top:10px">輸入別人的生日前，先問過對方。</p></div>`;
  if (!o) return pickr;
  const q = chartOf(o), m = match(c, q.c, z, q.z);
  return pickr + `<div class="card"><h2>${esc(m.A)}與${esc(m.B)}</h2><dl class="kv">${Object.entries(ASP).map(([k, n]) => `<div><dt>${n}</dt><dd><b>${m.lv[k]}</b></dd></div>`).join('')}</dl><p class="small muted" style="margin-top:10px">不給契合度總分。兩個人能不能走下去，看的是下面這些地方有沒有說開。</p><p class="row" style="margin-top:12px"><button class="btn" data-a="askm" data-v="我們最容易卡在哪裡？可以怎麼相處？">問這段關係</button></p></div>
<div class="cols">${Object.entries(ASP).map(([k, n]) => `<div class="card"><h3>${n}</h3><ul class="ev">${m.asp[k].map((x) => `<li><b>${esc(x.t)}</b><br>${esc(x.n)}</li>`).join('') || '<li class="muted">這一面沒有明顯的訊號。</li>'}</ul></div>`).join('')}</div>`;
}

/* ───── 問 ───── */
const IDEAS = { 一般: ['我現在的工作該不該換？', '接下來一年，哪幾個月適合衝、哪幾個月適合收？', '我在感情裡最常重複的問題是什麼？', '最近很累，是我太拚還是方向不對？'] };
const modeNote = () => ({ claude: '回答由 Claude 依排盤結果寫成，用的是你自己的用量。', server: ai.VISITOR ? `回答由引路人主機的真AI依排盤結果寫成。${ai.remain() != null ? `今天還能問 ${ai.remain()} 次，會參算兩次，` : '每天有次數上限，'}用完會改成離線解讀，其他功能不受影響。` : '回答由引路人主機的模型依排盤結果寫成。', offline: '沒有連上模型，先用離線解讀：依據都是真的排盤結果，句子比較制式。' })[ai.current()] || '';
function vAsk() {
  const p = P(), m = S.rel && person(S.rel);
  return `<div class="wrap talk stack">${S.turns.length ? '' : `<div class="plain"><h1 style="font-size:32px">想問什麼？</h1><p class="muted" style="margin-top:6px">看的是${esc(p.name)}的盤。打開「眾術會參」，每一套會各算一次，再告訴你哪裡一致、哪裡分歧。</p></div><div class="chips">${IDEAS.一般.map((x) => `<button class="chip" data-a="send" data-v="${x}">${x}</button>`).join('')}</div>`}
<div class="turns" id="turns">${S.turns.map(turn).join('')}</div>
<div class="composer"><div class="chips"><button class="chip" data-a="deep" aria-pressed="${S.deep}">眾術會參</button><select class="mood" id="mood" aria-label="現在的心情，由你自己選"><option value="">心情：不說</option>${Object.entries(MOOD).map(([k, v]) => `<option value="${k}" ${S.mood === k ? 'selected' : ''}>心情：${v[0]}</option>`).join('')}</select>${m ? `<button class="chip" data-a="unrel" aria-pressed="true">和${esc(m.name)}的關係 ✕</button>` : ''}${S.turns.length ? '<button class="chip" data-a="clear">新對話</button>' : ''}</div><form class="ask" id="askf"><textarea id="q" rows="1" maxlength="600" placeholder="把情況說具體一點，答案會更準" aria-label="輸入你的問題"></textarea><button aria-label="${S.busy ? '停止' : '送出'}">${icon(S.busy ? 'stop' : 'send')}</button></form><p class="small muted" id="mn">${modeNote()}</p></div></div>`;
}
function turn(t, i) {
  if (t.role === 'user') return `<div class="me">${esc(t.text)}</div>`;
  if (t.safe) return `<div class="ans" data-i="${i}">${M.safe({ title: t.safe, text: t.text })}</div>`;
  const cc = t.cc;
  return `<div class="ans" data-i="${i}">${cc ? councilHtml(t) : `<div class="tx">${esc(t.text || t.wait || '')}</div>`}${t.err ? `<p class="err small" style="margin-top:8px">${esc(t.err)}</p>` : ''}${t.ev?.length && !t.live ? `<details><summary>依據（${t.ev.length} 條）</summary>${evList(t.ev)}</details>` : ''}${!t.live && t.text ? `<p class="row"><button class="link small" data-a="keep" data-v="${i}">${t.saved ? '已收進回看' : '收進回看'}</button></p>` : ''}</div>`;
}
const LN = { 1: '偏順', 0: '不明顯', '-1': '偏緩' };
function councilHtml(t) {
  const { cc, j } = t, v = (s) => j?.views?.find((x) => x.sys === s)?.text;
  return `<p class="say" style="font-size:20px;line-height:1.5">${esc(j?.total || t.wait || '')}</p><ul class="three">${cc.rows.map((r) => `<li><b>${r.sys}</b><span class="ln${r.lean}">${LN[r.lean]}</span><span>${esc(v(r.sys) || r.fact)}</span></li>`).join('')}</ul><p style="margin-top:12px"><b>${cc.rows.length} 套比對：${cc.verdict}。</b>${esc([j?.diff, j?.same].find((x) => x && x !== cc.verdict) || '')}</p>${j?.risk || j?.when || j?.step ? `<dl class="kv" style="margin-top:12px">${[['留意', j.risk], ['時機', j.when], ['先做', j.step]].filter((x) => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}<details><summary>每套各怎麼算</summary><ul class="ev">${cc.rows.map((r) => `<li><b>${r.sys}</b>${esc(r.fact)}<br><span class="muted">${r.why.map(esc).join('；') || '沒有加減分的星曜'}</span></li>`).join('')}<li class="muted">${esc(cc.how)}</li></ul></details>`;
}
const grow = (q) => { if (q) { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 130) + 'px'; } };
function paint(i, live) { const el = document.querySelector(`.ans[data-i="${i}"]`); if (!el) return; const near = innerHeight + scrollY > document.body.scrollHeight - 260; if (live) { const x = $('.tx', el); if (x) x.textContent = ai.hideTail(S.turns[i].text); } else el.outerHTML = turn(S.turns[i], i); if (near) scrollTo(0, 1e6); }
async function send(q) {
  q = q.trim(); if (!q || S.busy) return; const gd = guard(q, localTz());
  if (gd?.stop) { S.turns.push({ role: 'user', text: q, hold: true }, { role: 'assistant', text: gd.text, safe: gd.title, hold: true, at: Date.now() }); return S.tab !== 'ask' ? go('ask') : render(); }
  const p = P(), { c, z } = chartOf(p), x0 = X(c), w = now(), shape = shapeOf(q), rel = S.rel && person(S.rel), dom = rel ? 'love' : domainOf(q, S.lastDom); S.lastDom = dom;
  const hist = S.turns.filter((t) => t.text && !t.err && !t.hold).map((t) => ({ role: t.role, text: t.text })), ev = pick(pool(c, z, dom, w, worldOf(c), x0), S.used, shape); ev.forEach((e) => { S.used[e.id] = (S.used[e.id] || 0) + 1; });
  let extra = ''; if (rel) { const o = chartOf(rel), m = match(c, o.c, z, o.z), it = Object.entries(m.asp).flatMap(([k, v]) => v.filter((x) => x.p || k === 'live').map((x) => ({ sys: '合盤', id: 'm:' + x.t, t: `${ASP[k]}：${x.t}`, n: x.n }))); ev.splice(2, 9, ...it.slice(0, 8)); extra = `這題問的是${p.name}和${rel.name}兩人的關係。${rel.name}的盤：${lineOf(o.c, o.z)}`; }
  if (S.mood && MOOD[S.mood][1]) extra += (extra ? '\n' : '') + MOOD[S.mood][1]; if (gd) extra += (extra ? '\n' : '') + gd.text; const soft = (x) => [gd?.text, MOOD_PRE[S.mood], x].filter(Boolean).join('\n\n');
  S.turns.push({ role: 'user', text: q }); const t = { role: 'assistant', text: '', live: true, wait: '正在對照命盤…', ev: [], at: Date.now(), q }; S.turns.push(t); const i = S.turns.length - 1, ctl = new AbortController(); S.busy = ctl;
  if (S.deep && !rel) { const h = new Date().getHours(); t.cc = council(c, z, dom, w, h, worldOf(c), x0); t.cc.how = lunarNums(w, h).how; }
  if (S.tab !== 'ask') go('ask'); else render(); await ai.connect();
  try {
    if (ai.current() === 'offline') { await new Promise((r) => setTimeout(r, 250)); if (t.cc) { t.j = offlineCouncil(t.cc, dom); t.text = t.j.total; } else t.text = rel ? ev.filter((e) => e.sys === '合盤').slice(0, 3).map((e) => `${e.t}。${e.n}。`).join('\n\n') : soft(offline(q, dom, shape, ev)); t.ev = ev; }
    else if (t.cc) { const j = await ai.askJson(ai.councilPrompt({ q, who: whoOf(p), facts: facts(c, z), cc: t.cc, ev, dom, extra }), { signal: ctl.signal, max: 1500 }); if (!j || typeof j.total !== 'string') throw new Error('回答格式不完整'); t.j = Object.fromEntries(['total', 'same', 'diff', 'risk', 'when', 'step'].map((k) => [k, typeof j[k] === 'string' ? j[k] : ''])); t.j.views = (Array.isArray(j.views) ? j.views : []).map((v) => ({ sys: String(v.sys), text: String(v.text || '') })); t.text = t.j.total; t.ev = ev; }
    else { const r = await ai.ask(ai.chatMessages({ q, who: whoOf(p), facts: facts(c, z), ev, dom, shape, turns: hist, extra }), { signal: ctl.signal, onText: ({ text }) => { if (/^Thinking/.test(text)) return; t.text = text; paint(i, true); } }); const s = ai.splitEvidence(r.text, ev.length); t.text = s.text; t.ev = s.ids.length ? s.ids.map((n) => ev[n - 1]) : ev.slice(0, 4); }
  } catch (e) {
    if (ctl.signal.aborted) { t.text = ai.hideTail(t.text); t.err = '已停止。'; }
    else { t.err = (ai.VISITOR && e.say) ? `${e.say}先給你離線解讀。` : { rate_limited: '目前用量到上限了，先給你離線解讀。', not_granted: '你沒有允許使用模型，先給你離線解讀。' }[e.code] || '模型這次沒接上，先給你離線解讀。'; if (t.cc) { t.j = offlineCouncil(t.cc, dom); t.text = t.j.total; } else t.text = soft(offline(q, dom, shape, ev)); t.ev = ev; }
  }
  t.live = false; S.busy = null; if (S.tab === 'ask') render(true); saveChat();
}
function saveChat() { const u = S.turns.filter((t) => t.text && !t.live && !t.hold).slice(-30); if (!u.length) return; S.cid ||= 'chat-' + store.uid(); store.put({ id: S.cid, kind: 'chat', pid: P().id, at: S.cat ||= Date.now(), title: u[0].text.slice(0, 40), turns: u.map(({ role, text, ev, cc, j, err, saved }) => JSON.parse(JSON.stringify({ role, text, ev, cc, j, err, saved }))), used: S.used }); }

/* ───── 占卜 ───── */
function vGua() {
  const g = S.g;
  return `<div class="wrap stack"><div class="plain"><h1 style="font-size:32px">${g ? (g.g.kind === '解夢' ? '看這個夢' : '結果出來了') : S.mode === 'dream' ? '說一個夢' : '問一件事'}</h1>${g ? '' : `<p class="muted" style="margin-top:6px">${S.mode === 'dream' ? '醒來記得多少就寫多少，片段也可以。' : '問法越具體越好。由你擲出來，排盤由程式計算。'}</p>`}</div>${g ? guaResult(g) : guaForm()}${foot()}</div>`;
}
const TOP = { work: '工作名位', money: '錢財買賣', love: '感情', exam: '考試文書', people: '對方怎麼想', self: '自己的狀況', child: '晚輩寵物' };
function guaForm() {
  const f = S.gf ||= { q: '', topic: 'work', lines: [], n: '' };
  const ask = S.mode === 'dream' ? '' : `<div class="card stack"><label>想問的事<textarea class="ta" id="gq" rows="2" maxlength="160" placeholder="例如：這份合約三月底前談得成嗎？">${esc(f.q)}</textarea></label><div class="lb">這件事屬於<div class="chips" style="margin-top:4px">${Object.entries(TOP).map(([k, n]) => `<button class="chip" data-a="topic" data-v="${k}" aria-pressed="${f.topic === k}">${n}</button>`).join('')}</div></div></div>`;
  return `<div class="cols">${ask}<div class="card"><div class="chips">${M.MODES.map(([k, n]) => `<button class="chip" data-a="gm" data-v="${k}" aria-pressed="${S.mode === k}">${n}</button>`).join('')}</div><p class="small muted" style="margin-top:8px">${M.MODES.find((m) => m[0] === S.mode)[2]}</p>${!['liuyao', 'meihua'].includes(S.mode) ? M.castPanel(S.mode, f, S.mode === 'qimen' || S.mode === 'liuren' ? moment() : null) : S.mode === 'liuyao' ? `<div class="coins" id="coins">${(f.coins || [3, 2, 3]).map((x) => `<i class="${x === 3 ? '' : 't'}">${x === 3 ? '背' : '字'}</i>`).join('')}</div><p style="text-align:center" class="small muted">心裡想著那件事，擲六次。背為三，字為二。</p><p style="margin-top:12px"><button class="btn full" data-a="toss">${f.lines.length ? `擲第 ${f.lines.length + 1} 次` : '開始擲錢'}</button></p>${f.lines.length ? `<ul class="hx" style="margin-top:14px">${f.lines.map((v, i) => [v, i]).reverse().map(([v, i]) => `<li class="${v % 3 ? '' : 'mv'}"><span>${'初二三四五上'[i]}爻</span><span>${{ 6: '老陰 動', 7: '少陽', 8: '少陰', 9: '老陽 動' }[v]}</span><span class="b">${v % 2 ? '<i></i>' : '<i></i><i></i>'}</span><span></span></li>`).join('')}</ul>` : ''}` : `<p class="small" style="margin-top:12px">用現在的時間起卦，或報一個三位數以上的數字。</p><p class="row" style="margin-top:12px"><button class="btn" data-a="mh" data-v="time">以現在的時間起卦</button></p><label style="margin-top:14px">報數<input id="gn" inputmode="numeric" maxlength="9" placeholder="例如 318" value="${esc(f.n)}"></label><p style="margin-top:10px"><button class="btn alt" data-a="mh" data-v="num">用這個數字起卦</button></p>`}</div></div>`;
}
const hexLine = (y) => `<span class="b">${y ? '<i></i>' : '<i></i><i></i>'}</span>`;
function guaResult(r) {
  const g = r.g, j = r.j;
  const body = M.B[g.kind] ? M.B[g.kind](g) : g.kind === '六爻' ? `<div class="card"><h2>${g.hex.name}${g.to ? `，變${g.to.name}` : '，六爻安靜'}</h2><p class="small muted">${g.hex.palace}宮${g.hex.gen}，${g.month}月${g.day}日，旬空${g.voids}</p><ul class="hx" style="margin-top:12px">${[...g.yao].reverse().map((y) => `<li class="${y.moving ? 'mv' : ''} ${y.i === j.y.i ? 'us' : ''}"><span class="muted">${y.beast}</span><span>${y.kin}${y.gz}</span>${hexLine(y.yang)}<span><em>${y.shi ? '世' : y.ying ? '應' : ''}</em> ${y.to ? `化${y.to.kin}${y.to.gz}` : ''}${y.void ? ' 空' : ''}${y.hide ? ` <span class="muted">伏${y.hide.kin}${y.hide.gz}</span>` : ''}</span></li>`).join('')}</ul></div><div class="card"><h2>${j.lean}</h2><p>${j.label}。</p>${whyList(j.why)}<p class="small muted" style="margin-top:8px">應期參考：${j.when.join('；')}。</p></div>`
    : `<div class="card"><h2>${g.hex.name}，互${g.mid.name}，變${g.to.name}</h2><p class="small muted">${esc(g.how)}。第 ${g.moving} 爻動。</p><div class="row" style="gap:26px;margin-top:14px">${[['本卦', g.hex], ['互卦', g.mid], ['變卦', g.to]].map(([n, h]) => `<div style="width:64px"><div class="hx" style="gap:6px">${[...h.bits].reverse().map((b, k) => `<div class="b ${n === '本卦' && 6 - k === g.moving ? 'mvb' : ''}" style="display:flex;gap:10px;height:9px">${(b === '1' ? [1] : [1, 1]).map(() => `<i style="flex:1;border-radius:2px;background:${n === '本卦' && 6 - k === g.moving ? 'var(--ember)' : 'var(--ink)'}"></i>`).join('')}</div>`).join('')}</div><p class="small muted" style="text-align:center;margin-top:6px">${n}</p></div>`).join('')}</div></div><div class="card"><h2>${g.lean}</h2><p>體卦${g.body}屬${g.bodyE}，用卦${g.use}屬${g.useE}。</p>${whyList(g.parts.map((p) => ({ p: p.p, t: `${p.w}${p.t}屬${p.e}，${p.rel}` })))}</div>`;
  return `<div class="card"><p class="small muted">${g.kind === '解夢' ? '你的夢' : '你問的是'}</p><p class="say" style="font-size:20px">${esc(r.q)}</p></div><div class="cols">${body}</div><div class="card"><h2>${g.kind === '解夢' ? '引路人看這個夢' : '引路人解給你聽'}</h2><div id="gt" style="white-space:pre-wrap">${esc(r.text || (r.live ? '正在看卦…' : ''))}</div>${r.err ? `<p class="small muted" style="margin-top:8px">${esc(r.err)}</p>` : ''}${r.live ? '' : `<p class="row" style="margin-top:14px"><button class="btn" data-a="keepg">${r.saved ? '已收進回看' : '收進回看'}</button><button class="btn alt" data-a="regua">${g.kind === '解夢' ? '再說一個夢' : '再問一件事'}</button></p>`}</div>`;
}
function guaText(r) { const g = r.g, j = r.j; return M.T[g.kind] ? M.T[g.kind](g) : g.kind === '六爻' ? [`${g.hex.name}${g.to ? '之' + g.to.name : '（靜卦）'}，${g.hex.palace}宮${g.hex.gen}，${g.month}月${g.day}日，旬空${g.voids}`, ...g.yao.map((y) => `${'初二三四五上'[y.i - 1]}爻 ${y.beast} ${y.kin}${y.gz}${y.shi ? ' 世' : ''}${y.ying ? ' 應' : ''}${y.to ? ` 動化${y.to.kin}${y.to.gz}` : ''}${y.void ? ' 空' : ''}${y.hide ? ` 伏${y.hide.kin}${y.hide.gz}` : ''}`), `${j.label}；${j.why.map((x) => `${x.t}(${sign(x.p)})`).join('；')}；應期參考 ${j.when.join('；')}`].join('\n') : `${g.hex.name}，互${g.mid.name}，變${g.to.name}，動第${g.moving}爻；體${g.body}${g.bodyE}，用${g.use}${g.useE}\n${g.parts.map((p) => `${p.w}${p.t}${p.e}：${p.rel}`).join('\n')}`; }
async function finishGua(g) {
  if (stopped()) return; const f = S.gf, p = P(), r = S.g = { q: f.q.trim() || `${TOP[f.topic]}這件事，接下來會怎麼走？`, topic: f.topic, g, live: true, at: Date.now() }; if (g.kind === '六爻') r.j = judge(g, f.topic, p.sex); S.gf = null; render(); await ai.connect();
  const lean = r.j?.lean || g.lean, off = () => { const pl = M.plain(g); if (pl) return pl; const why = (r.j ? r.j.why : g.parts.map((x) => ({ p: x.p, t: `${x.w}${x.t}${x.rel}` }))), up = why.filter((x) => x.p > 0).map((x) => x.t), dn = why.filter((x) => x.p < 0).map((x) => x.t); return `這件事${lean}。\n\n${up.length ? `幫得上忙的是${up.join('、')}。` : '眼前沒有明顯的助力。'}${dn.length ? `卡住的是${dn.join('、')}。` : ''}\n\n${r.j ? `時間上可以留意${r.j.when[r.j.when.length - 1]}。` : ''}${dn.length > up.length ? '先補條件，再談推進。' : '條件談清楚就可以往前一步。'}`; };
  try { if (ai.current() === 'offline') r.text = off(); else { const x = await ai.ask(ai.guaPrompt({ q: r.q, who: '', facts: facts(chartOf(p).c, chartOf(p).z), gua: g.kind, text: guaText(r), verdict: lean }), { onText: ({ text }) => { if (/^Thinking/.test(text)) return; r.text = text; const e = $('#gt'); if (e && S.g === r) e.textContent = text; } }); r.text = x.text; } } catch (e) { r.text = off(); r.err = ai.VISITOR && e.say ? `${e.say}這是離線解讀。` : '模型這次沒接上，這是離線解讀。'; }
  r.live = false; if (S.tab === 'gua' && S.g === r) render(true);
}

/* ───── 回看 ───── */
const HIT = { yes: '說中', part: '一部分', no: '沒說中' };
function vBack() {
  const n = store.all('note'), done = n.filter((x) => x.hit), chats = store.all('chat'), c = (k) => done.filter((x) => x.hit === k).length;
  return `<div class="wrap stack"><div class="plain"><h1 style="font-size:32px">回頭看</h1><p class="muted" style="margin-top:6px">算命常只記得準的。這裡把每次說的話留下來，過一陣子再由你自己打分。</p></div>
<div class="card"><h2>${done.length ? `${done.length} 則看過，${c('yes')} 則說中` : '還沒有打過分的紀錄'}</h2><p class="small muted">${done.length ? `一部分 ${c('part')} 則，沒說中 ${c('no')} 則。只算你自己的紀錄，不和別人合計。` : '在問答或占卜結果按「收進回看」，它就會出現在這裡。'}</p>${done.length > 1 ? `<details><summary>每一套各說中多少</summary><ul class="ev">${Object.entries(done.reduce((a, x) => { const k = a[x.type] ||= [0, 0]; k[0]++; if (x.hit === 'yes') k[1]++; return a; }, {})).map(([k, [n, y]]) => `<li><b>${esc(k)}</b>${n} 則裡說中 ${y} 則${n < 5 ? '，還太少，先別下結論' : ''}</li>`).join('')}</ul></details>` : ''}</div>
${n.length ? `<div class="card">${n.map((x) => `<div class="note"><p class="small muted">${new Date(x.at).toLocaleDateString('zh-TW')}，${esc(x.type)}，${esc(x.who || '')}</p><p class="say" style="font-size:18px">${esc(x.q)}</p><details><summary>當時說了什麼</summary><p style="white-space:pre-wrap">${esc(x.text)}</p></details><div class="chips">${Object.entries(HIT).map(([k, t]) => `<button class="chip" data-a="hit" data-v="${x.id}" data-k="${k}" aria-pressed="${x.hit === k}">${t}</button>`).join('')}<button class="link small" data-a="deln" data-v="${x.id}">刪除</button></div></div>`).join('')}</div>` : ''}
${chats.length ? `<div class="card"><h2>之前的對話</h2><ul class="list">${chats.slice(0, 20).map((x) => `<li><button class="it" data-a="openc" data-v="${x.id}"><b>${esc(x.title)}</b><span class="small muted">${new Date(x.at).toLocaleDateString('zh-TW')}，${esc(person(x.pid)?.name || '已刪除的命盤')}</span></button></li>`).join('')}</ul></div>` : ''}
<div class="card"><h2>你的資料</h2><p class="small">${{ account: '命盤、對話和紀錄存在你的 Claude 帳號裡，只有你看得到，換裝置也在。', browser: '命盤、對話和紀錄只存在這個瀏覽器，清除瀏覽資料就會消失。', memory: '這個瀏覽器不允許儲存，關掉頁面就會消失。' }[store.place()]}排盤在你的裝置上計算。問問題時，會把排盤結果、稱呼和你的問題交給模型，不會送出生地點和確切生日。</p><p style="margin-top:6px"><button class="link small" data-a="wipe">刪除全部資料</button></p></div>${foot()}</div>`;
}

/* ───── 表單與彈窗 ───── */
function people() { const real = store.all('profile'), cur = P().id; sheet(`<h2>看誰的盤</h2><ul class="list">${(real.length ? real : DEMO).map((p) => `<li class="row sp"><button class="it" style="width:auto;flex:1" data-a="who" data-v="${p.id}"><b>${esc(p.name)}${p.id === cur ? '，目前' : ''}</b><span class="small muted">${esc(dateOf(p))}${p.demo ? '，虛構範例' : ''}</span></button>${p.demo ? '' : `<button class="link small" data-a="edit" data-v="${p.id}">修改</button>`}</li>`).join('')}</ul><button class="btn" data-a="edit" data-v="">新增命盤</button><button class="btn alt" data-a="close">關閉</button>`); }
function editForm(id, asOther) {
  const p = (id && store.get(id)) || { sex: '', place: '台北' }, known = !p.place || find(p.place);
  sheet(`<h2>${id ? '修改出生資料' : asOther ? '新增一個人' : '建立命盤'}</h2><form id="pf" class="stack" data-id="${id || ''}" data-o="${asOther ? 1 : ''}"><div class="g2"><label>稱呼<input id="f-name" maxlength="20" required value="${esc(p.name || '')}" autocomplete="off"></label><label>性別<select id="f-sex" required><option value="">請選擇</option>${['男', '女'].map((s) => `<option ${p.sex === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label></div><p class="small muted">性別用來決定大運順逆。</p>
<div class="g2"><label>國曆生日<input id="f-date" type="date" min="1901-01-01" max="2099-12-31" required value="${p.y ? `${p.y}-${pad(p.m)}-${pad(p.d)}` : ''}"></label><label>出生時間<input id="f-time" type="time" value="${p.h != null && !p.unknown ? `${pad(p.h)}:${pad(p.mi)}` : ''}" ${p.unknown ? 'disabled' : 'required'}></label></div>
<label class="ck"><input type="checkbox" id="f-unk" ${p.unknown ? 'checked' : ''}><span>不知道出生時間</span></label>
<label>出生地<select id="f-place">${GROUPS.map((g) => `<optgroup label="${g.g}">${g.c.map((c) => `<option ${p.place === c.n ? 'selected' : ''}>${c.n}</option>`).join('')}</optgroup>`).join('')}<option value="*" ${known ? '' : 'selected'}>其他地點，自己填經度</option></select></label>
<div class="g2" id="f-other" ${known ? 'hidden' : ''}><label>時區<select id="f-tz">${(Intl.supportedValuesOf?.('timeZone') || ['Asia/Taipei']).map((t) => `<option ${(p.tz || localTz()) === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>經度，西經填負數<input id="f-lon" inputmode="decimal" value="${p.lon ?? ''}" placeholder="121.5"></label></div>
<details><summary>排盤設定</summary><label class="ck" style="margin:8px 0"><input type="checkbox" id="f-solar" ${p.solar === false ? '' : 'checked'}><span>用真太陽時定時辰<br><span class="small muted">依出生地經度和均時差換算，夏令時間會自動扣除。</span></span></label><label class="ck"><input type="checkbox" id="f-zi" ${p.zi === 'zi23' ? 'checked' : ''}><span>晚上 11 點就換日柱<br><span class="small muted">不勾則零點換日，分早晚子時。</span></span></label></details>
<p class="err" id="f-err" role="alert"></p><button class="btn" type="submit">${id ? '儲存' : '排盤'}</button><button class="btn alt" type="button" data-a="close">取消</button>${id ? `<button class="link small" type="button" data-a="delp" data-v="${id}">刪除這張命盤</button>` : ''}</form>`);
  const u = $('#f-unk'), t = $('#f-time'); u.onchange = () => { t.disabled = u.checked; t.required = !u.checked; }; $('#f-place').onchange = (e) => { $('#f-other').hidden = e.target.value !== '*'; };
}
function saveProfile(f) {
  const [y, m, d] = $('#f-date').value.split('-').map(Number), unk = $('#f-unk').checked, [h, mi] = ($('#f-time').value || '12:00').split(':').map(Number), pl = $('#f-place').value, err = $('#f-err'), lon = parseFloat($('#f-lon').value), t = now();
  if (!$('#f-name').value.trim()) return (err.textContent = '請填稱呼。'); if (!(y >= 1901 && y <= 2099)) return (err.textContent = '年份請填 1901 到 2099。'); if (Date.UTC(y, m - 1, d) > Date.UTC(t.y, t.m - 1, t.d)) return (err.textContent = '生日不能在今天之後。'); if (pl === '*' && !(lon >= -180 && lon <= 180)) return (err.textContent = '經度請填 -180 到 180 之間的數字。');
  const old = f.dataset.id && store.get(f.dataset.id), p = { ...(old || {}), kind: 'profile', name: $('#f-name').value.trim(), sex: $('#f-sex').value, y, m, d, h: unk ? null : h, mi: unk ? null : mi, unknown: unk, place: pl === '*' ? `東經 ${lon}` : pl, solar: $('#f-solar').checked, zi: $('#f-zi').checked ? 'zi23' : 'midnight' }; delete p.tz; delete p.lon; if (pl === '*') { p.tz = $('#f-tz').value; p.lon = lon; if (lon < 0) p.place = `西經 ${-lon}`; }
  const first = !store.all('profile').length; if (f.dataset.o) { S.meOther = P().id; } store.put(p); delete S.trial[p.id];
  if (f.dataset.o) { S.other = p.id; if (P().id === p.id) S.pid = S.meOther; } else { S.pid = p.id; if (!old) { S.turns = []; S.used = {}; S.cid = null; S.cat = null; S.rel = null; } if (first) S.tab = 'today'; } S.luck = null; closeSheet(); render(); toast(old ? '已更新命盤' : '命盤排好了');
}
function pickSheet(pur) {
  const k = S.pk ||= { pur: '簽約談合作', who: '', wk: false }; if (pur) k.pur = pur; const p = P(), { c } = chartOf(p), grp = Object.keys(PG).find((g) => PG[g].includes(k.pur)), o = k.who && person(k.who), two = ['婚嫁', '家居', '大事'].includes(grp), list = [c, ...(two && o ? [chartOf(o).c] : [])], r = choose(list, k.pur, now(), 120, { weekend: k.wk }), yd = yearDirs(yearPillar(baziYear(now()))[1]), cut = Object.entries(r.cut).filter((x) => x[1]).map(([n, v]) => `${n} ${v} 天`).join('、');
  sheet(`<h2>挑日子</h2><div class="seg many" role="group" aria-label="用途分類">${Object.keys(PG).map((g) => `<button data-a="pick" data-v="${PG[g][0]}" aria-pressed="${g === grp}">${g}</button>`).join('')}</div><div class="chips">${PG[grp].map((x) => `<button class="chip" data-a="pick" data-v="${x}" aria-pressed="${x === k.pur}">${x}</button>`).join('')}<button class="chip" data-a="pkw" aria-pressed="${k.wk}">只要週末</button></div>${two ? `<label>一起看誰的盤<select id="pk-who"><option value="">只看我</option>${everyone().filter((x) => x.id !== p.id).map((x) => `<option value="${x.id}" ${k.who === x.id ? 'selected' : ''}>${esc(x.name)}${x.demo ? '（虛構）' : ''}</option>`).join('')}</select></label>` : ''}<p class="small muted">接下來 120 天，刪掉${cut || '的是 0 天'}，剩下的照${list.length > 1 ? '兩個人' : '你'}的盤排序。</p>${k.pur === '看診檢查' ? '<p class="small">身體不舒服不用挑日子，能掛到最近的就去。這裡只適合排例行檢查。</p>' : ''}${r.list.length ? `<ul class="list">${r.list.map((x) => `<li style="padding:12px 0"><b class="say" style="font-size:20px">${x.w.m} 月 ${x.w.d} 日，星期${x.wd}</b><br><span class="small">${x.di.day}日，農曆${x.di.lunar}。${x.best.length ? `好時段${x.best.map((h) => `${h.from} 點到 ${h.to} 點`).join('、')}。` : ''}<br>${x.why.map(esc).join('；')}。</span></li>`).join('')}</ul>` : '<p>這段期間沒有同時符合的日子，先拿掉週末的限制，或換一個相近的用途。</p>'}<details><summary>怎麼挑的</summary><p class="small muted">先留黃曆有宜的日子，再刪掉沖到日支和年支的，${r.big ? '大事再避開月破、歲破、四離四絕和楊公忌。' : '日常小事只避沖。'}今年太歲在${yd.tai}，歲破在${yd.po}，三殺在${yd.san}，動土盡量避開這幾面。日子只是輔助，證件、合約和天氣更要先看。</p></details><button class="btn alt" data-a="close">關閉</button>`);
}
async function makeReport(btn) {
  const p = P(), { c, z } = chartOf(p); btn.disabled = true; btn.textContent = '正在寫，約需一分鐘…';
  const ms = nextMonths(c, now(), 12).map((m) => { const s = score(c, monthLayers(c, m.by, m)); return `${m.y}/${m.from.m}/${m.from.d}-${m.to.m}/${m.to.d} ${m.gz}月：${DOMS.map((d) => `${DOMAIN[d][0]}${s[d].v}`).join(' ')}；${DOMS.map((d) => s[d].why[0]?.t).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 2).join('，')}`; }), ev = DOMS.flatMap((d) => pool(c, z, d, now()).filter((e) => e.sys !== '時運' || !/best|low/.test(e.id)).slice(0, 9)).filter((e, i, a) => a.findIndex((x) => x.id === e.id) === i);
  const prompt = `${ai.RULES}\n\n對象：${whoOf(p)}\n盤面：${lineOf(c, z)}\n\n十二個節氣月的分數（50 是自己的平常水準）：\n${ms.join('\n')}\n\n依據：\n${ev.map((e, i) => `${i + 1}. [${e.sys}] ${e.t}。${e.n}`).join('\n')}\n\n寫一份接下來十二個月的年度報告。每段都要講到具體依據，四個面向不可重複同一個重點。只輸出 JSON：{"theme":"年度主題，兩句","work":"工作，120字","money":"財務，只談收支節奏與習慣，不談投資標的，120字","love":"關係，120字","self":"身心，只談步調與休息，不談疾病，120字","seasons":[{"span":"日期範圍","text":"60字"}],"steps":["三件可以先做的事"],"check":"三個月後可以回頭核對的一句話"}，seasons 四筆。`;
  try { const j = await ai.askJson(prompt, { max: 1600 }); if (typeof j?.theme !== 'string') throw 0; const s = (x) => (typeof x === 'string' ? x : ''); const r = store.put({ kind: 'report', pid: p.id, data: { theme: s(j.theme), work: s(j.work), money: s(j.money), love: s(j.love), self: s(j.self), seasons: (j.seasons || []).slice(0, 4).map((x) => ({ span: s(x.span), text: s(x.text) })), steps: (j.steps || []).slice(0, 3).map(s), check: s(j.check) } }); render(true); report(r.id); } catch { btn.disabled = false; btn.textContent = '再試一次'; toast('報告這次沒寫完，請再試一次'); }
}
function report(id) { const r = store.get(id), d = r.data, p = person(r.pid); sheet(`<article class="rep"><p class="small muted">${new Date(r.at).toLocaleDateString('zh-TW')}，${esc(p?.name || '')}</p><h2>${esc(d.theme)}</h2>${DOMS.map((k) => `<h3>${DOMAIN[k][0]}</h3><p>${esc(d[k])}</p>`).join('')}<h3>四段節奏</h3>${d.seasons.map((s) => `<p><b>${esc(s.span)}</b> ${esc(s.text)}</p>`).join('')}<h3>先做這三件</h3><ol style="padding-left:1.3em;list-style:decimal">${d.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><h3>之後回頭核對</h3><p>${esc(d.check)}</p></article><button class="btn" data-a="keepr" data-v="${id}">收進回看</button><button class="btn alt" data-a="close">關閉</button>`); }
const note = (type, q, text) => store.put({ kind: 'note', type, q, text, who: P().name });

/* ───── 事件 ───── */
const A = {
  tab: (v) => go(v, v === 'today' ? { day: now(), hour: null } : {}), seg: (v) => { S.seg = v; render(true); }, people, edit: (v, e) => editForm(v, e.dataset.o), close: closeSheet, who: (v) => { if (S.pid !== v) { S.pid = v; S.turns = []; S.used = {}; S.cid = null; S.cat = null; S.rel = null; S.luck = null; } closeSheet(); render(); },
  day: (v) => { const [y, m, d] = v.split('-').map(Number); S.day = { y, m, d }; S.hour = null; render(true); }, hour: (v) => { S.hour = v; render(true); },
  why: (v) => { const { c } = chartOf(P()), t = today(c, S.day), o = t.s[v]; sheet(`<h2>${DOMAIN[v][0]}，${level(o.v)}</h2><p>${o.v} 分。50 是你自己的平常水準，不跟別人比。</p>${whyList(o.why, 12)}<p class="small muted">這是引路人自訂的計分規則，用來比較日子的相對高低，不是古籍定數。</p><button class="btn" data-a="askq" data-v="${S.day.m}/${S.day.d} 的${DOMAIN[v][0]}面${level(o.v)}，實際上我可以怎麼安排？">問這一面</button><button class="btn alt" data-a="close">關閉</button>`); },
  pick: (v) => pickSheet(v || undefined), pkw: () => { S.pk.wk = !S.pk.wk; pickSheet(); }, luck: (v) => { S.luck = +v; render(true); }, yr: (v) => { const { c } = chartOf(P()), y = +v, s = score(c, yearLayers(c, y)); sheet(`<h2>${y} ${yearPillar(y)}年</h2>${DOMS.map((d) => `<div><h3>${DOMAIN[d][0]}，${level(s[d].v)}</h3>${whyList(s[d].why, 3)}</div>`).join('')}<button class="btn" data-a="askq" data-v="${y} 年我該把重心放在哪裡？">問這一年</button><button class="btn alt" data-a="close">關閉</button>`); },
  pal: (v) => { S.pal = v; render(true); }, try: (v) => { S.trial[P().id] = +v; render(); }, untry: () => { delete S.trial[P().id]; render(); }, dom: (v) => { S.dom = v; render(true); }, span: (v) => { S.span = v; S.mon = 0; render(true); }, mon: (v) => { S.mon = +v; drawYear(); const x = yearData(chartOf(P()).c)[S.mon]; $('#yw').innerHTML = yearWhy(x, x.s[S.dom]); },
  other: (v) => { S.other = v; render(true); }, mkrep: (_, e) => makeReport(e), rep: report, keepr: (v) => { const d = store.get(v).data; note('年度報告', d.theme, d.check); closeSheet(); toast('已收進回看'); },
  askq: (v) => { if ($('#sheet').open) closeSheet(); S.rel = null; send(v); }, askm: (v) => { S.rel = S.other; S.turns = []; S.cid = null; S.cat = null; send(v); }, send: (v) => send(v), deep: () => { S.deep = !S.deep; const d = $('#q').value; render(true); $('#q').value = d; }, unrel: () => { S.rel = null; render(true); }, clear: () => { S.busy?.abort(); Object.assign(S, { turns: [], used: {}, cid: null, cat: null, rel: null, busy: null }); render(); },
  keep: (v) => { const t = S.turns[+v]; if (t.saved) return; t.saved = true; note(t.cc ? '眾術會參' : '問答', S.turns[+v - 1]?.text || '', t.text + (t.j?.when ? `\n時機：${t.j.when}` : '') + (t.j?.risk ? `\n留意：${t.j.risk}` : '')); render(true); saveChat(); toast('已收進回看'); },
  gm: (v) => { keepG(); if (S.mode !== v) S.gf.lines = []; S.mode = v; render(true); }, topic: (v) => { keepG(); S.gf.topic = v; render(true); }, regua: () => { S.g = null; render(); }, keepg: () => { if (S.g.saved) return; S.g.saved = true; note(S.g.g.kind, S.g.q, `${M.title(S.g.g)}，${S.g.j?.lean || S.g.g.lean}。\n${S.g.text}`); render(true); toast('已收進回看'); },
  toss: async (_, b) => { keepG(); if (stopped()) return; const f = S.gf; b.disabled = true; $('#coins').classList.add('go'); const r = new Uint8Array(3); crypto.getRandomValues(r); f.coins = [...r].map((x) => (x & 1 ? 3 : 2)); await new Promise((z) => setTimeout(z, matchMedia('(prefers-reduced-motion:reduce)').matches ? 50 : 560)); f.lines.push(f.coins.reduce((a, x) => a + x, 0)); if (f.lines.length === 6) { const d = today(chartOf(P()).c, now()).di; finishGua(liuyao(f.lines, d.month, d.day)); } else if (S.tab === 'gua') render(true); },
  stalk: async (_, b) => { keepG(); if (stopped()) return; b.disabled = true; await pause(260); S.gf.lines.push(stalkLine().v); if (S.gf.lines.length === 6) finishGua(yi(S.gf.lines)); else if (S.tab === 'gua') render(true); },
  cast: async (v, b) => { keepG(); if (stopped()) return; if (v === 'dream' && (S.gf.dream || '').trim().length < 4) return toast('先寫下夢到什麼'); b.disabled = true; $('#disc, .deck')?.classList.add('go'); await pause(620); const f = S.gf, sx = P().sex, m = moment(); finishGua({ lingqi: () => lingqi(throw12()), tarot, rune: runes, qimen: () => { const g = qimen(m.day, m.hour, m.term); g.r = readQimen(g, f.topic); g.lean = g.r.lean; return g; }, liuren: () => { const g = liuren(m.day, m.hour, m.term); g.r = readLiuren(g, f.topic, sx); g.lean = g.r.lean; return g; }, taixuan: () => taixuan([1, 2, 3, 4].map(() => xuanPart()), m.h), dream: () => { f.q = f.dream; return dream(f.dream, f.feel, f.again); } }[v]()); },
  feel: (v) => { keepG(); S.gf.feel = S.gf.feel === v ? '' : v; render(true); }, look: (v, e) => { const p = P(), f = S.lk, k = e.dataset.k; f[k] = f[k] === v ? '' : v; keepP(p, 'lk'); render(true); }, yun: (v) => { S.pl.deg = $('#p-deg').value.trim(); S.pl.yun = +v; render(true); }, placego: () => { const p = P(), f = S.pl, v = $('#p-deg').value.trim(), n = +v; f.deg = v; f.err = v && !(n >= 0 && n <= 360) ? '度數請填 0 到 360。' : v ? '' : '先填度數。'; if (!f.err) keepP(p, 'pl'); render(true); },
  namego: () => { const v = (i) => $(i).value.trim(), f = { pid: P().id, cn: v('#n-cn'), en: v('#n-en'), hd: v('#n-hd') }; if (f.cn && (!isCJK(f.cn) || !wuge(f.cn))) f.err = '中文姓名請填二到五個漢字。'; else if (!f.cn && !f.en && !f.hd) f.err = '先填一個名字。'; S.nm = f; const p = P(); if (!p.demo && !f.err) store.put({ ...p, nm: { cn: f.cn, en: f.en, hd: f.hd } }); render(true); },
  mh: (v) => { keepG(); let n; if (v === 'time') n = lunarNums(now(), new Date().getHours()); else { const s = (S.gf.n || '').replace(/\D/g, ''); if (s.length < 3) return toast('請填三位數以上的數字'); const k = Math.floor(s.length / 2), sum = (x) => [...x].reduce((a, c) => a + +c, 0), a = sum(s.slice(0, k)), b = sum(s.slice(k)); n = { up: a, low: b, mv: a + b, how: `報數 ${s}，前段${a}為上卦，後段${b}為下卦，合計${a + b}取動爻` }; } finishGua(meihua(n.up, n.low, n.mv, n.how)); },
  hit: (v, e) => { const n = store.get(v); n.hit = n.hit === e.dataset.k ? null : e.dataset.k; store.put(n); render(true); }, deln: (v) => { store.del(v); render(true); }, openc: (v) => { const c = store.get(v); if (person(c.pid)) S.pid = c.pid; S.turns = JSON.parse(JSON.stringify(c.turns)); S.used = { ...(c.used || {}) }; S.cid = v; S.cat = c.at; S.rel = null; go('ask'); },
  delp: (v) => { const p = store.get(v); sheet(`<h2>刪除${esc(p.name)}的命盤？</h2><p>刪掉後不能復原。之前的對話和回看紀錄會留著。</p><button class="btn" data-a="delp2" data-v="${v}">刪除命盤</button><button class="btn alt" data-a="close">保留</button>`); }, delp2: (v) => { store.del(v); if (S.pid === v) { S.pid = null; S.turns = []; S.cid = null; } closeSheet(); render(); toast('已刪除命盤'); },
  wipe: () => sheet('<h2>刪除全部資料？</h2><p>命盤、對話、報告和回看紀錄都會刪掉，不能復原。</p><button class="btn" data-a="wipe2">全部刪除</button><button class="btn alt" data-a="close">保留</button>'), wipe2: () => { store.wipe(); Object.assign(S, { pid: null, turns: [], used: {}, cid: null, cat: null, other: null, rel: null, trial: {} }); closeSheet(); render(); toast('已全部刪除'); },
};
const pause = (ms) => new Promise((z) => setTimeout(z, matchMedia('(prefers-reduced-motion:reduce)').matches ? 50 : ms));
function stopped() { const g = guard((S.mode === 'dream' ? S.gf?.dream : S.gf?.q) || '', localTz()); if (!g?.stop) return false; sheet(`${M.safe(g)}<button class="btn alt" data-a="close">關閉</button>`); return true; }
function keepG() { S.gf ||= { q: '', topic: 'work', lines: [], n: '' }; const q = $('#gq'), n = $('#gn'); if (q) S.gf.q = q.value; if (n) S.gf.n = n.value; const x = $('#dq'); if (x) { S.gf.dream = x.value; S.gf.again = $('#dagain').checked; } }
addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset.v, b); else if (e.target.id === 'sheet') closeSheet(); });
addEventListener('keydown', (e) => { const b = e.target.closest?.('g[data-a]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); A[b.dataset.a](b.dataset.v, b); } });
addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'pf') saveProfile(e.target); if (e.target.id === 'askf') { if (S.busy) S.busy.abort(); else { const q = $('#q'), v = q.value; q.value = ''; send(v); } } });
addEventListener('change', (e) => { const t = e.target; if (t.id === 'mood') S.mood = t.value; if (t.id === 'pk-who') { S.pk.who = t.value; pickSheet(); } if (t.dataset.c === 'form') { const f = S.pl; (f.form ||= {})[t.value] = t.checked; f.deg = $('#p-deg').value.trim(); f.open = t.closest('details').dataset.k; keepP(P(), 'pl'); render(true); } });
addEventListener('input', (e) => { if (e.target.id === 'q') grow(e.target); });

store.open(() => { const a = document.activeElement; if (S.busy || $('#sheet').open || (a && /TEXTAREA|INPUT|SELECT/.test(a.tagName))) return; render(true); }).then(() => { const q = S.draft; render(); if (q && $('#q')) $('#q').value = q; ai.connect().then(() => { const m = $('#mn'); if (m) m.textContent = modeNote(); if (S.tab === 'chart' && S.seg === 'year') render(true); }); });
