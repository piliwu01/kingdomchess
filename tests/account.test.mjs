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
test('含圖的大題庫也能同步到帳號', async () => {
  const s = school(), a = await login(s, 'test-t'), list = Array.from({ length: 300 }, (_, i) => ({ id: 'q' + i, q: '題'.repeat(150), options: ['一', '二', '三', '四'], answer: 0, why: '解'.repeat(150), level: 1, ...(i < 16 && { img: 'data:image/webp;base64,' + 'A'.repeat(30000) }) })), bank = { list, only: true };
  const size = new Blob([JSON.stringify(bank)]).size; assert.ok(size > 700000 && size < 800000, String(size)); assert.equal((await a.c('progress', { key: a.u.key, put: { bank, done: ['daxingshan'] } })).status, 200); assert.deepEqual((await a.c('progress', { key: a.u.key })).bank, bank);
});
test('全校題庫：只有老師能發布與收回，學生登入才讀得到，版本沒變不重送', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), list = [{ id: 'q1', q: '題', options: ['一', '二', '三', '四'], answer: 2, why: '', level: 2, img: 'https://example.com/a.png', extra: 1 }], B = (x, b) => x.c('bank', b);
  assert.equal((await B({ c: client(s) }, { action: 'get' })).status, 401); assert.equal((await B(a, { action: 'get' })).version, ''); assert.equal((await B(a, { action: 'publish', version: '', list })).status, 403); assert.equal((await B(a, { action: 'recall', version: '' })).status, 403);
  const p = await B(t, { action: 'publish', version: '', list, only: true, by: '冒名' }); assert.equal(p.status, 200); assert.equal(p.by, '測試老師'); const g = await B(a, { action: 'get', version: '' }); assert.equal(g.only, true); assert.equal(g.list[0].answer, 2); assert.equal(g.list[0].extra, undefined); assert.equal((await B(a, { action: 'get', version: p.version })).list, undefined);
  assert.equal((await B(t, { action: 'publish', version: '', list })).status, 409); assert.equal((await B(t, { action: 'nope' })).status, 404);
  for (const bad of [[], [{ ...list[0], answer: 4 }], [{ ...list[0], options: ['一'] }], [{ ...list[0], img: 'javascript:alert(1)' }], [{ ...list[0], img: 'https://x/"onerror=' }], [list[0], list[0]]]) assert.equal((await B(t, { action: 'publish', version: p.version, list: bad })).status, 400);
  const r = await B(t, { action: 'recall', version: p.version }); assert.equal(r.status, 200); const e = await B(a, { action: 'get', version: p.version }); assert.equal(e.version, r.version); assert.equal(e.list, undefined); assert.deepEqual((await a.c('progress', { key: a.u.key })).done, []);
});
test('進度：看過的被動說明也存得進去', async () => { await import('../src/data.js'); const s = school(), a = await login(s, 'test-a'), learned = Object.keys(globalThis.KC.data.PASSIVE).map((k) => 'trait-' + k); assert.ok(learned.length); assert.deepEqual((await a.c('progress', { key: a.u.key, put: { learned } })).learned, learned); });
test('錯題與星星：兩台裝置合起來，不會倒退，壞資料擋下', async () => {
  const s = school(), a = await login(s, 'test-a'), a2 = await login(s, 'test-a'), P = (x, put) => x.c('progress', { key: x.u.key, put });
  await P(a, { stars: { daxingshan: 5 }, wrong: [{ q: 'q1', n: 1, ok: 0, t: 5 }] }); const r = await P(a2, { stars: { daxingshan: 2, hulao: 1 }, wrong: [{ q: 'q1', n: 1, ok: 1, t: 9 }, { q: 'q2', n: 1, ok: 0, t: 3 }] });
  assert.deepEqual(r.stars, { daxingshan: 7, hulao: 1 }); assert.deepEqual(r.wrong, [{ q: 'q1', n: 1, ok: 1, t: 9 }, { q: 'q2', n: 1, ok: 0, t: 3 }]);
  for (const put of [{ stars: { daxingshan: 8 } }, { stars: { '<b>': 1 } }, { stars: [] }, { stars: null }, { wrong: {} }, { wrong: [{ q: '', n: 1, ok: 0, t: 1 }] }, { wrong: [{ q: 'x', n: 1, ok: 3, t: 1 }] }, { wrong: [{ q: 'x', n: 1, ok: 0, t: Date.now() * 2 }] }]) assert.equal((await P(a, put)).status, 400, JSON.stringify(put));
});
test('全班狀況：只有老師看得到，統計最常錯的題目，可分班、可清空', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), b = await login(s, 'test-b'), c = await login(s, 'test-c'), P = (x, put) => x.c('progress', { key: x.u.key, put }), K = (x, o) => x.c('class', { action: 'get', ...o });
  assert.equal((await K({ c: client(s) })).status, 401); assert.equal((await K(a)).status, 403); assert.equal((await a.c('class', { action: 'clear' })).status, 403); assert.equal((await t.c('class', { action: 'nope' })).status, 404); assert.deepEqual((await K(t)).students, []);
  await P(a, { done: ['daxingshan', 'qingzhou'], stars: { daxingshan: 7 }, wrong: [{ q: 'q1', n: 3, ok: 0, t: 1 }, { q: 'q2', n: 1, ok: 2, t: 2 }] }); await P(b, { wrong: [{ q: 'q1', n: 1, ok: 0, t: 1 }] }); await P(c, { done: ['daxingshan'] }); await P(t, { done: ['daxingshan'], wrong: [{ q: 'q9', n: 1, ok: 0, t: 1 }] });
  const r = await K(t); assert.deepEqual(r.classes, ['乙班', '甲班'].sort()); assert.equal(r.students.length, 3); assert.deepEqual(r.wrong[0], { q: 'q1', people: 2, times: 4, open: 2 }); assert.ok(!r.wrong.some((e) => e.q === 'q9'));
  const m = r.students.find((x) => x.name === '測試甲'); assert.deepEqual([m.done, m.stars, m.open, m.wrong, m.key], [2, 3, 1, undefined, undefined]); const one = await K(t, { cls: '乙班' }); assert.deepEqual(one.students.map((x) => x.name), ['測試乙']); assert.equal(one.wrong[0].people, 1);
  const cut = await K(t, { qs: ['q2'] }); assert.deepEqual(cut.wrong.map((e) => e.q), ['q2']); assert.equal(cut.students.find((x) => x.name === '測試甲').open, 0);
  assert.equal((await t.c('class', { action: 'clear' })).status, 200); assert.deepEqual((await K(t)).students, []); assert.deepEqual((await P(a)).done, ['daxingshan', 'qingzhou']);
});
test('全班狀況：180 天沒玩的學生會自動刪除', async () => {
  const s = school(), box = s.env.PROGRESS.get('school-class'), real = Date.now; const day = 86400000; await box.report({ key: 'old', name: '舊', cls: '甲班', done: 1, stars: 0, wrong: [] });
  try { const now = real(); Date.now = () => now + 100 * day; await box.report({ key: 'new', name: '新', cls: '甲班', done: 1, stars: 0, wrong: [] }); Date.now = () => now + 181 * day; await box.alarm(); assert.deepEqual([...(await box.db.list({ prefix: 's:' })).keys()], ['s:new']); } finally { Date.now = real; }
});
test('進度：錦囊卡兩台合併，抽得多的留下，亂寫的不收', async () => { const s = school(), a = await login(s, 'test-a'), put = async (cards) => (await a.c('progress', { key: a.u.key, put: { cards } })).cards; await put({ log: ['fan'], grads: ['a1'] }); assert.deepEqual(await put({ log: ['bun', 'peel'], grads: ['b2'] }), { log: ['bun', 'peel'], grads: ['a1', 'b2'] }); assert.deepEqual(await put({ log: ['fan'], grads: [] }), { log: ['bun', 'peel'], grads: ['a1', 'b2'] }); assert.equal((await a.c('progress', { key: a.u.key, put: { cards: { log: ['<b>'], grads: [] } } })).status, 400); });

