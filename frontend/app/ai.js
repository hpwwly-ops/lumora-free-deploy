// 模型接口：同一套提示，兩種接法。
// 1) 在 Claude 頁面裡用檢視者自己的 Claude；2) 放回引路人主機時走 /api/v2/reading（沿用現有免費模型設定）。
import { DOMAIN } from './engine/text.js';
const API = globalThis.__LUMORA_API__ ?? ''; // 前後端分開部署時才需要填
export const VISITOR = globalThis.document?.documentElement?.dataset.mode === 'visitor';
const PATH = API + (VISITOR ? '/api/v1/try/reading' : '/api/v2/reading'); let mode = null, sample = null, ready = null, left = null;
export const remain = () => left;
export function connect() {
  return ready ||= (async () => {
    if (globalThis.claude?.use) { sample = await claude.use('sample').catch(() => null); if (sample) return (mode = 'claude'); }
    { const r = await fetch(PATH + '/status', { signal: AbortSignal.timeout?.(60000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null); if (r?.left) left = r.left; if (r?.ready) return (mode = 'server'); }
    return (mode = 'offline');
  })();
}
export const current = () => mode;
export const RULES = `你是「引路人」，一位熟八字、紫微斗數與易占的對話夥伴。用使用者的語言回答，預設是台灣繁體中文。
事實規則：
- 只能使用下面「依據」列出的排盤結果。不得自行推算、補充或更改任何干支、星曜、宮位、日期、卦象，也不引古籍原文。缺的就說缺。
- 命理是文化與自我反思的參考。不保證未來，不給醫療診斷、法律意見或投資標的與買賣建議。遇到這類題目，只談步調、心態和該找哪種專業的人。
- 不嚇人，不說血光、剋親、短壽，不推銷改運。
說話方式：
- 先直接回答問題，第一句就是答案，不重述題目，不打招呼，不先背命盤。
- 像熟人聊天，短句，具體。術語第一次出現時用半句話說白。
- 每次只用最貼題的二到四條依據，說清楚它跟這個人處境的關係。
- 分清楚哪句是命盤象徵，哪句是現實條件。現實條件不明又會改變答案時，最後問一個問題，只問一個。
- 不用標題、粗體、表情符號、破折號，不用「總之」「綜合來看」「希望對你有幫助」收尾。
- 使用者說「累死了」「看不到未來」可能只是情緒，先接一句再回到原題，不診斷。只有明確表示想傷害自己或已有危險時，才把安全放第一，鼓勵他馬上聯絡身邊信任的人與當地緊急救助。不說他想死是合理的，也不說自傷有用。
- 不對使用者做人格、心理或病症的判定。他自己選了心情就照著調整語氣，沒選就不猜。`;
const SHAPE = { when: '這題問時間：先給出一段具體日期，再說為什麼，最後說那之前要備好什麼。', choose: '這題要做選擇：先說傾向哪邊，再說在什麼條件下會反過來。', why: '這題問原因：講一個主因講透，再給一個能驗證的生活例子。', how: '這題問做法：給兩個具體步驟，說出誰、什麼時候、做到什麼程度。', open: '自由回答，挑一個最值得說的角度講深，不要面面俱到。' };
const list = (ev) => ev.map((e, i) => `${i + 1}. [${e.sys}] ${e.t}。${e.n || ''}`).join('\n');

/** 找出前幾則回答反覆出現的詞，請模型這次避開 */
export function worn(turns) {
  const n = {}; turns.filter((t) => t.role === 'assistant').slice(-5).forEach((t) => { const seen = new Set(); const s = t.text.replace(/[^\u4e00-\u9fff]+/g, '|'); for (const L of [4, 3]) for (let i = 0; i + L <= s.length; i++) { const g = s.slice(i, i + L); if (!g.includes('|')) seen.add(g); } seen.forEach((g) => { n[g] = (n[g] || 0) + 1; }); });
  const w = Object.entries(n).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([g]) => g); const out = [];
  for (const g of w) if (!out.some((o) => o.includes(g) || g.includes(o) || o.slice(1) === g.slice(0, -1) || g.slice(1) === o.slice(0, -1))) out.push(g);
  return out.slice(0, 12);
}
export function chatMessages({ q, who, facts, ev, dom, shape, turns, extra }) {
  const old = worn(turns), used = turns.filter((t) => t.role === 'assistant').slice(-4).map((t) => t.text.split(/[。！？\n]/)[0]).filter(Boolean);
  const head = `${RULES}\n\n今天：${facts.today}\n對象：${who}\n盤面：${facts.line}\n這題的面向：${DOMAIN[dom][0]}（${DOMAIN[dom][1]}）\n${SHAPE[shape]}\n\n依據：\n${list(ev)}${extra ? `\n\n補充：\n${extra}` : ''}` +
    (old.length ? `\n\n前面已經用膩的說法，這次不要再用：${old.join('、')}。` : '') + (used.length ? `\n前幾則的開頭是：${used.join(' / ')}。這次換一種開頭和角度。` : '') +
    '\n\n長度 120 到 260 字，分兩到三段。最後另起一行，只寫「依據：」加上你真正用到的編號，例如「依據：2,5」。';
  const m = [{ role: 'user', content: head }, { role: 'assistant', content: '好，我只根據這些依據回答。' }];
  turns.slice(-8).forEach((t) => m.push({ role: t.role, content: t.text.slice(0, 900) })); m.push({ role: 'user', content: q });
  return m.reduce((a, x) => { const l = a[a.length - 1]; if (l && l.role === x.role) l.content += '\n\n' + x.content; else a.push({ ...x }); return a; }, []);
}
/** 把回答尾端的「依據：1,3」拆出來 */
export function splitEvidence(text, n) {
  const m = text.match(/\n*\s*[（(〔【]?\s*依據\s*[：:]\s*([\d,，、\s]*)[）)〕】]?\s*$/); if (!m) return { text: text.replace(/\n+\s*依?據?[：:]?\s*$/, '').trim(), ids: [] };
  return { text: text.slice(0, m.index).trim(), ids: [...new Set((m[1].match(/\d+/g) || []).map(Number).filter((x) => x >= 1 && x <= n))] };
}
export const hideTail = (t) => t.replace(/\n+\s*[（(〔【]?\s*依?據?\s*[：:]?[\d,，、\s]*[）)〕】]?\s*$/, '');

async function server(messages, { onText, signal, json, max } = {}) {
  const go = () => fetch(PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ messages, json: !!json, max_tokens: max || 700 }) });
  let r = await go(); if (VISITOR && r.status === 403) { await fetch('/try', { cache: 'no-store' }); r = await go(); } // 主機睡著重開後，舊的瀏覽器識別會失效，換一張再送
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw Object.assign(new Error(e.error || '模型暫時無法使用'), { code: r.status === 429 ? 'rate_limited' : 'unavailable', say: e.error }); }
  const h = r.headers.get('X-Left'); if (h != null) left = +h;
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', text = '', done = false;
  for (;;) { const x = await rd.read(); if (x.done) break; buf += dec.decode(x.value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l) continue; const o = JSON.parse(l); if (o.error) throw Object.assign(new Error(o.error), { code: 'unavailable', text, say: o.error }); if (o.delta) { text += o.delta; onText?.({ text }); } if (o.done) done = true; } }
  if (!done) throw Object.assign(new Error('這次沒接完'), { code: 'unavailable', text });
  return { text };
}
export async function ask(messages, o = {}) { return mode === 'claude' ? sample(messages, { onText: o.onText, signal: o.signal, cache: false, modelTier: o.tier || 'default' }) : server(messages, o); }
export async function askJson(prompt, o = {}) {
  if (mode === 'claude') return sample.json(prompt, { signal: o.signal, cache: false, modelTier: 'default' });
  const { text } = await server([{ role: 'user', content: prompt }], { ...o, json: true }); return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}
