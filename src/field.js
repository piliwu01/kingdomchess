(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const { OOPS, SOLEMN, CLASSES, TERRAIN } = KC.data;
  const W = 100, H = 54, Z = 24;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const img = {}; let cv, ctx, onTile, onHover, onPanic, hooks = {}, flash = 0; // flash 打雷的白光
  let S = null, V = [], tiles = [], rot = 0, zoom = 1, panX = 0, panY = 0, fit = 1, marks = {}, active = null, night = false, hover = null;
  let auto = true, toX = 0, toY = 0, inset = 0; // auto 玩家還沒自己縮放；toX／toY 鏡頭要移去哪；inset 窄螢幕上方留給資訊卡
  const PROP_W = [
    74,
    62,
    66,
    72,
    92,
    64,
    78,
    78,
    50,
    84,
    118,
    104,
    92,
    70,
    94,
    84,
    78,
    104,
    104,
    100,
    112,
    74,
    70,
    66,
    104,
    124,
    128,
    78,
    96,
    66,
    56,
    84,
    46,
    50,
    104,
    92,
    66,
    78,
    96,
    104,
    84,
    92,
    88,
    58,
    58,
    74,
    90,
    74
  ];
  const BIG = {
    chengyuanzhi: 1.18,
    dongzhuo: 1.2,
    dianwei: 1.14,
    lvbu: 1.3,
    sao: 1.25,
    dilu: 1.25,
    zhanghe: 1.08,
    kongming: 1.12,
    zhaoyun: 1.1,
    jiling: 1.1,
    goose: 0.86,
    xiahou: 1.08,
    kmboat: 1.5,
    lsboat: 1.5,
    strawboat: 1.45,
    xuchu: 1.15,
    zhangzhao: 1.15,
    guotai: 1.12,
    machao: 1.08,
    huangzhong: 1.08,
    caobare: 1.05,
    pangde: 1.12,
    sunquan: 1.12,
    guanold: 1.2,
    xiahouyuan: 1.06,
    liuold: 1.08,
    yanyan: 1.08,
    elephant: 1.45,
    menghuo: 1.15,
    stonie: 1.1,
    hande: 1.12,
    zhaoold: 1.1,
    sima: 1.08,
    woodox: 1.12
  };
  const stg = () => KC.data.STAGES.find((s) => s.id === S.stage); // 個子大，或頭上的裝飾讓身體看起來變小
  const STEP = 46; // 疊羅漢每一層的高度
  const GROW = { bandit: 1.22, dengmao: 1.5, chengyuanzhi: 1.06, liubei: 1.1, guanyu: 1.2, archer: 1.08, spear: 1.1, huangfu: 1.05, dianwei: 1.15 }; // 舉物圖與原圖的比例差
  let routed = [false, false]; // 主將已倒下、全軍大亂的一方
  let wet = false; // 上方谷下雨了
  let omen = null, itchy = null, ice = false, flock = null; // 天降怪事：預告的格子、結冰、衝過去的鵝 [{x, y, z, hop, back, flip}]
  let loose = null; // 飛在空中或滾動中的東西 {k, hot, x, y, z, lift, spin}
  const BLIND_SAY = ['誰把燈關了？', '我瞎了！我瞎了！', '天怎麼黑了？', '這草⋯⋯還挺香的。'];
  const PANIC_SAY = [['主將飛走了！怎麼辦！', '我、我想回家！'], ['老大沒了！快逃啊！', '那今天的便當誰發？']];
  const fx = []; // {t0, dur, draw(k)}
  const wait = (ms) => new Promise((r) => setTimeout(r, calm ? ms / 3 : ms));

  // 圖片：同一張只抓一次；抓不到會再試兩次，還是不行就先留空白，下次進關卡再抓
  const coming = {};
  function fetchOne(n, low) {
    return coming[n] || (coming[n] = new Promise((ok) => {
      let tries = 0;
      const go = () => {
        const im = new Image();
        if (low) im.fetchPriority = 'low';
        im.onload = () => ok(true);
        im.onerror = () => { if (++tries < 3) return setTimeout(go, 500 * tries); img[n] = new Image(); delete coming[n]; ok(false); };
        im.src = `assets/${n}.webp`;
        img[n] = im;
      };
      go();
    }));
  }
  // 背景預抓分批低優先，換關時停止舊佇列。開場必備圖仍可直接插隊。
  let generation = 0;
  async function background(names, ticket, size, pause) {
    const queue = names.filter((k) => !coming[k]);
    for (let i = 0; i < queue.length; i += size) {
      await new Promise((resolve) => setTimeout(resolve, pause + Math.random() * pause));
      if (generation !== ticket) return;
      await load(queue.slice(i, i + size), { low: true });
    }
  }
  function load(names, { step, low } = {}) { let n = 0; return Promise.all(names.map((k) => fetchOne(k, low).then(() => { if (step) step(++n / names.length); }))); }
  const COMMON = () => [... new Set([...Array(6).keys()].flatMap((i) => ['ground' + i, 'fx' + i, 'fxt' + i]).concat(['ground6'], [...Array(48).keys()].map((i) => 'props' + i), [
    'worn0',
    'worn1',
    'worn2',
    'hayhead0',
    'smash0',
    'tag0',
    'tag1',
    'tag2',
    'tag3',
    'tag4',
    'tag5',
    'bento0',
    'ui/mad',
    'ui/laugh',
    'ui/oops',
    'ui/combo',
    'ui/stack',
    'ui/topple',
    'ui/charm',
    'ui/jealous',
    'ui/lost',
    'ui/defect',
    'ui/flood',
    'ui/shoot',
    'ui/cower',
    'ui/doubt',
    'ui/pass',
    'ui/explain',
    'ui/drum',
    'ui/guise',
    'ui/torch',
    'ui/beg',
    'ui/leap',
    'ui/noise',
    'ui/feint',
    'ui/nap',
    'ui/thunder',
    'ui/alert',
    'ui/sleep',
    'ui/wet',
    'ui/panic',
    'ui/leader',
    'ui/boss',
    ...'guide pit untie dare qin sweep twist gift fuse oil heart suspect tea'.split(' ').map((n) => 'ui/' + n),
    ...'roar hoarse face arrows turn pray plead chuckle grace court shed shave wind sk-maid decoy light grip toast wail cry flag dam cover splash raft coffin away bond'.split(' ').map((n) => 'ui/' + n)
  ]))];
  const poses = (k) => [0, 1, 2, 3, 4, 5].map((i) => k + i).concat(CLASSES[k] && CLASSES[k].lift ? [0, 1, 2, 3].map((i) => 'lift-' + k + i) : []);
  // 一關要用的圖：first 是開場就看得到的，rest 可以邊打邊抓
  function cast(st, map, units) {
    const on = units.map((u) => u.k),
      kinds = new Set([
        ...on,
        ...(st.waves || []).map((w) => w[1]),
        ...(units.some((u) => u.leader && u.k === 'caocao') ? ['caobare'] : []),
        ...(st.decoy ? ['dummy'] : []),
        ...(KC.data.oddsOf(st.id).includes('goose') ? ['goose'] : [])
      ]);
    const first = new Set([
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => 'ground' + i),
      'tag0',
      'tag1',
      'tag2',
      'tag3',
      'tag4',
      'tag5',
      'bento0',
      'ui/leader',
      'ui/boss',
      ...map.flat().map((t) => TERRAIN[t.k].prop).filter((p) => p !== undefined).map((p) => 'props' + p),
      ...on.flatMap((k) => [k + 0, k + 3])
    ]);
    return { first: [...first], rest: [...kinds].flatMap(poses).concat(COMMON()).filter((n) => !first.has(n)) };
  }
  // 先把下一關抓好，等學生按下去就不用等
  async function preload(id) {
    const st = KC.data.STAGES.find((s) => s.id === id); if (!st || st.soon || (navigator.connection && navigator.connection.saveData)) return;
    const S1 = KC.engine.create(id, 1, true, KC.data.rulesOf(id)), c = cast(st, S1.tiles, S1.units); await background(c.first, generation, 3, 160);
  }

  // 視角旋轉：地圖座標 → 螢幕格座標
  function turn(x, y) { const w = S.w - 1, h = S.h - 1; return [[x, y], [h - y, x], [w - x, h - y], [y, w - x]][rot]; }
  const size = () => (rot % 2 ? [S.h, S.w] : [S.w, S.h]);
  function at(x, y, z) { const [a, b] = turn(x, y); return { x: ((a - b) * W) / 2, y: ((a + b) * H) / 2 - z * Z, d: a + b }; } // 格子上角
  const hAt = (x, y) => { const t = tiles[Math.round(y)] && tiles[Math.round(y)][Math.round(x)]; return t ? t.h : 0; };

  function resize() {
    const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!r.width || !S) return;
    cv.width = r.width * d; cv.height = r.height * d; const n = S.w + S.h;
    inset = r.width <= 760 ? 74 * d : 0;
    const wide = cv.width / ((n * W) / 2 + 40), tall = (cv.height - inset) / ((n * H) / 2 + 190); fit = Math.min(wide, tall);
    // 直式螢幕：把棋盤放大到手指好點，看不到的地方用拖曳
    if (auto) zoom = tall > wide ? Math.min(Math.max(1, Math.min(1.7, (84 * d) / (W * fit))), Math.max(tall / wide, inset ? 1.35 : 1)) : 1;
    const u = active !== null && V[active]; if (u) focus(u); [panX, panY] = u ? [toX, toY] : bound(panX, panY); toX = panX; toY = panY;
  }
  function camera() {
    const n = S.w + S.h, s = fit * zoom, [a, b] = size();
    return { s, x: cv.width / 2 + panX - (((a - b) * W) / 4) * s, y: (cv.height + inset) / 2 + panY - ((n * H) / 4 - 50) * s };
  }
  function bound(x, y, slack = 0) { // 鏡頭不要移到棋盤外面
    const n = S.w + S.h, s = fit * zoom, mx = Math.max(0, (((n * W) / 2 + 40) * s - cv.width) / 2) + slack, my = Math.max(0, (((n * H) / 2 + 190) * s - cv.height + inset) / 2) + slack;
    return [Math.max(-mx, Math.min(mx, x)), Math.max(-my, Math.min(my, y))];
  }
  function diamond(p, k = 0) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + k * H);
    ctx.lineTo(p.x + W * (0.5 - k), p.y + H / 2);
    ctx.lineTo(p.x, p.y + H * (1 - k));
    ctx.lineTo(p.x - W * (0.5 - k), p.y + H / 2);
    ctx.closePath();
  }
  function top(im, p, u, v) { // 每張材質鋪 2×2 格
    const s = im.naturalWidth / 2;
    if (!s) return;
    ctx.save();
    ctx.transform(W / 2 / s, H / 2 / s, -W / 2 / s, H / 2 / s, p.x, p.y);
    ctx.drawImage(im, u * s, v * s, s, s, 0, 0, s + 0.8, s + 0.8);
    ctx.restore();
  }
  function wall(p, right, drop, u) {
    const im = img.ground5, s = im.naturalWidth / 2, hh = drop * Z; if (hh <= 0 || !s) return;
    ctx.save();
    if (right) ctx.transform(W / 2 / s, -H / 2 / s, 0, 1, p.x, p.y + H); else ctx.transform(W / 2 / s, H / 2 / s, 0, 1, p.x - W / 2, p.y + H / 2);
    ctx.drawImage(im, u * s, 0, s, Math.min(s * 2, hh * 2), 0, 0, s, hh); ctx.fillStyle = right ? 'rgba(30,16,8,.5)' : 'rgba(30,16,8,.22)'; ctx.fillRect(0, 0, s, hh); ctx.restore();
  }
  function sprite(im, x, y, w) { if (im && im.naturalWidth) { const h = (w * im.naturalHeight) / im.naturalWidth; ctx.drawImage(im, x - w / 2, y - h, w, h); } }
  function label(text, x, y, sz, fill) {
    ctx.font = `900 ${sz}px "Microsoft JhengHei","PingFang TC",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = sz / 4;
    ctx.strokeStyle = '#1d1713';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  // 被搬動的東西，以中心旋轉
  function drawProp(k, hot, x, y, spin) {
    const n = k === 'box' ? -1 : TERRAIN[k].prop, im = hot ? img.fxt4 : n < 0 ? img.bento0 : img['props' + n];
    if (!im || !im.naturalWidth) return;
    const w = n < 0 ? 50 : PROP_W[n], h = (w * im.naturalHeight) / im.naturalWidth;
    ctx.save(); ctx.translate(x, y - h / 2); ctx.rotate(spin); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore(); return h;
  }
  // 輪到的角色：腳下光圈向外擴散，加上一道光柱
  function spotlight(u, cx, cy, now) {
    const rgb = u.side ? '255,90,60' : '255,215,80';
    for (let i = 0; i < 2; i++) {
      const k = calm ? 0.4 : (now / 1100 + i / 2) % 1;
      ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.strokeStyle = `rgba(${rgb},${1 - k})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 27 + k * 34, 13 + k * 17, 0, 0, 7);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(0, cy, 0, cy - 190); g.addColorStop(0, `rgba(${rgb},.62)`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 3);
    ctx.lineTo(cx - 44, cy - 190);
    ctx.lineTo(cx + 44, cy - 190);
    ctx.lineTo(cx + 30, cy + 3);
    ctx.ellipse(cx, cy + 3, 30, 14, 0, 0, Math.PI);
    ctx.fill();
  }
  // 名牌最後畫，不會被樹或別人擋住：木牌隨名字長短延伸，下面一隻手戳著輪到的人。
  // 木牌若蓋到別人，亮相片刻就淡出，只留手指。
  let shown = null, since = 0;
  function pointer(u, now) {
    const board = img['tag' + (u.side ? 1 : 0)], hand = img['tag' + (u.side ? 3 : 2)]; if (!board?.naturalWidth || !hand?.naturalWidth) return;
    const p = pos(u.x, u.y), c = camera(), text = CLASSES[u.k].name, poke = calm ? 0 : Math.abs(Math.sin(now / 230)) * 9;
    let y = at(u.x, u.y, u.z).y + H / 2 - 104 - (u.carry ? 74 : 0) - u.lift - riders(u).length * STEP;
    const big = Math.min(2.2, Math.max(1, (0.85 * Math.min(devicePixelRatio || 1, 2)) / (fit * zoom))); // 畫面小時名牌不跟著縮小
    y = Math.max(y, (6 - c.y) / c.s + 82 * big); // 站在最高處時名牌仍留在畫面內
    ctx.save(); ctx.translate(p.x, y); ctx.scale(big, big);
    const hh = 38, hw = hh * hand.naturalWidth / hand.naturalHeight; ctx.drawImage(hand, -hw / 2, -hh - poke, hw, hh);
    if (shown !== u.id) { shown = u.id; since = now; }
    const over = V.some((v) => {
      if (v === u || v.gone || v.up !== null) return false;
      const q = at(v.x, v.y, v.z), foot = q.y + H / 2 - v.lift;
      return Math.abs(q.x - p.x) < 62 * big + 20 && foot > y - 71 * big && foot - 90 < y - 33 * big;
    });
    if (over) ctx.globalAlpha = Math.max(0, Math.min(1, (2100 - (now - since)) / 300));
    ctx.translate(0, -52); if (!calm) ctx.rotate(Math.sin(now / 520) * 0.025 - (u.side ? 0.035 : 0));
    ctx.font = '700 22px "DFKai-SB","BiauKai","標楷體","Kaiti TC",serif';
    const h = 38, k = h / board.naturalHeight, sw = board.naturalWidth, cap = sw * 0.2, cw = cap * k, mid = Math.max(20, ctx.measureText(text).width - cw * 0.7), x = -mid / 2 - cw;
    ctx.drawImage(board, 0, 0, cap, board.naturalHeight, x, -h / 2, cw + 0.5, h);
    ctx.drawImage(board, cap, 0, sw - cap * 2, board.naturalHeight, x + cw, -h / 2, mid, h);
    ctx.drawImage(board, sw - cap, 0, cap, board.naturalHeight, x + cw + mid - 0.5, -h / 2, cw + 0.5, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,12,8,.75)';
    ctx.strokeText(text, 0, 1);
    ctx.fillStyle = '#fff3cf';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }
  // 血條：細框加上有光澤的血量，低於三成會閃
  function gauge(u, cx, y, now) {
    const w = 46, k = Math.max(0, u.hp / u.max), fr = img['tag' + (u.side ? 5 : 4)], [hi, lo] = u.side ? ['#ff9a6b', '#cf2f1f'] : ['#b4ec6a', '#3f9a3a'];
    ctx.fillStyle = '#1d1713'; ctx.beginPath(); ctx.roundRect(cx - w / 2 - 2, y - 2, w + 4, 10, 5); ctx.fill();
    if (fr?.naturalWidth) ctx.drawImage(fr, cx - w / 2 - 5, y - 4, w + 10, 14);
    if (k > 0) {
      const g = ctx.createLinearGradient(0, y, 0, y + 6);
      g.addColorStop(0, hi);
      g.addColorStop(1, lo);
      ctx.save();
      if (k < 0.3 && !calm) ctx.globalAlpha *= 0.8 + 0.2 * Math.sin(now / 130);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, y, Math.max(4, w * k), 6, 3);
      ctx.fill();
      ctx.restore();
    }
  }
  // 是否擋在輪到的角色前面
  function covers(x, y, d) {
    const a = active !== null && V[active]; if (!a || a.gone) return false; const q = at(a.x, a.y, a.z), dy = y - (q.y + H / 2);
    return d > q.d && Math.abs(x - q.x) < 56 && dy > 0 && dy < 84;
  }
  function drawUnit(u, now) {
    const p = at(u.x, u.y, u.z), cx = p.x, cy = p.y + H / 2; if (u.id !== active && covers(cx, cy, p.d)) ctx.globalAlpha = 0.5;
    paintUnit(u, now, p, cx, cy, 0);
    riders(u).forEach((r, i) => { r.face = u.face; paintUnit(r, now, p, cx + (calm ? 0 : Math.sin(now / 330 + i) * 3 * (i + 1)) + u.ox, cy - STEP * (i + 1) - u.lift, i + 1); });
    V.forEach((r) => { if (r.held && r.up === u.id) { r.face = u.face; paintUnit(r, now, p, cx + 40 + u.ox, cy + 3 - u.lift, 1); } });
    ctx.globalAlpha = 1;
  }
  const hides = (p) => V.some((u) => { if (u.gone || u.up !== null) return false; const q = at(u.x, u.y, u.z); return q.d < p.d && Math.abs(q.x - p.x) < 52 && p.y - q.y > -6 && p.y - q.y < 92; });
  // 城牆、民房擋住人就變淡
  const riders = (u) => (S.units[u.id].tower || []).map((id) => V[id]).filter((r) => r.up === u.id);
  function paintUnit(u, now, p, cx, cy, floor) { // floor：疊羅漢的第幾層，0 是地面
    const dir = (u.face + rot) % 4, back = dir === 2 || dir === 3, flip = dir === 0 || dir === 3;
    const K = u.skin || u.k, base = (KC.feet[K] || [[0.5, 0.95, 0.8]])[0], hold = u.pose === 3 || u.pose === 4 || (u.pose === 0 && u.carry); // 3 舉著、4 扔出去
    let grow = 1, im = img[K + ((back ? 3 : 0) + (hold ? 0 : u.pose))], f = (KC.feet[K] || [])[(back ? 3 : 0) + (hold ? 0 : u.pose)] || [0.5, 0.95, 0.8];
    if (!im?.naturalWidth) { const i = back ? 3 : 0; im = img[K + i]; f = (KC.feet[K] || [])[i] || f; } // 這個姿勢還在下載，先用站姿
    if (hold) { const i = (back ? 2 : 0) + (u.pose === 4 ? 1 : 0), l = img['lift-' + u.k + i]; if (l && l.naturalWidth) { im = l; f = KC.feet['lift-' + u.k][i]; grow = 1.24 * (GROW[u.k] || 1); } }
    if (!floor && S.raft && !u.side && tiles[Math.round(u.y)][Math.round(u.x)].k === 'w') sprite(img['ui/raft'], cx, cy + 50, 142);
    if (!floor) {
      ctx.fillStyle = 'rgba(20,14,10,.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 25, 11, 0, 0, 7);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = u.side ? '#d2402a' : '#2d6f9e';
      ctx.stroke();
    }
    if (u.id === active) spotlight(u, cx, cy, now);
    if (!im || !im.naturalWidth) return;
    const breath = calm ? 0 : Math.sin(now / 260 + u.id * 1.7) * (u.id === active ? 0.045 : 0.02), size = grow * 88 / base[2] * (BIG[u.k] || 1);
    ctx.save(); if (u.fade) ctx.globalAlpha *= 1 - u.fade; ctx.translate(cx + u.ox, cy + 6 - u.lift); ctx.rotate(u.spin); ctx.scale((flip ? -1 : 1) * (1 - breath) * u.scale, (1 + breath) * u.scale);
    if (u.id === active) { ctx.shadowColor = u.side ? '#ff5a3c' : '#ffe27a'; ctx.shadowBlur = 22; }
    ctx.drawImage(im, -f[0] * size, -f[1] * size, size, size); ctx.restore();
    if (floor) return; const high = riders(u).length * STEP;
    if (S.units[u.id].guise && u.guise && !u.gone && !u.spin) sprite(img['ui/guise'], cx + u.ox - 40, cy - 66 - u.lift, 32);
    if (u.id === itchy && !u.gone && !u.spin) sprite(img['ui/alert'], cx + u.ox + 44, cy - 62 - u.lift, 44);
    if (u.cry && !u.gone && !u.spin) sprite(img['ui/cry'], cx + u.ox + 42, cy - 62 - u.lift, 40);
    if (u.fury && !u.gone && !u.spin) sprite(img['ui/flag'], cx + u.ox - 42, cy - 62 - u.lift, 38);
    if (u.brace && !u.gone && !u.spin) sprite(img['ui/cover'], cx + u.ox - 42, cy - 62 - u.lift, 38);
    if (u.tied && !u.gone && !u.spin) sprite(img['ui/untie'], cx + u.ox, cy - 14 - u.lift, 46);
    if (u.locked && !u.gone && !u.spin) sprite(img['ui/twist'], cx + u.ox - 42, cy - 62 - u.lift, 38);
    if (u.robe && !u.gone && !u.spin) sprite(img['ui/shed'], cx + u.ox - 42, cy - 62 - u.lift, 40);
    if (u.hoarse && !u.gone && !u.spin) sprite(img['ui/hoarse'], cx + u.ox + 44, cy - 64 - u.lift, 34);
    if (u.hid && !u.gone && !u.spin) label('找不到我', cx, cy - 112 - u.lift, 14, '#8cf07a');
    if (CLASSES[u.k].boat && !u.gone && !u.spin) label(`箭 ${u.load[u.turned ? 1 : 0]}／${KC.engine.SIDE}`, cx, cy - 112 - u.lift, 16, u.load[u.turned ? 1 : 0] >= KC.engine.SIDE ? '#ff8a70' : '#ffe27a');
    if (S.units[u.id].doze && !u.cry && !u.gone && !u.spin) sprite(img['ui/sleep'], cx + u.ox + 40, cy - 70 - u.lift, 38);
    if (S.units[u.id].lost && !u.gone && !u.spin) sprite(img['ui/lost'], cx + u.ox + 44, cy - 74 - u.lift, 36);
    if (u.mad && !u.gone && !u.spin) {
      const b = img['ui/mad'], s = 36 + (calm ? 0 : Math.sin(now / 90) * 3);
      if (b?.naturalWidth) ctx.drawImage(b, cx + u.ox + 44 - s / 2, cy - 92 - u.lift - s / 2, s, s);
    }
    if (u.carry) {
      const wob = calm ? 0 : Math.sin(now / 170 + u.id) * 0.07;
      drawProp(u.carry, u.hot, cx + u.ox + (u.hx || 0) + ((f[3] || f[0]) - f[0]) * size * (flip ? -1 : 1), cy + 18 - f[2] * size - u.lift + (u.hy || 0), wob);
    }
    if (u.hay && !u.gone) { const fat = u.k === 'chengyuanzhi'; sprite(img.hayhead0, cx + u.ox + (fat ? (flip ? -11 : 11) : 0), cy - (fat ? 34 : 24) - u.lift, fat ? 94 : 78); } // 整顆頭罩住，看不到眼睛
    if (!u.gone && !u.spin) {
      const w = 46, y = cy - 96 - u.lift - high; gauge(u, cx, y, now);
      if (u.leader || u.boss) { const b = img[u.leader ? 'ui/leader' : 'ui/boss']; if (b && b.naturalWidth) ctx.drawImage(b, cx - w / 2 - 27, y - 11, 26, 26); }
      if (routed[u.side] && img['ui/panic']?.naturalWidth) ctx.drawImage(img['ui/panic'], cx - w / 2 - 29, y - 13, 28, 28);
      if (S.charges.some((c) => c.unit === u.id)) label('準備中', cx, y - 12, 14, '#ffc53d');
    }
  }
  function draw(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); const c = camera(); ctx.setTransform(c.s, 0, 0, c.s, c.x, c.y);
    const items = [];
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) items.push({ d: at(x, y, 0).d, k: 0, x, y });
    V.forEach((u) => { if (!u.gone && u.up === null) items.push({ d: at(u.x, u.y, 0).d + 0.02, k: 1, u }); });
    if (flock) flock.forEach((g) => items.push({ d: at(g.x, g.y, 0).d + 0.04, k: 3, g }));
    if (loose) items.push({ d: at(loose.x, loose.y, 0).d + 0.03, k: 2 });
    items.sort((a, b) => a.d - b.d || a.k - b.k);
    const [cw, ch] = size();
    for (const it of items) {
      if (it.k === 3) { // 鵝群：借用大鵝的圖
        const g = it.g, p = at(g.x, g.y, g.z), dir = (g.dir + rot) % 4, y = p.y + H / 2; ctx.fillStyle = 'rgba(20,14,10,.3)'; ctx.beginPath(); ctx.ellipse(p.x, y + 3, 22, 9, 0, 0, 7); ctx.fill();
        ctx.save(); ctx.translate(p.x, y - g.hop); ctx.scale(dir === 0 || dir === 3 ? -1 : 1, 1); sprite(img['goose' + (dir > 1 ? 4 : 1)], 0, 8, 84); ctx.restore(); continue;
      }
      if (it.k === 2) {
        const p = at(loose.x, loose.y, loose.z), y = p.y + H * 0.8;
        ctx.fillStyle = 'rgba(20,14,10,.3)';
        ctx.beginPath();
        ctx.ellipse(p.x, y - 6, 26, 11, 0, 0, 7);
        ctx.fill();
        drawProp(loose.k, loose.hot, p.x, y - loose.lift, loose.spin);
        continue;
      }
      if (it.k) { drawUnit(it.u, now); continue; }
      const { x, y } = it, t = tiles[y][x], T = TERRAIN[t.k], p = at(x, y, t.h), [a, b] = turn(x, y);
      const nb = (da, db) => {
        const A = a + da, B = b + db;
        if (A >= cw || B >= ch) return -1.2;
        const w = S.w - 1, h = S.h - 1;
        const [mx, my] = [[A, B], [B, h - A], [w - A, h - B], [w - B, A]][rot];
        return tiles[my][mx].h;
      };
      wall(p, false, t.h - nb(0, 1), a & 1); wall(p, true, t.h - nb(1, 0), b & 1);
      top(img['ground' + T.tex], p, x & 1, y & 1);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(30,20,10,.28)'; diamond(p); ctx.stroke();
      const key = x + ',' + y;
      if (ice) {
        diamond(p, 0.02);
        ctx.fillStyle = 'rgba(176,228,255,.55)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath();
        ctx.moveTo(p.x - 18, p.y + H * 0.5);
        ctx.lineTo(p.x - 2, p.y + H * 0.36);
        ctx.moveTo(p.x + 2, p.y + H * 0.66);
        ctx.lineTo(p.x + 14, p.y + H * 0.55);
        ctx.stroke();
      }
      if (omen && omen.has(key)) {
        const g = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 200);
        diamond(p, 0.04);
        ctx.fillStyle = `rgba(178,72,255,${0.5 + 0.25 * g})`;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(255,236,130,${0.6 + 0.4 * g})`;
        ctx.stroke();
      }
      if (stg().stars
        && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => tiles[y + b] && tiles[y + b][x + a] && tiles[y + b][x + a].k === '8')) {
          diamond(p, 0);
          ctx.fillStyle = 'rgba(255,196,90,.26)';
          ctx.fill();
        }
      if (stg().lamps) { diamond(p, 0); ctx.fillStyle = KC.engine.litAt({ tiles }, { x, y }) ? 'rgba(255,196,90,.2)' : 'rgba(12,16,58,.42)'; ctx.fill(); } // 夜戰：火盆照得到的地方才亮
      if (marks.move && marks.move.has(key)) { diamond(p, 0.05); ctx.fillStyle = 'rgba(30,110,235,.68)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#d6ecff'; ctx.stroke(); }
      if (marks.range && marks.range.has(key)) { diamond(p, 0.05); ctx.fillStyle = 'rgba(255,190,40,.5)'; ctx.fill(); }
      if (marks.area && marks.area.has(key)) { diamond(p, 0.05); ctx.fillStyle = 'rgba(225,50,30,.65)'; ctx.fill(); }
      S.charges.forEach((q) => {
        if (Math.abs(q.x - x) + Math.abs(q.y - y) <= 1) { diamond(p, 0.07); ctx.lineWidth = 4; ctx.strokeStyle = `rgba(210,30,20,${0.6 + 0.3 * Math.sin(now / 150)})`; ctx.stroke(); }
      });
      if (hover === key) { diamond(p, 0.03); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      if (T.prop !== undefined) {
        const busy = V.some((u) => !u.gone && u.up === null && u.hp > 0 && Math.round(u.x) === x && Math.round(u.y) === y);
        ctx.globalAlpha = 'Am6'.includes(t.k) ? 1 : (busy && !T.block) || covers(p.x, p.y + H / 2, p.d) || (T.fixed && hides(p)) ? 0.45 : 1;
        sprite(img[t.worn ? 'worn' + T.sturdy : 'props' + T.prop], p.x, p.y + H * ('MJARNmnz246'.includes(t.k) ? 0.96 : T.fixed && t.k !== 'h' ? 0.94 : 0.8), PROP_W[T.prop]); ctx.globalAlpha = 1;
      }
      if (t.box && img.bento0) {
        const bob = calm ? 0 : Math.sin(now / 300 + x) * 2.5;
        ctx.fillStyle = 'rgba(20,14,10,.3)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + H * 0.56, 19, 8, 0, 0, 7);
        ctx.fill();
        sprite(img.bento0, p.x, p.y + H * 0.7 + bob, 46);
      }
      if (t.fire) for (let i = 0; i < 3; i++) sprite(img.fx2, p.x + (i - 1) * 24, p.y + H * (i === 1 ? 0.9 : 0.66), 32 + 7 * Math.sin(now / 90 + i * 2 + x));
    }
    if (flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(255,255,240,${Math.min(0.55, flash * 0.55)})`;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(c.s, 0, 0, c.s, c.x, c.y);
    }
    if (night) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(22,34,92,.17)';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(c.s, 0, 0, c.s, c.x, c.y);
    }
    if (KC.data.STAGES.find((s) => s.id === S.stage).river) for (let i = 0; i < 9; i++) { // 江上的大霧：很淡，不能擋住船
      const q = at((i * 5 + 1) % S.w, 4 + ((i * 2) % 6), 0), x = q.x + (calm ? 0 : Math.sin(now / 4200 + i * 1.7) * 60), g = ctx.createRadialGradient(0, 0, 0, 0, 0, 210);
      g.addColorStop(0, 'rgba(240,248,250,.34)');
      g.addColorStop(1, 'rgba(240,248,250,0)');
      ctx.save();
      ctx.translate(x, q.y + H / 2);
      ctx.scale(1, 0.36);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 210, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    if (stg().snow || (stg().rain && !S.raft) || wet) { // 飄雪、下雨
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const snow = stg().snow, d = Math.min(devicePixelRatio || 1, 2), t = calm ? 0 : now;
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.strokeStyle = 'rgba(205,228,245,.4)';
      ctx.lineWidth = 1.5 * d;
      for (let i = 0; i < 60; i++) {
        const x = (i * 197.3 * d + (snow ? Math.sin(t / 1500 + i) * 26 : -t * 0.12)) % cv.width,
          y = (i * 91.7 * d + t * (snow ? 0.035 + (i % 5) * 0.008 : 0.9) * d) % cv.height,
          X = x < 0 ? x + cv.width : x;
        ctx.beginPath();
        if (snow) { ctx.arc(X, y, (1.4 + (i % 3) * 0.8) * d, 0, 7); ctx.fill(); } else { ctx.moveTo(X, y); ctx.lineTo(X - 4 * d, y + 20 * d); ctx.stroke(); }
      }
      ctx.setTransform(c.s, 0, 0, c.s, c.x, c.y);
    }
    const act = active !== null && V[active]; if (act && !act.gone && !act.spin && act.pose === 0) pointer(act, now);
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], k = (now - f.t0) / f.dur; if (k >= 1) fx.splice(i, 1); else if (k >= 0) { ctx.save(); f.draw(k); ctx.restore(); } }
  }
  let last = 0;
  let oops = '';
  let covered = false;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!S || covered || document.hidden || cv.parentElement.hidden || now - last <= 24) return;
    last = now;
    const k = calm ? 1 : 0.16;
    panX += (toX - panX) * k;
    panY += (toY - panY) * k;
    try { draw(now); } catch (e) { if (oops !== e.message) { oops = e.message; reportError(e); } } // 一格畫壞了，下一格照畫
  }

  const pos = (x, y) => { const p = at(x, y, hAt(x, y)); return { x: p.x, y: p.y + H / 2 }; };
  const add = (dur, drawFn, delay = 0) => fx.push({ t0: performance.now() + delay, dur, draw: drawFn });
  function tween(dur, f) { // 計時器驅動，分頁隱藏也會完成
    if (calm) dur /= 3; const t0 = performance.now();
    return new Promise((ok, no) => {
      const id = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / dur);
        try { f(k); } catch (e) { clearInterval(id); no(e); return; }
        if (k >= 1) { clearInterval(id); ok(); }
      }, 16);
    });
  }
  function floatText(u, text, color, sz = 30, delay = 0, up = 0) {
    const p = pos(u.x, u.y);
    add(1000, (k) => { ctx.globalAlpha = Math.min(1, 3 - k * 3); label(text, p.x, p.y - 82 - up - Math.sin(Math.min(1, k * 2) * Math.PI / 2) * 34, sz, color); }, delay);
  }
  function say(u, text) {
    const v = V[u]; if (!v || v.gone) return;
    add(1700, (k) => {
      const p = pos(v.x, v.y);
      ctx.globalAlpha = Math.min(1, k * 12, (1 - k) * 8);
      ctx.font = '700 19px "Microsoft JhengHei","PingFang TC",sans-serif';
      const w = ctx.measureText(text).width + 24, y = p.y - 128, c = camera();
      const big = Math.min(2.4, Math.max(1, (0.8 * Math.min(devicePixelRatio || 1, 2)) / (fit * zoom))),
        half = (w / 2 + 6) * big * c.s,
        sx = p.x * c.s + c.x,
        bx = half * 2 > cv.width ? 0 : (Math.max(half, Math.min(cv.width - half, sx)) - sx) / (big * c.s);
      // 手機上字不縮小，也不超出畫面
      ctx.translate(p.x, y + 28); ctx.scale(big, big); ctx.translate(-p.x, -(y + 28));
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1d1713'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(p.x - w / 2 + bx, y - 19, w, 36, 12); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 8, y + 16);
      ctx.lineTo(p.x, y + 28);
      ctx.lineTo(p.x + 9, y + 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d1713';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, p.x + bx, y);
    });
  }
  // 畫面正中央的大字，太長就縮小，手機也看得清楚
  function banner(text, color, sz) {
    add(1700, (k) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const d = Math.min(devicePixelRatio || 1, 2), s = Math.min(sz * d, (cv.width * 0.92) / text.length);
      ctx.globalAlpha = Math.min(1, k * 10, (1 - k) * 6);
      label(text, cv.width / 2, inset + (cv.height - inset) * 0.3, s * (1 + 0.25 * Math.max(0, 1 - k * 8)), color);
    });
  }
  // 頭旁邊冒出一個圖示，彈一下再消失
  function popIcon(v, name, dur, size) {
    add(dur, (k) => {
      const p = pos(v.x, v.y), b = img[name], s = size * Math.min(1, k * 7) * (1 + 0.12 * Math.sin(k * 30) * (1 - k));
      if (!b?.naturalWidth) return;
      ctx.globalAlpha = Math.min(1, (1 - k) * 5);
      ctx.drawImage(b, p.x + 48 - s / 2, p.y - 40 - s / 2, s, s);
    });
  }
  const any = (l) => l[Math.floor(Math.random() * l.length)];
  const FEED_SAY = ['開飯囉——！', '便當，接好！'], EAT_SAY = ['真香！', '嗝——！', '再來一碗！'], CRAVE_SAY = ['便當！是便當！', '說好管飯的！', '先吃再打！'];
  const STACK_SAY = ['讓我踩一下！', '別動！別動！', '上面空氣真好！', '誰放屁？'], TOPPLE_SAY = ['哇啊啊啊——！', '誰先抖的？', '下面的站好啊！'];
  const JEALOUS_SAY = ['什麼？他也對你眨眼？', '她是我的！', '你剛剛看她三次！三次！'], FEUD_SAY = ['你打我？你居然打我？', '好啊，來真的！', '早就看你不順眼了！'];
  const LOST_SAY = ['往那邊！快追！', '謝謝你啊，好心人！', '曹操，別跑！'], DOUBT_SAY = ['等等⋯⋯你笑得好可疑。', '你這件紅袍，很眼熟喔？'], DEFECT_SAY = ['我不幹了！那邊有熱飯！', '泡水沒加班費，我要跳槽！', '曹老闆，還缺人嗎？'];
  const PEEK_SAY = ['（探頭）真的沒有人嗎？', '裡面⋯⋯好安靜喔。', '他怎麼還在彈琴？'],
    GUIDE_SAY = ['來，往這邊走。', '這顆叫小明，那顆叫小華。', '石頭啊石頭，乖乖躺下。'],
    PIT_SAY = ['挖挖挖！', '再深一點！', '上面鋪點葉子，完美。'],
    FALL_SAY = ['咦？地板呢？', '哇啊——誰挖的！', '這裡怎麼有洞！'],
    EXCUSE = ['這次不算！我肚子餓！', '不算不算！太陽太刺眼！', '不算！是大象先踩到我的！', '⋯⋯這次、這次也不算啦！'],
    DARE_SAY = ['小朋友，來陪老夫練練！', '你爸爸叫你過來！', '誰先來？一起來也行！'],
    QIN_SAY = ['♪叮——咚——', '♪（彈錯一個音）⋯⋯叮。', '♪風好大，扇子好忙——'],
    AFRAID = ['一定有詐⋯⋯一定有詐！', '他為什麼在笑？！', '這個音⋯⋯是暗號！'],
    SWEEP_SAY = ['借過借過，掃地！', '鞋子髒髒的，出去！', '這裡剛掃好耶！'],
    TUG_SAY = ['推⋯⋯推不動！', '一二三，嘿咻！', '牠黏在地上了嗎？'],
    OIL_SAY = ['慢慢來，別灑出來。', '亮起來吧。', '再撐一下，天就亮了。'];
  const PROBE_SAY = {
    caocao: ['嘿嘿，你在怕什麼？', '抬頭，讓我看看英雄長什麼樣。'],
    zhangliao: ['呵呵，劉使君手在抖喔。'],
    maid: ['請用茶。小心，刀很利。', '要不要削個蘋果？用這把。', '（刀光一閃）您的茶。'],
    soldier: ['丞相叫我來看看你。', '你真的只會種菜？'],
    zhangfei: ['起床啦——！', '再不起來，俺點火囉！'],
    goose: ['嘎嘎嘎嘎！', '嘎！']
  };
  const COWER_SAY = {
    疑心: ['我、我連蟑螂都怕！', '嗚嗚，種菜好累喔。', '英雄？那是什麼菜？'],
    緊張: ['吸——吐——吸——吐——', '我不怕，我不怕，嗚嗚。', '（用耳朵把臉遮起來）'],
    慌張: ['吸——吐——吸——吐——', '（偷偷擦汗）', '（用扇子遮住臉，發抖三秒）'],
    吵鬧: ['噓——小聲點。', '對不起對不起，我們很安靜。', '（用氣音說）大家不要動。']
  };
  const ASK_SAY = [['站住！口令！', '你的鬍子怎麼歪歪的？'], ['口令不對！', '鬍子掉了！你是假的！']], ANSWER_SAY = ['口令⋯⋯宵夜？', '自己人自己人！', '我是新來的！'], EXPOSE_SAY = ['糟糕，鬍子掉了！', '啊，被發現了！'];
  const ROAR_SAY = ['燕！人！張！翼！德！在！此！', '誰！敢！跟！俺！打！', '戰又不戰！退又不退！想怎樣！'],
    TURN_SAY = ['掉頭，換另一邊！', '這邊插滿了，請射那邊。'],
    DRUM_SAY = ['咚咚咚！來射我們啊！', '喂——！你們沒吃飯嗎？'],
    PRAY_SAY = ['風啊風，左邊一點。', '天靈靈，地靈靈，東風快點靈！', '轉圈圈，再轉圈圈⋯⋯'];
  const BOW_SAY = ['關將軍，您先請。', '這招我慢慢打，您慢慢擋。', '唉呀，我的箭又「不小心」射歪了。', '您的帽纓真漂亮，借我練一下箭。'], SCOLD_SAY = ['拿刀做什麼！給我出去！', '誰准你嚇我女婿！', '刀放下！茶也放下！'];
  const REPLY = {
    plead: [['（摸鬍子）⋯⋯那天的錦袍，很暖。', '唉⋯⋯丞相別說了。'], ['⋯⋯你到底想說什麼？', '關某的刀，有點想動了。']],
    polite: [['關將軍太客氣了！', '好！這才叫英雄！'], ['⋯⋯你是不是在說我老？', '這句怪怪的，不過謝謝。']],
    court: [['哎呀，嘴真甜！再說一次！', '好，好，越看越順眼！'], ['⋯⋯年輕人，你緊張嗎？', '這話聽起來怪怪的。']]
  };
  const FEINT_SAY = ['救命啊——打不贏啊——！', '（很假地跌倒）哎喲喂！', '來追我啊！啊不對，救命！'],
    CHASE_SAY = ['別跑！', '追！他好弱！'],
    DROWSY_SAY = ['呼啊⋯⋯怎麼突然好睏⋯⋯', '我瞇一下就好⋯⋯'],
    KIN_SAY = ['⋯⋯真的？你再說一次。', '唔⋯⋯俺想一下。'],
    KIN_NO = ['少騙俺！', '你看你看，心虛了！'];
  const WAIL_SAY = ['在下，張遼。', '呵呵，我叫張遼。', '大家好，張遼來了。'],
    CRY_SAY = ['哇——！媽——媽——！', '是張遼——！哇啊啊！', '我要回家！嗚嗚嗚！'],
    TOAST_SAY = ['關將軍，再來一杯！', '不喝就是不給面子！', '乾杯！叮叮噹噹！', '這杯是我爺爺敬的！'],
    TEA_SAY = ['先喝口茶。', '關某的臉，本來就紅。'];
  const FLAG_SAY = [['白旗！大家坐下，吃點心。', '還不急，讓他等。'], ['紅旗！就是現在！', '老將軍，衝——！']],
    WAIT_SAY = ['喂——！下來啊——！', '還要等多久啊！', '哈啊⋯⋯好無聊⋯⋯'],
    SPLASH_SAY = ['水來囉——！', '讓開讓開，潑水！'],
    DECOY_SAY = ['假的俺，站好！', '嘿嘿，這個俺比較瘦。'],
    FRIEND_SAY = ['痛快！再來！', '好力氣！', '你這招，教我！'];
  const MAD_SAY = ['你再說一次！', '別跑！給我站住！', '氣死我啦——！', '我娘都沒這樣說我！'], LAUGH_SAY = ['哈哈哈，在說誰啊？', '你認錯人了吧？', '就這樣？再練練吧！', '謝謝誇獎！'];
  function burst(i, x, y, w, dur = 420, set = 'fx') {
    KC.sound.burst(set + i);
    const p = pos(x, y);
    add(dur, (k) => { ctx.globalAlpha = Math.min(1, (1 - k) * 2.5); sprite(img[set + i], p.x, p.y + 8 + w * 0.15, w * (0.6 + k * 0.6)); });
  }

  async function path(u, list, face, slide) { // 上面有人就一起走
    for (let i = 1; i < list.length; i++) {
      const [ax, ay] = list[i - 1], [bx, by] = list[i], ha = tiles[ay][ax].h, hb = tiles[by][bx].h;
      if (!slide) { u.face = KC.engine.dirTo({ x: ax, y: ay }, { x: bx, y: by }); KC.sound.fx('step'); }
      await tween(slide ? 90 : 150, (k) => {
        u.x = ax + (bx - ax) * k;
        u.y = ay + (by - ay) * k;
        u.z = ha + (hb - ha) * k;
        u.lift = slide ? 0 : Math.sin(k * Math.PI) * (12 + Math.max(0, hb - ha) * 14);
      });
      u.x = bx; u.y = by; u.z = hb; u.lift = 0;
    }
    if (face !== undefined) u.face = face;
  }
  async function shake() { await tween(180, (k) => { panY = toY + Math.sin(k * 22) * 10 * (1 - k); }); }
  const lines = (u, kind) => any(KC.data.linesOf(u.k, kind, stg().solemn, u.side));
  // 逐一播放引擎事件；V 是畫面上的單位狀態，與規則狀態分開
  async function play(events) {
    let group = false, mum = false; const chat = (id, t) => { if (!mum) say(id, t); mum = false; }; // mum：剛出糗，先不喊招
    // 同一招的多個命中只喊一次
    const troop = V; // 播到一半換關就停，免得舊台詞跑到新關卡
    for (const e of events) {
      if (V !== troop) return; const u = e.u !== undefined ? V[e.u] : null; if (u && !u.gone) reveal(u); KC.sound.event(e);
      if (e.t === 'move') { await path(u, e.path, e.face); focus(u); }
      else if (e.t === 'undo') { Object.assign(u, { x: e.x, y: e.y, z: hAt(e.x, e.y), face: e.face }); }
      else if (e.t === 'face') u.face = e.face;
      else if (e.t === 'lift') {
        u.face = e.face; say(e.u, lines(u, 'lift').replace('{n}', { t: '樹', p: '松', c: '桃', r: '石', y: '草', box: '飯' }[e.k])); await wait(260); const p = pos(u.x, u.y), q = pos(e.x, e.y);
        Object.assign(tiles[e.y][e.x], { k: e.left, fire: 0 });
        if (e.k === 'box') tiles[e.y][e.x].box = false;
        burst(e.k === 'y' ? 2 : e.k === 'r' ? 0 : 1, e.x, e.y, 80, 380, 'fxt');
        u.pose = 3;
        u.carry = e.k;
        u.hot = e.hot;
        await tween(420, (k) => { const s = 1 - k; u.hx = (q.x - p.x) * s; u.hy = (q.y - p.y + 90) * s - Math.sin(k * Math.PI) * 26; });
        u.hx = u.hy = 0;
        await tween(180, (k) => { u.ox = Math.sin(k * 25) * 4 * (1 - k); });
        u.ox = 0;
        await wait(200);
      } else if (e.t === 'throw') {
        u.face = e.face;
        chat(e.u, e.k === 'box' ? any(FEED_SAY) : lines(u, 'throw'));
        u.pose = 3;
        await tween(300, (k) => { u.scale = 1 - Math.sin(k * Math.PI) * 0.12; });
        u.scale = 1;
        u.pose = 4;
        u.carry = '';
        const z0 = u.z, z1 = hAt(e.x, e.y), sx = u.x, sy = u.y, turns = e.k === 'r' ? 2 : e.k === 'y' ? 1.5 : 1.25; loose = { k: e.k, hot: e.hot, x: sx, y: sy, z: z0, lift: 90, spin: 0 };
        await tween(460, (k) => {
          Object.assign(loose, { x: sx + (e.x - sx) * k, y: sy + (e.y - sy) * k, z: z0 + (z1 - z0) * k, lift: 90 * (1 - k) + Math.sin(k * Math.PI) * 95, spin: turns * k * Math.PI * 2 });
        });
        const n = e.k === 'y' ? 2 : e.k === 'r' ? 0 : 1;
        e.area.forEach((p) => burst(n, p.x, p.y, 118, 520, 'fxt'));
        floatText({ x: e.x, y: e.y }, { r: '轟隆！', y: '噗！', box: '開飯！' }[e.k] || '啪沙！', '#ffc53d', 34);
        if (!calm && e.k !== 'box') await shake();
        group = e.area.length > 1;
      } else if (e.t === 'roll') {
        for (let i = 1; i < e.path.length && loose; i++) {
          const [a, b] = [e.path[i - 1], e.path[i]], za = hAt(a.x, a.y), zb = hAt(b.x, b.y), s0 = loose.spin;
          await tween(130, (k) => {
            Object.assign(loose, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: za + (zb - za) * k, lift: Math.sin(k * Math.PI) * (6 + Math.max(0, za - zb) * 10), spin: s0 + k * Math.PI });
          });
          burst(0, b.x, b.y, 58, 300, 'fxt');
        }
      } else if (e.t === 'land') {
        if (e.wet) { loose = null; burst(5, e.x, e.y, 110, 600, 'fxt'); floatText({ x: e.x, y: e.y }, '撲通！', '#cfe9ff', 28); tiles[e.y][e.x].k = e.k; await wait(260); }
        else if (e.k) {
          if (loose) {
            const s = { ...loose };
            await tween(150, (k) => { if (loose) Object.assign(loose, { x: s.x + (e.x - s.x) * k, y: s.y + (e.y - s.y) * k, z: s.z + (hAt(e.x, e.y) - s.z) * k, spin: 0 }); });
          }
          loose = null;
          tiles[e.y][e.x].k = e.k;
          tiles[e.y][e.x].fire = 0;
          if (e.k === 'r') tiles[e.y][e.x].box = false;
        }
        else { loose = null; burst(1, e.x, e.y, 90, 420, 'fxt'); }
      } else if (e.t === 'hay') { loose = null; u.hay = true; floatText(u, '看不見！', '#ffc53d', 24, 160); await wait(200); }
      else if (e.t === 'toss') {
        const v = V[e.v], sx = v.x, sy = v.y, sz = v.z, l = CLASSES[u.k].say.grab; u.face = e.face; chat(e.u, l[Math.floor(Math.random() * l.length)]); u.pose = 3; v.pose = 2; await wait(240);
        await tween(320, (k) => { v.x = sx + (u.x - sx) * k; v.y = sy + (u.y - sy) * k; v.z = sz + (u.z - sz) * k; v.lift = 92 * k; }); await wait(260); u.pose = 4;
        const z1 = hAt(e.x, e.y);
        await tween(520, (k) => {
          v.x = u.x + (e.x - u.x) * k;
          v.y = u.y + (e.y - u.y) * k;
          v.z = u.z + (z1 - u.z) * k;
          v.lift = 92 * (1 - k) + Math.sin(k * Math.PI) * 120;
          v.spin = k * Math.PI * 4 + 0.001;
        });
        burst(1, e.x, e.y, 110, 320); if (!calm) await shake(); const z2 = hAt(e.land.x, e.land.y);
        if (e.land.x !== e.x || e.land.y !== e.y) await tween(220, (k) => {
          v.x = e.x + (e.land.x - e.x) * k;
          v.y = e.y + (e.land.y - e.y) * k;
          v.z = z1 + (z2 - z1) * k;
          v.lift = Math.sin(k * Math.PI) * 40;
        });
        Object.assign(v, { x: e.land.x, y: e.land.y, z: z2, lift: 0, spin: 0 }); group = true;
      }
      else if (e.t === 'panic') {
        const list = V.filter((v) => v.side === e.side && !v.gone && v.id !== e.u);
        routed[e.side] = true;
        await wait(250);
        onPanic(e);
        list.forEach((v) => { v.pose = 2; });
        list.slice(0, 2).forEach((v, i) => say(v.id, PANIC_SAY[e.side][i]));
        await tween(900, (k) => { list.forEach((v, i) => { v.lift = Math.abs(Math.sin(k * 14 + i)) * 20; v.ox = Math.sin(k * 26 + i * 2) * 8; }); });
        list.forEach((v) => { v.lift = v.ox = 0; v.pose = 0; });
        await wait(700);
      } else if (e.t === 'blind') {
        say(e.u, BLIND_SAY[Math.floor(Math.random() * BLIND_SAY.length)]);
        await tween(700, (k) => { u.ox = Math.sin(k * 24) * 12; u.lift = Math.abs(Math.sin(k * 12)) * 8; });
        u.ox = u.lift = 0;
        u.hay = false;
        burst(2, u.x, u.y, 110, 460, 'fxt');
        floatText(u, '少一回合', '#ffc53d', 28);
        await wait(420);
      } else if (e.t === 'turn') { active = e.u; u.pose = 0; u.brace = u.locked = false; u.hoarse = !!S.units[e.u].hoarse; focus(u); }
      else if (e.t === 'answer') {
        const up = e.right && e.level ? ['', '普通題！威力加一成五', '難題！威力加三成'][e.level] : ''; if (up) floatText(u, up, '#ffc53d', 28, 0, e.hot ? 128 : 92);
        if (e.hot) {
          popIcon(u, 'ui/combo', 1100, 58);
          floatText(u, `連對 ${e.n} 題！威力加兩成`, '#ffc53d', 28, 0, 92);
          await tween(500, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.22; });
          u.scale = 1;
          await wait(250);
        }
        else if (!e.right) { // 絆一跤，再勉強出手
          say(e.u, any(stg().solemn && !['guanold', 'kongold'].includes(u.k) ? SOLEMN.oops : OOPS[u.k])); popIcon(u, 'ui/oops', 1400, 60); u.pose = 2; const s = Math.random() < 0.5 ? -1 : 1;
          await tween(520, (k) => { u.spin = s * Math.sin(Math.min(1, k * 1.5) * Math.PI / 2) * 1.1; u.lift = Math.sin(Math.min(1, k * 1.6) * Math.PI) * 22; });
          burst(1, u.x, u.y, 90, 320);
          await wait(520);
          await tween(220, (k) => { u.spin = s * 1.1 * (1 - k); });
          u.spin = u.lift = 0;
          u.pose = 0;
          await wait(200);
          mum = true;
        }
      }
      else if (e.t === 'attack') {
        u.fury = false;
        const v = V[e.v]; u.face = e.face; if (mum || Math.random() < 0.5) chat(e.u, lines(u, 'atk')); await wait(260); u.pose = 1; const p = pos(u.x, u.y), q = pos(v.x, v.y);
        if (e.ranged) {
          const a = Math.atan2(q.y - p.y, q.x - p.x);
          add(260, (k) => {
            const x = p.x + (q.x - p.x) * k, y = p.y - 40 + (q.y - p.y) * k - Math.sin(k * Math.PI) * 46;
            ctx.translate(x, y);
            ctx.rotate(a);
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#1d1713';
            ctx.beginPath();
            ctx.moveTo(-22, 0);
            ctx.lineTo(14, 0);
            ctx.stroke();
            ctx.fillStyle = '#ffc53d';
            ctx.beginPath();
            ctx.moveTo(24, 0);
            ctx.lineTo(10, -7);
            ctx.lineTo(10, 7);
            ctx.fill();
          });
          await wait(250);
        }
        else { const dx = Math.sign(q.x - p.x) * 24; await tween(120, (k) => { u.ox = dx * k; }); burst(0, v.x, v.y, 96, 300); }
        u.ox = 0;
      }
        else if (e.t === 'cast') {
          u.face = e.face;
          u.pose = 1;
          chat(e.u, lines(u, 'skill'));
          await tween(520, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.25; });
          u.scale = 1;
          if (e.charging) { floatText(u, '準備中⋯⋯', '#ffc53d', 26); await wait(500); u.pose = 0; }
        }
      else if (e.t === 'skill') {
        u.pose = 1;
        floatText(u, CLASSES[u.k].skill.name + (e.boost ? '・加倍奉還！' : '！'), '#ffc53d', 34, 0, 64);
        await wait(350);
        e.area.forEach((p) => burst(e.fx, p.x, p.y, e.fx === 3 ? 150 : 104, 600));
        await wait(260);
        group = true;
      }
      else if (e.t === 'smash') {
        e.tiles.forEach((p) => {
          tiles[p.y][p.x].k = p.k;
          tiles[p.y][p.x].worn = !!p.worn;
          if (p.was === 'r') burst(0, p.x, p.y, 120, 620, 'fxt'); else burst(0, p.x, p.y, p.worn ? 84 : 130, 620, 'smash');
        });
        floatText(e.tiles[0], e.tiles.every((p) => p.worn) ? '嘎吱⋯⋯' : '嘩啦！', '#ffc53d', 32);
        if (!calm) await shake();
        await wait(160);
      }
      else if (e.t === 'hit') {
        u.hp = e.hp;
        hpNow(u);
        u.pose = 2;
        burst(1, u.x, u.y, 84, 300);
        floatText(u, '-' + e.dmg, '#fff', 32);
        if (e.why) floatText(u, e.why, '#ffc53d', 20, 120);
        if (e.broke) floatText(u, '絕招被打斷！', '#ff8a70', 24, 260);
        await tween(200, (k) => { u.ox = Math.sin(k * 25) * 7 * (1 - k); }); u.ox = 0;
        if (e.ko && stg().solemn) { u.carry = ''; u.hay = false; say(e.u, lines(u, 'ko')); await wait(900); await tween(900, (k) => { u.fade = k; u.spin = k * 0.5; }); u.gone = true; }
        else if (e.ko) {
          u.carry = '';
          u.hay = false;
          say(e.u, lines(u, 'ko'));
          await wait(750);
          const s = pos(u.x, u.y).x > 0 ? 1 : -1;
          await tween(620, (k) => { u.lift = k * k * 620; u.ox = s * k * 330; u.spin = s * k * 14; u.scale = 1 - k * 0.8; });
          u.gone = true;
          const p = pos(u.x, u.y), sx = p.x + s * 330, sy = p.y - 620;
          add(420, (k) => label('✦', sx, Math.max(sy, -90), 46 * Math.sin(k * Math.PI) + 1, '#fff'));
        }
        else { if (!group && Math.random() < 0.35) say(e.u, lines(u, 'hit')); await wait(group ? 90 : 260); }
      } else if (e.t === 'miss') { floatText(u, e.text || '沒打中', '#cfe9ff', 26); await tween(260, (k) => { u.ox = Math.sin(k * Math.PI) * 26; }); u.ox = 0; await wait(250); }
      else if (e.t === 'trait') {
        const T = CLASSES[u.k].trait, P = KC.data.PASSIVE[e.fx], big = e.fx === 'crit';
        if (hooks.trait) await hooks.trait(u, e.fx);
        floatText(u, `${T.name}・${P.cry}`, '#ffe27a', big ? 34 : 25, 0, 58);
        if (big) { burst(0, u.x, u.y, 130, 420); if (!calm) await shake(); } else await wait(260);
      }
      else if (e.t === 'heal') { u.hp = e.hp; hpNow(u); floatText(u, '+' + e.amt, '#8cf07a', 32); await wait(220); }
      else if (e.t === 'haste') { floatText(u, e.slow ? '慢半拍⋯⋯提早一點' : '馬上行動！', '#ffc53d', 28); await wait(400); }
      else if (e.t === 'push') { u.pose = 2; await path(u, e.path, undefined, true); }
      else if (e.t === 'drop') { loose = null; tiles[e.y][e.x].box = true; await wait(200); }
      // ---- 天降怪事 ----
      else if (e.t === 'omen') {
        omen = toSet(e.tiles);
        itchy = e.u !== undefined ? e.u : null;
        if (hooks.odd) await hooks.odd(e.k);
        if (V !== troop) return;
        banner(KC.data.ODD[e.k].soon.replace('{n}', u ? S.units[e.u].name : ''), '#ffe27a', 38);
        if (hooks.meter) hooks.meter();
        await wait(1500);
      }
      else if (e.t === 'manna') {
        omen = null; if (hooks.meter) hooks.meter(); banner('開飯啦——！', '#ffe27a', 52); const from = e.tiles.map((p) => ({ p, z: hAt(p.x, p.y) }));
        add(700, (k) => from.forEach(({ p }) => { const q = pos(p.x, p.y); sprite(img.bento0, q.x, q.y + 10 - 620 * (1 - k * k), 50); }));
        await wait(690);
        e.tiles.forEach((p) => { tiles[p.y][p.x].box = true; burst(1, p.x, p.y, 110, 420, 'fxt'); });
        if (!calm) await shake();
        await wait(450);
      }
      else if (e.t === 'stampede') {
        const l = e.tiles,
          d = KC.engine.dirTo(l[0], l[1]),
          n = l.length,
          [dx, dy] = KC.data.DIRS[d],
          out = (i) => {
            const c = Math.max(0, Math.min(n - 1, i)), a = l[Math.floor(c)], over = i - c;
            return { x: l[0].x + dx * i, y: l[0].y + dy * i, z: hAt(l[Math.round(c)].x, l[Math.round(c)].y), a, over };
          };
        omen = null; if (hooks.meter) hooks.meter(); banner('嘎嘎嘎嘎嘎——！', '#fff', 52); KC.sound.fx('panic');
        await tween(1500, (k) => {
          flock = [0, 1.1, 2, 3.1, 4].map((lag, i) => {
            const o = out(-1.5 + k * (n + 6) - lag);
            return { x: o.x, y: o.y, z: o.z, dir: d, hop: Math.abs(Math.sin(k * 26 + i * 1.3)) * 20, off: o.over < -1.5 || o.over > 1.5 };
          }).filter((g) => !g.off);
        });
        flock = null;
        group = true;
      }
      else if (e.t === 'freeze') {
        omen = null;
        ice = true;
        if (hooks.meter) hooks.meter();
        banner('地板結冰了！一撞就滑！', '#cfe9ff', 44);
        const l = V.filter((v) => !v.gone && v.up === null);
        await tween(1100, (k) => l.forEach((v, i) => { v.spin = Math.sin(k * 16 + i) * 0.22 * (1 - k); v.ox = Math.sin(k * 13 + i * 2) * 9 * (1 - k); }));
        l.forEach((v) => { v.spin = v.ox = 0; });
        await wait(300);
      }
      else if (e.t === 'gale') {
        if (!e.order && !S.odd) omen = null;
        if (hooks.meter) hooks.meter();
        banner(e.order ? '軍令如山，全體換位！' : '大風吹——！', '#ffe27a', e.order ? 42 : 56);
        const l = e.list.map((q) => ({ v: V[q.u], q, x: V[q.u].x, y: V[q.u].y, z: V[q.u].z }));
        if (l[0]) say(l[0].q.u, any(['我的位子呢？！', '誰推我！', '等等，我還沒準備好！']));
        await tween(1500, (k) => l.forEach((f, i) => {
          const m = k * k * (3 - 2 * k);
          f.v.x = f.x + (f.q.x - f.x) * m;
          f.v.y = f.y + (f.q.y - f.y) * m;
          f.v.z = f.z + (hAt(f.q.x, f.q.y) - f.z) * m;
          f.v.lift = Math.sin(k * Math.PI) * (110 + (i % 3) * 30);
          f.v.spin = k * Math.PI * 4 * (i % 2 ? 1 : -1);
        }));
        l.forEach((f) => { Object.assign(f.v, { x: f.q.x, y: f.q.y, z: hAt(f.q.x, f.q.y), lift: 0, spin: 0 }); burst(1, f.q.x, f.q.y, 80, 320); }); if (!calm) await shake(); await wait(400);
      }
      // ---- 錦囊卡 ----
      else if (e.t === 'card') { // 卡片飛出來亮相，再看效果
        const c = KC.cards.LIST[e.k], im = img['ui/card-' + e.k]; if (hooks.meter) hooks.meter(); say(e.u, '錦囊在此！'); await wait(500); KC.sound.fx('skill');
        add(1700, (k) => {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          const s = Math.min(cv.width, cv.height) * 0.4 * (k < 0.18 ? k / 0.18 : 1 + 0.03 * Math.sin(k * 14)), x = cv.width / 2, y = inset + (cv.height - inset) * 0.42;
          ctx.globalAlpha = Math.min(1, (1 - k) * 6);
          const g = ctx.createRadialGradient(x, y, 0, x, y, s * 0.95);
          g.addColorStop(0, 'rgba(255,236,150,.95)');
          g.addColorStop(1, 'rgba(255,197,61,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x - s, y - s, s * 2, s * 2);
          if (im && im.naturalWidth) ctx.drawImage(im, x - s / 2, y - s / 2, s, s);
          label(`${c.name}！`, x, y + s * 0.66, Math.min(50 * Math.min(devicePixelRatio || 1, 2), (cv.width * 0.86) / (c.name.length + 1)), '#ffe27a');
        });
        await wait(1650);
      }
      else if (e.t === 'fizzle') { say(e.u, any(['咦？打不開。', '線頭在哪裡？', '孔明，你綁太緊了！'])); popIcon(u, 'ui/pouch', 1100, 62); floatText(u, '錦囊還在，等一下再試', '#cfe9ff', 26, 0, 30); await wait(900); }
      else if (e.t === 'fade') { if (hooks.meter) hooks.meter(); }
      else if (e.t === 'mark') { // 同時在每個人頭上標出效果
        const l = e.list.map((id) => V[id]).filter((v) => v && !v.gone);
        l.forEach((v, i) => { floatText(v, e.text, e.good ? '#8cf07a' : '#ffc53d', 24, (i % 3) * 90); if (S.card) popIcon(v, 'ui/card-' + S.card, 1200, 46); });
        KC.sound.fx(e.good ? 'up' : 'down');
        if (hooks.meter) hooks.meter();
        if (!e.good) await tween(900, (k) => l.forEach((v, i) => { v.ox = Math.sin(k * 40 + i) * 5 * (1 - k); v.lift = Math.abs(Math.sin(k * 9)) * 16 * (1 - k); })); else await wait(700);
        l.forEach((v) => { v.ox = v.lift = 0; });
        await wait(350);
      }
      else if (e.t === 'sick') {
        u.hp = e.hp;
        hpNow(u);
        say(e.u, any(['廁所在哪裡？！', '我的肚子⋯⋯咕嚕嚕⋯⋯', '那個便當，是誰給的！']));
        floatText(u, '-' + e.dmg, '#b4ec6a', 30);
        await tween(600, (k) => { u.ox = Math.sin(k * 34) * 5; });
        u.ox = 0;
        await wait(250);
      }
      else if (e.t === 'blow') {
        const [dx, dy] = KC.data.DIRS[e.dir],
          o = at(0, 0, 0),
          q = at(dx, dy, 0),
          len = Math.hypot(q.x - o.x, q.y - o.y),
          ux = (q.x - o.x) / len,
          uy = (q.y - o.y) / len,
          c = pos((S.w - 1) / 2, (S.h - 1) / 2);
        KC.sound.fx('gust');
        add(1000, (k) => {
          ctx.globalAlpha = Math.min(1, (1 - k) * 3) * 0.75;
          ctx.lineWidth = 6;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#f4fbff';
          for (let i = 0; i < 12; i++) {
            const s = -620 + ((k * 1300 + i * 223) % 1240), w = (i - 5.5) * 62, x = c.x + ux * s - uy * w, y = c.y + uy * s + ux * w;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + ux * 60 - uy * 14, y + uy * 60 + ux * 14, x + ux * 130, y + uy * 130);
            ctx.stroke();
          }
        });
        await wait(650);
      }
      else if (e.t === 'lids') {
        const l = e.list.map((id) => V[id]);
        KC.sound.fx('whoosh');
        add(560, (k) => l.forEach((v, i) => {
          const p = pos(v.x, v.y);
          ctx.save();
          ctx.translate(p.x, p.y - 70 - 520 * (1 - k * k));
          ctx.rotate(Math.sin(k * 18 + i) * 0.4);
          const im = img['ui/card-lids'];
          if (im.naturalWidth) ctx.drawImage(im, -32, -32, 64, 64);
          ctx.restore();
        }));
        await wait(550);
        banner('鏘鏘鏘鏘——！', '#fff', 48);
        l.forEach((v) => burst(1, v.x, v.y, 100, 380));
        if (!calm) await shake();
        group = true;
      }
      else if (e.t === 'jealous') {
        const v = V[e.v];
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(JEALOUS_SAY));
        popIcon(u, 'ui/card-vinegar', 900, 48);
        await tween(320, (k) => { u.ox = Math.sin(k * Math.PI) * 18; });
        u.ox = 0;
        burst(1, v.x, v.y, 110, 420);
      }
      else if (e.t === 'pull') {
        const p = pos(e.x, e.y), im = img['ui/card-magnet'], l = e.list.map((o) => ({ v: V[o.u], a: o.path[0], b: o.path[o.path.length - 1] }));
        KC.sound.fx('charge');
        add(1500, (k) => {
          const s = 110 * Math.min(1, k * 6);
          ctx.globalAlpha = Math.min(1, (1 - k) * 5);
          if (im.naturalWidth) ctx.drawImage(im, p.x - s / 2 + Math.sin(k * 60) * 3, p.y - 110 - s / 2, s, s);
        });
        await wait(450);
        if (l[0]) say(l[0].v.id, any(['我的頭盔在拉我！', '誰！誰在拉我褲帶！', '停不下來——！']));
        await tween(700, (k) => l.forEach(({ v, a, b }) => {
          const m = k * k;
          v.x = a[0] + (b[0] - a[0]) * m;
          v.y = a[1] + (b[1] - a[1]) * m;
          v.z = hAt(...a) + (hAt(...b) - hAt(...a)) * m;
          v.spin = Math.sin(k * Math.PI) * 0.5;
        }));
        l.forEach(({ v, b }) => Object.assign(v, { x: b[0], y: b[1], z: hAt(...b), spin: 0 }));
        if (!l.length) floatText(e, '吸不動！', '#cfe9ff', 30);
        await wait(350);
      }
      else if (e.t === 'scarecrow') {
        const v = (V[e.v] = view(S.units[e.v]));
        Object.assign(v, { x: e.x, y: e.y, z: hAt(e.x, e.y), hp: v.max, scale: 0.1, gone: false });
        burst(2, e.x, e.y, 130, 520, 'fxt');
        await tween(420, (k) => { v.scale = 0.1 + 0.9 * k; v.spin = Math.sin(k * Math.PI * 3) * 0.2; });
        v.scale = 1;
        v.spin = 0;
        say(e.v, '（吐舌頭）');
        await wait(700);
        const l = e.list.map((id) => V[id]); l.forEach((o) => popIcon(o, 'ui/mad', 1300, 50)); if (l[0]) say(l[0].id, any(['它在笑我！', '一根稻草也敢囂張！', '別攔我！'])); await wait(1100);
      }
      else if (e.t === 'geese') {
        const l = e.list.map((o) => { const v = V[o.u], [dx, dy] = KC.data.DIRS[o.d]; return { v, x: v.x, y: v.y, z: v.z, dx, dy, d: o.d }; });
        banner('嘎嘎嘎嘎嘎——！', '#fff', 52);
        KC.sound.fx('panic');
        await tween(1100, (k) => {
          flock = l.map((o, i) => ({ x: o.x - o.dx * (5 * (1 - k) + 0.6), y: o.y - o.dy * (5 * (1 - k) + 0.6), z: o.z, dir: o.d, hop: Math.abs(Math.sin(k * 24 + i * 1.3)) * 20 }));
        });
        flock = null;
        group = true;
      }
      else if (e.t === 'bun') {
        const p = pos(e.x, e.y), im = img['ui/card-bun'];
        add(1500, (k) => {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = `rgba(18,16,40,${0.5 * Math.min(1, k * 4, (1 - k) * 5)})`;
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.restore();
        });
        add(1200, (k) => { ctx.fillStyle = `rgba(20,14,10,${0.45 * k})`; ctx.beginPath(); ctx.ellipse(p.x, p.y, 130 * k, 58 * k, 0, 0, 7); ctx.fill(); });
        banner('那是什麼？！', '#fff', 48);
        await wait(900);
        KC.sound.fx('whoosh');
        add(1500, (k) => {
          const f = Math.min(1, k / 0.3), y = k < 0.3 ? -700 * (1 - f * f) : -Math.abs(Math.sin((k - 0.3) * 9)) * 60 * (1 - k);
          ctx.globalAlpha = Math.min(1, (1 - k) * 5);
          const h = k < 0.3 ? 0.66 : 1;
          /* 還沒落地，先不畫地上的裂痕 */ if (im.naturalWidth) ctx.drawImage(im, 0, 0, im.naturalWidth, im.naturalHeight * h, p.x - 130, p.y - 215 + y, 260, 260 * h);
        });
        await wait(450);
        burst(1, e.x, e.y, 360, 600);
        burst(5, e.x, e.y, 300, 700, 'fxt');
        if (!calm) await shake();
        banner('轟——！好香！', '#ffe27a', 54);
        await wait(300);
        group = true;
      }
      else if (e.t === 'call') {
        const v = V[e.v];
        if (hooks.meter) hooks.meter();
        u.face = e.face;
        u.pose = 1;
        say(e.u, '天下英雄——就是你！');
        await tween(1100, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.3; });
        u.scale = 1;
        popIcon(v, 'ui/alert', 1300, 64);
        say(e.v, e.hit ? '（完了，指到我了！）' : v.k === 'zhangfei' ? '嘿嘿，俺早就知道！' : '承讓。關某的鬍子確實很英雄。');
        await tween(900, (k) => { v.lift = Math.abs(Math.sin(k * 9)) * 22; });
        v.lift = 0;
        await wait(500);
      }
      else if (e.t === 'sneeze') {
        if (hooks.meter) hooks.meter();
        say(e.u, '哈⋯⋯哈⋯⋯');
        await tween(1000, (k) => { u.scale = 1 + k * 0.35; u.spin = -k * 0.25; });
        u.scale = 1;
        u.spin = 0;
        omen = null;
        itchy = null;
        banner('哈啾——！！', '#fff', 60);
        u.pose = 2;
        for (let i = 0; i < 3; i++) burst(3, u.x, u.y, 170 + i * 110, 480);
        if (!calm) await shake();
        await tween(400, (k) => { u.lift = Math.sin(k * Math.PI) * 50; }); u.lift = 0; if (!e.near) floatText(u, '跑得夠遠，沒吵到！', '#8cf07a', 28, 0, 30); await wait(600);
      }
      else if (e.t === 'chill') {
        if (hooks.meter) hooks.meter();
        say(e.u, any(['孔明的孔，為什麼要通風？', '草船借箭，箭說：我「賤」嗎？', '扇子為什麼不說話？怕漏風。']));
        await wait(1700);
        banner(e.list.length ? '⋯⋯好冷⋯⋯' : '離太遠，沒有人聽到！', '#cfe9ff', 48);
        const l = e.list.map((id) => V[id]);
        l.forEach((v) => { v.pose = 2; floatText(v, '少一回合', '#cfe9ff', 24, 200); });
        await tween(1200, (k) => l.forEach((v) => { v.ox = Math.sin(k * 70) * 4; })); l.forEach((v) => { v.ox = 0; v.pose = 0; }); await wait(400);
      }
      else if (e.t === 'photo') {
        omen = null; if (hooks.meter) hooks.meter(); say(e.u, '來來來！靠過來一點，笑！'); const l = e.list.map((q) => ({ v: V[q.u], q, x: V[q.u].x, y: V[q.u].y, z: V[q.u].z })); await wait(500);
        await tween(700, (k) => l.forEach((f) => {
          f.v.x = f.x + (f.q.x - f.x) * k;
          f.v.y = f.y + (f.q.y - f.y) * k;
          f.v.z = f.z + (hAt(f.q.x, f.q.y) - f.z) * k;
          f.v.lift = Math.abs(Math.sin(k * 9)) * 14;
        }));
        l.forEach((f) => { Object.assign(f.v, { x: f.q.x, y: f.q.y, z: hAt(f.q.x, f.q.y), lift: 0 }); });
        banner(l.length ? '一、二、三，喀嚓！' : '沒有人要入鏡⋯⋯', '#ffe27a', 48); await wait(700); await tween(500, (k) => { flash = calm ? 0 : 1 - k; }); flash = 0; await wait(500);
      }
      else if (e.t === 'cheers') {
        if (hooks.meter) hooks.meter();
        banner('乾——杯——！', '#ffe27a', 56);
        e.list.forEach((id) => popIcon(V[id], 'ui/toast', 1300, 54));
        await tween(1000, (k) => e.list.forEach((id, i) => { V[id].lift = Math.abs(Math.sin(k * 10 + i)) * 14; }));
        e.list.forEach((id) => { V[id].lift = 0; });
        say(e.u, e.ok ? '魯肅：我、我幫你喝⋯⋯嗝！' : '關某⋯⋯自己喝。');
        await wait(1000);
      }
      else if (e.t === 'thaw') { ice = false; if (hooks.meter) hooks.meter(); banner('冰融化了', '#cfe9ff', 32); await wait(500); }
      else if (e.t === 'siesta') {
        omen = null;
        if (hooks.meter) hooks.meter();
        banner(e.up.length ? '午睡時間！沒吃便當的都睡著了' : '午睡時間！誰都沒搶到便當，一起睡', '#cfe9ff', 38);
        const l = e.list.map((id) => V[id]);
        l.forEach((v) => popIcon(v, 'ui/sleep', 1900, 52));
        e.up.forEach((id) => floatText(V[id], '吃飽了，不睏！', '#8cf07a', 24));
        if (l[0]) say(l[0].id, '呼嚕⋯⋯再五分鐘⋯⋯');
        await tween(1700, (k) => l.forEach((v, i) => { v.spin = Math.sin(k * Math.PI) * (i % 2 ? 0.45 : -0.45); })); l.forEach((v) => { v.spin = 0; }); await wait(250);
      }
      else if (e.t === 'eat') {
        tiles[Math.round(u.y)][Math.round(u.x)].box = false;
        u.hp = e.hp;
        hpNow(u);
        popIcon(u, 'bento0', 1200, 58);
        say(e.u, any(EAT_SAY));
        floatText(u, e.amt ? '+' + e.amt : '好飽', '#8cf07a', 32, 250);
        await tween(900, (k) => { u.scale = 1 + Math.abs(Math.sin(k * 16)) * 0.1; });
        u.scale = 1;
        await wait(250);
      }
      else if (e.t === 'crave') { say(e.u, any(CRAVE_SAY)); popIcon(u, 'bento0', 1300, 58); await tween(650, (k) => { u.lift = Math.abs(Math.sin(k * 12)) * 20; }); u.lift = 0; }
      else if (e.t === 'slip') { floatText(u, '手滑了！', '#ff8a70', 32, 200, 40); await tween(500, (k) => { u.ox = Math.sin(k * 22) * 13; }); u.ox = 0; }
      else if (e.t === 'crash') {
        const v = V[e.v];
        burst(1, v.x, v.y, 96, 320);
        v.pose = 2;
        floatText(v, e.n > 2 ? `${e.n} 連撞！` : '碰！', '#ffc53d', 24 + Math.min(4, e.n) * 4, 0, 40);
        if (!calm) await shake();
      }
      else if (e.t === 'soak') { burst(5, u.x, u.y, 110, 600, 'fxt'); popIcon(u, 'ui/wet', 1300, 78); floatText(u, '落湯雞！', '#cfe9ff', 28); await wait(420); }
      else if (e.t === 'taunt') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, e.text);
        await tween(900, (k) => { u.lift = Math.abs(Math.sin(k * 16)) * 5; u.scale = 1 + Math.sin(k * Math.PI) * 0.12; });
        u.lift = 0;
        u.scale = 1;
        await wait(500);
        u.pose = 0;
      }
      else if (e.t === 'mad') {
        u.mad = true;
        u.pose = 2;
        say(e.u, e.gift ? any(['粉紅色？！你把我當什麼！', '還、還挺合身的⋯⋯不對！氣死我了！']) : e.dare ? any(['誰是小朋友！', '爸，我去教訓他！', '你給我站好！']) : e.cover ? any(['關羽在那裡！', '先攔住關羽！']) : any(e.chase ? CHASE_SAY : MAD_SAY));
        floatText(u, e.gift ? '氣到冒煙！' : e.dare ? '氣沖沖！' : e.cover ? '轉向關羽' : e.chase ? '上當了！' : '罵中痛處！', '#ff8a70', 32, 0, 92);
        if (e.broke) floatText(u, '絕招被打斷！', '#ff8a70', 24, 300);
        burst(1, u.x, u.y, 130, 420);
        await tween(1000, (k) => { u.ox = Math.sin(k * 60) * 7; u.scale = 1 + Math.sin(k * Math.PI) * 0.22; });
        u.ox = 0;
        u.scale = 1;
        await wait(350);
      }
      else if (e.t === 'laugh') {
        say(e.u, any(LAUGH_SAY));
        popIcon(u, 'ui/laugh', 1300, 56);
        floatText(u, '氣 +1', '#ffc53d', 26, 200);
        await tween(1000, (k) => { u.lift = Math.abs(Math.sin(k * 15)) * 14; u.spin = Math.sin(k * 15) * 0.12; });
        u.lift = u.spin = 0;
        await wait(300);
      }
      else if (e.t === 'stack') {
        const v = V[e.v], sx = u.x, sy = u.y, z = u.z, k0 = (e.n - 1) * STEP; say(e.u, any(STACK_SAY)); u.pose = 0;
        await tween(420, (k) => { u.x = sx + (v.x - sx) * k; u.y = sy + (v.y - sy) * k; u.z = z + (v.z - z) * k; u.lift = k0 * k + Math.sin(k * Math.PI) * 60; });
        u.lift = 0;
        u.up = e.v;
        popIcon(v, 'ui/stack', 1100, 56);
        floatText(v, e.n > 2 ? '三層大合體！' : '疊羅漢！', '#ffc53d', 32, 0, e.n * STEP);
        await tween(520, (k) => { v.scale = 1 - Math.sin(k * Math.PI) * 0.12; v.ox = Math.sin(k * 26) * 5 * (1 - k); }); v.scale = 1; v.ox = 0; await wait(350);
      } else if (e.t === 'topple') {
        const from = e.list.map((q, i) => ({ v: V[q.u], q, i, x: u.x, y: u.y, z: u.z }));
        say(e.list[0].u, any(TOPPLE_SAY));
        popIcon(u, 'ui/topple', 1100, 60);
        from.forEach((f) => { f.v.up = null; f.v.pose = 2; Object.assign(f.v, { x: f.x, y: f.y }); });
        await tween(560, (k) => from.forEach((f) => {
          const z = hAt(f.q.x, f.q.y);
          f.v.x = f.x + (f.q.x - f.x) * k;
          f.v.y = f.y + (f.q.y - f.y) * k;
          f.v.z = f.z + (z - f.z) * k;
          f.v.lift = STEP * (f.i + 1) * (1 - k) + Math.sin(k * Math.PI) * 40;
          f.v.spin = k < 1 ? k * Math.PI * 2 : 0;
        }));
        from.forEach((f) => { Object.assign(f.v, { x: f.q.x, y: f.q.y, z: hAt(f.q.x, f.q.y), lift: 0, spin: 0 }); burst(1, f.q.x, f.q.y, 90, 320); });
        floatText(u, '人塔倒了！', '#ffc53d', 28);
        if (!calm) await shake();
        await wait(300);
        from.forEach((f) => { f.v.pose = 0; });
      }
      else if (e.t === 'charm') {
        popIcon(u, 'ui/charm', 700, 60);
        await wait(500);
        if (e.ok) { u.mad = true; say(e.u, any(JEALOUS_SAY)); popIcon(u, 'ui/jealous', 1300, 62); floatText(u, '吃醋了！', '#8cf07a', 32, 0, 60); } else floatText(u, '害羞⋯⋯', '#ffb27a', 28);
        await tween(900, (k) => { u.ox = Math.sin(k * 40) * 6; });
        u.ox = 0;
        await wait(300);
      }
      else if (e.t === 'feud') {
        u.mad = true;
        u.face = KC.engine.dirTo(u, V[e.v]);
        say(e.u, any(FEUD_SAY));
        popIcon(u, 'ui/jealous', 1200, 58);
        floatText(u, '內鬨！', '#ff8a70', 32, 0, 60);
        await tween(800, (k) => { u.lift = Math.abs(Math.sin(k * 14)) * 14; });
        u.lift = 0;
        await wait(300);
      }
      else if (e.t === 'lost') {
        u.mad = false;
        if (e.kin) u.mad = true;
        say(e.u, any(e.kin ? KIN_SAY : LOST_SAY));
        popIcon(u, e.kin ? 'ui/explain' : 'ui/lost', 1300, 60);
        floatText(u, e.kin ? '聽進去了！' : '被騙了！', '#8cf07a', 30, 0, 60);
        await tween(800, (k) => { u.ox = Math.sin(k * 18) * 9; });
        u.ox = 0;
        await wait(300);
      }
      else if (e.t === 'doubt') { say(e.u, any(e.kin ? KIN_NO : DOUBT_SAY)); popIcon(u, 'ui/mad', 1100, 48); await wait(1100); }
      else if (e.t === 'shot') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, '看好了——！');
        await tween(700, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.2; });
        u.scale = 1;
        const p = pos(u.x, u.y), q = pos(e.x, e.y), miss = e.ok ? 0 : -70, a = Math.atan2(q.y - p.y, q.x - p.x);
        add(900, (k) => {
          const x = p.x + (q.x - p.x) * k * (e.ok ? 1 : 1.15), y = p.y - 46 + (q.y - p.y) * k - Math.sin(k * Math.PI) * 60 + miss * k;
          ctx.translate(x, y);
          ctx.rotate(a);
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#1d1713';
          ctx.beginPath();
          ctx.moveTo(-34, 0);
          ctx.lineTo(18, 0);
          ctx.stroke();
          ctx.fillStyle = '#ffc53d';
          ctx.beginPath();
          ctx.moveTo(32, 0);
          ctx.lineTo(12, -10);
          ctx.lineTo(12, 10);
          ctx.fill();
        });
        await wait(880);
        const at = { x: e.x, y: e.y };
        if (e.ok) {
          burst(1, e.x, e.y, 150, 600);
          popIcon(at, 'ui/shoot', 1500, 80);
          floatText(at, '射中小枝！', '#ffc53d', 40);
          if (!calm) await shake();
          V.forEach((v) => { if (!v.gone) v.pose = 0; });
          await tween(1300, (k) => { V.forEach((v, i) => { if (v.up === null) v.lift = Math.abs(Math.sin(k * 12 + i)) * 18; }); });
          V.forEach((v) => { v.lift = 0; });
        }
          else { floatText(at, '差一點！', '#cfe9ff', 34); await wait(900); }
      }
      else if (e.t === 'meter') {
        const c = e.n > 0 ? '#ff8a70' : '#8cf07a';
        if (u && e.n) {
          floatText(u, `${KC.data.STAGES.find((s) => s.id === S.stage).meter.name}${e.n > 0 ? '＋' : '－'}${Math.abs(e.n)}`, c, 30, 0, 24);
          if (hooks.meter) hooks.meter(e.value);
          await wait(650);
        }
      }
      else if (e.t === 'probe') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(stg().empty ? PEEK_SAY : stg().grip ? TOAST_SAY : PROBE_SAY[u.k] || PROBE_SAY.soldier));
        popIcon(u, stg().grip ? 'ui/toast' : u.k === 'goose' || u.k === 'zhangfei' ? 'ui/noise' : u.k === 'maid' ? 'ui/sk-maid' : 'ui/doubt', 1000, 56);
        await tween(700, (k) => { u.scale = 1 + Math.sin(k * Math.PI * 3) * 0.08; });
        u.scale = 1;
      }
      else if (e.t === 'cower') {
        u.pose = 2;
        say(e.u, any(COWER_SAY[stg().meter.name] || TEA_SAY));
        if (!stg().grip) popIcon(u, 'ui/cower', 1100, 60);
        await tween(900, (k) => { u.ox = Math.sin(k * 50) * 5; });
        u.ox = 0;
      }
      else if (e.t === 'thunder') {
        flash = 1;
        popIcon(u, 'ui/thunder', 1400, 84);
        say(e.u, e.safe ? '哇啊！打雷！媽媽！' : '（完了，忘記要怕！）');
        if (!calm) await shake();
        await tween(700, (k) => { flash = (1 - k) * (Math.sin(k * 30) > 0 ? 1 : 0.3); });
        flash = 0;
        await wait(400);
      }
      else if (e.t === 'drum') {
        const d = drumAt();
        if (d) { popIcon(d, 'ui/drum', 900, 70); floatText(d, e.left > 0 ? `咚咚咚！剩 ${e.left} 輪` : '最後一輪！', '#ffc53d', 30); }
        if (!calm) await shake();
        await wait(500);
      }
      else if (e.t === 'cheer') {
        const c = e.n > 0 ? '#8cf07a' : '#ff8a70', st = KC.data.STAGES.find((s) => s.id === S.stage);
        if (hooks.meter) hooks.meter(null, e.value);
        if (u && e.n) {
          if (st.duel) { say(e.u, any(FRIEND_SAY)); popIcon(u, 'ui/bond', 1100, 56); }
          floatText(u, `${e.n < 0 ? '沒風度！' : ''}${st.cheer.name}${e.n > 0 ? '＋' : '－'}${Math.abs(e.n)}`, c, 28, 0, 30);
          await wait(e.why === '收到一捆箭' ? 220 : 650);
        }
      }
      else if (e.t === 'roar') {
        u.pose = 1;
        say(e.u, any(ROAR_SAY));
        await tween(600, (k) => { u.scale = 1 + Math.sin(k * Math.PI / 2) * 0.35; });
        popIcon(u, 'ui/roar', 1300, 84);
        if (!calm) await shake();
        for (let i = 0; i < 4; i++) { burst(3, u.x, u.y, 180 + i * 110, 520); await wait(120); }
        u.scale = 1;
        floatText(u, `吼到 ${e.n} 個人！`, '#ffc53d', 34, 0, 60);
        u.hoarse = true;
        group = true;
        await wait(260);
      }
      else if (e.t === 'stick') { u.load = e.load; popIcon(u, 'ui/arrows', 800, 54); floatText(u, '噗！', '#ffe27a', 30); await tween(180, (k) => { u.ox = Math.sin(k * 30) * 8 * (1 - k); }); u.ox = 0; }
      else if (e.t === 'turnboat') {
        say(e.u, any(TURN_SAY));
        popIcon(u, 'ui/turn', 1000, 60);
        await tween(320, (k) => { u.ox = Math.sin(k * Math.PI) * 16; u.scale = 1 - Math.sin(k * Math.PI) * 0.15; });
        u.face = e.face;
        u.turned = !!e.s;
        u.load = e.load;
        u.ox = 0;
        u.scale = 1;
        burst(5, u.x, u.y, 130, 600, 'fxt');
        await wait(350);
      }
      else if (e.t === 'tease') {
        say(e.u, any(DRUM_SAY));
        for (let i = 0; i < 3; i++) { popIcon(u, 'ui/drum', 420, 70); await tween(220, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.1; }); }
        u.scale = 1;
        group = true;
      }
      else if (e.t === 'rile') { popIcon(u, 'ui/alert', 900, 46); floatText(u, '快射！', '#ffc53d', 22); await wait(90); }
      else if (e.t === 'pray') {
        u.pose = 1;
        say(e.u, any(PRAY_SAY));
        popIcon(u, 'ui/pray', 1400, 72);
        await tween(1300, (k) => { u.spin = Math.sin(k * Math.PI * 4) * 0.28; u.ox = Math.sin(k * Math.PI * 4) * 12; u.lift = Math.abs(Math.sin(k * Math.PI * 4)) * 16; });
        u.spin = u.ox = u.lift = 0;
        u.pose = 0;
      }
      else if (e.t === 'windturn') {
        const p = pos(S.w / 2, S.h / 2);
        add(2200, (k) => {
          ctx.globalAlpha = Math.min(1, (1 - k) * 3);
          for (let i = 0; i < 14; i++) {
            const x = p.x - 900 + ((k * 1500 + i * 137) % 1800), y = p.y - 260 + i * 38;
            ctx.lineWidth = 5;
            ctx.strokeStyle = 'rgba(235,250,255,.8)';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + 60, y - 16, x + 120, y);
            ctx.stroke();
          }
          label('東風來了——！', p.x, p.y - 40, 56, '#ffe27a');
        });
        if (u) popIcon(u, 'ui/wind', 1800, 80);
        if (!calm) await shake();
        await wait(1700);
      }
      else if (e.t === 'launch') {
        u.pose = 1; say(e.u, '火船，出發——！'); popIcon(u, 'ui/torch', 1000, 64); await wait(700); if (!e.ok) { floatText(u, '只冒煙，再試一次', '#cfe9ff', 28); await wait(700); } else {
          const f = e.tiles[0], sx = u.x, sy = u.y; for (let i = 1; i <= 6; i++) { burst(2, sx + (f.x - sx) * i / 6, sy + (f.y - sy) * i / 6, 110, 520); await wait(130); }
          for (const q of e.tiles) {
            tiles[q.y][q.x].k = 'x';
            burst(2, q.x, q.y, 220, 800);
            burst(5, q.x, q.y, 140, 600, 'fxt');
            floatText(q, any(['轟！', '燒起來了！', '連過去了！']), '#ff8a3c', 34);
            if (!calm) await shake();
            await wait(190);
          }
          await wait(900);
          }
      }
      else if (e.t === 'talk') {
        const v = V[e.v], T = KC.data.STAGES.find((s) => s.id === S.stage).talk;
        u.face = e.face;
        say(e.u, e.text);
        await tween(1300, (k) => { u.lift = Math.abs(Math.sin(k * 9)) * 5; });
        u.lift = 0;
        await wait(300);
        popIcon(v, { plead: 'ui/plead', polite: 'ui/grace', court: 'ui/court' }[T.lines], 1300, 64);
        say(e.v, any(REPLY[T.lines][e.ok ? 0 : 1]));
        await wait(1000);
      }
      else if (e.t === 'bow') {
        u.face = e.face;
        say(e.u, any(BOW_SAY));
        popIcon(u, 'ui/grace', 1200, 62);
        await tween(800, (k) => { u.spin = Math.sin(k * Math.PI) * 0.35; });
        u.spin = 0;
        await wait(200);
      }
      else if (e.t === 'debate') {
        const v = V[e.v];
        u.face = e.face;
        u.pose = 1;
        say(e.u, e.text.length > 24 ? e.text.slice(0, 23) + '⋯' : e.text);
        popIcon(u, 'ui/face', 900, 50);
        await tween(1200, (k) => { u.scale = 1 + Math.abs(Math.sin(k * 9)) * 0.07; });
        u.scale = 1;
        u.pose = 0;
        await wait(300);
        if (!e.ok) { say(e.v, any(LAUGH_SAY)); popIcon(v, 'ui/laugh', 1100, 54); await wait(500); } else if (!u.side) floatText(v, any(['說不出話！', '啞口無言！', '⋯⋯！']), '#ffc53d', 30, 0, 50);
      }
      else if (e.t === 'shed') {
        popIcon(u, e.n === 1 ? 'ui/shed' : 'ui/shave', 1400, 76);
        say(e.u, ['這件紅袍，送你！', '鬍子？我沒有鬍子啊！喀嚓！', '我是旗子，我不是人。'][e.n - 1]);
        await tween(700, (k) => { u.spin = k * Math.PI * 4; });
        u.spin = 0;
        u.skin = 'caobare';
        u.hid = true;
        burst(1, u.x, u.y, 130, 480);
        await wait(500);
        V.forEach((v) => { if (v.side && !v.gone) v.mad = false; });
        if (e.v !== null) { const v = V[e.v]; v.robe = true; popIcon(v, 'ui/shed', 1100, 64); say(e.v, v.k === 'xuchu' ? '嗯？這件有點緊。' : '等等，為什麼給我穿？'); await wait(900); }
      }
      else if (e.t === 'spot') {
        const m = V.find((v) => v.k === 'machao' && !v.gone) || V.find((v) => v.side && !v.gone);
        V.forEach((v) => { v.robe = false; });
        u.hid = false;
        if (m) { say(m.id, ['', '長鬍子的才是曹操！', '短鬍子的才是曹操！', '包旗子的就是曹操！'][e.n]); popIcon(m, 'ui/alert', 1200, 62); }
        floatText(u, '又被認出來了！', '#ff8a70', 28);
        await wait(1300);
      }
      else if (e.t === 'chuckle') { popIcon(u, 'ui/chuckle', 1700, 80); say(e.u, e.text); await tween(1700, (k) => { u.lift = Math.abs(Math.sin(k * 20)) * 12; }); u.lift = 0; await wait(200); }
      else if (e.t === 'giveway') {
        say(e.u, '⋯⋯你們走吧。關某在看風景。');
        await wait(1200);
        await path(u, e.path);
        e.tiles.forEach((p) => { tiles[p.y][p.x].k = 'e'; burst(1, p.x, p.y, 130, 520); });
        floatText(u, '關羽讓路了！', '#8cf07a', 34);
        if (!calm) await shake();
        await wait(700);
      }
      else if (e.t === 'scold') {
        const g = V[e.by];
        say(e.by, any(SCOLD_SAY));
        popIcon(g, 'ui/alert', 1000, 60);
        u.pose = 2;
        await wait(900);
        say(e.u, '對、對不起！');
        const s = pos(u.x, u.y).x > 0 ? 1 : -1;
        await tween(700, (k) => { u.lift = Math.abs(Math.sin(k * 14)) * 18; u.ox = s * k * 420; u.scale = 1 - k * 0.5; });
        u.gone = true;
        await wait(150);
      }
      else if (e.t === 'ferry') {
        const q = { x: e.x, y: e.y };
        Object.assign(tiles[e.y][e.x], { k: 'N', fire: 0, box: false });
        burst(5, e.x, e.y, 150, 700, 'fxt');
        popIcon(q, 'ui/leader', 1500, 60);
        floatText(q, '渡船靠岸了！', '#ffc53d', 40);
        if (!calm) await shake();
        await wait(900);
      }
      else if (e.t === 'join') {
        const n = S.units[e.u], z = hAt(e.x, e.y);
        V[e.u] = view(n);
        Object.assign(V[e.u], { x: e.x, y: e.y, z, lift: 220 });
        await tween(420, (k) => { V[e.u].lift = 220 * (1 - k * k); });
        V[e.u].lift = 0;
        burst(1, e.x, e.y, 80, 320);
        say(e.u, { maid: '茶來了。', zhaoyun: '常山趙子龍，恭候多時！', zhangfei: '曹賊！俺等你好久啦！', ...(n.side ? {} : { zhaoyun: '陛下！子龍來了！' }) }[n.k] || (stg().solemn ? '在那邊！' : '援軍來了！'));
        await wait(450);
      }
      else if (e.t === 'unlock') {
        const q = { x: e.x, y: e.y };
        popIcon(q, 'ui/pass', 1300, 72);
        floatText(q, '拿到通行證，關門開了！', '#ffc53d', 32);
        await wait(500);
        tiles[e.y][e.x].k = 'e';
        burst(1, e.x, e.y, 120, 460);
        if (!calm) await shake();
        await wait(450);
      }
      else if (e.t === 'ask') {
        u.face = e.face;
        const v = V[e.v];
        say(e.u, any(ASK_SAY[Math.min(1, e.n - 1)]));
        popIcon(u, 'ui/alert', 1000, 54);
        await wait(1000);
        if (e.n < 2) { say(e.v, any(ANSWER_SAY)); floatText(v, '混過去了', '#8cf07a', 26); await wait(900); }
      }
      else if (e.t === 'expose') {
        u.guise = false;
        say(e.u, any(EXPOSE_SAY));
        popIcon(u, 'ui/alert', 1100, 60);
        floatText(u, '露餡了！', '#ff8a70', 30);
        await tween(600, (k) => { u.lift = Math.sin(k * Math.PI) * 40; });
        u.lift = 0;
        await wait(250);
      }
      else if (e.t === 'torch') {
        u.face = e.face;
        u.pose = 1;
        popIcon(u, 'ui/torch', 900, 56);
        await wait(500);
        if (e.ok) { tiles[e.y][e.x].k = 'l'; burst(2, e.x, e.y, 170, 700); floatText({ x: e.x, y: e.y }, '燒起來了！', '#ffc53d', 34); if (!calm) await shake(); }
          else floatText({ x: e.x, y: e.y }, '只冒煙，再試一次', '#cfe9ff', 28);
        await wait(500);
      }
      else if (e.t === 'beg') {
        say(e.u, e.text);
        await wait(1300);
        popIcon(u, e.ok ? 'ui/beg' : 'ui/mad', 1200, 62);
        floatText(u, e.ok ? '馬兒心動了！' : '馬翻了白眼', e.ok ? '#8cf07a' : '#ffb27a', 30);
        await tween(700, (k) => { u.lift = e.ok ? Math.abs(Math.sin(k * 9)) * 22 : 0; u.ox = e.ok ? 0 : Math.sin(k * 24) * 5; });
        u.lift = u.ox = 0;
        await wait(300);
      }
      else if (e.t === 'leap') {
        const sx = u.x, sy = u.y, z = u.z, z1 = hAt(e.x, e.y);
        say(e.u, '馬兄——飛啊——！');
        popIcon(u, 'ui/leap', 900, 64);
        await tween(600, (k) => { u.scale = 1 - Math.sin(k * Math.PI) * 0.18; });
        u.scale = 1;
        u.pose = 1;
        await tween(1300, (k) => { u.x = sx + (e.x - sx) * k; u.y = sy + (e.y - sy) * k; u.z = z + (z1 - z) * k; u.lift = Math.sin(k * Math.PI) * 110; u.spin = Math.sin(k * Math.PI * 2) * 0.35; });
        Object.assign(u, { x: e.x, y: e.y, z: z1, lift: 0, spin: 0, pose: 0 });
        burst(1, e.x, e.y, 130, 500);
        floatText(u, '跳過去了！', '#ffc53d', 40);
        if (!calm) await shake();
        await wait(900);
      }
      else if (e.t === 'feint') {
        u.pose = 2;
        say(e.u, any(FEINT_SAY));
        popIcon(u, 'ui/feint', 1200, 62);
        await tween(800, (k) => { u.spin = Math.sin(k * 20) * 0.2; });
        u.spin = 0;
        u.pose = 0;
        await wait(200);
      }
      else if (e.t === 'nap') { say(e.u, '阿斗：呼嚕——呼嚕——'); popIcon(u, 'ui/nap', 1500, 76); for (let i = 0; i < 3; i++) { burst(3, u.x, u.y, 200 + i * 50, 420); await wait(260); } }
      else if (e.t === 'drowsy' && e.burn) { u.mad = false; u.stuck = '咳咳！都是煙！'; say(e.u, any(['燙燙燙燙！', '我的鬍子冒煙了！', '水！哪裡有水！'])); await wait(380); }
      else if (e.t === 'drowsy') { say(e.u, any(DROWSY_SAY)); popIcon(u, 'ui/sleep', 900, 52); await wait(420); }
      else if (e.t === 'doze' && u.stuck) {
        say(e.u, u.stuck);
        u.stuck = '';
        floatText(u, '少一回合', '#ffc53d', 26);
        await tween(700, (k) => { u.ox = Math.sin(k * 30) * 7; });
        u.ox = 0;
        await wait(250);
      }
      else if (e.t === 'doze' && u.cry) { say(e.u, '（吸鼻子）'); await tween(700, (k) => { u.ox = Math.sin(k * 30) * 4; }); u.ox = 0; u.cry = false; }
      else if (e.t === 'doze' || e.t === 'snooze') {
        popIcon(u, 'ui/sleep', 1100, 60);
        say(e.u, e.t === 'doze' ? 'Zzz⋯⋯' : '嗝⋯⋯讓我睡五分鐘⋯⋯');
        await tween(900, (k) => { u.spin = Math.sin(k * Math.PI) * 0.35; });
        u.spin = 0;
      }
      else if (e.t === 'gate') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, '水來囉——！');
        await tween(700, (k) => { u.ox = Math.sin(k * 30) * 6; });
        u.ox = 0;
        burst(5, e.x, e.y, 150, 700, 'fxt');
        await wait(250);
      }
      else if (e.t === 'flood') {
        floatText({ x: S.w / 2, y: S.h / 2 }, e.deluge ? '水淹七軍——！' : ['', '嘩——淹水了！', '水越來越高了！', '全城變泳池！'][Math.min(3, e.level)], '#cfe9ff', 44);
        if (!calm) await shake();
        const rows = [...new Set(e.tiles.map((p) => p.y))].sort((a, b) => b - a);
        for (const y of rows) {
          e.tiles.filter((p) => p.y === y).forEach((p) => {
            tiles[p.y][p.x].k = e.deluge ? S.tiles[p.y][p.x].k : 'w';
            tiles[p.y][p.x].fire = 0;
            tiles[p.y][p.x].box = false;
            if ((p.x + p.y) % 2) burst(5, p.x, p.y, 80, 500, 'fxt');
          });
          await wait(110);
        }
        await wait(300);
      }
      else if (e.t === 'defect') {
        say(e.u, any(DEFECT_SAY));
        popIcon(u, 'ui/defect', 1500, 64);
        await tween(900, (k) => { u.lift = Math.abs(Math.sin(k * 10)) * 26; u.spin = Math.sin(k * 10) * 0.15; });
        u.lift = u.spin = 0;
        u.side = 0;
        u.mad = false;
        floatText(u, '跳槽！', '#8cf07a', 32);
        await wait(700);
      }
      else if (e.t === 'calm') u.mad = false;
      // ---- 第四卷 ----
      else if (e.t === 'decoy') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(DECOY_SAY));
        await wait(500);
        const n = S.units[e.v], z = hAt(e.x, e.y);
        V[e.v] = view(n);
        const v = V[e.v];
        Object.assign(v, { x: e.x, y: e.y, z, hp: n.max, max: n.max, scale: 0.1, gone: false });
        burst(2, e.x, e.y, 130, 520, 'fxt');
        popIcon(v, 'ui/decoy', 1200, 60);
        await tween(420, (k) => { v.scale = 0.1 + 0.9 * k; v.spin = Math.sin(k * Math.PI * 3) * 0.2; });
        v.scale = 1;
        v.spin = 0;
        floatText(v, '假張飛登場！', '#ffc53d', 30, 0, 30);
        await wait(600);
      }
      else if (e.t === 'light') {
        u.face = e.face;
        u.pose = 1;
        popIcon(u, 'ui/light', 1000, 60);
        await wait(450);
        if (e.ok) { tiles[e.y][e.x].k = 'k'; burst(2, e.x, e.y, 150, 700); floatText({ x: e.x, y: e.y }, '亮了！', '#ffe27a', 34); } else floatText({ x: e.x, y: e.y }, '只冒煙，再試一次', '#cfe9ff', 28);
        await wait(500);
      }
      else if (e.t === 'snuff') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, '呼——！');
        await wait(550);
        tiles[e.y][e.x].k = S.tiles[e.y][e.x].k === '9' || stg().stars ? '9' : 'o';
        burst(3, e.x, e.y, 120, 500);
        if (hooks.meter) hooks.meter();
        floatText({ x: e.x, y: e.y }, '火熄了！', '#cfe9ff', 30);
        await wait(450);
      }
      else if (e.t === 'grip') {
        u.face = e.face;
        const v = V[e.v], sx = v.x, sy = v.y, z = v.z;
        say(e.u, '先生，陪關某走走。');
        await tween(480, (k) => { v.x = sx + (u.x - sx) * k * 0.7; v.y = sy + (u.y - sy) * k * 0.7; });
        v.z = z;
        Object.assign(v, { x: u.x, y: u.y, z: u.z, up: e.u, held: true });
        popIcon(u, 'ui/grip', 1300, 68);
        floatText(u, '牽住了！', '#8cf07a', 34);
        await wait(500);
        say(e.u, '魯肅：手、手好痛！');
        await wait(700);
      }
      else if (e.t === 'release') {
        const v = V[e.v], sx = u.x, sy = u.y, z = hAt(e.x, e.y);
        v.up = null;
        v.held = false;
        await tween(320, (k) => { v.x = sx + (e.x - sx) * k; v.y = sy + (e.y - sy) * k; v.z = u.z + (z - u.z) * k; });
        Object.assign(v, { x: e.x, y: e.y, z });
        say(e.v, '手汗太多，滑開了⋯⋯');
        floatText(v, '手滑開了！', '#ffb27a', 28);
        await wait(800);
      }
      else if (e.t === 'wail') {
        u.pose = 1;
        say(e.u, any(WAIL_SAY));
        await tween(700, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.2; });
        u.scale = 1;
        popIcon(u, 'ui/wail', 1300, 80);
        for (let i = 0; i < 3; i++) { burst(3, u.x, u.y, 200 + i * 120, 520); await wait(120); }
        u.hoarse = true;
        group = true;
      }
      else if (e.t === 'cry') {
        u.cry = true;
        u.pose = 2;
        if (Math.random() < 0.6) say(e.u, any(CRY_SAY));
        floatText(u, '嚇哭了！', '#cfe9ff', 28, 0, 30);
        burst(5, u.x, u.y, 80, 520, 'fxt');
        await wait(280);
      }
      else if (e.t === 'shiver') { say(e.u, '我、我沒有怕！'); popIcon(u, 'ui/cower', 1000, 56); await tween(600, (k) => { u.ox = Math.sin(k * 50) * 6; }); u.ox = 0; }
      else if (e.t === 'flag') {
        u.pose = 1;
        say(e.u, any(FLAG_SAY[e.red ? 1 : 0]));
        popIcon(u, 'ui/flag', 1300, 70);
        await tween(900, (k) => { u.spin = Math.sin(k * 14) * 0.14; });
        u.spin = 0;
        const b = V.find((v) => v.boss && !v.gone);
        if (!e.red && b) { say(b.id, any(WAIT_SAY)); await wait(500); }
      }
      else if (e.t === 'sleepy') {
        const l = e.list.map((id) => V[id]);
        floatText({ x: S.w / 2, y: 3 }, '敵人全都睡著了！', '#ffe27a', 42);
        l.forEach((v) => popIcon(v, 'ui/sleep', 1600, 50));
        await tween(1400, (k) => l.forEach((v) => { v.spin = Math.sin(k * Math.PI) * 0.4; }));
        l.forEach((v) => { v.spin = 0; });
      }
      else if (e.t === 'fury') {
        u.fury = e.on;
        say(e.u, '老夫來也——！');
        floatText(u, e.on ? '下一擊威力加五成！' : '馬上行動！', '#ffc53d', 32, 0, 30);
        await tween(700, (k) => { u.lift = Math.abs(Math.sin(k * 9)) * 22; });
        u.lift = 0;
      }
      else if (e.t === 'rain') { const q = { x: S.w / 2, y: 2 }; floatText(q, '嘩啦啦⋯⋯水位上升', '#cfe9ff', 32); if (hooks.meter) hooks.meter(); await wait(700); }
      else if (e.t === 'dam') { u.face = e.face; u.pose = 1; popIcon(u, 'ui/dam', 1100, 62); say(e.u, any(['嘿咻！堆高一點！', '這包也放上去！'])); burst(1, e.x, e.y, 120, 460); await wait(700); }
      else if (e.t === 'coffin') {
        await wait(300);
        floatText(u, '躺進棺材休息一下！', '#ffc53d', 30, 0, 40);
        popIcon(u, 'ui/coffin', 1700, 84);
        await tween(900, (k) => { u.spin = Math.sin(k * Math.PI / 2) * 1.5; });
        await wait(500);
        say(e.u, '呼——睡飽了！');
        await tween(400, (k) => { u.spin = 1.5 * (1 - k); });
        u.spin = 0;
        u.hp = e.hp;
        hpNow(u);
        floatText(u, '又爬起來了！', '#ff8a70', 30);
        await wait(600);
      }
      else if (e.t === 'cover') {
        u.brace = true;
        u.pose = 1;
        say(e.u, any(['你們先走。', '關某在此，誰敢過去！', '看這裡！']));
        popIcon(u, 'ui/cover', 1500, 72);
        await tween(900, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.18; });
        u.scale = 1;
        await wait(250);
      }
      else if (e.t === 'splash') {
        u.pose = 1;
        say(e.u, any(SPLASH_SAY));
        popIcon(u, 'ui/splash', 1200, 70);
        await wait(420);
        e.tiles.forEach((p, i) => { if (tiles[p.y][p.x].fire || i % 3 === 0) burst(5, p.x, p.y, 100, 600, 'fxt'); tiles[p.y][p.x].fire = 0; });
        floatText(u, '火熄了！', '#cfe9ff', 34);
        await wait(650);
      }
      // ---- 第五卷 ----
      else if (e.t === 'maze') {
        floatText({ x: S.w / 2, y: S.h / 2 }, '石頭換位置了！', '#ffe27a', 40);
        if (!calm) await shake();
        e.down.forEach((p) => { tiles[p.y][p.x].k = '2'; });
        e.up.forEach((p) => { tiles[p.y][p.x].k = '1'; tiles[p.y][p.x].box = false; burst(1, p.x, p.y, 90, 460, 'fxt'); });
        await wait(650);
      }
      else if (e.t === 'guide') {
        u.pose = 1;
        say(e.u, any(GUIDE_SAY));
        popIcon(u, 'ui/guide', 1300, 72);
        await wait(650);
        e.tiles.forEach((p) => { tiles[p.y][p.x].k = '2'; burst(1, p.x, p.y, 90, 460, 'fxt'); });
        floatText(u, '石頭躺平了！', '#8cf07a', 32);
        u.hoarse = true;
        await wait(700);
      }
      else if (e.t === 'pit') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(PIT_SAY));
        popIcon(u, 'ui/pit', 1100, 64);
        for (let i = 0; i < 3; i++) { burst(1, e.x, e.y, 90, 380, 'fxt'); await wait(190); }
        tiles[e.y][e.x].k = '4';
        tiles[e.y][e.x].fire = 0;
        floatText({ x: e.x, y: e.y }, e.shallow ? '挖得有點淺' : '陷阱好了！', '#ffe27a', 28);
        await wait(350);
      }
      else if (e.t === 'fall') {
        say(e.u, any(FALL_SAY));
        await wait(260);
        u.pose = 2;
        tiles[e.y][e.x].k = e.k;
        await tween(380, (k) => { u.lift = Math.sin(k * Math.PI) * 26 - k * 12; u.spin = Math.sin(k * 20) * 0.2; });
        u.spin = 0;
        burst(1, e.x, e.y, 140, 560, 'fxt');
        floatText(u, e.shallow ? '絆了一下！' : '掉進坑裡！', '#ffc53d', 34);
        if (!e.shallow) u.stuck = '拉我上去！';
        if (!calm) await shake();
        u.lift = 0;
        await wait(250);
      }
      else if (e.t === 'tied') {
        u.tied = true;
        u.mad = false;
        u.stuck = '';
        u.pose = 2;
        popIcon(u, 'ui/untie', 1300, 78);
        floatText(u, '抓到了！', '#ffc53d', 40);
        if (!calm) await shake();
        await wait(500);
        say(e.u, '你們人多！這樣不公平！');
        await wait(900);
      }
      else if (e.t === 'untie') {
        const v = V[e.v];
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(['大王，請回吧。', '下次再來喔。', '便當帶著，路上吃。']));
        await wait(900);
        v.tied = false;
        v.pose = 0;
        v.hp = e.hp;
        hpNow(v);
        popIcon(v, 'ui/untie', 900, 60);
        say(e.v, EXCUSE[Math.min(e.n, EXCUSE.length - 1)]);
        await wait(1200);
      }
      else if (e.t === 'goback') {
        const s = pos(u.x, u.y).x > 0 ? 1 : -1;
        await tween(520, (k) => { u.ox = s * k * 420; u.lift = Math.abs(Math.sin(k * 16)) * 20; u.fade = k; });
        Object.assign(u, { x: e.x, y: e.y, z: hAt(e.x, e.y), ox: 0, lift: 0 });
        await tween(320, (k) => { u.fade = 1 - k; });
        u.fade = 0;
        burst(1, e.x, e.y, 100, 380);
        floatText(u, '我又來了！', '#ff8a70', 28);
        await wait(450);
      }
      else if (e.t === 'dare') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(DARE_SAY));
        popIcon(u, 'ui/dare', 1200, 68);
        await tween(800, (k) => { u.scale = 1 + Math.sin(k * Math.PI) * 0.18; });
        u.scale = 1;
        await wait(250);
      }
      else if (e.t === 'rush') { await path(u, e.path, undefined, true); u.face = e.face; burst(1, u.x, u.y, 90, 320); }
      else if (e.t === 'again') {
        say(e.u, any(['還沒完呢！', '下一個！', '老夫熱身完了！']));
        popIcon(u, 'ui/dare', 1200, 64);
        floatText(u, '再來一次！', '#ffc53d', 36, 0, 40);
        await tween(700, (k) => { u.lift = Math.abs(Math.sin(k * 9)) * 22; });
        u.lift = 0;
      }
      else if (e.t === 'qin') {
        u.pose = 1;
        say(e.u, any(QIN_SAY));
        popIcon(u, 'ui/qin', 1300, 74);
        for (let i = 0; i < 3; i++) { burst(4, u.x, u.y, 150 + i * 90, 520); await wait(260); }
        const b = V.find((v) => v.boss && !v.gone);
        if (b) { say(b.id, any(AFRAID)); popIcon(b, 'ui/suspect', 1100, 58); await wait(700); }
      }
      else if (e.t === 'sweep') {
        u.pose = 1;
        say(e.u, any(SWEEP_SAY));
        popIcon(u, 'ui/sweep', 1100, 66);
        for (let i = 0; i < 3; i++) { burst(3, u.x, u.y, 130 + i * 40, 380); await tween(170, (k) => { u.ox = Math.sin(k * Math.PI * 2) * 16; }); }
        u.ox = 0;
        group = true;
      }
      else if (e.t === 'twist') {
        u.pose = 1;
        popIcon(u, 'ui/twist', 1300, 74);
        say(e.u, '喀啦。（舌頭轉了一圈）');
        await tween(700, (k) => { u.spin = Math.sin(k * Math.PI * 4) * 0.12; });
        u.spin = 0;
        u.locked = true;
        u.hoarse = true;
        floatText(u, '鎖住了！', '#8cf07a', 34);
        await wait(350);
      }
      else if (e.t === 'tug') {
        u.stuck = any(['手好痠⋯⋯', '呼、呼，休息一下。']);
        u.mad = false;
        u.face = KC.engine.dirTo(u, V[e.v]);
        u.pose = 1;
        say(e.u, any(TUG_SAY));
        await tween(700, (k) => { u.ox = Math.sin(k * 26) * 9; });
        u.ox = 0;
        await wait(150);
      }
      else if (e.t === 'gift') {
        const v = V[e.v], p = pos(u.x, u.y), q = pos(v.x, v.y);
        u.face = e.face;
        u.pose = 1;
        say(e.u, '小小禮物，不成敬意。');
        await wait(700);
        add(700, (k) => {
          const im = img['ui/gift'];
          if (im && im.naturalWidth) ctx.drawImage(im, p.x + (q.x - p.x) * k - 28, p.y - 70 + (q.y - p.y) * k - Math.sin(k * Math.PI) * 120 - 28, 56, 56);
        });
        await wait(700);
        popIcon(v, 'ui/gift', 1300, 84);
        say(e.v, '⋯⋯裙子？');
        await wait(900);
      }
      else if (e.t === 'fuse') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, '火來囉——！');
        popIcon(u, 'ui/fuse', 1100, 70);
        await wait(700);
        for (let i = 0; i < 3; i++) { burst(2, e.x, e.y, 170 + i * 40, 600); await wait(150); }
        if (!calm) await shake();
        e.tiles.forEach((p, i) => { tiles[p.y][p.x].fire = 3; if (i % 2) burst(2, p.x, p.y, 120, 700); });
        floatText(e.tiles[Math.floor(e.tiles.length / 2)], '轟——！！', '#ff8a3c', 52);
        if (!calm) await shake();
        await wait(700);
        group = true;
      }
      else if (e.t === 'downpour') {
        flash = 1;
        if (!calm) await shake();
        await tween(500, (k) => { flash = 1 - k; });
        flash = 0;
        wet = true;
        floatText({ x: S.w / 2, y: S.h / 2 }, '嘩啦——！下大雨了！', '#cfe9ff', 44);
        await wait(500);
        e.tiles.forEach((p) => { tiles[p.y][p.x].fire = 0; });
        const b = V.find((v) => v.boss && !v.gone);
        if (b) { say(b.id, '下雨了！老天爺愛我！'); await wait(700); }
        const h = V.find((v) => v.leader && !v.gone);
        if (h) { say(h.id, '⋯⋯偏偏是現在。'); await wait(900); }
      }
      else if (e.t === 'gust') {
        const p = pos(S.w / 2, S.h / 2);
        add(1000, (k) => {
          ctx.globalAlpha = Math.min(1, (1 - k) * 3) * 0.6;
          for (let i = 0; i < 8; i++) {
            const x = p.x - 700 + ((k * 1200 + i * 197) % 1400), y = p.y - 200 + i * 56;
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(235,250,255,.8)';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + 60, y - 14, x + 120, y);
            ctx.stroke();
          }
        });
        await wait(600);
        e.tiles.forEach((q) => { tiles[q.y][q.x].k = '9'; burst(3, q.x, q.y, 100, 460); floatText(q, '風吹熄了一盞燈', '#cfe9ff', 26); });
        if (hooks.meter) hooks.meter();
        await wait(700);
      }
      else if (e.t === 'oil') {
        u.face = e.face;
        u.pose = 1;
        say(e.u, any(OIL_SAY));
        popIcon(u, 'ui/oil', 1100, 60);
        await wait(600);
        tiles[e.y][e.x].k = '8';
        tiles[e.y][e.x].oil = e.safe ? 2 : 0;
        burst(4, e.x, e.y, 120, 560);
        floatText({ x: e.x, y: e.y }, e.safe ? '燈亮了，風吹不熄' : '燈亮了', '#ffe27a', 28);
        if (hooks.meter) hooks.meter();
        await wait(500);
      }
      else if (e.t === 'safe') {
        u.pose = 0;
        say(e.u, any(['將軍，保重！', '我們在前面等您！', '⋯⋯謝謝將軍。']));
        popIcon(u, 'ui/away', 1400, 60);
        if (hooks.meter) hooks.meter();
        await wait(900);
        await tween(800, (k) => { u.fade = k; });
        u.gone = true;
        floatText(u, `平安離開（${e.n}）`, '#8cf07a', 30);
        await wait(400);
      }
      else if (e.t === 'fire') {
        e.tiles.forEach((p) => { tiles[p.y][p.x].fire = 3; });
        const p = e.tiles[0];
        const q = pos(p.x, p.y);
        add(900, (k) => label('呼——', q.x, q.y - 60 - k * 20, 34, '#ff8a3c'));
        await wait(450);
      }
      else if (e.t === 'burnt') e.tiles.forEach((p) => { tiles[p.y][p.x].fire = 0; tiles[p.y][p.x].k = 'b'; });
    }
    loose = null; await wait(group ? 300 : 120); V.forEach((u) => { if (!u.gone) u.pose = 0; });
  }
  function view(u) {
    return ({
      id: u.id,
      guise: !!u.guise,
      k: u.k,
      side: u.side,
      x: u.x,
      y: u.y,
      z: S.tiles[u.y][u.x].h,
      face: u.face,
      hp: u.hp,
      max: u.max,
      leader: u.leader,
      boss: u.boss,
      skin: u.shed ? 'caobare' : '',
      robe: !!u.robe,
      hid: !!u.hid,
      hoarse: !!u.hoarse,
      load: (u.load || [0, 0]).slice(),
      turned: !!u.turned,
      carry: u.carry || '',
      hot: !!u.hot,
      hay: !!u.hay,
      mad: KC.engine.isMad(u),
      up: KC.engine.riding(u) ? u.up : null,
      held: S.units.some((o) => o.hold === u.id),
      cry: !!u.cry,
      fury: !!u.fury,
      brace: !!u.brace,
      tied: !!u.tied,
      locked: !!u.locked,
      stuck: u.trap ? '拉我上去！' : '',
      fade: 0,
      pose: 0,
      lift: 0,
      ox: 0,
      spin: 0,
      scale: 1,
      gone: u.hp <= 0 || !!u.safe
    });
  }
  // 帶了錦囊卡，多抓那張卡要用的圖
  const cardArt = (k) => (k ? ['ui/card-' + k, 'ui/pouch', 'ui/sleep', ...(k === 'straw' ? poses('dummy') : k === 'geese' ? poses('goose') : [])] : []);
  async function setup(state, dark, step) {
    S = state;
    routed = [0, 1].map((s) => KC.engine.broken(S, s));
    loose = null;
    rot = 0;
    zoom = 1;
    auto = true;
    panX = panY = toX = toY = 0;
    marks = {};
    fx.length = 0;
    hover = null;
    night = dark;
    wet = !!S.doused;
    active = S.active;
    tiles = JSON.parse(JSON.stringify(S.tiles));
    weird();
    V = S.units.map(view);
    const c = cast(stg(), tiles, V);
    if (S.card) c.first.push(...cardArt(S.card));
    const keep = new Set([...c.first, ...c.rest]);
    for (const n in img) if (!keep.has(n)) { delete img[n]; delete coming[n]; }
    // 上一關的圖放掉，平板才不會越玩越卡
    const ticket = ++generation;
    await load(c.first, { step });
    if (generation !== ticket) return;
    resize();
    // 先補齊當關人物的動作，再輪到其他關卡也會用的狀態圖示。
    background(c.rest, ticket, 5, 110);
  }
  // 動畫中途出錯時，把畫面直接對齊規則狀態，讓戰鬥能接著打
  function weird() { omen = S.odd ? toSet(S.odd.tiles) : null; itchy = S.odd && S.odd.u !== undefined ? S.odd.u : null; ice = !!S.ice; flock = null; }
  function sync() {
    weird();
    V = S.units.map(view);
    tiles = JSON.parse(JSON.stringify(S.tiles));
    loose = null;
    active = S.active;
    routed = [0, 1].map((s) => KC.engine.broken(S, s));
    wet = !!S.doused;
  }
  // 放大時把鏡頭帶到輪到的角色
  function focus(u) {
    if (zoom <= 1) { toX = toY = 0; return; }
    const c = camera(), p = pos(u.x, u.y);
    [toX, toY] = bound(cv.width / 2 + panX - (p.x * c.s + c.x), (cv.height + inset) / 2 + panY - (p.y * c.s + c.y));
  }
  function reveal(u) {
    if (zoom <= 1) return;
    const c = camera(), p = pos(u.x, u.y), x = p.x * c.s + c.x + toX - panX, y = p.y * c.s + c.y + toY - panY, m = 34 * (inset ? inset / 74 : 1);
    if (x < m || x > cv.width - m || y < inset + m || y > cv.height - m) focus(u);
  }
  // 出事的人不在畫面裡，鏡頭跟過去
  const hpNow = (v) => { if (hooks.hp) hooks.hp(v); };
  function pick(e) { // 由前往後找，前方的格子優先
    const r = cv.getBoundingClientRect(), d = cv.width / r.width, c = camera(), px = ((e.clientX - r.left) * d - c.x) / c.s, py = ((e.clientY - r.top) * d - c.y) / c.s; let hit = null, depth = -1;
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
      const p = at(x, y, tiles[y][x].h);
      if (Math.abs(px - p.x) / (W / 2) + Math.abs(py - p.y - H / 2) / (H / 2) <= 1 && p.d > depth) { hit = { x, y }; depth = p.d; }
    }
    if (hit) return hit;
    const u = V.filter((q) => !q.gone).find((q) => { const p = pos(q.x, q.y); return Math.abs(px - p.x) < 26 && py < p.y && py > p.y - 85; }); return u ? { x: u.x, y: u.y } : null;
  }
  const drumAt = () => { for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (tiles[y][x].k === 'q') return { x, y }; return null; };
  function init(canvas, tileCb, hoverCb, panicCb, more = {}) {
    hooks = more;
    onPanic = panicCb;
    cv = canvas; ctx = cv.getContext('2d'); onTile = tileCb; onHover = hoverCb; new ResizeObserver(resize).observe(cv); let down = null, dragged = false;
    // 一指拖曳、點選；兩指縮放並跟著移動
    const fingers = new Map(); let pinch = null; const scale = () => cv.width / cv.getBoundingClientRect().width;
    const grip = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
    const lift = (e) => {
      fingers.delete(e.pointerId);
      if (pinch) { pinch = null; const f = [...fingers.values()][0]; down = f ? { x: f.x, y: f.y, px: panX, py: panY } : null; dragged = true; return true; }
      return false;
    };
    cv.addEventListener('pointerdown', (e) => {
      if (!S || e.button !== 0 || fingers.size > 1) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId);
      if (fingers.size === 2) { pinch = grip(); down = null; hover = null; return; } down = { x: e.clientX, y: e.clientY, px: panX, py: panY }; dragged = false;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!S || (fingers.size && !fingers.has(e.pointerId))) return; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch) {
        const g = grip(), d = scale();
        setZoom(g.gap / pinch.gap, pinch);
        [panX, panY] = bound(panX + (g.x - pinch.x) * d, panY + (g.y - pinch.y) * d, cv.width * 0.2);
        toX = panX;
        toY = panY;
        pinch = g;
        return;
      }
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (Math.hypot(dx, dy) > 9) dragged = true;
        if (dragged) { const d = Math.min(devicePixelRatio || 1, 2); [panX, panY] = bound(down.px + dx * d, down.py + dy * d, cv.width * 0.2); toX = panX; toY = panY; }
        return;
      }
      const p = pick(e), key = p ? p.x + ',' + p.y : null; if (key !== hover) { hover = key; onHover(p); }
    });
    cv.addEventListener('pointerup', (e) => {
      if (!fingers.has(e.pointerId) || lift(e)) return;
      const click = down && !dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 9;
      down = null;
      if (click && S) { const p = pick(e); if (p) onTile(p); }
    });
    const cancel = (e) => { if (fingers.has(e.pointerId) && !lift(e)) down = null; };
    cv.addEventListener('lostpointercapture', cancel);
    cv.addEventListener('pointercancel', cancel); cv.addEventListener('pointerleave', () => { hover = null; if (S) onHover(null); });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX, y: e.clientY }); }, { passive: false }); requestAnimationFrame(loop);
  }
  // at：手指或滑鼠的位置，縮放時那一點留在原地；沒給就以畫面中央為準
  function setZoom(m, at) {
    const z = Math.max(0.8, Math.min(2.6, zoom * m)), r = z / zoom;
    let ox = 0, oy = 0;
    if (at) { const b = cv.getBoundingClientRect(), d = cv.width / b.width; ox = (at.x - b.left) * d - cv.width / 2; oy = (at.y - b.top) * d - (cv.height + inset) / 2; }
    zoom = z; auto = false; [toX, toY] = zoom <= 1 ? [0, 0] : bound(ox - (ox - toX) * r, oy - (oy - toY) * r); panX = toX; panY = toY;
  }
  const toSet = (l) => (l ? new Set(l.map((p) => p.x + ',' + p.y)) : null);
  KC.field = {
    setCovered(value) { covered = value; },
    init,
    setup,
    preload,
    deal: (k) => load(cardArt(k)),
    sync,
    play,
    say,
    resize,
    setMarks(m) { marks = { move: toSet(m.move), range: toSet(m.range), area: toSet(m.area) }; },
    rotate(d) { rot = (rot + d + 4) % 4; if (active !== null && V[active]) focus(V[active]); panX = toX; panY = toY; },
    close: () => zoom > 1,
    zoom: setZoom,
    screenDir: (face) => (face + rot) % 4,
    stop() { generation++; S = null; },
    screenOf(x, y) { const c = camera(), p = pos(x, y), r = cv.getBoundingClientRect(), d = cv.width / r.width; return { x: (p.x * c.s + c.x) / d, y: (p.y * c.s + c.y) / d }; }
  };
})();
