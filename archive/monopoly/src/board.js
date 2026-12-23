(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const { TILES, KINDS, FACTIONS } = KC.data;
  const W = 150, H = 94, DEPTH = 26, HOP = 170;
  const img = {};
  const names = ['centre'];
  for (let i = 0; i < 6; i++) names.push('cities' + i, 'specials' + i, 'ground' + i, 'scenery' + i);
  for (let i = 0; i < 4; i++) names.push('tokens' + i);
  // 第 0 格在最前方的角，順時針繞行
  const grid = TILES.map((_, i) => (i <= 6 ? [6 - i, 6] : i <= 12 ? [0, 12 - i] : i <= 18 ? [i - 12, 0] : [6, i - 18]));
  const iso = (x, y) => ({ x: ((x - y) * W) / 2, y: ((x + y) * H) / 2 }); // 格子上角
  const mid = (i) => { const p = iso(...grid[i]); return { x: p.x, y: p.y + H / 2 }; };

  let cv, ctx, V = null, scale = 1, ox = 0, oy = 0, targets = null, onTile = null, hover = -1, dirty = true;
  const pos = [], anims = [];
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  function load() {
    return Promise.all(names.map((n) => new Promise((ok) => { const im = new Image(); im.onload = im.onerror = ok; im.src = `assets/${n}.webp`; img[n] = im; })));
  }
  function resize() {
    const r = cv.parentElement.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    cv.width = r.width * d; cv.height = r.height * d;
    const bw = 7 * W + 30, bh = 7 * H + DEPTH + 120;
    scale = Math.min(cv.width / bw, cv.height / bh);
    ox = cv.width / 2; oy = (cv.height - bh * scale) / 2 + 82 * scale; dirty = true;
  }
  const base = () => ctx.setTransform(scale, 0, 0, scale, ox, oy);
  function diamond(p, w = W, h = H) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + w / 2, p.y + h / 2); ctx.lineTo(p.x, p.y + h); ctx.lineTo(p.x - w / 2, p.y + h / 2); ctx.closePath(); }
  // 把俯視貼圖投影到等角平面與側面
  function texture(im, p, n) {
    const s = im.naturalWidth || 1, w = W * n, h = H * n;
    ctx.save(); ctx.transform(w / 2 / s, h / 2 / s, -w / 2 / s, h / 2 / s, p.x, p.y); ctx.drawImage(im, 0, 0, s, s); ctx.restore();
  }
  function sides(im, p, n) {
    const w = (W * n) / 2, h = (H * n) / 2, s = im.naturalWidth || 1;
    [[p.x - w, p.y + h, 1], [p.x, p.y + 2 * h, -1]].forEach(([x, y, dir]) => {
      ctx.save(); ctx.transform(w / s, (dir * h) / s, 0, DEPTH / s, x, y); ctx.drawImage(im, 0, 0, s, s);
      ctx.fillStyle = dir > 0 ? 'rgba(15,12,8,.42)' : 'rgba(15,12,8,.66)'; ctx.fillRect(0, 0, s, s); ctx.restore();
    });
  }
  function sprite(im, x, y, w) { if (im.naturalWidth) { const h = (w * im.naturalHeight) / im.naturalWidth; ctx.drawImage(im, x - w / 2, y - h, w, h); } }
  function pill(text, x, y, bg, fg, size = 14) {
    ctx.font = `700 ${size}px "Microsoft JhengHei","PingFang TC",sans-serif`;
    const w = ctx.measureText(text).width + 12, h = size + 7;
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 4); ctx.fill();
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1);
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    base();
    const c = iso(1, 1);
    sides(img.centre, iso(0, 0), 7);
    texture(img.centre, c, 5);
    const order = TILES.map((_, i) => i).sort((a, b) => grid[a][0] + grid[a][1] - grid[b][0] - grid[b][1]);
    order.forEach((i) => {
      const t = TILES[i], p = iso(...grid[i]);
      texture(t.type === 'city' ? img['ground' + t.region] : img.centre, p, 1);
      const o = V.cities[i] && V.cities[i].owner;
      diamond({ x: p.x, y: p.y + 3 }, W - 8, H - 6);
      ctx.lineWidth = o === null || o === undefined ? 1.5 : 5; ctx.strokeStyle = o === null || o === undefined ? 'rgba(20,16,10,.55)' : FACTIONS[V.players[o].faction].color; ctx.stroke();
      if (targets && targets.includes(i)) { diamond(p); ctx.fillStyle = hover === i ? 'rgba(255,224,130,.8)' : 'rgba(255,214,90,.55)'; ctx.fill(); }
      else if (hover === i) { diamond(p); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); }
    });
    // 立體物件依前後排序
    const items = [];
    [[0, 2.6, 2.7, 150], [1, 3.5, 2.2, 110], [0, 2.4, 3.8, 120], [2, 4.9, 2.2, 84], [3, 2.3, 5.1, 84], [4, 3.9, 4.1, 110], [5, 5.2, 3.4, 105], [2, 4.9, 5.2, 80], [1, 3.6, 5.3, 90]]
      .forEach(([k, x, y, w]) => { const p = iso(x, y); items.push([p.y, () => sprite(img['scenery' + k], p.x, p.y + 12, w)]); });
    order.forEach((i) => {
      const m = mid(i), t = TILES[i];
      items.push([m.y, () => sprite(img[t.type === 'city' ? 'cities' + t.region : 'specials' + t.art], m.x, m.y + 25, t.type === 'city' ? 92 : 78)]);
    });
    V.players.forEach((p) => {
      const q = pos[p.id]; if (!q) return;
      items.push([q.y + 1, () => {
        ctx.fillStyle = FACTIONS[p.faction].color; ctx.beginPath(); ctx.ellipse(q.x, q.y + 29, 23, 10, 0, 0, 7); ctx.fill();
        if (V.turn === p.id) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff3c4'; ctx.stroke(); }
        sprite(img['tokens' + p.faction], q.x, q.y + 35 - (q.lift || 0), 62);
      }]);
    });
    items.sort((a, b) => a[0] - b[0]).forEach((x) => x[1]());
    // 標籤最後畫，避免被遮住
    order.forEach((i) => {
      const m = mid(i), t = TILES[i], c = V.cities[i];
      pill(t.name, m.x, m.y + H / 2 - 5, 'rgba(14,26,32,.9)', '#f3ead6');
      if (c && c.owner !== null) {
        pill('稱 ' + KINDS[c.claim].name, m.x, m.y - 46, FACTIONS[V.players[c.owner].faction].color, '#fff', 13);
        if (c.kind) pill('實 ' + KINDS[c.kind].name, m.x, m.y - 26, '#f0e4c9', '#241c0e', 13);
      }
      if (targets && targets.includes(i)) {
        const y = m.y - 62; ctx.beginPath(); ctx.moveTo(m.x - 17, y - 22); ctx.lineTo(m.x + 17, y - 22); ctx.lineTo(m.x, y); ctx.closePath();
        ctx.fillStyle = '#ffd65a'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#241c0e'; ctx.stroke();
      }
    });
  }
  function spot(pid) { // 同格棋子錯開
    const at = V.players[pid].pos, same = V.players.filter((p) => p.pos === at).map((p) => p.id), m = mid(at), k = same.indexOf(pid) - (same.length - 1) / 2;
    return { x: m.x + k * 30, y: m.y + 4 + Math.abs(k) * 2 };
  }
  function loop(now) {
    for (let i = anims.length - 1; i >= 0; i--) if (anims[i](now)) anims.splice(i, 1);
    if (dirty || anims.length) { dirty = false; if (V && cv.width) draw(); }
    requestAnimationFrame(loop);
  }
  function setView(v) {
    V = v; if (!anims.length) V.players.forEach((p) => { pos[p.id] = spot(p.id); });
    dirty = true;
  }
  function move(pid, from, steps) {
    if (calm || document.hidden) return Promise.resolve();
    return new Promise((ok) => {
      const t0 = performance.now(); let finished = false;
      const end = () => { if (!finished) { finished = true; ok(); } };
      const step = (now) => {
        const k = Math.max(0, (now - t0) / HOP), n = Math.floor(k);
        if (n >= steps || finished) { const m = mid((from + steps) % 24); pos[pid] = { x: m.x, y: m.y + 4 }; end(); return true; }
        const a = mid((from + n) % 24), b = mid((from + n + 1) % 24), f = k - n;
        pos[pid] = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f + 4, lift: Math.sin(f * Math.PI) * 24 };
        return false;
      };
      anims.push(step); setTimeout(end, steps * HOP + 400); // 分頁隱藏時也不會卡住
    });
  }
  function hit(e) {
    const r = cv.getBoundingClientRect(), d = cv.width / r.width;
    const x = ((e.clientX - r.left) * d - ox) / scale, y = ((e.clientY - r.top) * d - oy) / scale;
    const gx = Math.floor(x / W + y / H), gy = Math.floor(y / H - x / W);
    return grid.findIndex((g) => g[0] === gx && g[1] === gy);
  }
  function init(canvas, cb) {
    cv = canvas; ctx = cv.getContext('2d'); onTile = cb;
    new ResizeObserver(resize).observe(cv.parentElement);
    cv.addEventListener('click', (e) => { const i = hit(e); if (i >= 0) onTile(i); });
    cv.addEventListener('pointermove', (e) => { const i = hit(e); if (i !== hover) { hover = i; dirty = true; cv.style.cursor = i >= 0 ? 'pointer' : ''; } });
    cv.addEventListener('pointerleave', () => { hover = -1; dirty = true; });
    requestAnimationFrame(loop);
    return load().then(() => { dirty = true; });
  }
  KC.board = { init, setView, move, resize, setTargets(t) { targets = t; dirty = true; } };
})();
