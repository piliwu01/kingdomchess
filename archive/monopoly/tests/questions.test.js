const test = require('node:test'), assert = require('node:assert');
require('../src/questions.js'); const { parse, builtin } = globalThis.KC.questions;
test('內建題目格式完整', () => builtin.forEach((x) => { assert.equal(new Set(x.options).size, 4, x.q); assert(x.why); }));
test('匯入 CSV、Tab、標題列與錯誤列', () => {
  let r = parse('\uFEFF題目,A,B,C,D,答案,解析\r\n"甲,乙",1,2,3,4,B,好\r\n壞題,1,2,3,4,9'); 
  assert.equal(r.list.length, 1); assert.equal(r.list[0].q, '甲,乙'); assert.equal(r.list[0].answer, 1); assert.match(r.errors[0], /第 3 列/);
  r = parse('題一\t甲\t乙\t丙\t丁\t4'); assert.equal(r.list[0].answer, 3); assert.equal(parse('').list.length, 0);
});
