(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const { TILES, KINDS, KIND_IDS, FACTIONS, CARDS, DESTINIES, REGIONS } = KC.data;
  const N = TILES.length;
  const MAX_MORALE = 12, MAX_INTEL = 6, MAX_HAND = 3, PLOY_COST = 2, RANSOM = 150, TRAP = 4, DEFEAT = 100, LOOT = 50;

  // ---- 亂數（種子存在 state，局面可重現）----
  function rnd(S) {
    S.seed = (S.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const die = (S) => 1 + Math.floor(rnd(S) * 6);
  const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];

  function create({ seats, mode = 'fun', seed = 1 }) {
    const S = {
      seed: seed | 0, mode, round: 1, maxRounds: mode === 'class' ? 8 : 12, turn: 0, phase: 'start',
      dice: null, cityId: null, scouted: false, canKeep: false, over: false, timeUp: false, events: [],
      cities: TILES.map((t) => (t.type === 'city' ? { owner: null, kind: null, claim: null, clue: null, rumor: null, known: {}, reports: {} } : null)),
    };
    const dest = Object.keys(DESTINIES);
    S.players = seats.map((seat, i) => {
      const f = FACTIONS[seat.faction];
      return {
        id: i, faction: seat.faction, human: !!seat.human, name: seat.name || f.name, pos: 0,
        grain: 1500, morale: 10, intel: 3, cards: [], arrows: false, vassalOf: null,
        destiny: dest.splice(Math.floor(rnd(S) * dest.length), 1)[0],
        generals: f.generals.map((g) => ({ ...g, captor: null, until: 0 })),
        // lies／shown 是眾所皆知的信用紀錄
        stats: { lies: 0, shown: 0, wins: 0, losses: 0, ploys: 0, emptyPaid: 0, exposed: 0, fooled: 0, fooledGrain: 0, tribute: 0 },
      };
    });
    return S;
  }

  const emit = (S, t, d = {}) => S.events.push({ t, ...d });
  const cur = (S) => S.players[S.turn];
  const owned = (S, pid) => S.cities.map((c, i) => (c && c.owner === pid ? i : -1)).filter((i) => i >= 0);
  const fullRegions = (S, pid) => REGIONS.map((_, r) => r).filter((r) => TILES.every((t, i) => t.region !== r || S.cities[i].owner === pid));
  function toll(S, id) {
    const c = S.cities[id];
    if (c.owner === null) return 0;
    const full = fullRegions(S, c.owner).includes(TILES[id].region);
    return Math.round((TILES[id].toll * KINDS[c.claim].mult * (full ? 1.5 : 1)) / 5) * 5;
  }
  const morale = (p, d) => { p.morale = Math.max(0, Math.min(MAX_MORALE, p.morale + d)); };
  const ployChance = (S, pid, g, id) => {
    const w = S.players[pid].generals[g].wit, m = S.players[S.cities[id].owner].morale;
    return Math.max(0.1, Math.min(0.8, w * 0.05 + (10 - m) * 0.05));
  };
  const freeGens = (p) => p.generals.map((g, i) => (g.captor === null ? i : -1)).filter((i) => i >= 0);

  function setGarrison(S, id, kind, claim) {
    const c = S.cities[id];
    c.kind = kind; c.claim = claim; c.known = {}; c.reports = {}; c.rumor = null;
    c.clue = rnd(S) < 0.4 ? kind : pick(S, KIND_IDS.filter((k) => k !== kind));
  }
  function transfer(S, id, to) { S.cities[id].owner = to; }

  // 糧草或士氣崩潰 → 附庸（不出局）
  function collapse(S, p, by) {
    if (p.grain >= 0 && p.morale > 0) return;
    const why = p.morale <= 0 ? '軍心潰散' : '糧草耗盡';
    let lord = by !== undefined && by !== null && by !== p.id ? by : null;
    if (lord === null) lord = S.players.filter((q) => q.id !== p.id).sort((a, b) => owned(S, b.id).length - owned(S, a.id).length)[0].id;
    const again = p.vassalOf !== null;
    // 避免互為附庸
    if (S.players[lord].vassalOf === p.id) S.players[lord].vassalOf = null;
    p.vassalOf = lord;
    let lost = null;
    if (again) {
      const mine = owned(S, p.id).sort((a, b) => TILES[a].price - TILES[b].price);
      if (mine.length) { lost = mine[0]; transfer(S, lost, lord); }
    }
    p.grain = Math.max(p.grain, 300); p.morale = Math.max(p.morale, 5);
    emit(S, 'vassal', { p: p.id, lord, why, lost });
  }

  function harvest(S, p, landed) {
    const mine = owned(S, p.id);
    const income = 200 + mine.length * 60 + (landed ? 100 : 0);
    const upkeep = mine.reduce((a, i) => a + KINDS[S.cities[i].kind].upkeep, 0);
    const net = income - upkeep;
    const tax = p.vassalOf !== null && net > 0 ? Math.round(net * 0.3) : 0;
    p.grain += net - tax;
    if (tax) S.players[p.vassalOf].grain += tax;
    p.intel = Math.min(MAX_INTEL, p.intel + 1);
    // 只公開收成；軍餉會洩漏守軍，僅本人可見
    emit(S, 'harvest', { p: p.id });
    emit(S, 'harvestDetail', { p: p.id, to: p.id, income, upkeep, tax });
    collapse(S, p);
  }

  function arrive(S) {
    const p = cur(S), t = TILES[p.pos], c = S.cities[p.pos];
    S.scouted = false; S.canKeep = false; S.cityId = null;
    if (t.type === 'city') {
      S.cityId = p.pos;
      if (c.owner === null) S.phase = 'buy';
      else if (c.owner === p.id) { S.phase = 'garrison'; S.canKeep = true; } else S.phase = 'enemy';
    } else if (t.type === 'brocade') {
      const k = pick(S, Object.keys(CARDS));
      if (p.cards.length < MAX_HAND) { p.cards.push(k); emit(S, 'drew', { p: p.id }); emit(S, 'drewDetail', { p: p.id, to: p.id, card: k }); }
      else { p.grain += 100; emit(S, 'handFull', { p: p.id }); }
      S.phase = 'done';
    } else if (t.type === 'beacon') {
      p.intel = Math.min(MAX_INTEL, p.intel + 2); emit(S, 'beacon', { p: p.id }); S.phase = 'done';
    } else if (t.type === 'rumor') S.phase = 'rumor';
    else if (t.type === 'prison') {
      const back = p.generals.filter((g) => g.captor !== null);
      back.forEach((g) => { g.captor = null; });
      if (back.length) emit(S, 'freed', { p: p.id, names: back.map((g) => g.name) });
      S.phase = 'prison';
    } else if (t.type === 'recruit') {
      morale(p, 1); emit(S, 'recruit', { p: p.id });
      S.phase = owned(S, p.id).length ? 'recruit' : 'done';
    } else S.phase = 'done';
  }

  function payToll(S, p, id, times = 1) {
    const c = S.cities[id], o = S.players[c.owner], due = toll(S, id) * times;
    const paid = Math.min(due, Math.max(0, p.grain));
    p.grain -= due; o.grain += paid; o.stats.tribute += paid;
    return { due, paid };
  }

  function requireThat(ok, msg) { if (!ok) throw new Error(msg); }

  const ACTIONS = {
    start: {
      roll(S) { S.dice = [die(S), die(S)]; emit(S, 'roll', { p: S.turn, open: S.dice[0] }); S.phase = 'move'; },
      ransom(S, a) {
        const p = cur(S), g = p.generals[a.gen];
        requireThat(g && g.captor !== null && p.grain >= RANSOM, '無法贖回');
        p.grain -= RANSOM; S.players[g.captor].grain += RANSOM; g.captor = null;
        emit(S, 'ransom', { p: p.id, name: g.name });
      },
      card(S, a) {
        const p = cur(S), k = p.cards[a.index];
        requireThat(k, '沒有這張錦囊');
        const tgt = CARDS[k].target;
        if (tgt === 'player') requireThat(S.players[a.target] && a.target !== p.id, '請指定對手');
        if (tgt === 'enemyCity') requireThat(S.cities[a.target] && ![null, p.id].includes(S.cities[a.target].owner), '請指定敵城');
        if (k === 'arrows') requireThat(!p.arrows, '已備好箭矢');
        p.cards.splice(a.index, 1);
        if (k === 'arrows') { p.arrows = true; emit(S, 'arrows', { p: p.id }); }
        if (k === 'discord') { const q = S.players[a.target]; morale(q, -2); emit(S, 'discord', { p: p.id, target: q.id }); collapse(S, q, p.id); }
        if (k === 'insight') { S.cities[a.target].known[p.id] = true; emit(S, 'insight', { p: p.id }); emit(S, 'insightDetail', { p: p.id, to: p.id, city: a.target, kind: S.cities[a.target].kind }); }
        if (k === 'fire') {
          if (rnd(S) < 0.25) { p.grain -= 100; emit(S, 'fireFail', { p: p.id }); collapse(S, p); }
          else { const c = S.cities[a.target]; c.kind = 'weak'; c.known = Object.fromEntries(S.players.map((q) => [q.id, true])); c.reports = {}; c.clue = 'weak'; p.stats.ploys++; emit(S, 'fire', { p: p.id, city: a.target }); }
        }
      },
    },
    move: {
      march(S, a) {
        const p = cur(S), steps = a.both ? S.dice[0] + S.dice[1] : S.dice[0], from = p.pos;
        p.pos = (from + steps) % N;
        emit(S, 'move', { p: p.id, from, steps });
        if (from + steps >= N) harvest(S, p, p.pos === 0);
        arrive(S);
      },
    },
    buy: {
      buy(S) {
        const p = cur(S), id = S.cityId;
        requireThat(p.grain >= TILES[id].price, '糧草不足');
        p.grain -= TILES[id].price; transfer(S, id, p.id); setGarrison(S, id, 'empty', 'empty');
        emit(S, 'buy', { p: p.id, city: id }); S.phase = 'garrison'; S.canKeep = false;
      },
      skip(S) { S.phase = 'done'; },
    },
    garrison: {
      garrison(S, a) {
        const p = cur(S), id = S.cityId, c = S.cities[id];
        requireThat(KINDS[a.kind] && KINDS[a.claim], '請選擇守軍與喊話');
        const cost = S.canKeep && a.kind === c.kind ? 0 : KINDS[a.kind].cost;
        requireThat(p.grain >= cost, '糧草不足');
        p.grain -= cost; setGarrison(S, id, a.kind, a.claim);
        emit(S, 'claim', { p: p.id, city: id, claim: a.claim }); S.phase = 'done';
      },
      keep(S) { requireThat(S.canKeep, '必須先布防'); S.phase = 'done'; },
    },
    enemy: {
      pay(S) {
        const p = cur(S), id = S.cityId, c = S.cities[id], o = S.players[c.owner];
        const { due, paid } = payToll(S, p, id);
        if (c.kind === 'empty') o.stats.emptyPaid++;
        if (KINDS[c.kind].def < KINDS[c.claim].def) { p.stats.fooled++; p.stats.fooledGrain += paid; }
        emit(S, 'pay', { p: p.id, city: id, owner: o.id, amount: due }); collapse(S, p, o.id); S.phase = 'done';
      },
      // 課堂模式傳入 correct；娛樂模式花 1 點情報
      scout(S, a) {
        const p = cur(S), c = S.cities[S.cityId];
        requireThat(!S.scouted, '本回合已偵查');
        let conf;
        if (S.mode === 'class') conf = a.correct ? 1 : 0.5;
        else {
          requireThat(p.intel >= 1, '情報點不足'); p.intel--;
          const w = Math.max(0, ...freeGens(p).map((i) => p.generals[i].wit)); conf = 0.6 + w * 0.05;
        }
        const kind = rnd(S) < conf ? c.kind : pick(S, KIND_IDS.filter((k) => k !== c.kind));
        c.reports[p.id] = { kind, conf }; if (conf === 1) c.known[p.id] = true;
        S.scouted = true;
        emit(S, 'scout', { p: p.id, city: S.cityId }); emit(S, 'report', { p: p.id, to: p.id, city: S.cityId, kind, conf });
      },
      attack(S, a) {
        const p = cur(S), id = S.cityId, c = S.cities[id], o = S.players[c.owner], g = p.generals[a.gen];
        requireThat(g && g.captor === null, '武將無法出戰');
        const { kind, claim } = c, K = KINDS[kind];
        const rep = c.reports[p.id];
        const aware = c.known[p.id] || (rep && rep.kind === 'ambush');
        const trapped = kind === 'ambush' && !aware;
        const atkDie = die(S), defDie = die(S);
        const atk = g.might + atkDie + (p.arrows ? 3 : 0) - (trapped ? TRAP : 0), def = K.def + defDie;
        p.arrows = false;
        const win = kind === 'empty' || atk > def, lie = kind !== claim;
        o.stats.shown++; if (lie) o.stats.lies++;
        const e = { p: p.id, owner: o.id, city: id, gen: g.name, kind, claim, trapped, atkDie, defDie, atk, def, win, lie };
        if (win) {
          p.stats.wins++; if (lie) p.stats.exposed++;
          morale(p, 1); morale(o, lie ? -2 : -1); p.grain += LOOT;
          transfer(S, id, p.id); setGarrison(S, id, 'empty', 'empty');
          if (p.vassalOf === o.id) { p.vassalOf = null; e.freed = true; }
          emit(S, 'battle', e); collapse(S, o, p.id); S.phase = 'garrison'; S.canKeep = false;
        } else {
          p.stats.losses++; morale(p, -2); morale(o, 1); p.grain -= DEFEAT;
          e.toll = payToll(S, p, id, 2).due;
          if (def - atk >= 4) { g.captor = o.id; g.until = S.round + 3; e.captured = true; }
          c.known = Object.fromEntries(S.players.map((q) => [q.id, true])); // 交戰後守軍曝光，直到重新布防
          emit(S, 'battle', e); collapse(S, p, o.id); S.phase = 'done';
        }
      },
      ploy(S, a) {
        const p = cur(S), id = S.cityId, c = S.cities[id], o = S.players[c.owner], g = p.generals[a.gen];
        requireThat(g && g.captor === null, '武將無法用計'); requireThat(p.intel >= PLOY_COST, '情報點不足');
        p.intel -= PLOY_COST;
        const win = rnd(S) < Math.max(0.05, ployChance(S, p.id, a.gen, id) - (c.kind === 'elite' ? 0.15 : 0));
        const e = { p: p.id, owner: o.id, city: id, gen: g.name, win };
        if (win) {
          p.stats.ploys++; morale(o, -1); transfer(S, id, p.id); c.known = {}; c.reports = {};
          if (p.vassalOf === o.id) { p.vassalOf = null; e.freed = true; }
          emit(S, 'ploy', e); collapse(S, o, p.id); S.phase = 'garrison'; S.canKeep = true;
        } else { morale(p, -1); e.toll = payToll(S, p, id).due; emit(S, 'ploy', e); collapse(S, p, o.id); S.phase = 'done'; }
      },
    },
    rumor: {
      listen(S) {
        const ids = S.cities.map((c, i) => (c && c.owner !== null ? i : -1)).filter((i) => i >= 0);
        if (ids.length) { const id = pick(S, ids), c = S.cities[id]; const kind = rnd(S) < 0.6 ? c.kind : pick(S, KIND_IDS); c.rumor = kind; emit(S, 'rumor', { city: id, kind }); }
        else emit(S, 'quiet');
        S.phase = 'done';
      },
      spread(S, a) {
        const p = cur(S), c = S.cities[a.city];
        requireThat(p.grain >= 50 && c && c.owner !== null && KINDS[a.kind], '無法造謠');
        p.grain -= 50; c.rumor = a.kind; emit(S, 'rumor', { city: a.city, kind: a.kind }); S.phase = 'done';
      },
    },
    prison: {
      feast(S) { const p = cur(S); requireThat(p.grain >= 100, '糧草不足'); p.grain -= 100; morale(p, 2); emit(S, 'feast', { p: p.id }); S.phase = 'done'; },
      skip(S) { S.phase = 'done'; },
    },
    recruit: {
      choose(S, a) { requireThat(S.cities[a.city] && S.cities[a.city].owner === S.turn, '請選自己的城'); S.cityId = a.city; S.phase = 'garrison'; S.canKeep = true; },
      skip(S) { S.phase = 'done'; },
    },
    done: {
      end(S) {
        S.dice = null; S.cityId = null; S.turn++;
        if (S.turn >= S.players.length) {
          S.turn = 0;
          if (S.round >= S.maxRounds || S.timeUp) { S.over = true; S.phase = 'over'; emit(S, 'over'); return; }
          S.round++; emit(S, 'round', { round: S.round });
        }
        S.phase = 'start';
        const p = cur(S);
        p.generals.forEach((g) => { if (g.captor !== null && S.round >= g.until) { g.captor = null; emit(S, 'escaped', { p: p.id, name: g.name }); } });
      },
    },
  };

  // 就地更新 state，回傳本次事件。非法行動會丟出 Error，且不改動局面。
  function act(S, a) {
    const fn = ACTIONS[S.phase] && ACTIONS[S.phase][a.type];
    if (!fn) throw new Error(`階段 ${S.phase} 不能執行 ${a.type}`);
    S.events = [];
    fn(S, a);
    return S.events;
  }

  // 只留下該玩家有權知道的資訊；AI 只能透過這裡看局面
  function viewFor(S, pid) {
    const V = JSON.parse(JSON.stringify(S));
    V.me = pid; delete V.seed; V.events = V.events.filter((e) => e.to === undefined || e.to === pid);
    V.cities.forEach((c) => {
      if (!c || c.owner === null) return;
      if (c.owner !== pid && !c.known[pid]) c.kind = null;
      c.reports = c.reports[pid] ? { [pid]: c.reports[pid] } : {};
      c.known = c.known[pid] ? { [pid]: true } : {};
    });
    V.players.forEach((p) => {
      if (p.id === pid) return;
      p.destiny = null; p.cards = p.cards.map(() => null);
      p.stats = { lies: p.stats.lies, shown: p.stats.shown };
    });
    if (V.dice && V.turn !== pid) V.dice[1] = null;
    return V;
  }

  function destinyMet(S, p) {
    const s = p.stats;
    return { fire: s.ploys >= 2, empty: s.emptyPaid >= 2, region: fullRegions(S, p.id).length > 0, honor: p.morale >= 8 && p.generals.every((g) => g.captor === null), conquer: s.wins >= 3, expose: s.exposed >= 2 }[p.destiny];
  }
  function score(S) {
    return S.players.map((p) => {
      const parts = { cities: owned(S, p.id).length * 60, regions: fullRegions(S, p.id).length * 100, grain: Math.floor(p.grain / 5), morale: p.morale * 15, destiny: destinyMet(S, p) ? 120 : 0 };
      const sum = Object.values(parts).reduce((a, b) => a + b, 0);
      return { id: p.id, parts, vassal: p.vassalOf !== null, total: Math.round(sum * (p.vassalOf !== null ? 0.7 : 1)) };
    }).sort((a, b) => b.total - a.total);
  }

  KC.engine = { create, act, viewFor, score, toll, owned, fullRegions, freeGens, ployChance, destinyMet, PLOY_COST, RANSOM, TRAP, DEFEAT, LOOT, MAX_INTEL, MAX_MORALE };
})();
