const test = require('node:test'), assert = require('node:assert');
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, data: D } = globalThis.KC;
const by = (S, k, n = 0) => S.units.filter((u) => u.k === k)[n];
function ready(k, x, y, stage = 'daxingshan') { const S = E.create(stage, 3), u = by(S, k); S.active = u.id; S.moved = S.acted = false; u.x = x; u.y = y; u.ki = 2; return [S, u]; }
test('關卡資料：地圖方正、單位不重疊也不在障礙上', () => D.STAGES.forEach((st) => {
  const S = E.create(st.id); assert(S.tiles.every((r) => r.length === S.w), st.id);
  const seen = new Set(); S.units.forEach((u) => { const t = E.tile(S, u.x, u.y); assert(t && !E.terr(t).block, st.id + u.name); assert(!seen.has(u.x + ',' + u.y)); seen.add(u.x + ',' + u.y); });
  [...st.intro, ...st.outro].forEach(([k]) => assert(D.nameOf(k) && D.face(k)));
}));
test('移動、收回與重複行動限制', () => {
  const [S, u] = ready('liubei', 5, 8); E.act(S, { type: 'move', x: 5, y: 7 }); assert.throws(() => E.act(S, { type: 'move', x: 5, y: 8 }));
  E.act(S, { type: 'undo' }); assert.deepEqual([u.x, u.y, S.moved], [5, 8, false]); assert.throws(() => E.act(S, { type: 'move', x: 0, y: 0 }));
});
test('不能穿越敵人，高低差受跳躍限制', () => {
  const [S, u] = ready('guanyu', 3, 6); const b = by(S, 'bandit'); b.x = 3; b.y = 5; S.tiles[5][2].h = S.tiles[5][4].h = 5;
  assert(!E.reach(S, u).some((p) => p.y < 5 && p.x < 6));
});
test('背後傷害高於側面，側面高於正面', () => {
  const [S, u] = ready('guanyu', 5, 7), v = by(S, 'bandit'); v.x = 6; v.y = 7; const d = (f) => { v.face = f; return E.predict(S, u, v); };
  assert(d(0).dmg > d(1).dmg && d(1).dmg > d(2).dmg); assert.equal(d(0).hit, 100); assert.equal(d(2).side, 0);
});
test('張飛把人吼退，撞到或落水不會重疊', () => {
  const [S] = ready('zhangfei', 5, 7), v = by(S, 'bandit'); v.x = 6; v.y = 7; const ev = E.act(S, { type: 'skill', x: 5, y: 7 });
  assert(ev.some((e) => e.t === 'push' && e.u === v.id)); assert.equal(v.x, 8);
});
test('準備中受傷會中斷；火攻會點燃並蔓延', () => {
  let [S, u] = ready('huangfu', 5, 6, 'changshe'); E.act(S, { type: 'skill', x: 3, y: 4 }); assert.equal(S.charges.length, 1);
  const b = by(S, 'bandit'); b.x = 5; b.y = 5; S.active = b.id; S.moved = S.acted = false; let hit = false;
  for (let i = 0; i < 20 && !hit; i++) { S.acted = false; hit = E.act(S, { type: 'attack', x: 5, y: 6 }).some((e) => e.broke); } assert(hit); assert.equal(S.charges.length, 0);
  [S, u] = ready('huangfu', 5, 6, 'changshe'); S.units.filter((x) => x.side).forEach((x) => { if (!x.boss) x.hp = 0; }); E.act(S, { type: 'skill', x: 3, y: 4 });
  let lit = 0, burnt = 0; for (let i = 0; i < 30 && !S.over; i++) { E.act(S, { type: 'end' }).forEach((e) => { if (e.t === 'fire') lit += e.tiles.length; if (e.t === 'burnt') burnt += e.tiles.length; }); }
  assert(lit > 5 && burnt > 0, `${lit} ${burnt}`);
});
test('曹操奸笑後，友軍緊接著行動', () => {
  const [S] = ready('caocao', 5, 7, 'changshe'), a = by(S, 'spear'); a.x = 5; a.y = 6; E.act(S, { type: 'skill', x: 5, y: 6 }); E.act(S, { type: 'end' }); assert.equal(S.active, a.id);
});
test('輕鬆模式只幫我方', () => {
  const a = E.create('daxingshan', 1), b = E.create('daxingshan', 1, true), d = (S) => { const u = by(S, 'bandit'), v = by(S, 'liubei'); u.x = 6; u.y = 7; v.x = 5; v.y = 7; return [E.predict(S, u, v).dmg, E.predict(S, v, u).dmg]; };
  assert(by(b, 'liubei').hp > by(a, 'liubei').hp); assert.equal(by(b, 'bandit').hp, by(a, 'bandit').hp); assert(d(b)[0] < d(a)[0]); assert.equal(d(b)[1], d(a)[1]);
});
test('題目難度：普通加一成五、困難加三成，答錯不分難度；補血不受影響', () => {
  const run = (right, level, n = 0, type = 'attack') => { const [S] = ready('guanyu', 5, 7), v = by(S, 'bandit'); v.x = 6; v.y = 7; v.hp = v.max = 500; v.face = 1; S.streak = [n, 0]; S.seed = 5; return E.act(S, { type, x: 6, y: 7, right, level }).find((e) => e.t === 'hit').dmg; };
  for (const type of ['attack', 'skill']) { const base = run(undefined, 0, 0, type); [1, 1.15, 1.3].forEach((m, i) => { assert.equal(run(true, i, 0, type), Math.round(base * m)); assert.equal(run(true, i, 2, type), Math.round(base * 1.2 * m)); assert.equal(run(false, i, 5, type), Math.round(base * 0.5)); }); }
  const [S, u] = ready('liubei', 5, 7); u.hp = 10; const h = E.act(S, { type: 'skill', x: 5, y: 7, right: true, level: 2 }).find((e) => e.t === 'heal' && e.u === u.id); assert.equal(h.amt, 35);
});
test('答題：答錯剩五成，連對三題起加兩成，答錯重算；不傷到規則外的人', () => {
  const run = (right, n = 0, type = 'skill') => { const [S] = ready('guanyu', 5, 7), v = by(S, 'bandit'); v.x = 6; v.y = 7; v.hp = v.max = 500; v.face = 1; S.streak = [n, 0]; S.seed = 5; const h = E.act(S, { type, x: 6, y: 7, right }).find((e) => e.t === 'hit'); assert(h); assert(!S.force); return [h.dmg, S.streak[0]]; };
  for (const type of ['skill', 'attack']) { const [base, n] = run(undefined, 2, type); assert.equal(n, 2); assert.deepEqual(run(true, 0, type), [base, 1]); assert.deepEqual(run(false, 5, type), [Math.round(base * 0.5), 0]); assert.deepEqual(run(true, 2, type), [Math.round(base * 1.2), 3]); }
  // 準備中的絕招記住當時答對還是答錯
  const fire = (right) => { const [S] = ready('huangfu', 5, 7, 'changshe'), v = by(S, 'bandit'); S.units.forEach((o) => { if (o.id !== v.id && o.side) o.hp = 0; }); v.x = 5; v.y = 4; v.hp = v.max = 500; v.ct = -400; S.wind = 3; E.act(S, { type: 'skill', x: 5, y: 4, right }); assert.equal(S.charges[0].m, right ? 1 : 0.5); };
  fire(true); fire(false);
  // 丟人：打到隊友的部分不受影響
  const toss = (right) => { const [S] = ready('zhangfei', 5, 7), v = by(S, 'bandit'), w = by(S, 'guanyu'); v.x = 5; v.y = 6; S.tiles[6][5].h = S.tiles[7][5].h; const p = E.tossTiles(S, by(S, 'zhangfei'), v)[0]; assert(p); Object.assign(w, p); const e = E.act(S, { type: 'toss', v: v.id, ...p, right }).filter((q) => q.t === 'hit'); return [e.find((q) => q.u === w.id).dmg, e.find((q) => q.u === v.id).dmg]; };
  const a = toss(true), b = toss(false); assert.equal(a[0], b[0]); assert(b[1] < a[1]);
});
test('主將倒下不結束：那一方攻防減半，全滅才分勝負', () => {
  for (const [boss, mate, foe] of [['chengyuanzhi', 'bandit', 'guanyu'], ['liubei', 'guanyu', 'dengmao']]) {
    const [S] = ready(foe, 5, 7), v = by(S, boss), m = by(S, mate), u = by(S, foe); v.x = 6; v.y = 7; m.x = 5; m.y = 6; m.face = 1; const out = E.predict(S, m, u).dmg, take = E.predict(S, u, m).dmg; v.hp = 1;
    const ev = E.act(S, { type: 'skill', x: 6, y: 7 }); assert(ev.some((e) => e.t === 'panic' && e.side === v.side)); assert(!S.over); assert(E.broken(S, v.side) && !E.broken(S, 1 - v.side)); assert(E.predict(S, m, u).dmg <= out / 2 + 1); assert(E.predict(S, u, m).dmg > take);
    S.units.forEach((x) => { if (x.side === v.side && x !== m) x.hp = 0; }); m.hp = 1; Object.assign(m, { x: 6, y: 7 }); S.active = u.id; S.acted = false; u.ki = 2; E.act(S, { type: 'skill', x: 6, y: 7 }); assert(S.over); assert.equal(S.winner, 1 - v.side);
  }
});
test('準備型絕招平均在幾次行動內發動', () => {
  let sum = 0; const N = 60;
  for (let i = 0; i < N; i++) { const S = E.create('changshe', i + 1); let g = 0; while (E.active(S).k !== 'huangfu' && g++ < 40) E.act(S, { type: 'end' }); const u = E.active(S); u.ki = 2; u.x = 4; u.y = 6; E.act(S, { type: 'skill', x: 2, y: 4 }); let n = 0; while (S.charges.length && n < 30) { E.act(S, { type: 'end' }); n++; } sum += n; }
  console.log('平均', (sum / N).toFixed(1)); assert(sum / N <= 5);
});
const clear = (S) => { S.tiles.forEach((r) => r.forEach((t) => { t.k = 'g'; t.h = 1; t.fire = 0; })); S.units.forEach((u) => { if (u.id !== S.active) u.hp = 0; }); by(S, 'liubei').hp = 99; by(S, 'chengyuanzhi').hp = 185; };
const put = (S, k, x, y, n) => Object.assign(by(S, k, n), { x, y, hp: by(S, k, n).max });
function scene(k = 'zhangfei') { const [S, u] = ready(k, 5, 5); clear(S); put(S, 'liubei', 0, 9); put(S, 'chengyuanzhi', 11, 0); if (k === 'liubei') { u.x = 5; u.y = 5; } S.active = u.id; return [S, u]; }
test('搬樹：地形跟著變，下回合橫掃三格並留在新位置', () => {
  const [S, u] = scene('guanyu'); S.tiles[5][6].k = 't'; E.act(S, { type: 'lift', x: 6, y: 5 }); assert.equal(S.tiles[5][6].k, 'g'); assert.equal(u.carry, 't');
  S.acted = false; assert.throws(() => E.act(S, { type: 'attack', x: 5, y: 4 }));
  const a = put(S, 'bandit', 5, 3, 0), b = put(S, 'bandit', 4, 3, 1), c = put(S, 'barcher', 6, 3), ev = E.act(S, { type: 'throw', x: 5, y: 3 });
  assert.deepEqual(ev.filter((e) => e.t === 'hit').map((e) => e.u).sort(), [a.id, b.id, c.id].sort()); assert.equal(u.carry, ''); assert.equal(S.tiles.flat().filter((t) => t.k === 't').length, 1);
});
test('石頭往低處滾，沿路輾過，停下後擋路；落水變踏腳石', () => {
  let [S, u] = scene('guanyu'); [4, 4, 3, 2, 1, 1].forEach((h, i) => { S.tiles[5][5 + i].h = h; }); u.carry = 'r';
  const a = put(S, 'bandit', 7, 5, 0), b = put(S, 'bandit', 9, 5, 1), plan = E.throwPlan(S, u, 7, 5); assert.deepEqual(plan.hits.map((h) => h.v.id), [a.id, b.id]);
  E.act(S, { type: 'throw', x: 7, y: 5 }); assert(a.hp < a.max && b.hp < b.max); const r = S.tiles.flat().filter((t) => t.k === 'r'); assert.equal(r.length, 1);
  [S, u] = scene('guanyu'); u.carry = 'r'; S.tiles[5][7].k = 'w'; E.act(S, { type: 'throw', x: 7, y: 5 }); assert.equal(S.tiles[5][7].k, 's');
});
test('乾草延後行動；著火的乾草變火球', () => {
  let [S, u] = scene('archer'); S.tiles[5][6].k = 'r'; assert.throws(() => E.act(S, { type: 'lift', x: 6, y: 5 })); u.carry = 'y'; const v = put(S, 'bandit', 7, 5); E.act(S, { type: 'throw', x: 7, y: 5 }); assert(v.hay); assert(!E.canBlind(v));
  let blind = 0, turns = 0; for (let i = 0; i < 20 && !turns; i++) { const due = E.forecast(S, 2)[1].id; const ev = E.act(S, { type: 'end' }); blind += ev.filter((e) => e.t === 'blind' && e.u === v.id).length; assert.equal(S.active, due); if (S.active === v.id) turns++; else if (blind) assert(!E.canBlind(v)); } assert.equal(blind, 1); assert(turns && !v.hay && E.canBlind(v));
  [S, u] = scene('guanyu'); Object.assign(S.tiles[5][6], { k: 'y', fire: 2 }); E.act(S, { type: 'lift', x: 6, y: 5 }); assert(u.hot); S.acted = false; E.act(S, { type: 'throw', x: 7, y: 5 }); assert.equal(S.tiles[5][7].fire, 3);
});
test('張飛丟人：砸到人兩邊都痛，丟隊友不會害死他', () => {
  let [S] = scene(), v = put(S, 'bandit', 6, 5, 0), w = put(S, 'bandit', 5, 2, 1); E.act(S, { type: 'toss', v: v.id, x: 5, y: 2 }); assert(v.hp < v.max && w.hp < w.max); assert(v.x !== w.x || v.y !== w.y); assert.equal(E.dist(v, w), 1);
  [S] = scene(); v = put(S, 'liubei', 6, 5); w = put(S, 'bandit', 5, 2, 1); v.hp = 2; E.act(S, { type: 'toss', v: v.id, x: 5, y: 2 }); assert.equal(v.hp, 1); assert(!S.over);
  [S] = scene('guanyu'); v = put(S, 'bandit', 6, 5, 0); assert.throws(() => E.act(S, { type: 'toss', v: v.id, x: 5, y: 2 }));
});
test('扛著東西走得慢，倒下時東西落地', () => {
  const [S, u] = scene('guanyu'), far = (n) => Math.max(...E.reach(S, u).map((p) => p.cost)); const a = far(); u.carry = 't'; assert.equal(far(), a - 1);
  const v = put(S, 'dengmao', 5, 4); S.active = v.id; v.ki = 2; u.hp = 1; E.act(S, { type: 'skill', x: 5, y: 5 }); assert.equal(u.hp, 0); assert.equal(S.tiles[5][5].k, 't');
});
test('往前打的絕招打爛障礙，沒有敵人也能開路；樹不受影響', () => {
  let [S] = scene('guanyu'); S.tiles[4][4].k = 'F'; S.tiles[4][5].k = 'r'; S.tiles[4][6].k = 't'; const v = put(S, 'bandit', 6, 4); const ev = E.act(S, { type: 'skill', x: 5, y: 4 });
  assert.equal(ev.find((e) => e.t === 'smash').tiles.length, 2); assert.deepEqual([4, 5, 6].map((x) => S.tiles[4][x].k), ['F', 's', 't']); assert(v.hp < v.max); assert(S.tiles[4][4].worn);
  S.acted = false; S.active = by(S, 'guanyu').id; by(S, 'guanyu').ki = 2; E.act(S, { type: 'skill', x: 5, y: 4 }); assert.equal(S.tiles[4][4].k, 'd'); assert(!S.tiles[4][4].worn);
  [S] = scene('guanyu'); assert.throws(() => E.act(S, { type: 'skill', x: 5, y: 4 })); S.tiles[4][5].k = 'T'; E.act(S, { type: 'skill', x: 5, y: 4 }); assert.equal(S.tiles[4][5].k, 'T'); assert(!E.reach(S, S.units[S.active]).some((p) => p.x === 5 && p.y === 4));
  [S] = scene('zhangfei'); S.tiles[4][5].k = 'F'; put(S, 'bandit', 6, 5); E.act(S, { type: 'skill', x: 5, y: 5 }); assert.equal(S.tiles[4][5].k, 'F');
});
test('罵中痛處：抓狂、減防、準備中斷，下回合只衝向罵他的人；同一人只會中一次', () => {
  const [S, u] = scene('guanyu'), v = put(S, 'bandit', 8, 4), near = put(S, 'dengmao', 0, 9); near.ct = 0;
  const L = E.tauntLines(S, u, v); assert.equal(L.length, 3); assert.equal(L.filter((l) => l.ok).length, 1); assert.deepEqual(L, E.tauntLines(S, u, v)); assert(D.SORE.bandit.includes(L.find((l) => l.ok).text));
  const d0 = E.predict(S, u, v).dmg; S.charges.push({ unit: v.id, x: 0, y: 0, ct: 0, speed: 1 }); const ev = E.act(S, { type: 'taunt', x: 8, y: 4, pick: L.findIndex((l) => l.ok) });
  assert(ev.some((e) => e.t === 'mad' && e.broke)); assert.equal(S.charges.length, 0); assert(E.predict(S, u, v).dmg > d0); assert(!E.canTaunt(S, u, v)); assert.throws(() => E.act(S, { type: 'taunt', x: 8, y: 4, pick: 0 }));
  S.active = v.id; S.moved = S.acted = false; const plan = ai.plan(S); assert(plan.some((a) => a.type === 'attack' && a.x === u.x && a.y === u.y)); plan.forEach((a) => { if (!S.over) E.act(S, a); }); assert(!E.isMad(v));
});
test('罵錯：對方多一點氣，之後還能再罵；太遠罵不到', () => {
  const [S, u] = scene('guanyu'), v = put(S, 'bandit', 8, 4); v.ki = 0; E.act(S, { type: 'taunt', x: 8, y: 4, pick: E.tauntLines(S, u, v).findIndex((l) => !l.ok) }); assert.equal(v.ki, 1); assert(!E.isMad(v)); assert(E.canTaunt(S, u, v)); v.x = 10; v.y = 5; assert(!E.canTaunt(S, u, v));
});
test('骨牌：一個撞一個，自己人至少留一口氣，落水晚點輪到；預演與實際一致', () => {
  const [S, u] = scene('spear'), a = put(S, 'bandit', 6, 5), b = put(S, 'dengmao', 7, 5), c = put(S, 'liubei', 8, 5); [a, b].forEach((v) => { v.hp = v.max = 300; v.ct = 90; }); c.hp = 1; S.tiles[5][8].k = 'w'; S.tiles[5][9].k = 'w'; c.ct = 90; u.face = 0;
  const say = E.rehearse(S, { type: 'skill', x: 6, y: 5 }), before = JSON.stringify(S.units.map((v) => v.hp)); assert.equal(JSON.stringify(S.units.map((v) => v.hp)), before);
  const ev = E.act(S, { type: 'skill', x: 6, y: 5 }); assert.equal(Math.max(...ev.filter((e) => e.t === 'crash').map((e) => e.n)), 3); assert.equal(c.hp, 1); assert(c.x > 8); assert(c.ct < 90); assert(ev.some((e) => e.t === 'soak'));
  say.list.forEach((r) => assert.equal(r.hp, r.v.hp)); const on = E.alive(S).map((v) => v.x + ',' + v.y); assert.equal(new Set(on).size, on.length);
});
test('便當：走上去就吃掉回血、不能收回；丟給人就由他吃；小兵會丟下戰鬥去搶', () => {
  let [S, u] = scene('guanyu'); S.tiles.flat().forEach((t) => delete t.box); u.hp = 50; S.tiles[5][6].box = true; let ev = E.act(S, { type: 'move', x: 6, y: 5 }); assert.equal(u.hp, 75); assert(ev.some((e) => e.t === 'eat')); assert(!S.tiles[5][6].box); assert.throws(() => E.act(S, { type: 'undo' }));
  [S, u] = scene('guanyu'); S.tiles.flat().forEach((t) => delete t.box); S.tiles[5][6].box = true; E.act(S, { type: 'lift', x: 6, y: 5 }); assert.equal(u.carry, 'box'); assert(!S.acted);
  const b = put(S, 'bandit', 9, 6); assert.deepEqual(ai.lured(S, { x: 7, y: 7 }), [b]); assert(!S.tiles[7][7].box); E.act(S, { type: 'throw', x: 7, y: 7 }); assert(S.tiles[7][7].box); assert.equal(u.carry, '');
  S.active = b.id; S.moved = S.acted = false; b.hp = 10; const plan = ai.plan(S); assert(plan[0].crave); assert(!plan.some((a) => a.type === 'attack')); plan.forEach((a) => E.act(S, a)); assert.equal(b.hp, 35); assert(!S.tiles[7][7].box);
});
test('黃巾軍會搬石頭；手滑先砸自己主將且留一口氣；預演不會手滑', () => {
  const [S] = scene('guanyu'); S.tiles.flat().forEach((t) => delete t.box); const b = put(S, 'bandit', 9, 5), boss = by(S, 'chengyuanzhi'); boss.x = 10; boss.y = 5; b.carry = 'r'; S.active = b.id; S.moved = S.acted = false;
  const T = JSON.parse(JSON.stringify(S)); let own = 0, straight = 0; for (let i = 0; i < 60; i++) { const Q = JSON.parse(JSON.stringify(T)); Q.seed = i * 77; Q.units[boss.id].hp = 5; Q.units[boss.id].dented = true; const ev = E.act(Q, { type: 'throw', x: 7, y: 5 }); if (ev.some((e) => e.t === 'slip')) { own++; assert.equal(Q.units[boss.id].hp, 1); } else straight++; } assert(own > 5 && straight > 30);
  b.carry = ''; S.tiles[5][8].k = 'r'; by(S, 'guanyu').x = 5; assert(ai.plan(S).some((a) => a.type === 'lift' || a.type === 'attack' || a.type === 'move'));
});
test('玩法逐關開放：第一關沒有便當、不能丟人、不能罵，敵人不會搬；不給規則就全部開放', () => {
  const keep = Object.keys(D.LESSONS).filter((k) => !D.LESSONS[k].local).sort(); assert.deepEqual(D.rulesOf('xiapi').sort(), [...keep, 'flood'].sort()); assert(!D.rulesOf('changshe').includes('stack')); const boxes = (S) => S.tiles.flat().filter((t) => t.box).length;
  const S = E.create('daxingshan', 3, true, D.rulesOf('daxingshan')), z = by(S, 'zhangfei'), b = by(S, 'bandit'); assert.equal(boxes(S), 0); assert.equal(boxes(E.create('daxingshan', 3)), 2); assert.equal(boxes(E.create('qingzhou', 3, true, D.rulesOf('qingzhou'))), 2);
  b.x = z.x; b.y = z.y - 1; S.tiles[b.y][b.x].h = S.tiles[z.y][z.x].h; assert(!E.liftTiles(S, z).some((p) => p.x === b.x && p.y === b.y)); assert.equal(E.tauntTiles(S, z).length, 0); S.rules = undefined; assert(E.tauntTiles(S, z).length > 0);
  S.rules = D.rulesOf('daxingshan'); S.tiles[b.y][b.x + 1].k = 'r'; S.tiles[b.y][b.x + 1].h = S.tiles[b.y][b.x].h; assert.equal(E.liftTiles(S, b).length, 0); S.rules = D.rulesOf('qingzhou'); assert(E.liftTiles(S, b).length > 0);
});
// ---- 第一卷後五關 ----
function field(stage, k, others = []) { // 清空戰場，只留指定的人
  const S = E.create(stage, 5, false, D.rulesOf(stage)); S.tiles.flat().forEach((t) => { delete t.box; }); S.units.forEach((u) => { u.x = u.y = -5; u.hp = 0; }); const put = (key, x, y, n = 0) => { const u = by(S, key, n); Object.assign(u, { x, y, hp: u.max, ct: 0 }); return u; };
  const u = put(...k); u.ki = 2; const rest = others.map((o) => put(...o)); S.active = u.id; S.moved = S.acted = false; return [S, u, ...rest];
}
const flat = (S) => S.tiles.flat().forEach((t) => { t.h = 1; t.k = 'g'; });
test('答對必中，答錯照舊看命中率', () => {
  let miss = 0; for (let i = 0; i < 40; i++) for (const right of [true, false]) { const [S, , v] = field('hulao', ['liubei', 5, 5], [['soldier', 6, 5]]); flat(S); S.tiles[5][6].k = 't'; v.face = 2; S.seed = i * 991; const hit = E.act(S, { type: 'attack', x: 6, y: 5, right }).some((e) => e.t === 'hit'); if (right) assert(hit); else miss += !hit; } assert(miss > 0);
});
test('疊羅漢：打呂布不再減半、疊越高越痛；上面的人跟著走、不能單獨被打', () => {
  const [S, g, z, l, lv] = field('hulao', ['guanyu', 5, 5], [['zhangfei', 5, 6], ['liubei', 5, 7], ['lvbu', 6, 6]]); flat(S); const one = E.predict(S, z, lv).dmg; assert.equal(E.stackTiles(S, g).length, 1);
  E.act(S, { type: 'stack', x: 5, y: 6 }); assert(E.riding(g)); assert.equal(E.tower(z), 1); assert.deepEqual([g.x, g.y], [5, 6]); assert(!E.alive(S, 0).includes(g)); assert.equal(E.unitAt(S, 5, 6), z); const two = E.predict(S, z, lv).dmg; assert(two >= one * 2.5, `${one} ${two}`);
  S.active = l.id; S.moved = S.acted = false; E.act(S, { type: 'stack', x: 5, y: 6 }); assert.equal(E.tower(z), 2); assert(E.predict(S, z, lv).dmg > two);
  S.active = z.id; S.moved = S.acted = false; E.act(S, { type: 'move', x: 4, y: 6 }); assert.deepEqual([g.x, l.x], [4, 4]); E.act(S, { type: 'unstack' }); assert.equal(E.alive(S, 0).length, 3); assert.equal(new Set([g, z, l].map((u) => u.x + ',' + u.y)).size, 3); assert(!E.riding(g) && !E.tower(z));
});
test('疊羅漢被絕招掃到會垮，底下的人倒下時上面的人安全落地', () => {
  let [S, lv, z, g] = field('hulao', ['lvbu', 5, 5], [['zhangfei', 5, 6], ['guanyu', 5, 7]]); flat(S); S.active = g.id; E.act(S, { type: 'stack', x: 5, y: 6 }); S.active = lv.id; S.moved = S.acted = false; const ev = E.act(S, { type: 'skill', x: 5, y: 5 }); assert(ev.some((e) => e.t === 'topple')); assert(!E.riding(g));
  [S, lv, z, g] = field('hulao', ['lvbu', 5, 5], [['zhangfei', 5, 6], ['guanyu', 5, 7]]); flat(S); S.active = g.id; E.act(S, { type: 'stack', x: 5, y: 6 }); z.hp = 1; S.active = lv.id; S.moved = S.acted = false; E.act(S, { type: 'attack', x: 5, y: 6, right: true }); assert.equal(z.hp, 0); assert(!E.riding(g) && g.hp > 0 && g.x >= 0); assert(!S.over);
});
test('離間：董卓和呂布互打，被打的回敬一次就停；答錯只剩五成力', () => {
  for (const right of [true, false]) {
    const [S, d, dong, lv] = field('fengyi', ['diaochan', 5, 8], [['dongzhuo', 5, 5], ['lvbu', 6, 5]]); flat(S); d.hp = d.max = 999; E.act(S, { type: 'skill', x: 5, y: 5, right }); assert.equal(dong.mad, lv.id); assert.equal(!!dong.weak, !right);
    let turns = 0; const hp = [dong.hp, lv.hp]; while (!S.over && turns < 12) { turns++; if (E.active(S).side === 0) { E.act(S, { type: 'end' }); continue; } ai.plan(S).forEach((a) => { if (!S.over) E.act(S, a); }); if (!E.isMad(dong) && !E.isMad(lv)) break; }
    assert(lv.hp < hp[1] || dong.hp < hp[0]); assert(!E.isMad(dong) && !E.isMad(lv)); assert(d.hp > 0);
  }
});
test('騙路：說對了就往遠處跑兩回合，每人只上當一次；曹操走進城門就過關、倒下就失敗', () => {
  let [S, c, s] = field('puyang', ['caocao', 5, 9], [['soldier', 7, 9]]); const L = E.bluffLines(S, c, s); assert.equal(L.filter((l) => l.ok).length, 1); E.act(S, { type: 'bluff', x: 7, y: 9, pick: L.findIndex((l) => l.ok) }); assert.equal(s.lost, 2); assert.equal(E.bluffTiles(S, c).length, 0);
  S.active = s.id; S.moved = S.acted = false; const d = E.dist(s, c), p = ai.plan(S); assert(!p.some((a) => a.type === 'attack')); p.forEach((a) => E.act(S, a)); assert(E.dist(s, c) > d); assert.equal(s.lost, 1);
  [S, c] = field('puyang', ['caocao', 10, 1], [['lvbu', 2, 1]]); E.act(S, { type: 'move', x: 10, y: 0 }); assert(S.over); assert.equal(S.winner, 0);
  [S, c, s] = field('puyang', ['lvbu', 5, 9], [['caocao', 6, 9], ['dianwei', 1, 9]]); c = by(S, 'caocao'); c.hp = 1; E.act(S, { type: 'attack', x: 6, y: 9, right: true }); assert(S.over); assert.equal(S.winner, 1);
});
test('轅門射戟：沒有人會受傷；清空路線才能射，答對必中；超過輪數就輸', () => {
  let [S, lv, j, g] = field('yuanmen', ['lvbu', 1, 5], [['jiling', 8, 5], ['guanyu', 8, 6]]); assert(!E.canShoot(S, lv)); assert.throws(() => E.act(S, { type: 'shoot' })); const bad = E.shotLine(S).bad.length; assert(bad >= 2);
  S.active = g.id; E.act(S, { type: 'attack', x: 8, y: 5 }); assert.equal(j.hp, j.max); assert.equal(j.y, 4); assert.equal(E.shotLine(S).bad.length, bad - 1); S.tiles[5].forEach((t) => { if (E.terr(t).block && t.k !== 'h') t.k = 'd'; if (t.k === 't') t.k = 'd'; });
  S.active = lv.id; S.moved = S.acted = false; assert(E.canShoot(S, lv)); E.act(S, { type: 'shoot', right: true }); assert(S.over && S.winner === 0);
  S = E.create('yuanmen', 3, false, D.rulesOf('yuanmen')); let n = 0; while (!S.over && n++ < 500) E.act(S, { type: 'end' }); assert.equal(S.winner, 1); assert.equal(S.round, S.limit + 1);
});
test('開閘放水：低處變溪水、一人跳槽、呂布變弱；同一座閘門只能開一次', () => {
  const [S, c, lv, s, x] = field('xiapi', ['caocao', 5, 9], [['lvbu', 5, 1], ['soldier', 2, 5], ['xbow', 4, 3]]); const p = E.predict(S, lv, c).dmg, g = E.gateTiles(S, c)[0]; assert(g); E.act(S, { type: 'gate', ...g }); assert.equal(S.flood, 1); assert(S.tiles.flat().every((t) => t.h > 0 || t.k === 'w' || E.terr(t).block));
  assert.equal([s, x].filter((u) => u.side === 0).length, 1); assert(E.predict(S, lv, c).dmg < p); assert.equal(E.gateTiles(S, c).length, 0);
});
// ---- 第二卷 ----
const turn = (S, u) => { S.active = u.id; S.moved = S.acted = false; };
test('煮酒：湊近試探加疑心、裝傻降疑心；打雷時站酒桌降、沒站就升；滿格就輸，撐過輪數就贏', () => {
  const [S, l, c] = field('zhujiu', ['liubei', 5, 6], [['caocao', 5, 5]]); turn(S, c); E.act(S, { type: 'probe' }); assert.equal(S.meter, 2); turn(S, l); E.act(S, { type: 'cower' }); assert.equal(S.meter, 0); assert(!E.canCower(S, l));
  S.meter = S.full - 1; turn(S, c); E.act(S, { type: 'probe' }); assert(S.over && S.winner === 1);
  for (const safe of [true, false]) { const T = E.create('zhujiu', 3, true, D.rulesOf('zhujiu')), h = by(T, 'liubei'), z = T.tiles.flatMap((r, y) => r.map((t, x) => ({ t, x, y }))).find((o) => o.t.k === 'Z'); if (safe) { h.x = z.x; h.y = z.y; } T.meter = 4; let ev = []; while (T.round < 3) ev = E.act(T, { type: 'end' }); assert(ev.some((e) => e.t === 'thunder')); assert.equal(T.meter, safe ? 2 : 7); }
  const T = E.create('zhujiu', 3, true, D.rulesOf('zhujiu')); let n = 0; while (!T.over && n++ < 400) { T.meter = 0; E.act(T, { type: 'end' }); } assert.equal(T.winner, 0);
});
test('過五關：打飛守將才開門，關口不會被石頭堵住；嫂嫂進城門過關、倒下就輸', () => {
  let S = E.create('guoguan', 3, true, D.rulesOf('guoguan')), g = by(S, 'guanyu'), w = S.units.find((u) => u.name === '孔秀'); assert.equal(E.tile(S, 6, 8).k, 'K'); g.x = w.x - 1; g.y = w.y; w.hp = 1; turn(S, g); E.act(S, { type: 'attack', x: w.x, y: w.y, right: true }); assert.equal(w.hp, 0); assert(!E.terr(E.tile(S, 6, 8)).block); assert(E.terr(E.tile(S, 6, 7)).keep);
  const s = by(S, 'sao'); s.x = 8; s.y = 1; turn(S, s); E.act(S, { type: 'move', x: 8, y: 0 }); assert(S.over && S.winner === 0);
  S = E.create('guoguan', 3, true, D.rulesOf('guoguan')); const h = by(S, 'sao'), x = by(S, 'soldier'); h.hp = 1; x.x = h.x; x.y = h.y - 1; by(S, 'guanyu').x = 0; turn(S, x); E.act(S, { type: 'attack', x: h.x, y: h.y, right: true }); assert(S.over && S.winner === 1);
});
test('古城會：張飛打不傷、只追關羽；解釋成功停兩回合，可以重複解釋；打飛蔡陽就贏，鼓聲停就輸', () => {
  let S = E.create('gucheng', 3, true, D.rulesOf('gucheng')); const g = by(S, 'guanyu'), z = by(S, 'zhangfei'), c = by(S, 'caiyang'); z.x = g.x; z.y = g.y - 1; turn(S, g); const L = E.bluffLines(S, g, z); assert.equal(L.length, 3); E.act(S, { type: 'bluff', x: z.x, y: z.y, pick: L.findIndex((l) => l.ok) }); assert.equal(z.lost, 2);
  turn(S, z); assert(!ai.plan(S).some((a) => a.type === 'attack')); turn(S, g); E.act(S, { type: 'attack', x: z.x, y: z.y, right: true }); assert.equal(z.hp, z.max);
  c.x = g.x + 1; c.y = g.y; c.hp = 1; turn(S, g); E.act(S, { type: 'attack', x: c.x, y: c.y, right: true }); assert(S.over && S.winner === 0);
  S = E.create('gucheng', 3, false, D.rulesOf('gucheng')); let n = 0; while (!S.over && n++ < 400) E.act(S, { type: 'end' }); assert.equal(S.winner, 1);
});
test('烏巢：變裝時敵人不打，盤問兩次或出手就露餡，丟便當不會；燒光糧倉就贏', () => {
  const S = E.create('wuchao', 3, true, D.rulesOf('wuchao')), c = by(S, 'caocao'), s = by(S, 'soldier'); assert(c.guise); s.x = c.x; s.y = c.y - 1; const o = E.unitAt(S, s.x, s.y); if (o && o !== s) { o.x = 0; o.y = 7; }
  turn(S, s); assert(!ai.plan(S).some((a) => a.type === 'attack')); E.act(S, { type: 'ask', x: c.x, y: c.y }); assert(c.guise); turn(S, s); E.act(S, { type: 'ask', x: c.x, y: c.y }); assert(!c.guise);
  const l = by(S, 'zhangliao'); l.carry = 'box'; turn(S, l); const p = E.throwTiles(S, l).find((q) => !E.unitAt(S, q.x, q.y)); E.act(S, { type: 'throw', ...p }); assert(l.guise);
  const L = S.tiles.flatMap((r, y) => r.flatMap((t, x) => (t.k === 'L' ? [{ x, y }] : []))); assert(L.length >= 3); const free = (q) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => ({ x: q.x + x, y: q.y + y })).find((n) => E.tile(S, n.x, n.y) && !E.terr(E.tile(S, n.x, n.y)).block && !E.unitAt(S, n.x, n.y));
  L.forEach((q, i) => { Object.assign(l, free(q)); turn(S, l); E.act(S, { type: 'torch', ...q, right: true }); assert.equal(S.over, i === L.length - 1); }); assert.equal(S.winner, 0);
});
test('檀溪：求馬說對加一、說錯加半；滿三格站上草墊才能跳；劉備倒下就輸', () => {
  const [S, l] = field('tanxi', ['dilu', 5, 3], [['caimao', 9, 9]]); assert(!E.canLeap(S, l)); const say = (ok) => { turn(S, l); const L = E.bluffLines(S, l, l); E.act(S, { type: 'beg', pick: L.findIndex((x) => x.ok === ok) }); };
  say(true); assert.equal(S.spur, 1); say(false); assert.equal(S.spur, 1.5); say(true); say(true); assert.equal(S.spur, 3); assert(!E.canBeg(S, l)); turn(S, l); assert(E.canLeap(S, l)); E.act(S, { type: 'leap' }); assert(S.over && S.winner === 0); assert.deepEqual([l.x, l.y], [5, 0]);
  const T = E.create('tanxi', 3, true, D.rulesOf('tanxi')), d = by(T, 'dilu'), m = by(T, 'soldier'); d.hp = 1; m.x = d.x; m.y = d.y - 1; turn(T, m); E.act(T, { type: 'attack', x: d.x, y: d.y, right: true }); assert(T.over && T.winner === 1);
});
test('茅廬：張飛到屋旁很吵、大鵝見人就叫，張飛會被便當引開', () => {
  const [S, l, z, g] = field('maolu', ['liubei', 5, 6], [['zhangfei', 6, 2], ['goose', 5, 5]]); turn(S, z); E.act(S, { type: 'probe' }); assert.equal(S.meter, 2); turn(S, g); E.act(S, { type: 'probe' }); assert.equal(S.meter, 3); z.away = 0; turn(S, z); E.tile(S, 7, 4).box = true; const p = ai.plan(S); assert(p.some((a) => a.type === 'move' && a.x === 7 && a.y === 4)); assert(l.hp === l.max);
});
test('博望坡：詐敗讓三格內的人抓狂追來，自己還能再走；火燒敵人加倍', () => {
  const [S, z, a, b, k] = field('bowang', ['zhangfei', 5, 5], [['soldier', 5, 3], ['xbow', 5, 0], ['guanyu', 6, 6], ['xiahou', 0, 0]]); E.act(S, { type: 'move', x: 5, y: 6 }); assert(E.canFeint(S, z)); E.act(S, { type: 'feint', right: true }); assert.equal(a.mad, z.id); assert(!E.isMad(b)); assert(!S.moved && S.acted); E.act(S, { type: 'move', x: 5, y: 7 });
  const hurt = (u) => { Object.assign(u, { x: 5, y: 4, hp: u.max }); S.tiles[4][5] = { h: 2, k: 'y', fire: 3 }; [a, k].filter((o) => o !== u).forEach((o) => { o.x = 1; o.y = 0; }); const h = u.hp; turn(S, u); u.ct = 100; E.act(S, { type: 'end' }); let n = 0; while (S.active !== u.id && n++ < 30) E.act(S, { type: 'end' }); return h - u.hp; };
  const foe = hurt(a), own = hurt(k); assert(foe > own, `${foe} ${own}`);
});
test('長坂坡：打呼讓兩格內的敵人少一回合，要等兩回合才能再用；援軍會到；弩兵不射趙雲', () => {
  const [S, z, a, b] = field('changban', ['zhaoyun', 5, 8], [['soldier', 5, 9], ['xbow', 7, 8]]); turn(S, b); assert(!ai.plan(S).some((o) => o.type === 'attack')); turn(S, z); assert(E.canNap(S, z)); E.act(S, { type: 'nap', right: true }); assert(a.doze && b.doze); a.ct = b.ct = 99; const ev = E.act(S, { type: 'end' }); assert(ev.some((e) => e.t === 'doze')); turn(S, z); assert(!E.canNap(S, z));
  const T = E.create('changban', 3, false, D.rulesOf('changban')), n = T.units.length; let i = 0; while (!T.over && T.round < 4 && i++ < 200) E.act(T, { type: 'end' }); assert(T.units.length > n); const e = by(T, 'zhaoyun'); e.x = 9; e.y = 1; by(T, 'zhangfei').x = 0; turn(T, e); E.act(T, { type: 'move', x: 9, y: 0 }); assert.equal(T.winner, 0);
});
// ---- 第三卷 ----
const open3 = (id, easy = false) => { const S = E.create(id, 3, easy, D.rulesOf(id)); S.units.forEach((u) => { if (u.mode !== 'kin' && !u.leader) u.hp && (u.home = [u.x, u.y]); }); return S; };
const seat = (S, u, x, y) => { const o = E.unitAt(S, x, y); if (o && o !== u) { const p = S.tiles.flatMap((r, b) => r.map((t, a) => ({ x: a, y: b, t }))).reverse().find((q) => !E.shut(o, q.t) && !E.unitAt(S, q.x, q.y)); o.x = p.x; o.y = p.y; } u.x = x; u.y = y; };
test('當陽橋：大吼嚇退三格內的人，人越多加越多，吼完要休息；集滿就贏，張飛倒下就輸', () => {
  const S = open3('dangyang'), z = by(S, 'zhangfei'), a = by(S, 'soldier'), b = by(S, 'xiahoujie'); seat(S, a, 5, 3); seat(S, b, 5, 2); by(S, 'xbow').x = 11; by(S, 'soldier', 1).x = 11; by(S, 'soldier', 2).x = 0; turn(S, z); E.act(S, { type: 'roar', right: true }); assert.equal(S.cheer, 3); assert(z.hoarse && !E.canRoar(S, z));
  const n = S.cheer; z.hoarse = 0; seat(S, a, 5, 3); S.cheer = S.top - 1; turn(S, z); E.act(S, { type: 'roar' }); assert(S.over && S.winner === 0 && n > 0);
  const T = open3('dangyang'), y = by(T, 'zhangfei'), c = by(T, 'soldier'); y.hp = 1; seat(T, c, 5, 3); turn(T, c); E.act(T, { type: 'attack', x: 5, y: 4, right: true }); assert(T.over && T.winner === 1);
});
test('舌戰群儒：頂對扣對方面子、頂錯自己丟臉；有人語塞，旁邊的人跟著心虛；不能動手', () => {
  const S = open3('shezhan'), k = by(S, 'kongming'), a = by(S, 'scholar'), b = by(S, 'scholar', 1); seat(S, a, 5, 6); seat(S, b, 6, 6); S.units.filter((u) => u.side && u !== a && u !== b).forEach((u, i) => { seat(S, u, 0, 1 + i); }); const say = (ok) => { turn(S, k); E.act(S, { type: 'debate', x: a.x, y: a.y, pick: E.debateLines(S, k, a).findIndex((l) => l.ok === ok) }); };
  assert.equal(E.debateLines(S, k, a).length, 3); const q = E.topicOf(a).q; say(false); assert(k.hp < k.max && a.hp === a.max); assert.notEqual(E.topicOf(a).q, q); say(true); assert(a.hp < a.max); a.hp = 1; const h = b.hp; say(true); assert.equal(a.hp, 0); assert.equal(h - b.hp, 15);
  seat(S, b, 5, 7); const f = b.hp; turn(S, k); E.act(S, { type: 'attack', x: 5, y: 7, right: true }); assert.equal(b.hp, f); turn(S, b); E.act(S, { type: 'debate', x: k.x, y: k.y }); assert(k.hp < k.max); S.units.filter((u) => u.side && u !== b).forEach((u) => { u.hp = 0; }); b.hp = 1; turn(S, k); seat(S, b, 5, 6); E.act(S, { type: 'debate', x: 5, y: 6, pick: E.debateLines(S, k, b).findIndex((l) => l.ok) }); assert.equal(S.winner, 0);
});
test('舌戰題目：每題一句有道理、兩句亂講，沒有重複', () => Object.values(D.DEBATE).flat().forEach((t) => { assert(t.q && t.good && t.bad.length === 2); assert.equal(new Set([t.good, ...t.bad]).size, 3); }));
test('草船借箭：每邊先收三捆才會痛，掉頭換邊；擂鼓讓岸上早點輪到；船不能上岸、人不能下水；霧散就輸', () => {
  const S = open3('caochuan'), k = by(S, 'kmboat'), x = by(S, 'xbow'); seat(S, k, 5, 5); seat(S, x, 5, 3); const shot = () => { turn(S, x); x.ki = 0; E.act(S, { type: 'attack', x: k.x, y: k.y, right: true }); };
  shot(); shot(); shot(); assert.equal(k.hp, k.max); assert.equal(S.cheer, 3); shot(); assert(k.hp < k.max); assert.equal(S.cheer, 3); turn(S, k); E.act(S, { type: 'turn' }); const h = k.hp; shot(); assert.equal(k.hp, h); assert.equal(S.cheer, 4);
  x.ct = 0; turn(S, k); E.act(S, { type: 'drum' }); assert.equal(x.ct, 45); turn(S, k); assert(E.reach(S, k).every((p) => E.terr(E.tile(S, p.x, p.y)).sea)); assert(E.reach(S, x).every((p) => !E.terr(E.tile(S, p.x, p.y)).sea)); assert.equal(E.attackTiles(S, k).length, 0);
  S.cheer = S.top - 1; shot(); assert(S.over && S.winner === 0); const T = open3('caochuan'); let n = 0; while (!T.over && n++ < 400) E.act(T, { type: 'end' }); assert.equal(T.winner, 1);
});
test('借東風：只有孔明在祭壇上能作法，受傷減半；東風來了才能放火船，一把燒光就贏', () => {
  const S = open3('dongfeng'), k = by(S, 'kongming'), h = by(S, 'huanggai'), w = by(S, 'wujiang'); assert.equal(E.tile(S, k.x, k.y).k, 'A'); seat(S, h, 7, 5); turn(S, h); assert(!E.canLaunch(S, h)); assert(!E.canPray(S, h)); assert.throws(() => E.act(S, { type: 'launch' }));
  seat(S, w, 3, 4); turn(S, w); const d = E.predict(S, w, k).dmg; E.act(S, { type: 'attack', x: 2, y: 4, right: true }); assert(Math.abs(k.max - k.hp - d / 2) <= 1); for (let i = 0; i < S.top; i++) { turn(S, k); E.act(S, { type: 'pray', right: true }); } assert.equal(S.wind, 0); assert(!E.canPray(S, k)); turn(S, h); E.act(S, { type: 'launch', right: true }); assert(S.over && S.winner === 0); assert(!S.tiles.flat().some((t) => t.k === 'Q'));
});
test('華容道：關羽打不動；討人情集滿就讓路開門；曹操大笑會笑出伏兵', () => {
  const S = open3('huarong'), c = by(S, 'caocao'), g = by(S, 'guanyu'); seat(S, c, 5, 5); turn(S, c); assert.equal(E.talkTo(S, c), g); seat(S, c, 5, 4); turn(S, c); E.act(S, { type: 'attack', x: 5, y: 3, right: true }); assert.equal(g.hp, g.max); let n = 0;
  while (S.cheer < S.top && n++ < 9) { turn(S, c); E.act(S, { type: 'talk', pick: E.bluffLines(S, c, g).findIndex((l) => l.ok) }); } assert.equal(n, Math.ceil(S.top / 2)); assert(!S.tiles.flat().some((t) => t.k === 'K')); assert(g.x !== 5 || g.y !== 3); assert.equal(E.talkTo(S, c), null); seat(S, c, 5, 1); turn(S, c); E.act(S, { type: 'move', x: 5, y: 0 }); assert.equal(S.winner, 0);
  const T = open3('huarong'); let ev = [], i = 0; while (T.round < 3 && i++ < 99) ev = E.act(T, { type: 'end' }); assert(ev.some((e) => e.t === 'chuckle')); assert(T.units.some((u) => u.side && u.name === '趙雲'));
});
test('戰長沙：讓招加風度、背後偷襲扣風度；黃忠也會行禮；一半時魏延跳槽；誰先滿誰贏', () => {
  const S = open3('changsha'), g = by(S, 'guanyu'), h = by(S, 'huangzhong'), s = by(S, 'soldier'); seat(S, g, 5, 6); turn(S, g); E.act(S, { type: 'talk', pick: E.bluffLines(S, g, h).findIndex((l) => l.ok) }); assert.equal(S.cheer, 2); seat(S, s, 6, 6); s.face = 0; turn(S, g); E.act(S, { type: 'attack', x: 6, y: 6, right: true }); assert.equal(S.cheer, 1);
  s.face = 2; s.hp = 1; turn(S, g); E.act(S, { type: 'attack', x: 6, y: 6, right: true }); assert.equal(S.cheer, 2); turn(S, h); E.act(S, { type: 'bow' }); assert.equal(S.meter, 1); S.cheer = Math.ceil(S.top / 2) - 1; turn(S, g); E.act(S, { type: 'talk', pick: 0 }); assert.equal(by(S, 'weiyan').side, 0); S.meter = S.full - 1; turn(S, h); E.act(S, { type: 'bow' }); assert(S.over && S.winner === 1);
});
test('甘露寺：離兩三格才能說好話；侍女被推到國太面前就被趕走；嚇劉備會加緊張', () => {
  const S = open3('ganlu'), l = by(S, 'liubei'), z = by(S, 'zhaoyun'), t = by(S, 'guotai'), m = by(S, 'maid'); assert.equal(E.talkTo(S, l), t); seat(S, l, 5, 5); assert.equal(E.talkTo(S, l), null); seat(S, l, 5, 7); seat(S, m, 5, 8); turn(S, m); E.act(S, { type: 'probe' }); assert.equal(S.meter, 2); turn(S, l); E.act(S, { type: 'cower' }); assert.equal(S.meter, 0);
  seat(S, m, 8, 4); seat(S, z, 9, 4); turn(S, z); const n = S.cheer; E.act(S, { type: 'attack', x: 8, y: 4, right: true }); assert.equal(m.hp, 0); assert.equal(S.cheer, n + 1); S.cheer = S.top - 1; turn(S, l); E.act(S, { type: 'talk', pick: 0 }); assert.equal(S.winner, 0);
});
test('潼關：丟紅袍後敵人改追隊友，兩輪後又認出來；曹操動手就露餡；渡船晚點才到', () => {
  const S = open3('tongguan'), c = by(S, 'caocao'), x = by(S, 'xuchu'), m = by(S, 'machao'); assert.notEqual(E.tile(S, 9, 1).k, 'N'); seat(S, x, c.x + 1, c.y); seat(S, m, c.x, c.y + 1); turn(S, c); E.act(S, { type: 'shed', right: true }); assert(c.hid && x.robe && !E.canShed(S, c)); assert.deepEqual(ai.foesOf(S, m), [x]); turn(S, m); assert.throws(() => E.act(S, { type: 'attack', x: c.x, y: c.y }));
  const r = S.round; let ev = [], n = 0; x.hp = x.max = c.hp = c.max = 9999; while (S.round < r + 2 && n++ < 99) ev = E.act(S, { type: 'end' }); assert(ev.some((e) => e.t === 'spot')); assert(!c.hid && !x.robe && E.canShed(S, c)); turn(S, c); E.act(S, { type: 'shed', right: true }); seat(S, m, c.x, c.y + 1); turn(S, c); E.act(S, { type: 'attack', x: m.x, y: m.y, right: true }); assert(!c.hid);
  n = 0; while (!S.over && E.tile(S, 9, 1).k !== 'N' && n++ < 200) E.act(S, { type: 'end' }); seat(S, c, 9, 2); turn(S, c); E.act(S, { type: 'move', x: 9, y: 1 }); assert.equal(S.winner, 0);
});
// ---------- 第四卷 ----------
const ready4 = (id, k, right) => { const S = open3(id), u = by(S, k); turn(S, u); return [S, u]; };
const spotOf = (S, k) => S.tiles.flatMap((r, y) => r.map((t, x) => ({ x, y, k: t.k }))).filter((t) => t.k === k);
const beside = (S, u, p) => { const q = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => ({ x: p.x + a, y: p.y + b })).find((o) => E.tile(S, o.x, o.y) && !E.shut(u, E.tile(S, o.x, o.y)) && !E.unitAt(S, o.x, o.y)); u.x = q.x; u.y = q.y; };
test('巴郡：嚴顏在城裡打不痛，看到稻草張飛就衝出來', () => {
  const [S, u] = ready4('bajun', 'zhangfei'), v = by(S, 'yanyan'); const out = { ...v, y: 5 }; assert(E.veil(S, u, v) < 0.5 && E.veil(S, u, out) === 1);
  seat(S, u, 5, 6); const d = E.decoyTiles(S, u).sort((a, b) => a.y - b.y)[0]; E.act(S, { type: 'decoy', ...d }); const t = by(S, 'dummy'); assert(t && !E.decoyTiles(S, by(S, 'zhangfei')).length); assert(!E.forecast(S, 30).some((o) => o.id === t.id));
  S.units.forEach((o) => { if (o !== u && o !== v && o !== t) o.hp = 0; }); turn(S, v); const p = ai.plan(S).find((a) => a.type === 'move'); assert(p && p.y > v.y);
});
test('葭萌關：暗處減傷，點火變亮，西涼兵能吹熄，馬超不會被打倒', () => {
  const [S, u] = ready4('jiameng', 'zhangfei'), v = by(S, 'machao'), o = spotOf(S, 'o')[0]; beside(S, u, o); assert(!E.litAt(S, u)); E.act(S, { type: 'light', x: o.x, y: o.y }); assert(E.litAt(S, u));
  const x = by(S, 'xiliang'); S.units.forEach((q) => { if (q !== u && q !== v && q !== x) q.hp = 0; }); v.x = v.y = 0; beside(S, x, o); turn(S, x); E.act(S, { type: 'snuff', x: o.x, y: o.y }); assert(!E.litAt(S, u));
  E.tile(S, o.x, o.y).k = 'k'; v.x = u.x; v.y = u.y; beside(S, v, u); v.hp = 2; u.ki = 0; turn(S, u); const c = S.cheer; E.act(S, { type: 'attack', x: v.x, y: v.y }); assert.equal(v.hp, 1); assert.equal(S.cheer, c + (E.litAt(S, v) ? 2 : 0)); assert(!S.over);
});
test('單刀赴會：要牽著魯肅上船，手會滑開，答錯更快滑', () => {
  for (const right of [true, false]) { const [S, u] = ready4('dandao', 'guanyu'), v = by(S, 'lusu'), n = spotOf(S, 'n')[0]; seat(S, u, u.x, u.y); v.x = u.x; v.y = u.y; beside(S, v, u); E.act(S, { type: 'grip', right }); assert.deepEqual([v.x, v.y, u.hold], [u.x, u.y, v.id]);
    let k = 0; while (u.hold != null && k < 6) { E.act(S, { type: 'end', face: 0 }); k++; turn(S, u); } assert.equal(k, right ? 3 : 2); assert.notDeepEqual([v.x, v.y], [u.x, u.y]);
    seat(S, u, n.x, n.y); turn(S, u); E.act(S, { type: 'end', face: 0 }); assert(!S.over); }
  const [S, u] = ready4('dandao', 'guanyu'), v = by(S, 'lusu'), n = spotOf(S, 'n')[0]; v.x = u.x; v.y = u.y; beside(S, v, u); E.act(S, { type: 'grip' }); u.x = n.x; u.y = n.y; turn(S, u); E.act(S, { type: 'end', face: 0 }); assert.equal(S.winner, 0);
});
test('逍遙津：嚇哭的人少一回合又讓路，孫權過橋就輸', () => {
  const [S, u] = ready4('xiaoyao', 'zhangliao'), v = by(S, 'wubing'); v.x = u.x; v.y = u.y; beside(S, v, u); E.act(S, { type: 'wail' }); assert(v.cry && v.doze && !E.canWail(S, u)); assert(!by(S, 'sunquan').cry);
  const q = by(S, 'sunquan'), z = spotOf(S, 'z')[0]; q.x = z.x; q.y = z.y; turn(S, u); E.act(S, { type: 'end', face: 0 }); assert.equal(S.winner, 1);
});
test('定軍山：白旗讓敵人睡著，紅旗讓黃忠馬上行動', () => {
  const [S, u] = ready4('dingjun', 'fazheng'), v = by(S, 'xiahouyuan'), h = S.units.find((o) => o.leader), low = E.veil(S, h, v), top = S.tiles.flatMap((r, y) => r.map((t, x) => ({ x, y, h: t.h, t }))).find((t) => t.h >= E.HIGH && !E.shut(u, t.t));
  seat(S, u, top.x, top.y); S.cheer = S.top - 1; E.act(S, { type: 'flag' }); assert(E.alive(S, 1).every((o) => o.doze)); assert(E.veil(S, h, v) > low); turn(S, u); E.act(S, { type: 'flag' }); assert(h.fury); E.act(S, { type: 'end', face: 0 }); assert.equal(S.active, h.id);
});
test('水淹七軍：沙包加水位，滿了低處變水、我方坐木筏；龐德棺材只用一次', () => {
  const [S, u] = ready4('shuiyan', 'guanyu'), w = spotOf(S, 'u')[0]; beside(S, u, w); S.cheer = 0; E.act(S, { type: 'dam', x: w.x, y: w.y, right: false }); assert.equal(S.cheer, 1);
  S.cheer = S.top - 1; turn(S, u); E.act(S, { type: 'dam', x: w.x, y: w.y }); assert(S.raft); assert(spotOf(S, 'w').length > 10); assert(E.alive(S).every((o) => o.hp > 0));
  const v = by(S, 'pangde'); S.units.forEach((o) => { if (o !== u && o !== v) o.hp = 0; }); for (const last of [false, true]) { v.x = u.x; v.y = u.y; beside(S, v, u); v.hp = 1; turn(S, u); E.act(S, { type: 'attack', x: v.x, y: v.y }); assert.equal(v.hp > 0, !last); } assert.equal(S.winner, 0);
});
test('麥城：斷後拉住追兵，走到山路口就平安，這關不能罵人', () => {
  const [S, u] = ready4('maicheng', 'guanold'), v = E.alive(S, 1)[0], z = spotOf(S, 'z')[0]; assert(!E.canTaunt(S, u, v)); v.x = u.x; v.y = u.y; beside(S, v, u); E.act(S, { type: 'cover' }); assert.equal(v.mad, u.id); assert(u.brace);
  const l = E.alive(S, 0).filter((o) => o !== u); l.forEach((o) => { if (S.over) return; seat(S, o, z.x, z.y); turn(S, o); E.act(S, { type: 'end', face: 0 }); assert(o.safe); }); assert.equal(S.winner, 0);
});
test('火燒連營：潑過水的地方不再燒', () => {
  const [S, u] = ready4('yiling', 'liuold'), w = spotOf(S, 'v')[0]; beside(S, u, w); const f = S.tiles.flatMap((r, y) => r.map((t, x) => ({ t, x, y }))).filter((o) => E.dist(o, u) <= 3 && E.terr(o.t).burn)[0]; f.t.fire = 3; E.act(S, { type: 'splash' }); assert.equal(f.t.fire, 0); assert(f.t.damp);
});
// ---------- 第五卷 ----------
test('八陣圖：石頭每輪換位，指過路的不再升起', () => {
  const [S, u] = ready4('bazhen', 'huangcy'), a = spotOf(S, '1').length; const near = spotOf(S, '1').concat(spotOf(S, '2')).filter((p) => E.dist(p, u) <= E.GUIDE); if (!near.length) { const p = spotOf(S, '1')[0]; beside(S, u, p); }
  E.act(S, { type: 'guide' }); const calm = S.tiles.flatMap((r, y) => r.map((t, x) => ({ t, x, y }))).filter((o) => o.t.calm); assert(calm.length && calm.every((o) => o.t.k === '2')); assert(!E.canGuide(S, u));
  const r = S.round; let ev = []; for (let i = 0; i < 60 && S.round === r; i++) ev = E.act(S, { type: 'end', face: 0 }); assert(ev.some((e) => e.t === 'maze')); assert(calm.every((o) => o.t.k === '2')); assert(a > 0); E.alive(S).forEach((o) => assert(!E.terr(E.tile(S, o.x, o.y)).block));
});
test('初擒孟獲：敵人踩坑卡住一回合，坑裡的孟獲特別怕痛，自己人不會掉', () => {
  const [S, u] = ready4('chuqin', 'weiyan'), v = by(S, 'menghuo'); S.units.forEach((o) => { if (o !== u && o !== v) o.hp = 0; }); seat(S, u, 5, 6); seat(S, v, 5, 2); const before = E.predict(S, u, v).dmg;
  E.act(S, { type: 'pit', x: 5, y: 5 }); assert.equal(E.tile(S, 5, 5).k, '4'); turn(S, v); const ev = E.act(S, { type: 'move', x: 5, y: 5 }); assert(ev.some((e) => e.t === 'fall') && v.trap && v.doze && v.hp < v.max); assert.notEqual(E.tile(S, 5, 5).k, '4'); assert(E.predict(S, u, v).dmg > before); assert.deepEqual(E.act(S, { type: 'attack', x: 5, y: 6 }), []);
  const [T, w] = ready4('chuqin', 'weiyan'); seat(T, w, 5, 6); E.act(T, { type: 'pit', x: 5, y: 5 }); assert(!E.act(T, { type: 'move', x: 5, y: 5 }).some((e) => e.t === 'fall'));
});
test('七擒孟獲：打倒只會被綁，鬆綁三次才服氣', () => {
  const [S, u] = ready4('qiqin', 'weiyan'), v = by(S, 'menghuo'); S.units.forEach((o) => { if (o !== u && o !== v) o.hp = 0; });
  for (let i = 0; i < 3; i++) { v.x = u.x; v.y = u.y; beside(S, v, u); v.hp = 1; turn(S, u); assert(E.act(S, { type: 'attack', x: v.x, y: v.y }).some((e) => e.t === 'tied')); assert(v.tied && v.hp > 0 && !S.over); turn(S, u); E.act(S, { type: 'untie', x: v.x, y: v.y }); assert.equal(S.cheer, i + 1); } assert.equal(S.winner, 0);
});
test('鳳鳴關：叫陣把人叫到面前還能接著打，打飛就再動一次', () => {
  const [S, u] = ready4('fengming', 'zhaoold'), v = by(S, 'hanson'), h = by(S, 'hande'); const d = E.predict(S, u, h).dmg; v.x = u.x; v.y = u.y - 4; E.act(S, { type: 'dare', x: v.x, y: v.y }); assert.equal(E.dist(u, v), 1); assert(E.isMad(v) && !S.acted && !E.dareTiles(S, u).length);
  v.hp = 1; E.act(S, { type: 'attack', x: v.x, y: v.y }); const ev = E.act(S, { type: 'end', face: 0 }); assert(ev.some((e) => e.t === 'again')); assert.equal(S.active, u.id); S.units.forEach((o) => { if (o.k === 'hanson') o.hp = 0; }); assert(E.predict(S, u, h).dmg > d);
});
test('空城計：彈琴加起疑、掃地趕人、慌張滿了就輸', () => {
  const [S, u] = ready4('kongcheng', 'kongming'); assert(E.canQin(S, u)); E.act(S, { type: 'qin', right: false }); assert.equal(S.cheer, 1); turn(S, u); E.act(S, { type: 'qin' }); assert.equal(S.cheer, 3); u.x--; assert(!E.canQin(S, u)); u.x++;
  const w = by(S, 'sweeper'), v = by(S, 'soldier'); v.x = w.x; v.y = w.y; beside(S, v, w); turn(S, w); E.act(S, { type: 'sweep' }); assert(v.away && E.dist(v, w) >= 1); S.cheer = S.top - 2; turn(S, u); E.act(S, { type: 'qin' }); assert.equal(S.winner, 0);
  const [T] = ready4('kongcheng', 'kongming'), s = by(T, 'soldier'), e = spotOf(T, 'E')[0]; seat(T, s, e.x, e.y); T.meter = T.full - 1; turn(T, s); assert(E.canProbe(T, s)); E.act(T, { type: 'probe' }); assert.equal(T.winner, 1);
});
test('木牛流馬：鎖住的牛不會受傷，敵人少一回合；只有木牛要送走', () => {
  const [S, u] = ready4('muniu', 'woodox'), v = by(S, 'soldier'); v.x = u.x; v.y = u.y; beside(S, v, u); E.act(S, { type: 'twist' }); assert(v.doze && u.locked && !E.canTwist(S, u)); v.doze = false; const h = u.hp; turn(S, v); E.act(S, { type: 'attack', x: u.x, y: u.y }); assert.equal(u.hp, h);
  const z = spotOf(S, 'z')[0], j = by(S, 'jiangwei'); v.x = v.y = 0; seat(S, j, z.x, z.y); turn(S, j); E.act(S, { type: 'end', face: 0 }); assert(!j.safe); assert.equal(S.saved, 0);
});
test('上方谷：司馬懿進谷才能點火，兩輪後下雨', () => {
  const [S, u] = ready4('shangfang', 'kongming'), v = by(S, 'sima'), k = spotOf(S, '5')[0], w = by(S, 'weiyan'); v.x = u.x; v.y = u.y - 5; E.act(S, { type: 'gift', x: v.x, y: v.y }); assert(E.isMad(v)); beside(S, w, k); v.x = 0; v.y = 0; turn(S, w); assert(!E.fuseTiles(S, w).length);
  v.x = 5; v.y = 4; const d = E.predict(S, w, v).dmg; E.act(S, { type: 'fuse', x: k.x, y: k.y }); assert(v.hp < v.max && S.lit && E.tile(S, 5, 4).fire); assert(E.predict(S, w, v).dmg > d); const ev = []; for (let i = 0; i < 80 && !S.doused && !S.over; i++) ev.push(...E.act(S, { type: 'end', face: 0 })); assert(S.doused && ev.some((e) => e.t === 'downpour'));
});
test('五丈原：添過油風吹不熄，亮的燈少於三盞就輸，撐到天亮就贏', () => {
  const [S, u] = ready4('wuzhang', 'jiangwei'), l = spotOf(S, '8')[0]; assert.equal(E.lampsOn(S), 7); E.tile(S, l.x, l.y).k = '9'; beside(S, u, l); E.act(S, { type: 'oil', x: l.x, y: l.y }); assert.equal(E.tile(S, l.x, l.y).k, '8'); assert(E.tile(S, l.x, l.y).oil > 0);
  spotOf(S, '8').slice(1).forEach((p, i) => { if (i > 1) E.tile(S, p.x, p.y).k = '9'; }); assert.equal(E.lampsOn(S), 3); const v = E.alive(S, 1)[0], q = spotOf(S, '8')[0]; beside(S, v, q); turn(S, v); E.act(S, { type: 'snuff', x: q.x, y: q.y }); assert.equal(S.winner, 1);
  const [T, w] = ready4('wuzhang', 'jiangwei'); T.round = T.limit; for (let i = 0; i < 60 && !T.over; i++) E.act(T, { type: 'end', face: 0 }); assert.equal(T.winner, 0); assert(w.hp > 0);
});

