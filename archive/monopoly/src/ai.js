(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const { TILES, KINDS, KIND_IDS, CARDS } = KC.data;
  const E = KC.engine;
  // attack 進攻傾向、scout 偵查傾向、bluff 說謊機率、trust 對喊話的信任、memory 對說謊紀錄的重視
  const PERSONAS = [
    { attack: 45, scout: 0.25, bluff: 0.25, trust: 0.5, memory: 0.5 },
    { attack: 0, scout: 0.55, bluff: 0.45, trust: 0.7, memory: 2 },
    { attack: 0, scout: 0.5, bluff: 0.75, trust: 0.4, memory: 0.8 },
    { attack: -15, scout: 0.9, bluff: 0.5, trust: 0.6, memory: 1, fearsEmpty: true },
  ];
  const R = () => Math.random();
  const pick = (a) => a[Math.floor(R() * a.length)];

  // 由公開線索推估守軍機率
  function belief(V, id) {
    const c = V.cities[id], per = PERSONAS[V.players[V.me].faction];
    if (c.kind) return Object.fromEntries(KIND_IDS.map((k) => [k, k === c.kind ? 1 : 0]));
    const o = V.players[c.owner].stats;
    const honesty = Math.max(0.1, Math.min(0.9, per.trust - (o.shown ? (o.lies / o.shown - 0.5) * 0.4 * per.memory : 0)));
    const rep = c.reports[V.me], w = {};
    KIND_IDS.forEach((k) => {
      let p = { elite: 0.25, ambush: 0.25, weak: 0.25, empty: 0.25 }[k];
      p *= c.clue === k ? 0.4 : 0.2;
      p *= c.claim === k ? honesty : (1 - honesty) / 3;
      if (c.rumor) p *= c.rumor === k ? 0.45 : 0.18;
      if (rep) p *= rep.kind === k ? rep.conf : (1 - rep.conf) / 3;
      w[k] = p;
    });
    // 多疑者越看到「空」的跡象，越覺得有詐
    if (per.fearsEmpty && !rep && (c.claim === 'empty' || c.clue === 'empty')) { w.ambush += w.empty * 0.8; w.empty *= 0.2; }
    const sum = KIND_IDS.reduce((a, k) => a + w[k], 0);
    KIND_IDS.forEach((k) => { w[k] /= sum; });
    return w;
  }
  // 兩骰相減：攻方勝（嚴格大於）機率
  const pWin = (d) => { let n = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (d + a > b) n++; return n / 36; };
  function winChance(b, might, awareAmbush) {
    return b.empty + b.weak * pWin(might - KINDS.weak.def) + b.ambush * pWin(might - KINDS.ambush.def - (awareAmbush ? 0 : E.TRAP)) + b.elite * pWin(might - KINDS.elite.def);
  }
  const best = (p, key) => E.freeGens(p).sort((a, b) => p.generals[b][key] - p.generals[a][key])[0];

  function chooseGarrison(V) {
    const me = V.players[V.me], per = PERSONAS[me.faction], id = V.cityId;
    const afford = KIND_IDS.filter((k) => KINDS[k].cost + 80 <= me.grain || k === 'empty');
    const weight = { elite: 0.3, ambush: 0.3, weak: 0.2, empty: 0.15 };
    if (TILES[id].price >= 260) weight.elite += 0.2;
    if (per.bluff > 0.6) weight.empty += 0.12;
    let r = R() * afford.reduce((a, k) => a + weight[k], 0), kind = afford[0];
    for (const k of afford) { r -= weight[k]; if (r <= 0) { kind = k; break; } }
    let claim = kind;
    if (R() < per.bluff) claim = { elite: pick(['weak', 'empty']), ambush: pick(['elite', 'empty', 'weak']), weak: pick(['elite', 'ambush']), empty: pick(['elite', 'elite', 'ambush']) }[kind];
    return { type: 'garrison', kind, claim };
  }

  // V 必須是 engine.viewFor 的結果
  function decide(V) {
    const me = V.players[V.me], per = PERSONAS[me.faction];
    const foes = V.cities.map((c, i) => (c && c.owner !== null && c.owner !== V.me ? i : -1)).filter((i) => i >= 0);
    switch (V.phase) {
      case 'start': {
        const g = me.generals.findIndex((x) => x.captor !== null);
        if (g >= 0 && me.grain > 600) return { type: 'ransom', gen: g };
        for (let i = 0; i < me.cards.length; i++) {
          const k = me.cards[i];
          if (k === 'arrows' && !me.arrows) return { type: 'card', index: i };
          if (k === 'discord') return { type: 'card', index: i, target: V.players.filter((p) => p.id !== V.me).sort((a, b) => E.owned(V, b.id).length - E.owned(V, a.id).length)[0].id };
          const near = foes.filter((id) => { const d = (id - me.pos + 24) % 24; return d >= 1 && d <= 9 && !V.cities[id].kind; });
          if (CARDS[k].target === 'enemyCity' && near.length && (k !== 'fire' || me.grain > 300)) return { type: 'card', index: i, target: near.sort((a, b) => E.toll(V, b) - E.toll(V, a))[0] };
        }
        return { type: 'roll' };
      }
      case 'move': {
        const val = (steps) => {
          const pos = (me.pos + steps) % 24, t = TILES[pos], c = V.cities[pos];
          let v = me.pos + steps >= 24 ? 60 : 0;
          if (t.type !== 'city') v += 60;
          else if (c.owner === null) v += me.grain >= t.price + 100 ? 90 : 0;
          else if (c.owner === V.me) v += 40;
          else { const g = best(me, 'might'); const w = g === undefined ? 0 : winChance(belief(V, pos), me.generals[g].might, false); v += Math.max(-E.toll(V, pos), w * 200 - (1 - w) * 380 + per.attack); }
          return v;
        };
        return { type: 'march', both: val(V.dice[0] + V.dice[1]) > val(V.dice[0]) };
      }
      case 'buy': return { type: me.grain >= TILES[V.cityId].price + 80 ? 'buy' : 'skip' };
      case 'garrison': return V.canKeep && R() < 0.4 ? { type: 'keep' } : chooseGarrison(V);
      case 'enemy': {
        const id = V.cityId, b = belief(V, id), t = E.toll(V, id), g = best(me, 'might'), w = best(me, 'wit');
        const sure = Math.max(...Object.values(b));
        if (!V.scouted && sure < 0.8 && (V.mode === 'class' || me.intel >= 1) && R() < per.scout) return { type: 'scout', correct: R() < 0.7 };
        const rep = V.cities[id].reports[V.me];
        const aware = !!V.cities[id].kind || (rep && rep.kind === 'ambush');
        const fear = me.morale <= 3 ? 150 : 0;
        const opts = [[{ type: 'pay' }, -t]];
        if (g !== undefined) { const p = winChance(b, me.generals[g].might + (me.arrows ? 3 : 0), aware); opts.push([{ type: 'attack', gen: g }, p * 185 - (1 - p) * (2 * t + E.DEFEAT + 80 + fear) + per.attack]); }
        if (w !== undefined && me.intel >= E.PLOY_COST) { const p = E.ployChance(V, V.me, w, id) - b.elite * 0.15; opts.push([{ type: 'ploy', gen: w }, p * 170 - (1 - p) * (t + 50 + fear) - 30]); }
        return opts.sort((x, y) => y[1] - x[1])[0][0];
      }
      case 'rumor': {
        const mine = E.owned(V, V.me).filter((i) => V.cities[i].kind !== 'elite');
        if (mine.length && me.grain > 300 && R() < per.bluff) return { type: 'spread', city: pick(mine), kind: 'elite' };
        return { type: 'listen' };
      }
      case 'prison': return { type: me.morale <= 8 && me.grain >= 300 ? 'feast' : 'skip' };
      case 'recruit': return { type: 'choose', city: pick(E.owned(V, V.me)) };
      default: return { type: 'end' };
    }
  }
  KC.ai = { decide, belief, winChance, PERSONAS };
})();
