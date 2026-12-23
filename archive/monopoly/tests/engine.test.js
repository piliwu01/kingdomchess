const test = require('node:test'), assert = require('node:assert');
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, data: D } = globalThis.KC;
const seats = [0, 1, 2, 3].map((f) => ({ faction: f }));
function play(seed, mode = 'fun', n = 4) {
  const S = E.create({ seats: seats.slice(0, n), seed, mode }); let k = 0;
  while (!S.over) {
    E.act(S, ai.decide(E.viewFor(S, S.turn)));
    assert(++k < 3000, '卡住：' + S.phase);
    for (const p of S.players) assert(p.grain >= 0 && p.morale >= 0 && p.morale <= 12 && p.intel >= 0 && p.intel <= 6, JSON.stringify(p));
    for (const p of S.players) assert(p.vassalOf !== p.id);
  }
  return S;
}
function at(kind, claim, over = {}) {
  const S = E.create({ seats, seed: 7 });
  S.players[0].pos = 1; S.phase = 'enemy'; S.cityId = 1;
  Object.assign(S.cities[1], { owner: 1, kind, claim, clue: 'elite' }, over); return S;
}
test('AI 能完整下完各種人數與模式', () => { for (let i = 1; i <= 150; i++) play(i, i % 2 ? 'fun' : 'class', 2 + (i % 3)); });
test('遮蔽局面不洩漏守軍、天命、錦囊、暗骰與亂數', () => {
  const S = at('empty', 'elite'); S.players[1].cards = ['fire']; S.players[1].stats.emptyPaid = 1; S.dice = [2, 5]; S.turn = 1;
  S.cities[1].reports = { 2: { kind: 'empty', conf: 1 } };
  S.events = [{ t: 'harvestDetail', to: 1, upkeep: 0 }];
  const V = E.viewFor(S, 0);
  assert.equal(V.cities[1].kind, null); assert.deepEqual(V.cities[1].reports, {}); assert.equal(V.players[1].destiny, null);
  assert.deepEqual(V.players[1].cards, [null]); assert.equal(V.dice[1], null); assert.equal(V.seed, undefined);
  assert.equal(V.players[1].stats.emptyPaid, undefined); assert.equal(V.events.length, 0);
  assert.equal(E.viewFor(S, 1).cities[1].kind, 'empty');
});
test('空城必破，謊言多扣一點士氣', () => {
  const S = at('empty', 'elite'); E.act(S, { type: 'attack', gen: 2 });
  assert.equal(S.cities[1].owner, 0); assert.equal(S.players[1].morale, 8); assert.equal(S.phase, 'garrison');
});
test('納貢依喊話計價並記錄受騙', () => {
  const S = at('empty', 'elite'); E.act(S, { type: 'pay' });
  assert.equal(S.players[0].grain, 1320); assert.equal(S.players[1].grain, 1680); assert.equal(S.players[0].stats.fooled, 1);
});
test('未識破伏兵才受挫', () => {
  let S = at('ambush', 'empty'); assert(E.act(S, { type: 'attack', gen: 0 })[0].trapped);
  S = at('ambush', 'empty', { reports: { 0: { kind: 'ambush', conf: 0.9 } } }); assert(!E.act(S, { type: 'attack', gen: 0 })[0].trapped);
});
test('課堂答對得到真相', () => {
  const S = at('weak', 'elite'); S.mode = 'class'; E.act(S, { type: 'scout', correct: true });
  assert.equal(S.cities[1].reports[0].kind, 'weak'); assert.equal(S.players[0].intel, 3);
  assert.throws(() => E.act(S, { type: 'scout', correct: true }));
});
test('付不出糧草會成為附庸，攻下宗主城可脫離', () => {
  let S = at('elite', 'elite'); S.players[0].grain = 10; E.act(S, { type: 'pay' });
  assert.equal(S.players[0].vassalOf, 1); assert.equal(S.players[0].grain, 300);
  S = at('empty', 'empty'); S.players[0].vassalOf = 1; E.act(S, { type: 'attack', gen: 0 }); assert.equal(S.players[0].vassalOf, null);
});
