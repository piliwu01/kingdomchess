(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const E = KC.engine;
  const { DIRS, BOX } = KC.data;
  const foesOf = (S, u) => {
    const all = E.alive(S, 1 - u.side).filter((v) => !v.tied && !v.locked),
      st = stageOf(S),
      straw = u.side ? all.filter((v) => E.isDummy(v) && E.dist(u, v) <= E.LURE) : [],
      l = straw.length ? straw : st.duel && u.boss ? all.filter((v) => v.leader) : all.filter((v) => v.mode !== 'host'),
      k = l.filter((v) => !v.guise && !v.hid && v.mode !== 'kin'),
      w = u.side ? k.filter((v) => v.robe) : [];
    return w.length ? w : k.length || u.side ? k : l;
  };
  // 變了裝的認不出來；自家兄弟不算敵人
  const stageOf = (S) => KC.data.STAGES.find((s) => s.id === S.stage);
  // 從所有敵人往外算步數，讓電腦會繞路
  function distanceMap(S, u, goals = foesOf(S, u)) {
    if (stageOf(S).river) return S.tiles.map((r, y) => r.map((t, x) => Math.min(99, ...goals.map((v) => E.dist(v, { x, y })))));
    const D = S.tiles.map((r) => r.map(() => 99)), open = [];
    goals.forEach((v) => { D[v.y][v.x] = 0; open.push([v.x, v.y]); });
    while (open.length) {
      const [x, y] = open.shift();
      for (const [dx, dy] of DIRS) {
        const t = E.tile(S, x + dx, y + dy); if (!t || E.terr(t).block || Math.abs(t.h - S.tiles[y][x].h) > E.cls(u).jump) continue;
        const c = D[y][x] + (E.terr(t).cost || 1); if (c < D[y + dy][x + dx]) { D[y + dy][x + dx] = c; open.push([x + dx, y + dy]); }
      }
    }
    return D;
  }
  // 聞到五步內的便當就走過去，其他事都不管
  function lunch(S, u) {
    const feast = S.feast >= S.round && !u.boss && u.mode !== 'guard' && u.mode !== 'kin'; // 天降便當：小兵全都忍不住
    if (!(feast || E.cls(u).greedy || (stageOf(S).hungry || []).includes(u.k)) || u.lost || u.side !== 1 || u.carry) return null;
    const l = E.reach(S, u, BOX.smell).filter((p) => p.cost > 0 && E.tile(S, p.x, p.y).box).sort((a, b) => a.cost - b.cost)[0]; if (!l) return null;
    const ok = E.reach(S, u); let n = l; while (n && !ok.some((p) => p.x === n.x && p.y === n.y)) n = n.from; return n && n.cost > 0 ? { x: n.x, y: n.y } : null;
  }
  // 便當放在這裡，會引來誰
  function lured(S, p) {
    const t = E.tile(S, p.x, p.y), had = t.box;
    t.box = true;
    const l = E.alive(S, 1).filter((u) => !E.isMad(u) && lunch(S, u) && E.reach(S, u, BOX.smell).some((q) => q.x === p.x && q.y === p.y));
    if (!had) delete t.box;
    return l;
  }
  const luck = (S, u, n) => E.rnd({ seed: S.seed ^ (u.id * 7919 + n * 104729 + S.round * 131) }); // 不動到戰局的亂數
  const worth = (v, dmg) => v.guise || v.hid || v.mode === 'kin' ? 0 : (v.robe ? 60 : 0) + Math.min(v.hp, dmg) + (dmg >= v.hp ? 45 : 0) + (v.leader || v.boss ? 10 : 0) + (v.k === 'woodox' ? 18 : 0),
    dull = (S, v) => (v.leader && E.cls(v).bluff && KC.data.STAGES.find((s) => s.id === S.stage).win === 'reach' ? 0.2 : 1) * (stageOf(S).gentle && v.leader ? 0.5 : 1);
  // 濮陽城裡沒人認得曹操，不會特別去打他
  function options(S, u) {
    const out = [], k = E.cls(u).skill;
    if (u.carry) { // 手上有東西就只想著砸
      E.throwTiles(S, u).forEach((p) => {
        const v = E.throwPlan(S, u, p.x, p.y).hits.reduce((n, h) => n + (h.v.side === u.side ? -1.5 : 1) * worth(h.v, h.dmg), 0);
        if (v > 0) out.push({ a: { type: 'throw', x: p.x, y: p.y }, v });
      });
      return out;
    }
    // 黃巾軍打不到人時也會搬樹搬石頭
    if (u.side === 1 && E.cls(u).lift && u.mode !== 'guard') {
      const gap = Math.min(...foesOf(S, u).map((v) => E.dist(u, v)));
      const eager = luck(S, u, 4) < 0.4;
      if (gap >= 1 && gap <= 6) E.liftTiles(S, u).forEach((p) => { if (!E.tile(S, p.x, p.y).box && !E.unitAt(S, p.x, p.y)) out.push({ a: { type: 'lift', x: p.x, y: p.y }, v: eager ? 45 : 14 }); });
    }
    E.attackTiles(S, u).forEach((p) => {
      const v = E.unitAt(S, p.x, p.y);
      if (v && v.side !== u.side && !v.guise && !v.hid && v.mode !== 'kin' && !(stageOf(S).gentle && v.leader && E.cls(u).range[1] > 2)) {
        const r = E.predict(S, u, v);
        out.push({ a: { type: 'attack', x: p.x, y: p.y }, v: stageOf(S).river ? 20 + 40 * luck(S, u, 20 + v.id) : (worth(v, r.dmg) * r.hit * dull(S, v)) / 100 });
      }
    });
    if (u.ki >= E.COST) E.skillTiles(S, u).forEach((p) => {
      const vs = E.skillVictims(S, u, p.x, p.y); if (!vs.length) return; let val = 0;
      vs.forEach((v) => {
        if (k.heal) val += Math.min(k.heal, v.max - v.hp) * 1.1;
        else if (k.haste) val += E.cls(v).atk * 0.8;
        else if (k.charm) val += v.lost || E.isMad(v) || !E.rivalOf(S, v) ? 0 : 60 + E.cls(v).atk * (E.dist(v, E.rivalOf(S, v)) <= 5 ? 1 : 0.4);
        else val += dull(S, v) * worth(v, E.predict(S, u, v, k.power, k.shape === 'area').dmg * (k.hits || 1)) + (k.push ? 8 : 0);
      });
      if (k.charge) val *= 0.7;
      if (k.fire) val += E.skillArea(S, u, p.x, p.y).filter((q) => E.terr(E.tile(S, q.x, q.y)).burn).length * 4;
      if (val > 12) out.push({ a: { type: 'skill', x: p.x, y: p.y }, v: val });
    });
    return out;
  }
  // 被騙走的人往遠離對手的地方跑
  function astray(S, u) {
    if (u.mode === 'kin') return [{ type: 'end' }];
    const foes = E.alive(S, 1 - u.side), p = E.reach(S, u).map((q) => ({ q, d: Math.min(...foes.map((v) => E.dist(v, q))) - (S.tiles[q.y][q.x].fire ? 20 : 0) })).sort((a, b) => b.d - a.d)[0].q;
    return [...(p.cost ? [{ type: 'move', x: p.x, y: p.y }] : []), { type: 'end' }];
  }
  // 轅門射戟：大家都想站到最前面看熱鬧，正好擋住箭
  function gawk(S, u) {
    const L = E.shotLine(S), D = distanceMap(S, u, L.path.filter((p) => !E.unitAt(S, p.x, p.y) || (p.x === u.x && p.y === u.y))), on = L.path.some((p) => p.x === u.x && p.y === u.y);
    if (u.away || on) return [{ type: 'end' }];
    const p = E.reach(S, u).sort((a, b) => D[a.y][a.x] - D[b.y][b.x] || a.cost - b.cost)[0]; return [...(p.cost ? [{ type: 'move', x: p.x, y: p.y }] : []), { type: 'end' }];
  }
  // 不能打架的關卡：湊過來試探、吵鬧
  function pester(S, u) {
    if (u.away) return [{ type: 'end' }]; const huts = []; S.tiles.forEach((r, y) => r.forEach((t, x) => { if (t.k === (stageOf(S).empty ? 'E' : 'U')) huts.push({ x, y }); }));
    const goals = u.k === 'zhangfei' || stageOf(S).empty ? huts : E.alive(S, 0).filter((v) => u.k === 'goose' || v.leader),
      D = distanceMap(S, u, goals),
      p = E.reach(S, u).sort((a, b) => D[a.y][a.x] - D[b.y][b.x] || a.cost - b.cost)[0],
      home = { x: u.x, y: u.y };
    u.x = p.x; u.y = p.y; const near = E.canProbe(S, u); Object.assign(u, home); return [...(p.cost ? [{ type: 'move', x: p.x, y: p.y }] : []), ...(near ? [{ type: 'probe' }] : []), { type: 'end' }];
  }
  // 還沒發現可疑的人：巡邏；靠近變裝的人就盤問
  function patrol(S, u) {
    if (E.cls(u).drunk) return [{ type: 'end' }];
    const R = E.reach(S, u), sus = E.alive(S, 0).filter((v) => v.guise).flatMap((v) => R.filter((p) => E.dist(p, v) <= 2 && p.cost <= 3).map((p) => ({ p, v }))).sort((a, b) => a.p.cost - b.p.cost)[0];
    if (sus) return [...(sus.p.cost ? [{ type: 'move', x: sus.p.x, y: sus.p.y }] : []), { type: 'ask', x: sus.v.x, y: sus.v.y }, { type: 'end' }];
    if (u.mode === 'guard') return [{ type: 'end' }];
    const l = R.filter((p) => p.cost > 0 && p.cost <= 3), p = l[Math.floor(luck(S, u, 5) * l.length)];
    return [...(p ? [{ type: 'move', x: p.x, y: p.y }] : []), { type: 'end' }];
  }
  // 被罵到抓狂：不看火、不管別人，直直衝向罵他的人，打得到就打
  function rage(S, u, id = u.mad) {
    const v = S.units[id], D = distanceMap(S, u, [v]), home = { x: u.x, y: u.y }; let best = null;
    for (const p of E.reach(S, u)) {
      u.x = p.x;
      u.y = p.y;
      const hit = !u.carry && !(S.acted) && E.attackTiles(S, u).some((q) => q.x === v.x && q.y === v.y), s = (hit ? 200 : 0) - D[p.y][p.x] - p.cost * 0.05;
      if (!best || s > best.s) best = { s, p, hit };
    }
    Object.assign(u, home); const at = best.p;
    return [...(at.x !== home.x || at.y !== home.y ? [{ type: 'move', x: at.x, y: at.y }] : []), ...(best.hit ? [{ type: 'attack', x: v.x, y: v.y }] : []), { type: 'end', face: E.dirTo(at, v) }];
  }
  // 走到最想去的格子再做一件事
  function stroll(S, u, score, deed) {
    const home = { x: u.x, y: u.y };
    let best = null;
    for (const p of E.reach(S, u)) { u.x = p.x; u.y = p.y; const s = score(p) - p.cost * 0.05; if (!best || s > best.s) best = { s, p, a: deed() }; }
    Object.assign(u, home);
    return [...(best.p.cost ? [{ type: 'move', x: best.p.x, y: best.p.y }] : []), ...(best.a ? [best.a] : []), { type: 'end' }];
  }
  // 舌戰群儒：湊到講得到話的地方，專挑面子薄的嗆
  const heckle = (S, u) => {
    const pick = () => E.debateTiles(S, u).map((p) => E.unitAt(S, p.x, p.y)).sort((a, b) => a.hp - b.hp)[0], D = distanceMap(S, u);
    return stroll(S, u, (p) => (pick() ? 100 : 0) - D[p.y][p.x] + E.tile(S, p.x, p.y).h, () => { const v = pick(); return v ? { type: 'debate', x: v.x, y: v.y } : null; });
  };
  // 黃忠：湊過去行禮
  const salute = (S, u) => {
    const v = S.units.find((o) => o.k === stageOf(S).talk.who), D = distanceMap(S, u, [v]);
    return stroll(S, u, (p) => (E.canBow(S, u) ? 100 : 0) - Math.abs(D[p.y][p.x] - 2), () => (E.canBow(S, u) ? { type: 'bow' } : null));
  };
  // 侍女：想靠近劉備，又怕被丈母娘看見
  const sneak = (S, u) => {
    if (u.away) return [{ type: 'end' }];
    const g = S.units.find((o) => o.k === stageOf(S).sight), v = S.units.find((o) => o.leader), D = distanceMap(S, u, [v]);
    return stroll(S, u, (p) => (E.dist(p, g) <= E.SIGHT ? -500 : 0) + (E.canProbe(S, u) ? 100 : 0) - D[p.y][p.x], () => (E.canProbe(S, u) && E.dist(u, g) > E.SIGHT ? { type: 'probe' } : null));
  };
  // 第四卷：魯肅想溜、孫權往橋跑、西涼兵吹熄火盆
  const slink = (S, u) => {
    if (u.away) return [{ type: 'end' }];
    const h = S.units.find((v) => v.leader);
    return stroll(S, u, (p) => Math.min(4, E.dist(p, h)) * 2 - Math.max(0, Math.abs(p.x - 5) - 2) * 3, () => null);
  };
  const flee = (S, u) => {
    if (S.round < 2) return [{ type: 'end' }];
    const out = [];
    S.tiles.forEach((r, y) => r.forEach((t, x) => { if (t.k === 'z') out.push({ x, y }); }));
    const D = distanceMap(S, u, out);
    return stroll(S, u, (p) => -D[p.y][p.x], () => null);
  };
  const puff = (S, u) => {
    const st = stageOf(S);
    if (!(st.lamps || st.stars) || !u.side || (u.boss && !st.stars) || u.carry || luck(S, u, 9) > (st.stars ? 0.33 : 0.2)) return null;
    const l = stroll(S, u, () => (E.snuffTiles(S, u).length ? 10 : 0), () => { const p = E.snuffTiles(S, u)[0]; return p ? { type: 'snuff', ...p } : null; });
    return l.some((a) => a.type === 'snuff') ? l : null;
  };
  // 回傳整個回合的行動清單
  function plan(S) {
    if (E.active(S).lost) return astray(S, E.active(S));
    if (E.isMad(E.active(S))) return rage(S, E.active(S));
    const bait = E.active(S).bait; if (bait !== undefined && bait !== null && S.units[bait].hp > 0 && S.units[bait].side !== E.active(S).side) return rage(S, E.active(S), bait); // 稻草人的表情太過分
    if (stageOf(S).debate) return heckle(S, E.active(S));
    if (E.active(S).mode === 'kin' && stageOf(S).talk && stageOf(S).talk.rival) return salute(S, E.active(S));
    if (stageOf(S).valley && E.active(S).boss && !S.lit) return [{ type: 'end' }]; // 躲著不出來
    if (E.active(S).mode === 'host') return slink(S, E.active(S)); if (E.active(S).mode === 'flee') return flee(S, E.active(S)); const blow = puff(S, E.active(S)); if (blow) return blow;
    if (E.active(S).mode === 'kin') return [{ type: 'end' }]; // 二哥都飛走了，不知道該打誰
    const bite = lunch(S, E.active(S)); if (bite) return [{ type: 'move', ...bite, crave: true }, { type: 'end' }];
    if (stageOf(S).sight && E.active(S).side === 1) return sneak(S, E.active(S));
    if (S.peace && E.active(S).side === 1) return S.meter === null ? gawk(S, E.active(S)) : pester(S, E.active(S));
    if (E.active(S).side === 1 && !foesOf(S, E.active(S)).length) return patrol(S, E.active(S));
    if (E.cls(E.active(S)).drunk && luck(S, E.active(S), 6) < 0.4) return [{ type: 'end', drunk: true }]; // 喝醉了，睡過頭
    if (!foesOf(S, E.active(S)).length) return [{ type: 'end' }]; // 援軍還沒到
    const u = E.active(S), D = distanceMap(S, u), foes = foesOf(S, u), home = { x: u.x, y: u.y }, ranged = E.cls(u).range[1] > 2;
    let best = null;
    for (const p of E.reach(S, u)) {
      u.x = p.x; u.y = p.y;
      const near = Math.min(...foes.map((v) => E.dist(u, v)));
      let pos = -D[p.y][p.x] * (u.leader ? 0.4 : 1.7) + S.tiles[p.y][p.x].h * 1.5 - p.cost * 0.05 - (S.tiles[p.y][p.x].fire ? 25 : 0);
      if (ranged) pos += Math.min(near, 4) * 3;
      const st = stageOf(S); if (st.fort !== undefined && u.boss && p.y > st.fort && !foes.some(E.isDummy) && E.alive(S, 0).some((v) => v.leader)) pos -= 90 + 8 * (p.y - st.fort); // 沒有稻草人可打，就縮回城裡
      if (u.leader) pos -= foes.filter((v) => E.dist(u, v) <= 4).length * 9;
      S.charges.forEach((c) => { const by = S.units[c.unit]; if (by.side !== u.side && Math.abs(c.x - p.x) + Math.abs(c.y - p.y) <= 1) pos -= 25; });
      const o = options(S, u).sort((a, b) => b.v - a.v)[0], v = pos + (o ? o.v : 0);
      if (!best || v > best.v) best = { v, p, o };
    }
    u.x = home.x; u.y = home.y;
    // 守將：敵人靠近、自己受傷或只剩兩人前不離開
    if (u.boss && u.mode === 'guard' && stageOf(S).cheer && stageOf(S).cheer.then === 'sleep' && S.cheer < S.top && !(best.o && best.p.cost <= 2)) best = { p: home, o: null }; // 夏侯淵在山下等人下來
    if (u.mode === 'guard' && E.alive(S, u.side).length > 2 && !best.o && u.hp === u.max && Math.min(...foes.map((v) => E.dist(u, v))) > 5) best = { p: home, o: null };
    const list = [];
    if (best.p.x !== home.x || best.p.y !== home.y) list.push({ type: 'move', x: best.p.x, y: best.p.y });
    let jeer = null;
    if (u.side === 1 && !u.carry && !S.units.some((v) => v.side === 0 && E.isMad(v)) && luck(S, u, 1) < (best.o ? 0.2 : 0.7)) { // 打不到人就回嘴，打得到也偶爾忍不住；一半會罵錯
      u.x = best.p.x; u.y = best.p.y; const t = E.tauntTiles(S, u), p = t[Math.floor(luck(S, u, 2) * t.length)];
      if (p) jeer = { type: 'taunt', x: p.x, y: p.y, pick: E.tauntLines(S, u, E.unitAt(S, p.x, p.y)).findIndex((l) => l.ok === luck(S, u, 3) < 0.5) }; u.x = home.x; u.y = home.y;
    }
    if (jeer || best.o) list.push(jeer || best.o.a);
    const at = best.p, close = foes.slice().sort((a, b) => E.dist(at, a) - E.dist(at, b))[0];
    list.push({ type: 'end', face: E.dirTo(at, close) });
    return list;
  }
  KC.ai = { stroll, distanceMap, plan, lured, foesOf };
})();