import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// 用可控制的時鐘驗證前端的同步排程，連線和儲存都留在測試內。
function syncClient(respond) {
  const mem = new Map([['sgxz-who', JSON.stringify({ key: 'demo', role: 'student' })]]);
  const timers = new Map(), posts = [], full = { on: false }; // full：模擬裝置空間滿了
  let serial = 0;
  const ctx = {
    KC: { cards: KC.cards, extras: KC.extras }, AbortSignal, Blob,
    setTimeout(fn, ms) { timers.set(++serial, { fn, ms }); return serial; },
    clearTimeout(id) { timers.delete(id); },
    localStorage: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => { if (full.on) throw Error("QuotaExceededError"); mem.set(k, v); }, removeItem: k => mem.delete(k) },
    fetch: async (url, req) => {
      const { put } = JSON.parse(req.body);
      posts.push(put);
      return respond(put, posts.length);
    },
  };
  vm.runInNewContext(readFileSync(new URL('../src/account.js', import.meta.url), 'utf8'), ctx);
  const A = ctx.KC.account;
  const edit = (k, v) => {
    const key = A.at('sgxz-' + k);
    if (v === null) mem.delete(key); else mem.set(key, JSON.stringify(v));
    A.changed('sgxz-' + k);
  };
  return { A, edit, posts, timers, mem, full };
}