// ---- 被動 ----
// 平地上只留兩個人，互相面對面；k1 出手，k2 挨打
function duel(k1, k2, more = [], stage = 'daxingshan') {
  const S = E.create(stage, 3), all = []; S.tiles.flat().forEach((t) => { t.k = 'd'; t.h = 1; t.fire = 0; delete t.box; }); S.units.forEach((u) => { u.hp = 0; });
  const seat = (k, side, x, y) => { const id = S.units.length, u = { id, k, side, x, y, mode: '', name: k, hp: 400, max: 400, ki: 2, ct: 0, face: side ? 2 : 0, leader: false, boss: false }; S.units.push(u); all.push(u); return u; };
  seat(k1, 0, 5, 7); seat(k2, 1, 6, 7); more.forEach(([k, side, x, y]) => seat(k, side, x, y)); S.active = all[0].id; S.moved = S.acted = false; return [S, ...all];
}
const flip = (u, v) => { [u.side, v.side] = [v.side, u.side]; }, strike = (S, v, right = true) => E.act(S, { type: 'attack', x: v.x, y: v.y, right });
test('被動資料：每個效果都有說明，名字不重複', () => { const l = Object.values(D.CLASSES).filter((c) => c.trait); assert.equal(l.length, 55); l.forEach((c) => { const P = D.PASSIVE[c.trait.fx]; assert(P && P.tag && P.text, c.name); assert.notEqual(c.trait.name, c.title, c.name); }); assert.equal(new Set(l.map((c) => c.trait.name)).size, l.length); });
test('關羽約一成五爆擊；答錯、敵方、預演都不會', () => {
  const count = (side, right, steady) => { let n = 0; for (let i = 0; i < 1500; i++) { const [S, u, v] = duel('guanyu', 'soldier'); S.seed = i * 7919; S.steady = steady; if (side) flip(u, v); const d = E.predict(S, u, v).dmg, ev = strike(S, v, right), h = ev.find((e) => e.t === 'hit' && e.u === v.id); if (h && h.crit) { n++; assert.equal(h.dmg, Math.round(d * 1.5)); assert(ev.some((e) => e.t === 'trait' && e.fx === 'crit')); } } return n / 1500; };
  const r = count(0, true); assert(r > 0.11 && r < 0.19, r); assert.equal(count(0, false), 0); assert.equal(count(1, true), 0); assert.equal(count(0, true, true), 0);
});
test('槍兵約一成五擋掉一半，當敵人時不會', () => {
  const count = (side) => { let n = 0; for (let i = 0; i < 1500; i++) { const [S, u, v] = duel('soldier', 'spear'); S.seed = i * 7919; if (!side) flip(u, v); const d = E.predict(S, u, v).dmg; strike(S, v); if (v.max - v.hp === Math.round(d / 2)) n++; else assert.equal(v.max - v.hp, d); } return n / 1500; };
  const r = count(0); assert(r > 0.11 && r < 0.19, r); assert.equal(count(1), 0);
});
test('張飛體力剩一半以下才變兇，跨過時提醒一次', () => {
  const [S, u, v] = duel('zhangfei', 'soldier'); const a = E.predict(S, u, v).dmg; u.hp = 201; assert.equal(E.predict(S, u, v).dmg, a); u.hp = 200; assert(E.predict(S, u, v).dmg > a);
  u.hp = 205; S.active = v.id; assert(strike(S, u).some((e) => e.t === 'trait' && e.fx === 'rage')); S.acted = false; assert(!strike(S, u).some((e) => e.t === 'trait'));
});
test('先打先贏、站得高、繞路、有伴，都算進預測', () => {
  const base = (k, set) => { const [S, u, v] = duel(k, 'soldier'); const a = E.predict(S, u, v).dmg; set(S, u, v); return [a, E.predict(S, u, v).dmg, E.perks(S, u, v).length]; };
  let [a, b, n] = base('huangfu', (S, u, v) => { v.hp--; }); assert(a > b); assert.equal(n, 0); [a, b, n] = base('archer', (S) => { S.tiles[7][5].h = 2; }); assert(b > a * 1.15); assert.equal(n, 1); [a, b, n] = base('diaochan', (S, u, v) => { v.face = 0; }); assert(b > a * 1.4); assert.equal(n, 1);
  const [S, u, v, w] = duel('guanyu', 'dengmao', [['soldier', 1, 7, 7]]), d = E.predict(S, u, v).dmg; w.x = 9; assert(E.predict(S, u, v).dmg > d);
});
test('程遠志只有第一次受傷減半，連打也只減第一下，預覽一致', () => {
  const [S, u, v] = duel('archer', 'chengyuanzhi'); u.x = 3; const d = E.predict(S, u, v, 0.75).dmg, all = E.total(v, d, 2); E.act(S, { type: 'skill', x: 6, y: 7, right: true }); assert.equal(v.max - v.hp, all); assert.equal(all, d + Math.round(d / 2)); assert.equal(E.total(v, d, 2), d * 2);
});
test('曹操和董卓彈回兩成；遠遠打不會，也不會把人彈飛', () => {
  for (const k of ['caocao', 'dongzhuo']) {
    let [S, u, v] = duel('soldier', k); strike(S, v); assert.equal(u.max - u.hp, Math.round((v.max - v.hp) * 0.2)); [S, u, v] = duel('soldier', k); u.hp = 1; strike(S, v); assert.equal(u.hp, 1);
    [S, u, v] = duel('xbow', k); u.x = 3; strike(S, v); assert(v.hp < v.max); assert.equal(u.hp, u.max); [S, u, v] = duel('soldier', k); v.hp = 1; strike(S, v); assert.equal(u.hp, u.max);
  }
});
test('典韋打飛人回血；劉備幫隊友、王允幫自己回血，都不超過上限', () => {
  let [S, u, v] = duel('dianwei', 'soldier', [['soldier', 1, 0, 0]]); u.hp = 100; v.hp = 1; strike(S, v); assert.equal(u.hp, 115); [S, u, v] = duel('dianwei', 'soldier', [['soldier', 1, 0, 0]]); u.hp = 395; v.hp = 1; strike(S, v); assert.equal(u.hp, 400);
  const start = (k, hp) => { const [S, u, v, a, b] = duel('soldier', 'soldier', [[k, 0, 1, 1], ['spear', 0, 1, 2]]); u.x = 9; a.hp = b.hp = hp; a.ct = 99; E.act(S, { type: 'end' }); assert.equal(S.active, a.id); return [a.hp, b.hp]; };
  assert.deepEqual(start('liubei', 100), [100, 105]); assert.deepEqual(start('liubei', 398), [398, 400]); assert.deepEqual(start('wangyun', 100), [105, 100]);
});
test('第二卷 11 位都接上被動，而且真的有作用', () => {
  const dmg = (k1, k2, set = () => {}) => { const [S, u, v] = duel(k1, k2); set(u, v, S); return E.predict(S, u, v).dmg; };
  assert(dmg('zhangliao', 'soldier') > dmg('zhangliao', 'soldier', (u, v) => { v.hp--; }));
  for (const k of ['caiyang', 'xiahou']) assert(dmg(k, 'soldier', (u) => { u.hp = 200; }) > dmg(k, 'soldier'), k);
  { const [S, u, v] = duel('zhanghe', 'soldier'); v.face = 0; assert.equal(E.perks(S, u, v).length, 1); }
  for (const k of ['sao', 'caimao']) { const [S, u, v] = duel('soldier', k), d = E.predict(S, u, v).dmg; strike(S, v); assert.equal(v.max - v.hp, Math.round(d / 2), k); const h = v.hp; S.acted = false; strike(S, v); assert.equal(h - v.hp, d, k); }
  for (const k of ['zhoucang', 'dilu', 'zhaoyun']) { const rate = (side) => { let n = 0; for (let i = 0; i < 1500; i++) { const [S, u, v] = duel('soldier', k); S.seed = i * 7919; if (!side) flip(u, v); const d = E.predict(S, u, v).dmg; strike(S, v); if (v.max - v.hp === Math.round(d / 2)) n++; } return n / 1500; }; const r = rate(0); assert(r > 0.11 && r < 0.19, k + r); assert.equal(rate(1), 0, k); }
  const start = (k, hp) => { const [S, u, v, a, b] = duel('soldier', 'soldier', [[k, 0, 1, 1], ['spear', 0, 1, 2]]); u.x = 9; a.hp = b.hp = hp; a.ct = 99; E.act(S, { type: 'end' }); assert.equal(S.active, a.id); return [a.hp, b.hp]; };
  assert.deepEqual(start('kongming', 100), [100, 105]); assert.deepEqual(start('chunyu', 100), [105, 100]);
});
test('第三卷 7 位都接上被動，而且真的有作用', () => {
  const dmg = (k, set = () => {}) => { const [S, u, v] = duel(k, 'soldier'); set(u, v); return E.predict(S, u, v).dmg; };
  assert(dmg('machao') > dmg('machao', (u, v) => { v.hp--; })); for (const k of ['huanggai', 'hanxuan']) assert(dmg(k, (u) => { u.hp = 200; }) > dmg(k), k);
  { const [S, u, v] = duel('weiyan', 'soldier'); v.face = 0; assert.equal(E.perks(S, u, v).length, 1); }
  { const [S, u, v] = duel('soldier', 'xiahoujie'), d = E.predict(S, u, v).dmg; strike(S, v); assert.equal(v.max - v.hp, Math.round(d / 2)); const h = v.hp; S.acted = false; strike(S, v); assert.equal(h - v.hp, d); }
  const rate = (k1, k2, side, ok) => { let n = 0; for (let i = 0; i < 1500; i++) { const [S, u, v] = duel(k1, k2); if (k1 === 'huangzhong') u.x = 3; S.seed = i * 7919; S.units.forEach((o) => { if (o.id === u.id || o.id === v.id) o.side = (o.id === u.id) === (side === 0) ? 0 : 1; }); const d = E.predict(S, u, v).dmg; strike(S, v); if (v.max - v.hp === ok(d)) n++; } return n / 1500; }, near = (r) => assert(r > 0.11 && r < 0.19, r);
  near(rate('huangzhong', 'soldier', 0, (d) => Math.round(d * 1.5))); assert.equal(rate('huangzhong', 'soldier', 1, (d) => Math.round(d * 1.5)), 0); near(rate('soldier', 'xuchu', 1, (d) => Math.round(d / 2))); assert.equal(rate('soldier', 'xuchu', 0, (d) => Math.round(d / 2)), 0);
});
test('第四卷：關羽每關撐住一次，第二次才倒下，火燒也算', () => {
  let [S, u, v] = duel('soldier', 'guanold'); v.hp = 3; let ev = strike(S, v), h = ev.find((e) => e.t === 'hit' && e.u === v.id); assert.equal(v.hp, 1); assert.equal(h.hp, 1); assert.equal(h.ko, false); assert.equal(ev.filter((e) => e.t === 'trait' && e.fx === 'stand').length, 1); assert(!S.over);
  S.acted = false; ev = strike(S, v); assert.equal(v.hp, 0); assert(ev.find((e) => e.t === 'hit' && e.u === v.id).ko); assert(!ev.some((e) => e.t === 'trait'));
  [S, u, v] = duel('soldier', 'guanold'); ev = strike(S, v); assert(!v.stood && v.hp > 1 && !ev.some((e) => e.t === 'trait')); // 沒到歸零不會用掉
  [S, u, v] = duel('archer', 'guanold'); u.x = 3; v.hp = 3; E.act(S, { type: 'skill', x: 6, y: 7, right: true }); assert.equal(v.hp, 0); // 連打第二下還是會倒
  assert.equal(E.create('maicheng', 3).units.find((o) => o.k === 'guanold').stood, undefined);
});
test('第四卷其他 11 位都接上被動，而且真的有作用', () => {
  const dmg = (k, set = () => {}) => { const [S, u, v] = duel(k, 'soldier'); set(u, v); return E.predict(S, u, v).dmg; };
  for (const k of ['fazheng', 'xiahouyuan', 'luxun']) assert(dmg(k) > dmg(k, (u, v) => { v.hp--; }), k); assert(dmg('pangde', (u) => { u.hp = 200; }) > dmg('pangde'));
  { const [S, u, v] = duel('lvmeng', 'soldier'); v.face = 0; assert.equal(E.perks(S, u, v).length, 1); }
  for (const k of ['ganning', 'guanping', 'yujin']) { const [S, u, v, w] = duel('guanyu', k, [['soldier', 1, 7, 7]]), d = E.predict(S, u, v).dmg; w.x = 9; assert(E.predict(S, u, v).dmg > d, k); }
  for (const k of ['yanyan', 'sunquan']) { const [S, u, v] = duel('soldier', k), d = E.predict(S, u, v).dmg; strike(S, v); assert.equal(v.max - v.hp, Math.round(d / 2), k); const h = v.hp; S.acted = false; strike(S, v); assert.equal(h - v.hp, d, k); }
  const [S, u, , a, b] = duel('soldier', 'soldier', [['liuold', 0, 1, 1], ['spear', 0, 1, 2]]); u.x = 9; a.hp = b.hp = 100; a.ct = 99; E.act(S, { type: 'end' }); assert.deepEqual([a.hp, b.hp], [100, 105]);
});
test('第五卷 9 位都接上被動，而且真的有作用', () => {
  const dmg = (k, set = () => {}) => { const [S, u, v] = duel(k, 'soldier'); set(u, v); return E.predict(S, u, v).dmg; }; assert(dmg('menghuo', (u) => { u.hp = 200; }) > dmg('menghuo'));
  { const [S, u, v] = duel('zhurong', 'soldier'); v.face = 0; assert.equal(E.perks(S, u, v).length, 1); }
  { const [S, u, v, w] = duel('guanyu', 'hande', [['hanson', 1, 7, 7]]), d = E.predict(S, u, v).dmg; w.x = 9; assert(E.predict(S, u, v).dmg > d); }
  { const [S, u, v] = duel('soldier', 'sima'); strike(S, v); assert.equal(u.max - u.hp, Math.round((v.max - v.hp) * 0.2)); }
  { const [S, u, v] = duel('soldier', 'woodox'), d = E.predict(S, u, v).dmg; strike(S, v); assert.equal(v.max - v.hp, Math.round(d / 2)); const h = v.hp; S.acted = false; strike(S, v); assert.equal(h - v.hp, d); }
  for (const k of ['zhaoold', 'jiangwei']) { let n = 0; for (let i = 0; i < 1500; i++) { const [S, u, v] = duel(k, 'soldier'); S.seed = i * 7919; const d = E.predict(S, u, v).dmg; strike(S, v); if (v.max - v.hp === Math.round(d * 1.5)) n++; } assert(n > 165 && n < 285, k + n); }
  const start = (k) => { const [S, u, , a, b] = duel('soldier', 'soldier', [[k, 0, 1, 1], ['spear', 0, 1, 2]]); u.x = 9; a.hp = b.hp = 100; a.ct = 99; E.act(S, { type: 'end' }); assert.equal(S.active, a.id); return [a.hp, b.hp]; };
  assert.deepEqual(start('kongold'), [100, 105]); assert.deepEqual(start('huangcy'), [105, 100]);
});
test('不准打架的關卡，被動不會觸發', () => { const [S, u, v] = duel('soldier', 'caocao', [], 'yuanmen'); const ev = strike(S, v); assert(!ev.some((e) => e.t === 'trait' || e.t === 'hit')); assert.equal(E.perks(S, u, v).length, 0); });
test('每位角色搬便當、扔東西都有台詞，不會讓畫面卡住', () => {
  const D = KC.data; for (const k of Object.keys(D.CLASSES)) for (const kind of ['atk', 'hit', 'skill', 'ko', 'lift', 'throw']) for (const solemn of [false, true]) for (const foe of [0, 1]) { const l = D.linesOf(k, kind, solemn, foe); assert(Array.isArray(l) && l.length && l.every((t) => typeof t === 'string' && t), `${k} ${kind}`); }
  assert.deepEqual(D.linesOf('guanping', 'lift', true, 0), D.SOLEMN.lift); assert.equal(D.linesOf('liubei', 'lift', false, 0), D.CLASSES.liubei.say.lift);
});
test('每一關都有配樂，用到的音樂與音效檔都在', () => {
  const fs = require('node:fs'), path = require('node:path'), has = (f) => fs.existsSync(path.join(__dirname, '../assets', f + '.mp3')); require('../src/tracks.js'); require('../src/sound.js');
  for (const k of ['title', 'talk', 'quiz', 'win', 'lose', 'chapter', ...KC.data.STAGES.map(KC.sound.trackOf)]) { const r = KC.tracks[k]; assert(r && has('music/' + k), k); assert(r.once || (r.from > 0 && r.to - r.from > 40), k); }
  for (const k of KC.sound.names) assert(has('sfx/' + k), k); for (const s of KC.data.STAGES) if (s.solemn) assert.equal(KC.sound.trackOf(s), 'solemn');
});
// ---- 天降怪事 ----
const oddly = (k, stage = 'fengyi') => { const S = E.create(stage, 3, true, D.rulesOf(stage)); S.round = 2; S.clock = 99; S.odd = { k, at: 3, tiles: [] }; return S; };
const strike3 = (S) => { const ev = []; for (let i = 0; i < 60 && S.round < 3; i++) ev.push(...E.act(S, { type: 'end' })); return ev; };
test('天降怪事：第五關起才有，不准打架與肅穆的關卡沒有；前一輪預告，下一輪發生', () => {
  assert(!D.rulesOf('hulao').includes('odd') && D.rulesOf('fengyi').includes('odd') && D.rulesOf('bowang').includes('odd'));
  for (const id of ['kongcheng', 'maicheng', 'wuzhang', 'caochuan']) assert.equal(D.oddsOf(id).length, 0); assert(!D.oddsOf('xiaoyao').includes('goose'));
  for (const [id, some] of [['hulao', false], ['bowang', true], ['maicheng', false]]) {
    const S = E.create(id, 3, true, D.rulesOf(id)), seen = []; for (let i = 0; i < 300 && !S.over && S.round < 10; i++) { S.units.forEach((u) => { if (u.hp > 0) u.hp = u.max; }); if (S.meter) S.meter = 0; E.act(S, { type: 'end' }).forEach((e) => { if (e.t === 'omen') seen.push([S.round, e.k]); }); }
    assert.equal(seen.length > 0, some, id); if (some) { assert.equal(seen.length, 3); assert.equal(new Set(seen.map((s) => s[1])).size, 3); }
  }
});
test('便當雨：掉在預告的格子，站在那裡的人直接吃掉，小兵全都來搶', () => {
  const S = oddly('bento'), u = by(S, 'diaochan'); u.hp = 20; S.odd.tiles = [{ x: u.x, y: u.y }]; const ev = strike3(S); assert(ev.some((e) => e.t === 'manna') && ev.some((e) => e.t === 'eat' && e.u === u.id)); assert(u.ate);
});
test('鵝群：一排人都被撞歪，自己人至少留 1 體力', () => {
  const S = oddly('goose'), u = by(S, 'diaochan'), at = [u.x, u.y]; u.hp = 1; S.odd.tiles = Array.from({ length: S.w }, (_, x) => ({ x, y: u.y })); const ev = strike3(S);
  assert(ev.some((e) => e.t === 'stampede')); assert(ev.some((e) => e.t === 'push' && e.u === u.id) && u.y !== at[1]); assert(u.hp >= 1); const l = E.alive(S).map((v) => v.x + ',' + v.y); assert.equal(new Set(l).size, l.length);
});
test('結冰：普通攻擊把人打滑出去，一直滑到撞上東西，下一輪就融化', () => {
  const run = (ice) => { const [S, u] = ready('guanyu', 5, 7), v = by(S, 'bandit'); S.units.forEach((o) => { if (o !== u && o !== v) o.hp = 0; }); S.tiles[7].forEach((t) => { t.k = 'g'; t.h = 2; }); u.x = 0; v.x = 1; v.y = 7; v.hp = v.max = 500; S.ice = ice; E.act(S, { type: 'attack', x: 1, y: 7, right: true }); return [S, v.x]; };
  assert.equal(run(0)[1], 1); const [S, x] = run(1); assert.equal(x, S.w - 1); const T = oddly('ice'); assert(strike3(T).some((e) => e.t === 'freeze')); assert.equal(T.ice, 3); let thaw = false; for (let i = 0; i < 80 && !T.over && T.round < 4; i++) thaw = E.act(T, { type: 'end' }).some((e) => e.t === 'thaw'); assert(thaw && !T.ice);
});
test('午睡：沒吃便當的少一回合，吃過的照常', () => {
  const S = oddly('nap'), u = by(S, 'diaochan'); u.ate = true; const e = strike3(S).find((o) => o.t === 'siesta'); assert(e.up.includes(u.id) && !e.list.includes(u.id) && e.list.length > 1); assert(e.list.every((id) => S.units[id].ct < u.ct + 100)); assert.equal(S.active, u.id);
});
// ---- 不准打架那六關的怪事 ----
const quiet = (id, k, set) => { const S = E.create(id, 3, true, D.rulesOf(id)); S.round = 2; S.clock = 99; S.odd = { k, at: 3, tiles: [] }; S.units.forEach((u) => { u.ct = 0; }); const before = S.units.map((u) => u.hp); set(S); const ev = strike3(S); assert(S.units.every((u, i) => i >= before.length || u.hp >= before[i] || u.hp === 0 && ev.some((e) => e.t === 'scold' && e.u === u.id)), id + ' 不該傷人'); return [S, ev, (t) => ev.find((e) => e.t === t)]; };
test('不准打架的六關各有自己的怪事，和便當雨輪流', () => {
  for (const [id, own] of [['yuanmen', 'gale'], ['zhujiu', 'call'], ['maolu', 'sneeze'], ['shezhan', 'chill'], ['ganlu', 'photo'], ['dandao', 'cheers']]) {
    const S = E.create(id, 3, true, D.rulesOf(id)), seen = []; for (let i = 0; i < 300 && !S.over && seen.length < 2; i++) { S.units.forEach((u) => { if (u.hp > 0) u.hp = u.max; }); if (S.meter) S.meter = 0; E.act(S, { type: 'end' }).forEach((e) => { if (e.t === 'omen') seen.push(e.k); }); } assert.deepEqual(seen, [own, 'bento'], id);
  }
});
test('大風吹：每個人都換位子，不重疊', () => { let at; const [S, , f] = quiet('yuanmen', 'gale', (T) => { at = T.units.map((u) => u.x + ',' + u.y); }), l = f('gale').list; assert.equal(l.length, S.units.length); assert(l.every((q) => q.x + ',' + q.y !== at[q.u])); assert.deepEqual(l.map((q) => q.x + ',' + q.y).sort(), at.sort()); });
test('英雄點名：最近的是劉備就加疑心，一樣近時先指別人', () => {
  const run = (near) => quiet('zhujiu', 'call', (S) => { S.meter = 4; const c = by(S, 'caocao'), l = by(S, 'liubei'), z = by(S, 'zhangfei'); c.x = 5; c.y = 6; l.x = 5; l.y = 7; z.x = near ? 6 : 10; z.y = near ? 6 : 8; })[1]; const n = (ev) => ev.find((e) => e.t === 'meter' && /點名|不是劉備/.test(e.why)).n, hit = (ev) => ev.find((e) => e.t === 'call').hit; assert.equal(hit(run(false)), true); assert.equal(n(run(false)), 2); assert.equal(hit(run(true)), false); assert.equal(n(run(true)), -1);
});
test('打噴嚏：離茅廬三格內才會吵到', () => { const run = (y) => quiet('maolu', 'sneeze', (S) => { const g = by(S, 'guanyu'); S.odd.u = g.id; g.x = 5; g.y = y; })[2]; assert.equal(run(3)('meter').n, 2); assert(run(8)('sneeze') && !run(8)('meter')); });
test('冷笑話：兩格內有人就少一回合', () => { const e = quiet('shezhan', 'chill', (S) => { const l = by(S, 'lusu'); l.x = 10; l.y = 8; const k = by(S, 'kongming'); k.x = 1; k.y = 8; })[2]('chill'); assert(!e.list.includes(0) && !e.list.includes(1) && e.list.length >= 2); });
test('全家福：拿刀的侍女被拉過去就挨罵，劉備入鏡加好感', () => { const [S, , f] = quiet('ganlu', 'photo', (T) => { const m = by(T, 'maid'), l = by(T, 'liubei'); m.x = 5; m.y = 7; l.x = 6; l.y = 6; }); assert(f('photo').list.length >= 2 && f('scold')); assert(S.cheer >= 2); const l = E.alive(S).map((v) => v.x + ',' + v.y); assert.equal(new Set(l).size, l.length); });
test('全場乾杯：牽著魯肅有人擋酒，沒牽著醉意加 2', () => { const run = (hold) => quiet('dandao', 'cheers', (S) => { S.meter = 5; if (hold) { const g = by(S, 'guanyu'), v = by(S, 'lusu'); g.hold = v.id; g.grasp = 3; v.up = g.id; v.x = g.x; v.y = g.y; } })[2]('meter').n; assert.equal(run(false), 2); assert.equal(run(true), -1); });
test('抓狂的對象踩在別人肩膀上，也打得到（會打在下面那個人身上）', () => {
  const S = E.create('xiapi', 3), g = by(S, 'guanyu'), l = by(S, 'liubei'), s = by(S, 'soldier'); S.units.forEach((u) => { if (![g, l, s].includes(u) && !u.boss) u.hp = 0; });
  const spot = S.tiles.flatMap((r, y) => r.map((t, x) => ({ x, y }))).find((p) => [0, 1].every((d) => { const t = E.tile(S, p.x + d, p.y); return t && 'gd'.includes(t.k) && t.h === S.tiles[p.y][p.x].h; })); Object.assign(g, spot); Object.assign(l, { x: spot.x, y: spot.y, up: g.id }); g.tower = [l.id]; Object.assign(s, { x: spot.x + 1, y: spot.y, side: 0, mad: l.id, feud: true }); S.active = s.id; S.moved = S.acted = false;
  const plan = ai.plan(S); assert(plan.some((a) => a.type === 'attack')); plan.forEach((a) => { if (!S.over) E.act(S, a); });
});
test('前四關第一次打沒有怪事，打贏後重玩才有', () => {
  for (const id of ['daxingshan', 'qingzhou', 'changshe', 'hulao']) for (const again of [false, true]) {
    const S = E.create(id, 3, true, D.rulesOf(id, again)), seen = []; for (let i = 0; i < 300 && !S.over && S.round < 10; i++) { S.units.forEach((u) => { if (u.hp > 0) u.hp = u.max; }); E.act(S, { type: 'end' }).forEach((e) => { if (e.t === 'omen') seen.push(e.k); }); }
    assert.equal(new Set(seen).size, again ? 3 : 0, id);
  }
  assert.deepEqual(D.rulesOf('bowang', true).sort(), D.rulesOf('bowang').sort());
});

