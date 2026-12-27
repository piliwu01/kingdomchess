// 模擬兩種玩家。熟手＝電腦代打；新手＝只會往前衝、常忘記放絕招、不保護主將、不顧面向。
// 搬砸＝新手，但有東西就搬、舉著就砸，看新玩法會不會太強或拖垮新手。
// 第四關起，兩種玩家都懂當關重點（疊羅漢、離間、騙路⋯⋯），由 coach.js 決定。
// 用法 node tests/balance.js [每組局數] [quiz|play] [從第幾關] [到第幾關]；quiz 只測答題模式（不同答對率）
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
require('../src/questions.js'); require('../src/data.js'); require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js'); require('./coach.js');
const any = (l) => l[Math.floor(Math.random() * l.length)];
const { engine: E, ai, coach, data: D } = globalThis.KC, N = +process.argv[2] || 150;
function novice(S) {
  if (E.active(S).carry && !E.active(S).side) return ai.plan(S); // 捧著石頭跳槽過來的人
  const u = E.active(S), foes = E.alive(S, 1).filter((v) => v.mode !== 'kin'), home = { x: u.x, y: u.y }, near = () => Math.min(...foes.map((v) => E.dist(u, v)));
  const hits = () => E.attackTiles(S, u).filter((p) => { const v = E.unitAt(S, p.x, p.y); return v && v.side === 1 && v.mode !== 'kin'; });
  let best = null; for (const p of E.reach(S, u)) { u.x = p.x; u.y = p.y; const v = (hits().length ? 50 : 0) - near() + Math.random(); if (!best || v > best.v) best = { v, p }; }
  u.x = best.p.x; u.y = best.p.y; const list = []; if (u.x !== home.x || u.y !== home.y) list.push({ type: 'move', x: u.x, y: u.y });
  const sk = u.ki >= E.COST && Math.random() < 0.5 ? E.skillTiles(S, u).filter((p) => E.skillVictims(S, u, p.x, p.y).length) : [], at = hits(), any = (a) => a[Math.floor(Math.random() * a.length)];
  if (sk.length) list.push({ type: 'skill', ...any(sk) }); else if (at.length) list.push({ type: 'attack', ...any(at) });
  u.x = home.x; u.y = home.y; list.push({ type: 'end' }); return list.map(({ type, x, y }) => ({ type, x, y }));
}
// 不搬便當：便當砸不了人，搬了只會一直捧著。
// 舉著就砸；空手時打得到人有一半機會照打，其餘找東西搬或丟人
function thrower(S) {
  if (S.round > 15) return ai.plan(S); // 只會亂丟的人，打太久也會學乖
  const u = E.active(S), home = { x: u.x, y: u.y }; if (!u.carry) { const l = novice(S); if (l.some((a) => a.type === 'attack' || a.type === 'skill') && Math.random() < 0.5) return l; }
  const val = (hits) => hits.filter((h) => h.v.mode !== 'kin').reduce((n, h) => n + (h.v.side ? 1 : -1.5) * Math.min(h.v.hp, h.dmg), 0); let best = null;
  const see = (v, p, a) => { if (!best || v > best.v) best = { v, p, a }; };
  for (const p of E.reach(S, u)) {
    u.x = p.x; u.y = p.y; const gap = Math.min(...E.alive(S, 1).map((v) => E.dist(u, v)));
    if (u.carry) { see(-gap, p, null); E.throwTiles(S, u).forEach((t) => { const v = val(E.throwPlan(S, u, t.x, t.y).hits); if (v > 0) see(v + 50, p, { type: 'throw', ...t }); }); }
    else E.liftTiles(S, u).filter((t) => !E.tile(S, t.x, t.y).box).forEach((t) => { const o = E.unitAt(S, t.x, t.y); if (!o) { if (E.tile(S, t.x, t.y).k === 'y') { u.carry = 'y'; E.throwTiles(S, u).forEach((q) => { const v = val(E.throwPlan(S, u, q.x, q.y).hits); if (v > 0) see(v + 10, p, [{ type: 'lift', ...t }, { type: 'throw', ...q }]); }); u.carry = ''; } else if (gap < 6 && p.cost <= 3) see(20 - gap, p, { type: 'lift', ...t }); } else if (o.side) E.tossTiles(S, u, o).forEach((q) => see(val(E.tossPlan(S, u, o, q.x, q.y).hits), p, { type: 'toss', v: o.id, ...q })); });
  }
  u.x = home.x; u.y = home.y; if (!best) return novice(S);
  return [...(best.p.x !== home.x || best.p.y !== home.y ? [{ type: 'move', x: best.p.x, y: best.p.y }] : []), ...(best.a ? [best.a].flat() : []), { type: 'end' }];
}
// 罵陣＝新手，但打不到人時就開罵，七成會罵對
function jeerer(S) {
  const u = E.active(S), l = novice(S); if (l.some((a) => a.type === 'attack' || a.type === 'skill')) return l;
  const m = l.find((a) => a.type === 'move'), home = { x: u.x, y: u.y }; if (m) { u.x = m.x; u.y = m.y; } const t = E.tauntTiles(S, u)[0]; let j = null;
  if (t) { const o = E.tauntLines(S, u, E.unitAt(S, t.x, t.y)), good = Math.random() < 0.7; j = { type: 'taunt', ...t, pick: o.findIndex((x) => x.ok === good) }; }
  Object.assign(u, home); return j ? [...(m ? [m] : []), j, { type: 'end' }] : l;
}
// 同時只開幾個 worker，免得幾百個一起搶 CPU 反而更慢
async function pool(jobs) {
  const out = [], run = (w) => new Promise((ok, no) => new Worker(__filename, { workerData: w }).on('message', ok).on('error', no)); let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, require('node:os').cpus().length - 4) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await run(jobs[i]); } })); return out;
}
const WHO = ['熟手', '新手', '搬砸', '罵陣'];
if (!isMainThread) {
  const { id, easy, rookie, n, full, p } = workerData, r = { id, easy, rookie, full, p, asked: 0, win: 0, turns: 0, stuck: 0 };
  for (let i = 0; i < n; i++) {
    const S = E.create(id, i * 97 + 1, easy, full ? undefined : D.rulesOf(id, process.env.AGAIN === '1')); // AGAIN=1：打贏過再來玩
    if (process.env.AID === '1') E.aid(S); // AID=1：帶小幫助
    const C = KC.cards, st = D.STAGES.find((s) => s.id === id), hand = C.IDS.filter((k) => C.fits(k, st)); if (process.env.CARD) S.card = process.env.CARD === 'any' ? hand[i % hand.length] || null : hand.includes(process.env.CARD) ? process.env.CARD : null; // CARD=any 或卡名：帶錦囊卡，第二輪起一有機會就用
    let t = 0;
    while (!S.over && t < 400) { t++; if (S.card && !S.spent && S.round >= 2 && !E.active(S).side && !E.isMad(E.active(S)) && !E.riding(E.active(S)) && !E.cardWhy(S)) { const k = C.LIST[S.card].pick, l = E.cardTiles(S); if (k !== 'tile' || l.length) E.act(S, { type: 'card', ...(k === 'dir' ? { dir: any([0, 1, 2, 3]) } : k === 'tile' ? any(l) : {}), right: p === undefined ? true : Math.random() < p }); if (S.over) break; } for (const a of coach.plan(S, [ai.plan, novice, thrower, jeerer][rookie])) { if (S.over) break; if (E.riding(S.units[S.active]) && a.type !== 'end') continue; if (p !== undefined && E.active(S).side === 0 && ['attack', 'skill', 'throw', 'toss', 'shoot', 'bluff', 'roar', 'debate', 'drum', 'pray', 'launch', 'talk', 'shed', 'cower', 'decoy', 'light', 'grip', 'wail', 'flag', 'dam', 'cover', 'splash', 'guide', 'pit', 'untie', 'dare', 'qin', 'sweep', 'twist', 'gift', 'fuse', 'oil'].includes(a.type)) { r.asked++; a.right = Math.random() < p; a.level = any(KC.questions.builtin).level; } E.act(S, a); const on = E.alive(S).map((u) => u.x + ',' + u.y); if (new Set(on).size !== on.length) throw new Error('單位重疊'); } }
    if (!S.over) r.stuck++; else if (S.winner === 0) r.win++; r.turns += t;
  }
  parentPort.postMessage(r);
} else pool((process.argv[3] === 'quiz' ? [[true, 1, false, 0.9], [true, 1, false, 0.6], [true, 1, false, 0.3], [true, 2, false, 0.6], [false, 0, false, 0.9], [false, 0, false, 0.6]] : [[true, 1], [true, 2], [true, 3], [true, 0], [false, 1], [false, 2], [false, 3], [false, 0], [true, 1, true], [false, 0, true]]).flatMap(([easy, rookie, full, p]) => D.STAGES.slice((process.argv[4] || 1) - 1, process.argv[5] || 99).map((s) => ({ id: s.id, easy, rookie, full, p, n: N })))).then((rs) => {
  let ok = true; rs.forEach((r) => { const w = r.win / N; if (r.stuck > N * 0.03) ok = false; if (r.easy && r.rookie && w < (r.p < 0.5 ? 0.6 : 0.7)) ok = false; if (!r.easy && !r.rookie && r.p === undefined && (w < 0.45 || w > 0.98)) ok = false; console.log(r.easy ? '輕鬆' : '挑戰', WHO[r.rookie], r.id.padEnd(11), w.toFixed(2), (r.turns / N).toFixed(0) + ' 次行動', r.full ? '（全部玩法）' : '', r.p === undefined ? '' : `答對率 ${r.p}，答 ${(r.asked / N).toFixed(0)} 題`, r.stuck ? '卡住 ' + r.stuck : ''); });
  console.log(ok ? '平衡通過' : '平衡失敗'); process.exitCode = ok ? 0 : 1;
});
