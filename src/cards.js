// 錦囊卡：卡片資料、抽卡與碎片的規則。前端和 server/worker.js 共用；戰鬥效果在 engine.js 的 CARD。
(function () {
  const KC = (globalThis.KC = globalThis.KC || {}), NAMES = ['普通', '少見', '稀有'], ODDS = [0.6, 0.3, 0.1], PITY = 10, SWAP = 10, MOST = 3000;
  // rar 稀有度；pick 要先選什麼（dir 方向、tile 格子）；peace 不准打架的關卡也能帶；boat 草船借箭也能帶；ban 個別關卡不能帶（過五關：守將被換到門後就打不到；逍遙津、華容道：會把人滑過橋、滑離路口）
  const LIST = {
    fan: { name: '孔明的備用扇子', rar: 0, pick: 'dir', peace: true, text: '選一個方向，全部敵人被吹退兩格，會撞牆、落水、撞成骨牌。', joke: '孔明說：這把是夏天用的。' },
    grump: { name: '張飛的起床氣', rar: 0, peace: true, text: '全部敵人嚇到，行動順序往後延。', joke: '叫他起床的人，已經調去別的部門。' },
    stale: { name: '過期便當', rar: 0, text: '全部敵人拉肚子，接下來兩回合各扣一點體力。', joke: '保存期限：黃巾之亂。' },
    peel: { name: '香蕉皮大放送', rar: 0, peace: true, text: '全部敵人下回合最多走一步。', joke: '猴子們表示：不客氣。' },
    order: { name: '曹操的假軍令', rar: 0, peace: true, ban: ['guoguan'], text: '全部敵人互換位置，陣形大亂。', joke: '上面寫著：全體向左轉，再向右轉，再問我一次。' },
    horn: { name: '大聲公', rar: 0, text: '全部敵人氣到忘了防守，到下一輪結束前防禦下降。', joke: '張飛說他不需要這個。' },
    barber: { name: '美鬚理髮店', rar: 0, text: '全部敵人的鬍子被剪，到下一輪結束前攻擊力下降。', joke: '關羽路過，走得特別快。' },
    itch: { name: '黃蓋的癢癢粉', rar: 0, text: '全部敵人的氣歸零，準備中的絕招中斷，還會停下來抓癢。', joke: '黃蓋說：打我可以，別撓我。' },
    lids: { name: '天降鍋蓋', rar: 0, text: '每個敵人各被一個鍋蓋砸中，受小傷。', joke: '義勇槍兵正在找他的鍋蓋。' },
    treats: { name: '便當外送', rar: 0, boat: true, text: '全隊每人恢復 30 體力。', joke: '外送員說：戰場不好停車。' },
    vinegar: { name: '周瑜的醋罈子', rar: 1, text: '敵人互相吃醋，兩格內有同伴的，就去打他一下。', joke: '打翻以後，整個江東都是酸的。' },
    dope: { name: '華佗的麻沸散', rar: 1, peace: true, text: '全部敵人睡著，各停一回合；主將只會延後行動。', joke: '醫生說：數到三就會睡著。一⋯⋯' },
    magnet: { name: '諸葛吸鐵石', rar: 1, pick: 'tile', peace: true, text: '選一格，全部敵人被吸過去兩格，方便一網打盡。', joke: '副作用：全軍的湯匙都不見了。' },
    straw: { name: '嘲諷稻草人', rar: 1, pick: 'tile', text: '放一個稻草人，全部敵人下回合只追著它打。', joke: '它沒說話，但是表情很過分。' },
    wax: { name: '地板打蠟', rar: 1, ban: ['xiaoyao', 'huarong'], text: '到下一輪結束前，只有敵人腳滑，一打就滑出去。', joke: '小心地滑的牌子，寫在背面。' },
    boots: { name: '赤兔馬的舊鞋', rar: 1, peace: true, boat: true, text: '到下一輪結束前，全隊每人多走 2 步。', joke: '一共四隻，請自己分。' },
    garlic: { name: '醒腦大蒜', rar: 1, peace: true, boat: true, text: '全隊每人加 1 點氣。', joke: '隊友：你先不要說話。' },
    geese: { name: '鵝群召集令', rar: 2, text: '每個敵人各被一隻鵝追著啄，受傷又退一格。', joke: '牠們不收錢，只收白菜。' },
    bun: { name: '孔明的巨無霸饅頭', rar: 2, text: '大饅頭砸在地圖中央，全部敵人受傷又震飛一格；全隊撿饅頭屑，恢復 10 體力。', joke: '請不要一個人吃完。', novel: '《三國演義》裡，孔明平定南蠻後要渡瀘水，不忍心用人頭祭拜，就用麵包著肉，做成人頭的樣子代替，叫做「饅頭」。' },
    gale: { name: '大風吹', rar: 2, peace: true, ban: ['guoguan'], text: '全場不分敵我，隨機換位子。', joke: '吹什麼？吹沒有複習的人。' },
  };
  const IDS = Object.keys(LIST), fresh = () => ({ log: [], grads: [] });
  // 這一關能不能帶這張卡
  const fits = (id, st) => !!LIST[id] && !st.solemn && !(st.peace && !LIST[id].peace) && !(st.river && !st.peace && !LIST[id].boat) && !(LIST[id].ban || []).includes(st.id);
  // ---------- 抽卡 ----------
  // log 依序記下抽到的卡，「+卡名」是用碎片換的；grads 是學會過的題目（換成短代碼），只增不減
  const tag = (q) => { let h = 0x811c9dc5; for (let i = 0; i < q.length; i++) h = Math.imul(h ^ q.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };
  const pulls = (c) => c.log.filter((k) => k[0] !== '+'), swaps = (c) => c.log.length - pulls(c).length;
  const owned = (c) => new Set(c.log.map((k) => k.replace('+', '')));
  const full = (c) => IDS.every((k) => owned(c).has(k));
  // 抽到重複的，每張變一片碎片
  function shards(c) { const seen = new Set(); let n = 0; c.log.forEach((k) => { const id = k.replace('+', ''); if (seen.has(id)) n++; seen.add(id); }); return n - swaps(c) * SWAP; }
  // 過關一次、每顆星一次、每學會一題一次
  const tickets = (c, done, stars) => Math.max(0, new Set(done || []).size + Object.values(stars || {}).reduce((n, m) => n + KC.extras.count(m), 0) + c.grads.length - pulls(c).length);
  function grad(c, qs) { const s = new Set(c.grads); qs.forEach((q) => s.add(tag(q))); return s.size === c.grads.length ? c : { ...c, grads: [...s].sort().slice(0, MOST) }; }
  const dry = (c) => { const l = pulls(c); let n = 0; for (let i = l.length - 1; i >= 0 && (LIST[l[i]] || {}).rar !== 2; i--) n++; return n; }; // 連續幾次沒抽到稀有
  function draw(c, rnd = Math.random) {
    const r = rnd(), rar = dry(c) >= PITY - 1 ? 2 : r < ODDS[0] ? 0 : r < ODDS[0] + ODDS[1] ? 1 : 2, pool = IDS.filter((k) => LIST[k].rar === rar), id = pool[Math.floor(rnd() * pool.length)];
    return { id, isNew: !owned(c).has(id), cards: { ...c, log: [...c.log, id] } };
  }
  const swap = (c, id) => (LIST[id] && !owned(c).has(id) && shards(c) >= SWAP ? { ...c, log: [...c.log, '+' + id] } : c);
  // 兩台裝置都沒連線時各抽各的：留抽得多的那份，抽卡次數照算
  const above = (a, b) => (a.length !== b.length ? a.length > b.length : a.join() >= b.join());
  function merge(a, b) { a = a || fresh(); b = b || fresh(); return { log: (above(a.log, b.log) ? a : b).log, grads: [...new Set([...a.grads, ...b.grads])].sort().slice(0, MOST) }; }
  const valid = (c) => !!c && Array.isArray(c.log) && c.log.length <= MOST && c.log.every((k) => typeof k === 'string' && /^\+?[a-z]{1,12}$/.test(k)) && Array.isArray(c.grads) && c.grads.length <= MOST && c.grads.every((k) => typeof k === 'string' && /^[0-9a-z]{1,8}$/.test(k));
  KC.cards = { LIST, IDS, NAMES, ODDS, PITY, SWAP, fresh, fits, tag, owned, full, shards, tickets, grad, dry, draw, swap, merge, valid };
})();
