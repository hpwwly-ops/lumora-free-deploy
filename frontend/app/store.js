// 資料存放：在 Claude 頁面裡存到自己帳號的私人區；其他地方存在這個瀏覽器。
const K = globalThis.document?.documentElement?.dataset.mode === 'visitor' ? 'lumora.try' : 'lumora.v2'; let mem = {}, col = null, where = 'memory', timer = {};
const local = () => { try { localStorage.setItem(K, JSON.stringify(mem)); } catch { /* 隱私模式 */ } };
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');
export const all = (kind) => Object.values(mem).filter((x) => x.kind === kind).sort((a, b) => b.at - a.at);
export const get = (id) => mem[id];
export const place = () => where;
/** 先用本機資料開畫面，雲端資料到了再併入；兩邊都有時以較新的為準 */
export async function open(onChange) {
  try { mem = JSON.parse(localStorage.getItem(K) || '{}'); where = 'browser'; } catch { mem = {}; }
  if (!globalThis.claude?.use) return;
  (async () => {
    const [db, user] = await Promise.all([claude.use('db').catch(() => null), claude.use('user').catch(() => null)]); if (!db || !user) return;
    const id = await user.id(); if (!id) return; const c = db.collection('data/users/' + id);
    c.onSnapshot((s) => {
      if (s.metadata?.fromCache && !s.docs.length) return; const first = !col; col = c; where = 'account'; const seen = new Set();
      s.docs.forEach((d) => { const x = d.data(); seen.add(d.id); if (!mem[d.id] || (mem[d.id].rev || 0) < (x.rev || 0)) mem[d.id] = JSON.parse(JSON.stringify(x)); });
      if (first) Object.values(mem).filter((x) => !seen.has(x.id)).forEach((x) => c.doc(x.id).set(x).catch(() => {})); else for (const k of Object.keys(mem)) if (!seen.has(k) && !timer[k] && Date.now() - (mem[k].rev || 0) > 15000) delete mem[k];
      local(); onChange?.();
    }, () => {});
  })().catch(() => {});
}
export function put(x) { x.id ||= uid(); x.at ||= Date.now(); x.rev = Date.now(); mem[x.id] = x; local(); if (col) { clearTimeout(timer[x.id]); timer[x.id] = setTimeout(async () => { await col.doc(x.id).set(JSON.parse(JSON.stringify(mem[x.id] || x))).catch(() => {}); delete timer[x.id]; }, 400); } return x; }
export function del(id) { clearTimeout(timer[id]); delete timer[id]; delete mem[id]; local(); if (col) col.doc(id).delete().catch(() => {}); }
export function wipe() { Object.keys(mem).forEach(del); }