test('試算普攻：題目加成與實際命中一致，不改動戰場或亂數', () => {
  const [S, u, v] = duel('soldier', 'soldier');
  S.streak = [2, 0];
  const before = JSON.stringify(S);
  for (const level of [0, 1, 2, -1]) {
    const a = { type: 'attack', x: v.x, y: v.y, right: level >= 0, level: Math.max(0, level) };
    const row = E.rehearse(S, a).list.find((h) => h.v === v);
    const d = E.scale(E.predict(S, u, v).dmg, E.forceOf(S, 0, a.right, a.level));
    assert.equal(row.hp, v.hp - d);
    assert.equal(JSON.stringify(S), before);
  }
});

test('小幫助：四十關都只加強我方，不動敵人；撐到底就贏的關卡不加時間', () => {
  for (const st of D.STAGES) {
    const a = E.create(st.id, 7, true), b = E.aid(E.create(st.id, 7, true));
    b.units.forEach((u, i) => {
      const o = a.units[i];
      if (u.side) assert.deepEqual([u.hp, u.max, u.ki], [o.hp, o.max, o.ki]);
      else { assert.equal(u.max, Math.round(o.max * 1.3)); assert.equal(u.hp, u.max); assert.equal(u.ki, Math.min(3, o.ki + 1)); }
    });
    assert.equal(b.limit, a.limit && st.win !== 'last' ? a.limit + 3 : a.limit);
    if (a.meter !== null) assert.ok(b.full > a.full);
  }
});

test('華容道：讓路的位置有人時，關羽也不會改站到出口正前方', () => {
  const S = E.create('huarong', 1, true), at = (k, x, y) => Object.assign(S.units.find((u) => u.k === k), { x, y });
  S.units.forEach((u) => { if (!['caocao', 'zhangliao', 'soldier', 'guanyu'].includes(u.k)) u.hp = 0; });
  const g = at('guanyu', 6, 3), c = at('caocao', 7, 3); at('zhangliao', 4, 3); at('soldier', 3, 3); // 關羽被推開過，他要讓去的兩格又都有人
  S.active = c.id; S.moved = S.acted = false; S.cheer = S.top - 1;
  for (let i = 0; i < 9 && S.cheer < S.top; i++) {
    const lines = E.bluffLines(S, c, g);
    E.act(S, { type: 'talk', pick: lines.findIndex((l) => l.ok), right: true });
    S.active = c.id; S.moved = S.acted = false;
  }
  assert.equal(S.cheer, S.top);
  assert.notDeepEqual([g.x, g.y], [5, 3]);
  assert.ok(E.reach(S, c, 99).some((p) => p.x === 5 && p.y === 1));
});
