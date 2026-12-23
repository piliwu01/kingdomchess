import test from 'node:test'; import assert from 'node:assert/strict'; import { school } from './school.mjs';
const O = 'https://game.test';
function client(s) { let cookie = ''; return async (op, body = {}, h = {}) => { const r = await s.fetch(new Request(O + '/api/' + op, { method: 'POST', headers: { origin: O, 'x-kingdomchess': '1', 'content-type': 'application/json', cookie, ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) })), c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0].replace(/=$/, '=') ; return { status: r.status, cookie: c, ...(await r.json()) }; }; }
const login = async (s, username) => { const c = client(s), u = await c('login', { username, password: 'pass-1234' }); return { c, u }; };

test('登入：密碼錯會擋、對了回傳名字與專屬代碼，不外洩原始帳號編號', async () => {
  const s = school(), c = client(s); assert.equal((await c('me')).role, null); const bad = await c('login', { username: 'test-a', password: 'x' }); assert.equal(bad.status, 401); assert.match(bad.error, /不正確/);
  const u = await c('login', { username: 'test-a', password: 'pass-1234' }); assert.equal(u.name, '測試甲'); assert.equal(u.key.length, 64); assert.match(u.cookie, /HttpOnly/); assert.ok(!JSON.stringify(u).includes('id-test-a')); assert.equal((await c('me')).key, u.key);
});
test('進度：過關紀錄只增不減，其他以最後送到的為準，兩個帳號互不相通', async () => {
  const s = school(), a = await login(s, 'test-a'), a2 = await login(s, 'test-a'), b = await login(s, 'test-b'), P = (x, put) => x.c('progress', { key: x.u.key, put });
  await P(a, { done: ['daxingshan', 'qingzhou'], opt: { quiz: true }, save: { S: { stage: 'changshe' } } }); const r = await P(a2, { done: ['daxingshan'], opt: { quiz: false } });
  assert.deepEqual(r.done, ['daxingshan', 'qingzhou']); assert.deepEqual(r.opt, { quiz: false }); assert.equal(r.save.S.stage, 'changshe'); assert.equal((await P(a, { save: null })).save, null); assert.deepEqual((await P(b)).done, []);
});
test('換人：上一位的進度不會存到下一位帳號', async () => { const s = school(), a = await login(s, 'test-a'), b = await login(s, 'test-b'); const r = await b.c('progress', { key: a.u.key, put: { done: ['daxingshan'] } }); assert.equal(r.status, 409); assert.deepEqual((await b.c('progress', { key: b.u.key })).done, []); });
test('初始密碼：先換密碼才能存取進度', async () => {
  const s = school(), n = await login(s, 'test-new'); assert.equal(n.u.mustChange, true); assert.equal((await n.c('progress', { key: n.u.key })).status, 403); assert.equal((await n.c('password', { currentPassword: 'x', password: 'new-pass-1' })).status, 403);
  assert.equal((await n.c('password', { currentPassword: 'pass-1234', password: 'new-pass-1' })).status, 200); assert.equal((await n.c('me')).mustChange, false); assert.equal((await n.c('progress', { key: n.u.key })).status, 200);
});
test('登出後不能再存取', async () => { const s = school(), a = await login(s, 'test-a'); assert.equal((await a.c('logout')).status, 200); assert.equal((await a.c('me')).role, null); assert.equal((await a.c('progress', { key: a.u.key })).status, 401); });
test('擋下外站、缺標頭、壞資料、過大資料與未開放的帳號功能', async () => {
  const s = school(), a = await login(s, 'test-a'); assert.equal((await a.c('me', {}, { origin: 'https://evil.test' })).status, 403); assert.equal((await a.c('me', {}, { 'x-kingdomchess': '' })).status, 403); assert.equal((await a.c('me', '不是 JSON')).status, 400); assert.equal((await a.c('progress', 'x'.repeat(1000001))).status, 413);
  assert.equal((await a.c('progress', { key: a.u.key, put: { done: ['<img>'] } })).status, 400); s.seen.length = 0; assert.equal((await a.c('admin/users')).status, 404); assert.deepEqual(s.seen, []);
});
