// 選單裡的三本：錯題本、圖鑑、全班狀況（老師）。彈窗與小工具由 ui.js 傳進來。
(function () {
  const KC = globalThis.KC, X = KC.extras, Q = KC.questions, D = KC.data, VOL = '一二三四五';
  KC.pages = ({ modal, close, esc, ic, picture, pool, book, done, account, Snd, deck }) => {
    const answer = (q) => `${Q.keep(q) ? `${'ABCD'[q.answer]}　` : ''}${Q.bare(q.options[q.answer])}`.trim();
    const body = (q) => `<p class="qw"><strong>${esc(q.q)}</strong></p>${picture(q)}<details><summary>看答案</summary><p>答案：<strong>${esc(answer(q))}</strong></p>${q.why ? `<p class="qw">${esc(q.why)}</p>` : ''}</details>`;
    const out = (s) => { s.querySelector('#px').onclick = close; };
    const tabs = (now, l) => `<div class="tabs">${l.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div>`;
    const go = '<div class="row"><button class="go" id="px">回選單</button></div>';

    // ---------- 錯題本 ----------
    function wrong(tab = 'due') {
      const at = new Map(pool().map((q) => [Q.key(q), q])),
        all = book().map((e) => ({ e, q: at.get(e.q) })),
        have = all.filter((o) => o.q),
        due = have.filter((o) => !X.learned(o.e)),
        ok = have.filter((o) => X.learned(o.e)),
        l = tab === 'due' ? due : ok,
        gone = all.length - have.length;
      const s = modal(`<h2>${ic('wrong')}錯題本</h2>${have.length
        ? `<p>答錯的題目會在打仗時再出現，<strong>再答對兩次就算學會</strong>。</p>${tabs(tab, [['due', `還沒學會 ${due.length}`], ['ok', `${ic('learned')}學會了 ${ok.length}`]])}${l.length
          ? `<ol class="book">${l.map(({ e, q }) => `<li>${body(q)}<small>錯過 ${e.n} 次${X.learned(e) ? '' : `，再答對 ${X.LEARN - e.ok} 次就學會`}</small></li>`).join('')}</ol>`
          : `<p>${tab === 'due' ? '全部都學會了，太厲害了！' : '還沒有學會的題目，加油！'}</p>`}`
        : '<p>現在一題都沒有。打仗時答錯的題目，會自動記到這裡。</p>'}${gone ? `<p><small>另有 ${gone} 題已經不在現在的題庫裡。</small></p>` : ''}${go}`);
      s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => wrong(b.dataset.tab); }); out(s);
    }

    // ---------- 圖鑑 ----------
    function album(vol = 1, top = 0) {
      const all = KC.album.list(done()), l = all.filter((o) => o.vol === vol), n = (v) => all.filter((o) => o.vol === v && o.got).length;
      const s = modal(`<h2>${ic('album')}搞笑圖鑑</h2><p>收集到 <strong>${all.filter((o) => o.got).length}／${all.length}</strong> 位。打贏有他出場的關卡，就會收進來。</p>${tabs(String(vol), D.VOLS.map((_, i) => [String(i + 1), `<span>第${VOL[i]}卷<small>${n(i + 1)}／${all.filter((o) => o.vol === i + 1).length}</small></span>`]))}<div class="faceset">${l.map((o) => (o.got
        ? `<button data-k="${o.k}"><img src="${D.face(o.k)}" alt="" loading="lazy"><span>${D.CLASSES[o.k].name}<small>${D.CLASSES[o.k].title}</small></span></button>`
        : `<button disabled><img class="dark" src="${D.face(o.k)}" alt="" loading="lazy"><span>？？？<small>${o.stages[0].name}</small></span></button>`)).join('')}</div>${go}`);
      s.scrollTop = top;
      s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => album(+b.dataset.tab); });
      s.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => one(b.dataset.k, vol, s.scrollTop); });
      out(s);
    }
    function one(k, vol, top) {
      const c = D.CLASSES[k], [fun, real] = KC.album.ABOUT[k], say = Object.values(c.say).flat().filter((t) => !t.includes('{')), t = c.trait, o = KC.album.list(done()).find((x) => x.k === k);
      const s = modal(`<div class="hero"><img src="${D.face(k)}" alt=""><div><h2>${c.name}</h2><p class="nick">「${c.title}」</p><p>${fun}</p></div></div><div class="real"><h3>書裡怎麼寫</h3><p>${real}</p></div><p><strong>絕招・${c.skill.name}</strong><br>${c.skill.text}</p>${t ? `<p><strong>被動・${t.name}</strong><br>${D.PASSIVE[t.fx].text}</p>` : ''}<p><strong>口頭禪</strong><br>${say.slice(0, 3).map((x) => `「${esc(x)}」`).join('')}</p><p><small>出場：${o.stages.map((x) => x.name).join('、')}</small></p><div class="row"><button class="go" id="pb">回圖鑑</button></div>`);
      s.querySelector('#pb').onclick = () => album(vol, top); Snd.fx('good');
    }

    // ---------- 錦囊卡 ----------
    const C = KC.cards, art = (k) => `<img src="assets/ui/${k ? 'card-' + k : 'cardback'}.webp" alt="">`;
    function cards(top = 0) {
      const c = deck.get(), n = deck.left(), have = C.owned(c), full = C.full(c), more = C.PITY - C.dry(c);
      const s = modal(`<h2>${ic('pouch')}錦囊卡</h2><p>打贏新的一關、拿到一顆新的星星、學會一題錯過的題目，<strong>各能抽一次</strong>。抽到的卡開打前可以帶一張上場。</p>
        <div class="purse"><span>${ic('ticket')}還能抽 <b>${n}</b> 次</span><span>${ic('shard')}碎片 <b>${C.shards(c)}</b> 片</span><span>${have.size}／${C.IDS.length} 種</span></div>
        ${full
          ? '<p><strong>全部收集到了！孔明想跟你要一張簽名。</strong></p>'
          : `<div class="row"><button class="go" id="d1" ${n ? '' : 'disabled'}>${ic('ticket')}<span>抽一次</span></button>${n > 1 ? `<button id="d9">${ic('ticket')}<span>連抽 ${Math.min(10, n)} 次</span></button>` : ''}</div><p><small>機率：${C.NAMES.map((t, i) => `${t} ${Math.round(C.ODDS[i] * 100)}%`).join('、')}。${more === 1 ? '下一次一定是稀有卡！' : `再抽 ${more} 次以內，一定有一張稀有卡。`}重複的卡變成 1 片碎片，${C.SWAP} 片可以換任何一張還沒有的卡。</small></p>`}
        <div class="deck">${C.IDS.map((k) => `<button data-k="${k}" class="r${C.LIST[k].rar}${have.has(k) ? '' : ' none'}">${art(have.has(k) && k)}<span>${C.LIST[k].name}</span><small>${C.NAMES[C.LIST[k].rar]}</small></button>`).join('')}</div>
        <div class="row"><button id="px" ${full || !n ? 'class="go"' : ''}>回選單</button></div>`);
      s.scrollTop = top;
      out(s);
      s.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => oneCard(b.dataset.k, s.scrollTop); });
      if (s.querySelector('#d1')) s.querySelector('#d1').onclick = () => pull(1);
      if (s.querySelector('#d9')) s.querySelector('#d9').onclick = () => pull(Math.min(10, deck.left()));
    }
    function pull(n) { // 先存檔再播動畫，中途關掉也不會少
      const l = []; let c = deck.get(); for (let i = 0; i < n && deck.left(c) > 0 && !C.full(c); i++) { const r = C.draw(c); c = r.cards; l.push(r); } if (!l.length) return cards(); deck.set(c);
      const left = deck.left(c), big = Math.max(...l.map((r) => C.LIST[r.id].rar)), again = left && !C.full(c);
      const s = modal(`<h2>${'打開錦囊⋯⋯'}</h2><div class="drawn${l.length === 1 ? ' solo' : ''}">${l.map((r, i) => {
        const o = C.LIST[r.id];
        return `<div class="r${o.rar}" style="--i:${i}"><div class="flip"><img class="bk" src="assets/ui/cardback.webp" alt="">${art(r.id)}</div><strong>${o.name}</strong><small>${C.NAMES[o.rar]}・${r.isNew ? '<b>新的！</b>' : '重複，變成碎片'}</small>${l.length === 1 ? `<p>${o.text}</p><p class="nick">${o.joke}</p>` : ''}</div>`;
      }).join('')}</div><div class="row">${again ? `<button class="go" id="d1">${ic('ticket')}<span>再抽一次（剩 ${left} 次）</span></button>` : ''}<button id="pb" ${again ? '' : 'class="go"'}>看我的卡</button></div>`);
      Snd.fx('whoosh'); setTimeout(() => Snd.fx(big === 2 ? 'skill' : 'good'), 450); s.querySelector('#pb').onclick = () => cards(); if (again) s.querySelector('#d1').onclick = () => pull(1);
    }
    function oneCard(k, top) {
      const c = deck.get(), o = C.LIST[k], got = C.owned(c).has(k), can = !got && C.shards(c) >= C.SWAP, st = D.STAGES.filter((x) => !C.fits(k, x));
      const s = modal(`<div class="hero">${art(got && k)}<div><h2>${o.name}</h2><p class="nick">${C.NAMES[o.rar]}${got ? '' : '・還沒有'}</p><p>${o.text}</p>${got ? `<p>${o.joke}</p>` : ''}</div></div>${got && o.novel ? `<div class="real"><h3>書裡怎麼寫</h3><p>${o.novel}</p></div>` : ''}${st.length ? `<p><small>這些關卡不能帶：${st.map((x) => x.name).join('、')}</small></p>` : ''}<div class="row">${got
        ? ''
        : `<button id="sw" class="${can ? 'go' : ''}" ${can ? '' : 'disabled'}>${ic('shard')}<span>${can ? `用 ${C.SWAP} 片碎片換` : `還差 ${C.SWAP - C.shards(c)} 片碎片`}</span></button>`}<button id="pb" ${can ? '' : 'class="go"'}>回錦囊卡</button></div>`);
      s.querySelector('#pb').onclick = () => cards(top); if (can) s.querySelector('#sw').onclick = () => { deck.set(C.swap(deck.get(), k)); Snd.fx('skill'); oneCard(k, top); };
    }

    // ---------- 全班狀況（老師） ----------
    const taught = () => { const b = account.school.bank; return b ? (b.only ? b.list : [...b.list, ...Q.builtin]) : Q.builtin; }; // 學生現在用的題庫
    async function klass(cls = '', tab = 'wrong') {
      const head = `<h2>${ic('class')}全班狀況</h2>`; let s = modal(`${head}<p role="status">讀取中⋯⋯</p>${go}`), r; out(s); const mark = s.firstElementChild;
      try { r = await account.klass.get(cls, taught().map(Q.key)); } catch (e) { if (mark.isConnected) s.querySelector('[role=status]').textContent = `讀不到：${e.message}`; return; }
      if (mark.isConnected) show(r, cls, tab, head);
    }
    function dismissal(el, cls) {
      if (!el) return;
      const status = el.querySelector('[role=status]'), names = el.querySelector('p'), action = el.querySelector('button');
      let round = null, timer, serial = 0;
      async function refresh(op = 'status') {
        if (!el.isConnected) return;
        clearTimeout(timer);
        const request = ++serial;
        if (op !== 'status') action.disabled = true;
        try {
          const r = await account.klass.bell(op, cls, round);
          if (!el.isConnected || request !== serial) return;
          round = r.id;
          el.dataset.ready = round && r.total && !r.pending.length ? 'yes' : 'no';
          status.textContent = round ? `已安全存檔 ${r.saved}／${r.total} 人` : `近 5 分鐘連線 ${r.total} 人`;
          names.textContent = round ? (r.pending.length ? '待確認　' + r.pending.join('、') : '名單中的學生都已存好。請核對出席人數，再請學生關閉平板。') : '只通知這一班。學生會暫停遊戲，5 分鐘後自動解除。';
          action.textContent = round ? '結束通知' : '準備下課';
          action.disabled = !round && !r.total;
        } catch (e) {
          if (request !== serial) return;
          el.dataset.ready = 'no';
          status.textContent = '尚未確認，正在重新連線';
          names.textContent = e.message;
          action.disabled = true;
        } finally {
          if (request === serial && el.isConnected) timer = setTimeout(() => refresh(), round ? 2500 : 20000);
        }
      }
      action.onclick = () => refresh(round ? 'stop' : 'start');
      refresh();
    }
    function show(r, cls, tab, head) {
      const at = new Map(taught().map((q) => [Q.key(q), q])),
        N = r.students.length,
        hard = r.wrong.filter((e) => at.has(e.q)),
        avg = N ? (r.students.reduce((n, s) => n + s.done, 0) / N).toFixed(1) : 0;
      const when = (t) => { const d = Math.floor((Date.now() - t) / 86400000); return d < 1 ? '一天內' : `${d} 天前`; };
      const wrongs = hard.length
        ? `<ol class="book">${hard.map((e) => `<li>${body(at.get(e.q))}<small><b>${e.open} 人還沒學會</b>，${e.people} 人答錯過，共錯 ${e.times} 次</small></li>`).join('')}</ol>`
        : '<p>現在這份題庫還沒有答錯的紀錄。</p>';
      // 答對率：最低的排前面；答的次數太少看不準，排到後面
      const few = (e) => e.asked < 5, rates = (r.rate || []).filter((e) => at.has(e.q)).sort((a, b) => few(a) - few(b)), pct = (e) => Math.round((100 * e.right) / e.asked);
      const rate = rates.length
        ? `<p><small>從 2026 年 12 月底更新後開始計算，同一題重複作答都算。答不到 5 次的排在最後。</small></p><ol class="book">${rates.map((e) => `<li>${body(at.get(e.q))}<small class="rate"><b>答對率 ${pct(e)}%</b><i><em style="width:${pct(e)}%"></em></i>${e.people} 人答過，${e.asked} 次答對 ${e.right} 次${few(e) ? '（次數還少）' : ''}</small></li>`).join('')}</ol>`
        : '<p>還沒有作答紀錄。學生更新遊戲後再玩，這裡就會出現。</p>';
      const people = `<div class="wide"><table><thead><tr><th>姓名</th><th>過關</th><th>星星</th><th>待複習</th><th>最近玩</th></tr></thead><tbody>${r.students.slice().sort((a, b) => a.cls.localeCompare(b.cls, 'zh-TW') || a.done - b.done || a.stars - b.stars).map((x) => `<tr><td>${esc(x.name)}${cls ? '' : `<small>${esc(x.cls)}</small>`}</td><td>${x.done}</td><td>${x.stars}</td><td>${x.open}</td><td>${when(x.at)}</td></tr>`).join('')}</tbody></table></div>`;
      const target = cls || (r.classes.length === 1 ? r.classes[0] : '');
      const end = target
        ? `<section class="dismiss"><div><b>${esc(target)} · 下課安全存檔</b><strong role="status">正在確認人數⋯⋯</strong></div><button disabled>準備下課</button><p></p></section>`
        : r.classes.length ? '<p>先選班級，就能使用下課安全存檔。</p>' : '';
      const s = modal(`${head}${r.classes.length > 1
        ? `<label class="pickc">班級 <select id="pc"><option value="">全部</option>${r.classes.map((c) => `<option ${c === cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`
        : ''}${end}${N
        ? `<p>${N} 位學生玩過，平均打贏 <strong>${avg}</strong> 關（共 ${D.STAGES.length} 關）。</p>${tabs(tab, [['wrong', '最常錯的題目'], ['rate', '每題答對率'], ['people', '每個人的進度']])}${{ wrong: wrongs, rate, people }[tab]}`
        : '<p>目前還沒有遊玩統計。下課存檔人數依近期連線狀況另計。</p>'}<p><small>老師能查看姓名、班級、過關數、星數、錯題、每題作答與答對次數、最近遊玩時間。下課連線與確認狀態只短暫保留。學生 180 天沒玩，紀錄就會自動刪除。</small></p><div class="row"><button class="go" id="px">回選單</button>${N ? '<button id="pd">清空紀錄</button>' : ''}</div>`);
      out(s);
      dismissal(s.querySelector('.dismiss'), target);
      s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => show(r, cls, b.dataset.tab, head); });
      if (s.querySelector('#pc')) s.querySelector('#pc').onchange = (e) => klass(e.target.value, tab);
      if (N) {
        let sure = false;
        s.querySelector('#pd').onclick = async (e) => {
          const b = e.currentTarget;
          if (!sure) { sure = true; b.textContent = '清空所有班級，再按一次'; return; }
          b.disabled = true;
          try { await account.klass.clear(); klass('', tab); } catch (err) { b.disabled = false; sure = false; b.textContent = `沒有成功：${err.message}`; }
        };
      }
    }
    return { cards, wrong, album, klass };
  };
})();