test('同步：暫時失敗逐次延後重送，手動成功後取消計時', async () => {
  const { A, edit, timers, posts } = syncClient((put, n) => {
    if (n === 1) return new Response('忙碌中', { status: 503 });
    if (n === 2) return Response.json({}, { status: 429 });
    return Response.json(put);
  });
  edit('done', ['daxingshan']);
  assert.equal(A.status(), 'pending');
  for (const base of [2000, 4000]) {
    await assert.rejects(A.flush());
    assert.equal(A.status(), 'retry');
    assert.equal(timers.size, 1);
    const { ms } = [...timers.values()][0];
    assert.ok(ms >= base && ms < base + 1000);
  }
  await A.flush();
  assert.equal(A.status(), 'saved');
  assert.equal(timers.size, 0);
  assert.equal(posts.length, 3);
  assert.deepEqual(posts[2], posts[0]);
});

test('同步：舊的中途進度仍在上傳，過關後接著傳最新結果', async () => {
  let release;
  const { A, edit, posts, mem } = syncClient((put, n) => n === 1
    ? new Promise(resolve => { release = () => resolve(Response.json(put)); })
    : Response.json(put));
  edit('save', { turn: 3 });
  const first = A.flush();
  assert.equal(A.status(), 'sending');
  edit('save', null); edit('done', ['daxingshan']); edit('stars', { daxingshan: 7 });
  const finish = A.flush();
  assert.equal(posts.length, 1);
  release();
  await Promise.all([first, finish]);
  assert.deepEqual(posts[1], { save: null, done: ['daxingshan'], stars: { daxingshan: 7 } });
  assert.equal(A.status(), 'saved');
  assert.equal(mem.has(A.at('sgxz-save')), false);
});

test('同步：登入過期或帳號已換人不重送，未送出的資料仍留在原帳號', async () => {
  for (const status of [401, 409]) {
    const { A, edit, timers, posts, mem } = syncClient(() => Response.json({}, { status }));
    edit('save', { turn: 9 });
    await A.flush(); await A.flush();
    assert.equal(A.status(), 'expired');
    assert.equal(timers.size, 0);
    assert.equal(posts.length, 1);
    assert.ok(mem.has(A.at('sgxz-dirty')));
  }
});

test('同步：格式錯誤保留未送進度，不反覆傳同一筆', async () => {
  const { A, edit, timers } = syncClient(() => Response.json({}, { status: 400 }));
  edit('save', {});
  await assert.rejects(A.flush());
  assert.equal(A.status(), 'failed');
  assert.equal(timers.size, 0);
});

test('下課：只通知選定班級，伺服器核對本輪存檔才計入，同一人不重複', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), b = await login(s, 'test-b'), c = await login(s, 'test-c');
  const teacher = (action, id) => t.c('bell', { action, id, cls: '甲班' });
  const poll = v => v.c('bell', { action: 'poll', key: v.u.key });
  assert.equal((await teacher('start')).status, 400);
  assert.equal((await a.c('bell', { action: 'start', cls: '甲班' })).status, 403);
  await poll(a); await poll(b);
  const round = await teacher('start');
  assert.equal(round.total, 1);
  assert.equal(round.saved, 0);
  assert.equal((await poll(b)).id, null);
  assert.equal((await poll(a)).id, round.id);
  assert.equal((await poll(c)).id, round.id);
  assert.equal((await teacher('start')).id, round.id);
  const expected = await a.c('progress', { key: a.u.key, put: { save: { turn: 3 }, done: ['daxingshan'] } });
  const verify = (v, data) => v.c('progress', { key: v.u.key, bell: round.id, expected: data });
  assert.equal((await verify(a, { ...expected, save: null })).status, 412);
  assert.equal((await teacher('status')).saved, 0);
  assert.equal((await verify(a, expected)).verified, true);
  assert.equal((await verify(a, expected)).verified, true);
  const partial = await teacher('status');
  assert.equal(partial.total, 2); assert.equal(partial.saved, 1);
  assert.deepEqual(partial.pending, ['測試丙']);
  assert.equal((await teacher('stop', round.id)).id, null);
  const next = await teacher('start');
  assert.notEqual(next.id, round.id);
  assert.equal((await verify(a, expected)).status, 410);
  assert.equal((await teacher('status')).saved, 0);
  assert.equal((await teacher('stop', round.id)).status, 409);
});

