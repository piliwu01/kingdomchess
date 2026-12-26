// 共同帳號登入與雲端進度。帳密一律轉給題靈冒險後端（ACCOUNTS）驗證，這裡不存密碼。
import '../src/extras.js'; // 錯題與星星的合併規則和前端共用
import '../src/cards.js'; // 錦囊卡也是
const X = globalThis.KC.extras, DAY = 86400000, KEEP = 180 * DAY; // 全班狀況：學生 180 天沒玩就自動刪除
const COOKIE = 'quizspirit_raid_session', MAX = 1000000, UNION = ['done', 'learned'], LATEST = ['opt', 'save', 'bank'];
class Fail extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const need = (ok, message, status) => { if (!ok) throw new Fail(message, status); };
const json = (body, status = 200, cookie) => { const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); if (cookie) headers.set('Set-Cookie', cookie); return new Response(JSON.stringify(body), { status, headers }); };

async function account(env, req, op, payload = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'X-QuizSpirit': '1' }), session = (req.headers.get('cookie') || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(COOKIE + '='));
  if (session) headers.set('Cookie', session);
  const res = await env.ACCOUNTS.fetch(new Request('https://chinese-raid.internal/api/' + op, op === 'me' ? { headers } : { method: 'POST', headers, body: JSON.stringify(payload) })), body = await res.json().catch(() => ({}));
  need(res.ok, body.error || '帳號服務暫時無法使用。', res.status); return { user: body.user, cookie: res.headers.get('set-cookie') };
}
export async function playerKey(id) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kingdomchess:' + id)); return [...new Uint8Array(d)].map((v) => v.toString(16).padStart(2, '0')).join(''); }
const profile = async (user) => (user && user.id ? { role: user.role, name: user.displayName || user.username || '', mustChange: !!user.mustChange, key: await playerKey(user.id) } : { role: null });

async function bodyOf(req) {
  need((req.headers.get('content-type') || '').startsWith('application/json'), '資料格式錯誤。'); need(!(Number(req.headers.get('content-length')) > MAX), '資料太大。', 413);
  const reader = req.body && req.body.getReader(), parts = []; let n = 0; need(reader, '缺少操作資料。');
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > MAX) { await reader.cancel(); throw new Fail('資料太大。', 413); } parts.push(value); }
  let body; try { body = JSON.parse(await new Blob(parts).text()); } catch { /* 下面回報 */ } need(body && typeof body === 'object' && !Array.isArray(body), '資料格式錯誤。'); return body;
}
async function route(req, env) {
  const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
  need(req.method === 'POST' && req.headers.get('origin') === url.origin && req.headers.get('x-kingdomchess') === '1', '請從遊戲內操作。', 403);
  const op = url.pathname.slice(5), body = await bodyOf(req);
  if (op === 'me') { try { return json(await profile((await account(env, req, 'me')).user)); } catch (e) { if (e.status === 401) return json({ role: null }); throw e; } }
  if (op === 'login') { const { user, cookie } = await account(env, req, op, { username: String(body.username || ''), password: String(body.password || '') }); return json(await profile(user), 200, cookie); }
  if (op === 'password') { const { cookie } = await account(env, req, op, { currentPassword: String(body.currentPassword || ''), password: String(body.password || '') }); return json({ ok: true }, 200, cookie); }
  if (op === 'logout') { try { return json({ ok: true }, 200, (await account(env, req, op)).cookie); } catch (e) { if (e.status === 401) return json({ ok: true }); throw e; } }
  need(['progress', 'bank', 'class'].includes(op), '找不到這個功能。', 404);
  const { user } = await account(env, req, 'me'); need(user && user.id, '請先登入。', 401); need(!user.mustChange, '請先更換初始密碼。', 403);
  if (op === 'bank') { // 全校共用題庫：登入就能讀，只有老師能換
    need(['get', 'publish', 'recall'].includes(body.action), '找不到這個功能。', 404); need(body.action === 'get' || user.role === 'teacher', '只有老師可以發布題庫。', 403);
    return env.PROGRESS.get(env.PROGRESS.idFromName('school-bank')).fetch(new Request('https://progress.internal/bank', { method: 'POST', body: JSON.stringify({ ...body, by: user.displayName || user.username || '老師' }) }));
  }
  const klass = (path, b) => env.PROGRESS.get(env.PROGRESS.idFromName('school-class')).fetch(new Request('https://progress.internal/' + path, { method: 'POST', body: JSON.stringify(b) }));
  if (op === 'class') { need(user.role === 'teacher', '只有老師可以看全班狀況。', 403); need(['get', 'clear'].includes(body.action), '找不到這個功能。', 404); return klass('class', { action: body.action, cls: typeof body.cls === 'string' ? body.cls : '', qs: Array.isArray(body.qs) ? body.qs.slice(0, 4000) : null }); }
  const key = await playerKey(user.id); need(body.key === key, '登入的帳號已經換人，請重新整理。', 409); // 共用平板：別把上一位的進度存給下一位
  const put = body.put || {}, res = await env.PROGRESS.get(env.PROGRESS.idFromName(key)).fetch(new Request('https://progress.internal/', { method: 'POST', body: JSON.stringify(put) }));
  if (res.ok && user.role === 'student' && ['done', 'stars', 'wrong'].some((k) => put[k] !== undefined)) { // 只送老師看得到的那幾項；送不成也不影響學生存檔
    try { const { done, stars, wrong } = await res.clone().json(); await klass('report', { key, name: user.displayName || user.username || '', cls: user.className || '未分班', done: done.length, stars: Object.values(stars).reduce((n, m) => n + X.count(m), 0), wrong: wrong.map((e) => [e.q, e.n, e.ok]) }); } catch { /* 下次再送 */ }
  }
  return res;
}
export default { async fetch(req, env) { try { return await route(req, env); } catch (e) { return e instanceof Fail ? json({ error: e.message }, e.status) : json({ error: '連線暫時中斷，請再試一次。' }, 503); } } };

