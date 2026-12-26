// 錦囊卡：抽卡規則、同步、每張卡在每一關的效果
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
require('../src/questions.js'); require('../src/data.js'); require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js'); require('../src/extras.js'); require('./coach.js');
const { cards: C, engine: E, data: D, ai, coach } = globalThis.KC;
const pickOf = (S, r = 0) => { const k = C.LIST[S.card].pick, l = E.cardTiles(S); return k === 'dir' ? { dir: r % 4 } : k === 'tile' ? l[r % l.length] : {}; };
// 把場面打亂到第三輪左右再用卡
const memo = new Map();
function mid(id, k, seed) { // 同一關同一局面只推演一次，每張卡各拿一份
  const key = id + seed; if (!memo.has(key)) memo.set(key, opening(id, seed)); const S = JSON.parse(memo.get(key)); if (!S) return null; S.card = k; return E.cardWhy(S) ? null : S;
}
function opening(id, seed) { const S = E.create(id, seed, true, D.rulesOf(id, true)); let n = 0; while (!S.over && n++ < 200) { const u = E.active(S); if (S.round >= 2 && !u.side && !E.isMad(u) && !E.riding(u) && E.targets(S).length > 1) return JSON.stringify(S); for (const a of coach.plan(S, ai.plan)) { if (S.over) break; E.act(S, a); } } return 'null'; }
function sane(S, why) {
  const seen = new Map(); for (const u of E.alive(S)) { const t = E.tile(S, u.x, u.y); assert.ok(t, why + '：跑出地圖'); assert.ok(!E.terr(t).block, `${why}：${u.name}站在障礙上`); assert.ok(Number.isFinite(u.hp) && Number.isFinite(u.ct), why); if (E.riding(u) || (u.up !== undefined && u.up !== null)) continue; const at = u.x + ',' + u.y; assert.ok(!seen.has(at), `${why}：${u.name}和${seen.get(at)}重疊`); seen.set(at, u.name); }
}
// 每張卡開一個 worker，最多同時 8 個
let slots = 8; const queue = [], leave = () => { slots++; if (queue.length) queue.shift()(); };
const trial = async (k) => { if (!slots) await new Promise((ok) => queue.push(ok)); slots--; try { return await new Promise((ok, no) => new Worker(__filename, { workerData: { k } }).on('message', ok).on('error', no)); } finally { leave(); } };
if (!isMainThread) { parentPort.postMessage(play(workerData.k)); return; }
test('20 張卡：說明、圖片齊全，稀有度 10／7／3', () => {
  assert.equal(C.IDS.length, 20); assert.deepEqual([0, 1, 2].map((r) => C.IDS.filter((k) => C.LIST[k].rar === r).length), [10, 7, 3]);
  for (const k of C.IDS) { assert.ok(C.LIST[k].name && C.LIST[k].text && C.LIST[k].joke, k); assert.ok(fs.existsSync(`${__dirname}/../assets/ui/card-${k}.webp`), k); }
});
test('能帶的關卡：悲傷的兩關不帶卡，不准打架只帶不傷人的', () => {
  for (const s of D.STAGES) { const l = C.IDS.filter((k) => C.fits(k, s)); if (s.solemn) assert.equal(l.length, 0, s.id); else assert.ok(l.length >= 3, s.id); if (s.peace) assert.ok(!l.some((k) => ['lids', 'geese', 'bun', 'vinegar', 'stale'].includes(k)), s.id); }
});
test('抽卡：十次內必有稀有，機率接近 60／30／10，重複變碎片，碎片能換卡', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let c = C.fresh(), gap = 0; const n = [0, 0, 0];
  for (let i = 0; i < 3000; i++) { const r = C.draw({ ...c, log: c.log.slice(-10) }, rnd); const rar = C.LIST[r.id].rar; n[rar]++; gap = rar === 2 ? 0 : gap + 1; assert.ok(gap < C.PITY); c = { ...c, log: [...c.log, r.id] }; } assert.ok(n[0] / 3000 > 0.5 && n[1] / 3000 > 0.24 && n[2] / 3000 > 0.1 && n[2] / 3000 < 0.2, n.join());
  c = { log: Array(C.SWAP + 1).fill('fan'), grads: [] }; assert.equal(C.shards(c), C.SWAP); const d = C.swap(c, 'bun'); assert.ok(C.owned(d).has('bun')); assert.equal(C.shards(d), 0); assert.equal(C.swap(d, 'gale'), d); assert.equal(C.swap(c, 'fan'), c);
});
test('抽卡次數：過關、星星、學會的題目各一次；同一題只算一次；換卡不扣次數', () => {
  let c = C.grad(C.fresh(), ['甲', '乙']); assert.equal(C.grad(c, ['甲']), c); assert.equal(C.tickets(c, ['a', 'b', 'b'], { a: 7, b: 1 }), 2 + 4 + 2); c = C.draw(c).cards; assert.equal(C.tickets(c, ['a', 'b'], { a: 7, b: 1 }), 7);
  const full = { log: Array(11).fill('fan'), grads: [] }, t = (x) => C.tickets(x, D.STAGES.map((s) => s.id), {}); assert.equal(t(full), t(C.swap(full, 'bun')));
});
test('兩台裝置合併：順序換過一樣，次數不會變多', () => {
  const a = { log: ['fan', 'bun'], grads: ['x', 'z'] }, b = { log: ['fan', 'peel', 'lids'], grads: ['y'] }, m = C.merge(a, b); assert.deepEqual(m, C.merge(b, a)); assert.deepEqual(m, { log: b.log, grads: ['x', 'y', 'z'] }); assert.deepEqual(C.merge(m, a), m); assert.deepEqual(C.merge(), C.fresh());
  assert.ok(C.valid(m)); for (const bad of [null, {}, { log: 'x', grads: [] }, { log: ['<b>'], grads: [] }, { log: [], grads: [5] }, { log: Array(9999).fill('fan'), grads: [] }]) assert.ok(!C.valid(bad));
});
test('每一關試用每張卡', { concurrency: true }, async (t) => { await Promise.all(C.IDS.map((k) => t.test(C.LIST[k].name, async () => { const n = await trial(k); assert.ok(n > 5, `只試到 ${n} 次`); }))); });
function play(k) {
  let n = 0; for (const s of D.STAGES) if (C.fits(k, s)) for (let seed = 1; seed <= 4; seed++) {
    const S = mid(s.id, k, seed * 31), why = `${s.id} ${k} ${seed}`; if (!S) continue; sane(S, why + '（用卡前）'); const u = S.active, acted = S.acted, hp = S.units.map((v) => v.hp); E.act(S, { type: 'card', ...pickOf(S, seed), right: true }); n++; sane(S, why); assert.ok(S.spent); if (!S.over) { assert.equal(S.active, u); assert.equal(S.acted, acted); }
    if (s.peace) S.units.forEach((v, i) => { if (i < hp.length) assert.ok(v.hp >= hp[i] || (s.sight && v.side && !v.hp), why + '：不准打架卻受傷'); }); assert.throws(() => E.act(S, { type: 'card', ...pickOf(S, seed), right: true }));
    for (let t = 0; t < 24 && !S.over; t++) { for (const a of coach.plan(S, ai.plan)) { if (S.over) break; E.act(S, a); } sane(S, why + ' 之後'); }
  } return n;
}
const at = (id = 'daxingshan', k) => { const S = E.create(id, 5, true, D.rulesOf(id)); S.card = k; S.active = S.units.find((u) => u.leader).id; S.moved = S.acted = false; return S; };
test('答錯：卡片還在，這回合不能再試，下一位可以', () => { const S = at('daxingshan', 'lids'), u = S.active, hp = S.units.map((v) => v.hp); E.act(S, { type: 'card', right: false }); assert.deepEqual(S.units.map((v) => v.hp), hp); assert.ok(!S.spent); assert.ok(E.cardWhy(S)); E.act(S, { type: 'end' }); assert.equal(S.flop, false); assert.ok(u !== undefined); });
test('效果：小傷、拉肚子留一口氣、香蕉皮一回合、降防到下一輪', () => {
  let S = at('daxingshan', 'lids'); const foes = E.targets(S), was = foes.map((v) => v.hp); E.act(S, { type: 'card', right: true }); foes.forEach((v, i) => assert.ok(v.hp < was[i]));
  S = at('daxingshan', 'stale'); E.act(S, { type: 'card', right: true }); const v = E.targets(S)[0]; assert.equal(v.sick, 2); v.hp = 3; for (let i = 0; i < 60 && v.sick === 2; i++) { v.hp = 3; E.act(S, { type: 'end' }); } assert.equal(v.sick, 1); assert.equal(v.hp, 1);
  S = at('daxingshan', 'peel'); E.act(S, { type: 'card', right: true }); const p = E.targets(S)[0]; assert.ok(E.reach(S, p).every((q) => q.cost <= 1)); for (let i = 0; i < 60 && p.slow; i++) E.act(S, { type: 'end' }); assert.ok(!p.slow);
  S = at('daxingshan', 'horn'); const u = E.active(S), t = E.targets(S)[0], d = E.predict(S, u, t).dmg, r = S.round; E.act(S, { type: 'card', right: true }); assert.ok(E.predict(S, u, t).dmg > d); while (S.round < r + 2 && !S.over) E.act(S, { type: 'end' }); assert.ok(!E.under(S, 'horn'));
});
test('效果：麻沸散讓主將只延後，稻草人引走敵人', () => {
  let S = at('daxingshan', 'dope'); const boss = S.units.find((v) => v.boss), ct = boss.ct; E.act(S, { type: 'card', right: true }); assert.ok(!boss.doze && boss.ct < ct); assert.ok(E.targets(S).filter((v) => !v.boss).every((v) => v.doze));
  S = at('daxingshan', 'straw'); E.act(S, { type: 'card', ...E.cardTiles(S)[0], right: true }); const d = S.units[S.units.length - 1]; assert.ok(E.isDummy(d)); const v = E.targets(S)[0]; assert.equal(v.bait, d.id); S.active = v.id; S.moved = S.acted = false; const g = E.dist(v, d); for (const a of ai.plan(S)) E.act(S, a); assert.ok(E.dist(v, d) <= g); assert.equal(v.bait, null);
});
test('效果：大風吹與假軍令只換位，沒有人受傷', () => { for (const k of ['gale', 'order']) { const S = at('daxingshan', k), spots = E.alive(S).map((u) => u.x + ',' + u.y).sort(), hp = S.units.map((u) => u.hp); E.act(S, { type: 'card', right: true }); assert.deepEqual(E.alive(S).map((u) => u.x + ',' + u.y).sort(), spots); assert.deepEqual(S.units.map((u) => u.hp), hp); } });
