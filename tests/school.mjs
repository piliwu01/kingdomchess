// 測試用的假學校：假帳號服務＋記憶體版雲端進度，搭配真正的 server/worker.js。帳號只存在這裡，和正式帳號無關。
import worker, { Progress } from '../server/worker.js';
export function school(assets = async () => new Response('', { status: 404 })) {
  const users = [['test-a', '測試甲', 'student', false], ['test-b', '測試乙', 'student', false], ['test-c', '測試丙', 'student', false], ['test-new', '測試新生', 'student', true], ['test-t', '測試老師', 'teacher', false]].map(([username, displayName, role, mustChange]) => ({ id: 'id-' + username, username, displayName, className: { 'test-a': '甲班', 'test-b': '乙班', 'test-c': '甲班' }[username] || '', role, mustChange, password: 'pass-1234' })), sessions = new Map(), vaults = new Map(), seen = [];
  const J = (b, status = 200, cookie) => { const r = Response.json(b, { status }); if (cookie !== undefined) r.headers.set('Set-Cookie', `quizspirit_raid_session=${cookie}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${cookie ? 604800 : 0}`); return r; };
  const open = (u) => { const t = crypto.randomUUID().replace(/-/g, '').repeat(2); sessions.set(t, u); return t; }, show = ({ password, ...u }) => u;
  const ACCOUNTS = { async fetch(req) {
    const op = new URL(req.url).pathname.slice(5), t = ((req.headers.get('cookie') || '').match(/^quizspirit_raid_session=(\w+)$/) || [])[1], u = sessions.get(t); seen.push(op); if (req.method === 'POST' && req.headers.get('x-quizspirit') !== '1') return J({ error: '請從網站內操作。' }, 403);
    const b = req.method === 'POST' ? await req.json() : {};
    if (op === 'login') { const v = users.find((x) => x.username === b.username.trim().toLowerCase() && x.password === b.password); return v ? J({ user: show(v) }, 200, open(v)) : J({ error: '帳號或密碼不正確。' }, 401); }
    if (!u) return J({ error: '請先登入。' }, 401); if (op === 'me') return J({ user: show(u), state: {} }); if (op === 'logout') { sessions.delete(t); return J({ ok: true }, 200, ''); }
    if (op === 'password') { if (b.currentPassword !== u.password) return J({ error: '目前密碼不正確。' }, 403); if (b.password.length < 6) return J({ error: '新密碼請使用 6～128 個字元。' }, 400); u.password = b.password; u.mustChange = false; return J({ ok: true }, 200, open(u)); }
    return J({ error: '沒有這個功能。' }, 404);
  } };
  const PROGRESS = { idFromName: (n) => n, get: (n) => { if (!vaults.has(n)) { const m = new Map(); let alarm = null; vaults.set(n, new Progress({ storage: { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => void m.set(k, structuredClone(v)), delete: async (k) => m.delete(k), list: async ({ prefix }) => new Map([...m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])), getAlarm: async () => alarm, setAlarm: async (t) => { alarm = t; } } })); } return vaults.get(n); } };
  const env = { ACCOUNTS, PROGRESS, ASSETS: { fetch: assets } }; return { env, users, sessions, seen, fetch: (req) => worker.fetch(req, env) };
}