test('下課：離線者留在待確認名單，通知和暫存資料到期清除，不動學生進度', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), real = Date.now;
  const teacher = action => t.c('bell', { action, cls: '甲班' });
  const poll = () => a.c('bell', { action: 'poll', key: a.u.key });
  const progress = put => a.c('progress', { key: a.u.key, put });
  try {
    const start = real();
    Date.now = () => start;
    await poll(); await progress({ done: ['daxingshan'] });
    Date.now = () => start + 240000;
    await teacher('start');
    Date.now = () => start + 480000;
    assert.deepEqual((await teacher('status')).pending, ['測試甲']);
    Date.now = () => start + 550000;
    assert.equal((await teacher('status')).id, null);
    Date.now = () => start + 610000;
    const box = s.env.PROGRESS.get('school-class');
    await box.alarm();
    for (const prefix of ['p:', 'b:', 'a:']) assert.equal((await box.db.list({ prefix })).size, 0);
    assert.deepEqual((await progress({})).done, ['daxingshan']);
  } finally { Date.now = real; }
});

test('下課：兩台裝置交錯玩過，內容一樣只是順序不同也算存好，少一筆仍擋下', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), a2 = await login(s, 'test-a');
  const send = (x, put) => x.c('progress', { key: x.u.key, put });
  await send(a, { done: ['qingzhou'], learned: ['taunt'] });
  const cloud = await send(a2, { done: ['daxingshan'], learned: ['lift'] });
  await a.c('bell', { action: 'poll', key: a.u.key }); // 有人在線上，老師才發得出通知
  const id = (await t.c('bell', { action: 'start', cls: '甲班' })).id; assert.ok(id);
  const check = (o) => a.c('progress', { key: a.u.key, bell: id, expected: { ...cloud, ...o } });
  assert.equal((await check({ done: ['daxingshan'] })).status, 412);
  assert.equal((await check({ done: ['daxingshan', 'hulao'] })).status, 412);
  assert.equal((await check({ save: { turn: 1 } })).status, 412);
  assert.equal((await check({ done: [...cloud.done].reverse(), learned: [...cloud.learned].reverse() })).verified, true);
});

test('時鐘不準：快兩天的錯題會校正後送出，慢的新作答不會被舊紀錄蓋掉', async () => {
  const day = 86400000, now = Date.now();
  // 模擬伺服器比這台慢兩天，也就是平板快兩天
  const { A, edit, posts, mem } = syncClient((put) => Response.json(put, { headers: { 'x-now': String(Date.now() - 2 * day) } }));
  edit('done', ['daxingshan']); await A.flush();
  assert.ok(Math.abs(A.now() - (now - 2 * day)) < 5000);
  edit('wrong', [{ q: 'q1', n: 1, ok: 0, t: now }, { q: 'q2', n: 1, ok: 0, t: 5 }]); await A.flush();
  assert.ok(posts[1].wrong.find((e) => e.q === 'q1').t <= now - 2 * day + day);
  assert.equal(posts[1].wrong.find((e) => e.q === 'q2').t, 5);
  assert.ok(mem.has(A.at('sgxz-wrong')));
  const X = KC.extras, old = [{ q: 'q1', n: 1, ok: 0, t: now }], mine = X.note(old, 'q1', true, now - 2 * day);
  assert.equal(X.mergeWrong(old, mine)[0].ok, 1); assert.equal(X.mergeWrong(mine, old)[0].ok, 1);
});

