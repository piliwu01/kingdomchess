// 錯題本與三顆星的規則。前端和 server/worker.js 共用，合併結果才會一模一樣。
(function () {
  const KC = (globalThis.KC = globalThis.KC || {}), LEARN = 2, MAX = 300, LONG = 300;
  // ---------- 錯題本：[{ q: 題目代碼, n: 錯過幾次, ok: 之後連續答對幾次, t: 最後作答時間 }] ----------
  const learned = (e) => e.ok >= LEARN;
  // 新的在前；放不下時先丟掉學會的，再丟最舊的。順序固定，兩邊比對才不會誤以為有變動
  const tidy = (l) => {
    const s = l.slice().sort((a, b) => b.t - a.t || (a.q < b.q ? -1 : 1));
    return s.length <= MAX ? s : [...s.filter((e) => !learned(e)), ...s.filter(learned)].slice(0, MAX).sort((a, b) => b.t - a.t || (a.q < b.q ? -1 : 1));
  };
  function note(book, q, right, t = Date.now()) { // 沒有變動就回傳原本那份
    const old = book.find((e) => e.q === q); if (q.length > LONG || (right && (!old || learned(old)))) return book;
    if (old) t = Math.max(t, old.t + 1); // 時鐘慢的裝置，新的作答也要排在舊紀錄後面，合併時才不會被蓋掉
    return tidy([...book.filter((e) => e !== old), { q, n: (old ? old.n : 0) + (right ? 0 : 1), ok: right ? old.ok + 1 : 0, t }]);
  }
  const due = (book) => book.filter((e) => !learned(e)).map((e) => e.q);
  function mergeWrong(a, b) {
    const m = new Map();
    [...(a || []), ...(b || [])].forEach((e) => { const o = m.get(e.q); if (!o || e.t > o.t || (e.t === o.t && e.n + e.ok > o.n + o.ok)) m.set(e.q, e); });
    return tidy([...m.values()].map(({ q, n, ok, t }) => ({ q, n, ok, t })));
  }
  // ---------- 作答數：[[題目代碼, 答過幾次, 答對幾次]]，照代碼排序，兩邊比對才會一致 ----------
  const ASKS = 1000, byCode = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  function count1(asks, q, right) {
    const old = asks.find((e) => e[0] === q);
    if (q.length > LONG || (!old && asks.length >= ASKS)) return asks;
    return [...asks.filter((e) => e !== old), [q, (old ? old[1] : 0) + 1, (old ? old[2] : 0) + (right ? 1 : 0)]].sort(byCode);
  }
  // 同一題留答得多的那一份。重送不會重複計算；兩台同時離線作答時可能少算，不會多算
  function mergeAsks(a, b) {
    const m = new Map();
    [...(a || []), ...(b || [])].forEach((e) => { const o = m.get(e[0]); if (!o || e[1] > o[1] || (e[1] === o[1] && e[2] > o[2])) m.set(e[0], e); });
    return [...m.values()].sort(byCode).slice(0, ASKS);
  }
  // ---------- 三顆星：{ 關卡: 拿到的星 }，用 1、2、4 相加，拿過就不會不見 ----------
  function mergeStars(a, b) { const o = {}; [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].sort().forEach((k) => { o[k] = ((a || {})[k] || 0) | ((b || {})[k] || 0); }); return o; }
  const count = (m) => [1, 2, 4].filter((b) => m & b).length;
  // 幾輪內過關算快：新手模擬的中位數加一輪。撐到最後才贏的關卡改看別的
  const PAR = {
    daxingshan: 6,
    qingzhou: 6,
    changshe: 6,
    hulao: 6,
    fengyi: 10,
    puyang: 9,
    yuanmen: 6,
    xiapi: 7,
    guoguan: 10,
    gucheng: 7,
    wuchao: 5,
    tanxi: 5,
    bowang: 6,
    changban: 5,
    dangyang: 8,
    shezhan: 9,
    caochuan: 6,
    dongfeng: 6,
    huarong: 7,
    changsha: 6,
    ganlu: 5,
    tongguan: 6,
    bajun: 6,
    jiameng: 9,
    dandao: 6,
    xiaoyao: 5,
    dingjun: 6,
    shuiyan: 6,
    maicheng: 4,
    yiling: 5,
    bazhen: 8,
    chuqin: 7,
    qiqin: 6,
    fengming: 6,
    kongcheng: 6,
    muniu: 5,
    shangfang: 4
  };
  const SPARE = { fengyi: 1, xiapi: 1, tongguan: 2 }, LAMPS = 5, ASKED = 2; // SPARE：特別難保住全員的關卡，容許倒下幾人
  const KIND = { zhujiu: ['疑心不超過一半', (S) => S.meter * 2 <= S.full], maolu: ['吵鬧不超過一半', (S) => S.meter * 2 <= S.full], wuzhang: [`天亮時還有 ${LAMPS} 盞燈亮著`, (S) => KC.engine.lampsOn(S) >= LAMPS] };
  const goals = (id) => [SPARE[id] ? `最多 ${SPARE[id]} 人倒下` : '全員平安', '答對八成以上', KIND[id] ? KIND[id][0] : `${PAR[id]} 輪內過關`];
  function progress(S, { right = 0, asked = 0 } = {}) {
    const id = S.stage, down = S.units.filter((u) => u.side === 0 && u.hp <= 0 && !KC.engine.isDummy(u)).length;
    const mask = (down <= (SPARE[id] || 0) ? 1 : 0) | (asked >= ASKED && right / asked >= 0.8 ? 2 : 0) | ((KIND[id] ? KIND[id][1](S) : S.round <= PAR[id]) ? 4 : 0);
    const need = Math.max(0, ASKED - asked, 4 * asked - 5 * right);
    const accuracy = asked ? Math.floor(100 * right / asked) + '%' : '尚未答題';
    const detail = [`倒下 ${down} 人`, `${right}／${asked} 題・${accuracy}`,
      id === 'wuzhang' ? `亮著 ${KC.engine.lampsOn(S)} 盞` : KIND[id] ? `${S.meter}／${S.full}` : `第 ${S.round} 輪`];
    return { mask, detail, need, accuracy };
  }
  function stars(S, quiz) { return S.winner === 0 ? progress(S, quiz).mask : 0; }
  KC.extras = { progress, LEARN, MAX, learned, note, due, mergeWrong, mergeStars, ASKS, count1, mergeAsks, count, goals, stars };
})();
