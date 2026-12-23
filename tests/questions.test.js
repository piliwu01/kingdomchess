const test = require('node:test'), assert = require('node:assert');
require('../src/questions.js'); const { parse, builtin } = globalThis.KC.questions;
test('內建題目格式完整', () => builtin.forEach((x) => { assert.equal(new Set(x.options).size, 4, x.q); assert(x.why); }));
test('匯入 CSV、Tab、標題列與錯誤列', () => {
  let r = parse('\uFEFF題目,A,B,C,D,答案,解析\r\n"甲,乙",1,2,3,4,B,好\r\n壞題,1,2,3,4,9'); 
  assert.equal(r.list.length, 1); assert.equal(r.list[0].q, '甲,乙'); assert.equal(r.list[0].answer, 1); assert.match(r.errors[0], /第 3 列/);
  r = parse('題一\t甲\t乙\t丙\t丁\t4'); assert.equal(r.list[0].answer, 3); assert.equal(parse('').list.length, 0);
});
test('選題：答錯的隔三題再考，其餘不重複，兩邊分開算', () => {
  const { pick, miss } = globalThis.KC.questions, pool = [...'甲乙丙丁戊己庚辛'].map((q) => ({ q })), G = { seen: [] }, a = pick(G, pool).q; miss(G, a, 0); const mid = [pick(G, pool), pick(G, pool), pick(G, pool)]; assert(mid.every((r) => !r.again && r.q !== a)); assert.equal(new Set(mid.map((r) => r.q.q)).size, 3);
  assert.equal(pick({ ...G, again: [...G.again], seen: [...G.seen] }, pool, 1).again, false); const r = pick(G, pool); assert(r.again); assert.equal(r.q, a);
  const one = { seen: [] }; for (let i = 0; i < 9; i++) { const x = pick(one, pool.slice(0, 1)); assert(x.q); miss(one, x.q); } const all = { seen: [] }; let last = ''; for (let i = 0; i < 40; i++) { const x = pick(all, pool).q.q; assert.notEqual(x, last); last = x; }
});
