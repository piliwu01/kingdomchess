(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  // 格式：題目、正解、三個誘答、解析、難度（0 簡單、1 普通、2 困難）。畫面顯示時會打亂選項。
  const RAW = [
    ['《三國演義》中，諸葛亮以「空城計」嚇退的是哪位敵將？', '司馬懿', '曹操', '周瑜', '呂布', '諸葛亮大開城門、焚香彈琴，司馬懿疑有伏兵而退。這是小說情節，正史並無可靠佐證。', 0],
    ['「三顧茅廬」後來多用來形容什麼？', '誠心誠意邀請賢才', '多次拜訪名勝', '住處十分簡陋', '做事一再失敗', '劉備三次拜訪諸葛亮，請他出山相助。', 0],
    ['「萬事俱備，只欠東風」比喻什麼？', '只差最後一個關鍵條件', '天氣突然轉變', '準備得不夠充分', '事情已經大功告成', '出自《三國演義》赤壁之戰，火攻須借東風。', 0],
    ['「樂不思蜀」原本說的是誰？', '劉禪', '劉備', '孫權', '曹丕', '蜀漢亡後劉禪居洛陽，說「此間樂，不思蜀」。', 1],
    ['「樂不思蜀」現在多用來形容什麼？', '沉迷享樂而忘了根本', '思念家鄉', '勤奮不懈', '懂得知足', '多指樂而忘返，或沉溺安樂而忘本。', 0],
    ['曹操以「望梅止渴」激勵士兵，這個成語比喻什麼？', '用空想安慰自己', '目標明確就能成功', '水果可以解渴', '看見就能得到', '曹操說前有梅林，士兵聞言生津。後比喻願望無法實現，以空想自慰。', 0],
    ['「刮目相看」與哪位東吳將領勤學有關？', '呂蒙', '周瑜', '黃蓋', '甘寧', '呂蒙說：「士別三日，即更刮目相待。」', 1],
    ['「吳下阿蒙」用來形容什麼樣的人？', '學識尚淺的人', '武藝高強的人', '口才很好的人', '富有的商人', '魯肅稱讚呂蒙「非復吳下阿蒙」，意指他已大有長進。', 1],
    ['「七步成詩」形容一個人如何？', '才思敏捷', '走路很快', '做事謹慎', '記憶力差', '相傳曹丕命曹植在七步內作詩。', 0],
    ['相傳〈七步詩〉中「煮豆燃豆萁」暗喻什麼？', '兄弟相殘', '農事辛勞', '節儉持家', '戰爭缺糧', '豆與豆萁同根而生，比喻骨肉相逼。', 1],
    ['「初出茅廬」形容什麼樣的人？', '剛踏入社會、經驗不足的人', '離家多年的人', '住在鄉下的人', '退休隱居的人', '源於諸葛亮離開隆中後的第一次用兵。', 0],
    ['《三國演義》中「草船借箭」的主角是誰？', '諸葛亮', '周瑜', '魯肅', '黃蓋', '小說寫諸葛亮趁大霧向曹軍借箭。', 0],
    ['赤壁之戰中，孫劉聯軍主要以什麼方法擊敗曹軍？', '火攻', '水淹', '地道', '斷橋', '聯軍以火攻焚燒曹軍船艦。', 0],
    ['赤壁之戰發生在哪一年？', '西元 208 年', '西元 184 年', '西元 220 年', '西元 263 年', '建安十三年，即西元 208 年。', 2],
    ['「周瑜打黃蓋」的歇後語下半句是什麼？', '一個願打，一個願挨', '有去無回', '自身難保', '賠了夫人又折兵', '出自小說中的苦肉計。', 0],
    ['「賠了夫人又折兵」在小說中是指誰的計策失敗？', '周瑜', '曹操', '司馬懿', '張飛', '周瑜以聯姻設局想扣留劉備，結果兩頭落空。', 1],
    ['「說曹操，曹操到」用在什麼情境？', '剛提到某人，他就出現', '有人遲到', '背後說人壞話', '敵人來襲', '形容談到誰，誰剛好就來了。', 0],
    ['「身在曹營心在漢」原指誰？', '關羽', '張飛', '趙雲', '馬超', '關羽暫居曹營，仍心繫劉備。', 0],
    ['「過五關斬六將」比喻什麼？', '克服重重困難', '四處旅行', '一時衝動', '半途而廢', '小說中關羽為尋劉備，闖過五關。', 0],
    ['「大意失荊州」是在提醒人什麼？', '不可因疏忽而招致失敗', '不要離鄉背井', '不要相信朋友', '不要買賣土地', '關羽北伐時荊州被東吳襲取。', 0],
    ['《三國演義》中，誰在長坂橋大喝嚇阻曹軍？', '張飛', '趙雲', '關羽', '黃忠', '張飛據水斷橋，喝阻追兵。', 1],
    ['「言過其實，不可大用」是劉備對誰的評語？', '馬謖', '魏延', '姜維', '龐統', '劉備臨終提醒諸葛亮，後來馬謖失守街亭。', 2],
    ['「揮淚斬馬謖」是因為馬謖失守哪裡？', '街亭', '赤壁', '樊城', '白帝城', '馬謖違背部署，失守街亭。', 1],
    ['「鞠躬盡瘁，死而後已」常用來形容誰？', '諸葛亮', '曹操', '孫權', '袁紹', '語出相傳為諸葛亮所作的〈後出師表〉。', 0],
    ['諸葛亮上〈出師表〉，主要是寫給誰？', '劉禪', '劉備', '曹丕', '孫權', '諸葛亮北伐前上表後主劉禪。', 1],
    ['「扶不起的阿斗」中的阿斗是誰？', '劉禪', '曹植', '孫皓', '袁術', '阿斗是劉禪的小名。', 0],
    ['三國之中，最早滅亡的是哪一國？', '蜀漢', '曹魏', '東吳', '三國同時滅亡', '蜀漢亡於 263 年，曹魏亡於 265 年底（西曆已入 266 年），東吳亡於 280 年。', 2],
    ['《三國志》的作者是誰？', '陳壽', '羅貫中', '司馬遷', '班固', '《三國志》為西晉陳壽所撰的史書。', 1],
    ['《三國演義》與《三國志》的主要差別是什麼？', '前者是小說，後者是史書', '前者較早成書', '兩者作者相同', '前者只寫蜀漢', '《三國演義》相傳為羅貫中所作，屬章回小說。', 1],
    ['「司馬昭之心，路人皆知」形容什麼？', '野心明顯，人人都看得出來', '心地善良', '性格孤僻', '計謀隱密', '語出魏帝曹髦對司馬昭專權的批評。', 0],
    ['「三個臭皮匠，勝過一個諸葛亮」強調什麼？', '集思廣益', '皮匠手藝很好', '諸葛亮徒有虛名', '人多一定會贏', '眾人合力思考，可以勝過一個聰明人。', 0],
    ['「既生瑜，何生亮」表達什麼心情？', '遇到更強對手的感嘆', '對朋友的感謝', '對戰爭的厭倦', '對家鄉的思念', '小說中周瑜臨終的感嘆，並非正史紀錄。', 1],
  ];
  const builtin = RAW.map(([q, ok, a, b, c, why, level]) => ({ q, options: [ok, a, b, c], answer: 0, why, level }));
  const NAMES = ['簡單', '普通', '困難'];
  const levelOf = (q) => (q.level === undefined ? 1 : q.level); // 以前匯入的題目沒有難度，當作普通

  // 支援 CSV 與從 Excel 直接貼上（Tab 分隔）
  function rows(text) {
    text = text.replace(/^\uFEFF/, '');
    const sep = text.includes('\t') ? '\t' : ',', out = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch; }
      else if (ch === '"' && cell === '') quoted = true;
      else if (ch === sep) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); out.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    row.push(cell.trim()); out.push(row);
    return out.map((r, i) => ({ r, line: i + 1 })).filter((x) => x.r.some(Boolean));
  }
  // 題庫格式和《取經八十一難》《水滸英雄》相同：題號、題目、選項A～D、答案、解析、單元、題型、難易度、出處、狀態、圖片。看表頭認欄位，順序不拘
  const norm = (v) => String(v || '').normalize('NFKC').replace(/[\s()（）[\]【】：:._-]/g, '').toUpperCase();
  const COLS = { q: ['題目', '題幹', '問題'], A: ['選項A', 'A', '選項1'], B: ['選項B', 'B', '選項2'], C: ['選項C', 'C', '選項3'], D: ['選項D', 'D', '選項4'], answer: ['答案', '正確答案', '正解'], why: ['解析', '說明', '詳解'], level: ['難易度', '難度'], img: ['圖片', '附圖', '圖片網址'], status: ['狀態'] };
  const HARD = [['易', '簡單', '容易', '低', '基本', '1'], ['中', '普通', '中等', '適中', '進階', '2'], ['難', '困難', '高', '挑戰', '3']], OFF = ['範例', '待審', '停用', '暫停', 'REVIEW'];
  const answerOf = (v) => { const s = norm(v), i = s.length === 1 ? 'ABCD1234'.indexOf(s) : -1; return i < 0 ? -1 : i % 4; };
  const code = (s) => { let h = 5381, g = 52711; for (const c of s) { const n = c.codePointAt(0); h = Math.imul(h, 33) ^ n; g = Math.imul(g, 31) ^ n; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); }; // 題幹相同、選項不同的題目要分得開
  function table(sheets) {
    const list = [], errors = [], notes = [], ids = new Set(); let off = 0, found = false;
    for (const { name, rows, pics = {} } of sheets) {
      let col = null;
      for (const { line, r } of rows) {
        const at = (name ? `「${name}」` : '') + `第 ${line} 列`;
        if (!col) { const m = {}; r.forEach((v, i) => { for (const k in COLS) if (!(k in m) && COLS[k].includes(norm(v))) m[k] = i; }); if (['q', 'A', 'B', 'C', 'D', 'answer'].every((k) => k in m)) { col = m; found = true; } continue; }
        const get = (k) => (k in col ? (r[col[k]] || '').trim() : ''), q = get('q'), options = ['A', 'B', 'C', 'D'].map(get), pic = pics[line] || [], url = get('img'), answer = answerOf(get('answer')), no = (why) => errors.push(`${at}：${why}`);
        if (OFF.includes(norm(get('status')))) { off++; continue; } if (!q && !options.some(Boolean) && !get('answer')) { if (pic.length) no('只有圖片，沒有題目。圖要貼在題目的同一列'); continue; }
        if (!q || !options.every(Boolean)) { no('需要題目和 4 個選項'); continue; } if (new Set(options).size < 4) { no('選項有重複'); continue; }
        if (answer < 0) { no(`答案「${get('answer')}」看不懂，請填 A–D 或 1–4`); continue; }
        if (pic.length > 1 || (pic.length && url)) { no('每題只能放一張圖'); continue; } if (url && !/^https:\/\/\S+$/i.test(url)) { no('圖片請貼在儲存格，或填 https 開頭的網址'); continue; }
        if (!pic.length && !url && options.some((o) => TAG.test(o) && !bare(o))) { no('選項只有代號，請附上選項圖'); continue; }
        const id = code([q, ...options].join('\u0001')); if (ids.has(id)) { no('和前面的題目重複'); continue; } ids.add(id);
        const d = norm(get('level')); let level = HARD.findIndex((l) => l.includes(d)); if (level < 0) { level = 1; if (d) notes.push(`${at}：難易度「${get('level')}」看不懂，先當成「中」`); }
        list.push({ id, q, options, answer, why: get('why'), level, ...(url && { img: url }), ...(pic.length && { pic: pic[0], where: at }) });
      }
    }
    return { list, errors, notes, off, found };
  }
  // 從 Excel 複製貼上，或 CSV。沒有表頭時，照題庫範本的 14 欄；再不然照舊的順序（題目、A、B、C、D、答案、解析、難易度）
  const FULL = ['題號', '題目', '選項A', '選項B', '選項C', '選項D', '答案', '解析', '單元', '題型', '難易度', '出處', '狀態', '圖片'], SHORT = ['題目', '選項A', '選項B', '選項C', '選項D', '答案', '解析', '難易度'];
  function parse(text) {
    const l = rows(text), res = table([{ rows: l }]); if (res.found || !l.length) return res; const fit = (i) => l.filter(({ r }) => answerOf(r[i]) >= 0).length;
    return table([{ rows: [{ line: 0, r: fit(6) > fit(5) ? FULL : SHORT }, ...l] }]);
  }
  // 選項代號：解析寫了（Ａ）～（Ｄ），或選項本身就是代號時，照原本順序排，不然看解析會對不上
  const TAG = /^[（(][A-DＡ-Ｄ][）)]\s*/, bare = (o) => o.replace(TAG, ''), keep = (q) => /[（(][A-DＡ-Ｄ][）)]|(答案(是|為)?|選項)[\s：:]*[A-DＡ-Ｄ](?![A-Za-z])/.test(q.why || '') || q.options.some((o) => TAG.test(o));
  const key = (q) => q.id || q.q;
  // 選題：答錯的隔三題再考一次，其餘不重複，全部考完才重來。G 記錄這一場的 asked、seen、again
  const GAP = 4;
  // due：錯題本裡還沒學會的題目代碼，每隔一題抽一題出來複習
  function pick(G, pool, side = 0, rnd = Math.random, due = []) {
    G.asked = (G.asked || 0) + 1; G.again = (G.again || []).filter((r) => pool.some((q) => key(q) === r.q));
    const i = G.again.findIndex((r) => r.side === side && r.at <= G.asked); if (i >= 0) { const r = G.again.splice(i, 1)[0]; G.last = r.q; return { q: pool.find((q) => key(q) === r.q), again: true }; }
    const wait = (q) => G.again.some((r) => r.q === key(q)); let left = pool.filter((q) => !G.seen.includes(key(q)) && !wait(q));
    if (!left.length) { G.seen = []; left = pool.filter((q) => !wait(q) && key(q) !== G.last); } if (!left.length) left = pool;
    if (due.length && G.asked % 2 === 0) { const old = left.filter((q) => due.includes(key(q))); if (old.length) left = old; }
    const q = left[Math.floor(rnd() * left.length)]; G.seen.push(key(q)); G.last = key(q); return { q, again: false, old: due.includes(key(q)) };
  }
  const miss = (G, q, side = 0) => { G.again = [...(G.again || []).filter((r) => r.q !== key(q)), { q: key(q), side, at: (G.asked || 0) + GAP }]; };
  KC.questions = { builtin, parse, table, pick, miss, levelOf, key, keep, bare, NAMES };
})();
