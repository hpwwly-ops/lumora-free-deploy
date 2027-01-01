// 新引擎的畫面：只負責把算好的結果排成看得懂的樣子，每個畫面都分「白話」和「怎麼算的」兩層。
import { esc, whyList, sign } from './ui.js';
import { MODES2, panel2, B2, T2, P2 } from './more2.js';
export { heHtml, skyHtml, placeHtml, lookHtml } from './more2.js';
export const MODES = [
  ['liuyao', '六爻', '事情成不成、要等多久'], ['meihua', '梅花', '不擲錢，用時間或數字起卦'], ['yi', '易經', '想讀一段經文、看處境怎麼變'], ['lingqi', '靈棋', '外面、人、自己三邊分開看'], ['tarot', '塔羅', '感情和心裡的結'], ['rune', '盧恩', '三句話的提醒'], ...MODES2,
];
const d = (s, h) => `<details><summary>${s}</summary>${h}</details>`;
export const kv = (rows) => `<dl class="kv">${rows.filter((r) => r && r[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
const bar = (y, mv) => `<span class="b">${y ? '<i></i>' : '<i></i><i></i>'}</span>`;
const LNM = { 6: '老陰 動', 7: '少陽', 8: '少陰', 9: '老陽 動' };
export const castLines = (ls) => ls.length ? `<ul class="hx" style="margin-top:14px">${ls.map((v, i) => [v, i]).reverse().map(([v, i]) => `<li class="${v % 3 ? '' : 'mv'}"><span>${'初二三四五上'[i]}爻</span><span>${LNM[v]}</span>${bar(v % 2)}<span></span></li>`).join('')}</ul>` : '';
export function castPanel(mode, f, m) {
  if (MODES2.some((x) => x[0] === mode)) return panel2(mode, f, m);
  const n = f.lines.length;
  if (mode === 'yi') return `<p class="small" style="margin-top:12px">四十九根蓍草，分成兩堆、數四根一組，三次得一爻。每按一次由程式隨機分一次。</p><p style="margin-top:12px"><button class="btn full" data-a="stalk">${n ? `分第 ${n + 1} 爻` : '開始分蓍草'}</button></p>${castLines(f.lines)}`;
  if (mode === 'lingqi') return `<div class="disc" id="disc">${Array.from({ length: 12 }, () => '<i></i>').join('')}</div><p class="small muted" style="text-align:center">十二枚棋，上、中、下各四枚，一面有字。一次擲下。</p><p style="margin-top:12px"><button class="btn full" data-a="cast" data-v="lingqi">擲下十二枚</button></p>`;
  if (mode === 'tarot') return `<div class="deck">${'<i></i>'.repeat(3)}</div><p class="small muted" style="text-align:center">七十八張全副牌，抽三張：眼前、卡住的、可走的。</p><p style="margin-top:12px"><button class="btn full" data-a="cast" data-v="tarot">抽三張</button></p>`;
  if (mode === 'rune') return `<div class="deck st">${'<i></i>'.repeat(3)}</div><p class="small muted" style="text-align:center">二十四個盧恩符文，抽三個：起因、現在、接下來。</p><p style="margin-top:12px"><button class="btn full" data-a="cast" data-v="rune">抽三個</button></p>`;
  return '';
}
const mini = (n, bits, mk = []) => `<div style="width:64px"><div class="hx" style="gap:6px">${[...bits].map((b, k) => [b, k]).reverse().map(([b, k]) => `<div style="display:flex;gap:10px;height:9px">${(b === '1' ? [1] : [1, 1]).map(() => `<i style="flex:1;border-radius:2px;background:${mk.includes(k) ? 'var(--ember)' : 'var(--ink)'}"></i>`).join('')}</div>`).join('')}</div><p class="small muted" style="text-align:center;margin-top:6px">${n}</p></div>`;
export const B = {
  易學: (g) => `<div class="card"><h2>${g.hex.full}${g.to ? `，走向${g.to.full}` : '，六爻不變'}</h2><p>${g.mean}。</p><div class="row" style="gap:26px;margin-top:14px">${mini('本卦', g.a, g.mv)}${g.to ? mini('之卦', g.b) : ''}${mini('互卦', g.mid.bits)}</div>${kv([['這次讀', esc(g.say.join(' '))], ['先做', g.step]]).replace('<dl class="kv">', '<dl class="kv" style="margin-top:14px">')}${d('換幾個角度看', kv([['裡面', `互卦${g.mid.name}：${g.mid.t}`], ['反過來', `錯卦${g.flip.name}：${g.flip.t}`], ['對方看', `綜卦${g.turn.name}：${g.turn.t}`], g.to && ['之後', `之卦${g.to.name}：${g.to.t}`]]))}</div><div class="card"><h2>${g.lean}</h2><p class="small">${g.how}。傾向只數這幾句經文自己的斷語，不另外加分。</p>${g.why.length ? whyList(g.why) : '<p class="small muted">這幾句沒有吉凶字眼，重點在怎麼做。</p>'}${d('怎麼起卦的', `<p class="small muted">${g.lines.map((v, i) => `${'初二三四五上'[i]}爻得 ${v}`).join('，')}。6 是老陰、9 是老陽會變。取辭照朱熹《易學啟蒙》的七條規則。經文用通行本，白話是引路人自己寫的。</p>`)}</div>`,
  靈棋: (g) => `<div class="card"><h2>${g.name}</h2><p>${g.line}</p><div class="lq">${g.faces.map((f, i) => `<div><b>${'上中下'[i]}</b><span>${f.map((x) => `<i class="${x ? 'on' : ''}">${x ? '上中下'[i] : ''}</i>`).join('')}</span><em>${g.parts[i].yy}</em></div>`).join('')}</div></div><div class="card"><h2>${g.lean}</h2>${kv(g.parts.map((p) => [p.pos, `${p.see}，${p.st}。${p.t}。`]))}${d('怎麼算的', `<p class="small muted">每組四枚，有字朝上一枚是少陽、兩枚少陰、三枚太陽、四枚太陰，全空算無。上中下合起來得 ${g.key}，是一百二十五卦的${g.old}卦。偏順或偏緩依原書各家注的總斷歸類，是引路人自己的整理。</p>`)}</div><div class="card classic"><h2>原文：${g.old}卦，${g.img}之象</h2><p class="small muted">象曰</p><blockquote>${four(g.x)}</blockquote>${g.po.map((p, i) => `<p class="small muted">${i ? '又曰' : '詩曰'}</p><blockquote>${lines(p)}</blockquote>`).join('')}<p class="small muted">${g.v < 0 ? '古書用字比較重，說的是處境，不是判定你會出事。' : ''}《靈棋經》文淵閣四庫全書本，卦數用正統道藏本對過，異體字照舊。</p></div>`,
  塔羅: (g) => cards(g, '抽到的牌用電腦隨機決定，正逆位各半。每張牌的說明是引路人自己寫的。傾向以第三張為主、第一張為輔。'),
  盧恩: (g) => cards(g, '採二十四個古弗薩克符文。有些符文上下相同，沒有逆位。說明是引路人自己寫的。'),
  ...B2,
};
const four = (x) => x.length % 4 ? esc(x) : x.match(/.{4}/gu).map((y, i) => esc(y) + (i % 2 ? '<br>' : '　')).join('');
const lines = (p) => p.map((y, i) => esc(y) + (i % 2 ? '<br>' : '　')).join('');
const story = (g) => { const [a, b, c] = g.cards; return g.kind === '盧恩' ? `起因是「${a.t}」，現在是「${b.t}」，接下來的提醒是「${c.t}」。` : `眼前是「${a.t}」。${b.v > 0 ? `卡住的地方其實不大，「${b.t}」這一面還幫得上忙` : `卡在「${b.t}」`}。${c.v > 0 ? `可以往「${c.t}」走` : `要往前，得先面對「${c.t}」`}。`; };
const cards = (g, how) => `<div class="card"><div class="tar ${g.kind === '盧恩' ? 'rn' : ''}">${g.cards.map((c) => `<div><small>${c.pos}</small><div class="cd ${c.r ? 'rev' : ''}"><span>${esc(c.n.replace(/ .*/, (m) => g.kind === '盧恩' ? '' : m))}</span></div><b>${esc(g.kind === '盧恩' ? c.n.split(' ')[1] : c.n)}${c.r ? '，逆' : ''}</b><p class="small">${esc(c.t)}</p></div>`).join('')}</div></div><div class="card"><h2>${g.lean}</h2><p>${story(g)}</p>${d('怎麼算的', `<p class="small muted">${how}</p>`)}</div>`;
export const T = {
  易學: (g) => `${g.hex.full}${g.to ? `之${g.to.full}` : '（六爻不變）'}；${g.how}：${g.say.join(' ')}\n本卦白話：${g.hex.t}；${g.to ? `之卦白話：${g.to.t}；` : ''}互卦${g.mid.name}：${g.mid.t}；錯卦${g.flip.name}：${g.flip.t}；建議動作：${g.step}\n可以引用上面列出的經文，不可引用其他經文。`,
  靈棋: (g) => `靈棋 ${g.key}，${g.name}，${g.img}之象\n${g.parts.map((p) => `${p.pos}（${p.see}）：${p.yy}，${p.st}，${p.t}`).join('\n')}\n原文象曰：${g.x}\n原文詩曰：${g.po.map((p) => p.join('，')).join('；')}\n可以引用上面兩句原文，要先用白話說明。原文提到死、病、鬼時，改說成處境困難或需要休養，不說使用者會出事。`,
  塔羅: (g) => g.cards.map((c) => `${c.pos}：${c.n}${c.r ? '逆位' : '正位'}（${c.see}），${c.t}`).join('\n'),
  盧恩: (g) => g.cards.map((c) => `${c.pos}：${c.n}${c.r ? '逆' : ''}，${c.t}`).join('\n'),
  ...T2,
};
export const title = (g) => g.hex ? `${g.hex.full || g.hex.name}${g.to ? '變' + (g.to.full || g.to.name) : ''}` : g.cards ? g.cards.map((c) => c.n.split(' ').pop() + (c.r ? '逆' : '')).join('、') : g.title || g.name;
/** 沒有模型時的白話解讀 */
export const plain = (g) => ({
  易學: () => `這件事${g.lean}。眼前的處境是：${g.mean}。\n\n${g.to ? `往下走會變成另一種樣子：${g.to.t}。` : '局面暫時不會大變，照現在的步調走。'}藏在裡面的是「${g.mid.t}」。\n\n現在可以做的是，${g.step}。`,
  靈棋: () => `${g.line}\n\n${g.parts.map((p) => `${p.see}：${p.st}，${p.t}。`).join('\n')}`,
  塔羅: () => `這件事${g.lean}。${story(g)}\n\n先挑一件跟第三張有關的小事，這三天做完。`,
  盧恩: () => `這件事${g.lean}。${story(g)}`,
})[g.kind]?.() ?? P2[g.kind]?.(g);

/* ───── 世界 ───── */
function wheel(w) {
  const R = 150, c = 170, off = w.asc ? w.asc.l : 0, at = (l, r) => { const a = (180 - (l - off)) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; }, L = (a, b, s) => `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}" ${s}/>`;
  const S = [...'羊牛雙蟹獅處秤蠍射摩瓶魚'], P = { 太陽: '日', 月亮: '月', 水星: '水', 金星: '金', 火星: '火', 木星: '木', 土星: '土', 天王星: '天', 海王星: '海', 冥王星: '冥' }; let last = -99; const ps = [...w.list].sort((a, b) => a.l - b.l).map((p) => { last = Math.max(p.l, last + 14); return { ...p, at: last }; });
  return `<svg viewBox="0 0 340 340" class="whl" role="img" aria-label="西洋星盤"><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="#dccfbb"/><circle cx="${c}" cy="${c}" r="122" fill="#fbf7f0" stroke="#dccfbb"/><circle cx="${c}" cy="${c}" r="78" fill="none" stroke="#dccfbb"/>${S.map((s, i) => { const [x, y] = at(i * 30 + 15, 136); return L(at(i * 30, 122), at(i * 30, R), 'stroke="#dccfbb"') + `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15">${s}</text>`; }).join('')}${w.asp.map((a) => { const p = w.list.find((x) => x.n === a.a), q = w.list.find((x) => x.n === a.b); return L(at(p.l, 78), at(q.l, 78), `stroke="${a.good > 0 ? '#3f6d3a' : a.good < 0 ? '#b23a1e' : '#c9a77c'}" stroke-width="1.3" opacity=".7"`); }).join('')}${ps.map((p) => { const [x, y] = at(p.at, 100); return L(at(p.l, 122), at(p.l, 116), 'stroke="#b4541a" stroke-width="2"') + `<circle cx="${x}" cy="${y}" r="12" fill="#f4dcc0"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700">${P[p.n]}</text>`; }).join('')}${w.asc ? L(at(w.asc.l, 78), at(w.asc.l, R + 8), 'stroke="#b4541a" stroke-width="3"') : ''}</svg>`;
}
export function worldHtml(W, year, cal, unknown) {
  const { west: w, ved: v, maya: m, num: n, six: s, hd } = W, by = (b) => w.list.find((x) => x.b === b), big = ['Sun', 'Moon'].map(by);
  return `<div class="card"><h2>換幾種文明的眼睛看你</h2><p>西洋、印度、瑪雅、日本各有自己的曆法，算法不同，也不必互相證明。你可以先看沒聽過的那一個。</p>${kv([['太陽', `${by('Sun').sign}：${by('Sun').unsure ? '當天換座，要時辰才準' : sg(by('Sun'))}`], ['月亮', by('Moon').unsure ? `${by('Moon').sign}，當天換座，要時辰才準` : `${by('Moon').sign}：${sg(by('Moon'))}`], w.asc && ['上升', `${w.asc.sign}：別人第一眼看到的你，${sg(w.asc)}`], ['月宿', `${v.name}：${v.t}`], ['瑪雅日', `${m.tone} ${m.sign}：${m.t}`], ['生命數', `${n.life}：${n.lt[0]}`], [`${year} 六星`, `${s.star}走「${s.now}」，${s.t}`]]).replace('"kv"', '"kv" style="margin-top:14px"')}</div>
<div class="cols"><div class="stack"><div class="card"><h2>西洋星盤</h2>${unknown ? '<p class="small">時辰未知，沒有上升和宮位，月亮以正午估算。</p>' : ''}${wheel(w)}<ul class="ev">${w.asp.slice(0, 4).map((a) => `<li><b>${a.a}與${a.b}${a.n}</b><br><span class="muted">${a.t}</span></li>`).join('')}</ul>${d('十顆星的位置', `<ul class="ev">${w.list.map((x) => `<li><b>${x.n} ${x.sign} ${x.d} 度${x.house ? `，第 ${x.house} 宮` : ''}${x.retro ? '，逆行' : ''}</b><br><span class="muted">${x.see}</span></li>`).join('')}</ul><p class="small muted">回歸黃道，整宮制。位置由開源天文程式計算，和公開星曆的差距在百分之三度以內。</p>`)}</div>
${hd ? `<div class="card"><h2>人類圖算法</h2>${kv([['類型', `${hd.type}：${hd.tt}`], ['決定', `${hd.auth}：${hd.at}`], ['角色', hd.profile], ['固定', hd.def.join('、') || '沒有固定的中心'], ['開放', hd.open.join('、') || '沒有'], ['通道', hd.ch.join('、') || '沒有接通的通道']])}${d('怎麼算的', '<p class="small muted">用出生時刻，和太陽往回退 88 度那一刻的星體位置，換成六十四個閘門，兩端都亮才算接通。這是 1980 年代以後才有的系統，不是古法。</p>')}</div>` : ''}</div>
<div class="stack"><div class="card"><h2>印度月宿</h2><p><b>${v.name}</b>，第 ${v.pada} 足。${v.t}。${v.unsure ? '當天月亮換宿，要時辰才準。' : ''}</p>${v.cur ? `<p class="small" style="margin-top:8px">現在走${v.cur.n}大運，到 ${new Date(v.cur.to).getFullYear()} 年，主題是${v.cur.t}。</p>` : ''}${d('大運全表', `<ul class="ev">${v.list.slice(0, 9).map((x) => `<li><b>${x.n}</b>${new Date(x.from).getFullYear()} 到 ${new Date(x.to).getFullYear()}，${x.t}</li>`).join('')}</ul><p class="small muted">恆星黃道，Lahiri 歲差，Vimshottari 一百二十年大運。${unknown ? '時辰未知，起訖年份可能差到一年以上。' : ''}</p>`)}</div>
<div class="card"><h2>瑪雅與阿茲特克曆</h2>${kv([['瑪雅', `${m.tone} ${m.sign}，${m.t}。數字 ${m.tone} 的意思是「${m.toneT}」`], ['太陽曆', m.haab], ['長紀年', m.lc], ['阿茲特克', m.aztec]])}<p class="small muted" style="margin-top:8px">採 GMT 584283 對照，只看日期，不受時辰影響。</p></div>
<div class="card"><h2>生命靈數</h2>${kv([['生命數', `${n.life}，${n.lt[0]}。提醒：${n.lt[1]}`], ['生日數', n.birth], [`${cal} 個人年`, `${n.py}，${n.pt}`]])}</div>
<div class="card"><h2>六星占術</h2><p><b>${s.star}</b>，${year} 年走「${s.now}」，${s.t}。從立春算起，到隔年立春換下一格。</p><div class="scroll" style="margin-top:10px"><div class="luck">${s.next.map((x) => `<div class="lk ${x.p < 0 ? 'lo' : ''}">${x.y}<strong>${x.n}</strong></div>`).join('')}</div></div><p class="small muted" style="margin-top:8px">日本的十二年循環，用日柱旬空定星人、生年地支定正負。</p></div></div></div>
<p style="text-align:center"><button class="btn" data-a="askq" data-v="從不同文明的曆法來看，我現在最該做的一件事是什麼？">問不同文明怎麼看</button></p>`;
}
import { SIGN } from './data/world-text.js';
const sg = (p) => SIGN[p.s][1];