export function councilPrompt({ q, who, facts, cc, ev, dom, extra }) {
  return `${RULES}\n\n今天：${facts.today}\n對象：${who}\n盤面：${facts.line}\n面向：${DOMAIN[dom][0]}\n問題：${q}\n\n幾套算法各自的結果（方向已由程式判定，不可改動）：\n${cc.rows.map((r) => `- ${r.sys}｜看${r.see}｜方向：${{ 1: '偏順', 0: '不明顯', '-1': '偏緩' }[r.lean]}｜${r.fact}｜${r.why.join('；')}`).join('\n')}\n程式比對結論：${cc.verdict}\n\n其他依據：\n${list(ev)}${extra ? `\n\n補充：\n${extra}` : ''}\n\n只輸出 JSON，欄位都是繁體中文字串：
{"total":"總斷，直接回答問題，60字內","views":[${cc.rows.map((r) => `{"sys":"${r.sys}","text":"這套怎麼看這題，40字內"}`).join(',')}],"same":"各套真正相同的點，沒有就空字串","diff":"看法不同在哪、該聽誰的、為什麼，沒有就空字串","risk":"最該留意的一件事","when":"時機窗口，只能用依據裡的日期","step":"三天內能做的一步，具體到可以打勾"}
views 每一套都要寫，順序和名稱照上面，不可增減。`;
}
export function guaPrompt({ q, who, facts, gua, text, verdict }) {
  return [{ role: 'user', content: `${RULES}\n\n今天：${facts.today}\n${who ? `問的人：${who}\n` : ''}問題：${q}\n\n${gua}盤（程式裝卦，不可改動）：\n${text}\n程式判斷：${verdict}\n\n請解這一卦，180 到 300 字，分三段：第一段直接回答問題；第二段說卦裡哪兩三個地方支持這個答案；第三段說什麼跡象出現時代表情況變了，以及現在能做的一步。不要列點。` }];
}
