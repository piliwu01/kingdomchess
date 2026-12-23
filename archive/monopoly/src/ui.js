(function () {
  const KC = globalThis.KC;
  const { TILES, KINDS, KIND_IDS, FACTIONS, CARDS, DESTINIES, REGIONS } = KC.data;
  const E = KC.engine, B = KC.board, AI = KC.ai;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SAVE = 'kc-save-1', BANK = 'kc-bank-1', CLASS_MS = 35 * 60e3;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無法存檔時仍可遊玩 */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* 同上 */ } },
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const face = (p, i = 0) => `assets/${FACTIONS[p.faction].id}${i}.webp`;
  const pct = (x) => Math.round(x * 100) + '%';

  let G = null;      // { S, log, elapsed, wrong, seen, fast }
  let run = 0;       // 每次開局遞增，讓舊的非同步流程自動停止
  let busy = false, peek = false, targeting = null, lastTick = 0;
  let setup = store.get('kc-setup') || { mode: 'fun', seats: [{ who: 'me', name: '' }, { who: 'ai', name: '' }, { who: 'ai', name: '' }, { who: 'ai', name: '' }] };

  const cur = () => G.S.players[G.S.turn];
  const humans = () => G.S.players.filter((p) => p.human);
  const shared = () => humans().length > 1;
  // 誰的私密資訊可以顯示：單人一律是自己；同機多人只在輪到自己時
  const viewer = () => (shared() ? (cur().human && !G.S.over ? cur().id : -1) : humans()[0].id);
  const nameOf = (id) => G.S.players[id].name;
  const city = (id) => TILES[id].name;

  // ---------- 選單 ----------
  function menu() {
    run++; G = null; busy = false; closeModal();
    $('#game').hidden = true; $('#menu').hidden = false;
    const saved = store.get(SAVE), bank = store.get(BANK);
    $('#menu').innerHTML = `<div class="in"><div><h1>空城</h1><h2>每座城，都可能是空城計</h2></div>
      <div class="seg">${[['fun', '娛樂模式', '12 回合，情報點換情報'], ['class', '課堂模式', '8 回合、35 分鐘，答題換情報']].map(([k, a, b]) => `<button data-mode="${k}" aria-pressed="${setup.mode === k}"><strong>${a}</strong><small>${b}</small></button>`).join('')}</div>
      <div>${FACTIONS.map((f, i) => `<div class="seat" style="--c:${f.color}"><img src="assets/${f.id}0.webp" alt=""><div>${setup.seats[i].who === 'me' ? `<input data-name="${i}" maxlength="10" aria-label="${f.name}的名稱" placeholder="${f.name}${setup.mode === 'class' ? '組' : ''}" value="${esc(setup.seats[i].name)}">` : `<strong>${f.name}・${f.lead}</strong><br><small>${setup.seats[i].who === 'ai' ? f.trait : '不參戰'}</small>`}</div>
        <select data-who="${i}" aria-label="${f.name}由誰操作"><option value="me">玩家</option><option value="ai">電腦</option><option value="no">無</option></select></div>`).join('')}</div>
      <p id="warn" class="mute"></p>
      <div class="row"><button class="main" id="go">出征</button>${saved ? '<button id="resume">接續上一局</button>' : ''}<button id="how">怎麼玩</button><button id="bank">題庫${bank ? `（自訂 ${bank.list.length} 題）` : ''}</button></div></div>`;
    document.querySelectorAll('[data-who]').forEach((s) => { s.value = setup.seats[s.dataset.who].who; s.onchange = () => { setup.seats[s.dataset.who].who = s.value; menu(); }; });
    document.querySelectorAll('[data-name]').forEach((s) => { s.oninput = () => { setup.seats[s.dataset.name].name = s.value; }; });
    document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { setup.mode = b.dataset.mode; menu(); }; });
    const n = setup.seats.filter((s) => s.who !== 'no').length, h = setup.seats.filter((s) => s.who === 'me').length;
    $('#go').disabled = n < 2 || h < 1;
    $('#warn').textContent = n < 2 ? '至少要有兩方參戰。' : h < 1 ? '至少要有一位玩家。' : h > 1 ? `${h} 位玩家共用這台裝置，輪到誰，畫面會提示交接。` : '你獨自對戰電腦。電腦看不到你的守軍。';
    $('#go').onclick = () => {
      store.set('kc-setup', setup);
      const seats = setup.seats.map((s, i) => ({ faction: i, human: s.who === 'me', name: s.who === 'me' ? s.name.trim() || FACTIONS[i].name + (setup.mode === 'class' ? '組' : '') : FACTIONS[i].lead, who: s.who })).filter((s) => s.who !== 'no');
      start({ S: E.create({ seats, mode: setup.mode, seed: (Math.random() * 2 ** 31) | 0 }), log: [], elapsed: 0, wrong: [], seen: [], fast: false });
    };
    if (saved) $('#resume').onclick = () => start(saved);
    $('#how').onclick = () => rules(); $('#bank').onclick = bankDialog;
  }

  function start(g) {
    run++; G = g; busy = false; peek = false; targeting = null; lastTick = Date.now();
    $('#menu').hidden = true; $('#game').hidden = false;
    B.resize(); refresh(); next(true);
  }
  const save = () => store.set(SAVE, G);

  // ---------- 彈窗 ----------
  let lastFocus = null;
  function modal(html, cls = '') {
    if ($('#modal').hidden) lastFocus = document.activeElement;
    $('#sheet').className = cls; $('#sheet').innerHTML = html; $('#modal').hidden = false; $('#sheet').scrollTop = 0;
    ($('#sheet button.main') || $('#sheet')).focus({ preventScroll: true });
    return $('#sheet');
  }
  function closeModal() { $('#modal').hidden = true; $('#sheet').innerHTML = ''; if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }
  // 等玩家按按鈕；auto 毫秒後自動關閉
  function ask(html, cls, auto) {
    const token = run;
    return new Promise((ok) => {
      const s = modal(html, cls); let t = 0;
      const done = (v) => { clearTimeout(t); if (token === run) { closeModal(); ok(v); } };
      s.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => done(b.dataset.v); });
      if (auto) t = setTimeout(() => done('auto'), auto);
    });
  }
  document.addEventListener('keydown', (e) => {
    if ($('#modal').hidden || e.key !== 'Tab') return;
    const f = [...$('#sheet').querySelectorAll('button:not(:disabled),input,select,textarea')]; if (!f.length) return;
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === a || document.activeElement === $('#sheet'))) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  let toastTimer = 0;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 2200); }

  function rules() {
    return ask(`<h2>怎麼玩</h2><p>踩到別人的城，要決定<strong>乖乖納貢</strong>，還是<strong>賭他在騙你</strong>。</p>
      <ul><li><strong>行軍</strong>：擲一顆明骰、一顆暗骰。可只走明骰，也可兩顆相加。</li>
      <li><strong>布防</strong>：每座城選「真正的守軍」和「對外宣稱」。宣稱越強，過路費越高，兩者不必相同。</li>
      <li><strong>強攻</strong>：武力＋骰子，要大於守力＋骰子。輸了賠兩倍過路費、${E.DEFEAT} 糧，士氣 −2。輸太多，武將會被俘。</li>
      <li><strong>伏兵</strong>：沒識破就強攻，攻勢 −${E.TRAP}。</li><li><strong>空城</strong>：一攻就破。但對方敢打嗎？</li>
      <li><strong>用計</strong>：花 ${E.PLOY_COST} 點情報勸降，靠智謀，對方士氣越低越容易成功。</li>
      <li><strong>偵查</strong>：娛樂模式花 1 點情報；課堂模式要答題，答錯得到的情報只有五成可信。</li>
      <li><strong>蛛絲馬跡</strong>：每座城的公開跡象，約四成準確。</li><li><strong>說謊被攻破</strong>：守方士氣多扣 1，而且人人都會記得。</li>
      <li><strong>附庸</strong>：糧草或士氣耗盡不會出局，但秋收上繳三成、總分打七折。攻下宗主的城就能脫離。</li></ul>
      <div class="scroll"><table><tr><th>守軍</th><th>守力</th><th>部署費</th><th>每圈軍餉</th><th>宣稱時過路費</th></tr>${KIND_IDS.map((k) => `<tr><td>${KINDS[k].name}</td><td>${KINDS[k].def}</td><td>${KINDS[k].cost}</td><td>${KINDS[k].upkeep}</td><td>×${KINDS[k].mult}</td></tr>`).join('')}</table></div>
      <p>終局總分：城池 60、完整區域 100、糧草每 5 點 1 分、士氣每點 15、完成隱藏天命 120。</p>
      ${'<p class="mute">多人共用螢幕時，布防和看軍機的時候，請其他人先轉頭。</p>'}<div><button class="main" data-v="ok">知道了</button></div>`);
  }

  function bankDialog() {
    const bank = store.get(BANK) || { list: [], only: false };
    const s = modal(`<h2>題庫</h2><p>內建 ${KC.questions.builtin.length} 題三國典故與成語，自訂 ${bank.list.length} 題。</p>
      <p>從 Excel 直接貼上，或選 CSV 檔。欄位順序：題目、選項 A、B、C、D、答案（1–4 或 A–D）、解析（可省略）。</p>
      <input type="file" id="bf" accept=".csv,.txt,.tsv" aria-label="選擇題庫檔"><textarea id="bt" rows="7" aria-label="題庫內容" placeholder="題目,A,B,C,D,答案,解析"></textarea>
      <label class="row"><input type="checkbox" id="bo" style="width:22px;min-height:22px" ${bank.only ? 'checked' : ''}> 只用自訂題目</label><p id="bm" role="status"></p>
      <div class="row"><button class="main" id="bs">儲存</button>${bank.list.length ? '<button id="bc">清除自訂題目</button>' : ''}<button id="bx">關閉</button></div>`);
    s.querySelector('#bf').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; const buf = await f.arrayBuffer(); let t;
      try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('big5').decode(buf); }
      s.querySelector('#bt').value = t;
    };
    s.querySelector('#bs').onclick = () => {
      const text = s.querySelector('#bt').value, r = text.trim() ? KC.questions.parse(text) : { list: bank.list, errors: [] };
      if (r.errors.length) { s.querySelector('#bm').textContent = '尚未儲存。' + r.errors.slice(0, 4).join('；') + (r.errors.length > 4 ? `；另有 ${r.errors.length - 4} 列有誤` : ''); return; }
      if (!r.list.length) { s.querySelector('#bm').textContent = '請先貼上題目或選擇檔案。'; return; }
      store.set(BANK, { list: r.list, only: s.querySelector('#bo').checked }); menu();
    };
    if (s.querySelector('#bc')) s.querySelector('#bc').onclick = () => { store.del(BANK); menu(); };
    s.querySelector('#bx').onclick = closeModal;
  }
  function drawQuestion() {
    const bank = store.get(BANK), pool = bank && bank.list.length ? (bank.only ? bank.list : [...bank.list, ...KC.questions.builtin]) : KC.questions.builtin;
    let left = pool.filter((x) => !G.seen.includes(x.q)); if (!left.length) { G.seen = []; left = pool; }
    const q = left[Math.floor(Math.random() * left.length)]; G.seen.push(q.q); return q;
  }
  async function quiz() {
    const q = drawQuestion(), order = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const head = `<h2>答題換情報</h2><p style="font-size:20px">${esc(q.q)}</p>`;
    const v = +(await ask(head + `<div class="opts">${order.map((o, i) => `<button data-v="${o}">${'ABCD'[i]}　${esc(q.options[o])}</button>`).join('')}</div>`));
    const ok = v === q.answer; if (!ok) G.wrong.push({ who: cur().name, q: q.q, a: q.options[q.answer], why: q.why });
    await ask(head + `<div class="opts">${order.map((o, i) => `<button disabled class="${o === q.answer ? 'ok' : o === v ? 'no' : ''}">${'ABCD'[i]}　${esc(q.options[o])}</button>`).join('')}</div><h3>${ok ? '答對了，斥候帶回準確情報。' : '答錯了，這份情報只有五成可信。'}</h3><p>${esc(q.why)}</p><div><button class="main" data-v="1">看情報</button></div>`);
    return ok;
  }

  // ---------- 事件 ----------
  function describe(e) {
    const who = e.p !== undefined ? nameOf(e.p) : '', at = e.city !== undefined ? city(e.city) : '';
    switch (e.t) {
      case 'roll': return `${who} 擲出明骰 ${e.open}`;
      case 'move': return `${who} 前進 ${e.steps} 格，到達${city((e.from + e.steps) % 24)}`;
      case 'harvest': return `${who} 完成一次秋收`;
      case 'buy': return `${who} 占領${at}`;
      case 'claim': return `${who}：「${at}有${e.claim === 'empty' ? '⋯⋯沒人，請進' : KINDS[e.claim].name + '鎮守'}！」`;
      case 'pay': return `${who} 在${at}向 ${nameOf(e.owner)} 納貢 ${e.amount} 糧`;
      case 'scout': return `${who} 派斥候打探${at}`;
      case 'battle': return `${who} 強攻${at}，${e.win ? '攻破' : '敗退'}。守軍是${KINDS[e.kind].name}${e.lie ? `，並非宣稱的${KINDS[e.claim].name}` : ''}`;
      case 'ploy': return `${who} 對${at}用計，${e.win ? '守軍歸降' : '被識破'}`;
      case 'rumor': return `流言四起：聽說${at}其實是${KINDS[e.kind].name}`;
      case 'quiet': return '市井平靜，沒有流言';
      case 'drew': return `${who} 得到一張錦囊`;
      case 'handFull': return `${who} 錦囊已滿，改得 100 糧`;
      case 'beacon': return `${who} 登上烽火台，情報 +2`;
      case 'recruit': return `${who} 招兵買馬，士氣 +1`;
      case 'feast': return `${who} 犒賞三軍，士氣 +2`;
      case 'freed': return `${who} 救回${e.names.join('、')}`;
      case 'ransom': return `${who} 贖回${e.name}`;
      case 'escaped': return `${e.name}脫困，回到 ${who} 麾下`;
      case 'arrows': return `${who} 使出草船借箭，下次強攻攻勢 +3`;
      case 'discord': return `${who} 離間 ${nameOf(e.target)}，對方士氣 −2`;
      case 'insight': return `${who} 夜觀天象，看穿了一座城`;
      case 'fire': return `${who} 火燒${at}，守軍只剩老弱`;
      case 'fireFail': return `${who} 放火卻遇風向逆轉，自損 100 糧`;
      case 'vassal': return `${who} ${e.why}，成為 ${nameOf(e.lord)} 的附庸${e.lost !== null ? `，並割讓${city(e.lost)}` : ''}`;
      case 'round': return `第 ${e.round} 回合開始`;
      default: return null;
    }
  }
  async function showBattle(e, auto) {
    const g = FACTIONS[G.S.players[e.p].faction], gi = g.generals.findIndex((x) => x.name === e.gen);
    const scene = e.kind === 'empty' ? 3 : e.trapped ? 2 : e.win ? 0 : 1;
    const title = e.kind === 'empty' ? '竟是空城！' : e.trapped && !e.win ? '中了埋伏！' : e.win ? `攻破${city(e.city)}！` : `${city(e.city)}守住了！`;
    const notes = [];
    if (e.lie) notes.push(e.win ? `宣稱${KINDS[e.claim].name}，實為${KINDS[e.kind].name}。謊言被拆穿，${nameOf(e.owner)} 士氣 −2。` : `宣稱${KINDS[e.claim].name}，實為${KINDS[e.kind].name}。`);
    if (e.win) notes.push(`${nameOf(e.p)} 奪城，得 ${E.LOOT} 糧，士氣 +1。`); else notes.push(`${nameOf(e.p)} 賠 ${e.toll} 糧，另損 ${E.DEFEAT} 糧，士氣 −2。`);
    if (e.captured) notes.push(`${e.gen}被俘。`); if (e.freed) notes.push(`${nameOf(e.p)} 倒戈成功，不再是附庸。`);
    await ask(`<img class="scene" src="assets/scenes${scene}.webp" alt=""><h2>${title}</h2>
      ${e.kind === 'empty' ? '' : `<div class="clash"><div>${esc(nameOf(e.p))}・${e.gen}<b>${e.atk}</b><small>武力 ${g.generals[gi].might}＋骰 ${e.atkDie}${e.trapped ? `−埋伏 ${E.TRAP}` : ''}${e.atk - g.generals[gi].might - e.atkDie + (e.trapped ? E.TRAP : 0) > 0 ? '＋借箭 3' : ''}</small></div><strong>對</strong><div>${esc(nameOf(e.owner))}・${KINDS[e.kind].name}<b>${e.def}</b><small>守力 ${KINDS[e.kind].def}＋骰 ${e.defDie}</small></div></div>`}
      <p>${notes.map(esc).join('<br>')}</p><div><button class="main" data-v="1">繼續</button></div>`, '', auto);
  }
  async function play(events, token) {
    const mine = (id) => G.S.players[id] && G.S.players[id].human;
    for (const e of events) {
      if (token !== run) return;
      if (e.to !== undefined) { if (e.to === viewer()) await secretEvent(e); continue; }
      const text = describe(e);
      if (text) { G.log.unshift(text); G.log.length = Math.min(G.log.length, 80); renderLog(); }
      const quick = G.fast ? 1500 : 3200;
      if (e.t === 'move') { if (!G.fast) await B.move(e.p, e.from, e.steps); }
      else if (e.t === 'battle') await showBattle(e, mine(e.p) || mine(e.owner) ? 0 : quick);
      else if (e.t === 'ploy') await ask(`<h2>${e.win ? '計謀得逞！' : '計謀被識破！'}</h2><p>${esc(text)}。${e.win ? '' : `賠 ${e.toll} 糧，士氣 −1。`}${e.freed ? '並脫離附庸。' : ''}</p><div><button class="main" data-v="1">繼續</button></div>`, '', mine(e.p) || mine(e.owner) ? 0 : quick);
      else if (e.t === 'vassal') await ask(`<h2>${esc(nameOf(e.p))} 淪為附庸</h2><p>${esc(text)}。</p><p>秋收上繳三成，總分打七折。攻下宗主的城就能脫離。</p><div><button class="main" data-v="1">繼續</button></div>`, '', mine(e.p) || mine(e.lord) ? 0 : quick);
      else if (text && !['roll', 'round', 'scout', 'drew'].includes(e.t)) toast(text);
    }
  }
  async function secretEvent(e) {
    const btn = '<div><button class="main" data-v="1">收下</button></div>';
    if (e.t === 'harvestDetail') toast(`秋收 ${e.income} 糧，軍餉 ${e.upkeep}${e.tax ? `，上繳 ${e.tax}` : ''}，情報 +1`);
    if (e.t === 'drewDetail') await ask(`<h2>錦囊：${CARDS[e.card].name}</h2><p>${CARDS[e.card].text}</p><p class="mute">下次輪到你、擲骰之前可以使用。</p>${btn}`);
    if (e.t === 'report' || e.t === 'insightDetail') {
      const conf = e.conf === undefined ? 1 : e.conf;
      await ask(`<h2>密報：${city(e.city)}</h2><div class="row"><img src="assets/cards${KIND_IDS.indexOf(e.kind)}.webp" alt="" style="width:150px;border-radius:6px"><div><h3>守軍${conf === 1 ? '確定是' : '可能是'}${KINDS[e.kind].name}</h3><p>可信度 ${pct(conf)}</p></div></div>${btn}`);
    }
  }

  // ---------- 流程 ----------
  async function act(a) {
    if (busy) return; busy = true; targeting = null; B.setTargets(null);
    const token = run; let ev;
    try { ev = E.act(G.S, a); } catch (err) { busy = false; toast(err.message); render(); return; }
    if (a.type === 'end') peek = !shared(); // 換手前先收起軍機
    save();
    $('#action').inert = true; $('#secret').inert = true;
    // 先更新棋盤以外的狀態，移動動畫結束後再重畫
    if (!ev.some((e) => e.t === 'move')) refresh();
    await play(ev, token); if (token !== run) return;
    $('#action').inert = false; $('#secret').inert = false; busy = false; refresh(); next(a.type === 'end');
  }
  async function next(newTurn) {
    const token = run, S = G.S;
    if (S.over) { store.del(SAVE); return report(); }
    if (newTurn) {
      peek = !shared();
      if (cur().human && shared()) {
        busy = true; refresh();
        await ask(`<div class="box"><h2>輪到 ${esc(cur().name)}</h2><p>請把裝置交給這一方。<br>其他人先別看螢幕。</p><button class="main" data-v="1">我準備好了</button></div>`, 'cover');
        if (token !== run) return; busy = false; refresh();
      }
    }
    if (cur().human) { render(); return; }
    render(); await wait(G.fast ? 120 : S.phase === 'done' ? 350 : 750);
    if (token !== run) return;
    act(AI.decide(E.viewFor(S, S.turn)));
  }

  // ---------- 畫面 ----------
  function view() {
    const V = E.viewFor(G.S, viewer());
    if (shared() && !peek) V.cities.forEach((c) => { if (c) c.kind = null; }); // 未按「看軍機」前，自己的守軍也不顯示
    return V;
  }
  function refresh() { B.setView(view()); renderPlayers(); renderStatus(); renderLog(); }
  function renderPlayers() {
    $('#players').innerHTML = G.S.players.map((p) => `<div class="pl ${p.id === G.S.turn && !G.S.over ? 'on' : ''}" style="--c:${FACTIONS[p.faction].color}"><img src="${face(p)}" alt=""><div><strong>${esc(p.name)}</strong><small>糧 <b class="n">${p.grain}</b>・士氣 <b class="n">${p.morale}</b></small><small>城 ${E.owned(G.S, p.id).length}・情報 ${p.intel}${p.vassalOf !== null ? '・附庸' : ''}</small></div></div>`).join('');
  }
  function renderStatus() {
    const left = Math.max(0, CLASS_MS - G.elapsed), m = Math.floor(left / 60e3), s = Math.floor((left % 60e3) / 1e3);
    $('#status').textContent = `第 ${G.S.round}／${G.S.maxRounds} 回合` + (G.S.mode === 'class' ? (G.S.timeUp ? '，時間到，本回合結束後結算' : `，剩 ${m}:${String(s).padStart(2, '0')}`) : '');
  }
  function renderLog() { $('#log').innerHTML = G.log.map((t) => `<li>${esc(t)}</li>`).join(''); }

  const genButtons = (p, key, sel) => `<div class="gens">${p.generals.map((g, i) => `<button data-gen="${i}" aria-pressed="${sel === i}" ${g.captor !== null ? 'disabled' : ''}><img src="${face(p, i)}" alt="">${g.name}<br>${g.captor !== null ? '被俘' : `${key === 'might' ? '武' : '智'} ${g[key]}`}</button>`).join('')}</div>`;
  function cityFacts(id, V) {
    const c = V.cities[id], o = V.players[c.owner], rep = c.reports[V.me];
    return `<dl class="facts"><div><dt>城主</dt><dd>${esc(o.name)}</dd></div><div><dt>宣稱</dt><dd>${KINDS[c.claim].name}</dd></div><div><dt>蛛絲馬跡</dt><dd>${KINDS[c.clue].clue}<br><small>常是${KINDS[c.clue].name}的跡象，約四成準</small></dd></div>
      ${c.rumor ? `<div><dt>流言</dt><dd>聽說是${KINDS[c.rumor].name}</dd></div>` : ''}<div><dt>信用</dt><dd>${o.stats.shown ? `被強攻 ${o.stats.shown} 次，${o.stats.lies} 次在說謊` : '還沒有人驗證過'}</dd></div>
      ${rep && !c.kind ? `<div><dt>密報</dt><dd>可能是${KINDS[rep.kind].name}（可信 ${pct(rep.conf)}）</dd></div>` : ''}${c.kind ? `<div><dt>實情</dt><dd><strong>${KINDS[c.kind].name}</strong></dd></div>` : ''}</dl>`;
  }

  let gen = 0;
  function render() {
    const S = G.S, p = cur(), box = $('#action'); refresh(); renderSecret();
    const on = (sel, f) => box.querySelectorAll(sel).forEach((b) => { b.onclick = () => f(b); });
    if (!p.human) { box.innerHTML = `<h2>${esc(p.name)} 行動中</h2><button id="fast">${G.fast ? '恢復正常速度' : '加快電腦行動'}</button>`; on('#fast', () => { G.fast = !G.fast; const b = $('#fast'); b.textContent = G.fast ? '恢復正常速度' : '加快電腦行動'; }); return; }
    if (targeting) { renderTarget(on, box); return; }
    const V = E.viewFor(S, p.id), t = TILES[p.pos];
    if (S.phase === 'start') {
      box.innerHTML = `<h2>${esc(p.name)}，出兵吧</h2><p class="mute">要用錦囊，請在擲骰前使用。</p><button class="main" data-a="roll">擲骰行軍</button>${p.generals.map((g, i) => (g.captor !== null ? `<button data-ransom="${i}" ${p.grain < E.RANSOM ? 'disabled' : ''}>付 ${E.RANSOM} 糧向 ${esc(nameOf(g.captor))} 贖回${g.name}</button>` : '')).join('')}`;
      on('[data-ransom]', (b) => act({ type: 'ransom', gen: +b.dataset.ransom }));
    } else if (S.phase === 'move') {
      const [a, b] = S.dice, dest = (n) => { const i = (p.pos + n) % 24, c = S.cities[i]; return `${TILES[i].name}${c ? (c.owner === null ? '（無主）' : c.owner === p.id ? '（我方）' : `（${esc(nameOf(c.owner))}，過路費 ${E.toll(S, i)}）`) : ''}`; };
      box.innerHTML = `<h2>要走多遠？</h2><div class="dice"><div class="die"><b>${a}</b>明骰</div><div class="die dark"><b>${b}</b>暗骰</div></div>
        <button data-both="0">緩行 ${a} 格<br><small>${dest(a)}</small></button><button data-both="1">急行 ${a + b} 格<br><small>${dest(a + b)}</small></button>`;
      B.setTargets([(p.pos + a) % 24, (p.pos + a + b) % 24]);
      on('[data-both]', (x) => act({ type: 'march', both: x.dataset.both === '1' }));
    } else if (S.phase === 'buy') {
      box.innerHTML = `<h2>${t.name}是無主之城</h2><p>${REGIONS[t.region].name}。占領後可布防、收過路費。</p><button class="main" data-a="buy" ${p.grain < t.price ? 'disabled' : ''}>花 ${t.price} 糧占領</button><button data-a="skip">路過</button>`;
    } else if (S.phase === 'garrison') {
      const id = S.cityId;
      box.innerHTML = `<h2>為${city(id)}布防</h2><p>守軍可以和宣稱不同。${S.canKeep ? '' : '新取得的城必須布防。'}</p><button class="main" id="g">安排守軍</button>${S.canKeep ? '<button data-a="keep">維持原樣</button>' : ''}`;
      on('#g', () => garrisonDialog(id));
    } else if (S.phase === 'enemy') {
      const id = S.cityId, toll = E.toll(S, id); if (!p.generals[gen] || p.generals[gen].captor !== null) gen = E.freeGens(p)[0];
      const has = gen !== undefined, c = V.cities[id], rep = c.reports[p.id];
      const aware = !!c.kind || (rep && rep.kind === 'ambush'), m = has ? p.generals[gen].might + (p.arrows ? 3 : 0) : 0;
      const odds = (k) => pct(AI.winChance(Object.fromEntries(KIND_IDS.map((x) => [x, x === k ? 1 : 0])), m, aware));
      const canScout = !S.scouted && (S.mode === 'class' || p.intel >= 1);
      box.innerHTML = `<h2>兵臨${city(id)}</h2>${cityFacts(id, V)}
        <button data-a="pay">納貢 ${toll} 糧<br><small>平安通過，但不會知道真相</small></button>
        <button id="scout" ${canScout ? '' : 'disabled'}>${S.scouted ? '本次已偵查' : S.mode === 'class' ? '答題偵查' : `偵查（1 情報，現有 ${p.intel}）`}</button>
        ${has ? `<h3>派誰出馬</h3>${genButtons(p, 'might', gen)}<div class="odds">${KIND_IDS.map((k) => `<span>若${KINDS[k].name}<b>${odds(k)}</b></span>`).join('')}</div>
        <button class="war" id="war">強攻<br><small style="color:#fff">敗則賠 ${toll * 2 + E.DEFEAT} 糧，士氣 −2</small></button>
        <button id="ploy" ${p.intel < E.PLOY_COST ? 'disabled' : ''}>用計（${E.PLOY_COST} 情報），約 ${pct(E.ployChance(S, p.id, gen, id))}<br><small>智 ${p.generals[gen].wit}。遇精兵更難；敗則付 ${toll} 糧，士氣 −1</small></button>` : '<p>武將全數被俘，無法出戰。</p>'}`;
      on('[data-gen]', (b) => { gen = +b.dataset.gen; const top = $('#side').scrollTop; render(); $('#side').scrollTop = top; });
      on('#scout', async () => { if (busy) return; const token = run; let correct; if (S.mode === 'class') { busy = true; correct = await quiz(); if (token !== run) return; busy = false; } act({ type: 'scout', correct }); });
      on('#war', () => act({ type: 'attack', gen })); on('#ploy', () => act({ type: 'ploy', gen }));
    } else if (S.phase === 'rumor') {
      const any = S.cities.some((c) => c && c.owner !== null);
      box.innerHTML = `<h2>茶館流言</h2><p>打聽到的消息多半為真，但造謠的說法看起來一模一樣。</p><button data-a="listen">打聽消息</button><button id="sp" ${p.grain < 50 || !any ? 'disabled' : ''}>花 50 糧造謠</button>`;
      on('#sp', () => { targeting = { text: '要編造哪座城的流言？', list: S.cities.map((c, i) => (c && c.owner !== null ? i : -1)).filter((i) => i >= 0), done: async (id) => {
        const k = await ask(`<h2>「聽說${city(id)}其實是⋯⋯」</h2><div class="cards">${KIND_IDS.map((x, i) => `<button data-v="${x}"><img src="assets/cards${i}.webp" alt=""><span>${KINDS[x].name}</span></button>`).join('')}</div>`); act({ type: 'spread', city: id, kind: k }); } }; render(); });
    } else if (S.phase === 'prison') {
      box.innerHTML = `<h2>俘虜營</h2><p>你被俘的武將都已救回。也可以犒賞三軍。</p><button data-a="feast" ${p.grain < 100 ? 'disabled' : ''}>花 100 糧，士氣 +2</button><button data-a="skip">離開</button>`;
    } else if (S.phase === 'recruit') {
      box.innerHTML = `<h2>募兵營</h2><p>士氣 +1。還可以遠程調整一座城的守軍。</p><button class="main" id="rc">選一座城</button><button data-a="skip">不調整</button>`;
      on('#rc', () => { targeting = { text: '要調整哪座城？', list: E.owned(S, p.id), done: (id) => act({ type: 'choose', city: id }) }; render(); });
    } else if (S.phase === 'done') box.innerHTML = '<h2>本回合行動完畢</h2><button class="main" data-a="end">結束回合</button>';
    on('[data-a]', (b) => act({ type: b.dataset.a }));
    if (S.phase !== 'move') B.setTargets(null);
  }
  function renderTarget(on, box) {
    const tg = targeting; B.setTargets(tg.list);
    box.innerHTML = `<h2>${tg.text}</h2><p class="mute">點棋盤上發亮的城，或從這裡選。</p>${tg.list.map((i) => `<button data-t="${i}">${city(i)}（${esc(nameOf(G.S.cities[i].owner))}）</button>`).join('')}<button id="cx">取消</button>`;
    on('[data-t]', (b) => pickTarget(+b.dataset.t)); on('#cx', () => { targeting = null; render(); });
  }
  function pickTarget(i) { const tg = targeting; if (!tg || !tg.list.includes(i)) return; targeting = null; B.setTargets(null); tg.done(i); }

  function renderSecret() {
    const el = $('#secret'), id = viewer(); if (id < 0) { el.innerHTML = ''; return; }
    const p = G.S.players[id];
    if (!peek) { el.innerHTML = '<button id="pk">看我的軍機</button><small>包含天命、錦囊和各城實情。</small>'; $('#pk').onclick = () => { peek = true; render(); }; return; }
    const usable = G.S.turn === id && G.S.phase === 'start' && !targeting;
    const foes = G.S.cities.map((c, i) => (c && c.owner !== null && c.owner !== id ? i : -1)).filter((i) => i >= 0);
    el.innerHTML = `<div class="row" style="justify-content:space-between"><h3>我的軍機</h3>${shared() ? '<button id="pk">收起</button>' : ''}</div><p><strong>天命・${DESTINIES[p.destiny].name}</strong><br><small>${DESTINIES[p.destiny].text}（終局 +120 分）</small></p>
      ${p.cards.length ? p.cards.map((k, i) => `<button data-card="${i}" ${usable && !(CARDS[k].target === 'enemyCity' && !foes.length) && !(k === 'arrows' && p.arrows) ? '' : 'disabled'}><strong>${CARDS[k].name}</strong><br><small>${CARDS[k].text}</small></button>`).join('') : '<small>還沒有錦囊。</small>'}${p.arrows ? '<small>已借到箭：下次強攻 +3。</small>' : ''}`;
    if ($('#pk')) $('#pk').onclick = () => { peek = false; render(); };
    el.querySelectorAll('[data-card]').forEach((b) => { b.onclick = async () => {
      const index = +b.dataset.card, k = p.cards[index];
      if (!CARDS[k].target) return act({ type: 'card', index });
      if (CARDS[k].target === 'enemyCity') { targeting = { text: `${CARDS[k].name}：選一座敵城`, list: foes, done: (target) => act({ type: 'card', index, target }) }; return render(); }
      const v = await ask(`<h2>離間誰？</h2>${G.S.players.filter((q) => q.id !== id).map((q) => `<button data-v="${q.id}">${esc(q.name)}（士氣 ${q.morale}）</button>`).join('')}<button data-v="x">取消</button>`);
      if (v !== 'x') act({ type: 'card', index, target: +v });
    }; });
  }

  function garrisonDialog(id) {
    const S = G.S, p = cur(), c = S.cities[id], cost = (k) => (S.canKeep && c.kind === k ? 0 : KINDS[k].cost);
    let kind = S.canKeep ? c.kind : null, claim = S.canKeep ? c.claim : null;
    const feeFor = (k) => { const old = c.claim; c.claim = k; const v = E.toll(S, id); c.claim = old; return v; };
    const card = (g, k, i, sub, off) => `<button data-${g}="${k}" aria-pressed="${(g === 'kind' ? kind : claim) === k}" ${off ? 'disabled' : ''}><img src="assets/cards${i}.webp" alt=""><span>${KINDS[k].name}<br><small>${sub}</small></span></button>`;
    const draw = () => {
      const s = modal(`<h2>為${city(id)}布防</h2><h3>真正的守軍（只有你知道）</h3><div class="cards">${KIND_IDS.map((k, i) => card('kind', k, i, `守 ${KINDS[k].def}・${cost(k) ? cost(k) + ' 糧' : '免費'}・餉 ${KINDS[k].upkeep}`, p.grain < cost(k))).join('')}</div>
        <h3>對外宣稱</h3><div class="opts">${KIND_IDS.map((k) => `<button data-claim="${k}" aria-pressed="${claim === k}" class="${claim === k ? 'main' : ''}">「${k === 'empty' ? '城裡沒人' : KINDS[k].name + '鎮守'}！」<br><small style="color:inherit">過路費 ${feeFor(k)}</small></button>`).join('')}</div>
        <p>${kind && claim ? (kind === claim ? '你打算說實話。' : KINDS[kind].def < KINDS[claim].def ? '虛張聲勢：過路費高，但被攻破會多掉士氣。' : '示敵以弱：引他來攻。') : '兩項都要選。'}</p>
        <div class="row"><button id="gk" ${kind && claim ? 'class="main"' : 'disabled'}>就這樣布防</button><button id="gx">返回</button></div>`);
      const keep = (fn) => { const y = s.scrollTop; fn(); draw(); $('#sheet').scrollTop = y; };
      s.querySelectorAll('[data-kind]').forEach((b) => { b.onclick = () => keep(() => { kind = b.dataset.kind; }); });
      s.querySelectorAll('[data-claim]').forEach((b) => { b.onclick = () => keep(() => { claim = b.dataset.claim; }); });
      s.querySelector('#gk').onclick = () => { closeModal(); act({ type: 'garrison', kind, claim }); };
      s.querySelector('#gx').onclick = closeModal;
    };
    draw();
  }

  async function report() {
    const token = run, S = G.S, r = E.score(S), top = S.players[r[0].id]; peek = true; $('#action').innerHTML = ''; $('#secret').innerHTML = ''; refresh();
    const cnt = {}; G.wrong.forEach((w) => { (cnt[w.q] ||= { ...w, who: [] }).who.push(w.who); });
    const v = await ask(`<img class="scene" src="assets/scenes0.webp" alt=""><h2>${esc(top.name)} 問鼎天下</h2>
      <div class="scroll"><table><tr><th>勢力</th><th>城池</th><th>區域</th><th>糧草</th><th>士氣</th><th>天命</th><th>總分</th></tr>${r.map((x) => `<tr><td>${esc(nameOf(x.id))}${x.vassal ? '（附庸，七折）' : ''}</td><td>${x.parts.cities}</td><td>${x.parts.regions}</td><td>${x.parts.grain}</td><td>${x.parts.morale}</td><td>${x.parts.destiny}</td><td><strong>${x.total}</strong></td></tr>`).join('')}</table></div>
      <h3>真相大白</h3><ul>${S.players.map((p) => `<li>${esc(p.name)}：天命是「${DESTINIES[p.destiny].name}」${E.destinyMet(S, p) ? '，已完成' : ''}。${p.stats.fooled ? `被虛張聲勢騙走 ${p.stats.fooled} 次、共 ${p.stats.fooledGrain} 糧。` : '沒有被虛張聲勢騙過。'}</li>`).join('')}</ul>
      ${S.mode === 'class' ? `<h3>答錯的題目</h3>${G.wrong.length ? `<ul>${Object.values(cnt).map((w) => `<li>${esc(w.q)}<br>答案：<strong>${esc(w.a)}</strong>。${esc(w.why)}<br><small>${esc([...new Set(w.who)].join('、'))}</small></li>`).join('')}</ul>` : '<p>全部答對。</p>'}` : ''}
      <div class="row"><button class="main" data-v="menu">回主選單</button></div>`);
    if (token === run && v) menu();
  }

  // ---------- 啟動 ----------
  function onTile(i) {
    if (!G || busy) return;
    if (targeting) return pickTarget(i);
    const S = G.S, p = cur();
    if (p.human && S.phase === 'move') { const a = (p.pos + S.dice[0]) % 24, b = (p.pos + S.dice[0] + S.dice[1]) % 24; if (i === a) return act({ type: 'march', both: false }); if (i === b) return act({ type: 'march', both: true }); }
    if (!p.human) return;
    const t = TILES[i], c = S.cities[i], V = view();
    const info = { harvest: '經過或停留可收糧，情報 +1。', brocade: '抽一張錦囊。', rumor: '打聽或散布流言。', prison: '救回被俘武將，或花 100 糧使士氣 +2。', beacon: '情報 +2。', recruit: '士氣 +1，並可遠程調整一座城。' };
    ask(`<h2>${t.name}</h2>${c ? (c.owner === null ? `<p>${REGIONS[t.region].name}，無主。占領需 ${t.price} 糧。</p>` : `${cityFacts(i, V)}<p>目前過路費 ${E.toll(S, i)} 糧。</p>`) : `<p>${info[t.type]}</p>`}<div><button class="main" data-v="1">關閉</button></div>`);
  }
  setInterval(() => {
    const now = Date.now(), d = now - lastTick; lastTick = now;
    if (!G || G.S.over || G.S.mode !== 'class') return;
    G.elapsed += Math.min(d, 60e3); if (G.elapsed >= CLASS_MS) G.S.timeUp = true; renderStatus();
  }, 1000);
  const bar = document.createElement('div'); bar.className = 'row'; bar.innerHTML = '<button id="mh">規則</button><button id="mq">離開</button>'; $('#side').append(bar);
  $('#mh').onclick = () => { if ($('#modal').hidden && !busy) rules(); };
  $('#mq').onclick = () => { if (G && !G.S.over) save(); menu(); $('#toast').classList.remove('on'); };
  B.init($('#board'), onTile); menu();
  KC.debug = { get G() { return G; }, act, AI, E };
})();
