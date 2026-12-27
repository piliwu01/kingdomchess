// 錯題本、三顆星、圖鑑
const test = require('node:test'), assert = require('node:assert/strict');
require('../src/questions.js'); require('../src/data.js'); require('../src/engine.js'); require('../src/extras.js'); require('../src/album.js');
const { extras: X, questions: Q, engine: E, data: D, album } = globalThis.KC;

test('錯題本：答錯才記，再連對兩次才算學會，中途又錯就重來', () => {
  let b = []; assert.equal(X.note(b, 'a', true, 1), b); b = X.note(b, 'a', false, 2); assert.deepEqual(b, [{ q: 'a', n: 1, ok: 0, t: 2 }]);
  b = X.note(b, 'a', true, 3); assert.deepEqual(X.due(b), ['a']); b = X.note(b, 'a', false, 4); assert.deepEqual(b[0], { q: 'a', n: 2, ok: 0, t: 4 });
  b = X.note(X.note(b, 'a', true, 5), 'a', true, 6); assert.deepEqual(X.due(b), []); assert.equal(X.note(b, 'a', true, 7), b); assert.deepEqual(X.due(X.note(b, 'a', false, 8)), ['a']);
});
test('錯題本：放滿時先丟學會的，過長的代碼不記', () => {
  let b = X.note(X.note(X.note([], 'old', false, 1), 'old', true, 2), 'old', true, 3); for (let i = 0; i < X.MAX; i++) b = X.note(b, 'q' + i, false, 10 + i);
  assert.equal(b.length, X.MAX); assert.ok(!b.some((e) => e.q === 'old')); assert.ok(b.some((e) => e.q === 'q0')); assert.equal(X.note([], 'x'.repeat(301), false).length, 0);
});
test('合併：錯題以較新的為準、星星只增不減，順序換過結果一樣', () => {
  const a = [{ q: 'a', n: 1, ok: 0, t: 1 }, { q: 'b', n: 1, ok: 0, t: 5 }], b = [{ q: 'a', n: 1, ok: 2, t: 9 }]; assert.deepEqual(X.mergeWrong(a, b), X.mergeWrong(b, a)); assert.equal(X.mergeWrong(a, b)[0].ok, 2);
  assert.equal(JSON.stringify(X.mergeStars({ b: 1, a: 4 }, { a: 2 })), '{"a":6,"b":1}'); assert.deepEqual(X.mergeStars(), {}); assert.deepEqual(X.mergeWrong(), []);
});
test('出題：每隔一題從錯題本抽，抽完就照常出新題', () => {
  const pool = Q.builtin, due = [Q.key(pool[3]), Q.key(pool[7])], G = { seen: [], asked: 0 }, got = Array.from({ length: 8 }, () => Q.pick(G, pool, 0, () => 0.99, due));
  assert.equal(got[0].old, false); assert.equal(got[1].old, true); assert.equal(got[2].old, false); assert.equal(got[3].old, true); assert.equal(got[5].old, false); assert.equal(new Set(got.map((g) => Q.key(g.q))).size, 8);
});
test('三顆星：每一關都有三個目標，輸了沒有星', () => {
  for (const s of D.STAGES) {
    const g = X.goals(s.id), S = E.create(s.id, 1, true); assert.equal(g.length, 3); assert.ok(!g.join().includes('undefined'), s.id); S.winner = 1; assert.equal(X.stars(S, { right: 9, asked: 9 }), 0);
    S.winner = 0; S.round = 1; assert.equal(X.stars(S, { right: 9, asked: 9 }), 7, s.id); S.units.filter((u) => !u.side).slice(0, 3).forEach((u) => { u.hp = 0; }); assert.equal(X.stars(S, { right: 7, asked: 9 }) & 3, 0, s.id);
  }
});
test('三顆星：答題太少不給星，八成剛好算過', () => { const S = E.create('daxingshan', 1, true); S.winner = 0; assert.equal(X.stars(S, { right: 1, asked: 1 }) & 2, 0); assert.equal(X.stars(S, { right: 4, asked: 5 }) & 2, 2); });
test('圖鑑：每位角色都有介紹，打贏有他的關卡才收進來', () => {
  const all = album.list([]); assert.deepEqual(all.map((o) => o.k).sort(), Object.keys(D.CLASSES).sort()); assert.deepEqual(Object.keys(album.ABOUT).sort(), Object.keys(D.CLASSES).sort()); assert.ok(all.every((o) => !o.got));
  for (const [k, l] of Object.entries(album.ABOUT)) { assert.equal(l.length, 2, k); assert.ok(l.every((t) => t.length > 5), k); }
  const got = album.list(['daxingshan']).filter((o) => o.got).map((o) => o.k); assert.ok(got.includes('liubei') && got.includes('dengmao') && !got.includes('lvbu')); assert.ok(album.list(D.STAGES.map((s) => s.id)).every((o) => o.got));
});

test('本場進度：八成門檻、至少兩題和連答需求與結算一致', () => {
  for (const st of D.STAGES) {
    const S = E.create(st.id, 1, true);
    for (const [right, asked, need] of [[0, 0, 2], [1, 1, 1], [1, 2, 3], [7, 9, 1], [8, 10, 0], [79, 99, 1]]) {
      const g = { right, asked }, p = X.progress(S, g);
      assert.equal(p.need, need);
      assert.equal(!!(p.mask & 2), need === 0);
      assert.ok(!p.detail.join().includes('undefined'));
      S.winner = 0; assert.equal(X.stars(S, g), p.mask);
      S.winner = 1; assert.equal(X.stars(S, g), 0);
    }
  }
});
test('三星進度會反映輪數、疑心與燈數', () => {
  const S = E.create('daxingshan', 1, true); S.round = 7;
  assert.equal(X.progress(S).mask & 4, 0);
  const T = E.create('zhujiu', 1, true); T.meter = T.full;
  assert.equal(X.progress(T).mask & 4, 0);
  const U = E.create('wuzhang', 1, true);
  assert.match(X.progress(U).detail[2], /盞/);
});
test('作答數：逐題累加，兩台合併不重複也不倒退，順序固定', () => {
  let a = X.count1([], 'q2', true); a = X.count1(a, 'q1', false); a = X.count1(a, 'q2', false);
  assert.deepEqual(a, [['q1', 1, 0], ['q2', 2, 1]]);
  assert.deepEqual(X.mergeAsks(a, a), a);
  const b = [['q2', 1, 1], ['q3', 4, 2]];
  assert.deepEqual(X.mergeAsks(a, b), [['q1', 1, 0], ['q2', 2, 1], ['q3', 4, 2]]);
  assert.deepEqual(X.mergeAsks(b, a), X.mergeAsks(a, b));
  assert.deepEqual(X.mergeAsks(undefined, null), []);
});