test('裝置空間滿了：過關照樣送上雲端，沒送到前持續警告，也不留下過期的續玩存檔', async () => {
  let online = false;
  const { A, posts, mem, timers, full } = syncClient((put) => online ? Response.json(put) : new Response('', { status: 503 }));
  A.write('sgxz-save', { turn: 1 }); full.on = true;
  A.write('sgxz-done', ['daxingshan']); A.write('sgxz-save', null);
  assert.deepEqual([...A.read('sgxz-done')], ['daxingshan']); assert.equal(A.read('sgxz-save'), null);
  assert.equal(A.status(), 'storage'); assert.equal(timers.size, 1); assert.ok([...timers.values()][0].ms <= 1000);
  await assert.rejects(A.flush()); assert.equal(A.status(), 'storage');
  online = true; await A.flush();
  assert.deepEqual(posts.at(-1), { save: null, done: ['daxingshan'] });
  assert.equal(A.status(), 'saved'); assert.equal(mem.has(A.at('sgxz-dirty')), false);
});

test('裝置空間滿了：放不下的新題庫整份不收，舊題庫與雲端都不動', async () => {
  const { A, posts, full } = syncClient((put) => Response.json(put));
  assert.equal(A.keep('sgxz-bank', { list: [1] }), true); await A.flush(); full.on = true;
  assert.equal(A.keep('sgxz-bank', { list: [1, 2, 3] }), false);
  assert.deepEqual([...A.read('sgxz-bank').list], [1]); assert.equal(A.status(), 'saved');
  await A.flush(); assert.equal(posts.length, 1);
});

test('每題答對率：同步、合併、換題庫、清空都正確，壞資料擋下，學生看不到', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a'), a2 = await login(s, 'test-a'), b = await login(s, 'test-b');
  const P = (x, put) => x.c('progress', { key: x.u.key, put }), K = (o) => t.c('class', { action: 'get', ...o });
  await P(b, { done: ['daxingshan'] }); // 還沒有作答數的舊帳號
  assert.deepEqual((await K()).rate, []);
  await P(a, { asks: [['q1', 4, 1], ['q2', 2, 2]], done: ['daxingshan'] });
  const r = await P(a2, { asks: [['q1', 3, 1]], done: ['daxingshan'], hard: ['daxingshan'] });
  assert.deepEqual(r.asks, [['q1', 4, 1], ['q2', 2, 2]]); assert.deepEqual(r.hard, ['daxingshan']);
  await P(b, { asks: [['q1', 1, 1]], wrong: [] });
  const all = await K();
  assert.deepEqual(all.rate, [{ q: 'q1', people: 2, asked: 5, right: 2 }, { q: 'q2', people: 1, asked: 2, right: 2 }]);
  assert.ok(all.students.every((x) => x.asks === undefined));
  assert.deepEqual((await K({ cls: '乙班' })).rate, [{ q: 'q1', people: 1, asked: 1, right: 1 }]);
  assert.deepEqual((await K({ qs: ['q2'] })).rate.map((e) => e.q), ['q2']);
  for (const asks of [{}, [['q1', 1, 2]], [['', 1, 1]], [['q1', 1.5, 1]], [['q1', 1]], [['q1', -1, 0]]]) assert.equal((await P(a, { asks })).status, 400, JSON.stringify(asks));
  assert.equal((await a.c('class', { action: 'get' })).status, 403);
  assert.deepEqual((await t.c('class', { action: 'clear' })).rate, []); assert.deepEqual((await K()).rate, []);
});
test('下課：存檔的回應順便帶回通知；舊畫面沒送新項目仍可核對', async () => {
  const s = school(), t = await login(s, 'test-t'), a = await login(s, 'test-a');
  const send = (o) => a.c('progress', { key: a.u.key, ...o });
  assert.equal((await send({ put: { done: ['daxingshan'] } })).bell, undefined);
  assert.equal((await send({ put: { done: ['daxingshan'], asks: [['q1', 1, 1]] }, watch: true })).bell, null);
  assert.equal((await t.c('class', { action: 'get' })).rate.length, 1);
  const id = (await t.c('bell', { action: 'start', cls: '甲班' })).id; assert.ok(id); // 存檔也算在線上
  const cloud = await send({ put: {}, watch: true }); assert.equal(cloud.bell, id);
  assert.equal((await send({ bell: id, expected: { ...cloud, asks: [] } })).status, 412);
  const { asks, hard, bell, ...old } = cloud;
  assert.equal((await send({ bell: id, expected: old })).verified, true);
});
