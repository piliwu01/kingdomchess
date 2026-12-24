const test = require('node:test'), assert = require('node:assert');
require('../src/questions.js'); const { parse, builtin } = globalThis.KC.questions;
test('內建題目格式完整', () => builtin.forEach((x) => { assert.equal(new Set(x.options).size, 4, x.q); assert(x.why); assert([0, 1, 2].includes(x.level), x.q); }));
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
test('匯入難度：可省略，看不懂先當普通並提醒；舊題庫當普通', () => {
  const { levelOf } = globalThis.KC.questions, r = parse(['一,甲,乙,丙,丁,1,析,簡單', '二,甲,乙,丙,丁,1,析,難', '三,甲,乙,丙,丁,1,析,', '四,甲,乙,丙,丁,1', '五,甲,乙,丙,丁,1,析,超難'].join('\n'));
  assert.deepEqual(r.list.map(levelOf), [0, 2, 1, 1, 1]); assert.equal(r.errors.length, 0); assert.match(r.notes[0], /第 5 列.*難易度/); assert.equal(levelOf({ q: '舊題' }), 1);
});
const HEAD = '題號,題目,選項A,選項B,選項C,選項D,答案,解析,單元,題型,難易度,出處,狀態,圖片'.replace(/,/g, '\t');
const row = (...a) => a.join('\t');
test('取經、水滸的 14 欄題庫：認表頭、略過範例與待審、指出錯誤列', () => {
  const body = [row(1, '題甲', '一', '二', '三', '四', 'Ｃ', '好', '第一課', '字音', '難', '會考', '', ''), row(2, '題乙', '一', '二', '三', '四', 'A', '', '', '', '易', '', '範例', ''), row(3, '題丙', '一', '二', '三', '四', 'A', '', '', '', '', '', '待審', ''),
    row(4, '題丁', '一', '一', '三', '四', 'A'), row(5, '題戊', '一', '二', '三', '四', 'E'), row(6, '題甲', '一', '二', '三', '四', 'C'), row(7, '題甲', '五', '二', '三', '四', '4', '', '', '', '', '', '', 'https://example.com/a.png'), row(8, '題己', '（Ａ）', '（Ｂ）', '（Ｃ）', '（Ｄ）', 'A')];
  const r = parse([HEAD, ...body].join('\n')); assert(r.found); assert.equal(r.off, 2); assert.deepEqual(r.list.map((q) => [q.q, q.answer, q.level]), [['題甲', 2, 2], ['題甲', 3, 1]]); assert.notEqual(r.list[0].id, r.list[1].id); assert.equal(r.list[1].img, 'https://example.com/a.png');
  assert.deepEqual(r.errors.map((e) => e.match(/第 (\d+) 列/)[1]), ['5', '6', '7', '9']);
  assert.deepEqual(parse(body.join('\n')).list.map((q) => q.answer), [2, 3], '沒貼表頭也看得懂');
  assert.equal(KC.questions.table([{ name: '題目', rows: [{ line: 1, r: ['隨便'] }] }]).found, false);
});
test('題幹相同的題目分開算；解析用選項代號時保持順序', () => {
  const { pick, miss, keep, key, bare } = KC.questions, r = parse([HEAD, row(1, '何者正確？', '一', '二', '三', '四', 'A', '（Ｂ）錯'), row(2, '何者正確？', '五', '六', '七', '八', 'B', '好')].join('\n')).list, G = { seen: [] };
  assert.notEqual(key(pick(G, r).q), key(pick(G, r).q)); assert(keep(r[0])); assert(!keep(r[1])); assert(keep({ options: ['（Ａ）', '（Ｂ）'], why: '' })); assert(!keep({ options: ['一'], why: '答案是正確的' })); assert(!KC.questions.builtin.some(keep)); assert.equal(bare('（Ａ）頂'), '頂');
  const H = { seen: [] }; pick(H, r); miss(H, r[1]); let x; for (let i = 0; i < 6; i++) { x = pick(H, r); if (x.again) break; } assert(x.again); assert.equal(x.q, r[1]);
});
