(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const { PASSIVE, BOX, SORE, TAUNT, BLUFF, TALK, DEBATE, CLASSES, TERRAIN, STAGES, DIRS, LIFT, TOSS, oddsOf } = KC.data;
  const EASY_HP = 1.3,
    EASY_DMG = 0.7,
    COST = 2,
    MAX_KI = 3,
    FIRE_DMG = 14,
    WEAK = 0.5, AID = 1.3,
    HOT = 1.2,
    COMBO = 3,
    LEVELS = [1, 1.15, 1.3],
    LIFT_RUSH = 50,
    PANIC = 0.5,
    BUMP = 8,
    CRASH = 12,
    SOAK = 30,
    SLIP = 0.25,
    TALL = 0.5,
    ALOOF = 0.5,
    WET = 0.15,
    KIN = 0.35,
    NEED = 3,
    NAP = 2,
    ROAR = 3,
    SIDE = 3,
    SIGHT = 2;
  const FORT = 0.3,
    DARK = 0.5,
    AWAKE = 0.35,
    MEDDLE = 0.35,
    LIT = 2,
    WAIL = 3,
    LURE = 7,
    HIGH = 5,
    SPLASH = 3,
    GUARD = 4,
    FURY = 1.5,
    GUIDE = 3,
    PITS = 4,
    PITDMG = 26,
    HOLE = 1.8,
    TOUGH = 0.6,
    DARE = 5,
    SWEEP = 2,
    TWIST = 2,
    GIFT = 6,
    SHY = 0.35,
    DRY = 2,
    OIL = 2;
  // 第四卷：躲城裡、暗處、精神太好、別人插手、照亮範圍、哭聲、稻草人、旗號高度、潑水、斷後、紅旗

  const CRIT = 0.15, CRIT_DMG = 1.5, BLOCK = 0.15, RAGE = 1.2, SIP = 5, UP = 1.1, ECHO = 0.2, FRESH = 1.2, PAIR = 1.2, SLY = 1.15, FEAST = 15; // 被動

  const EVERY = 3, HONK = 14, GLIDE = 20, LOUD = 3, FRAME = 3, COLD = 2; // 天降怪事：幾輪一件、被鵝撞的傷害、冰上滑多遠

  const LID = 18, PECK = 14, THUD = 16, CRUMB = 10, TREAT = 30, SOUR = 22, STALE = 12, GRUMP = 50, SCRATCH = 20, NUMB = 40, HORN = 0.6, SHAVE = 0.7, STRIDE = 2; // 錦囊卡

  function rnd(S) {
    S.seed = (S.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const emit = (S, t, d) => S.events.push({ t, ...d });
  const inside = (S, x, y) => x >= 0 && y >= 0 && x < S.w && y < S.h;
  const tile = (S, x, y) => (inside(S, x, y) ? S.tiles[y][x] : null);
  const terr = (t) => TERRAIN[t.k];
  const riding = (u) => u.up !== undefined && u.up !== null, tower = (u) => (u.tower ? u.tower.length : 0); // 疊羅漢：up 踩在誰身上，tower 身上有誰
  const stageOf = (S) => STAGES.find((s) => s.id === S.stage);
  const alive = (S, side) => S.units.filter((u) => u.hp > 0 && !u.safe && !riding(u) && (side === undefined || u.side === side));
  const unitAt = (S, x, y) => S.units.find((u) => u.hp > 0 && !u.safe && !riding(u) && u.x === x && u.y === y);
  const active = (S) => S.units[S.active];
  const cls = (u) => CLASSES[u.k];
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  // 由 a 看向 b 的方向（取較長軸）
  function dirTo(a, b) { const dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3; }

  // easy：我方體力較高、敵方傷害較低。rules：開放的玩法，不給就是全部
  const on = (S, r) => !S.rules || S.rules.includes(r);
  function create(stageId, seed = 1, easy = false, rules) {
    const st = STAGES.find((s) => s.id === stageId);
    const tiles = st.map.map((r) => r.match(/../g).map((c) => ({ h: +c[0], k: c[1], fire: 0 })));
    const S = {
      stage: stageId,
      rules,
      easy,
      seed: seed | 0,
      w: tiles[0].length,
      h: tiles.length,
      tiles,
      wind: st.wind,
      round: 1,
      clock: 0,
      charges: [],
      active: null,
      moved: false,
      acted: false,
      prev: null,
      over: false,
      winner: null,
      streak: [0, 0],
      peace: !!st.peace,
      limit: st.limit ? st.limit[easy ? 0 : 1] : 0,
      flood: 0,
      meter: st.meter ? 0 : null,
      full: st.meter ? st.meter.max[easy ? 0 : 1] : 0,
      spur: 0,
      cheer: st.cheer ? 0 : null,
      top: st.cheer ? st.cheer.max[easy ? 0 : 1] : 0,
      saved: 0,
      need: st.save ? st.save[easy ? 0 : 1] : 0,
      events: []
    };
    (st.fires || []).forEach(([x, y]) => { tiles[y][x].fire = 3; });
    if (on(S, 'box')) (st.box || []).forEach(([x, y]) => { tiles[y][x].box = true; });
    const count = {};
    const roster = st.units.filter((u) => !(easy && u[4] === 'extra')); // extra：輕鬆模式不登場
    S.units = roster.map(([k, side, x, y, mode, own], id) => {
      const total = roster.filter((u) => u[0] === k).length, n = (count[k] = (count[k] || 0) + 1);
      const c = CLASSES[k], hp = Math.round(c.hp * (easy && side === 0 ? EASY_HP : 1));
      return {
        id,
        k,
        side,
        x,
        y,
        mode: mode || '',
        name: own || c.name + (total > 1 ? '甲乙丙丁戊己庚辛'[n - 1] : ''),
        hp,
        max: hp,
        ki: 0,
        ct: Math.floor(rnd(S) * 40) + (side ? 0 : 25),
        face: side ? 1 : 3,
        leader: side === 0 && k === st.leader,
        boss: side === 1 && (st.foe === k || (!!own && st.foe === own))
      };
    });
    if (st.ferry) { const p = each(S, (x, y) => tiles[y][x].k === 'N')[0]; tiles[p.y][p.x].k = 'd'; S.ferry = { ...p, round: st.ferry[easy ? 0 : 1] }; }
    if (st.guise) S.units.forEach((u) => { if (!u.side) u.guise = true; });
    if (!st.talk && !st.still) S.units.filter((u) => u.mode === 'kin').forEach((u) => { u.mad = S.units.find((v) => v.leader).id; u.heard = true; }); // 自家兄弟，正在氣頭上
    advance(S);
    return S;
  }

  // 小幫助：連輸時玩家可以選。開打前呼叫一次；拖太久會輸的關卡多給時間，撐到底就贏的關卡不動
  function aid(S) {
    S.aid = true;
    S.units.forEach((u) => { if (u.side === 0) { u.max = u.hp = Math.round(u.max * AID); u.ki = Math.min(3, u.ki + 1); } });
    if (S.meter !== null) S.full = Math.ceil(S.full * AID);
    if (S.limit && stageOf(S).win !== 'last') S.limit += 3;
    return S;
  }

  // ---- 行動順序 ----
  function nextTick(list) { // 回傳下一個到達 100 的項目
    const left = (e) => Math.max(0, Math.ceil((100 - e.ct) / e.speed));
    const n = Math.min(...list.map(left));
    list.forEach((e) => { e.ct += e.speed * n; });
    return list.filter((e) => e.ct >= 100).sort((a, b) => a.pri - b.pri || b.ct - a.ct || a.id - b.id)[0];
  }
  const queue = (S) => [
    ...S.charges.map((c, i) => ({ type: 'charge', id: i, ct: c.ct, speed: c.speed, pri: 0, unit: c.unit })),
    { type: 'clock', id: 0, ct: S.clock, speed: 10, pri: 1 },
    ...alive(S).filter((u) => cls(u).speed && !u.tied).map((u) => ({ type: 'unit', id: u.id, ct: u.ct, speed: cls(u).speed * (1 + 0.25 * tower(u)), pri: 2 })),
  ];
  function advance(S) {
    S.active = null;
    for (let guard = 0; guard < 500 && !S.over; guard++) {
      const q = queue(S), e = nextTick(q);
      q.forEach((x) => { if (x.type === 'charge') S.charges[x.id].ct = x.ct; else if (x.type === 'clock') S.clock = x.ct; else S.units[x.id].ct = x.ct; });
      if (e.type === 'charge') { const c = S.charges.splice(e.id, 1)[0]; if (!riding(S.units[c.unit])) resolveSkill(S, S.units[c.unit], c.x, c.y, c.m); checkEnd(S); }
      else if (e.type === 'clock') {
        S.clock -= 100;
        S.round++;
        fade(S);
        clockwork(S);
        if (S.over) return;
        oddity(S);
        if (S.over) return;
        blaze(S);
        burn(S);
        checkEnd(S);
        if (S.limit && S.round > S.limit && !S.over) { const w = stageOf(S).win === 'last' ? 0 : 1; S.over = true; S.winner = w; emit(S, 'over', { winner: w, late: w === 1 }); }
      }
      else {
        const u = S.units[e.id];
        if (u.hay) { u.hay = false; u.wary = true; u.ct -= 100; emit(S, 'blind', { u: u.id }); continue; } // 頭上蓋著草：少一回合
        if (u.doze) { u.doze = u.cry = u.trap = false; u.ct -= 100; emit(S, 'doze', { u: u.id }); continue; } // 被呼嚕傳染：睡掉一回合
        if (isMad(u) && S.units[u.mad].hp <= 0) calm(S, u); // 罵他的人已經飛走
        u.wary = u.brace = u.locked = false;
        S.fell = S.dared = S.flop = false;
        if (u.sick) { u.sick--; const n = Math.min(STALE, u.hp - 1); if (n > 0) { u.hp -= n; emit(S, 'sick', { u: u.id, dmg: n, hp: u.hp }); } }
        S.active = u.id;
        S.moved = S.acted = S.lifted = false;
        S.prev = null;
        // 仍在準備絕招的人先等招式放完
        u.ki = Math.min(MAX_KI, u.ki + 1); emit(S, 'turn', { u: u.id }); if (has1(u, 'tend')) mend(S, u, mates(S, u), SIP); if (has1(u, 'sip')) mend(S, u, [u], SIP); return;
      }
    }
  }
  function forecast(S, n = 8) {
    const q = queue(S), out = [], hay = new Set(alive(S).filter((u) => u.hay || u.doze).map((u) => u.id));
    if (S.active !== null) { out.push({ type: 'unit', id: S.active }); const me = q.find((x) => x.type === 'unit' && x.id === S.active); if (me) me.ct = Math.min(me.ct, 99) - endCost(S, true); }
    while (out.length < n) {
      const e = nextTick(q); if (!e) break;
      if (e.type === 'clock') { e.ct -= 100; continue; }
      if (e.type === 'unit' && hay.delete(e.id)) { e.ct -= 100; continue; }
      out.push({ type: e.type, id: e.type === 'charge' ? e.unit : e.id });
      if (e.type === 'charge') q.splice(q.indexOf(e), 1); else e.ct -= 100;
    }
    return out;
  }
  // 剛搬起東西的人很快又輪到，免得白白少打一回合
  const endCost = (S, full) => (full || (S.moved && S.acted) ? 100 : S.moved || S.acted ? 80 : 60) - (S.lifted ? LIFT_RUSH : 0);

  // ---- 移動 ----
  const shut = (u, t) => terr(t).block || !!terr(t).sea !== !!cls(u).boat; // 船走江面，人走陸地
  const moveOf = (S, u) => (u.slow ? 1 : u.mode === 'host' ? 2 : (u.carry ? Math.max(2, cls(u).move - 1) : cls(u).move) + (!u.side && cls(u).move && under(S, 'boots') ? STRIDE : 0)); // 扛著東西走得慢
  function reach(S, u, limit = moveOf(S, u)) {
    const key = (x, y) => y * S.w + x, best = { [key(u.x, u.y)]: { x: u.x, y: u.y, cost: 0, from: null } }, open = [best[key(u.x, u.y)]];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost); const c = open.shift();
      for (const [dx, dy] of DIRS) {
        const x = c.x + dx, y = c.y + dy, t = tile(S, x, y); if (!t || shut(u, t)) continue;
        if (Math.abs(t.h - S.tiles[c.y][c.x].h) > cls(u).jump) continue;
        const o = unitAt(S, x, y); if (o && o.side !== u.side && !o.cry) continue; // 大哭的人會讓路
        const cost = c.cost + (S.raft && !u.side && t.k === 'w' ? 1 : terr(t).cost || 1), k = key(x, y);
        if (cost > limit || (best[k] && best[k].cost <= cost)) continue;
        best[k] = { x, y, cost, from: c }; open.push(best[k]);
      }
    }
    return Object.values(best).filter((c) => { const o = unitAt(S, c.x, c.y); return !o || o === u; });
  }
  function pathOf(node) { const p = []; for (let n = node; n; n = n.from) p.unshift([n.x, n.y]); return p; }

  // ---- 瞄準 ----
  function inRange(S, u, x, y, [lo, hi]) {
    const d = Math.abs(u.x - x) + Math.abs(u.y - y), dh = tile(S, u.x, u.y).h - tile(S, x, y).h;
    if (hi <= 2) return d >= lo && d <= hi && Math.abs(dh) <= 2;
    return d >= lo && d <= hi + Math.max(-2, Math.min(2, Math.trunc(dh / 2)));
  }
  function each(S, f) { const o = []; for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (f(x, y)) o.push({ x, y }); return o; }
  const attackTiles = (S, u) => each(S, (x, y) => inRange(S, u, x, y, cls(u).range));
  function skillTiles(S, u) {
    const k = cls(u).skill;
    if (k.shape === 'self') return [{ x: u.x, y: u.y }];
    if (k.shape === 'front3' || k.shape === 'line') return DIRS.map(([dx, dy]) => ({ x: u.x + dx, y: u.y + dy })).filter((p) => inside(S, p.x, p.y));
    return each(S, (x, y) => {
      const d = Math.abs(u.x - x) + Math.abs(u.y - y);
      return k.shape === 'ally' || k.shape === 'area' ? d >= k.range[0] && d <= k.range[1] && !terr(tile(S, x, y)).block : inRange(S, u, x, y, k.range);
    });
  }
  function skillArea(S, u, x, y) {
    const k = cls(u).skill, h = tile(S, u.x, u.y).h;
    const melee = (p) => inside(S, p.x, p.y) && Math.abs(tile(S, p.x, p.y).h - h) <= 2;
    if (k.shape === 'self') return each(S, (a, b) => { const d = Math.abs(a - u.x) + Math.abs(b - u.y); return d <= k.radius && (k.heal || d > 0); });
    if (k.shape === 'front3') { const [dx, dy] = DIRS[dirTo(u, { x, y })]; return [-1, 0, 1].map((s) => ({ x: u.x + dx + dy * s, y: u.y + dy + dx * s })).filter(melee); }
    if (k.shape === 'line') { const [dx, dy] = DIRS[dirTo(u, { x, y })]; return Array.from({ length: k.len }, (_, i) => ({ x: u.x + dx * (i + 1), y: u.y + dy * (i + 1) })).filter(melee); }
    if (k.shape === 'area') return each(S, (a, b) => Math.abs(a - x) + Math.abs(b - y) <= k.radius);
    return [{ x, y }];
  }
  // 絕招會影響到誰
  function skillVictims(S, u, x, y) {
    const k = cls(u).skill, good = k.heal || k.haste;
    return skillArea(S, u, x, y).map((p) => unitAt(S, p.x, p.y)).filter((v) => v && (good ? v.side === u.side : v.side !== u.side) && !(k.haste && v === u));
  }

  // 往前打的絕招會打爛擋路的東西；建築物第一次打壞，第二次才倒
  const skillBreaks = (S, u, x, y) => (['front3', 'line'].includes(cls(u).skill.shape) ? skillArea(S, u, x, y).filter((p) => terr(tile(S, p.x, p.y)).block && !terr(tile(S, p.x, p.y)).fixed) : []);

  // ---- 被動 ----
  const has1 = (u, fx) => { const t = cls(u).trait; return !!t && t.fx === fx && !(PASSIVE[fx].luck && u.side); }; // 靠運氣的只給我方
  const pop = (S, u) => emit(S, 'trait', { u: u.id, fx: cls(u).trait.fx });
  const low = (u) => u.hp * 2 <= u.max;
  const mates = (S, u) => alive(S, u.side).filter((v) => v !== u && dist(u, v) === 1 && !isDummy(v));
  const mend = (S, u, l, n) => {
    l = l.filter((v) => v.hp < v.max);
    if (!l.length) return;
    pop(S, u);
    l.forEach((v) => { const amt = Math.min(n, v.max - v.hp); v.hp += amt; emit(S, 'heal', { u: v.id, amt, hp: v.hp }); });
  };
  const half = (d) => Math.max(1, Math.round(d / 2));
  // 連打 n 下的總傷害；第一次受傷減半的人要扣掉
  const total = (v, d, n = 1) => d * n - (d && has1(v, 'tough') && !v.dented ? d - half(d) : 0);
  // 這一下用得到的被動，給預覽看
  function perks(S, u, v, skill, magic) {
    if (S.peace || v.side === u.side) return []; const p = predict(S, u, v, 1, magic), l = [];
    if (!skill && has1(u, 'crit')) l.push('15% 機率爆擊');
    if (has1(u, 'rage') && low(u)) l.push('受傷發威，攻擊加兩成');
    if (has1(u, 'fresh') && v.hp === v.max) l.push('對方體力全滿，傷害加兩成');
    if (!magic && has1(u, 'high') && p.dh > 0) l.push('站得高，傷害加一成');
    if (!magic && has1(u, 'sly') && p.side) l.push('繞到側背，傷害再加 15%');
    if (has1(v, 'pair') && mates(S, v).length) l.push(`${v.name}有伴，比較耐打`);
    if (has1(v, 'tough') && !v.dented) l.push(`${v.name}第一次受傷減半`);
    if (has1(v, 'echo') && dist(u, v) === 1) l.push(`${v.name}會彈回兩成傷害`);
    return l;
  }
  // ---- 傷害 ----
  // 主將倒下後全軍大亂：攻擊與防禦都剩一半
  const isMad = (u) => u.mad !== undefined && u.mad !== null;
  const chief = (u) => u.leader || u.boss;
  const broken = (S, side) => S.units.some((u) => u.side === side && chief(u)) && !S.units.some((u) => u.side === side && chief(u) && u.hp > 0);
  const atkOf = (S, u) => cls(u).atk * (has1(u, 'rage') && low(u) ? RAGE : 1) * (broken(S, u.side) ? PANIC : 1) * (u.side && under(S, 'barber') ? SHAVE : 1) * (1 + TALL * tower(u)) * (u.boss && S.flood ? 1 - WET * S.flood : 1) * (u.mode === 'kin' ? KIN : 1),
    defOf = (S, u) => cls(u).def * (has1(u, 'pair') && mates(S, u).length ? PAIR : 1) * (broken(S, u.side) ? PANIC : 1) * (isMad(u) ? TAUNT.def : 1) * (u.side && under(S, 'horn') ? HORN : 1);
  const proud = (S, u, v) => (cls(v).aloof && u.side !== v.side && !tower(u) && S.units.some((o) => o.side === u.side && cls(o).stack) ? ALOOF : 1); // 呂布只把疊羅漢放在眼裡；沒人會疊就不算
  // 第四卷：看場合加減的傷害
  const litAt = (S, p) => S.tiles.some((r, y) => r.some((t, x) => t.k === 'k' && dist(p, { x, y }) <= LIT));
  function veil(S, u, v) {
    const st = stageOf(S); let m = 1; if (v.side === u.side) return m;
    if (st.fort !== undefined && v.boss && v.y <= st.fort) m *= FORT;
    if (st.lamps && !litAt(S, v)) m *= DARK;
    if (st.duel && v.boss && !u.leader) m *= MEDDLE; if (st.duel && u.boss) m *= 0.3;
    if (st.cheer && st.cheer.then === 'sleep' && v.boss && S.cheer < S.top) m *= AWAKE;
    if (st.pits && v.boss) m *= v.trap ? HOLE : TOUGH; if (v.tied || v.locked) return 0;
    if (st.dare && v.boss && alive(S, v.side).some((o) => o.k === 'hanson')) m *= TOUGH;
    if (st.dare === u.k && isMad(v)) m *= 1.5; // 氣沖沖跑來，破綻很大
    if (st.stars && v.leader) m *= 0.6; // 大家都護著丞相
    if (st.valley && v.boss && !S.lit) m *= SHY;
    if (u.fury) m *= FURY; if (v.brace) m *= 0.5; return m;
  }
  function sideOf(u, v) { // 0 正面、1 側面、2 背面
    const d = dirTo(v, u), diff = Math.abs(d - v.face); return diff === 0 ? 0 : diff === 2 ? 2 : 1;
  }
  function predict(S, u, v, power = 1, magic = false) {
    const side = sideOf(u, v), dh = tile(S, u.x, u.y).h - tile(S, v.x, v.y).h;
    const mul = magic ? 1 : [1, 1.15, 1.35][side] * (1 + Math.max(-0.3, Math.min(stageOf(S).slope && !u.side ? 0.6 : 0.3, dh * 0.1)));
    const ease = (S.easy && u.side === 1 ? EASY_DMG : 1) * proud(S, u, v) * veil(S, u, v) * (has1(u, 'fresh') && v.hp === v.max ? FRESH : 1) * (!magic && has1(u, 'high') && dh > 0 ? UP : 1) * (!magic && has1(u, 'sly') && side ? SLY : 1);
    const dmg = v.tied || v.locked ? 0 : Math.max(5, Math.round((atkOf(S, u) * power - defOf(S, v)) * mul * ease));
    const hit = Math.min(100, [85, 95, 100][side] - (terr(tile(S, v.x, v.y)).cover || 0));
    return { dmg, hit, side, dh };
  }
  // 答題模式：答錯剩五成，連對三題起加兩成，再乘上題目難度（a.level：0 簡單、1 普通、2 困難）。a.right 沒給就是不用答題
  const forceOf = (S, side, right, level = 0) => (right ? ((S.streak || [0, 0])[side] + 1 >= COMBO ? HOT : 1) * LEVELS[level] : WEAK);
  // 只有真的會造成傷害的出手才看難度；補血、催人、離間和各關的特殊行動不看
  const levels = (S, a, u) => { const k = cls(u).skill; return !S.peace && (['attack', 'throw', 'toss'].includes(a.type) || (a.type === 'skill' && !k.heal && !k.haste && !k.charm)); };
  const scale = (dmg, m) => Math.max(1, Math.round(dmg * m));
  function answer(S, a, u) {
    if (a.right === undefined) return 1;
    const level = levels(S, a, u) ? a.level || 0 : 0, m = forceOf(S, u.side, a.right, level);
    S.streak = S.streak || [0, 0];
    const n = (S.streak[u.side] = a.right ? S.streak[u.side] + 1 : 0);
    if (a.type !== 'taunt') { S.force = { m, side: u.side }; emit(S, 'answer', { u: u.id, right: a.right, n, level, hot: n >= COMBO }); } return m;
  }
  function hurt(S, v, dmg, why, extra = {}) {
    if (v.hp <= 0 || (S.peace && !extra.face)) return;
    if (v.tied || v.locked) { emit(S, 'miss', { u: v.id, text: v.tied ? '已經綁好了' : '推不動！' }); return; }
    if (stageOf(S).pray === v.k && tile(S, v.x, v.y).k === 'A') dmg = Math.max(1, Math.round(dmg / 2));
    /* 祭壇上的燈會護著他 */ if (cls(v).boat) { if (stick(S, v)) return; dmg = Math.max(1, Math.round(dmg * 0.6)); }
    if (v.mode === 'kin') { emit(S, 'miss', { u: v.id, text: stageOf(S).talk ? '假裝沒打到' : '不痛不癢' }); return; }
    if (S.force && v.side !== S.force.side) dmg = scale(dmg, S.force.m);
    // 只影響打敵人的傷害
    const st = stageOf(S), foe = extra.by === undefined ? null : S.units[extra.by];
    if (st.duel && v.boss) dmg = Math.min(dmg, v.hp - 1); // 馬超打不累
    if (st.duel && foe && ((foe.leader && v.boss) || (foe.boss && v.leader)) && litAt(S, v)) S.bond = Math.max(S.bond || 0, foe.leader ? 2 : 1);
    if (!dmg) { emit(S, 'miss', { u: v.id, text: '還能再打！' }); return; }
    if (!extra.face && has1(v, 'tough') && !v.dented) { v.dented = true; dmg = half(dmg); pop(S, v); }
    if (!extra.face && !S.steady && has1(v, 'block') && rnd(S) < BLOCK) { dmg = half(dmg); pop(S, v); }
    if (extra.crit) pop(S, foe); const fine = !low(v);
    v.hp = Math.max(0, v.hp - dmg); const stood = v.hp === 0 && !extra.face && has1(v, 'stand') && !v.stood; if (stood) { v.stood = true; v.hp = 1; } // 每關一次，撐住不倒
    if (v.hp === 0 && st.seven === v.k) {
      v.hp = 1;
      v.tied = true;
      v.mad = null;
      v.doze = false;
      S.charges = S.charges.filter((c) => c.unit !== v.id);
      emit(S, 'hit', { u: v.id, dmg, hp: 1, why, ko: false, ...extra });
      emit(S, 'tied', { u: v.id });
      return;
    }
    if (v.hp === 0 && foe && st.dare === foe.k && v.side !== foe.side) foe.again = true; // 趙雲：打飛一個，馬上再來
    if (v.hp === 0 && st.coffin === v.k && !v.coffin) {
      v.coffin = true;
      v.hp = 1;
      emit(S, 'hit', { u: v.id, dmg, hp: 1, why, ko: false, ...extra });
      v.hp = Math.round(v.max * 0.4);
      emit(S, 'coffin', { u: v.id, hp: v.hp });
      return;
    }
    const i = S.charges.findIndex((c) => c.unit === v.id), broke = i >= 0; if (broke) S.charges.splice(i, 1);
    emit(S, 'hit', { u: v.id, dmg, hp: v.hp, why, ko: v.hp === 0, broke, ...extra });
    if (stood || (v.hp > 0 && fine && low(v) && has1(v, 'rage'))) pop(S, v);
    if (foe && foe.side !== v.side && foe.hp > 0 && !extra.face) {
      if (v.hp > 0 && has1(v, 'echo') && dist(foe, v) === 1) {
        const back = Math.min(foe.hp - 1, Math.max(1, Math.round(dmg * ECHO)));
        if (back > 0) { pop(S, v); foe.hp -= back; emit(S, 'hit', { u: foe.id, dmg: back, hp: foe.hp, why: '被彈回來', ko: false }); }
      }
      // 不會把人彈飛
      if (v.hp === 0 && has1(foe, 'feast')) mend(S, foe, [foe], FEAST);
    }
    if (v.hp === 0 && v.carry) { const { carry, hot } = v; v.carry = ''; v.hot = false; settle(S, carry, hot, [v]); }
    if (v.hp === 0 && v.side === 1 && stageOf(S).grace && S.brave) gain(S, 1, '光明正大打贏', v);
    if (v.hp === 0 && chief(v) && alive(S, v.side).length) emit(S, 'panic', { side: v.side, u: v.id });
    if (v.hp === 0) { topple(S, v); (stageOf(S).locks || []).filter((l) => l[2] === v.name).forEach(([x, y]) => { tile(S, x, y).k = 'e'; emit(S, 'unlock', { u: v.id, x, y }); }); } // 守將飛走，留下通行證
  }
  // ---- 疊羅漢 ----
  const canStack = (S, u, v) => on(S, 'stack') && !!v && v !== u && v.side === u.side && !!cls(u).stack && !!cls(v).stack && !u.carry && !v.carry && !tower(u) && !isMad(v) && dist(u, v) === 1
    && Math.abs(tile(S, u.x, u.y).h - tile(S, v.x, v.y).h) <= 2;
  const stackTiles = (S, u) => each(S, (x, y) => canStack(S, u, unitAt(S, x, y)));
  const awayFor = (S, v) => (v.boss || (S.force && S.force.m < 1) ? 1 : 2); // 被推開後幾次不想再擠回來；答錯只有一次
  function topple(S, v) { // 塔倒了：上面的人掉到最近的空格
    if (!tower(v)) return; const list = v.tower.map((id) => S.units[id]); v.tower = [];
    list.forEach((u) => { u.up = null; u.x = u.y = -9; }); const out = [];
    list.forEach((u) => { const p = each(S, (x, y) => free(S, { x, y })).sort((a, b) => dist(a, v) - dist(b, v))[0]; u.x = p.x; u.y = p.y; out.push({ u: u.id, x: p.x, y: p.y }); });
    emit(S, 'topple', { u: v.id, list: out });
  }
  // ---- 離間 ----
  function rivalOf(S, v) {
    const l = alive(S, v.side).filter((o) => o !== v);
    return l.find((o) => (o.boss || cls(o).aloof) && (v.boss || cls(v).aloof)) || l.sort((a, b) => dist(a, v) - dist(b, v))[0] || null;
  }
  function feud(S, v, by) { if (!by || by.side !== v.side || v.hp <= 0 || by.mad !== v.id || by.feud) return; v.mad = by.id; v.feud = true; emit(S, 'feud', { u: v.id, v: by.id }); } // 被自己人打，也氣得打回去一次
  // ---- 騙路 ----
  const kin = (S) => !!stageOf(S).explain;
  const canBluff = (S, u, v) => kin(S)
    ? u.k === stageOf(S).explain && !!v && v.mode === 'kin' && !v.lost && dist(u, v) <= BLUFF.range
    : on(S, 'bluff') && !!cls(u).bluff && !!v && v.hp > 0 && v.side !== u.side && !v.fooled && dist(u, v) <= BLUFF.range;
  const bluffTiles = (S, u) => each(S, (x, y) => canBluff(S, u, unitAt(S, x, y)));
  function bluffLines(S, u, v) {
    const B = stageOf(S).talk ? TALK[stageOf(S).talk.lines] : u === v ? TALK.beg : kin(S) ? TALK.explain : BLUFF,
      R = { seed: (S.seed ^ (v.id * 7919 + u.id * 15485863)) | 0 },
      take = (l, n) => l.map((t) => [rnd(R), t]).sort((a, b) => a[0] - b[0]).slice(0, n).map((o) => o[1]);
    return [...take(B.good, 1).map((text) => ({ text, ok: true })), ...take(B.bad, 2).map((text) => ({ text, ok: false }))].map((o) => [rnd(R), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  }
  // ---- 轅門射戟 ----
  function shotLine(S) { // 從射箭的位置到畫戟，中間的每一格；bad 是擋住的
    const m = each(S, (x, y) => S.tiles[y][x].k === 'M')[0], h = each(S, (x, y) => S.tiles[y][x].k === 'h')[0]; if (!m || !h) return null; const d = dirTo(m, h), [dx, dy] = DIRS[d], path = [];
    for (let p = { x: m.x + dx, y: m.y + dy }; p.x !== h.x || p.y !== h.y; p = { x: p.x + dx, y: p.y + dy }) path.push(p);
    return { from: m, to: h, path, bad: path.filter((p) => unitAt(S, p.x, p.y) || (terr(tile(S, p.x, p.y)).prop !== undefined && tile(S, p.x, p.y).k !== 'y')) };
  }
  const canShoot = (S, u) => { const L = S.peace && cls(u).shoot && shotLine(S); return !!L && u.side === 0 && u.x === L.from.x && u.y === L.from.y && !L.bad.length; };
  // ---- 開閘放水 ----
  const gateTiles = (S, u) => (u.side === 0 && on(S, 'flood') ? each(S, (x, y) => S.tiles[y][x].k === 'G' && !S.tiles[y][x].open && dist(u, { x, y }) === 1) : []);
  function flood(S) {
    const h = S.flood++, wet = each(S, (x, y) => { const t = S.tiles[y][x]; return t.h <= h && !terr(t).block && t.k !== 'w'; });
    wet.forEach((p) => { const t = tile(S, p.x, p.y); t.k = 'w'; t.fire = 0; delete t.under; delete t.box; }); emit(S, 'flood', { tiles: wet, level: S.flood });
    alive(S, 1).filter((v) => tile(S, v.x, v.y).k === 'w').forEach((v) => { v.ct = Math.max(0, v.ct - SOAK); emit(S, 'soak', { u: v.id }); });
    const v = alive(S, 1).filter((o) => !chief(o)).sort((a, b) => (cls(b).fickle ? 1 : 0) - (cls(a).fickle ? 1 : 0) || a.hp - b.hp)[0]; // 水一來，就有人跳槽
    if (v) { v.side = 0; v.mode = ''; v.mad = null; S.charges = S.charges.filter((c) => c.unit !== v.id); emit(S, 'defect', { u: v.id }); }
  }
  // ---- 疑心、吵鬧：滿格就失敗 ----
  function raise(S, n, why, u) {
    const was = S.meter;
    S.meter = Math.max(0, Math.min(S.full, S.meter + n));
    emit(S, 'meter', { n: S.meter - was, value: S.meter, why, u: u && u.id });
    if (S.meter >= S.full && !S.over) { S.over = true; S.winner = 1; emit(S, 'over', { winner: 1, caught: true }); }
  }
  const headOf = (S) => S.units.find((u) => u.leader);
  // ---- 天降怪事：前一輪預告（S.odd），時間到就發生 ----
  const LANDING = 'gdbsei';
  function landings(S, n) { // 我方走得到的空地，彼此隔開一點
    const seen = new Set(alive(S, 0).filter((u) => cls(u).speed).flatMap((u) => reach(S, u, 99).map((p) => p.x + ',' + p.y))), out = [];
    const l = each(S, (x, y) => {
      const t = S.tiles[y][x];
      return seen.has(x + ',' + y) && LANDING.includes(t.k) && !t.box && !t.fire && !unitAt(S, x, y);
    }).map((p) => [rnd(S), p]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
    for (const gap of [3, 0]) for (const p of l) if (out.length < n && !out.includes(p) && out.every((q) => dist(p, q) >= gap)) out.push(p); return out;
  }
  const solid = (u) => u.mode !== 'kin' && u.mode !== 'host' && !cls(u).boat; // 會被鵝撞、會在冰上滑的人
  function lane(S) { // 挑人多的一排，左右或上下都可能
    const l = [...S.tiles.map((_, y) => each(S, (x, b) => b === y)), ...S.tiles[0].map((_, x) => each(S, (a) => a === x))].map((tiles) => ({
      tiles,
      n: tiles.filter((p) => { const u = unitAt(S, p.x, p.y); return u && solid(u); }).length + rnd(S) * 0.9
    })).sort((a, b) => b.n - a.n).slice(0, 3);
    const { tiles } = l[Math.floor(rnd(S) * l.length)]; return rnd(S) < 0.5 ? tiles : tiles.reverse();
  }
  const loud = (S, p) => each(S, (x, y) => S.tiles[y][x].k === 'U').some((h) => dist(h, p) <= LOUD); // 打噴嚏會吵到孔明的範圍
  function oddity(S) {
    if (!on(S, 'odd') || !oddsOf(S.stage).length) return; S.force = null;
    if (S.ice && S.round > S.ice) { S.ice = 0; emit(S, 'thaw', {}); }
    if (S.odd && S.round >= S.odd.at) { const o = S.odd; S.odd = null; ODDLY[o.k](S, o); }
    if ((S.round + (stageOf(S).thunder ? 0 : 1)) % EVERY || (S.limit && S.round >= S.limit)) return;
    if (!S.bag || !S.bag.length) S.bag = oddsOf(S.stage).filter((k, _, l) => l.length < 2 || k !== S.last); // 全部輪過一次才會重複
    const k = S.bag.splice(S.peace ? 0 : Math.floor(rnd(S) * S.bag.length), 1)[0], o = { k, at: S.round + 1, tiles: [] }; S.last = k; S.odd = o;
    if (k === 'bento') o.tiles = landings(S, 3); else if (k === 'goose') o.tiles = lane(S);
    else if (k === 'sneeze') { const l = alive(S, 0); o.u = l[Math.floor(rnd(S) * l.length)].id; o.tiles = each(S, (x, y) => !terr(S.tiles[y][x]).block && loud(S, { x, y })); }
    else if (k === 'photo') o.tiles = each(S, (x, y) => !terr(S.tiles[y][x]).block && dist(S.units.find((v) => v.k === stageOf(S).sight), { x, y }) <= FRAME);
    emit(S, 'omen', { ...o });
    if (k === 'nap') { S.units.forEach((u) => { u.ate = false; }); S.feast = S.round; landings(S, 2).forEach((p) => { tile(S, p.x, p.y).box = true; emit(S, 'drop', p); }); }
  }
  const ODDLY = {
    bento(S, o) {
      const l = o.tiles.filter((p) => { const t = tile(S, p.x, p.y); return LANDING.includes(t.k) && !t.box && !t.fire; });
      S.feast = S.round;
      l.forEach((p) => { tile(S, p.x, p.y).box = true; });
      emit(S, 'manna', { tiles: l });
      munch(S);
    },
    goose(S, o) {
      emit(S, 'stampede', { tiles: o.tiles }); const [a, b] = o.tiles, d = dirTo(a, b);
      o.tiles.map((p) => unitAt(S, p.x, p.y)).filter((v) => v && solid(v)).forEach((v) => {
        if (v.hp <= 0) return; hurt(S, v, v.side ? HONK : Math.min(v.hp - 1, Math.round(HONK / 2)), '被鵝撞飛'); if (v.hp <= 0) return; // 自己人至少留 1 體力
        const sides = rnd(S) < 0.5 ? [(d + 1) % 4, (d + 3) % 4] : [(d + 3) % 4, (d + 1) % 4],
          open = sides.find((s) => { const p = { x: v.x + DIRS[s][0], y: v.y + DIRS[s][1] }; return free(S, p) && tile(S, p.x, p.y).h <= tile(S, v.x, v.y).h + 1; });
        push(S, { side: 0 }, v, open === undefined ? sides[0] : open, 1);
      });
    },
    ice(S) { S.ice = S.round; emit(S, 'freeze', {}); },
    nap(S) {
      const l = alive(S).filter((u) => cls(u).speed && !u.tied && solid(u)), out = l.filter((u) => !u.ate); out.forEach((u) => { u.ct -= 100; });
      emit(S, 'siesta', { list: out.map((u) => u.id), up: l.filter((u) => u.ate).map((u) => u.id) });
    },
  };
  // 不准打架的關卡專用：都不傷人
  Object.assign(ODDLY, {
    gale(S) { // 洗牌後每個人坐到下一個人的位子，沒有人留在原地
      const l = alive(S).filter(solid).map((u) => [rnd(S), u]).sort((a, b) => a[0] - b[0]).map((o) => o[1]), at = l.map((u) => ({ x: u.x, y: u.y }));
      l.forEach((u, i) => Object.assign(u, at[(i + 1) % l.length]));
      emit(S, 'gale', { list: l.map((u) => ({ u: u.id, x: u.x, y: u.y })) });
    },
    call(S) {
      const c = S.units.find((u) => u.boss), v = alive(S, 0).sort((a, b) => dist(a, c) - dist(b, c) || (a.leader ? 1 : 0) - (b.leader ? 1 : 0))[0];
      c.face = dirTo(c, v);
      emit(S, 'call', { u: c.id, v: v.id, hit: !!v.leader, face: c.face });
      raise(S, v.leader ? 2 : -1, v.leader ? '被點名了' : '原來不是劉備', headOf(S));
    },
    sneeze(S, o) { const u = S.units[o.u], near = loud(S, u); emit(S, 'sneeze', { u: u.id, near }); if (near) raise(S, 2, '哈啾', u); },
    chill(S) {
      const l = alive(S), out = l.filter((u) => l.some((v) => v !== u && dist(u, v) <= COLD)); out.forEach((u) => { u.ct -= 100; }); emit(S, 'chill', { u: headOf(S).id, list: out.map((u) => u.id) });
    },
    photo(S) {
      const g = S.units.find((v) => v.k === stageOf(S).sight),
        l = alive(S).filter((u) => u !== g && !tower(u) && dist(u, g) <= FRAME).sort((a, b) => (b.leader ? 1 : 0) - (a.leader ? 1 : 0) || dist(a, g) - dist(b, g)),
        list = [];
      l.forEach((u) => {
        if (dist(u, g) > 1) {
          const p = each(S, (x, y) => free(S, { x, y }) && dist({ x, y }, g) < dist(u, g)).sort((a, b) => dist(a, g) - dist(b, g) || dist(a, u) - dist(b, u))[0];
          if (p) { u.x = p.x; u.y = p.y; }
        }
        list.push({ u: u.id, x: u.x, y: u.y });
      });
      emit(S, 'photo', { u: g.id, list }); if (l.some((u) => u.leader)) gain(S, 1, '合照笑得很甜', headOf(S)); if (!S.over) munch(S); scold(S);
    },
    cheers(S) {
      const h = headOf(S), ok = h.hold != null;
      emit(S, 'cheers', { u: h.id, ok, list: alive(S, 1).filter((v) => v.mode !== 'host').map((v) => v.id) });
      raise(S, ok ? -1 : 2, ok ? '魯肅擋酒' : '自己喝', h);
    },
  });
  // 每一輪開始時的關卡事件：打雷、擂鼓、援軍
  function clockwork(S) {
    const st = stageOf(S);
    if (st.thunder && S.round % st.thunder === 0) {
      const h = headOf(S), safe = tile(S, h.x, h.y).k === 'Z';
      emit(S, 'thunder', { u: h.id, safe });
      raise(S, safe ? -2 : 3, safe ? '嚇到躲桌下' : '居然不怕雷', h);
    }
    if (st.shed) { const h = headOf(S); if (h.hid && S.round >= h.hid) { h.hid = 0; S.units.forEach((v) => { v.robe = false; }); if (h.hp > 0) emit(S, 'spot', { u: h.id, n: h.shed }); } }
    if (S.ferry && S.round === S.ferry.round) {
      const { x, y } = S.ferry;
      tile(S, x, y).k = 'N';
      tile(S, x, y).fire = 0;
      delete tile(S, x, y).under;
      delete tile(S, x, y).box;
      emit(S, 'ferry', { x, y });
    }
    if (st.drum) emit(S, 'drum', { n: S.round, left: S.limit - S.round });
    if (st.maze) {
      const up = each(S, (x, y) => S.tiles[y][x].k === '1'), down = each(S, (x, y) => S.tiles[y][x].k === '2' && !S.tiles[y][x].calm && !unitAt(S, x, y));
      up.forEach((p) => { tile(S, p.x, p.y).k = '2'; });
      down.forEach((p) => { const t = tile(S, p.x, p.y); t.k = '1'; delete t.box; });
      emit(S, 'maze', { up: down, down: up });
    }
    if (st.valley && S.lit && !S.doused && S.round >= S.lit + DRY) {
      S.doused = true;
      const l = each(S, (x, y) => S.tiles[y][x].fire > 0);
      each(S, () => true).forEach((p) => { const t = tile(S, p.x, p.y); t.fire = 0; t.damp = true; });
      emit(S, 'downpour', { tiles: l });
    }
    if (st.empty) { gain(S, 1, '城門怎麼還開著', S.units.find((v) => v.boss)); if (S.over) return; }
    if (st.stars) {
      each(S, (x, y) => S.tiles[y][x].oil > 0).forEach((p) => { tile(S, p.x, p.y).oil--; });
      const l = each(S, (x, y) => S.tiles[y][x].k === '8' && !S.tiles[y][x].oil), out = [];
      for (let i = 0; i < 1 && l.length; i++) out.push(l.splice(Math.floor(rnd(S) * l.length), 1)[0]);
      out.forEach((p) => { tile(S, p.x, p.y).k = '9'; });
      if (out.length) emit(S, 'gust', { tiles: out, left: lampsOn(S) });
    }
    if (st.rain && S.cheer < S.top) { emit(S, 'rain', {}); gain(S, 1, '雨下個不停'); if (S.over) return; }
    (st.waves || []).filter((w) => w[0] === S.round && !(S.easy && w[4] === 'extra')).forEach(([, k, x, y, , own, text, side = 1]) => { if (text) emit(S, 'chuckle', { u: headOf(S).id, text });
      const p = each(S, (a, b) => free(S, { x: a, y: b })).sort((a, b) => dist(a, { x, y }) - dist(b, { x, y }))[0], c = CLASSES[k], id = S.units.length; if (!p) return;
      const hp = Math.round(c.hp * (S.easy && !side ? EASY_HP : 1));
        S.units.push({ id, k, side, x: p.x, y: p.y, mode: '', name: own || c.name + '援軍', hp, max: hp, ki: 0, ct: 0, face: 1, leader: false, boss: false });
        emit(S, 'join', { u: id, x: p.x, y: p.y });
    });
  }
  const canProbe = (S, u) => {
    const o = u.k === 'zhangfei' ? each(S, (x, y) => S.tiles[y][x].k === 'U') : stageOf(S).empty ? each(S, (x, y) => S.tiles[y][x].k === 'E') : alive(S, 0).filter((v) => u.k === 'goose' || v.leader);
    return S.meter !== null && S.peace && u.side === 1 && u.mode !== 'kin' && u.mode !== 'host' && o.find((p) => dist(p, u) <= 1);
  };
  // ---- 變裝與燒糧 ----
  function expose(S, u) {
    if (u.hid) { u.hid = 0; S.units.forEach((v) => { v.robe = false; }); emit(S, 'spot', { u: u.id, n: u.shed }); }
    if (!u.guise) return;
    u.guise = false;
    emit(S, 'expose', { u: u.id });
  }
  const askTiles = (S, u) => (u.side === 1 ? each(S, (x, y) => { const v = unitAt(S, x, y); return !!v && v.guise && dist(u, v) <= 2; }) : []);
  const torchTiles = (S, u) => (u.side === 0 && stageOf(S).win === 'burn' ? each(S, (x, y) => S.tiles[y][x].k === 'L' && dist(u, { x, y }) === 1) : []);
  // ---- 求馬、誘敵、打呼 ----
  const canBeg = (S, u) => !!cls(u).horse && stageOf(S).win === 'leap' && S.spur < NEED;
  const canLeap = (S, u) => !!cls(u).horse && stageOf(S).win === 'leap' && S.spur >= NEED && tile(S, u.x, u.y).k === 'J';
  const within = (S, u, r) => alive(S, 1 - u.side).filter((v) => dist(u, v) <= r && v.mode !== 'kin');
  const canFeint = (S, u) => u.side === 0 && on(S, 'feint') && !u.carry && within(S, u, 3).some((v) => !isMad(v));
  const canNap = (S, u) => !!cls(u).baby && on(S, 'nap') && !u.yawn && within(S, u, NAP).some((v) => !v.doze);
  const canCower = (S, u) => S.meter > 0 && !!u.leader && !!stageOf(S).calm;
  // ---- 第三卷：好的量表，集滿就成功 ----
  function gain(S, n, why, u) {
    if (S.cheer === null || S.over || S.cheer >= S.top || !n) return;
    const was = S.cheer;
    S.cheer = Math.max(0, Math.min(S.top, was + n));
    emit(S, 'cheer', { n: S.cheer - was, value: S.cheer, why, u: u && u.id });
    const st = stageOf(S);
    if (st.turncoat && S.cheer >= S.top / 2) {
      const v = alive(S, 1).find((o) => o.k === st.turncoat);
      if (v) { v.side = 0; v.mode = ''; v.mad = null; S.charges = S.charges.filter((c) => c.unit !== v.id); emit(S, 'defect', { u: v.id }); }
    }
    if (S.cheer < S.top) return;
    if (st.cheer.then === 'wind') { S.wind = st.east; emit(S, 'windturn', { u: u && u.id }); }
    else if (st.cheer.then === 'open') {
      const l = each(S, (x, y) => S.tiles[y][x].k === 'K');
      l.forEach((p) => { tile(S, p.x, p.y).k = 'e'; });
      const g = S.units.find((v) => v.boss),
        [ax, ay] = st.aside,
        // 不能站在出口正前方，那是唯一的路
        p = each(S, (x, y) => free(S, { x, y }) && (x !== g.x || y !== g.y) && l.every((k) => dist(k, { x, y }) > 1)).sort((q, r) => dist(q, { x: ax, y: ay }) - dist(r, { x: ax, y: ay }))[0],
        from = [g.x, g.y];
      g.x = p.x;
      g.y = p.y;
      emit(S, 'giveway', { u: g.id, path: [from, [p.x, p.y]], tiles: l });
    }
    else if (st.cheer.then === 'sleep') {
      alive(S, 1).forEach((v) => { v.doze = true; S.charges = S.charges.filter((c) => c.unit !== v.id); });
      emit(S, 'sleepy', { list: alive(S, 1).map((v) => v.id) });
    }
    else if (st.cheer.then === 'deluge') deluge(S);
    else { S.over = true; S.winner = 0; emit(S, 'over', { winner: 0, cheer: true }); }
  }
  // ---- 第四卷 ----
  const isDummy = (u) => !!cls(u).still;
  const nextTo = (S, u, k) => each(S, (x, y) => S.tiles[y][x].k === k && dist(u, { x, y }) === 1);
  const decoyTiles = (S, u) => (stageOf(S).decoy === u.k && !u.carry && !u.prep && !alive(S, 0).some(isDummy)
    ? each(S, (x, y) => free(S, { x, y }) && near(S, u, { x, y }) && tile(S, x, y).k !== 'w')
    : []);
  const lightTiles = (S, u) => (stageOf(S).lamps && u.side === 0 && !u.carry ? nextTo(S, u, 'o') : []);
  const snuffTiles = (S, u) => (stageOf(S).lamps && u.side === 1 && !u.boss && !u.carry ? nextTo(S, u, 'k') : stageOf(S).stars && u.side === 1 && !u.carry ? nextTo(S, u, '8') : []);
  const damTiles = (S, u) => (stageOf(S).rain && u.side === 0 && !u.carry && S.cheer < S.top ? nextTo(S, u, 'u') : []);
  const hostOf = (S) => S.units.find((v) => v.k === stageOf(S).grip && v.side === 1);
  const canGrip = (S, u) => { const v = stageOf(S).grip && u.leader && u.hold == null && hostOf(S); return !!v && !riding(v) && dist(u, v) === 1; };
  const canWail = (S, u) => stageOf(S).wail === u.k && !u.hoarse && within(S, u, WAIL).some((v) => !v.cry && !v.boss);
  const canFlag = (S, u) => stageOf(S).flag === u.k && tile(S, u.x, u.y).h >= HIGH && (S.cheer < S.top || alive(S, 0).some((v) => v.leader && !v.fury));
  const canCover = (S, u) => stageOf(S).cover === u.k && within(S, u, GUARD).some((v) => !isMad(v));
  const canSplash = (S, u) => !!stageOf(S).splash && u.side === 0 && nextTo(S, u, 'v').length > 0 && each(S, (x, y) => S.tiles[y][x].fire > 0 && dist(u, { x, y }) <= SPLASH).length > 0;
  function release(S, u, why) { // 手滑開了：魯肅落在旁邊
    const v = S.units[u.hold];
    u.hold = null;
    v.up = null;
    v.x = v.y = -9;
    const p = each(S, (x, y) => free(S, { x, y })).sort((a, b) => dist(a, u) - dist(b, u))[0];
    v.x = p.x;
    v.y = p.y;
    v.away = 1;
    v.ct = 0;
    emit(S, 'release', { u: u.id, v: v.id, x: p.x, y: p.y, why });
  }
  function deluge(S) { // 水淹七軍：低處變成一片水，我方坐上木筏
    S.raft = true; const wet = each(S, (x, y) => { const t = S.tiles[y][x]; return t.k === 'u' || (t.h <= 1 && !terr(t).fixed && t.k !== 'w'); });
    wet.forEach((p) => { const t = tile(S, p.x, p.y); if (t.k === 'u') { t.k = 's'; return; } t.k = 'w'; t.fire = 0; delete t.under; delete t.box; delete t.worn; });
    emit(S, 'flood', { tiles: wet, deluge: true, level: 1 });
    alive(S, 1).filter((v) => tile(S, v.x, v.y).k === 'w').forEach((v) => {
      if (v.k === 'yujin') return;
      v.ct = Math.max(0, v.ct - SOAK);
      hurt(S, v, Math.min(v.hp - 1, Math.round(v.max * 0.4)), '被水沖走');
      emit(S, 'soak', { u: v.id });
    });
  }
  // ---- 第五卷 ----
  const lampsOn = (S) => each(S, (x, y) => S.tiles[y][x].k === '8').length;
  const stones = (S, u, r) => each(S, (x, y) => { const t = S.tiles[y][x]; return (t.k === '1' || (t.k === '2' && !t.calm)) && dist(u, { x, y }) <= r; });
  const canGuide = (S, u) => stageOf(S).guide === u.k && !u.hoarse && stones(S, u, GUIDE).length > 0;
  const pitTiles = (S, u) => (stageOf(S).pits && u.side === 0 && !u.carry && each(S, (x, y) => S.tiles[y][x].k === '4').length < PITS
    ? each(S, (x, y) => free(S, { x, y }) && near(S, u, { x, y }) && 'gdbs'.includes(S.tiles[y][x].k) && !S.tiles[y][x].box)
    : []);
  function fall(S, v) { // 掉進坑裡：痛一下、卡住一回合
    const t = tile(S, v.x, v.y);
    if (t.k !== '4' || v.side === 0 || v.hp <= 0) return;
    const shallow = t.shallow;
    t.k = t.under || 'd';
    delete t.under;
    delete t.shallow;
    emit(S, 'fall', { u: v.id, x: v.x, y: v.y, k: t.k, shallow: !!shallow });
    if (!shallow) { v.doze = v.trap = true; }
    if (v.id === S.active) S.fell = true;
    hurt(S, v, Math.min(PITDMG, v.boss ? v.hp - 1 : v.hp), '掉進坑裡');
  }
  const untieTiles = (S, u) => (stageOf(S).seven && u.side === 0 && !u.carry ? each(S, (x, y) => { const v = unitAt(S, x, y); return !!v && !!v.tied && dist(u, v) === 1; }) : []);
  const dareTiles = (S, u) => (stageOf(S).dare === u.k && !u.carry && !S.dared
    ? each(S, (x, y) => { const v = unitAt(S, x, y); return !!v && v.side !== u.side && !isMad(v) && dist(u, v) <= DARE && dist(u, v) > 1; })
    : []);
  const canQin = (S, u) => !!stageOf(S).empty && !!u.leader && tile(S, u.x, u.y).k === '6' && S.cheer < S.top;
  const canSweep = (S, u) => !!stageOf(S).empty && u.k === 'sweeper' && within(S, u, SWEEP).some((v) => !v.away);
  const canTwist = (S, u) => u.k === stageOf(S).only && !u.hoarse && within(S, u, TWIST).some((v) => !v.doze);
  const giftTiles = (S, u) => (stageOf(S).valley && u.leader && !u.hoarse ? each(S, (x, y) => { const v = unitAt(S, x, y); return !!v && !!v.boss && !isMad(v) && dist(u, v) <= GIFT; }) : []);
  const inValley = (S, p) => { const [a, b, c, d] = stageOf(S).valley; return p.x >= a && p.x <= c && p.y >= b && p.y <= d; };
  const fuseTiles = (S, u) => (stageOf(S).valley && u.side === 0 && !u.carry && !S.lit && S.units.some((v) => v.boss && v.hp > 0 && inValley(S, v)) ? nextTo(S, u, '5') : []);
  const oilTiles = (S, u) => (stageOf(S).stars && u.side === 0 && !u.carry
    ? each(S, (x, y) => { const t = S.tiles[y][x]; return (t.k === '9' || (t.k === '8' && !t.oil)) && dist(u, { x, y }) === 1; })
    : []);
  function escape(S) { // 麥城：走到山路口的人平安離開
    if (stageOf(S).win !== 'evac') return;
    alive(S, 0).filter((u) => crew(S, u) && tile(S, u.x, u.y).k === 'z').forEach((u) => {
      u.safe = true;
      u.carry = '';
      S.saved++;
      S.charges = S.charges.filter((c) => c.unit !== u.id);
      S.units.forEach((v) => { if (v.mad === u.id) v.mad = null; });
      emit(S, 'safe', { u: u.id, n: S.saved });
    });
  }
  // 大吼：嚇到幾個人，就加幾點
  const canRoar = (S, u) => stageOf(S).roar === u.k && !u.hoarse && within(S, u, ROAR).length > 0;
  const scare = (S, u, l) => gain(S, l.reduce((n, v) => n + (v.boss ? 2 : 1), 0), '嚇破膽', u);
  // 草船：箭先插在朝外的那一邊，插滿了才會痛
  function stick(S, v) {
    if (S.cheer === null) return false;
    v.load = v.load || [0, 0];
    const s = v.turned ? 1 : 0;
    if (v.load[s] >= SIDE) return false;
    v.load[s]++;
    emit(S, 'stick', { u: v.id, load: v.load.slice(), s });
    gain(S, 1, '收到一捆箭', v);
    return true;
  }
  const canTurn = (S, u) => !!cls(u).boat;
  const canDrum = (S, u) => !!cls(u).boat && alive(S, 1 - u.side).some((v) => dist(u, v) <= 5);
  // 借東風、火船
  const canPray = (S, u) => stageOf(S).pray === u.k && S.cheer < S.top && tile(S, u.x, u.y).k === 'A';
  const canLaunch = (S, u) => u.side === 0 && stageOf(S).win === 'fleet' && S.cheer >= S.top && tile(S, u.x, u.y).k === 'R';
  // 挑一句話：討人情、讓招、哄丈母娘
  const talkTo = (S, u) => {
    const T = stageOf(S).talk;
    if (!T || u.k !== T.who || S.cheer >= S.top) return null;
    const v = S.units.find((o) => o.k === T.to && o.mode === 'kin');
    return v && dist(u, v) >= (T.range[0] || 0) && dist(u, v) <= T.range[1] ? v : null;
  };
  const canBow = (S, u) => { const T = stageOf(S).talk; return !!T && !!T.rival && u.k === T.to && u.mode === 'kin' && S.units.some((v) => v.k === T.who && v.hp > 0 && dist(u, v) <= T.range[1]); };
  // 丈母娘的視線：拿刀的人被她看到就要回家
  function scold(S) {
    const st = stageOf(S);
    if (!st.sight || S.over) return;
    const g = S.units.find((u) => u.k === st.sight);
    alive(S, 1).filter((v) => v !== g && dist(v, g) <= SIGHT).forEach((v) => { if (S.over) return; v.hp = 0; v.mad = null; emit(S, 'scold', { u: v.id, by: g.id }); gain(S, 1, '被丈母娘抓到', g); });
  }
  // 舌戰：先聽對方問什麼，再挑一句頂回去
  const canDebate = (S, u, v) => !!stageOf(S).debate && !!v && v.hp > 0 && v.side !== u.side && dist(u, v) <= TAUNT.range;
  const debateTiles = (S, u) => each(S, (x, y) => canDebate(S, u, unitAt(S, x, y)));
  const topicOf = (v) => { const l = DEBATE[v.name] || DEBATE[v.k]; return l[(v.topic || 0) % l.length]; };
  function debateLines(S, u, v) {
    const T = topicOf(v), R = { seed: (S.seed ^ (v.id * 7919 + (v.topic || 0) * 104729)) | 0 };
    return [{ text: T.good, ok: true }, ...T.bad.map((text) => ({ text, ok: false }))].map((o) => [rnd(R), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  }
  const faceDmg = (S, u, v, n) => Math.max(5, Math.round(n * (1 + Math.max(-0.3, Math.min(0.3, (tile(S, u.x, u.y).h - tile(S, v.x, v.y).h) * 0.15))) * (S.easy && u.side === 1 ? EASY_DMG : 1)));
  // 潼關：丟紅袍、割鬍子、包旗子
  const canShed = (S, u) => !!stageOf(S).shed && !!u.leader && !u.hid && (u.shed || 0) < 3;
  function blaze(S) {
    if (!stageOf(S).blaze) return;
    const l = each(S, (x, y) => { const t = S.tiles[y][x]; return terr(t).burn && !t.fire && !t.damp && !unitAt(S, x, y); });
    if (l.length) ignite(S, [l[Math.floor(rnd(S) * l.length)]]);
  }
  // 撞退：撞到人就像骨牌一路推下去；撞牆會痛，掉進水裡變落湯雞、晚點才輪到
  function knock(S, by, v, dmg, why) { const d = v.side === by.side ? Math.min(v.hp - 1, Math.round(dmg * 0.4)) : dmg; if (d > 0) hurt(S, v, d, why); }
  function push(S, by, v, dir, n, chain = new Set([v.id])) {
    if (v.tied || v.locked) return; const [dx, dy] = DIRS[dir]; topple(S, v); if (slick(S, v)) n = GLIDE; if (S.peace) v.away = awayFor(S, v);
    for (let i = 0; i < n && v.hp > 0; i++) {
      const x = v.x + dx, y = v.y + dy, t = tile(S, x, y), h = tile(S, v.x, v.y).h, w = unitAt(S, x, y);
      if (!t || shut(v, t) || t.h > h + 1 || (w && chain.has(w.id))) { knock(S, by, v, BUMP, '撞到了'); return; }
      if (w) {
        chain.add(w.id); emit(S, 'crash', { u: v.id, v: w.id, n: chain.size }); knock(S, by, w, CRASH, '被撞倒'); if (w.hp > 0) push(S, by, w, dir, 1, chain);
        knock(S, by, v, BUMP, '撞到人'); if (v.hp <= 0 || unitAt(S, x, y)) return;
      }
      const from = [v.x, v.y]; v.x = x; v.y = y; emit(S, 'push', { u: v.id, path: [from, [x, y]] });
      if (h - t.h > 1) knock(S, by, v, (h - t.h) * 7, '跌落');
      if (t.k === '4') { fall(S, v); return; }
      if (t.k === 'w') { if (v.hp > 0) { v.ct = Math.max(0, v.ct - SOAK); emit(S, 'soak', { u: v.id }); } return; }
    }
  }
  function resolveSkill(S, u, x, y, m = 1) {
    const k = cls(u).skill, victims = skillVictims(S, u, x, y), area = skillArea(S, u, x, y);
    emit(S, 'skill', { u: u.id, x, y, area, fx: k.fx, boost: m >= HOT }); S.force = { m, side: u.side };
    const rubble = skillBreaks(S, u, x, y).map((p) => {
      const t = tile(S, p.x, p.y), was = t.k;
      if (terr(t).sturdy !== undefined && !t.worn) { t.worn = true; return { ...p, was, k: was, worn: true }; }
      delete t.worn; t.k = t.under || (was === 'r' ? 's' : 'd'); delete t.under; return { ...p, was, k: t.k }; });
    if (rubble.length) emit(S, 'smash', { tiles: rubble });
    const pain = new Map(victims.map((v) => [v, k.power ? predict(S, u, v, k.power, k.shape === 'area').dmg : 0])); // 先算好，與預測一致
    for (const v of victims) {
      if (k.heal) { const amt = Math.min(v.max - v.hp, Math.round(k.heal * m)); v.hp += amt; emit(S, 'heal', { u: v.id, amt, hp: v.hp }); }
      else if (k.haste && m < 1) { v.ct = Math.max(v.ct, 70); emit(S, 'haste', { u: v.id, slow: true }); }
      else if (k.haste) { v.ct = Math.max(100, ...alive(S).filter((o) => o !== u).map((o) => o.ct + 1)); emit(S, 'haste', { u: v.id }); }
      else if (k.charm) {
        const o = rivalOf(S, v); if (!o) { v.ct = Math.max(0, v.ct - 30); emit(S, 'charm', { u: v.id, ok: false }); continue; }
        const i = S.charges.findIndex((c) => c.unit === v.id);
        if (i >= 0) S.charges.splice(i, 1);
        v.mad = o.id;
        v.feud = false;
        v.weak = m < 1;
        v.ct = Math.max(v.ct, 99);
        /* 醋勁一來，馬上就衝 */ emit(S, 'charm', { u: v.id, v: o.id, ok: true, weak: v.weak });
      } else {
        const p = pain.get(v);
        for (let i = 0; i < (k.hits || 1); i++) hurt(S, v, p, '', { by: u.id });
        if (v.hp > 0 && k.delay) v.ct = Math.max(0, v.ct - k.delay);
        if (v.hp > 0) topple(S, v);
        const far = S.peace ? k.push || 1 : k.push || 0; if (v.hp > 0 && far) push(S, u, v, k.shape === 'line' ? u.face : dirTo(u, v), far);
      }
    }
    if (k.fire) ignite(S, area); S.force = null; if (stageOf(S).roar === u.k && k.shape === 'self') scare(S, u, victims);
  }
  function ignite(S, list) {
    const lit = list.filter((p) => { const t = tile(S, p.x, p.y); return t && terr(t).burn && !t.fire && !t.damp; });
    lit.forEach((p) => { tile(S, p.x, p.y).fire = 3; });
    if (lit.length) emit(S, 'fire', { tiles: lit });
  }
  // 每輪：先燒傷，再蔓延，最後燒完變焦土
  function burn(S) {
    const lit = each(S, (x, y) => S.tiles[y][x].fire > 0); if (!lit.length) return;
    lit.forEach((p) => { const v = unitAt(S, p.x, p.y); if (v) hurt(S, v, (S.easy && v.side === 0 ? Math.round(FIRE_DMG * EASY_DMG) : FIRE_DMG) * (stageOf(S).inferno && v.side ? 2 : 1), '燙燙燙'); });
    const spread = [];
    lit.forEach((p) => DIRS.forEach(([dx, dy], d) => { if (d === S.wind || rnd(S) < (stageOf(S).inferno ? 0.5 : 0.3)) spread.push({ x: p.x + dx, y: p.y + dy }); }));
    ignite(S, spread);
    const out = [];
    lit.forEach((p) => { const t = tile(S, p.x, p.y); if (--t.fire === 0) { t.k = 'b'; out.push(p); } });
    if (out.length) emit(S, 'burnt', { tiles: out });
  }
  // ---- 搬起來砸 ----
  const free = (S, p) => { const t = tile(S, p.x, p.y); return t && !terr(t).block && !terr(t).sea && !unitAt(S, p.x, p.y); };
  const canBlind = (v) => v.hp > 0 && !v.hay && !v.wary; // 剛掙脫的人要先行動過一次，才會再被蓋住
  const near = (S, u, p) => dist(u, p) === 1 && Math.abs(tile(S, p.x, p.y).h - tile(S, u.x, u.y).h) <= 2;
  const canLift = (S, u, p) => {
    if (!on(S, 'lift') || (u.side === 1 && !on(S, 'foelift'))) return false;
    const t = tile(S, p.x, p.y), L = t && LIFT[t.k];
    if (t && t.box && !t.fire && near(S, u, p) && !unitAt(S, p.x, p.y)) return true;
    return !!L && near(S, u, p) && !unitAt(S, p.x, p.y) && (cls(u).lift || '').includes(t.k) && (!t.fire || t.k === 'y');
  };
  const canGrab = (S, u, p) => { const v = unitAt(S, p.x, p.y); return !!v && !tower(v) && !!cls(u).grab && on(S, 'grab') && near(S, u, p) && tossTiles(S, u, v).length > 0; };
  const liftTiles = (S, u) => (u.carry ? [] : each(S, (x, y) => canLift(S, u, { x, y }) || canGrab(S, u, { x, y })));
  const throwTiles = (S, u) => each(S, (x, y) => !terr(tile(S, x, y)).block && !(u.carry === 'box' && (tile(S, x, y).k === 'w' || tile(S, x, y).box)) && inRange(S, u, x, y, LIFT[u.carry].range));
  const tossTiles = (S, u, v) => each(S, (x, y) => !terr(tile(S, x, y)).block && inRange(S, u, x, y, TOSS.range) && !!tossLand(S, u, v, x, y));
  const beside = (p, d) => [d, (d + 2) % 4, (d + 1) % 4, (d + 3) % 4].map((i) => ({ x: p.x + DIRS[i][0], y: p.y + DIRS[i][1] }));
  function tossLand(S, u, v, x, y) { // 目標有人就彈到旁邊的空格
    const o = unitAt(S, x, y); if (!o) return { x, y }; if (o === v) return null; const h = tile(S, x, y).h;
    return beside({ x, y }, dirTo({ x, y }, u)).find((p) => free(S, p) && tile(S, p.x, p.y).h <= h + 1) || null;
  }
  // 砸中的傷害：不看面向；自己人被波及較輕，而且一定留一口氣
  function smash(S, u, v, base, why) {
    let dmg = v.tied || v.locked ? 0 : Math.max(5, Math.round((base * (broken(S, u.side) ? PANIC : 1) - defOf(S, v) / 2) * (S.easy && u.side === 1 ? EASY_DMG : 1) * proud(S, u, v) * veil(S, u, v)));
    if (v.side === u.side) dmg = Math.min(v.hp - 1, Math.round(dmg * 0.4));
    return { v, dmg, why };
  }
  // 預測與實際共用：會砸到誰、滾過哪些格
  function throwPlan(S, u, x, y) {
    const L = LIFT[u.carry], d = dirTo(u, { x, y }), [dx, dy] = DIRS[d], path = [{ x, y }], hits = [], seen = new Set([u]);
    const at = (p, base, why) => { const v = inside(S, p.x, p.y) && unitAt(S, p.x, p.y); if (v && !seen.has(v)) { seen.add(v); hits.push({ ...smash(S, u, v, base, why), n: path.length - 1 }); } };
    if (u.carry === 'box') return { d, area: [{ x, y }], path, hits };
    let area = [{ x, y }];
    if (L.wide) area = [0, -1, 1].map((s) => ({ x: x + dy * s, y: y + dx * s })).filter((p) => { const t = tile(S, p.x, p.y); return t && !terr(t).block && Math.abs(t.h - tile(S, x, y).h) <= 2; });
    area.forEach((p) => at(p, L.dmg + (u.hot ? 14 : 0), L.why));
    if (L.roll && tile(S, x, y).k !== 'w') { // 往低處滾；衝勁用完就停
      let c = { x, y }, go = Math.min(2, Math.max(0, tile(S, u.x, u.y).h - tile(S, x, y).h));
      for (let i = 0; i < 7; i++) {
        const n = { x: c.x + dx, y: c.y + dy }, t = tile(S, n.x, n.y); if (!t || terr(t).block || n.x === u.x && n.y === u.y) break;
        const drop = tile(S, c.x, c.y).h - t.h; if (drop < 0) break; if (drop > 0) go = Math.min(3, go + drop); else if (--go < 0) break;
        path.push(n); at(n, L.dmg * 0.7, '被輾過去'); c = n; if (t.k === 'w') break;
      }
    }
    return { d, area, path, hits };
  }
  function tossPlan(S, u, v, x, y) {
    const land = tossLand(S, u, v, x, y), o = unitAt(S, x, y), hits = [], foe = v.side !== u.side, fall = tile(S, u.x, u.y).h - tile(S, land.x, land.y).h;
    if (o) hits.push(smash(S, u, o, TOSS.hit, '人肉砲彈'));
    if (o || foe) hits.push(smash(S, u, v, (o ? TOSS.self : TOSS.ground) + Math.max(0, fall - 1) * 7, o ? '頭好痛' : '屁股著地'));
    return { d: dirTo(u, { x, y }), land, hits };
  }
  // 東西落地：放在第一個空格；石頭掉進溪裡變踏腳石
  function settle(S, k, hot, spots) {
    if (k === 'box') {
      const p = spots[0];
      if (tile(S, p.x, p.y).k !== 'w') { tile(S, p.x, p.y).box = true; emit(S, 'drop', { x: p.x, y: p.y }); } else emit(S, 'land', { x: p.x, y: p.y, k: 'w', wet: true });
      return;
    }
    for (const p of spots) {
      const t = tile(S, p.x, p.y); if (!t) continue;
      if (t.k === 'w') { if (k === 'r') t.k = 's'; emit(S, 'land', { x: p.x, y: p.y, k: t.k, wet: true }); return; }
      if (!free(S, p) || terr(t).keep) continue;
      t.under = LIFT[t.k] ? t.under : t.k; t.k = k; t.fire = 0; if (k === 'r') delete t.box; emit(S, 'land', { x: p.x, y: p.y, k }); return; // 便當被石頭壓扁
    }
    const p = spots[0]; emit(S, 'land', { x: p.x, y: p.y, k: '' }); // 沒位置就碎掉
  }
  // 停在便當上的人把它吃掉
  function munch(S) {
    alive(S).forEach((u) => {
      const t = tile(S, u.x, u.y);
      if (!t.box) return;
      delete t.box;
      S.prev = null;
      const amt = Math.min(BOX.heal, u.max - u.hp);
      u.hp += amt;
      u.ate = true;
      emit(S, 'eat', { u: u.id, amt, hp: u.hp });
    });
  }
  // 手滑：東西飛向旁邊的自己人，主將優先；沒有自己人就飛歪
  function slip(S, u, a) {
    if (S.steady || !cls(u).clumsy || u.carry === 'box' || rnd(S) >= SLIP) return a;
    const l = throwTiles(S, u).filter((p) => p.x !== a.x || p.y !== a.y),
      own = l.filter((p) => { const v = unitAt(S, p.x, p.y); return v && v.side === u.side; }),
      dry = l.filter((p) => !unitAt(S, p.x, p.y));
    const p = own.find((q) => chief(unitAt(S, q.x, q.y))) || own[0] || dry[Math.floor(rnd(S) * dry.length)]; if (!p) return a; emit(S, 'slip', { u: u.id }); return { x: p.x, y: p.y };
  }
  // ---- 罵陣 ----
  const calm = (S, u) => { if (u.mode === 'kin' && S.units[u.mad].hp > 0) return; u.mad = null; emit(S, 'calm', { u: u.id }); };
  const canTaunt = (S, u, v) => on(S, 'taunt') && !!v && v.hp > 0 && v.side !== u.side && dist(u, v) <= TAUNT.range && !v.heard && !isDummy(v) && !stageOf(S).solemn
    && !(stageOf(S).peace && v.mode === 'host');
  const tauntTiles = (S, u) => each(S, (x, y) => canTaunt(S, u, unitAt(S, x, y)));
  // 容易混淆的不放在一起：黃巾軍都戴頭巾，幾個人都有大鬍子
  const ALIKE = {
    zhangfei: ['guanyu'],
    chengyuanzhi: ['guanyu', 'zhangfei'],
    barcher: ['archer'],
    shaman: ['huangfu'],
    liuold: ['liubei'],
    xiahouyuan: ['zhoucang'],
    lvmeng: ['chengong'],
    pangde: ['jiling']
  };
  // 三句話選一句；同一次選擇中不會變，亂數種子動了才換
  function tauntLines(S, u, v) {
    const R = { seed: (S.seed ^ (v.id * 7919 + u.id * 104729 + (v.scoff || 0) * 31)) | 0 }, any = (l) => l[Math.floor(rnd(R) * l.length)], out = [{ text: any(SORE[v.k]), ok: true }];
    let pool = Object.keys(SORE).filter((k) => k !== v.k && k !== 'dummy' && k !== 'guanold' && !(v.side === 1 && k === 'bandit') && !(ALIKE[v.k] || []).includes(k));
    while (out.length < 3) { const k = any(pool); pool = pool.filter((o) => o !== k); out.push({ text: any(SORE[k]), ok: false }); }
    return out.map((o) => [rnd(R), o]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
  }
  // 在複本上先演一次，讓預測連骨牌、跌落、落水都算進去
  function rehearse(S, a) {
    const T = Object.assign(JSON.parse(JSON.stringify(S)), { steady: true, previewHit: a.type === 'attack' }), ev = act(T, a), soaked = new Set(ev.filter((e) => e.t === 'soak').map((e) => e.u));
    return {
      chain: Math.max(0, ...ev.filter((e) => e.t === 'crash').map((e) => e.n)),
      list: S.units.map((v, i) => ({
        v,
        hp: T.units[i].hp,
        tied: !v.tied && !!T.units[i].tied,
        stood: !v.stood && !!T.units[i].stood,
        soaked: soaked.has(v.id),
        x: T.units[i].x,
        y: T.units[i].y
      })).filter((r) => r.hp !== r.v.hp || r.soaked || r.tied || r.stood)
    };
  }
  const crew = (S, u) => (stageOf(S).only ? u.k === stageOf(S).only : !u.leader); // 要送走的人
  function checkEnd(S) {
    if (S.over) return; const st = stageOf(S), foe = S.units.find((u) => u.boss), head = S.units.find((u) => u.leader); // 主將倒下不會結束；只有護送的關卡例外
    const lost = !alive(S, 0).some((u) => cls(u).speed) || (!!st.flee && foe.hp > 0 && tile(S, foe.x, foe.y).k === 'z')
      || (st.win === 'evac' && S.saved + alive(S, 0).filter((u) => crew(S, u)).length < S.need)
      || (!!st.stars && lampsOn(S) < st.stars)
      || ((st.win === 'reach' || st.escort) && head.hp <= 0),
      won = (!alive(S, 1).length && !st.stars && !(st.waves || []).some((w) => (st.cheer || st.win === 'evac') && w[0] > S.round && !(S.easy && w[4] === 'extra')) && st.win !== 'fleet')
        || (st.win === 'foe' && foe.hp <= 0)
        || (st.win === 'reach' && head.hp > 0 && (st.grip ? tile(S, head.x, head.y).k === 'n' && head.hold != null : 'EN'.includes(tile(S, head.x, head.y).k)))
        || (st.win === 'evac' && S.saved >= S.need)
        || (st.win === 'burn' && !S.tiles.some((r) => r.some((t) => t.k === 'L')));
    if (won || lost) { S.over = true; S.winner = won && !lost ? 0 : 1; emit(S, 'over', { winner: S.winner }); }
  }

  const unitAt2 = (S, u, x, y) => { const o = unitAt(S, x, y); return o && o !== u; };
  const must = (ok, msg) => { if (!ok) throw new Error(msg); };
  const has = (list, a) => list.some((p) => p.x === a.x && p.y === a.y);
  const ACT = {
    move(S, a, u) {
      must(!S.moved, '這回合已經移動過'); const n = reach(S, u).find((p) => p.x === a.x && p.y === a.y); must(n && n.cost > 0, '走不到那裡');
      const path = pathOf(n); S.prev = { x: u.x, y: u.y, face: u.face }; u.x = a.x; u.y = a.y;
      if (u.side === 1 && stageOf(S).pits) { const i = path.findIndex(([x, y], n) => n && tile(S, x, y).k === '4' && !unitAt2(S, u, x, y)); if (i > 0) { path.length = i + 1; [u.x, u.y] = path[i]; } }
      const q = path[path.length - 2]; u.face = dirTo({ x: q[0], y: q[1] }, u); S.moved = true; emit(S, 'move', { u: u.id, path, face: u.face }); fall(S, u);
    },
    undo(S, a, u) { must(S.moved && !S.acted && S.prev, '不能收回'); Object.assign(u, S.prev); S.prev = null; S.moved = false; emit(S, 'undo', { u: u.id, x: u.x, y: u.y, face: u.face }); },
    attack(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry, '手上有東西，沒空打人');
      const v = unitAt(S, a.x, a.y);
      must(v && (v.side !== u.side || u.mad === v.id || (v.tower || []).includes(u.mad)) && has(attackTiles(S, u), a), '打不到那裡');
      must(!v.guise || u.side === 0, '他有鬍子，看起來是自己人');
      must(!v.hid || u.side === 0, '找不到曹操在哪裡');
      const p = predict(S, u, v); u.face = dirTo(u, v); S.acted = true; S.prev = null;
      answer(S, a, u); emit(S, 'attack', { u: u.id, v: v.id, face: u.face, ranged: dist(u, v) > 1 });
      if (S.peace) { push(S, u, v, u.face, 1); return; } // 只准推，不准打
      if (stageOf(S).grace && p.side === 2 && v.mode !== 'kin') { if (u.side) raise(S, -1, '手下偷襲，好丟臉', S.units.find((o) => o.k === stageOf(S).talk.to)); else gain(S, -1, '背後偷襲，沒風度', u); }
      if (a.right || S.previewHit || rnd(S) * 100 < p.hit || cls(v).boat) {
        const crit = has1(u, 'crit') && a.right !== false && !S.steady && p.dmg > 0 && rnd(S) < CRIT, d = isMad(u) && u.weak ? scale(p.dmg, WEAK) : p.dmg;
        hurt(S, v, crit ? scale(d, CRIT_DMG) : d, p.side === 2 ? '背後偷襲' : '', { by: u.id, ...(crit ? { crit } : {}) });
      }
        else emit(S, 'miss', { u: v.id });
      feud(S, v, u);
      if (slick(S, v) && !S.over && v.hp > 0 && solid(v) && S.events.some((e) => e.t === 'hit' && e.u === v.id)) push(S, u, v, u.face, 1); // 冰上一打就滑
      checkEnd(S);
    },
    skill(S, a, u) {
      const k = cls(u).skill; must(!S.acted, '這回合已經行動過'); must(!u.carry, '手上有東西，放不了絕招'); must(u.ki >= COST, '氣不夠'); must(has(skillTiles(S, u), a), '放不到那裡');
      must(k.shape === 'area' || skillVictims(S, u, a.x, a.y).length || skillBreaks(S, u, a.x, a.y).length, '沒有對象'); S.acted = true; S.prev = null; u.ki -= COST;
      if (a.x !== u.x || a.y !== u.y) u.face = dirTo(u, a);
      const m = answer(S, a, u); emit(S, 'cast', { u: u.id, face: u.face, charging: !!k.charge });
      if (k.charge) { S.charges = S.charges.filter((c) => c.unit !== u.id); S.charges.push({ unit: u.id, x: a.x, y: a.y, ct: 0, speed: k.charge, m }); }
      else { resolveSkill(S, u, a.x, a.y, m); checkEnd(S); }
    },
    lift(S, a, u) {
      must(!S.acted, '這回合已經行動過'); must(!u.carry, '手上已經有東西了'); must(inside(S, a.x, a.y) && canLift(S, u, a), '搬不動那個');
      const t = tile(S, a.x, a.y);
      if (t.box) {
        delete t.box;
        u.carry = 'box';
        u.hot = false;
        u.face = dirTo(u, a);
        S.prev = null;
        emit(S, 'lift', { u: u.id, x: a.x, y: a.y, k: 'box', hot: false, left: t.k, face: u.face });
        return;
      }
      u.carry = t.k; u.hot = t.fire > 0; t.k = u.hot ? 'b' : t.under || LIFT[t.k].left; t.fire = 0; delete t.under;
      const heavy = !LIFT[u.carry].light; S.lifted = heavy;
      u.face = dirTo(u, a); S.acted = heavy; S.prev = null; emit(S, 'lift', { u: u.id, x: a.x, y: a.y, k: u.carry, hot: u.hot, left: t.k, face: u.face });
    },
    throw(S, a, u) {
      must(!S.acted, '這回合已經行動過'); must(u.carry, '手上沒有東西'); must(has(throwTiles(S, u), a), '丟不到那裡'); a = slip(S, u, a);
      const L = LIFT[u.carry], k = u.carry, hot = u.hot, P = throwPlan(S, u, a.x, a.y); u.face = P.d; S.acted = true; S.prev = null; u.carry = ''; u.hot = false;
      answer(S, a, u); emit(S, 'throw', { u: u.id, x: a.x, y: a.y, k, hot, face: u.face, area: P.area }); if (k === 'box') return settle(S, k, false, [a]);
      let n = 0; const roll = (to) => { if (to > n) { emit(S, 'roll', { path: P.path.slice(n, to + 1), k }); n = to; } };
      for (const h of P.hits) {
        roll(h.n);
        hurt(S, h.v, h.dmg, h.why, { by: u.id });
        if (L.blind && canBlind(h.v)) { h.v.hay = true; emit(S, 'hay', { u: h.v.id }); } else if (!L.blind) topple(S, h.v);
      }
      roll(P.path.length - 1);
      if (L.push) P.hits.forEach((h) => { if (h.v.hp > 0) push(S, u, h.v, P.d, L.push); });
      const end = P.path[P.path.length - 1];
      if (hot) {
        const t = tile(S, a.x, a.y);
        if (t.k !== 'w' && !terr(t).keep) { if (!terr(t).burn) { t.under = t.k; t.k = 'y'; emit(S, 'land', { x: a.x, y: a.y, k: 'y' }); } ignite(S, [{ x: a.x, y: a.y }, ...beside(a, 0)]); }
      }
      else if (!(L.blind && P.hits.length)) settle(S, k, false, [end, ...P.path.slice(0, -1).reverse(), ...beside(end, P.d)]);
      checkEnd(S);
    },
    toss(S, a, u) {
      const v = S.units[a.v]; must(!S.acted, '這回合已經行動過'); must(!u.carry, '手上已經有東西了'); must(v && v.hp > 0 && canGrab(S, u, v), '抓不到他'); must(has(tossTiles(S, u, v), a), '丟不到那裡');
      const P = tossPlan(S, u, v, a.x, a.y); u.face = P.d; S.acted = true; S.prev = null; v.x = P.land.x; v.y = P.land.y;
      answer(S, a, u); if (S.peace && v.side !== u.side) v.away = awayFor(S, v); emit(S, 'toss', { u: u.id, v: v.id, x: a.x, y: a.y, land: P.land, face: u.face });
      P.hits.forEach((h) => hurt(S, h.v, h.dmg, h.why, { by: u.id })); checkEnd(S);
    },
    taunt(S, a, u) {
      const v = unitAt(S, a.x, a.y); must(!S.acted, '這回合已經行動過'); must(!(v && v.heard), '他聽膩了'); must(canTaunt(S, u, v), '罵不到那裡'); const L = tauntLines(S, u, v)[a.pick]; must(L, '先挑一句');
      u.face = dirTo(u, v); S.acted = true; S.prev = null; answer(S, a, u); emit(S, 'taunt', { u: u.id, v: v.id, text: L.text, ok: L.ok, face: u.face });
      if (L.ok) { v.mad = u.id; v.heard = true; const i = S.charges.findIndex((c) => c.unit === v.id); if (i >= 0) S.charges.splice(i, 1); emit(S, 'mad', { u: v.id, broke: i >= 0 }); }
      else { v.scoff = (v.scoff || 0) + 1; v.ki = Math.min(MAX_KI, v.ki + 1); emit(S, 'laugh', { u: v.id }); }
    },
    stack(S, a, u) {
      const v = unitAt(S, a.x, a.y); must(!S.acted, '這回合已經行動過'); must(canStack(S, u, v), '疊不上去'); S.acted = S.moved = true; S.prev = null; u.face = v.face;
      v.tower = [...(v.tower || []), u.id]; u.up = v.id; u.x = v.x; u.y = v.y; v.ct += 45; emit(S, 'stack', { u: u.id, v: v.id, n: v.tower.length + 1 });
    },
    unstack(S, a, u) { must(tower(u), '沒有人在上面'); S.prev = null; topple(S, u); },
    bluff(S, a, u) {
      const v = unitAt(S, a.x, a.y); must(!S.acted, '這回合已經行動過'); must(canBluff(S, u, v), '騙不到那裡'); const L = bluffLines(S, u, v)[a.pick]; must(L, '先挑一句');
      u.face = dirTo(u, v);
      S.acted = true;
      S.prev = null;
      answer(S, { ...a, type: 'taunt' }, u);
      if (!kin(S)) v.fooled = true;
      emit(S, 'taunt', { u: u.id, v: v.id, text: L.text, ok: L.ok, face: u.face });
      if (L.ok) { v.lost = 2; if (!kin(S)) v.mad = null; const i = S.charges.findIndex((c) => c.unit === v.id); if (i >= 0) S.charges.splice(i, 1); emit(S, 'lost', { u: v.id, kin: kin(S) }); }
        else { v.ct = Math.min(99, v.ct + 20); emit(S, 'doubt', { u: v.id, kin: kin(S) }); }
    },
    shoot(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && canShoot(S, u), '射箭路線還沒清空');
      const L = shotLine(S), ok = a.right !== false || rnd(S) < WEAK;
      u.face = dirTo(u, L.to);
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      emit(S, 'shot', { u: u.id, x: L.to.x, y: L.to.y, ok, face: u.face }); if (ok) { S.over = true; S.winner = 0; emit(S, 'over', { winner: 0 }); }
    },
    probe(S, a, u) { // 敵人來試探、來吵：量表上升
      const p = canProbe(S, u);
      must(!S.acted, '這回合已經行動過');
      must(p, '還沒走到');
      u.face = dirTo(u, p);
      S.acted = true;
      S.prev = null;
      u.away = 2;
      emit(S, 'probe', { u: u.id, face: u.face });
      raise(S, stageOf(S).grip ? (headOf(S).hold != null ? 1 : 2) : ['caocao', 'zhangfei', 'sima'].includes(u.k) || (u.k === 'maid' && !S.easy) ? 2 : 1, stageOf(S).meter.name, u);
    },
    ask(S, a, u) { // 巡邏兵盤問：第一次糊弄過去，第二次就露餡
      const v = unitAt(S, a.x, a.y);
      must(!S.acted, '這回合已經行動過');
      must(v && v.guise && dist(u, v) <= 2, '沒有可疑的人');
      u.face = dirTo(u, v);
      S.acted = true;
      S.prev = null;
      v.asked = (v.asked || 0) + 1;
      emit(S, 'ask', { u: u.id, v: v.id, n: v.asked, face: u.face });
      if (v.asked > 1) expose(S, v);
    },
    cower(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canCower(S, u), '現在不需要');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      emit(S, 'cower', { u: u.id });
      raise(S, a.right === false ? -1 : -2, '', u);
    },
    torch(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && has(torchTiles(S, u), a), '旁邊沒有糧倉');
      u.face = dirTo(u, a);
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      const ok = a.right !== false || rnd(S) < WEAK;
      emit(S, 'torch', { u: u.id, x: a.x, y: a.y, ok, face: u.face });
      if (ok) { tile(S, a.x, a.y).k = 'l'; ignite(S, beside(a, 0)); } expose(S, u);
    },
    beg(S, a, u) {
      must(!S.acted, '這回合已經行動過'); must(canBeg(S, u), '馬已經準備好了'); const L = bluffLines(S, u, u)[a.pick]; must(L, '先挑一句'); S.acted = true; S.prev = null; answer(S, { ...a, type: 'taunt' }, u);
      S.spur = Math.min(NEED, S.spur + (L.ok ? 1 : 0.5)); if (L.ok) u.hurry = 15; emit(S, 'beg', { u: u.id, text: L.text, ok: L.ok, spur: S.spur });
    },
    leap(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canLeap(S, u), '馬還不想跳');
      const [x, y] = stageOf(S).land;
      S.acted = true;
      S.prev = null;
      emit(S, 'leap', { u: u.id, x, y });
      u.x = x;
      u.y = y;
      S.over = true;
      S.winner = 0;
      emit(S, 'over', { winner: 0 });
    },
    feint(S, a, u) { // 詐敗：把附近的人都氣得追過來，自己還能再走一次
      must(!S.acted, '這回合已經行動過');
      must(canFeint(S, u), '附近沒有人可以引');
      S.acted = true;
      S.moved = false;
      S.prev = null;
      answer(S, a, u);
      const l = within(S, u, a.right === false ? 2 : 3);
      emit(S, 'feint', { u: u.id });
      l.forEach((v) => { v.mad = u.id; const i = S.charges.findIndex((c) => c.unit === v.id); if (i >= 0) S.charges.splice(i, 1); emit(S, 'mad', { u: v.id, broke: i >= 0, chase: true }); });
    },
    nap(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canNap(S, u), '阿斗現在不打呼');
      S.acted = true;
      S.prev = null;
      u.yawn = 3;
      answer(S, a, u);
      const l = within(S, u, a.right === false ? 1 : NAP);
      emit(S, 'nap', { u: u.id });
      l.forEach((v) => { v.doze = true; emit(S, 'drowsy', { u: v.id }); });
    },
    roar(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canRoar(S, u), '喉嚨還沒好，或附近沒有人');
      const l = within(S, u, a.right === false ? ROAR - 1 : ROAR);
      S.acted = true;
      S.prev = null;
      u.hoarse = 2;
      answer(S, a, u);
      emit(S, 'roar', { u: u.id, n: l.length });
      l.sort((p, q) => dist(q, u) - dist(p, u)).forEach((v) => {
        v.ct = Math.max(0, v.ct - 45);
        const i = S.charges.findIndex((c) => c.unit === v.id);
        if (i >= 0) S.charges.splice(i, 1);
        push(S, u, v, dirTo(u, v), 1);
      });
      scare(S, u, l);
    },
    turn(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canTurn(S, u), '這不是船');
      S.acted = true;
      S.prev = null;
      u.turned = !u.turned;
      u.face = (u.face + 2) % 4;
      u.hurry = 15;
      emit(S, 'turnboat', { u: u.id, face: u.face, s: u.turned ? 1 : 0, load: (u.load || [0, 0]).slice() });
    },
    drum(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canDrum(S, u), '岸上的人聽不到');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      emit(S, 'tease', { u: u.id });
      alive(S, 1 - u.side).filter((v) => dist(u, v) <= 5).forEach((v) => { v.ct = Math.min(99, v.ct + (a.right === false ? 20 : 45)); emit(S, 'rile', { u: v.id }); });
    },
    pray(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canPray(S, u), '要站在祭壇上才能作法');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      emit(S, 'pray', { u: u.id });
      gain(S, a.right === false ? 0.5 : 1, '風好像動了', u);
    },
    launch(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && canLaunch(S, u), '東風還沒來，火船會漂回來');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      const ok = a.right !== false || rnd(S) < WEAK, l = each(S, (x, y) => S.tiles[y][x].k === 'Q').sort((p, q) => dist(p, u) - dist(q, u));
      emit(S, 'launch', { u: u.id, tiles: l, ok }); if (!ok) return; l.forEach((p) => { tile(S, p.x, p.y).k = 'x'; }); S.over = true; S.winner = 0; emit(S, 'over', { winner: 0 });
    },
    talk(S, a, u) {
      const v = talkTo(S, u), T = stageOf(S).talk;
      must(!S.acted, '這回合已經行動過');
      must(v, '距離不對，他聽不到');
      const L = bluffLines(S, u, v)[a.pick];
      must(L, '先挑一句');
      u.face = dirTo(u, v);
      S.acted = true;
      S.prev = null;
      answer(S, { ...a, type: 'taunt' }, u);
      emit(S, 'talk', { u: u.id, v: v.id, text: L.text, ok: L.ok, face: u.face }); gain(S, L.ok ? 2 : 1, L.ok ? T.nice : T.meh, v);
    },
    bow(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canBow(S, u), '離太遠，行禮他看不到');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, S.units.find((v) => v.k === stageOf(S).talk.who));
      emit(S, 'bow', { u: u.id, face: u.face });
      raise(S, 1, '禮貌加分', u);
    },
    debate(S, a, u) {
      const v = unitAt(S, a.x, a.y); must(!S.acted, '這回合已經行動過'); must(canDebate(S, u, v), '講不到那裡'); u.face = dirTo(u, v); const D = cls(u).tongue || [30, 14];
      if (u.side === 1) {
        S.acted = true;
        S.prev = null;
        const t = topicOf(u);
        answer(S, a, u);
        emit(S, 'debate', { u: u.id, v: v.id, text: t.q, ok: true, face: u.face });
        hurt(S, v, faceDmg(S, u, v, D[1]), '丟臉', { face: true, by: u.id });
        checkEnd(S);
        return;
      }
      const L = debateLines(S, u, v)[a.pick];
      must(L, '先挑一句');
      S.acted = true;
      S.prev = null;
      v.topic = (v.topic || 0) + 1;
      answer(S, a, u);
      emit(S, 'debate', { u: u.id, v: v.id, text: L.text, ok: L.ok, face: u.face });
      if (!L.ok) { hurt(S, u, 12, '越描越黑', { face: true }); checkEnd(S); return; }
      hurt(S, v, faceDmg(S, u, v, D[0]), '啞口無言', { face: true, by: u.id });
      if (v.hp <= 0) alive(S, 1).filter((o) => dist(o, v) <= 2).forEach((o) => hurt(S, o, 15, '跟著心虛', { face: true }));
      checkEnd(S);
    },
    shed(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canShed(S, u), '身上沒東西可以丟了');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      u.shed = (u.shed || 0) + 1;
      u.hid = S.round + (a.right === false ? 1 : 2);
      const w = u.shed === 1 ? alive(S, 0).filter((v) => v !== u && dist(u, v) <= 4).sort((p, q) => q.hp - p.hp)[0] : null;
      if (w) w.robe = true;
      S.units.forEach((v) => { if (v.mad === u.id) v.mad = null; }); emit(S, 'shed', { u: u.id, n: u.shed, v: w ? w.id : null });
    },
    gate(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && has(gateTiles(S, u), a), '搆不到閘門');
      u.face = dirTo(u, a);
      tile(S, a.x, a.y).open = true;
      S.acted = true;
      S.prev = null;
      emit(S, 'gate', { u: u.id, x: a.x, y: a.y, face: u.face });
      flood(S);
    },
    decoy(S, a, u) { must(!S.acted, '這回合已經行動過'); must(has(decoyTiles(S, u), a), '那裡放不下假人'); S.acted = true; S.prev = null; u.face = dirTo(u, a); u.prep = 3; answer(S, a, u);
      const c = CLASSES.dummy, id = S.units.length, hp = Math.round(c.hp * (S.easy ? EASY_HP : 1) * (a.right === false ? WEAK : 1));
        S.units.push({ id, k: 'dummy', side: u.side, x: a.x, y: a.y, mode: '', name: c.name, hp, max: hp, ki: 0, ct: 0, face: u.face, leader: false, boss: false });
        emit(S, 'decoy', { u: u.id, v: id, x: a.x, y: a.y, face: u.face });
      },
    light(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && has(lightTiles(S, u), a), '旁邊沒有火盆');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      answer(S, a, u);
      const ok = a.right !== false || rnd(S) < WEAK;
      if (ok) tile(S, a.x, a.y).k = 'k';
      emit(S, 'light', { u: u.id, x: a.x, y: a.y, ok, face: u.face });
    },
    snuff(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && has(snuffTiles(S, u), a), '旁邊沒有火');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      { const t = tile(S, a.x, a.y); t.k = t.k === '8' ? '9' : 'o'; t.oil = 0; }
      emit(S, 'snuff', { u: u.id, x: a.x, y: a.y, face: u.face });
    },
    grip(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canGrip(S, u), '魯肅不在旁邊');
      const v = hostOf(S);
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, v);
      answer(S, a, u);
      u.hold = v.id;
      u.grasp = a.right === false ? 2 : 3;
      v.up = u.id;
      v.x = u.x;
      v.y = u.y;
      emit(S, 'grip', { u: u.id, v: v.id, face: u.face });
    },
    wail(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canWail(S, u), '附近沒有人可以嚇，或喉嚨還沒好');
      S.acted = true;
      S.prev = null;
      u.hoarse = 2;
      answer(S, a, u);
      const l = within(S, u, a.right === false ? WAIL - 1 : WAIL);
      emit(S, 'wail', { u: u.id, n: l.length });
      l.forEach((v) => {
        S.charges = S.charges.filter((c) => c.unit !== v.id);
        if (v.boss) { v.ct = Math.max(0, v.ct - 50); emit(S, 'shiver', { u: v.id }); return; }
        v.doze = v.cry = true;
        emit(S, 'cry', { u: v.id });
      });
    },
    flag(S, a, u) {
      must(!S.acted, '這回合已經行動過'); must(canFlag(S, u), '要站在高處，大家才看得到旗子'); S.acted = true; S.prev = null; answer(S, a, u);
      if (S.cheer < S.top) { emit(S, 'flag', { u: u.id, red: false }); gain(S, a.right === false ? 1 : 2, '等得好累', S.units.find((v) => v.boss)); return; }
      const v = headOf(S);
      emit(S, 'flag', { u: u.id, red: true });
      if (a.right !== false) v.fury = true;
      v.ct = Math.max(100, ...alive(S).filter((o) => o !== u).map((o) => o.ct + 1));
      emit(S, 'fury', { u: v.id, on: !!v.fury });
    },
    dam(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(!u.carry && has(damTiles(S, u), a), '旁邊沒有沙包');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      answer(S, a, u);
      emit(S, 'dam', { u: u.id, x: a.x, y: a.y, face: u.face });
      gain(S, a.right === false ? 1 : 2, '堵住了', u);
      checkEnd(S);
    },
    cover(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canCover(S, u), '附近沒有追兵');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      u.brace = true;
      const l = within(S, u, a.right === false ? GUARD - 2 : GUARD);
      emit(S, 'cover', { u: u.id });
      l.forEach((v) => { v.mad = u.id; const i = S.charges.findIndex((c) => c.unit === v.id); if (i >= 0) S.charges.splice(i, 1); emit(S, 'mad', { u: v.id, broke: i >= 0, cover: true }); });
    },
    splash(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canSplash(S, u), '要站在水缸旁邊，附近有火才行');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      const r = a.right === false ? SPLASH - 1 : SPLASH, l = each(S, (x, y) => dist(u, { x, y }) <= r && !terr(S.tiles[y][x]).fixed);
      l.forEach((p) => { const t = tile(S, p.x, p.y); t.fire = 0; t.damp = true; });
      emit(S, 'splash', { u: u.id, tiles: l });
    },
    guide(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canGuide(S, u), '附近沒有會動的石頭，或茶還沒喝完');
      S.acted = true;
      S.prev = null;
      u.hoarse = 2;
      answer(S, a, u);
      const l = stones(S, u, a.right === false ? GUIDE - 1 : GUIDE);
      l.forEach((p) => { const t = tile(S, p.x, p.y); t.k = '2'; t.calm = true; });
      emit(S, 'guide', { u: u.id, tiles: l });
    },
    pit(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(pitTiles(S, u), a), '那裡不能挖');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      answer(S, a, u);
      const t = tile(S, a.x, a.y);
      t.under = t.k;
      t.k = '4';
      t.fire = 0;
      t.shallow = a.right === false;
      emit(S, 'pit', { u: u.id, x: a.x, y: a.y, face: u.face, shallow: t.shallow });
    },
    untie(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(untieTiles(S, u), a), '旁邊沒有綁著的人');
      const v = unitAt(S, a.x, a.y);
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, v);
      answer(S, a, u);
      v.tied = false;
      v.hp = Math.round(v.max * 0.22);
      v.ct = 0;
      emit(S, 'untie', { u: u.id, v: v.id, hp: v.hp, n: Math.floor(S.cheer) });
      gain(S, a.right === false ? 0.5 : 1, '有一點服氣', v);
      if (S.over) return;
      v.x = v.y = -9;
      const p = each(S, (x, y) => free(S, { x, y })).sort((p, q) => dist(p, { x: 5, y: 0 }) - dist(q, { x: 5, y: 0 }))[0];
      v.x = p.x;
      v.y = p.y;
      emit(S, 'goback', { u: v.id, x: p.x, y: p.y });
    },
    dare(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(dareTiles(S, u), a), '他聽不到');
      const v = unitAt(S, a.x, a.y);
      S.dared = true;
      S.prev = null;
      /* 叫陣不佔行動，叫過來就能打 */ u.face = dirTo(u, v);
      answer(S, a, u);
      const p = each(S, (x, y) => free(S, { x, y }) && dist(u, { x, y }) === 1 && !shut(v, tile(S, x, y))).sort((p, q) => dist(p, v) - dist(q, v))[0];
      emit(S, 'dare', { u: u.id, v: v.id, face: u.face });
      if (p) { const from = [v.x, v.y]; v.x = p.x; v.y = p.y; v.face = dirTo(v, u); emit(S, 'rush', { u: v.id, path: [from, [p.x, p.y]], face: v.face }); }
      if (a.right !== false) { v.mad = u.id; emit(S, 'mad', { u: v.id, dare: true }); }
    },
    qin(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canQin(S, u), '要坐在琴台上才能彈');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      emit(S, 'qin', { u: u.id });
      gain(S, a.right === false ? 1 : 2, '一定有詐', S.units.find((v) => v.boss));
    },
    sweep(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canSweep(S, u), '附近沒有人要趕');
      S.acted = true;
      S.prev = null;
      answer(S, a, u);
      const l = within(S, u, a.right === false ? 1 : SWEEP).filter((v) => !v.away);
      emit(S, 'sweep', { u: u.id });
      l.forEach((v) => { push(S, u, v, dirTo(u, v), 1); v.away = 1; });
    },
    twist(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(canTwist(S, u), '附近沒有人，或舌頭還沒轉回來');
      S.acted = true;
      S.prev = null;
      u.hoarse = 3;
      answer(S, a, u);
      u.locked = true;
      const l = within(S, u, a.right === false ? 1 : TWIST);
      emit(S, 'twist', { u: u.id });
      l.forEach((v) => { v.doze = true; S.charges = S.charges.filter((c) => c.unit !== v.id); emit(S, 'tug', { u: v.id, v: u.id }); });
    },
    gift(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(giftTiles(S, u), a), '太遠了，包裹送不到');
      const v = unitAt(S, a.x, a.y);
      S.acted = true;
      S.prev = null;
      u.hoarse = 1;
      u.face = dirTo(u, v);
      answer(S, a, u);
      emit(S, 'gift', { u: u.id, v: v.id, face: u.face });
      v.mad = u.id;
      if (a.right !== false) v.ct = Math.max(v.ct, 90);
      emit(S, 'mad', { u: v.id, gift: true });
    },
    fuse(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(fuseTiles(S, u), a), '司馬懿還沒走進山谷');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      answer(S, a, u);
      S.lit = S.round;
      const l = each(S, (x, y) => inValley(S, { x, y }) && !terr(S.tiles[y][x]).block);
      l.forEach((p) => { tile(S, p.x, p.y).fire = 3; });
      emit(S, 'fuse', { u: u.id, x: a.x, y: a.y, face: u.face, tiles: l });
      S.force = null;
      alive(S).filter((v) => inValley(S, v)).forEach((v) => {
        hurt(S, v, v.side ? Math.round(v.max * (a.right === false ? 0.4 : 0.55)) : Math.min(v.hp - 1, 20), '整個山谷都燒起來了');
        if (v.side && v.hp > 0) { v.mad = null; v.doze = true; emit(S, 'drowsy', { u: v.id, burn: true }); }
      });
      checkEnd(S);
    },
    oil(S, a, u) {
      must(!S.acted, '這回合已經行動過');
      must(has(oilTiles(S, u), a), '旁邊沒有需要添油的燈');
      S.acted = true;
      S.prev = null;
      u.face = dirTo(u, a);
      answer(S, a, u);
      const t = tile(S, a.x, a.y);
      t.k = '8';
      t.oil = a.right === false ? 0 : OIL;
      emit(S, 'oil', { u: u.id, x: a.x, y: a.y, face: u.face, safe: !!t.oil });
    },
    end(S, a, u) {
      if (u.prep) u.prep--; if (u.hold != null && --u.grasp <= 0) release(S, u);
      if (isMad(u)) { calm(S, u); u.feud = false; if (S.peace) u.away = 1; } else if (u.away) u.away--; if (u.lost) u.lost--; if (u.yawn) u.yawn--; if (u.hoarse) u.hoarse--;
      if (a.face !== undefined) u.face = a.face;
      u.ct = Math.min(u.ct, 99) - endCost(S) + (u.hurry || 0);
      u.hurry = 0;
      u.slow = false;
      u.bait = null;
      if (a.drunk) emit(S, 'snooze', { u: u.id });
      if (u.ct < 0) u.ct = 0;
      if (u.again) { u.again = false; u.ct = Math.max(100, ...alive(S).filter((o) => o !== u).map((o) => o.ct + 1)); if (u.hp > 0) emit(S, 'again', { u: u.id }); }
      emit(S, 'face', { u: u.id, face: u.face }); if (!S.over) checkEnd(S); if (!S.over) advance(S);
    },
  };
  // ---- 錦囊卡：每場一張、用一次，不佔行動。效果多半落在全地圖的敵人身上 ----
  const under = (S, k) => !!S.spell && S.spell[k] >= S.round; // 持續到下一輪結束的效果
  const slick = (S, v) => !!S.ice || (!!v.side && under(S, 'wax'));
  function fade(S) { for (const k in S.spell || {}) if (S.spell[k] < S.round) { delete S.spell[k]; emit(S, 'fade', { k }); } }
  const targets = (S) => alive(S, 1).filter((v) => cls(v).speed && solid(v) && !v.tied && !v.locked), pals = (S) => alive(S, 0).filter((u) => cls(u).speed);
  const delay = (S, v, n) => { v.ct -= n; }, hush = (S, v) => { S.charges = S.charges.filter((c) => c.unit !== v.id); };
  const spot = (S, k, p) => (k === 'straw' ? free(S, p) && tile(S, p.x, p.y).k !== 'w' && !tile(S, p.x, p.y).fire && targets(S).some((v) => dist(v, p) <= 12) : !terr(tile(S, p.x, p.y)).block);
  const cardTiles = (S) => (S.card && KC.cards.LIST[S.card].pick === 'tile' ? each(S, (x, y) => spot(S, S.card, { x, y })) : []);
  const jealous = (S) => { const l = targets(S); return l.map((v) => [v, l.filter((o) => o !== v && dist(o, v) <= 2).sort((a, b) => dist(a, v) - dist(b, v) || a.id - b.id)[0]]).filter((p) => p[1]); };
  // 現在能不能用；不能就回傳原因
  function cardWhy(S) {
    if (!S.card || S.spent || !CARD[S.card]) return '用過了';
    if (S.active === null || active(S).side || isMad(active(S))) return '還沒輪到';
    if (S.flop) return '剛剛答錯，下一位再試';
    const l = targets(S), k = S.card, mine = pals(S);
    if (k === 'treats') return mine.some((u) => u.hp < u.max) ? '' : '大家體力都滿的'; if (k === 'garlic') return mine.some((u) => u.ki < MAX_KI) ? '' : '大家的氣都滿了'; if (k === 'boots') return '';
    if (k === 'gale') return l.length + mine.filter(solid).length > 1 ? '' : '人太少了';
    if (!l.length) return '場上沒有敵人';
    if (k === 'order') return l.length > 1 ? '' : '只剩一個敵人';
    if (k === 'vinegar') return jealous(S).length ? '' : '敵人站得太散';
    return '';
  }
  const sway = (S, l) => {
    l = l.map((u) => [rnd(S), u]).sort((a, b) => a[0] - b[0]).map((o) => o[1]);
    const at = l.map((u) => ({ x: u.x, y: u.y }));
    l.forEach((u, i) => Object.assign(u, at[(i + 1) % l.length]));
    return l.map((u) => ({ u: u.id, x: u.x, y: u.y }));
  };
  const ids = (l) => l.map((v) => v.id), last = (S, k) => { S.spell = { ...S.spell, [k]: S.round + 1 }; };
  const CARD = {
    fan(S, l, a) {
      const [dx, dy] = DIRS[a.dir];
      emit(S, 'blow', { dir: a.dir });
      l.sort((p, q) => (q.x - p.x) * dx + (q.y - p.y) * dy).forEach((v) => { if (v.hp > 0) push(S, { side: 0 }, v, a.dir, 2); });
    },
    // 最下風的先飛，才不會互相擋住
    grump(S, l) { l.forEach((v) => delay(S, v, GRUMP)); emit(S, 'mark', { list: ids(l), text: '嚇到！晚點行動' }); },
    stale(S, l) { l.forEach((v) => { v.sick = 2; }); emit(S, 'mark', { list: ids(l), text: '肚子好痛！' }); },
    peel(S, l) { l.forEach((v) => { v.slow = true; }); emit(S, 'mark', { list: ids(l), text: '只能走一步' }); },
    order(S, l) { emit(S, 'gale', { list: sway(S, l), order: true }); },
    horn(S, l) { last(S, 'horn'); emit(S, 'mark', { list: ids(l), text: '防禦下降' }); },
    barber(S, l) { last(S, 'barber'); emit(S, 'mark', { list: ids(l), text: '攻擊下降' }); },
    itch(S, l) { l.forEach((v) => { v.ki = 0; hush(S, v); delay(S, v, SCRATCH); }); emit(S, 'mark', { list: ids(l), text: '好癢！氣沒了' }); },
    lids(S, l) { emit(S, 'lids', { list: ids(l) }); l.forEach((v) => hurt(S, v, LID, '鍋蓋砸中')); },
    treats(S) { feed(S, TREAT); },
    vinegar(S) { for (const [v, o] of jealous(S)) if (v.hp > 0 && o.hp > 0) { v.face = dirTo(v, o); emit(S, 'jealous', { u: v.id, v: o.id, face: v.face }); hurt(S, o, SOUR, '吃醋'); } },
    dope(S, l) {
      const nod = l.filter((v) => !v.boss), big = l.filter((v) => v.boss);
      nod.forEach((v) => { v.doze = true; hush(S, v); });
      big.forEach((v) => delay(S, v, NUMB));
      if (nod.length) emit(S, 'mark', { list: ids(nod), text: '睡著了，少一回合' });
      if (big.length) emit(S, 'mark', { list: ids(big), text: '好睏⋯⋯晚點行動' });
    },
    magnet(S, l, a) {
      const list = []; l.sort((p, q) => dist(p, a) - dist(q, a)).forEach((v) => {
        const path = [[v.x, v.y]];
        for (let i = 0; i < 2; i++) {
          const p = DIRS.map(([dx, dy]) => ({ x: v.x + dx, y: v.y + dy })).filter((q) => free(S, q) && tile(S, q.x, q.y).k !== 'w' && dist(q, a) < dist(v, a)
            && Math.abs(tile(S, q.x, q.y).h - tile(S, v.x, v.y).h) <= 2).sort((p1, p2) => Math.abs(p2.x - a.x) + Math.abs(p2.y - a.y) - Math.abs(p1.x - a.x) - Math.abs(p1.y - a.y)
            || tile(S, p1.x, p1.y).fire - tile(S, p2.x, p2.y).fire)[0];
          if (!p) break;
          v.x = p.x;
          v.y = p.y;
          path.push([p.x, p.y]);
        }
        if (path.length > 1) list.push({ u: v.id, path });
      }); emit(S, 'pull', { x: a.x, y: a.y, list }); list.forEach((o) => fall(S, S.units[o.u]));
    },
    straw(S, l, a) {
      const c = CLASSES.dummy, id = S.units.length, hp = Math.round(c.hp * (S.easy ? EASY_HP : 1));
      S.units.push({ id, k: 'dummy', side: 0, x: a.x, y: a.y, mode: '', name: '稻草人', hp, max: hp, ki: 0, ct: 0, face: 1, leader: false, boss: false });
      l.forEach((v) => { v.bait = id; });
      emit(S, 'scarecrow', { v: id, x: a.x, y: a.y, list: ids(l) });
    },
    wax(S, l) { last(S, 'wax'); emit(S, 'mark', { list: ids(l), text: '腳底好滑！' }); },
    boots(S) { last(S, 'boots'); emit(S, 'mark', { list: ids(pals(S)), text: '多走 2 步！', good: true }); },
    garlic(S) { const l = pals(S).filter((u) => u.ki < MAX_KI); l.forEach((u) => { u.ki++; }); emit(S, 'mark', { list: ids(l), text: '氣 +1', good: true }); },
    geese(S, l) {
      const list = l.map((v) => {
        const open = [0, 1, 2, 3].map((d) => [rnd(S), d]).sort((a, b) => a[0] - b[0]).map((o) => o[1]),
          d = open.find((s) => { const p = { x: v.x + DIRS[s][0], y: v.y + DIRS[s][1] }; return free(S, p) && tile(S, p.x, p.y).h <= tile(S, v.x, v.y).h + 1; });
        return { v, d: d === undefined ? open[0] : d };
      });
      emit(S, 'geese', { list: list.map((o) => ({ u: o.v.id, d: o.d })) }); list.forEach(({ v, d }) => { hurt(S, v, PECK, '被鵝啄'); if (v.hp > 0) push(S, { side: 0 }, v, d, 1); });
    },
    bun(S, l) {
      const c = { x: Math.floor(S.w / 2), y: Math.floor(S.h / 2) };
      emit(S, 'bun', c);
      l.sort((a, b) => dist(b, c) - dist(a, c)).forEach((v) => { hurt(S, v, THUD, '被饅頭震飛'); if (v.hp > 0) push(S, { side: 0 }, v, dirTo(c, v), 1); });
      feed(S, CRUMB);
    },
    gale(S, l) { emit(S, 'gale', { list: sway(S, [...l, ...pals(S).filter(solid)]) }); },
  };
  const feed = (S, n) => pals(S).filter((u) => u.hp < u.max).forEach((u) => { const amt = Math.min(n, u.max - u.hp); u.hp += amt; emit(S, 'heal', { u: u.id, amt, hp: u.hp }); });
  ACT.card = (S, a, u) => { // 答錯卡片還在，但這回合不能再試
    const why = cardWhy(S), pick = KC.cards.LIST[S.card] && KC.cards.LIST[S.card].pick;
    must(!why, why);
    must(pick !== 'dir' || [0, 1, 2, 3].includes(a.dir), '先選方向');
    must(pick !== 'tile' || has(cardTiles(S), a), '那裡不能放');
    answer(S, { ...a, type: 'taunt' }, u); if (a.right === false) { S.flop = true; emit(S, 'fizzle', { u: u.id, k: S.card }); return; }
    S.spent = true;
    S.prev = null;
    emit(S, 'card', { u: u.id, k: S.card });
    CARD[S.card](S, targets(S), a);
    S.units.forEach((v) => { if (tower(v)) v.tower.forEach((id) => { S.units[id].x = v.x; S.units[id].y = v.y; }); });
  };
  function act(S, a) {
    must(!S.over, '戰鬥已結束'); must(ACT[a.type], '未知行動'); S.events = []; if (S.fell && a.type !== 'end') return S.events; // 掉進坑裡，後面的動作都做不了
    if (a.crave) emit(S, 'crave', { u: S.active });
    S.force = null;
    const who = active(S), lunch = who.carry === 'box';
    S.brave = a.type === 'attack' && who.side === 0 && !!unitAt(S, a.x, a.y) && sideOf(who, unitAt(S, a.x, a.y)) !== 2;
    ACT[a.type](S, a, who);
    scold(S);
    if (S.bond && !S.over) { gain(S, S.bond, '不打不相識', S.units.find((u) => u.boss)); }
    S.bond = 0;
    if (['attack', 'skill'].includes(a.type)) who.fury = false;
    if (!S.over) escape(S);
    if (['attack', 'skill', 'toss', 'taunt', 'feint'].includes(a.type) || (a.type === 'throw' && !lunch)) expose(S, who);
    S.force = null;
    if (!S.over && a.type !== 'end') munch(S);
    S.units.forEach((u) => { if (riding(u)) { const b = S.units[u.up]; u.x = b.x; u.y = b.y; u.face = b.face; } }); if (!S.over) checkEnd(S);
    if (S.over) S.active = null;
    return S.events;
  }
  KC.engine = {
    aid,
    cardWhy,
    cardTiles,
    targets,
    under,
    LEVELS,
    levels,
    total,
    perks,
    lampsOn,
    inValley,
    canGuide,
    pitTiles,
    untieTiles,
    dareTiles,
    canQin,
    canSweep,
    canTwist,
    giftTiles,
    fuseTiles,
    oilTiles,
    GUIDE,
    TWIST,
    SWEEP,
    isDummy,
    litAt,
    veil,
    decoyTiles,
    lightTiles,
    snuffTiles,
    damTiles,
    canGrip,
    canWail,
    canFlag,
    canCover,
    canSplash,
    hostOf,
    LIT,
    WAIL,
    LURE,
    HIGH,
    SPLASH,
    GUARD,
    shut,
    within,
    canRoar,
    canTurn,
    canDrum,
    canPray,
    canLaunch,
    talkTo,
    canBow,
    canDebate,
    debateTiles,
    debateLines,
    topicOf,
    canShed,
    ROAR,
    SIDE,
    SIGHT,
    askTiles,
    canProbe,
    torchTiles,
    canBeg,
    canLeap,
    canFeint,
    canNap,
    canCower,
    NEED,
    NAP,
    riding,
    tower,
    stackTiles,
    canStack,
    rivalOf,
    bluffTiles,
    bluffLines,
    shotLine,
    canShoot,
    gateTiles,
    on,
    isMad,
    canTaunt,
    tauntTiles,
    tauntLines,
    rehearse,
    skillBreaks,
    canBlind,
    broken,
    liftTiles,
    canLift,
    throwTiles,
    tossTiles,
    throwPlan,
    tossPlan,
    create,
    act,
    active,
    alive,
    unitAt,
    tile,
    terr,
    cls,
    dist,
    dirTo,
    reach,
    pathOf,
    attackTiles,
    skillTiles,
    skillArea,
    skillVictims,
    predict,
    forecast,
    rnd,
    COST,
    MAX_KI,
    FIRE_DMG,
    COMBO,
    forceOf,
    scale
  };
})();
