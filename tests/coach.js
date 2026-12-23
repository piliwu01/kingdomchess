// 自動試玩用：替我方決定每一關的行動（不進遊戲本體）。rookie 只懂關卡重點，其餘像新手亂打。
(function () {
  const KC = globalThis.KC, E = KC.engine, AI = KC.ai;
  function far(S, u, goals) { // 到目標的步數，會繞路
    const D = S.tiles.map((r) => r.map(() => 99)), q = goals.map((g) => { D[g.y][g.x] = 0; return [g.x, g.y]; });
    while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of KC.data.DIRS) { const t = E.tile(S, x + dx, y + dy); if (!t || E.shut(u, t) || Math.abs(t.h - S.tiles[y][x].h) > E.cls(u).jump) continue; const c = D[y][x] + (E.terr(t).cost || 1); if (c < D[y + dy][x + dx]) { D[y + dy][x + dx] = c; q.push([x + dx, y + dy]); } } } return D;
  }
  const at = (u, p, f) => { const o = { x: u.x, y: u.y }; u.x = p.x; u.y = p.y; const r = f(); Object.assign(u, o); return r; };
  const go = (p, ...l) => [...(p && p.cost ? [{ type: 'move', x: p.x, y: p.y }] : []), ...l, { type: 'end' }];
  function peace(S, u) { // 找一個讓擋路的東西最少的行動
    const L = E.shotLine(S), R = E.reach(S, u), onLine = (p) => p.y === L.from.y && p.x > L.from.x && p.x < L.to.x;
    if (E.cls(u).shoot) { const p = R.find((q) => q.x === L.from.x && q.y === L.from.y); if (p) return go(p, ...(at(u, p, () => E.canShoot(S, u)) ? [{ type: 'shoot' }] : [])); const D = far(S, u, [L.from]); return go(R.sort((a, b) => D[a.y][a.x] - D[b.y][b.x])[0]); }
    let best = null; const D = far(S, u, L.bad.length ? L.bad.flatMap((p) => KC.data.DIRS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }))).filter((p) => E.tile(S, p.x, p.y)) : L.path);
    for (const p of R) {
      const acts = at(u, p, () => [null, ...(u.carry ? E.throwTiles(S, u).filter((q) => !onLine(q)).map((q) => ({ type: 'throw', ...q })) : [...E.attackTiles(S, u).filter((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side; }).map((q) => ({ type: 'attack', ...q })), ...(u.ki >= E.COST && !E.cls(u).skill.heal ? E.skillTiles(S, u).filter((q) => E.skillVictims(S, u, q.x, q.y).length || E.skillBreaks(S, u, q.x, q.y).length).map((q) => ({ type: 'skill', ...q })) : []),
        ...E.liftTiles(S, u).filter((q) => onLine(q) && !E.tile(S, q.x, q.y).box).flatMap((q) => { const v = E.unitAt(S, q.x, q.y); return v ? (v.side ? E.tossTiles(S, u, v).filter((z) => !onLine(z)).slice(0, 4).map((z) => ({ type: 'toss', v: v.id, ...z })) : []) : [{ type: 'lift', ...q }]; })])]);
      for (const a of acts) { const T = JSON.parse(JSON.stringify(S)); T.steady = true; T.events = []; try { if (p.cost) E.act(T, { type: 'move', x: p.x, y: p.y }); if (a) E.act(T, a); } catch { continue; } const s = -E.shotLine(T).bad.length * 20 - (onLine(p) ? 1 : 0) - D[p.y][p.x] * 0.6 + (a ? 0.5 : 0); if (!best || s > best.s) best = { s, p, a }; }
    }
    return go(best.p, ...(best.a ? [best.a] : []));
  }
  // ---- 第二卷 ----
  const seek = (S, u, goals, R) => { const D = far(S, u, goals); return R.slice().sort((a, b) => D[a.y][a.x] + (S.tiles[a.y][a.x].fire ? 4 : 0) - D[b.y][b.x] - (S.tiles[b.y][b.x].fire ? 4 : 0) || a.cost - b.cost)[0]; };
  const spots = (S, k) => S.tiles.flatMap((r, y) => r.flatMap((t, x) => (t.k === k ? [{ x, y }] : [])));
  function calmDown(S, u) { // 疑心、吵鬧：主將降量表，其他人把湊過來的推開
    const st = KC.data.STAGES.find((s) => s.id === S.stage), R = E.reach(S, u), hut = spots(S, 'U'), head = S.units.find((v) => v.leader);
    if (u.leader) { const t = st.thunder && (S.round + 1) % st.thunder === 0 ? seek(S, u, spots(S, 'Z'), R) : R.map((p) => ({ p, d: Math.min(5, ...E.alive(S, 1).map((v) => E.dist(v, p))) + (st.thunder && S.tiles[p.y][p.x].k === 'Z' ? 2 : 0) })).sort((a, b) => b.d - a.d || a.p.cost - b.p.cost)[0].p; return go(t, ...(E.canCower(S, u) ? [{ type: 'cower' }] : [])); }
    let best = null; const val = (T) => T.units.filter((v) => v.side).reduce((n, v) => { const g = v.k === 'zhangfei' ? hut[0] : T.units[head.id]; return n + Math.min(6, E.dist(v, g)) + (v.away || 0) * 3; }, 0);
    for (const p of R) for (const a of at(u, p, () => [null, ...E.attackTiles(S, u).filter((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side; }).map((q) => ({ type: 'attack', ...q })), ...(u.ki >= E.COST ? E.skillTiles(S, u).filter((q) => E.skillVictims(S, u, q.x, q.y).length).map((q) => ({ type: 'skill', ...q })) : [])])) {
      const T = JSON.parse(JSON.stringify(S)); T.events = []; try { if (p.cost) E.act(T, { type: 'move', x: p.x, y: p.y }); if (a) E.act(T, a); } catch { continue; } const near = Math.min(...E.alive(S, 1).map((v) => E.dist(v, p))), s = val(T) - near * 0.3 + (a ? 1 : 0); if (!best || s > best.s) best = { s, p, a };
    } return go(best.p, ...(best.a ? [best.a] : []));
  }
  function second(S, u, base) {
    const st = KC.data.STAGES.find((s) => s.id === S.stage), R = E.reach(S, u), foes = E.alive(S, 1), has = (p, f) => at(u, p, f), rule = st.teach[0];
    if (S.meter !== null) return calmDown(S, u);
    if (rule === 'pass' && u.leader) {
      const E0 = spots(S, 'E'), D = far(S, u, E0), hurt = u.ki >= E.COST && E.alive(S, 0).filter((v) => v !== u && v.max - v.hp > 40)[0]; if (D[u.y][u.x] < 90 && !foes.some((v) => E.dist(v, u) < 3 && v.y >= u.y - 3 && foes.length > 3)) return go(seek(S, u, E0, R));
      const front = E.alive(S, 0).filter((v) => v !== u), p = R.map((q) => ({ q, d: Math.min(6, ...foes.filter((v) => far(S, u, [v])[q.y][q.x] < 90).map((v) => E.dist(v, q))) - Math.min(...front.map((v) => E.dist(v, q)), 9) * 0.4 })).sort((a, b) => b.d - a.d)[0].q;
      if (hurt && has(p, () => E.skillTiles(S, u)).some((q) => q.x === hurt.x && q.y === hurt.y)) return go(p, { type: 'skill', x: hurt.x, y: hurt.y }); return go(p);
    }
    if (rule === 'explain' && u.leader) { const l = R.flatMap((p) => has(p, () => E.bluffTiles(S, u)).map((q) => ({ p, q })))[0]; if (l) { const v = E.unitAt(S, l.q.x, l.q.y); if (E.dist(v, u) < 5) return go(l.p, { type: 'bluff', ...l.q, pick: E.bluffLines(S, u, v).findIndex((o) => o.ok) }); } }
    if (rule === 'guise') { const L = spots(S, 'L'), p = seek(S, u, L.sort((a, b) => E.dist(a, u) - E.dist(b, u)).slice(u.id % 2 && L.length > 1 ? 1 : 0), R), l = R.map((q) => ({ q, t: has(q, () => E.torchTiles(S, u))[0] })).filter((o) => o.t).sort((a, b) => a.q.cost - b.q.cost)[0]; if (l && !u.carry) return go(l.q, { type: 'torch', ...l.t }); if (u.guise) return go(p); }
    if (rule === 'beg' && u.leader) { const p = seek(S, u, spots(S, 'J'), R); if (has(p, () => E.canLeap(S, u))) return go(p, { type: 'leap' }); return go(p, ...(E.canBeg(S, u) ? [{ type: 'beg', pick: E.bluffLines(S, u, u).findIndex((o) => o.ok) }] : [])); }
    if (rule === 'feint' && !u.leader && u.y < 9 && !u.carry) { const p = R.find((q) => q.cost === 0); if (E.within(S, u, 3).filter((v) => !E.isMad(v)).length > 1 && u.hp > u.max * 0.35 && S.tiles[u.y][u.x].h < 3) { const k = S.units.find((v) => v.leader); const b = seek(S, u, [k], R.filter((q) => q.cost)); return [{ type: 'feint' }, ...(b ? [{ type: 'move', x: b.x, y: b.y }] : []), { type: 'end' }]; } if (S.round < 3 && u.hp === u.max && !R.some((q) => has(q, () => E.attackTiles(S, u)).some((z) => { const v = E.unitAt(S, z.x, z.y); return v && v.side; }))) return go(p); }
    if (rule === 'nap' && u.leader) { const p = seek(S, u, spots(S, 'E'), R); if (E.tile(S, p.x, p.y).k === 'E') return go(p); const n = has(p, () => E.within(S, u, 2).length); if (n && has(p, () => E.canNap(S, u))) return go(p, { type: 'nap' }); const a = has(p, () => E.attackTiles(S, u).filter((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side; }))[0]; return go(p, ...(a ? [{ type: 'attack', ...a }] : [])); }
    return base(S);
  }
  // ---- 第三卷 ----
  const best3 = (S, u, score, deed) => { let b = null; for (const p of E.reach(S, u)) { const r = at(u, p, () => [score(p), deed(p)]), s = r[0] - p.cost * 0.05 - (S.tiles[p.y][p.x].fire ? 8 : 0); if (!b || s > b.s) b = { s, p, a: r[1] }; } return go(b.p, ...(b.a ? [b.a] : [])); };
  const speak = (S, u) => { const v = E.talkTo(S, u); return v ? { type: 'talk', pick: E.bluffLines(S, u, v).findIndex((o) => o.ok) } : null; };
  const foesNear = (S, p, r) => E.alive(S, 1).filter((v) => v.mode !== 'kin' && E.dist(v, p) <= r).length;
  function third(S, u, base) {
    const st = KC.data.STAGES.find((s) => s.id === S.stage), rule = st.teach[0], head = S.units.find((v) => v.leader), T = st.talk && S.units.find((v) => v.k === st.talk.to && v.mode === 'kin');
    if (rule === 'roar' && u.leader) { if (E.canRoar(S, u) && foesNear(S, u, E.ROAR) >= 2) return [{ type: 'roar' }, { type: 'end' }]; return best3(S, u, (p) => (E.canRoar(S, u) ? E.within(S, u, E.ROAR).length * 10 : 0) - E.dist(p, { x: 5, y: 4 }) * 3, () => { if (E.canRoar(S, u)) return { type: 'roar' }; const a = E.attackTiles(S, u).find((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side; }); return a ? { type: 'attack', ...a } : null; }); }
    if (rule === 'debate') {
      const hurt = E.cls(u).skill.heal && u.ki >= E.COST && E.alive(S, 0).filter((v) => v.max - v.hp > 45 && E.dist(u, v) <= 3)[0]; if (hurt) return [{ type: 'skill', x: hurt.x, y: hurt.y }, { type: 'end' }];
      const pick = () => E.debateTiles(S, u).map((q) => E.unitAt(S, q.x, q.y)).sort((a, b) => a.hp - b.hp)[0]; return best3(S, u, (p) => (pick() ? 60 : 0) - Math.min(...E.alive(S, 1).map((v) => E.dist(v, p))) - foesNear(S, p, 4) * 3 + E.tile(S, p.x, p.y).h * 2, () => { const v = pick(); return v ? { type: 'debate', x: v.x, y: v.y, pick: E.debateLines(S, u, v).findIndex((o) => o.ok) } : null; });
    }
    if (rule === 'arrows') {
      const l = u.load || [0, 0], s = u.turned ? 1 : 0, full = l[s] >= E.SIDE, done = full && l[1 - s] >= E.SIDE, near = (p) => E.alive(S, 1).filter((v) => E.cls(v).range[1] > 2 && E.dist(v, p) <= 5).length;
      return best3(S, u, (p) => (done || (u.leader && u.hp < u.max * 0.5) ? -near(p) * 5 : -Math.abs(near(p) - (u.leader ? 1 : 2)) * 5 - p.y * 0.2), () => (full && !done ? { type: 'turn' } : u.ki >= E.COST && u.hp < u.max * 0.6 && E.cls(u).skill.heal && E.skillVictims(S, u, u.x, u.y).includes(u) ? { type: 'skill', x: u.x, y: u.y } : !done && E.canDrum(S, u) ? { type: 'drum' } : null));
    }
    if (rule === 'wind') {
      if (S.cheer < S.top) { if (u.leader) return [...(S.tiles[u.y][u.x].k === 'A' ? [{ type: 'pray' }] : go(seek(S, u, spots(S, 'A'), E.reach(S, u))).slice(0, -1)), { type: 'end' }]; }
      else { const p = seek(S, u, spots(S, 'R'), E.reach(S, u)); if (S.tiles[p.y][p.x].k === 'R' && !u.carry) return go(p, { type: 'launch' }); if (!u.leader && !u.carry && !E.alive(S, 0).some((v) => v !== u && !v.leader && !v.carry && E.dist(v, spots(S, 'R')[0]) < E.dist(u, spots(S, 'R')[0]))) return go(p); }
    }
    if (rule === 'plead' && u.leader) {
      if (S.cheer < S.top) return best3(S, u, (p) => (E.talkTo(S, u) ? 60 : 0) - far(S, u, [T])[p.y][p.x] * 2 - foesNear(S, p, 2) * 4, () => speak(S, u));
      return go(seek(S, u, spots(S, 'E'), E.reach(S, u)));
    }
    if (rule === 'grace') { if (u.leader) return best3(S, u, (p) => (E.talkTo(S, u) ? 60 : 0) - E.dist(p, T) * 2 - foesNear(S, p, 2) * 3, () => speak(S, u)); const l = base(S), m = l.find((a) => a.type === 'move'), a = l.find((o) => o.type === 'attack'); if (a && at(u, m || u, () => { const v = E.unitAt(S, a.x, a.y); return v && E.predict(S, u, v).side === 2; }) && base === AI.plan) return l.filter((o) => o !== a); return l; }
    if (rule === 'court') {
      if (u.leader) return best3(S, u, (p) => (E.talkTo(S, u) ? 40 : 0) - Math.abs(E.dist(p, T) - 2) * 3 - E.alive(S, 1).filter((v) => v !== T && !v.away && E.dist(v, p) <= 3).length * 3, () => (S.meter >= S.full - 3 && E.canCower(S, u) ? { type: 'cower' } : speak(S, u) || (E.canCower(S, u) ? { type: 'cower' } : null)));
      let b = null; const val = (Q) => Q.units.filter((v) => v.side && v.hp > 0 && v.mode !== 'kin').reduce((n, v) => n - 14 - E.dist(v, T) * 0.7 + Math.min(4, E.dist(v, head)) + (v.away || 0) * 2, 0) + Q.cheer * 3;
      for (const p of E.reach(S, u)) for (const a of at(u, p, () => [null, ...E.attackTiles(S, u).filter((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side && v !== T; }).map((q) => ({ type: 'attack', ...q })), ...(u.ki >= E.COST && !E.cls(u).skill.heal ? E.skillTiles(S, u).filter((q) => E.skillVictims(S, u, q.x, q.y).length).map((q) => ({ type: 'skill', ...q })) : [])])) {
        const Q = JSON.parse(JSON.stringify(S)); Q.events = []; try { if (p.cost) E.act(Q, { type: 'move', x: p.x, y: p.y }); if (a) E.act(Q, a); } catch { continue; } const s = val(Q) - Math.min(9, ...E.alive(S, 1).filter((v) => v !== T).map((v) => E.dist(v, p))) * 0.3; if (!b || s > b.s) b = { s, p, a };
      } return go(b.p, ...(b.a ? [b.a] : []));
    }
    if (rule === 'shed' && u.leader) { const N0 = spots(S, 'N'), p = N0.length ? seek(S, u, N0, E.reach(S, u)) : best3(S, u, (q) => -E.dist(q, S.ferry) * (foesNear(S, u, 3) ? 1.5 : 1) - foesNear(S, q, 3) * 5, () => null)[0]; if (p.type === 'end') Object.assign(p, { x: u.x, y: u.y, cost: 0 }); else if (p.type) p.cost = 1; if (S.tiles[p.y][p.x].k === 'N') return go(p); return go(p, ...(at(u, p, () => E.canShed(S, u) && foesNear(S, u, 6)) ? [{ type: 'shed' }] : [])); }
    return base(S);
  }
  // ---- 第四卷 ----
  const foeAt = (S, q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side ? v : null; };
  const strike = (S, u, only) => { const l = E.attackTiles(S, u).map((q) => ({ q, v: foeAt(S, q) })).filter((o) => o.v && (!only || only(o.v))).sort((a, b) => (b.v.boss ? 60 : 0) + E.predict(S, u, b.v).dmg - (a.v.boss ? 60 : 0) - E.predict(S, u, a.v).dmg)[0]; return l ? { type: 'attack', ...l.q } : null; };
  const blast = (S, u, only) => { if (u.ki < E.COST) return null; const l = E.skillTiles(S, u).map((q) => ({ q, n: E.skillVictims(S, u, q.x, q.y).filter((v) => v.side && (!only || only(v))).reduce((n, v) => n + 1 + (v.boss ? 2 : 0), 0) })).filter((o) => o.n).sort((a, b) => b.n - a.n)[0]; return l ? { type: 'skill', ...l.q } : null; };
  function fourth(S, u, base) {
    const st = KC.data.STAGES.find((s) => s.id === S.stage), rule = st.teach[0], head = S.units.find((v) => v.leader), boss = S.units.find((v) => v.boss), R = E.reach(S, u);
    if (rule === 'decoy') {
      const inside = boss.y <= st.fort; if (!u.leader) { if (!inside && E.dist(u, boss) <= 7) return best3(S, u, (p) => (strike(S, u) ? 40 : 0) - far(S, u, [boss])[p.y][p.x], () => blast(S, u, (v) => v.boss) || strike(S, u)); if (inside) { const l = best3(S, u, (p) => (strike(S, u, (v) => !v.boss) ? 40 : 0) - Math.abs(p.y - 6) * 2, () => strike(S, u, (v) => !v.boss)); return l; } return base(S); }
      return best3(S, u, (p) => (E.decoyTiles(S, u).length && inside ? 40 - Math.abs(E.dist(p, boss) - 6) * 3 : (strike(S, u) ? 30 : 0) - (inside ? Math.abs(p.y - 6) : far(S, u, [boss])[p.y][p.x])), () => { const d = inside && E.dist(u, boss) <= 8 ? E.decoyTiles(S, u).filter((q) => E.dist(q, boss) <= 7).sort((a, b) => E.dist(b, boss) - E.dist(a, boss))[0] : null; return d ? { type: 'decoy', ...d } : blast(S, u, (v) => !inside || !v.boss) || strike(S, u, (v) => !inside || !v.boss); });
    }
    if (rule === 'light') {
      if (u.leader) return best3(S, u, (p) => (E.litAt(S, p) ? 25 : 0) + (E.dist(p, boss) === 1 ? (E.litAt(S, boss) ? 70 : 10) : 0) - far(S, u, [boss])[p.y][p.x] * (E.litAt(S, u) ? 0.5 : 2), () => { const b = strike(S, u, (v) => v.boss), l = E.lightTiles(S, u)[0]; return b && E.litAt(S, boss) ? blast(S, u, (v) => v.boss) || b : l ? { type: 'light', ...l } : b || strike(S, u); });
      const l = R.flatMap((p) => at(u, p, () => E.lightTiles(S, u)).map((q) => ({ p, q }))).filter((o) => E.dist(o.q, boss) <= 5).sort((a, b) => E.dist(a.q, boss) - E.dist(b.q, boss))[0]; if (l && !E.litAt(S, boss)) return go(l.p, { type: 'light', ...l.q }); return base(S);
    }
    if (rule === 'grip') {
      if (u.leader) { const H = E.hostOf(S), goal = u.hold != null ? spots(S, 'n') : [H], D = far(S, u, goal); return best3(S, u, (p) => -D[p.y][p.x] * 3 + (E.canGrip(S, u) ? 40 : 0) - foesNear(S, p, 1), () => (E.canGrip(S, u) ? { type: 'grip' } : S.meter >= S.full - 5 && E.canCower(S, u) ? { type: 'cower' } : ((u.hold != null || S.meter < S.full * 0.6) && strike(S, u, (v) => v.mode !== 'host')) || (E.canCower(S, u) ? { type: 'cower' } : null))); }
      let b = null; const D = far(S, head, spots(S, 'n')), val = (Q) => Q.units.filter((v) => v.side && v.hp > 0 && v.mode !== 'host').reduce((n, v) => n + Math.min(5, E.dist(v, Q.units[head.id])) + (v.away || 0) * 2 - (D[v.y][v.x] < D[head.y][head.x] && Math.abs(v.x - 5.5) < 2 ? 3 : 0), 0);
      for (const p of R) for (const a of at(u, p, () => [null, ...E.attackTiles(S, u).filter((q) => { const v = foeAt(S, q); return v && v.mode !== 'host'; }).map((q) => ({ type: 'attack', ...q })), ...(u.ki >= E.COST ? E.skillTiles(S, u).filter((q) => E.skillVictims(S, u, q.x, q.y).length).map((q) => ({ type: 'skill', ...q })) : [])])) { const Q = JSON.parse(JSON.stringify(S)); Q.events = []; try { if (p.cost) E.act(Q, { type: 'move', x: p.x, y: p.y }); if (a) E.act(Q, a); } catch { continue; } const s = val(Q) - Math.min(9, ...E.alive(S, 1).map((v) => E.dist(v, p))) * 0.3 - (D[p.y][p.x] === 0 ? 20 : 0); if (!b || s > b.s) b = { s, p, a }; }
      return go(b.p, ...(b.a ? [b.a] : []));
    }
    if (rule === 'wail') {
      const D = far(S, u, [boss]); if (u.leader) return best3(S, u, (p) => (E.canWail(S, u) && E.within(S, u, E.WAIL).length > 1 && E.dist(p, boss) > 1 ? 14 : 0) + (E.dist(p, boss) === 1 ? 60 : 0) - D[p.y][p.x] * 3, () => blast(S, u, (v) => v.boss) || strike(S, u, (v) => v.boss) || (E.canWail(S, u) ? { type: 'wail' } : strike(S, u)));
      return best3(S, u, (p) => (strike(S, u, (v) => v.boss) ? 60 : strike(S, u) ? 12 : 0) - D[p.y][p.x] * 1.5, () => blast(S, u) || strike(S, u));
    }
    if (rule === 'flag') {
      if (u.k === 'fazheng') return best3(S, u, (p) => (E.canFlag(S, u) ? 40 : 0) - foesNear(S, p, 3) * 6 - Math.max(0, E.dist(p, head) - 3), () => { const hurt = u.ki >= E.COST && E.alive(S, 0).filter((v) => v.max - v.hp > 55 && E.dist(u, v) <= 3)[0]; return hurt ? { type: 'skill', x: hurt.x, y: hurt.y } : E.canFlag(S, u) ? { type: 'flag' } : null; });
      if (S.cheer < S.top) return best3(S, u, (p) => (blast(S, u) || strike(S, u) ? 25 : 0) + E.tile(S, p.x, p.y).h * 5 - E.dist(p, S.units.find((v) => v.k === 'fazheng')), () => blast(S, u) || strike(S, u));
      return best3(S, u, (p) => (strike(S, u, (v) => v.boss) ? 60 : strike(S, u) ? 15 : 0) - far(S, u, [boss])[p.y][p.x] * 2 + E.tile(S, p.x, p.y).h, () => blast(S, u, (v) => v.boss) || strike(S, u));
    }
    if (rule === 'dam' && !S.raft) { const l = R.map((p) => ({ p, q: at(u, p, () => E.damTiles(S, u))[0] })).filter((o) => o.q).sort((a, b) => a.p.cost - b.p.cost)[0]; const h = strike(S, u); if (l && !(h && u.leader)) return go(l.p, { type: 'dam', ...l.q }); return best3(S, u, (p) => (blast(S, u) || strike(S, u) ? 25 : 0) + (p.y >= 7 ? 20 : 0), () => blast(S, u) || strike(S, u)); }
    if (rule === 'cover') {
      const Z = spots(S, 'z'), D = far(S, u, Z); if (!u.leader) return best3(S, u, (p) => -D[p.y][p.x] * 3 - foesNear(S, p, 1) * 2, () => strike(S, u));
      return best3(S, u, (p) => (E.canCover(S, u) ? 20 + E.within(S, u, E.GUARD).filter((v) => !E.isMad(v)).length * 6 : 0) - Math.min(...E.alive(S, 0).filter((v) => v !== u).map((v) => E.dist(v, p)), 9), () => (E.canCover(S, u) && u.hp > u.max * 0.2 ? { type: 'cover' } : blast(S, u) || strike(S, u)));
    }
    if (rule === 'splash') {
      const Z = spots(S, 'E'), D = far(S, u, Z); if (u.leader) return best3(S, u, (p) => -(D[p.y][p.x] > 90 ? p.y + 20 : D[p.y][p.x]) * 3 - foesNear(S, p, 1) * 2, () => strike(S, u) || (E.canSplash(S, u) ? { type: 'splash' } : null));
      const h = R.find((p) => at(u, p, () => E.canSplash(S, u))); if (h && E.dist(h, head) <= 4 && S.tiles.flat().filter((t) => t.fire).length > 4 && !E.alive(S, 0).some((v) => v !== u && v.splashed === S.round)) return go(h, { type: 'splash' });
      return best3(S, u, (p) => (blast(S, u) || strike(S, u) ? 30 : 0) - far(S, u, Z)[p.y][p.x] - E.dist(p, head), () => blast(S, u) || strike(S, u));
    }
    return base(S);
  }
  // ---- 第五卷 ----
  const face3 = (S, u, w = 1.7) => (p) => (blast(S, u) || strike(S, u) ? 30 : 0) - w * Math.min(30, ...E.alive(S, 1).filter((v) => !v.tied).map((v) => E.dist(v, p)));
  function fifth(S, u, base) {
    const st = KC.data.STAGES.find((s) => s.id === S.stage), rule = st.teach[0], head = S.units.find((v) => v.leader), boss = S.units.find((v) => v.boss), hit = () => blast(S, u) || strike(S, u), tilesAct = (f, t) => E.reach(S, u).map((p) => ({ p, q: at(u, p, () => E[f](S, u))[0] })).filter((o) => o.q).sort((a, b) => a.p.cost - b.p.cost).map((o) => go(o.p, { type: t, ...o.q }))[0];
    if (rule === 'guide') {
      const Z = spots(S, 'E'), D = far(S, u, Z), crow = (p) => Math.min(...Z.map((z) => E.dist(z, p)));
      if (u.leader) return best3(S, u, (p) => -(D[p.y][p.x] > 90 ? crow(p) + 6 : D[p.y][p.x]) * 3 - foesNear(S, p, 1) * 2, () => strike(S, u));
      if (u.k === 'huangcy') return best3(S, u, (p) => (E.canGuide(S, u) ? 12 : 0) - Math.abs(crow(p) - Math.max(0, crow(head) - 2)) * 2 - E.dist(p, head), () => (E.canGuide(S, u) ? { type: 'guide' } : null));
      return best3(S, u, (p) => (hit() ? 20 : 0) - E.dist(p, head) * 2, hit);
    }
    if (rule === 'pit') {
      if (boss.trap) return best3(S, u, (p) => (strike(S, u, (v) => v.boss) ? 60 : 0) - far(S, u, [boss])[p.y][p.x] * 2, () => blast(S, u, (v) => v.boss) || strike(S, u, (v) => v.boss) || hit());
      const digger = (S.units.filter((v) => !v.side && v.hp > 0).sort((a, b) => E.dist(a, boss) - E.dist(b, boss))[0] === u || u.leader) && S.tiles.flat().filter((t) => t.k === '4').length < 3;
      return best3(S, u, (p) => (digger ? (E.pitTiles(S, u).length ? 26 : 0) : strike(S, u, (v) => !v.boss) ? 26 : 0) - Math.abs(E.dist(p, boss) - (digger ? 3 : 4)) - (u.leader ? foesNear(S, p, 2) * 6 : 0), () => { const q = E.pitTiles(S, u).filter((a) => E.dist(a, boss) < E.dist(u, boss)).sort((a, b) => E.dist(a, boss) - E.dist(b, boss))[0]; return digger && q ? { type: 'pit', ...q } : blast(S, u, (v) => !v.boss) || strike(S, u, (v) => !v.boss) || hit(); });
    }
    if (rule === 'untie') {
      if (boss.tied) { const l = tilesAct('untieTiles', 'untie'); if (l) return l; return best3(S, u, (p) => -far(S, u, [boss])[p.y][p.x] * 3, hit); }
      return best3(S, u, (p) => (strike(S, u, (v) => v.boss) ? 50 : hit() ? 24 : 0) - far(S, u, [boss])[p.y][p.x] * (u.leader ? 0.4 : 1.2) - (u.leader ? foesNear(S, p, 2) * 8 : 0), () => blast(S, u, (v) => v.boss) || strike(S, u, (v) => v.boss) || hit());
    }
    if (rule === 'dare' && u.leader) {
      const kid = () => E.dareTiles(S, u).map((q) => ({ q, v: E.unitAt(S, q.x, q.y) })).sort((a, b) => (a.v.boss ? 500 : a.v.hp) - (b.v.boss ? 500 : b.v.hp))[0];
      const near = strike(S, u); if (!near && kid()) return [{ type: 'dare', ...kid().q }]; return best3(S, u, (p) => (strike(S, u) ? 40 : E.dareTiles(S, u).length ? 25 : 0) - foesNear(S, p, 2) * 3 - E.dist(p, boss) * 0.5, hit);
    }
    if (rule === 'qin') {
      if (u.leader) { const q = spots(S, '6')[0]; return go(u.x === q.x && u.y === q.y ? E.reach(S, u).find((p) => !p.cost) : seek(S, u, [q], E.reach(S, u)), ...(S.meter >= S.full - 4 ? [{ type: 'cower' }] : E.reach(S, u).some((p) => p.x === q.x && p.y === q.y) && at(u, q, () => E.canQin(S, u)) ? [{ type: 'qin' }] : [])); }
      const E2 = spots(S, 'E'); return best3(S, u, (p) => (E.canSweep(S, u) ? 20 * E.within(S, u, E.SWEEP).filter((v) => !v.away).length : 0) - E.dist(p, E2[0]) * 2, () => (E.canSweep(S, u) ? { type: 'sweep' } : null));
    }
    if (rule === 'twist') {
      const D = far(S, u, spots(S, 'z')); if (u.k === 'woodox') return best3(S, u, (p) => -D[p.y][p.x] * 3 + (D[p.y][p.x] === 0 ? 50 : 0) - foesNear(S, p, 1) * 2, () => (E.canTwist(S, u) ? { type: 'twist' } : hit()));
      return best3(S, u, face3(S, u), hit);
    }
    if (rule === 'gift') {
      const f = !S.lit && tilesAct('fuseTiles', 'fuse'); if (f) return f;
      if (S.lit) return best3(S, u, (p) => (strike(S, u, (v) => v.boss) ? 60 : hit() ? 20 : 0) - Math.min(20, E.dist(p, boss)) * 1.5 - (S.tiles[p.y][p.x].fire ? 25 : 0), () => blast(S, u, (v) => v.boss) || strike(S, u, (v) => v.boss) || hit());
      const keg = spots(S, '5'); if (u.leader) return best3(S, u, (p) => (E.giftTiles(S, u).length ? 30 : 0) - Math.abs(p.y - 8) * 3 - foesNear(S, p, 2) * 4, () => { const g = E.giftTiles(S, u)[0]; return g ? { type: 'gift', ...g } : hit(); });
      return best3(S, u, (p) => (hit() ? 12 : 0) - Math.min(...keg.map((k) => E.dist(k, p))) * 3 - Math.max(0, 7 - p.y) * 6, hit);
    }
    if (rule === 'oil') {
      const l = E.reach(S, u).map((p) => ({ p, q: at(u, p, () => E.oilTiles(S, u)).sort((a, b) => (E.tile(S, a.x, a.y).k === '9' ? 0 : 1) - (E.tile(S, b.x, b.y).k === '9' ? 0 : 1))[0] })).filter((o) => o.q).sort((a, b) => (E.tile(S, a.q.x, a.q.y).k === '9' ? 0 : 9) + a.p.cost - (E.tile(S, b.q.x, b.q.y).k === '9' ? 0 : 9) - b.p.cost)[0];
      const dark = l && E.tile(S, l.q.x, l.q.y).k === '9'; if (l && (dark || u.leader || !strike(S, u))) return go(l.p, { type: 'oil', ...l.q }); return best3(S, u, face3(S, u, u.leader ? -1 : 1), hit);
    }
    return base(S);
  }
  function plan(S, base = AI.plan) {
    const u = E.active(S); if (u.side || E.isMad(u)) return AI.plan(S); const st = KC.data.STAGES.find((s) => s.id === S.stage), R = E.reach(S, u);
    if (st.vol === 2) return second(S, u, base); if (st.vol === 3) return third(S, u, base); if (st.vol === 4) return fourth(S, u, base); if (st.vol === 5) return fifth(S, u, base);
    if (S.peace) return peace(S, u);
    const gates = st.teach.includes('flood') && !u.carry ? R.filter((p) => at(u, p, () => E.gateTiles(S, u)).length) : [];
    if (gates.length) { const p = gates.sort((a, b) => a.cost - b.cost)[0]; return go(p, { type: 'gate', ...at(u, p, () => E.gateTiles(S, u))[0] }); }
    if (st.win === 'reach' && u.leader) { const D = far(S, u, [{ x: S.tiles[0].findIndex((t) => t.k === 'E'), y: 0 }]), p = R.sort((a, b) => D[a.y][a.x] + (S.tiles[a.y][a.x].fire ? 3 : 0) - D[b.y][b.x] - (S.tiles[b.y][b.x].fire ? 3 : 0))[0], b = at(u, p, () => E.bluffTiles(S, u)).map((q) => E.unitAt(S, q.x, q.y)).sort((a, c) => E.cls(c).atk - E.cls(a).atk || E.dist(p, a) - E.dist(p, c))[0]; return go(p, ...(b ? [{ type: 'bluff', x: b.x, y: b.y, pick: at(u, p, () => E.bluffLines(S, u, b)).findIndex((l) => l.ok) }] : [])); }
    if (u.k === 'diaochan' && E.alive(S, 1).length > 1) { const foes = E.alive(S, 1), run = (p) => Math.min(...foes.map((v) => E.dist(p, v))); if (u.ki >= E.COST) { const l = R.flatMap((p) => at(u, p, () => E.skillTiles(S, u).filter((q) => { const v = E.unitAt(S, q.x, q.y); return v && v.side && !E.isMad(v) && E.rivalOf(S, v); })).map((q) => ({ p, q, v: E.unitAt(S, q.x, q.y) }))).sort((a, b) => (b.v.k === 'lvbu') - (a.v.k === 'lvbu') || run(b.p) - run(a.p))[0]; if (l) return go(l.p, { type: 'skill', x: l.q.x, y: l.q.y }); } return go(R.sort((a, b) => run(b) - run(a))[0]); }
    const boss = E.alive(S, 1).find((v) => E.cls(v).aloof);
    if (boss && E.cls(u).stack && !E.tower(u) && !u.carry && !u.leader) { const l = R.flatMap((p) => at(u, p, () => E.stackTiles(S, u)).map((q) => ({ p, q, n: E.tower(E.unitAt(S, q.x, q.y)) }))).sort((a, b) => b.n - a.n || a.p.cost - b.p.cost)[0]; if (l && E.unitAt(S, l.q.x, l.q.y).k !== 'liubei') return go(l.p, { type: 'stack', x: l.q.x, y: l.q.y }); }
    if (boss && E.tower(u) && base !== AI.plan) return AI.plan(S);
    return base(S);
  }
  KC.coach = { plan };
})();
