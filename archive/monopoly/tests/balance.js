// 平衡模擬：以多個 worker 並行。用法 node tests/balance.js
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
require('../src/data.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai } = globalThis.KC;
function run({ mode, from, to }) {
  const r = { mode, games: 0, mine: 0, wins: [0, 0, 0, 0], pay: 0, attack: 0, ploy: 0, scout: 0, aw: 0 };
  for (let i = from; i < to; i++) {
    const S = E.create({ seats: [0, 1, 2, 3].map((k) => ({ faction: (k + i) % 4 })), seed: i * 13 + 9 }), me = (i >> 2) % 4;
    while (!S.over) {
      let a = ai.decide(E.viewFor(S, S.turn));
      if (mode === 'hoard' && S.turn === me && S.phase === 'buy') a = { type: 'skip' };
      if (mode !== 'normal' && S.turn === me && S.phase === 'enemy') {
        const p = S.players[me], g = E.freeGens(p).sort((x, y) => p.generals[y].might - p.generals[x].might)[0];
        a = mode === 'attack' && g !== undefined ? { type: 'attack', gen: g } : { type: 'pay' };
      }
      if (a.type in r) r[a.type]++;
      const ev = E.act(S, a); if (a.type === 'attack' && ev[0].win) r.aw++;
    }
    const top = E.score(S)[0].id; r.games++; r.wins[S.players[top].faction]++; if (top === me) r.mine++;
  }
  return r;
}
if (!isMainThread) parentPort.postMessage(run(workerData));
else (async () => {
  const jobs = ['normal', 'attack', 'pay', 'hoard'].flatMap((mode) => [0, 600].map((from) => ({ mode, from, to: from + 600 })));
  const out = await Promise.all(jobs.map((j) => new Promise((ok, no) => new Worker(__filename, { workerData: j }).on('message', ok).on('error', no))));
  const res = {};
  for (const r of out) { const t = (res[r.mode] ||= { ...r, wins: [0, 0, 0, 0], games: 0, mine: 0, pay: 0, attack: 0, ploy: 0, scout: 0, aw: 0 }); for (const k of ['games', 'mine', 'pay', 'attack', 'ploy', 'scout', 'aw']) t[k] += r[k]; r.wins.forEach((w, i) => (t.wins[i] += w)); }
  const n = res.normal, wr = n.wins.map((w) => w / n.games), share = n.pay / (n.pay + n.attack + n.ploy), atk = n.aw / n.attack;
  console.log('陣營勝率', wr.map((x) => x.toFixed(2)).join(' '), '納貢比例', share.toFixed(2), '強攻勝率', atk.toFixed(2));
  console.log('策略勝率', Object.values(res).map((r) => `${r.mode} ${(r.mine / r.games).toFixed(3)}`).join('  '));
  const ok = Math.max(...wr) < 0.36 && Math.min(...wr) > 0.16 && share > 0.18 && atk > 0.4 && atk < 0.72 && n.mine > res.attack.mine && n.mine > res.pay.mine && n.mine > res.hoard.mine;
  console.log(ok ? '平衡通過' : '平衡失敗'); process.exitCode = ok ? 0 : 1;
})();