/* ───── 姓名 ───── */
export function nameHtml(f, r) {
  const w = r.w, l = r.l, h = r.h, sb = r.s;
  return `<div class="cols"><div class="card stack"><h2>名字是線索，不是命</h2><p class="small">名字只在你的裝置上計算，不會交給模型。不建議因為筆畫去改名。</p><label>中文姓名<input id="n-cn" maxlength="5" value="${esc(f.cn || '')}" placeholder="例如：王小明" autocomplete="off"></label><label>英文或羅馬拼音名字<input id="n-en" maxlength="40" value="${esc(f.en || '')}" placeholder="可以不填" autocomplete="off"></label><label>常用的網名<input id="n-hd" maxlength="30" value="${esc(f.hd || '')}" placeholder="可以不填" autocomplete="off"></label><p class="err" id="n-err" role="alert">${esc(f.err || '')}</p><button class="btn" data-a="namego">看名字</button></div><div class="stack">
${w ? `<div class="card"><h2>五格</h2><p class="say" style="font-size:20px">${w.chars.map((x) => `${x.c} ${x.n}`).join('　')}</p><ul class="ev">${w.grids.map((g) => `<li><b>${g.k} ${g.n}，${g.e}，${g.lv}</b><br><span class="muted">${g.see}：${g.t}</span></li>`).join('')}</ul><p class="small" style="margin-top:8px">三才${w.three.es}：天與人${w.three.a}，人與地${w.three.b}。${w.three.smooth ? '三者相順。' : '有相剋，代表要多花力氣協調，不代表不好。'}</p>${sb ? `<p class="small" style="margin-top:8px">對照你的八字，需要的是${sb.need.join('、')}，名字裡${sb.hit.length ? `有${sb.hit.join('、')}，互相幫得上` : '沒有，日常從別的地方補就好'}。</p>` : ''}${d('怎麼算的', `<p class="small muted">熊崎式五格，起於二十世紀初的日本，不是古法。筆畫用康熙字典，水字旁算四畫、草字頭算六畫這類規則都照原部首。${w.two ? '這個姓當作複姓計算。' : ''}${w.note.length ? w.note.join('，') + '。' : ''}順、平、留意取自常見的八十一數分類，各家略有出入。</p>`)}</div>` : ''}
${l ? `<div class="card"><h2>英文字母數</h2>${kv([['整體', `${l.all}，${LT(l.all)}`], ['心裡想要', l.soul && `${l.soul}，${LT(l.soul)}`], ['給人印象', l.face && `${l.face}，${LT(l.face)}`]])}</div>` : ''}
${h ? `<div class="card"><h2>網名看起來像什麼</h2><ul class="ev">${h.map((x) => `<li><b>${esc(x.see)}</b><br><span class="muted">${esc(x.t)}</span></li>`).join('')}</ul><p class="small muted" style="margin-top:8px">只看字面，不查你的帳號，也不判斷你的性格。</p></div>` : ''}${!w && !l && !h ? '<div class="card"><p>填一個就可以看。中文看五格和三才，英文看字母數，網名只看字面給人的印象。</p></div>' : ''}</div></div>`;
}
import { LIFE } from './data/world-text.js';
const LT = (n) => LIFE[n][0];
/* ───── 總覽 ───── */
export const overview = (rows, three) => `<div class="card"><h2>命、運、勢</h2><p class="small muted">底子是一層，這十年和今年是一層，眼前又是一層。</p>${kv(three.map((t) => [t.k, `<span class="small muted">${t.see}</span><br>${t.t}`])).replace('"kv"', '"kv" style="margin-top:12px"')}</div><div class="card"><h2>每一套怎麼看你</h2><ul class="list">${rows.map((r) => `<li><button class="it" data-a="${r.a || 'seg'}" data-v="${r.v}"><b>${r.n}</b><span class="small">${r.t}</span></button></li>`).join('')}</ul></div>`;
export const safe = (g) => `<div class="safe"><h2>${g.title}</h2><p style="white-space:pre-wrap">${esc(g.text)}</p></div>`;
