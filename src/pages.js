// 選單裡的三本：錯題本、圖鑑、全班狀況（老師）。彈窗與小工具由 ui.js 傳進來。
(function () {
  const KC = globalThis.KC, X = KC.extras, Q = KC.questions, D = KC.data, VOL = '一二三四五';
  KC.pages = ({ modal, close, esc, ic, picture, pool, book, done, account, Snd }) => {
    const answer = (q) => `${Q.keep(q) ? `${'ABCD'[q.answer]}　` : ''}${Q.bare(q.options[q.answer])}`.trim();
    const body = (q) => `<p class="qw"><strong>${esc(q.q)}</strong></p>${picture(q)}<details><summary>看答案</summary><p>答案：<strong>${esc(answer(q))}</strong></p>${q.why ? `<p class="qw">${esc(q.why)}</p>` : ''}</details>`;
    const out = (s) => { s.querySelector('#px').onclick = close; };
    const tabs = (now, l) => `<div class="tabs">${l.map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div>`;
    const go = '<div class="row"><button class="go" id="px">回選單</button></div>';

    // ---------- 錯題本 ----------
    function wrong(tab = 'due') {
      const at = new Map(pool().map((q) => [Q.key(q), q])), all = book().map((e) => ({ e, q: at.get(e.q) })), have = all.filter((o) => o.q), due = have.filter((o) => !X.learned(o.e)), ok = have.filter((o) => X.learned(o.e)), l = tab === 'due' ? due : ok, gone = all.length - have.length;
      const s = modal(`<h2>${ic('wrong')}錯題本</h2>${have.length ? `<p>答錯的題目會在打仗時再出現，<strong>再答對兩次就算學會</strong>。</p>${tabs(tab, [['due', `還沒學會 ${due.length}`], ['ok', `${ic('learned')}學會了 ${ok.length}`]])}${l.length ? `<ol class="book">${l.map(({ e, q }) => `<li>${body(q)}<small>錯過 ${e.n} 次${X.learned(e) ? '' : `，再答對 ${X.LEARN - e.ok} 次就學會`}</small></li>`).join('')}</ol>` : `<p>${tab === 'due' ? '全部都學會了，太厲害了！' : '還沒有學會的題目，加油！'}</p>`}` : '<p>現在一題都沒有。打仗時答錯的題目，會自動記到這裡。</p>'}${gone ? `<p><small>另有 ${gone} 題已經不在現在的題庫裡。</small></p>` : ''}${go}`);
      s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => wrong(b.dataset.tab); }); out(s);
    }

    // ---------- 圖鑑 ----------
    function album(vol = 1, top = 0) {
      const all = KC.album.list(done()), l = all.filter((o) => o.vol === vol), n = (v) => all.filter((o) => o.vol === v && o.got).length;
      const s = modal(`<h2>${ic('album')}搞笑圖鑑</h2><p>收集到 <strong>${all.filter((o) => o.got).length}／${all.length}</strong> 位。打贏有他出場的關卡，就會收進來。</p>${tabs(String(vol), D.VOLS.map((_, i) => [String(i + 1), `<span>第${VOL[i]}卷<small>${n(i + 1)}／${all.filter((o) => o.vol === i + 1).length}</small></span>`]))}<div class="faceset">${l.map((o) => (o.got ? `<button data-k="${o.k}"><img src="${D.face(o.k)}" alt="" loading="lazy"><span>${D.CLASSES[o.k].name}<small>${D.CLASSES[o.k].title}</small></span></button>` : `<button disabled><img class="dark" src="${D.face(o.k)}" alt="" loading="lazy"><span>？？？<small>${o.stages[0].name}</small></span></button>`)).join('')}</div>${go}`);
      s.scrollTop = top; s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => album(+b.dataset.tab); }); s.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => one(b.dataset.k, vol, s.scrollTop); }); out(s);
    }
    function one(k, vol, top) {
      const c = D.CLASSES[k], [fun, real] = KC.album.ABOUT[k], say = Object.values(c.say).flat().filter((t) => !t.includes('{')), t = c.trait, o = KC.album.list(done()).find((x) => x.k === k);
      const s = modal(`<div class="hero"><img src="${D.face(k)}" alt=""><div><h2>${c.name}</h2><p class="nick">「${c.title}」</p><p>${fun}</p></div></div><div class="real"><h3>書裡怎麼寫</h3><p>${real}</p></div><p><strong>絕招・${c.skill.name}</strong><br>${c.skill.text}</p>${t ? `<p><strong>被動・${t.name}</strong><br>${D.PASSIVE[t.fx].text}</p>` : ''}<p><strong>口頭禪</strong><br>${say.slice(0, 3).map((x) => `「${esc(x)}」`).join('')}</p><p><small>出場：${o.stages.map((x) => x.name).join('、')}</small></p><div class="row"><button class="go" id="pb">回圖鑑</button></div>`);
      s.querySelector('#pb').onclick = () => album(vol, top); Snd.fx('good');
    }

    // ---------- 全班狀況（老師） ----------
    const taught = () => { const b = account.school.bank; return b ? (b.only ? b.list : [...b.list, ...Q.builtin]) : Q.builtin; }; // 學生現在用的題庫
    async function klass(cls = '', tab = 'wrong') {
      const head = `<h2>${ic('class')}全班狀況</h2>`; let s = modal(`${head}<p role="status">讀取中⋯⋯</p>${go}`), r; out(s); const mark = s.firstElementChild;
      try { r = await account.klass.get(cls, taught().map(Q.key)); } catch (e) { if (mark.isConnected) s.querySelector('[role=status]').textContent = `讀不到：${e.message}`; return; }
      if (mark.isConnected) show(r, cls, tab, head);
    }
    function show(r, cls, tab, head) {
      const at = new Map(taught().map((q) => [Q.key(q), q])), N = r.students.length, hard = r.wrong.filter((e) => at.has(e.q)), avg = N ? (r.students.reduce((n, s) => n + s.done, 0) / N).toFixed(1) : 0;
      const when = (t) => { const d = Math.floor((Date.now() - t) / 86400000); return d < 1 ? '一天內' : `${d} 天前`; };
      const wrongs = hard.length ? `<ol class="book">${hard.map((e) => `<li>${body(at.get(e.q))}<small><b>${e.open} 人還沒學會</b>，${e.people} 人答錯過，共錯 ${e.times} 次</small></li>`).join('')}</ol>` : '<p>現在這份題庫還沒有答錯的紀錄。</p>';
      const people = `<div class="wide"><table><thead><tr><th>姓名</th><th>過關</th><th>星星</th><th>待複習</th><th>最近玩</th></tr></thead><tbody>${r.students.slice().sort((a, b) => a.cls.localeCompare(b.cls, 'zh-TW') || a.done - b.done || a.stars - b.stars).map((x) => `<tr><td>${esc(x.name)}${cls ? '' : `<small>${esc(x.cls)}</small>`}</td><td>${x.done}</td><td>${x.stars}</td><td>${x.open}</td><td>${when(x.at)}</td></tr>`).join('')}</tbody></table></div>`;
      const s = modal(`${head}${r.classes.length > 1 ? `<label class="pickc">班級 <select id="pc"><option value="">全部</option>${r.classes.map((c) => `<option ${c === cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}${N ? `<p>${N} 位學生玩過，平均打贏 <strong>${avg}</strong> 關（共 ${D.STAGES.length} 關）。</p>${tabs(tab, [['wrong', '最常錯的題目'], ['people', '每個人的進度']])}${tab === 'wrong' ? wrongs : people}` : '<p>還沒有學生的紀錄。學生登入後打一場，就會出現在這裡。</p>'}<p><small>只記錄姓名、班級、過關數、星數、答錯的題目和最近遊玩時間，只有老師看得到。學生 180 天沒玩，紀錄就會自動刪除。</small></p><div class="row"><button class="go" id="px">回選單</button>${N ? '<button id="pd">清空紀錄</button>' : ''}</div>`); out(s);
      s.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => show(r, cls, b.dataset.tab, head); }); if (s.querySelector('#pc')) s.querySelector('#pc').onchange = (e) => klass(e.target.value, tab);
      if (N) { let sure = false; s.querySelector('#pd').onclick = async (e) => { const b = e.currentTarget; if (!sure) { sure = true; b.textContent = '清空所有班級，再按一次'; return; } b.disabled = true; try { await account.klass.clear(); klass('', tab); } catch (err) { b.disabled = false; sure = false; b.textContent = `沒有成功：${err.message}`; } }; }
    }
    return { wrong, album, klass };
  };
})();