const said = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
function questions(list) { // 只收看得懂的欄位，圖片只收圖檔或 https 網址
  need(Array.isArray(list) && list.length > 0 && list.length <= 3000, '請發布 1 到 3000 題。'); const ids = new Set();
  return list.map((q, i) => {
    need(q && said(q.q, 5000) && Array.isArray(q.options) && q.options.length === 4 && q.options.every((o) => said(o, 1000)) && [0, 1, 2, 3].includes(q.answer) && [undefined, 0, 1, 2].includes(q.level) && (q.why === undefined || (typeof q.why === 'string' && q.why.length <= 8000)) && (q.id === undefined || /^[\w-]{1,40}$/.test(q.id)) && !(q.id && ids.has(q.id)) && (q.img === undefined || (typeof q.img === 'string' && /^(https:\/\/[^\s"<>]+|data:image\/(png|jpeg|webp);base64,[\w+/]+=*)$/.test(q.img))), `第 ${i + 1} 題的格式不對。`);
    if (q.id) ids.add(q.id); return { ...(q.id && { id: q.id }), q: q.q, options: q.options, answer: q.answer, why: q.why || '', level: q.level ?? 1, ...(q.img && { img: q.img }) };
  });
}

const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
// 合併型進度：格式檢查與合併方式
const JOIN = {
  stars: { empty: {}, ok: (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 200 && Object.entries(v).every(([k, m]) => /^[a-z]{1,24}$/.test(k) && whole(m, 7)), join: X.mergeStars },
  wrong: { empty: [], ok: (v) => Array.isArray(v) && v.length <= X.MAX && v.every((e) => e && said(e.q, 300) && whole(e.n, 1e6) && whole(e.ok, X.LEARN) && whole(e.t, Date.now() + DAY)), join: X.mergeWrong },
  cards: { empty: globalThis.KC.cards.fresh(), ok: globalThis.KC.cards.valid, join: globalThis.KC.cards.merge },
};

// 每個帳號一份，另有一份 school-bank 放全校題庫、一份 school-class 放全班狀況。過關與看過的教學取聯集，不會倒退；選項、中途存檔、題庫以最後送到的為準。
export class Progress {
  constructor(state) { this.db = state.storage; }
  async bank(b) {
    const old = (await this.db.get('school')) || { version: '' };
    if (b.action === 'get') return json(b.version === old.version ? { version: old.version } : old);
    need(b.version === old.version, '題庫剛被別的老師換過，請看過再發布一次。', 409);
    const now = { version: crypto.randomUUID(), by: b.by, at: Date.now(), ...(b.action === 'publish' ? { list: questions(b.list), only: b.only === true } : {}) }; await this.db.put('school', now); return json({ version: now.version, by: now.by, at: now.at });
  }
  // 全班狀況：每位學生只留名字、班級、過關數、星數、錯題代碼與最後遊玩時間
  async report({ key, ...s }) { await this.db.put('s:' + key, { ...s, at: Date.now() }); if (!(await this.db.getAlarm())) await this.db.setAlarm(Date.now() + 7 * DAY); return json({ ok: true }); }
  async alarm() { let left = 0; for (const [k, s] of await this.db.list({ prefix: 's:' })) if (Date.now() - s.at > KEEP) await this.db.delete(k); else left++; if (left) await this.db.setAlarm(Date.now() + 7 * DAY); }
  async klass(b) {
    const all = await this.db.list({ prefix: 's:' }); if (b.action === 'clear') { for (const k of all.keys()) await this.db.delete(k); return json({ classes: [], students: [], wrong: [] }); }
    const live = [...all.values()].filter((s) => Date.now() - s.at <= KEEP), classes = [...new Set(live.map((s) => s.cls))].sort(), mine = live.filter((s) => !b.cls || s.cls === b.cls), sum = new Map(), use = b.qs && new Set(b.qs), kept = (s) => (use ? s.wrong.filter((e) => use.has(e[0])) : s.wrong); // 只算現在題庫裡的題目，換題庫後舊題不會混進來
    mine.forEach((s) => kept(s).forEach(([q, n, ok]) => { const e = sum.get(q) || { q, people: 0, times: 0, open: 0 }; e.people++; e.times += n; if (ok < X.LEARN) e.open++; sum.set(q, e); }));
    return json({ classes, students: mine.map(({ wrong, ...s }) => ({ ...s, open: kept({ wrong }).filter((e) => e[2] < X.LEARN).length })), wrong: [...sum.values()].sort((a, c) => c.open - a.open || c.people - a.people || c.times - a.times).slice(0, 50) });
  }
  async fetch(req) {
    try {
      const path = new URL(req.url).pathname; if (path === '/bank') return await this.bank(await req.json()); if (path === '/report') return await this.report(await req.json()); if (path === '/class') return await this.klass(await req.json());
      const put = await req.json(), out = {};
      for (const k of UNION) {
        const old = (await this.db.get(k)) || []; let now = old;
        if (put[k] !== undefined) { need(Array.isArray(put[k]) && put[k].length <= 200 && put[k].every((s) => typeof s === 'string' && /^[\w-]{1,24}$/.test(s)), '進度格式錯誤。'); now = [...new Set([...old, ...put[k]])].slice(0, 400); if (now.length > old.length) await this.db.put(k, now); }
        out[k] = now;
      }
      for (const k in JOIN) {
        const { empty, ok, join } = JOIN[k], old = (await this.db.get(k)) || empty; let now = old;
        if (put[k] !== undefined) { need(ok(put[k]), '進度格式錯誤。'); now = join(old, put[k]); if (JSON.stringify(now) !== JSON.stringify(old)) await this.db.put(k, now); } out[k] = now;
      }
      for (const k of LATEST) { if (put[k] !== undefined) { need(put[k] === null || typeof put[k] === 'object', '進度格式錯誤。'); await this.db.put(k, put[k]); } out[k] = (await this.db.get(k)) ?? null; }
      return json(out);
    } catch (e) { return e instanceof Fail ? json({ error: e.message }, e.status) : json({ error: '雲端進度暫時無法使用。' }, 503); }
  }
}
