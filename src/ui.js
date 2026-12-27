(function () {
  const KC = globalThis.KC, { ODD, PASSIVE, VOLS, LESSONS, rulesOf, BOX, TAUNT, CLASSES, TERRAIN, STAGES, LIFT, TOSS, face, nameOf } = KC.data, E = KC.engine, F = KC.field, AI = KC.ai, Snd = KC.sound;
  const $ = (s) => document.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const A = KC.account, store = { get: A.read, set: A.write, del: (k) => A.write(k, null) };
  const ic = (n, c = '') => `<img class="ic ${c}" src="assets/ui/${n}.webp" alt="">`;
  const SAVE = 'sgxz-save',
    DONE = 'sgxz-done',
    OPT = 'sgxz-opt',
    BANK = 'sgxz-bank',
    LEARNED = 'sgxz-learned',
    STARS = 'sgxz-stars',
    WRONG = 'sgxz-wrong',
    CARDS = 'sgxz-cards', ASKS = 'sgxz-asks', HARD = 'sgxz-hard', LOST = 'sgxz-lost',
    X = KC.extras,
    C = KC.cards;
  let opt = { all: !!(store.get(OPT) || {}).all }, G = null, run = 0, busy = false, mode = null, target = null, shown = null, grab = null, vol = 0;
  // G：{ S, quiz, wrong, seen, turns }
  const me = () => E.active(G.S),
    human = () => G && !G.S.over && me() && !E.isMad(me()) && !(me().mode === 'kin' && stage().vol === 3) && !['host', 'flee'].includes(me().mode) && me().side === 0,
    // 抓狂的人不聽指揮
    stage = () => STAGES.find((s) => s.id === G.S.stage);

  const QUIZ = { name: '答題出手', icon: 'ui/quiz', text: '移動直接點。要攻擊、放絕招、丟東西砸人時，先答一題：答對必中、全力出手，答錯只剩五成威力。題目隨機出，越難越痛：普通題加一成五，難題加三成。連對三題，威力再加兩成！' };
  // 新開一局：預設只開放學過的玩法
  const fresh = (id, hard) => E.create(id, (Math.random() * 2 ** 31) | 0, !hard, opt.all ? undefined : rulesOf(id, (store.get(DONE) || []).includes(id)));
  // 開打前介紹還沒看過的玩法
  async function lesson() {
    const old = store.get(LEARNED) || [],
      l = [...(G.quiz ? ['quiz'] : []), ...(G.S.rules || rulesOf(G.S.stage))].filter((k) => !old.includes(k) && (!LESSONS[k] || !LESSONS[k].local || stage().teach.includes(k))),
      CARD = { ...LESSONS, quiz: QUIZ };
    if (!l.length) return;
    await ask(`<h2>${l[0] === 'quiz' && l.length === 1 ? '答題模式' : '這一關的新玩法'}</h2><div class="lesson">${l.map((k) => `<div><img src="assets/${CARD[k].icon}.webp" alt=""><p><strong>${CARD[k].name}</strong>${k === 'taunt' && G.quiz ? '答對題目，就能罵中敵人的痛處，氣得他直直衝過來。小心，敵人也會回嘴！' : CARD[k].text}</p></div>`).join('')}</div><div><button class="go" data-v="1">開打！</button></div>`);
    store.set(LEARNED, [...old, ...l]);
  }
  // ---------- 三顆星 ----------
  const starRow = (m, hard) => `<span class="stars" role="img" aria-label="${X.count(m)} 顆星${hard ? '，挑戰版已過關' : ''}">${[1, 2, 4].map((b) => ic(m & b ? 'star' : 'star0')).join('')}${hard ? ic('hard') : ''}</span>`;
  const starList = (id, m, fresh = 0) => `<ul class="aims">${X.goals(id).map((t, i) => `<li>${ic(m & (1 << i) ? 'star' : 'star0')}<span>${t}</span>${fresh & (1 << i) ? '<b>新拿到！</b>' : ''}</li>`).join('')}</ul>`;
  // 本場的達標情形和歷來收集的星星分開顯示。
  function report(had, end = false) {
    if (G.hard) return `<section class="review"><h3>${ic('hard')}挑戰版</h3><p>${end ? G.S.winner === 0 ? '挑戰成功！地圖上會多一個標記。' : '差一點！星星都還在，隨時可以再來。' : '打贏會在地圖上留下標記，星星不受影響。'}</p></section>`;
    const S = G.S, id = S.stage, { mask, detail, need } = X.progress(S, G);
    const won = S.winner === 0, earned = end ? X.stars(S, G) : mask;
    const rows = X.goals(id).map((label, i) => {
      const bit = 1 << i, ok = mask & bit;
      const status = end && won && (earned & bit) && !(had & bit) ? '新拿到！' : ok ? '達標' : '未達標';
      return `<li class="${ok ? 'met' : ''}">${ic(earned & bit ? 'star' : 'star0')}<span>${label}<small>${detail[i]}</small></span><b>${status}</b></li>`;
    }).join('');
    const missing = (7 & ~(had | earned)) || (7 & ~earned);
    let note = '';
    if (!end && need) note = `再連答對 ${need} 題，就能達到答題目標。`;
    if (end && won) {
      if (!missing) note = '這一場三顆全拿！';
      else if (missing & 2) note = G.asked < 2 ? '下次至少答兩題，正確率要有八成。' : '先複習錯題，下次每 5 題答對 4 題就有星。';
      else if (missing & 1) note = '下次讓受傷的夥伴退到後排，換體力多的人開路。';
      else note = ({ wuzhang: '下次優先守燈，天亮時要留住 5 盞。', zhujiu: '下次留意疑心，別讓它超過一半。', maolu: '下次留意吵鬧，別讓它超過一半。' })[id] || `下次要在 ${X.goals(id)[2]}，優先完成「${stage().goal}」。`;
    }
    return `<section class="review"><h3>${end ? won ? '本場獲得' : '本場未過關，不計星' : '本場進度・過關才拿星'}${end && won ? starRow(earned) : ''}</h3><ul>${rows}</ul><div>歷來收集 ${starRow(had | (end ? earned : 0))}</div>${note ? `<p>${note}</p>` : ''}</section>`;
  }
  const starsOf = (id) => (store.get(STARS) || {})[id] || 0;
  // ---------- 錦囊卡 ----------
  const deck = { get: () => store.get(CARDS) || C.fresh(), set: (c) => store.set(CARDS, c), left: (c) => C.tickets(c || deck.get(), store.get(DONE), store.get(STARS)) };
  function graduate() { const c = deck.get(), n = C.grad(c, (store.get(WRONG) || []).filter(X.learned).map((e) => e.q)); if (n !== c) deck.set(n); } // 學會的題目換成抽卡次數，同一題只算一次
  async function choose() { // 開打前選一張帶上場
    const st = stage(), have = C.owned(deck.get()), l = C.IDS.filter((k) => have.has(k) && C.fits(k, st)).sort((a, b) => C.LIST[b].rar - C.LIST[a].rar); G.S.card = null; if (!l.length) return;
    const v = await ask(`<h2>${ic('pouch')}帶哪張錦囊卡？</h2><p>輪到自己人時可以用，<strong>不佔行動</strong>，但要先答對一題。答錯卡還在，換下一位再試。每場只能用一次，下一場還能再帶。</p><div class="hand">${l.map((k) => `<button data-v="${k}" class="r${C.LIST[k].rar}"><img src="assets/ui/card-${k}.webp" alt=""><span><strong>${C.LIST[k].name}</strong><small>${C.LIST[k].text}</small></span></button>`).join('')}</div>${l.length < have.size ? '<p><small>有些卡在這一關不能帶。</small></p>' : ''}<div class="stay"><button class="go" data-v="">這次不帶，開打！</button></div>`);
    if (v) { G.S.card = v; await Promise.race([F.deal(v), wait(2500)]); }
  }
  // ---------- 登入畫面 ----------
  // 登入成功會重新整理，用 IN 記住要直接進選關
  const IN = 'sgxz-in',
    skip = {
      set(v) { try { if (v) sessionStorage.setItem(IN, '1'); else sessionStorage.removeItem(IN); } catch { /* 多按一次開始而已 */ } },
      get() { try { return !!sessionStorage.getItem(IN); } catch { return false; } }
    };
  let front = false; // 正在登入畫面
  function cover() {
    run++;
    G = null;
    front = true;
    F.stop();
    Snd.scene('title');
    $('#game').hidden = $('#talk').hidden = true;
    $('#menu').hidden = false;
    $('#menu').className = 'cover';
    const w = A.who, wait_ = !A.ready && !w;
    $('#menu').innerHTML = `<h1><img src="assets/ui/logo.webp" alt="三國笑戰"></h1><p class="lead">照著《三國演義》打，但是沒有人正經。</p><div class="doors">${w
      ? `<button class="go" id="enter">${ic('resume')}<span>開始玩<small>${esc(w.name)}</small></span></button><button id="ac">${ic('leader')}<span>換人或登出<small>${esc(A.note || (A.ready ? '進度已連線' : '連線中⋯⋯'))}</small></span></button>`
      : `${wait_ || A.online
        ? `<button class="${wait_ ? '' : 'go'}" id="ac" ${wait_ ? 'disabled' : ''}>${ic('leader')}<span>登入<small>${esc(wait_ ? '連線中⋯⋯' : A.note || '進度跟著帳號走')}</small></span></button>`
        : ''}<button class="${wait_ || A.online ? '' : 'go'}" id="enter">${ic('resume')}<span>${wait_ || A.online ? '先不登入' : '開始玩'}<small>進度只留在這台</small></span></button>`}</div>`;
    $('#enter').onclick = () => { Snd.fx('good'); menu(); }; if ($('#ac')) $('#ac').onclick = w ? who : () => login(A.mustChange);
  }
  // ---------- 選單 ----------
  function menu() {
    front = false; $('#menu').className = '';
    run++; G = null; busy = false; mode = null; F.stop(); $('#load').hidden = true; Snd.scene('title'); $('#game').hidden = true; $('#talk').hidden = true; closeModal(); $('#menu').hidden = false;
    if (A.expired) return A.leave(); opt = store.get(OPT) || opt; A.school.refresh().catch(() => {}); graduate();
    const done = store.get(DONE) || [],
      faces = KC.album.list(done),
      stars = Object.values(store.get(STARS) || {}).reduce((n, m) => n + X.count(m), 0),
      have = new Set(pooled().map(KC.questions.key)),
      due = X.due(store.get(WRONG) || []).filter((k) => have.has(k)).length;
    let save = store.get(SAVE);
    if (!save || !save.S || !STAGES.some((s) => s.id === save.S.stage)) save = null;
    if (!vol) vol = (STAGES.find((s) => !done.includes(s.id)) || STAGES[STAGES.length - 1]).vol;
    const openTo = (s) => { const i = STAGES.indexOf(s); return !s.soon && ((A.who && A.who.role === 'teacher') || i === 0 || done.includes(STAGES[i - 1].id) || done.includes(s.id)); },
      spots = STAGES.filter((s) => s.vol === vol).map((s) => ({
        id: s.id,
        name: s.name,
        open: openTo(s),
        done: done.includes(s.id),
        stars: starRow(starsOf(s.id), (store.get(HARD) || []).includes(s.id)),
        note: openTo(s) ? s.teach.filter((k) => k !== 'foelift').map((k) => LESSONS[k].name).join('、') : '先打贏上一場'
      }));
    $('#menu').innerHTML = `<div class="in march"><div class="side"><div class="mast"><h1><img src="assets/ui/logo.webp" alt="三國笑戰"></h1><p class="lead">${stars ? `<span class="sum">${ic('star')}${stars}／${STAGES.length * 3}</span>` : ''}</p><span id="acct"></span></div>
      ${save ? `<button class="go" id="resume">${ic('resume')}<span>接著打：${STAGES.find((s) => s.id === save.S.stage).name}</span></button>` : ''}
      <div class="pair vols">${VOLS.map((n, i) => `<button data-vol="${i + 1}" aria-pressed="${vol === i + 1}"><span>第${'一二三四五'[i]}卷<small>${n}</small></span></button>`).join('')}</div>
      ${done.includes('changshe') || opt.all
        ? `<div class="pair"><button data-o="all" data-v="0" aria-pressed="${!opt.all}">${ic('how')}<span>慢慢學<small>逐關開放</small></span></button><button data-o="all" data-v="1" aria-pressed="${!!opt.all}">${ic('throw')}<span>全部玩法<small>每一關都能用</small></span></button></div>`
        : ''}</div>
      ${KC.map.html(vol, spots, { ic, lock: ic('lock') })}
      ${KC.stalls.html({
        wb: due ? [`${due} 題`, true] : null,
        al: [`${faces.filter((o) => o.got).length}／${faces.length}`],
        cd: deck.left() && !C.full(deck.get()) ? [`抽 ${deck.left()} 次`, true] : [`${C.owned(deck.get()).size}／${C.IDS.length}`]
      }, A.who && A.who.role === 'teacher' ? [] : ['kl'])}</div>`;
    $('#fr').onclick = cover;
    KC.map.start(vol, spots, { store, Snd });
    acct();
    $('#snd').onclick = sound;
    $('#wb').onclick = () => pages.wrong();
    $('#al').onclick = () => pages.album(vol);
    $('#cd').onclick = () => pages.cards();
    if ($('#kl')) $('#kl').onclick = () => pages.klass();
    document.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => { opt[b.dataset.o] = b.dataset.v === '1'; store.set(OPT, opt); menu(); }; });
    document.querySelectorAll('[data-vol]').forEach((b) => { b.onclick = () => { vol = +b.dataset.vol; menu(); }; });
    document.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => enter(b.dataset.s); });
    const soon = save ? save.S.stage : (STAGES.find((s) => !s.soon && !done.includes(s.id)) || {}).id, token = run;
    if (soon) setTimeout(() => { if (token === run) F.preload(soon); }, 1500);
    // 在選單時先抓下一關
    if (save) $('#resume').onclick = () => { if (save.two) { delete save.two; save.S.moved = save.S.acted = false; } save.quiz = true; begin(save, false); }; // 以前的存檔：兩人局改由電腦接手敵方，直接出手改成答題
    $('#how').onclick = how; $('#bank').onclick = bank; KC.stalls.start(Snd);
  }
  const newGame = (id, hard) => ({ S: fresh(id, hard), quiz: true, wrong: [], seen: [], asked: 0, right: 0, turns: 0, ...(hard && { hard: true }) });
  // 三顆星都拿過的關卡，進場前可以選挑戰版
  async function enter(id) {
    if (starsOf(id) !== 7) return begin(newGame(id), true);
    const won = (store.get(HARD) || []).includes(id);
    const v = await ask(`<h2>${STAGES.find((s) => s.id === id).name}</h2><p>三顆星全到手了，要不要試試挑戰版？</p><p>敵人更兇、我方體力較少，有些關卡會多來幾個敵人。輸了不會扣掉星星。</p>${won ? '<p><strong>挑戰版已經打贏過了！</strong></p>' : ''}<div class="row"><button class="go" data-v="easy">${ic('easy')}<span>照平常打</span></button><button data-v="hard">${ic('hard')}<span>挑戰版</span></button><button data-v="back">${ic('undo')}<span>先不要</span></button></div>`);
    if (v === 'easy' || v === 'hard') return begin(newGame(id, v === 'hard'), true);
  }
  // 同一關連輸兩次以上，開打前問要不要小幫助；打贏就歸零。只記在這台裝置
  async function offer() {
    const n = (store.get(LOST) || {})[G.S.stage] || 0;
    if (G.hard || G.turns || G.S.aid !== undefined || n < 2) return;
    const more = [G.S.meter !== null && `${stage().meter.name}的上限提高`, G.S.limit && stage().win !== 'last' && '多 3 輪時間'].filter(Boolean);
    const v = await ask(`<h2>伙房送便當來了！</h2><p>吃飽再上場：全隊<strong>體力多三成</strong>，一開始<strong>多 1 格氣</strong>${more.map((t) => `，${t}`).join('')}。</p><p>過關和星星照算。</p><div class="row"><button class="go" data-v="yes">${ic('gift')}<span>吃飽再打</span></button><button data-v="no">${ic('attack')}<span>不用，直接打</span></button></div>`);
    if (v === 'yes') { E.aid(G.S); F.sync(G.S); goal(); } else G.S.aid = false;
  }
  // ---------- 聲音 ----------
  function sound() {
    const s = Snd.set, bar = (k, name) => `<label>${name}<input type="range" min="0" max="100" step="5" value="${Math.round(s[k] * 100)}" data-k="${k}"><b>${Math.round(s[k] * 100)}</b></label>`;
    const el = modal(`<h2>聲音</h2><div class="sound">${bar('music', '音樂')}${bar('fx', '音效')}</div><div class="row"><button class="go" id="sx">${ic('ok')}<span>好了</span></button><button id="sm" class="mute">${ic('noise')}<span>${s.on ? '全部靜音' : '打開聲音'}</span></button></div>`);
    el.querySelectorAll('[data-k]').forEach((i) => {
      i.oninput = () => { i.nextElementSibling.textContent = i.value; Snd.change({ [i.dataset.k]: i.value / 100, on: true }); $('#sm span').textContent = '全部靜音'; };
      i.onchange = () => { if (i.dataset.k === 'fx') Snd.fx('good'); };
    });
    $('#sx').onclick = closeModal; $('#sm').onclick = () => { Snd.change({ on: !Snd.set.on }); $('#sm span').textContent = Snd.set.on ? '全部靜音' : '打開聲音'; };
  }
  $('#so').onclick = () => { Snd.change({ on: !Snd.set.on }); tip(Snd.set.on ? '聲音打開了。' : '已經靜音。'); };
  // ---------- 登入 ----------
  function acct() { // 沒有帳號服務的地方（例如本機）不顯示
    const el = $('#acct'); if (!el) return; const w = A.who; if (!w && !A.online) { el.innerHTML = ''; return; }
    el.innerHTML = w
      ? `<button id="ac">${ic('leader')}<span>${esc(w.name)}<small>${esc(A.note || (A.ready ? '進度已連線' : '連線中⋯⋯'))}</small></span></button>`
      : `<button id="ac">${ic('leader')}<span>登入<small>${esc(A.note || '進度不會丟')}</small></span></button>`;
    $('#ac').onclick = w ? who : () => login(A.mustChange);
  }
  const syncPanel = '<div class="sync-panel"><span role="status"></span><button type="button" hidden>立即同步</button></div>';
  function showSync() {
    const panel = $('#sheet .sync-panel');
    if (!panel) return;
    const state = A.status(), button = panel.querySelector('button');
    const text = {
      guest: '訪客進度只存在這台裝置',
      storage: '裝置儲存失敗，請保留這個分頁並檢查可用空間。',
      expired: '登入已過期，請回選單重新登入同步。',
      sending: '正在儲存到雲端⋯⋯',
      pending: '已存到這台，等待同步',
      unknown: '連線異常，尚未確認雲端進度。',
      retry: '尚未同步，會自動重試。請先別換裝置。',
      failed: '尚未同步，請重試或請老師協助。',
      saved: '進度已儲存到雲端',
    };
    panel.dataset.state = state;
    panel.querySelector('span').textContent = text[state];
    button.hidden = !['retry', 'failed', 'pending', 'sending'].includes(state) && !(state === 'storage' && A.who);
    button.disabled = state === 'sending';
    button.onclick = () => A.flush().catch(() => {});
  }
  A.onsync = showSync;
  function who() {
    const s = modal(`<h2>${esc(A.who.name)}，你好</h2><p id="lm" role="status">${esc(A.note === '題庫太大，只存在這台' ? A.note : '')}</p>${syncPanel}${A.who.role === 'student' ? '<p><small>老師看得到你打贏幾關、拿到幾顆星，還有每題答對、答錯幾次，才知道上課要多講哪裡。</small></p>' : ''}<div class="row"><button class="go" id="lx">${ic('resume')}<span>繼續玩</span></button><button id="lo">${ic('home')}<span>登出</span></button></div>`),
      m = s.querySelector('#lm');
    let force = false;
    s.querySelector('#lx').onclick = closeModal;
    s.querySelector('#lo').onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      m.textContent = '登出中⋯⋯';
      try { if (!(await A.logout(force))) { force = true; m.textContent = '有些進度還沒送出去。現在登出會先留在這台，下次在這台登入才會補上。再按一次就登出。'; } } catch (err) { m.textContent = `還沒登出：${err.message}`; }
      b.disabled = false;
    };
  }
  function login(change) {
    const f = (id, label, type, auto) => `<label>${label}<input id="${id}" type="${type}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" maxlength="${type === 'text' ? 40 : 128}" required></label>`;
    const s = modal(`<h2>${change ? '先換一組新密碼' : '登入'}</h2><p>${change ? '第一次登入要換掉初始密碼。題靈冒險、取經八十一難、水滸英雄也會一起換成新的。' : '用題靈冒險、取經八十一難、水滸英雄的同一組帳號密碼。'}</p><form class="login">${change
      ? f('la', '現在的密碼', 'password', 'current-password') + f('lb', '新密碼', 'password', 'new-password')
      : f('la', '帳號', 'text', 'username') + f('lb', '密碼', 'password', 'current-password')}<p id="lm" role="status"></p><div class="row"><button class="go" type="submit">${change ? '換好了，開始玩' : '登入'}</button><button type="button" id="lx">${change ? '登出' : '先不登入'}</button></div></form>`),
      m = s.querySelector('#lm'),
      a = s.querySelector('#la'),
      b = s.querySelector('#lb'),
      go = s.querySelector('.go');
    a.focus();
    s.querySelector('form').onsubmit = async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = true;
      m.textContent = '確認中⋯⋯';
      skip.set(true);
      try {
        const r = change ? await A.password(a.value, b.value) : await A.login(a.value.trim(), b.value);
        if (r === 'change') { skip.set(false); login(true); } else m.textContent = '歡迎！載入你的進度⋯⋯';
      } catch (err) { skip.set(false); m.textContent = err.message; go.disabled = false; b.value = ''; b.focus(); }
    };
    s.querySelector('#lx').onclick = async () => { if (!change) return closeModal(); try { await A.logout(true); } catch (err) { m.textContent = err.message; } };
  }
  A.onchange = (news) => {
    if (G || $('#menu').hidden) return;
    if (front) { if (A.expired) return A.leave(); cover(); if (A.mustChange && $('#modal').hidden) login(true); return; }
    if (A.expired) return $('#modal').hidden ? A.leave() : undefined;
    if (news && $('#modal').hidden) { vol = 0; menu(); } else acct();
    if (A.mustChange && $('#modal').hidden) login(true);
  };
  async function begin(g, intro) {
    beforeQuestion = null;
    const token = ++run;
    G = g;
    Snd.scene(intro && !stage().solemn ? 'talk' : Snd.trackOf(stage()), !!stage().solemn);
    busy = true;
    mode = null;
    target = null;
    shown = null;
    const st = stage();
    $('#menu').hidden = true;
    $('#game').hidden = false;
    $('#game').classList.toggle('night', !!st.night);
    $('#cmd').innerHTML = '';
    $('#order').innerHTML = '';
    $('#tip').hidden = true;
    $('#card').hidden = true;
    goal();
    let got = 0, waiting = false;
    const say = () => { if (waiting && token === run) { $('#load').hidden = false; $('#load').textContent = `戰場準備中⋯⋯ ${Math.round(got * 100)}%`; } };
    $('#load').hidden = true;
    const ready = F.setup(G.S, !!st.night, (n) => { got = n; say(); }); // 看開場對話時就在抓圖
    if (intro) { await talk(st.intro, `assets/${st.scene}.webp`); if (token !== run) return; }
    waiting = true; const slow = setTimeout(say, 250); await ready; clearTimeout(slow); waiting = false; if (token !== run) return; $('#load').hidden = true;
    await lesson(); if (token !== run) return;
    if (intro && (store.get(DONE) || []).includes(st.id) && starsOf(st.id) !== 7) {
      await ask(`<h2>這次拿滿三顆星！</h2>${starList(st.id, starsOf(st.id))}<div><button class="go" data-v="1">開打！</button></div>`);
      if (token !== run) return;
    }
    await offer(); if (token !== run) return;
    if (G.S.card === undefined && !G.turns) { await choose(); if (token !== run) return; }
    if (intro && !st.solemn) Snd.scene(Snd.trackOf(st));
    busy = false; next();
  }

  // 目標與雙方主將；主將倒下就標示大亂
  const runs = () => {
    const S = G.S, q = S.units.find((u) => u.boss);
    let d = 99;
    S.tiles.forEach((r, y) => r.forEach((t, x) => { if (t.k === 'z') d = Math.min(d, E.dist(q, { x, y })); }));
    return q.hp > 0 ? `孫權離斷橋 ${d} 格` : '';
  };
  // 窄螢幕的關卡說明可能折行，角色資料要排在說明下面。
  new ResizeObserver(() => {
    const goal = $('#goal');
    if (goal.offsetHeight) $('#game').style.setProperty('--below-goal', (goal.offsetTop + goal.offsetHeight + 2) + 'px');
  }).observe($('#goal'));
  function goal() {
    const st = stage(),
      S = G.S,
      one = (side, icon) => {
        const bad = E.broken(S, side), h = S.units.find((u) => (side ? u.boss : u.leader));
        if (!h) return '';
        return `<span class="${bad ? 'bad' : ''}">${ic(bad ? 'panic' : icon)}${side ? h.name : CLASSES[h.k].name}${bad ? '大亂' : ''}</span>`;
      };
    const left = (k) => S.tiles.flat().filter((t) => t.k === k).length, next_ = st.thunder ? st.thunder - (S.round % st.thunder) : 0;
    const more = [
      S.odd ? `下一輪：${ODD[S.odd.k].name}` : '',
      S.ice ? '地板結冰，一打就滑' : '',
      ...Object.keys(S.spell || {}).map((k) => ({ horn: '敵人防禦下降', barber: '敵人攻擊下降', wax: '敵人腳滑', boots: '全隊多走 2 步' }[k])),
      !st.win && !S.peace ? `敵人剩 ${E.alive(S, 1).filter((u) => u.mode !== 'kin' && !E.isDummy(u)).length} 人` : '',
      S.flood ? `水位 ${S.flood}` : '',
      st.win === 'burn' ? `糧倉剩 ${left('L')} 座` : '',
      st.locks ? `還有 ${left('K')} 道門` : '',
      st.win === 'leap' ? `馬兒心情 ${S.spur}／${E.NEED}` : '',
      S.ferry ? (S.round < S.ferry.round ? `渡船再 ${S.ferry.round - S.round} 輪靠岸` : '渡船到了，快上船！') : '',
      st.win === 'fleet' && S.cheer >= S.top ? '東風來了，去江邊放火船！' : '',
      st.shed && S.units.find((u) => u.leader).hid ? '敵人找不到曹操' : '',
      st.save ? `已離開 ${S.saved}／${S.need} 人` : '',
      st.flee ? runs() : '',
      st.grip ? (S.units.find((u) => u.leader).hold != null ? '牽著魯肅' : '還沒牽到魯肅') : '',
      S.raft ? '敵營泡在水裡' : '',
      st.maze ? '每輪石頭都會換位' : '',
      st.stars ? `亮著 ${E.lampsOn(S)} 盞，少於 ${st.stars} 盞就輸` : '',
      st.seven && S.units.find((u) => u.boss).tied ? '抓到了，快去鬆綁' : '',
      st.dare ? (S.units.some((u) => u.k === 'hanson' && u.hp > 0) ? `韓家兒子剩 ${S.units.filter((u) => u.k === 'hanson' && u.hp > 0).length} 個` : '只剩韓德了') : '',
      st.valley ? (S.doused ? '下雨了，火熄了' : S.lit ? '山谷著火了' : E.inValley(S, S.units.find((u) => u.boss)) ? '他進山谷了，快點引線' : '他還在山谷外') : '',
      next_ ? (next_ === 1 ? '這輪結束就打雷！' : `再 ${next_} 輪打雷`) : ''
    ].filter(Boolean).map((t) => `（${t}）`).join('');
    const good = st.cheer ? `<span class="meter good">${st.cheer.name}<i><em style="width:${(S.cheer / S.top) * 100}%"></em></i>${S.cheer}／${S.top}</span>` : '';
    const bar = good
      + (st.meter ? `<span class="meter${S.meter >= S.full * 0.6 ? ' hot' : ''}">${st.meter.name}<i><em style="width:${(S.meter / S.full) * 100}%"></em></i>${S.meter}／${S.full}</span>` : '');
    const count = X.count(X.progress(S, G).mask), menu = $('#mn');
    menu.dataset.met = count;
    menu.title = `選單與三星進度，目前達標 ${count} 項`;
    menu.setAttribute('aria-label', menu.title);
    const goalHTML = `<b>${st.goal}${st.limit ? `（第 ${Math.min(G.S.round, G.S.limit)}／${G.S.limit} 輪）` : ''}${more}</b>${bar}${one(0, 'leader')}${(st.peace && st.meter) || st.talk ? '' : one(1, 'boss')}`;
    if ($('#goal').innerHTML !== goalHTML) $('#goal').innerHTML = goalHTML;
  }
  function panic(e) { // 主將倒下的橫幅
    const el = $('#turn'), mine = e.side === 0;
    el.className = mine ? 'foe' : '';
    el.innerHTML = `${ic('panic')}${CLASSES[G.S.units[e.u].k].name}倒下，${mine ? '我' : '敵'}軍大亂！`;
    void el.offsetWidth;
    el.classList.add('pop');
    goal();
  }
  // ---------- 對話與彈窗 ----------
  function talk(list, scene) {
    const token = run, el = $('#talk'); let i = 0; el.hidden = false; new Set(list.map(([k]) => face(k))).forEach((src) => { new Image().src = src; }); // 下一位說話時不會閃一下
    return new Promise((ok) => {
      const finish = () => { document.removeEventListener('keydown', key); el.hidden = true; el.onclick = null; ok(); };
      const show = () => {
        if (token !== run) return finish(); if (i >= list.length) return finish(); const [k, t] = list[i];
        el.innerHTML = `${scene ? `<img class="scene" src="${scene}" alt="">` : ''}<button class="skip">跳過對話${ic('skip')}</button><div class="line"><img src="${face(k)}" alt=""><div><h3>${nameOf(k)}</h3><p>${esc(t)}</p><small>點一下繼續（${i + 1}／${list.length}）</small></div></div>`;
        el.querySelector('.skip').onclick = (e) => { e.stopPropagation(); finish(); };
      };
      const step = () => { i++; show(); }, key = (e) => { if ((e.key === 'Enter' || e.key === ' ') && !(e.target.classList && e.target.classList.contains('skip'))) { e.preventDefault(); step(); } };
      el.onclick = step; document.addEventListener('keydown', key); show();
    });
  }
  let back = null;
  // 答題畫面占滿螢幕：字先放到最大，放不下再一級一級縮小，最小 20px
  function fit() {
    const b = $('#sheet'), z = $('#sheet .qz');
    if (!z) return;
    for (let n = Math.max(24, Math.min(56, Math.round(Math.min(innerWidth, innerHeight) * 0.045 + 9))); n >= 20; n--) { z.style.fontSize = n + 'px'; if (b.scrollHeight <= b.clientHeight) break; }
  }
  addEventListener('resize', fit);
  function modal(html) {
    if ($('#modal').hidden) back = document.activeElement;
    const full = html.startsWith('<div class="qz');
    F.setCovered(full);
    $('#modal').classList.toggle('full', full);
    $('#sheet').innerHTML = html;
    showSync();
    if (!G) KC.stalls.greet($('#sheet'));
    $('#modal').hidden = false;
    $('#sheet').scrollTop = 0;
    if (full) { fit(); const p = $('#sheet .qp'); if (p) p.addEventListener('load', fit); }
    ($('#sheet .go') || $('#sheet')).focus({ preventScroll: true });
    return $('#sheet');
  }
  function closeModal() { F.setCovered(false); $('#modal').hidden = true; $('#sheet').innerHTML = ''; if (back && back.isConnected) back.focus(); }
  function ask(html) {
    const token = run;
    return new Promise((ok) => { modal(html).querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { if (token !== run) return; closeModal(); ok(b.dataset.v); }; }); });
  }
  document.addEventListener('keydown', (e) => {
    if (closing?.open) return;
    if (!$('#modal').hidden) {
      if (e.key === 'Tab') {
        const f = [...$('#sheet').querySelectorAll('button:not(:disabled),input,textarea')];
        if (f.length) {
          const a = f[0], z = f[f.length - 1];
          if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
      }
      return;
    }
    if (e.key === 'Escape' && G && !busy && mode && mode !== 'face') { mode = null; target = null; render(); }
  });
  const HOW = {
    lift: '<li>站在<strong>樹、巨石、乾草</strong>旁邊可以「搬」，下次輪到他時再砸人。石頭往低處丟會滾，乾草搬了馬上能丟，砸中就<strong>少一回合</strong>，但剛掙脫的人不會馬上再被蓋住。</li>',
    grab: '<li><strong>張飛</strong>連人都搬得動，敵人、隊友都能丟。小心別砸到自己人！</li>',
    taunt: '<li><strong>罵陣</strong>：四格內的敵人可以「罵」。三句挑一句，<strong>看綽號找他的痛處</strong>。罵中他就抓狂，防禦下降，下回合不管別人，直直衝過來找你，正在準備的絕招也會中斷。罵錯他會笑出來，還多一點氣。每個人只會中一次。敵人也會回嘴，被罵中的隊友會自己衝出去。</li>',
    box: '<li><strong>便當</strong>：走上去就吃掉，回 25 體力。也能搬起來丟：丟給隊友就由他吃，丟在地上，<strong>五步內的黃巾小兵會丟下戰鬥跑去搶</strong>，很適合當誘餌。</li>',
    foelift: '<li><strong>敵人也會搬石頭</strong>，但常常手滑砸到自己人。</li>',
    stack: '<li><strong>疊羅漢</strong>：劉關張相鄰時按「疊」踩上肩膀，每多一層攻擊加五成，也更快輪到。上面的人暫時不能單獨行動，按「散」就下來。被絕招掃到、被撞退或被石頭砸到都會垮。<strong>打呂布沒疊羅漢，傷害只有一半。</strong></li>',
    charm: '<li><strong>離間</strong>：貂蟬的絕招讓敵人吃醋，馬上去打自己人，被打的人也會打回去一次。</li>',
    bluff: '<li><strong>騙路</strong>：曹操可以騙四格內的敵人。挑一句像真的話，他就會往反方向跑兩回合。每個敵人只會上當一次。</li>',
    peace: '<li><strong>不准打架</strong>：誰都不會受傷，「推」、丟人、罵陣、便當都能把人弄開。敵人過一兩回合又會擠回來，清空後要趕快讓呂布站上草墊「射戟」。</li>',
    flood: '<li><strong>開閘放水</strong>：站到水閘旁按「開閘」，低處變成溪水，泡水的敵人晚點才輪到。每開一次，呂布攻擊下降，還有一名手下跳槽。</li>',
  };
  const how = () => {
    const know = (k) => (LESSONS[k].local && !(G && stage().teach.includes(k)) ? false : G ? E.on(G.S, k) : opt.all || (store.get(LEARNED) || []).includes(k)),
      all = Object.keys(LESSONS),
      long = all.filter((k) => !LESSONS[k].local);
    return ask(`<h2>怎麼玩</h2><ul><li><strong>${QUIZ.name}</strong>：${QUIZ.text}答錯的題目隔幾題會再出現。</li><li>輪到誰，誰就能<strong>移動一次、行動一次</strong>，最後選面向。先後不拘。</li><li>左上角是接下來的<strong>行動順序</strong>。</li><li>從<strong>側面、背後</strong>打比較痛，<strong>站高處</strong>也比較痛。</li><li>每次輪到自己會積 1 點氣，<strong>2 點氣放一次絕招</strong>。</li><li>躲進樹林比較不容易被打中，但<strong>樹和乾草會著火</strong>。</li><li><strong>主將倒下，全軍大亂</strong>：遊戲不會結束，但那一方的攻擊和防禦都只剩一半。敵我都一樣，全部打飛才算贏。</li><li>往前打的絕招（關羽、槍兵、鄧茂）會<strong>打爛擋路的東西</strong>：巨石一次就碎，木柵、營帳、望樓要打兩次才倒，沒有敵人也能用來開路。</li><li><strong>骨牌</strong>：張飛的吼、槍兵的突刺和丟出去的樹會把人撞退。後面有人就一個撞一個，掉進溪裡變<strong>落湯雞</strong>，晚一點才輪到。</li><li>有些絕招要準備，準備時被打到就會中斷。</li><li><strong>錦囊卡</strong>：開打前可以帶一張，每場用一次，不佔行動，但要先答對一題。打贏新關卡、拿星星、學會錯題都能抽卡。</li><li>有些角色有<strong>被動</strong>，會自動生效，例如關羽偶爾爆擊。點一下角色就看得到說明。</li>${all.filter(know).map((k) => HOW[k] || `<li><strong>${LESSONS[k].name}</strong>：${LESSONS[k].text}</li>`).join('')}</ul>${long.every(know) ? '' : '<p><strong>還有更多玩法，會在後面的關卡出現。</strong></p>'}<p>拖曳可移動畫面，滾輪可縮放。</p><div><button class="go" data-v="1">懂了</button></div>`);
  };
  const tally = (l) => `目前會出：${KC.questions.NAMES.map((n, i) => `${n} ${l.filter((q) => KC.questions.levelOf(q) === i).length} 題`).join('、')}。`;
  function bank() {
    const Q = KC.questions, W = A.school, T = W.teacher;
    if (A.who && !T && W.bank) {
      modal(`<h2>題庫</h2><p>現在用的是<strong>老師發布的題庫</strong>，共 ${W.bank.list.length} 題${W.bank.only ? '' : `，另外加上內建 ${Q.builtin.length} 題`}。</p><div class="row"><button class="go" id="bx">知道了</button></div>`).querySelector('#bx').onclick = closeModal;
      return;
    }
    const cur = store.get(BANK) || { list: [], only: false },
      s = modal(`<h2>題庫</h2><p>內建 ${Q.builtin.length} 題，自訂 ${cur.list.length} 題。${tally(cur.only && cur.list.length ? cur.list : [...cur.list, ...Q.builtin])}</p><p>可以直接用<strong>《取經八十一難》《水滸英雄》的 Excel 題庫</strong>，題目圖片會一起匯入。每場約考 20 到 40 題，建議準備 40 題以上。</p><input type="file" id="bf" accept=".xlsx,.csv,.txt,.tsv" aria-label="選擇題庫檔"><p><a href="assets/bank-template.xlsx" download="三國題庫範本.xlsx">下載題庫範本</a></p><details><summary>也可以從 Excel 複製貼上（圖片貼不進來）</summary><textarea id="bt" rows="5" aria-label="題庫內容"></textarea></details><label class="row"><input type="checkbox" id="bo" ${cur.only ? 'checked' : ''}>只用自訂題目</label><div id="bm" role="status"></div><div class="row"><button class="go" id="bs">儲存</button>${cur.list.length ? '<button id="bc">清除自訂題目</button>' : ''}<button id="bx">關閉</button></div>${T
        ? '<div class="give"><h3>發給學生</h3><p id="bi" role="status"></p><div class="row"><button id="bp"></button><button id="br">收回</button></div></div>'
        : ''}`);
    const m = s.querySelector('#bm'), t = s.querySelector('#bt'), go = s.querySelector('#bs'); let ready = null, from = ''; // ready：檢查過、等著儲存的題目
    const show = (r) => { // 先給老師看結果，再按一次才儲存
      const bad = [...r.errors, ...r.notes], pics = r.list.filter((q) => q.img).length; ready = r.list.length ? r : null; go.textContent = ready ? `儲存這 ${r.list.length} 題` : '儲存';
      m.innerHTML = `<p><strong>${r.list.length
        ? `可以用 ${r.list.length} 題`
        : r.found || r.errors.length ? '沒有可以用的題目' : '找不到表頭，第一列要有「題目」「選項A～D」「答案」'}</strong>${pics ? `（${pics} 題有圖）` : ''}${r.errors.length ? `，略過 ${r.errors.length} 題` : ''}${r.off ? `，另有 ${r.off} 題是範例、待審或停用` : ''}。${r.list.length
          ? `${tally(r.list).replace('目前會出：', '')}${cur.list.length ? '儲存後會換掉原本的自訂題目。' : ''}`
          : ''}</p>${bad.length
        ? `<details ${r.list.length ? '' : 'open'}><summary>看略過原因與提醒</summary><ul>${bad.slice(0, 30).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>${bad.length > 30 ? `<p>還有 ${bad.length - 30} 項。</p>` : ''}</details>`
        : ''}`;
      go.scrollIntoView({ block: 'nearest' });
      give();
    };
    // 老師專用：把檢查過或已儲存的自訂題目發給全部學生，按兩次才算數
    let sure = ''; const mine = () => (ready ? ready.list : cur.list), say = (x) => { s.querySelector('#bi').textContent = x; };
    function give(x) {
      if (!T) return;
      const b = W.bank, n = mine().length, p = s.querySelector('#bp'), r = s.querySelector('#br');
      sure = '';
      p.disabled = !n;
      r.disabled = false;
      r.hidden = !b;
      r.textContent = '收回';
      p.textContent = n ? `發給全部學生（${n} 題）` : '先匯入題目才能發';
      say(x || (b ? `學生現在用的是${b.by}在 ${new Date(b.at).toLocaleDateString('zh-TW')} 發布的 ${b.list.length} 題${b.only ? '' : '，加上內建題'}。` : '學生現在用內建題庫。'));
    }
    const send = (id, warn, work, done) => {
      s.querySelector(id).onclick = async (e) => {
        const b = e.currentTarget;
        if (sure !== id) { give(); sure = id; b.textContent = '確定，再按一次'; return say(warn()); }
        s.querySelector('#bp').disabled = s.querySelector('#br').disabled = true;
        say('送出中⋯⋯');
        try { await work(); give(done); } catch (err) { if (err.status === 409) await W.refresh(true).catch(() => {}); give(`沒有成功：${err.message}`); }
      };
    };
    if (T) {
      send('#bp', () => `會換掉全部學生現在的題庫。${s.querySelector('#bo').checked ? '學生只會考這些題目。' : '學生會考這些題目，加上內建題。想只考自己的，先勾「只用自訂題目」。'}`, () => W.publish(mine(), s.querySelector('#bo').checked), '已發給全部學生。他們下次登入、重新整理或回到選單就會換新。');
      send('#br', () => '收回後，學生會改用內建題庫。', () => W.recall(), '已收回，學生改用內建題庫。');
      s.querySelector('#bo').onchange = () => give();
      give();
      W.refresh(true).then((news) => { if (news && !sure) give(); }).catch(() => {});
    }
    s.querySelector('#bf').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; ready = null; if (T) give(); go.disabled = true; m.textContent = '正在檢查題目與圖片⋯⋯'; t.value = from = '';
      try {
        if (/\.xlsx?$/i.test(f.name)) show(await KC.workbook.read(f));
          else { const b = await f.arrayBuffer(); let x; try { x = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { x = new TextDecoder('big5').decode(b); } show(Q.parse(x)); }
      } catch (err) { m.textContent = err.message || '讀不到這個檔案。'; }
      go.disabled = false;
    };
    go.onclick = () => {
      if (t.value.trim() && t.value !== from) { from = t.value; return show(Q.parse(from)); }
      const list = ready ? ready.list : cur.list; if (!list.length) { m.textContent = '請先選擇檔案，或貼上題目。'; return; }
      if (!A.keep(BANK, { list, only: s.querySelector('#bo').checked })) { m.textContent = '這個瀏覽器放不下這份題庫，還沒儲存。請減少題目或圖片。'; return; } closeModal();
    };
    if (s.querySelector('#bc')) s.querySelector('#bc').onclick = () => { store.del(BANK); closeModal(); }; s.querySelector('#bx').onclick = closeModal;
  }
  const picture = (q) => (q && q.img ? `<img class="qp" src="${esc(q.img)}" alt="題目附圖" referrerpolicy="no-referrer">` : '');
  // 學生：老師有發布就用老師的。老師自己：先用自己的，沒有才用發布的
  const pooled = () => {
    const own = store.get(BANK), all = A.school.bank, b = all && (A.who.role !== 'teacher' || !own || !own.list.length) ? all : own;
    return b && b.list.length ? (b.only ? b.list : [...b.list, ...KC.questions.builtin]) : KC.questions.builtin;
  };
  const pages = KC.pages({
    modal,
    close: () => { closeModal(); menu(); },
    esc,
    ic,
    picture,
    pool: () => pooled(),
    book: () => store.get(WRONG) || [],
    done: () => store.get(DONE) || [],
    account: A,
    Snd,
    deck
  });
  // 答完後的畫面：標出對錯與解析，按了才出手
  async function verdict(q, o, v, note, result, go, head) {
    const word = (x) => esc(KC.questions.bare(q.options[x])), pic = picture(q);
    head = head || `<div class="qz${pic ? ' duo' : ''}">${pic}<div class="qb">${note}<p class="qt">${esc(q.q)}</p>`;
    const seen = ask(head
      + `<div class="opts">${o.map((x, i) => `<button disabled class="${x === q.answer ? 'ok' : x === v ? 'no' : ''}"><span>${'ABCD'[i]}　${word(x)}</span>${x === q.answer ? ic('ok') : x === v ? ic('cancel') : ''}</button>`).join('')}</div><h3 class="qr">${result}</h3><p class="qw">${esc(q.why)}</p><div><button class="go" data-v="1">${go}</button></div></div></div>`);
    $('#sheet .qr').scrollIntoView({ block: 'center' });
    await seen;
  }
  // 回傳答對與否；給 a 就把難度記進去（只有會造成傷害的出手）
  let beforeQuestion = null;
  async function quiz(T = {}, a) {
    // 上次答完還沒出手就重新整理：結果照算，不能重抽
    if (G.pend) {
      const p = G.pend, q = pooled().find((x) => KC.questions.key(x) === p.id);
      if (q) { Snd.quiz(true); await verdict(q, p.o, p.v, '<p><strong>這題剛剛已經答過了，結果照算。</strong></p>', p.ok ? T.ok || '答對了，全力出手！' : T.no || '答錯了，這一下只剩五成威力。', T.go || '出手！'); Snd.quiz(false); }
      if (a && q && E.levels(G.S, a, me())) a.level = KC.questions.levelOf(q);
      delete G.pend;
      return p.ok;
    }
    // 抽題會先改題數與佇列。若下課時還沒選答案，回到出題前，不算答錯。
    beforeQuestion = JSON.stringify(G);
    Snd.quiz(true); const side = me().side, n = (G.S.streak || [0, 0])[side], more = n + 1 >= E.COMBO;
    const { q, again, old } = KC.questions.pick(G, pooled(), side, Math.random, X.due(store.get(WRONG) || [])),
      id = KC.questions.key(q),
      still = KC.questions.keep(q),
      word = (x) => esc(KC.questions.bare(q.options[x])),
      o = [0, 1, 2, 3].map((i) => [still ? i : Math.random(), i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    const lv = a && E.levels(G.S, a, me()) ? (a.level = KC.questions.levelOf(q)) : -1, up = ['', '加一成五', '加三成'][lv];
    T = {
      head: !more ? '答對，全力出手！' : n < E.COMBO ? '再對一題，威力加兩成！' : `連對 ${n} 題，威力加兩成！`,
      ok: more ? `連對 ${n + 1} 題，威力加兩成！${up ? `${KC.questions.NAMES[lv]}題再${up}！` : ''}` : up ? `答對了，${KC.questions.NAMES[lv]}題威力${up}！` : '答對了，全力出手！',
      no: '答錯了，這一下只剩五成威力。',
      go: '出手！',
      ...T
    };
    const pic = picture(q),
      head = `<div class="qz${pic ? ' duo' : ''}">${pic}<div class="qb"><h2>${T.head}</h2>${lv < 0
        ? ''
        : `<p class="lv lv${lv}"><b>${KC.questions.NAMES[lv]}題</b>${up ? `答對威力${up}` : '答對全力出手'}</p>`}${again
          ? '<p><strong>這題剛剛答錯過，再試一次！</strong></p>'
          : old ? '<p><strong>以前答錯過的題目，這次拿下它！</strong></p>' : ''}<p class="qt">${esc(q.q)}</p>`,
      v = +(await ask(head + `<div class="opts">${o.map((x, i) => `<button data-v="${x}">${'ABCD'[i]}　${word(x)}</button>`).join('')}</div></div></div>`)),
      ok = v === q.answer;
    beforeQuestion = null;
    Snd.fx(ok ? 'good' : 'bad');
    const was = store.get(WRONG) || [], now = X.note(was, id, ok, A.now()), done = ok && now.some((e) => e.q === id && X.learned(e)) && now !== was;
    if (now !== was) store.set(WRONG, now);
    store.set(ASKS, X.count1(store.get(ASKS) || [], id, ok));
    if (done) { const n = deck.get().grads.length; graduate(); T.ok += `這題學會了，從錯題本畢業！${deck.get().grads.length > n ? '多抽一次錦囊卡！' : ''}`; }
    if (ok) { G.right = (G.right || 0) + 1; G.wrong.forEach((w) => { if (w.id === id) w.fixed = true; }); }
      else {
        KC.questions.miss(G, q, side);
        G.wrong = [...G.wrong.filter((w) => w.id !== id), { id, q: q.q, a: still ? `${'ABCD'[q.answer]}　${KC.questions.bare(q.options[q.answer])}`.trim() : q.options[q.answer], why: q.why }];
      }
    G.pend = { id, ok, v, o }; store.set(SAVE, G); // 先存下結果，重新整理也不能賴帳
    await verdict(q, o, v, '', ok ? T.ok : T.no, T.go, head); Snd.quiz(false); delete G.pend; return ok;
  }

  // ---------- 流程 ----------
  async function act(a) {
    if (busy) return false; busy = true; const token = run; let ev; target = null;
    try { ev = E.act(G.S, a); } catch (err) { busy = false; tip(err.message); return false; }
    if (a.type === 'end') G.turns++;
    F.setMarks({}); $('#cmd').innerHTML = ''; if (G.S.over) saveResult(); else store.set(SAVE, G);
    try { await F.play(ev); } catch (err) { reportError(err); if (token === run) F.sync(); } // 動畫壞了也不能卡住整場
    if (token !== run) return false; busy = false; return true;
  }
  async function next() {
    const token = run; if (G.S.over) return finish(); mode = null; target = null; shown = me().id; announce(); render();
    if (human()) return;
    await wait(420); if (token !== run) return;
    for (const a of AI.plan(G.S)) {
      if (!(await act(a))) { if (token !== run || busy || a.type === 'end' || !(await act({ type: 'end' }))) return; break; }
      if (token !== run) return;
      /* 電腦想做的事做不到就直接結束回合，不能卡住 */ renderOrder();
      if (G.S.over) return finish();
    }
    next();
  }
  function announce() { // 不等待，不影響節奏
    const u = me(), el = $('#turn');
    el.className = u.side ? 'foe' : '';
    el.innerHTML = `<img src="${face(u.k)}" alt="">${human() ? `輪到${u.name}！` : E.isMad(u) ? `${u.name}抓狂了！` : u.name}`;
    void el.offsetWidth;
    el.classList.add('pop');
  }
  // 在最後一擊確定勝負時一起寫入，讓同步和收尾動畫同時進行。
  function saveResult() {
    if (G.result) return;
    const S = G.S, id = S.stage, had = starsOf(id), got = X.stars(S, G);
    G.result = { had, got, before: deck.left() };
    store.del(SAVE);
    if (G.hard) { // 挑戰版另外記，不動星星與過關紀錄
      const h = store.get(HARD) || [];
      if (S.winner === 0 && !h.includes(id)) store.set(HARD, [...h, id]);
      A.flush().catch(() => {});
      return;
    }
    const { [id]: lost = 0, ...rest } = store.get(LOST) || {};
    store.set(LOST, S.winner === 0 ? rest : { ...rest, [id]: lost + 1 });
    if (S.winner === 0) {
      const d = store.get(DONE) || [];
      if (!d.includes(id)) store.set(DONE, [...d, id]);
      if ((had | got) !== had) store.set(STARS, X.mergeStars(store.get(STARS), { [id]: got }));
    }
    A.flush().catch(() => {}); // 失敗由帳號模組排程補傳
  }
  async function finish() {
    saveResult();
    const token = run, S = G.S, st = stage(), late = S.limit && S.round > S.limit, i = STAGES.indexOf(st), won = S.winner === 0, { had, got, before } = G.result;
    renderOrder();
    await wait(500);
    if (token !== run) return;
    Snd.sting(won ? 'win' : 'lose', 'talk');
    if (won) { await talk(st.outro, null); if (token !== run) return; }
    const alive = S.units.filter((u) => u.side === 0 && u.hp > 0 && !E.isDummy(u)).length,
      total = S.units.filter((u) => u.side === 0 && !E.isDummy(u)).length,
      nxt = won && STAGES[i + 1] && !STAGES[i + 1].soon && STAGES[i + 1],
      lead = S.units.find((u) => u.leader),
      sad = !won && st.fail && (st.vol >= 3 || late || S.meter !== null || (['reach', 'leap'].includes(st.win) && lead.hp <= 0)) ? st.fail : null,
      seen = G.wrong;
    const bankById = new Map(seen.length ? pooled().map((q) => [KC.questions.key(q), q]) : []);
    if (nxt) F.preload(nxt.id); if (won && (!STAGES[i + 1] || STAGES[i + 1].vol !== st.vol)) Snd.sting('chapter', 'title');
    const v = await ask(`<p class="big">${won ? st.won || '大獲全勝！' : sad ? sad[0] : late ? '打起來了⋯⋯' : '飛走了⋯⋯'}</p>${syncPanel}<p>${st.name}，共 ${G.turns} 次行動，我方 ${alive}／${total} 人${st.win === 'evac' ? '平安' : '留在場上'}。</p>${report(had, true)}${!G.hard && won && had !== 7 && starsOf(st.id) === 7 ? `<p class="prize">${ic('hard')}<strong>三顆星到手，這一關的挑戰版開放了！</strong></p>` : ''}${won && deck.left() > before && !C.full(deck.get())
      ? `<p class="prize">${ic('ticket')}<strong>得到 ${deck.left() - before} 次抽卡！</strong></p>`
      : ''}${won
      ? ''
      : `<p>${sad
        ? sad[1]
        : late ? '拖太久，兩邊忍不住打起來了。先清空路線，呂布一有空檔就射！' : st.win === 'reach' ? `${CLASSES[st.leader].name}被抓到了。先騙走靠近的敵人，再從空檔衝向城門。` : `全員被打飛了。主將${CLASSES[st.leader].name}一倒，全軍攻防減半，記得讓耐打的人擋在前面。`}</p>`}
      ${G.quiz && seen.length
        ? `<details class="missed"><summary>答錯的題目（${seen.length} 題，後來答對 ${seen.filter((w) => w.fixed).length} 題）</summary><ul>${seen.map((w) => `<li><span class="qw">${esc(w.q)}</span>${picture(bankById.get(w.id))}<br>答案：<strong>${esc(w.a)}</strong>。<span class="qw">${esc(w.why)}</span>${w.fixed ? '（後來答對了！）' : ''}</li>`).join('')}</ul></details>`
        : ''}${won && st.novel ? `<p class="novel"><strong>小說怎麼寫</strong>${st.novel}</p>` : ''}${won && STAGES[i + 1] && STAGES[i + 1].soon
          ? '<p>後面的關卡圖還在畫，畫好就開放。</p>'
          : won && (!nxt || nxt.vol !== st.vol)
            ? `<p><strong>第${'一二三四五'[st.vol - 1]}卷「${VOLS[st.vol - 1]}」完結！</strong></p>`
            : ''}<div class="row">${nxt ? `<button class="go" data-v="next">${ic('next')}<span>下一場：${nxt.name}</span></button>` : ''}<button ${nxt ? '' : 'class="go"'} data-v="again">${ic('retry')}<span>再打一次</span></button>${won && deck.left() && !C.full(deck.get())
            ? `<button data-v="draw">${ic('pouch')}<span>去抽卡</span></button>`
            : ''}<button data-v="menu">${ic('home')}<span>回選單</span></button></div>`);
    if (v === 'draw') { vol = nxt ? nxt.vol : st.vol; menu(); return pages.cards(); }
    if (v === 'menu') { vol = nxt ? nxt.vol : st.vol; return menu(); }
    if (v === 'next') vol = nxt.vol;
    begin(v === 'next' ? newGame(nxt.id) : newGame(st.id, G.hard), v === 'next');
  }

  // ---------- 畫面 ----------
  let tipTimer = 0;
  function tip(t, ms = 2600) { const el = $('#tip'); el.textContent = t; el.className = ''; el.hidden = false; clearTimeout(tipTimer); tipTimer = setTimeout(() => { el.hidden = true; }, ms); }
  function renderOrder() {
    const html = G.S.over
      ? ''
      : E.forecast(G.S, 8).map((o) => {
        const u = G.S.units[o.id];
        return `<span class="pic ${u.side ? 'foe' : ''}"><img src="${face(u.k)}" alt="${u.name}">${o.type === 'charge' ? '<b>絕招</b>' : ''}</span>`;
      }).join('');
    const order = $('#order');
    if (order.innerHTML !== html) order.innerHTML = html;
  }
  const pic = (u) => `<img class="bust ${u.side ? 'foe' : ''}" src="${face(u.k)}" alt="">`;
  const vital = (u) => `<div class="hp ${u.side ? 'foe' : ''}"><i style="width:${(u.hp / u.max) * 100}%"></i><b>${u.hp}／${u.max}</b></div><span class="ki" role="img" aria-label="氣 ${u.ki}"><em>氣</em>${[0, 1, 2].map((i) => ic(i < u.ki ? 'ki' : 'ki0')).join('')}</span>`;
  // 只在查看「不是目前角色」的人時出現；目前角色的資訊在指令區
  function aura(u) { // 第四卷：為什麼打他不痛
    const st = stage(), S = G.S, l = [];
    if (st.fort !== undefined && u.boss) l.push(u.y <= st.fort ? '躲在城裡，很難打痛' : '出城了，快圍上去！');
    if (st.lamps && !E.litAt(S, u)) l.push('站在暗處，受傷減半');
    if (st.duel && u.boss) l.push('只想跟張飛比');
    if (st.flag && u.boss && S.cheer < S.top) l.push('精神很好，很難打痛');
    if (st.pits && u.boss) l.push(u.trap ? '卡在坑裡，打他特別痛！' : '很耐打，先讓他掉進坑裡');
    if (u.tied) l.push('被綁住了，等人來鬆綁');
    if (u.locked) l.push('舌頭鎖住了，誰都推不動');
    if (st.dare && u.boss && S.units.some((v) => v.k === 'hanson' && v.hp > 0)) l.push('兒子都在加油，很難打痛');
    if (st.dare && u.side && E.isMad(u)) l.push('氣沖沖，破綻很大');
    if (st.valley && u.boss && !S.lit) l.push('躲得好好的，很難打痛');
    if (st.stars && u.leader) l.push('大家都護著他，受傷較少');
    if (st.coffin === u.k) l.push(u.coffin ? '棺材用掉了' : '倒下後會再爬起來一次');
    return l.map((t) => `<small class="panic">${t}</small>`).join('');
  }
  function card(id) {
    const u = G.S.units[id], el = $('#card');
    if (!u || u.hp <= 0 || (human() && u.id === me().id)) { el.hidden = true; return; }
    const c = CLASSES[u.k], t = E.tile(G.S, u.x, u.y);
    el.hidden = false;
    el.dataset.id = id;
    el.innerHTML = `${pic(u)}<div><strong>${u.name}</strong>${vital(u)}<small class="joke">「${c.title}」</small>${E.broken(G.S, u.side) ? '<small class="panic">大亂：攻擊、防禦減半</small>' : ''}${E.tower(u) ? `<small class="panic">疊羅漢 ${E.tower(u) + 1} 層</small>` : ''}${u.lost
      ? `<small class="panic">${u.mode === 'kin' ? '聽進去了，暫時不鬧' : '被騙走了，暫時不打人'}</small>`
      : u.mode === 'kin'
        ? `<small class="panic">${{ guanyu: '守在路口，誰都打不動', huangzhong: '捨不得真打，只比風度', guotai: '看到刀就會趕人' }[u.k] || '怎麼打都不痛，只追關羽'}</small>`
        : ''}${u.cry ? '<small class="panic">嚇哭了，會讓路</small>' : ''}${u.brace ? '<small class="panic">斷後中，受傷減半</small>' : ''}${u.fury ? '<small class="panic">下一擊加五成</small>' : ''}${u.hold != null ? '<small class="panic">牽著魯肅</small>' : ''}${aura(u)}${u.hoarse ? '<small class="panic">喉嚨沙啞，要休息</small>' : ''}${u.hid ? '<small class="panic">敵人找不到他</small>' : ''}${u.robe ? '<small class="panic">穿著紅袍，被當成曹操</small>' : ''}${c.boat
        ? `<small class="panic">朝外 ${(u.load || [0, 0])[u.turned ? 1 : 0]}／${E.SIDE} 捆，另一邊 ${(u.load || [0, 0])[u.turned ? 0 : 1]}／${E.SIDE} 捆</small>`
        : ''}${u.guise ? `<small class="panic">變裝中${u.asked ? '，已被盤問一次' : ''}</small>` : ''}${u.sick ? '<small class="panic">拉肚子，輪到他會扣體力</small>' : ''}${u.slow ? '<small class="panic">踩到香蕉皮，只能走一步</small>' : ''}${u.bait != null ? '<small class="panic">氣到只追稻草人</small>' : ''}${u.doze && !u.cry ? '<small class="panic">睡著了，少一回合</small>' : ''}${c.aloof && u.side && G.S.units.some((o) => !o.side && CLASSES[o.k].stack)
          ? '<small class="panic">沒疊羅漢打他，傷害減半</small>'
          : ''}${E.isMad(u) ? `<small class="panic">抓狂：只追${G.S.units[u.mad].name}</small>` : ''}${c.trait ? `<small class="trait">${c.trait.name}・${perk(u.k).tag}</small>` : ''}<small>腳下：${TERRAIN[t.k].name}，高度 ${t.h}</small></div><p>絕招：<b>${c.skill.name}</b><br>${c.skill.text}</p>${c.trait ? `<p class="passive">被動：<b>${c.trait.name}</b><br>${perk(u.k).text}</p>` : ''}`;
  }
  // 被動：第一次觸發時停一下，說明那是什麼
  const perk = (k) => { const t = CLASSES[k].trait; return t ? { name: t.name, ...PASSIVE[t.fx] } : null; };
  const hint = (l) => (l.length ? `<small class="perk">${l.join('・')}</small>` : '');
  async function firstTrait(u, fx) {
    const key = 'trait-' + fx, old = store.get(LEARNED) || [], P = perk(u.k);
    if (!P || old.includes(key)) return;
    store.set(LEARNED, [...old, key]);
    tip(`${G.S.units[u.id].name}的被動「${P.name}」：${P.text}`, 3600);
    await wait(2000);
  }
  // 天降怪事：每一種第一次預告時，先停下來說清楚
  async function firstOdd(k) {
    const key = 'odd-' + k, old = store.get(LEARNED) || [], o = ODD[k]; if (old.includes(key)) return;
    await ask(`<h2>天降怪事</h2><div class="lesson"><div><img src="assets/${o.icon}.webp" alt=""><p><strong>${o.name}</strong>${o.text}</p></div></div><div><button class="go" data-v="1">知道了</button></div>`);
    store.set(LEARNED, [...(store.get(LEARNED) || []), key]);
  }
  const thing = (p) => { const t = E.tile(G.S, p.x, p.y); return t.box ? LIFT.box : LIFT[t.k]; };
  // 答題模式：預測先當作答對（含連對加成），另外註明答錯會怎樣
  const edge = (d, v, right = true) => (G.quiz && v.side !== me().side ? E.scale(d, E.forceOf(G.S, me().side, right)) : d);
  const bite = (d, v, right = true, n = 1) => E.total(v, edge(d, v, right), n); // 把第一次受傷減半也算進去
  const line = (v, ok, no) => `${v.name}：${v.hp} → <strong>${ok || '打飛！'}</strong>${!G.quiz || no === undefined || no === ok ? '' : `<span class="wrong">（答錯 ${no || '也打飛'}）</span>`}`;
  // 絕招現在放了也沒用：回傳原因
  const helps = (p) => {
    const S = G.S, u = me(), k = CLASSES[u.k].skill, l = E.skillVictims(S, u, p.x, p.y);
    return k.heal ? l.some((v) => v.hp < v.max) : l.length > 0 || E.skillBreaks(S, u, p.x, p.y).length > 0;
  };
  function noSkill() {
    const u = me(), k = CLASSES[u.k].skill; if (u.ki < E.COST) return `差 ${E.COST - u.ki} 點氣`; if (u.carry) return '手上有東西';
    return k.charge || E.skillTiles(G.S, u).some(helps) ? '' : k.heal ? '沒人受傷' : k.haste ? '旁邊沒人' : '搆不到';
  }
  const spice = () => (G.quiz && E.levels(G.S, { type: mode }, me()) ? '<small>以簡單題計算，普通題多一成五，難題多三成</small>' : '');
  const stake = (told) => spice()
    + (!G.quiz
      ? ''
      : G.S.peace && !SELF[mode]
        ? '<small>答錯：他很快又會擠回來</small>'
        : SELF[mode]
          ? `<small>${SELF[mode].no}</small>`
          : mode === 'torch'
            ? '<small>答對一定燒起來，答錯只有五成機會</small>'
            : mode === 'skill' && CLASSES[me().k].skill.charm
              ? '<small>答錯：他打自己人只剩五成力</small>'
              : mode === 'skill' && CLASSES[me().k].skill.haste
                ? '<small>答錯：他只會提早一點行動</small>'
                : E.forceOf(G.S, me().side, true) > 1 ? `<small>連對加成：答對威力多兩成${told ? '' : '，答錯剩五成'}</small>` : told ? '' : '<small>答錯只剩五成威力</small>');
  // 會打到敵人的出手才要答題；丟便當、丟隊友、空扔不用
  function graded(a) {
    if (!G.quiz) return false;
    const S = G.S, u = me(), foe = (l) => l.some((h) => h.v.side !== u.side);
    if ([
      'shoot',
      'attack',
      'torch',
      'cower',
      'feint',
      'nap',
      'roar',
      'drum',
      'pray',
      'launch',
      'shed',
      'debate',
      'grip',
      'wail',
      'flag',
      'cover',
      'splash',
      'decoy',
      'light',
      'dam',
      'guide',
      'pit',
      'untie',
      'dare',
      'qin',
      'sweep',
      'twist',
      'gift',
      'fuse',
      'oil'
    ].includes(a.type)) return true;
    if (a.type === 'skill') return !S.peace || E.skillVictims(S, u, a.x, a.y).some((v) => v.side !== u.side);
    return a.type === 'toss'
      ? (S.peace && S.units[a.v].side !== u.side) || foe(E.tossPlan(S, u, S.units[a.v], a.x, a.y).hits)
      : a.type === 'throw' && !S.peace && u.carry !== 'box' && (u.hot || foe(E.throwPlan(S, u, a.x, a.y).hits));
  }
  const held = (u) => (u.hot ? '火球' : LIFT[u.carry].name);
  const facesFor = () => [0, 1, 2, 3].map((d) => [d, F.screenDir(d)]).sort((a, b) => [3, 0, 2, 1].indexOf(a[1]) - [3, 0, 2, 1].indexOf(b[1]));
  // 只提示這一關正在教的東西；基本操作只在第一關提示
  const c1 = (u) => CLASSES[u.k].range[1] === 1; // 只能近身打的人
  // 有專屬任務時，先讓關卡教學引導。只推薦現在能按的普通攻擊。
  function briefing() {
    const S = G.S, st = stage(), lead = S.units.find((u) => u.leader);
    if (st.stars) return `還亮著 ${E.lampsOn(S)} 盞燈。守住至少 ${st.stars} 盞才能撐到天亮，留 5 盞能多拿一星。`;
    if (st.save || st.win === 'evac') return `還要送走 ${Math.max(0, S.need - S.saved)} 人，先把出口附近的路清出來。`;
    if (st.win === 'reach' && lead?.hp * 2 <= lead?.max) return `${lead.name}只剩 ${lead.hp} 點體力，先請隊友開路，別讓主將落單。`;
    if (st.win === 'burn') return `還有 ${S.tiles.flat().filter((t) => t.k === 'L').length} 座糧倉，優先點火，別忙著追人。`;
    if (st.meter && S.meter * 2 >= S.full) return `${st.meter.name}已到 ${S.meter}／${S.full}，留意上限，先別讓它升滿。`;
    if (!busy && human() && !mode) return counsel().replace(/^軍師：/, '') || tutorial() || st.goal;
    return st.goal;
  }
  function counsel() {
    const S = G.S, u = me(), st = stage();
    if (mode || !human() || S.acted || u.carry || S.peace || st.talk || (st.win && st.win !== 'foe') || st.escort || st.stars || st.seven || st.duel || st.valley || st.pits) return '';
    const options = E.attackTiles(S, u).map((p) => E.unitAt(S, p.x, p.y))
      .filter((v) => v && v.side !== u.side && !v.tied && !v.locked && !E.isDummy(v))
      .map((v) => ({ v, p: E.predict(S, u, v) }));
    if (st.win === 'foe') options.sort((a, b) => Number(!!b.v.boss) - Number(!!a.v.boss));
    const ko = options.find(({ v, p }) => bite(p.dmg, v) >= v.hp && E.rehearse(S, { type: 'attack', x: v.x, y: v.y, right: true }).list.some((h) => h.v === v && h.hp === 0));
    if (ko) return `軍師：普攻${ko.v.name}，答對有機會打飛！`;
    if (st.win === 'foe' && options[0]?.v.boss) return `軍師：${options[0].v.name}在射程內，集中攻擊就能推進任務！`;
    const flank = options.find(({ p }) => p.side === 2) || options.find(({ p }) => p.side);
    if (flank && !st.grace) return `軍師：現在能從${flank.p.side === 2 ? '背後' : '側面'}打${flank.v.name}，傷害更高！`;
    if (!S.moved && u.hp * 3 <= u.max) return '軍師：體力不到四成，找隊友掩護再出手。';
    if (options.length && (S.streak || [])[0] >= E.COMBO - 1) return '軍師：下一題答對有連擊加成，挑個強敵出手！';
    return '';
  }
  function tutorial() {
    const st = stage(), S = G.S, u = me(), n = G.turns, m = S.moved, a = S.acted, base = st.tutorial, new_ = (k) => st.teach.includes(k) && E.on(S, k); if (u.side) return '';
    if (mode === 'taunt') return new_('taunt') ? (target ? '看他的綽號，挑一句戳中痛處！' : '點一個敵人，準備開罵。') : '';
    if (mode === 'toss') return new_('grab') ? '點要丟去的地方。瞄準別的敵人，兩個都會痛！' : '';
    if (mode === 'throw') return u.carry === 'box' ? (new_('box') ? '丟給隊友吃，或丟在地上引誘敵人。' : '') : new_('lift') ? '點要砸的地方，先看會砸到誰。' : '';
    if (mode === 'lift') return new_('lift') || new_('box') ? (target ? '按「搬起來！」，把它高高舉起。' : '點黃色格子，選要搬的東西。') : '';
    if (base && mode === 'move') return `藍色格子都能走。按錯可以收回。${F.close() ? '拖曳地圖能看別處。' : ''}`;
    if (base && mode === 'attack') return '點黃色範圍內的敵人，先看預測再決定。';
    if (base && mode === 'face') return '選面向：背後挨打最痛，讓臉對著敵人。';
    if (mode) return '';
    if (u.carry && !a) return u.carry === 'box' ? (new_('box') ? '便當拿好了，按「扔」丟出去！' : '') : new_('lift') ? '東西舉好了，按「扔」砸人！' : '';
    const foe = E.attackTiles(S, u).some((p) => { const v = E.unitAt(S, p.x, p.y); return v && v.side; }), near = a ? [] : E.liftTiles(S, u);
    if (base && u.leader && !m && !a && n < 16) return `${CLASSES[u.k].name}是主將，他一倒，全軍攻防減半。別讓他衝太前面！`;
    if (base && !a && !foe && c1(u) && E.alive(S, 1).some((v) => Math.abs(v.x - u.x) === 1 && Math.abs(v.y - u.y) === 1)) return '斜的打不到！要站到敵人的上下左右。';
    if (base && n < 4) return !m && !a ? '先按「移動」靠近敵人。' : !a ? (foe ? '搆得到敵人，按「攻擊」！' : c1(u) ? '近身只能打上下左右。搆不到就結束回合。' : '搆不到敵人，就結束回合。') : '';
    if (a || n > 30) return '';
    if (new_('box') && !m && E.reach(S, u).some((p) => p.cost && E.tile(S, p.x, p.y).box)) return '旁邊有便當！走上去就能吃，也能拿去引誘敵人。';
    if (new_('grab') && near.some((p) => E.unitAt(S, p.x, p.y))) return '張飛可以抓人來丟！按「搬」試試看。';
    if (new_('taunt') && !foe && E.tauntTiles(S, u).length) return '打不到沒關係，按「罵」把他氣過來！';
    if (new_('stack') && E.stackTiles(S, u).length) return '兄弟就在旁邊，按「疊」合體打呂布！';
    if (new_('stack') && u.side === 0 && CLASSES[u.k].stack && !E.tower(u) && !m) return '走到兄弟旁邊就能疊羅漢，再一起打呂布。';
    if (new_('charm') && CLASSES[u.k].skill.charm) return u.ki < E.COST ? '先躲遠一點，存到兩點氣就能離間。' : noSkill() ? '氣夠了！走近董卓或呂布，就能離間。' : '氣夠了！對董卓或呂布放絕招，讓他們打起來。';
    if (new_('bluff') && E.bluffTiles(S, u).length) return '敵人靠近了，按「騙」把他支開！';
    if (new_('bluff') && u.leader) return '城門插著綠旗，騎馬快衝！';
    if (new_('peace') && E.canShoot(S, u)) return '路線清空了，快按「射戟」！';
    if (new_('peace') && CLASSES[u.k].shoot) return '走到左邊的草墊上等著，路線一空就能射。';
    if (new_('peace')) return '紅格是擋路的，搬走、推開、丟走、罵走都行！';
    if (new_('doubt')) return u.leader ? (S.round % 3 === 2 && !m ? '這輪結束會打雷，劉備快站上酒桌那格！' : E.canCower(S, u) && S.meter > 2 ? '疑心變高了，按「裝傻」降一降！' : '離曹操遠一點，別讓他湊近看。') : '把靠近劉備的人推開！';
    if (new_('noise')) return u.leader ? (E.canCower(S, u) ? '按「安撫」降低吵鬧。' : '離大鵝遠一點，牠見人就叫。') : '張飛要去茅廬放火，把他推遠一點！';
    if (new_('pass')) return u.leader ? '嫂嫂先待在後面，等門打開再走。' : '打飛守將，關門就會開！';
    if (new_('explain')) return u.k === 'guanyu' ? (E.bluffTiles(S, u).length ? '張飛靠過來了，按「解釋」讓他冷靜！' : '張飛打不痛，先去找蔡陽！') : '鼓聲停止前，集中打蔡陽！';
    if (new_('guise')) return E.torchTiles(S, u).length ? '旁邊就是糧倉，按「點火」！' : u.guise ? '先別打人，避開巡邏兵，走到糧倉旁邊。' : '鬍子掉了也沒關係，快去燒糧倉！';
    if (new_('beg')) return u.leader ? (E.canLeap(S, u) ? '就是現在，按「飛躍」！' : E.canBeg(S, u) ? '每回合都先按「求馬」，再往河邊跑。' : '馬準備好了！跑到河邊的草墊。') : '擋住追兵，讓劉備專心哄馬。';
    if (new_('feint')) return E.canFeint(S, u) && u.k !== 'kongming' ? '按「詐敗」，把敵人引進樹林！' : u.k === 'kongming' ? '等敵人走進乾草和樹林，再放絕招！' : '';
    if (new_('nap')) return !u.leader ? '' : E.canNap(S, u) ? '被圍住就按「打呼」，讓他們睡著！' : '橋頭插著綠旗，一路衝過去！';
    if (new_('roar')) return u.leader
      ? (u.hoarse ? '喉嚨沙啞了，先打一下，下回合再吼。' : E.canRoar(S, u) ? (E.within(S, u, E.ROAR).length > 1 ? '好多人靠過來了，按「大吼」！' : '等多一點人靠近再吼，更划算。') : '站在橋上，等敵人靠近。')
      : '守在張飛後面，敵人衝過來就幫忙。';
    if (new_('debate')) return E.debateTiles(S, u).length ? '按「舌戰」，聽清楚他問什麼，再頂回去！' : '走近一點，四格內才聽得到。';
    if (new_('arrows')) {
      const l = u.load || [0, 0], s = u.turned ? 1 : 0;
      return l[s] >= E.SIDE ? (l[1 - s] >= E.SIDE ? '這艘船兩邊都滿了，退遠一點。' : '這一邊插滿了，快按「掉頭」！') : E.canDrum(S, u) ? '按「擂鼓」，催他們快點送箭來！' : '划近一點，讓岸上的人射得到。';
    }
    if (new_('wind')) return S.cheer >= S.top
      ? (E.canLaunch(S, u) ? '就是現在，按「放火船」！' : u.leader ? '東風來了！讓隊友去江邊放火船。' : '東風來了！快跑到江邊的火船那格！')
      : u.leader ? (E.canPray(S, u) ? '每回合都按「作法」，把東風借來！' : '快回到祭壇上。') : '擋住來抓孔明的人！';
    if (new_('plead')) return u.leader ? (S.cheer >= S.top ? '關羽讓路了，快衝向路口！' : E.talkTo(S, u) ? '按「討人情」，挑一句讓他心軟的話。' : '避開爛泥，走到關羽三格內。') : '擋住伏兵，讓曹操專心求情。';
    if (new_('grace')) return u.leader ? (E.talkTo(S, u) ? '按「讓招」，說一句有禮貌的話！' : '走到黃忠三格內，才能比風度。') : '從正面打飛敵人能加風度，千萬別從背後打。';
    if (new_('court')) return u.leader ? (S.meter >= S.full - 3 && E.canCower(S, u) ? '太緊張了，按「深呼吸」！' : E.talkTo(S, u) ? '按「說好話」，讓丈母娘開心！' : '離吳國太兩、三格，才好說話。') : '把拿刀的侍女推到吳國太旁邊！';
    const boss = S.units.find((v) => v.boss);
    if (new_('decoy')) return u.leader
      ? (boss.y > stage().fort
        ? '嚴顏出城了，快圍上去！'
        : S.units.some((v) => E.isDummy(v) && v.hp > 0) ? '假人站好了，等嚴顏衝出來。' : E.decoyTiles(S, u).length && E.dist(u, boss) <= 7 ? '按「擺假人」，把嚴顏騙出城！' : '走到離城門五、六格的地方，再擺假人。')
      : boss.y > stage().fort ? '嚴顏出城了，快圍上去！' : '先清掉城外的小兵，等嚴顏出城。';
    if (new_('light')) return E.lightTiles(S, u).length ? '旁邊有火盆，按「點火」！' : u.leader ? (E.litAt(S, boss) ? '馬超站在亮處，快去跟他過招！' : '把馬超引到火盆旁邊再打。') : '去把馬超附近的火盆點亮，別跟張飛搶對手。';
    if (new_('grip')) return u.leader
      ? (S.meter >= S.full - 4 && E.canCower(S, u) ? '快醉倒了，按「喝茶」！' : E.canGrip(S, u) ? '魯肅就在旁邊，按「牽手」！' : u.hold != null ? '牽好了，往江邊的小船走！' : '走到魯肅旁邊，牽住他的手。')
      : '把敬酒的人推開，別擋到關羽的路。';
    if (new_('wail')) return u.leader ? (E.canWail(S, u) && E.within(S, u, E.WAIL).length > 1 ? '好多人！按「報名號」嚇哭他們！' : u.hoarse ? '喉嚨要休息，先追孫權！' : '往孫權那邊衝，別讓他過斷橋！') : '別管小兵，先追孫權！';
    if (new_('flag')) return u.k === 'fazheng'
      ? (E.canFlag(S, u) ? (S.cheer < S.top ? '按「舉白旗」，讓他們等到想睡。' : '他們睡著了，按「舉紅旗」！') : '站到高度五以上，旗子才看得到。')
      : S.cheer < S.top ? '守在山上保護法正，先別衝下去。' : '敵人睡著了，衝下山打夏侯淵！';
    if (new_('dam')) return S.raft ? '水來了！坐著木筏去打龐德！' : E.damTiles(S, u).length ? '按「堆沙包」，讓水位快點滿！' : '站在高處，或走到沙包旁幫忙堆。';
    if (new_('cover')) return u.leader ? (E.canCover(S, u) ? '按「斷後」，讓追兵都轉向關羽。' : '跟在大家後面，擋住追兵。') : '別回頭，往最上面的山路口走。';
    if (new_('splash')) return E.canSplash(S, u) ? '旁邊有水缸，按「潑水」滅火！' : u.leader ? '避開火，往最上面的城門跑！' : '幫劉備開路，經過水缸記得潑水。';
    if (new_('guide')) return u.k === 'huangcy' ? (E.canGuide(S, u) ? '按「指路」，把附近的石頭按下去！' : '走在陸遜前面，等一下再指路。') : u.leader ? '跟著黃承彥，往最上面的出口走！' : '擋住石頭兵，別讓他們靠近陸遜。';
    if (new_('pit')) return boss.trap ? '孟獲掉下去了！快圍上去打！' : E.pitTiles(S, u).length ? '想想孟獲會走哪裡，按「挖坑」等他！' : '坑夠多了，站在坑後面引他過來。';
    if (new_('untie')) return boss.tied ? (E.untieTiles(S, u).length ? '按「鬆綁」，放他回去再來！' : '抓到孟獲了！走到他旁邊鬆綁。') : '集中打孟獲，大象先別理牠。';
    if (new_('dare')) return u.leader ? (E.dareTiles(S, u).length ? '按「叫陣」把人叫過來，叫完還能接著打！' : '先打身邊的人，打飛就能再動一次！') : '先把兒子們打弱，讓趙雲收尾。';
    if (new_('qin')) return u.leader
      ? (S.meter >= S.full - 4 && E.canCower(S, u) ? '快穿幫了，按「深呼吸」！' : E.canQin(S, u) ? '按「彈琴」，彈得越輕鬆越好！' : '坐回琴台上，才能彈琴。')
      : E.canSweep(S, u) ? '有人來偷看，按「掃地」趕走他！' : '守在城門口，別讓人靠近。';
    if (new_('twist')) return u.k === stage().only ? (E.canTwist(S, u) ? '敵人靠近了，按「扭舌頭」！' : '往最上面的出口走！') : '走在前面開路，別讓敵人圍住木牛。';
    if (new_('gift')) return S.lit
      ? '他嚇壞了，趁現在快打！'
      : E.fuseTiles(S, u).length
        ? '就是現在，按「點引線」！'
        : u.leader ? (E.isMad(boss) ? '他氣瘋了，等他走進山谷。' : E.giftTiles(S, u).length ? '按「送裙子」，氣死司馬懿！' : '走近一點，六格內才送得到。') : E.isMad(boss) ? '到火藥桶旁邊，等他走進山谷。' : '先去山谷口的火藥桶旁邊等。';
    if (new_('oil')) return E.oilTiles(S, u).length ? '按「添油」，讓燈繼續亮著。' : '大家分開站，每個人顧好身邊的燈。';
    if (new_('shed')) return u.leader
      ? (S.units.some((v) => v.side && v.hp > 0 && E.dist(u, v) <= 5) && E.canShed(S, u) ? '追兵來了，按「金蟬脫殼」！' : u.hid ? '他們找不到你，快往渡船跑！' : '往右上角的渡口跑，船過幾輪會來。')
      : '擋住追兵，別讓他們靠近曹操。';
    if (new_('flood') && E.gateTiles(S, u).length) return '旁邊就是水閘，按「開閘」放水！';
    if (new_('flood') && !S.flood) return '找到水閘放水，敵人會一個個跳槽。';
    if (new_('lift') && near.length) return '旁邊有東西可以搬！按「搬」試試看。';
    if (base && u.ki >= E.COST && !noSkill()) return '絕招要用兩點氣，現在可以放了！'; return '';
  }
  // 對自己用的特別行動：[圖示同名]
  const SELF = {
    cower: {
      can: 'canCower',
      label: () => stage().calm,
      note: () => `${stage().meter.name}－2`,
      go: () => ({ 裝傻: '抖起來！', 深呼吸: '吸——吐——', 喝茶: '咕嘟咕嘟！' }[stage().calm] || '噓——！'),
      text: () => ({ 裝傻: '抱頭發抖，曹操就會覺得你不是英雄。', 深呼吸: '用耳朵遮住臉，冷靜一下。', 喝茶: '灌一大壺茶，頭就不暈了。' }[stage().calm] || '低聲道歉，院子會安靜一點。') + `<strong>${stage().meter.name}減 2</strong>。`,
      no: '答錯只減 1'
    },
    feint: {
      can: 'canFeint',
      label: () => '詐敗',
      note: () => '引敵人',
      go: () => '假裝打輸！',
      text: () => `會追過來：<strong>${E.within(G.S, me(), 3).map((v) => v.name).join('、')}</strong>。之後還能再走一次！`,
      no: '答錯只能引兩格內的人'
    },
    nap: { can: 'canNap', label: () => '打呼', note: () => '阿斗', go: () => '呼嚕——！', text: () => `會睡著：<strong>${E.within(G.S, me(), 2).map((v) => v.name).join('、')}</strong>，少一回合。`, no: '答錯只有隔壁的人會睡' },
    roar: {
      can: 'canRoar',
      label: () => '大吼',
      note: () => `${E.within(G.S, me(), E.ROAR).length} 人聽到`,
      go: () => '吼——！',
      text: () => `會嚇退：<strong>${E.within(G.S, me(), E.ROAR).map((v) => v.name).join('、')}</strong>，「嚇破膽」加 <strong>${E.within(G.S, me(), E.ROAR).reduce((n, v) => n + (v.boss ? 2 : 1), 0)}</strong>。吼完要休息一回合。`,
      no: '答錯只有兩格內的人聽到'
    },
    turn: {
      can: 'canTurn',
      label: () => '掉頭',
      note: () => { const l = me().load || [0, 0]; return `另一邊 ${l[me().turned ? 0 : 1]}／${E.SIDE}`; },
      go: () => '掉頭！',
      text: () => '換另一邊朝外，空的那邊可以再插三捆箭。',
      no: '',
      free: true
    },
    drum: { can: 'canDrum', label: () => '擂鼓', note: () => '催他們射', go: () => '咚咚咚！', text: () => '五格內的敵人會<strong>更快輪到</strong>，箭就來得更快。', no: '答錯只會快一點點' },
    pray: { can: 'canPray', label: () => '作法', note: () => '借東風', go: () => '起風吧！', text: () => '在祭壇上轉圈圈，<strong>東風加 1</strong>。', no: '答錯只加半格' },
    launch: { can: 'canLaunch', icon: 'torch', label: () => '放火船', note: () => '就是現在', go: () => '出發！', text: () => '東風正強！把火船推出去，<strong>整排戰船都會燒起來</strong>。', no: '答錯只有五成機會點燃' },
    shed: {
      can: 'canShed',
      icon: () => ((me().shed || 0) ? 'shave' : 'shed'),
      label: () => '金蟬脫殼',
      note: () => ['丟紅袍', '割鬍子', '包旗子'][me().shed || 0],
      go: () => ['丟！', '喀嚓！', '包起來！'][me().shed || 0],
      text: () => ['把紅袍丟給身邊最耐打的隊友，敵人會改追他。', '割掉長鬍子，敵人就認不出來。', '用旗子包住臉，這是最後一招了。'][me().shed || 0] + '<strong>兩輪內敵人找不到曹操</strong>，但曹操一動手就會被認出來。',
      no: '答錯只能躲一輪'
    },
    probe: {
      can: 'canProbe',
      icon: () => (stage().grip ? 'toast' : 'doubt'),
      label: () => ({ 醉意: '敬酒', 疑心: '試探', 緊張: '嚇他', 慌張: '偷看' }[stage().meter.name] || '吵他'),
      note: () => stage().meter.name + '上升',
      go: () => ({ 醉意: '再來一杯！', 疑心: '你怕什麼？', 緊張: '請用茶！' }[stage().meter.name] || '大聲吵！'),
      text: () => `湊過去，<strong>${stage().meter.name}就會上升</strong>。滿格就贏！`,
      no: ''
    },
    leap: { can: 'canLeap', label: () => '飛躍', note: () => '跳過去', go: () => '跳！', text: () => '馬兒準備好了，一口氣跳過檀溪！', no: '' },
  };
  Object.assign(SELF, { // 第四卷
    grip: { can: 'canGrip', label: () => '牽手', note: () => '拉他走', go: () => '牽住！', text: () => '牽起魯肅的手，<strong>拉著他一起走</strong>。三回合後手會滑開，要再牽一次。', no: '答錯：兩回合就滑開' },
    wail: {
      can: 'canWail',
      label: () => '報名號',
      note: () => '嚇哭他們',
      go: () => '我是張遼！',
      text: () => `三格內的吳兵<strong>嚇到大哭，少一回合</strong>，還會讓路。這次會嚇到 <strong>${E.within(G.S, me(), E.WAIL).length} 人</strong>。`,
      no: '答錯：只嚇得到兩格內的人'
    },
    flag: {
      can: 'canFlag',
      label: () => (G.S.cheer < G.S.top ? '舉白旗' : '舉紅旗'),
      note: () => (G.S.cheer < G.S.top ? '讓他們等' : '黃忠出擊'),
      go: () => (G.S.cheer < G.S.top ? '先休息！' : '衝啊！'),
      text: () => (G.S.cheer < G.S.top ? '大家坐下吃點心，<strong>敵人想睡加 2</strong>。' : '黃忠<strong>馬上行動</strong>，下一擊<strong>威力加五成</strong>！'),
      get no() { return G.S.cheer < G.S.top ? '答錯只加 1' : '答錯：馬上行動，但威力不加'; }
    },
    cover: { can: 'canCover', label: () => '斷後', note: () => '擋住追兵', go: () => '你們先走。', text: () => '四格內的敵人都會<strong>轉向關羽</strong>，他受到的傷害減半，直到下次行動。', no: '答錯：只擋得住兩格內的人' },
    splash: { can: 'canSplash', label: () => '潑水', note: () => '滅火', go: () => '嘩啦——！', text: () => '把水缸整個掀起來，<strong>三格內的火全部熄滅</strong>，那些地方不會再燒。', no: '答錯：只滅得了兩格內的火' },
  });
  Object.assign(SELF, { // 第五卷
    guide: { can: 'canGuide', label: () => '指路', note: () => '石頭躺平', go: () => '往這邊走！', text: () => '三格內的石頭<strong>全部沉下去</strong>，再也不會升起來。之後要休息一回合。', no: '答錯：只按得到兩格內的石頭' },
    qin: { can: 'canQin', label: () => '彈琴', note: () => '起疑＋2', go: () => '叮——咚——', text: () => '笑著彈一首歌，司馬懿的<strong>起疑加 2</strong>。', no: '答錯：彈錯音，只加 1' },
    sweep: {
      can: 'canSweep',
      label: () => '掃地',
      note: () => `趕走 ${E.within(G.S, me(), E.SWEEP).length} 人`,
      go: () => '借過借過！',
      text: () => `會掃走：<strong>${E.within(G.S, me(), E.SWEEP).map((v) => v.name).join('、')}</strong>，暫時不敢來偷看。`,
      no: '答錯：只掃得到旁邊的人'
    },
    twist: {
      can: 'canTwist',
      label: () => '扭舌頭',
      note: () => '誰都推不動',
      go: () => '喀啦！',
      text: () => `木牛鎖在原地，<strong>不會受傷</strong>。兩格內的 <strong>${E.within(G.S, me(), E.TWIST).length} 個敵人</strong>會拚命推牛，少一回合。`,
      no: '答錯：只騙得到旁邊的人'
    },
  });
  const iconOf = (k, K) => (typeof K.icon === 'function' ? K.icon() : K.icon) || k;
  const TALKS = {
    plead: ['plead', '討人情', '關羽', '關羽摸著鬍子看你：「丞相，請回吧。」', '答對，關羽就會想起舊情！'],
    polite: ['grace', '讓招', '比風度', '黃忠拉著弓：「關將軍，您先請！」', '答對，就能說出最有禮貌的話！'],
    court: ['court', '說好話', '丈母娘', '吳國太瞇著眼：「耳朵大大的，過來說兩句！」', '答對，國太就會越看越滿意！']
  };
  const PICK = {
    pit: ['pitTiles', '要在哪裡挖坑？', '敵人走過去就會掉進去，自己人不會。', '那裡不能挖。'],
    untie: ['untieTiles', '要放誰？', '', '旁邊沒有綁著的人。'],
    dare: ['dareTiles', '要叫誰過來？', '他會跑到你面前，叫完還能接著打。', '他聽不到。'],
    gift: ['giftTiles', '要送給誰？', '', '太遠了，送不到。'],
    fuse: ['fuseTiles', '要點哪一桶？', '', '那裡沒有火藥桶。'],
    oil: ['oilTiles', '要照顧哪一盞燈？', '添過油，兩輪內不怕風吹。', '要站在燈旁邊。'],
    debate: ['debateTiles', '要跟誰舌戰？', '四格內的人都聽得見。站高一點，聲音更大。', '講不到那裡。'],
    ask: ['askTiles', '要盤問誰？', '問第二次，假鬍子就會掉下來。', '那裡沒有可疑的人。'],
    torch: ['torchTiles', '要燒哪座糧倉？', '點完火，假鬍子就會掉。', '旁邊要有糧倉才行。'],
    stack: ['stackTiles', '要疊到誰身上？', '踩上肩膀後，由下面那位帶著你一起行動。', '疊不上去。'],
    decoy: ['decoyTiles', '假人放哪裡？', '七格內的敵人會衝過來打它。', '那裡放不下。'],
    light: ['lightTiles', '要點哪個火盆？', '兩格內會變亮。', '要站在火盆旁邊。'],
    snuff: ['snuffTiles', '要吹熄哪一個？', '附近會變暗。', '要站在旁邊才吹得到。'],
    dam: ['damTiles', '要堆哪裡？', '水位會上升。', '要站在沙包旁邊。'],
    bluff: ['bluffTiles', '要騙誰？', '四格內的敵人都行，每人只會上當一次。', '騙不到那裡。'],
    gate: ['gateTiles', '要開哪個閘門？', '', '那裡沒有閘門。']
  };
  // 只在選定即時攻擊的落點後試算。答錯欄是假設有命中，蓄力技仍使用目前站位估算。
  function forecastHit(S, vs) {
    if (!G.quiz || !vs.length || !E.levels(S, { type: mode }, me()) || (mode === 'skill' && CLASSES[me().k].skill.charge)) return null;
    const simulate = (level) => E.rehearse(S, { type: mode, ...target, right: level >= 0, level: Math.max(0, level) });
    const variants = [0, 1, 2, -1].map(simulate), first = variants[0];
    const units = [...new Set([...vs, ...variants.flatMap((r) => r.list.map((h) => h.v))])];
    const rows = units.map((v) => {
      const outcomes = variants.map((r) => r.list.find((h) => h.v === v) || { hp: v.hp });
      const effect = (h) => h.tied ? '綁住' : h.stood ? '撐住' : !h.hp ? '打飛' : h.hp;
      const ally = v.side === me().side;
      return `<div class="hitrow${ally ? ' own' : ''}"><b>${ally ? '我方 ' : ''}${v.name} ${v.hp}${outcomes[0].soaked ? '・落水' : ''}</b>${outcomes.map((h) => `<span class="${h.hp ? '' : 'out'}">${effect(h)}</span>`).join('')}</div>`;
    }).join('');
    const count = first.list.filter((h) => !h.hp && h.v.side !== me().side).length;
    const hit = mode === 'attack' && first.list.find((h) => h.v === vs[0]);
    const title = [
      mode === 'attack' ? `預估扣 ${hit ? Math.max(0, hit.v.hp - hit.hp) : 0} 點` : '',
      count ? `預計打飛 ${count} 人` : '',
      first.chain > 1 ? `骨牌連撞 ${first.chain} 人` : ''
    ].filter(Boolean).join('・');
    return `${title ? `<strong class="impact">${title}（簡單題）</strong>` : ''}<div class="outlook"><div class="hitrow"><b>預估剩餘體力</b><span>簡單</span><span>普通</span><span>困難</span><span>答錯</span></div>${rows}</div>`;
  }
  function render() {
    if (!G || G.S.over) return; const S = G.S, u = me(), c = CLASSES[u.k], box = $('#cmd'); renderOrder(); goal(); card(shown === null ? u.id : shown);
    const m = {}; let html = ''; const back = (t) => `<div class="box">${t}</div><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
    if (!human()) { box.innerHTML = ''; F.setMarks({}); $('#tip').hidden = true; return; }
    if (mode === 'move') { m.move = E.reach(S, u).filter((p) => p.cost); html = back('選一個藍色格子'); }
    else if (mode === 'attack' || mode === 'skill') {
      m.range = mode === 'attack' ? E.attackTiles(S, u) : E.skillTiles(S, u);
      if (target) {
        const k = c.skill, vs = mode === 'attack' ? [E.unitAt(S, target.x, target.y)] : E.skillVictims(S, u, target.x, target.y);
        m.area = mode === 'attack' ? [target] : E.skillArea(S, u, target.x, target.y);
        const wreck = mode === 'skill'
          ? [...new Set(E.skillBreaks(S, u, target.x, target.y).map((p) => {
            const t = E.tile(S, p.x, p.y), T = TERRAIN[t.k];
            return `<div>${T.name} → <strong>${T.sturdy !== undefined && !t.worn ? '打壞，再一次就倒' : '打爛！'}</strong></div>`;
          }))]
          : [];
        let attackNote = '';
        const rows = vs.map((v) => {
          if (S.peace && v.side !== u.side) return `<div>${v.name} <strong>推開${mode === 'skill' && k.push > 1 ? '兩格' : '一格'}</strong></div>`;
          if (mode === 'skill' && k.charm) { const o = E.rivalOf(S, v); return `<div>${v.name} <strong>${o ? `吃醋，改打${o.name}` : '只會害羞，晚點行動'}</strong></div>`; }
          if (mode === 'skill' && k.heal) return `<div>${v.name} ${((f) => `<strong>恢復 ${f(true)}</strong>${G.quiz && f(true) !== f(false) ? `<span class="wrong">（答錯 ${f(false)}）</span>` : ''}`)((r) => Math.min(Math.round(k.heal * (G.quiz ? E.forceOf(S, u.side, r) : 1)), v.max - v.hp))}</div>`;
          if (mode === 'skill' && k.haste) return `<div>${v.name} <strong>接著行動</strong></div>`;
          const p = E.predict(S, u, v, mode === 'attack' ? 1 : k.power, mode === 'skill' && k.shape === 'area'),
            n = mode === 'skill' ? k.hits || 1 : 1,
            dmg = bite(p.dmg, v, true, n),
            bad = bite(p.dmg, v, false, n),
            text = line(v, Math.max(0, v.hp - dmg), Math.max(0, v.hp - bad));
          if (mode !== 'attack') return `<div>${text}</div>`;
          attackNote = `<small>${['正面', '側面，傷害加成', '背後，傷害大增'][p.side]}${p.dh ? `・${p.dh > 0 ? '居高臨下' : '仰攻不利'}` : ''}${G.quiz && p.hit < 100 ? `・答對必中，答錯命中 ${p.hit}%` : ''}${CLASSES[v.k].aloof && !E.tower(u) && S.units.some((o) => o.side === u.side && CLASSES[o.k].stack)
            ? '・沒疊羅漢，傷害減半'
            : ''}</small>${hint(E.perks(S, u, v))}`;
          return `<div class="fc">傷害 ${dmg}　命中 ${p.hit}%</div><div>${text}</div>${attackNote}`; }).join('');
        const preview = forecastHit(S, vs);
        const show = (preview ? preview + attackNote : mode === 'skill' && k.push && !S.peace && helps(target) ? domino(target) : rows)
          + (mode === 'skill' && k.power ? hint([...new Set(vs.flatMap((v) => E.perks(S, u, v, true, k.shape === 'area')))]) : '');
        html = `<div class="box">${mode === 'skill' ? `<h3>${k.name}</h3>` : ''}${show || (wreck.length ? '' : '<div>範圍內還沒有敵人。</div>')}${wreck.join('')}${mode === 'skill' && k.charge ? '<small>需要準備，敵人可能會走開。</small>' : ''}${preview ? '<small>答錯欄以命中計，未計隨機爆擊與格擋。</small>' : stake(vs.some((v) => v))}</div><button class="go" data-c="ok">${ic(mode === 'attack' ? 'attack' : 'sk-' + u.k)}<span>${mode === 'attack' ? (S.peace ? '推！' : '攻擊！') : '放絕招！'}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
      } else html = back(mode === 'skill' ? `<strong>${c.skill.name}</strong><small>${c.skill.text}</small>` : '選一個敵人');
    } else if (mode === 'taunt') {
      m.range = E.tauntTiles(S, u);
      if (target) {
        const v = E.unitAt(S, target.x, target.y);
        m.area = [target];
        html = `<div class="box"><div><strong>罵${v.name}</strong>，人稱「<strong>${CLASSES[v.k].title}</strong>」</div>${G.quiz ? '<small>答對題目，就能罵中他的痛處。</small>' : ''}</div>${G.quiz
          ? `<button class="go" data-c="ok">${ic('taunt')}<span>開罵！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
          : E.tauntLines(S, u, v).map((l, i) => `<button class="wide jeer" data-t="${i}">「${l.text}」</button>`).join('')
            + `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`}`;
      }
      else html = back('<strong>要罵誰？</strong><small>四格內的敵人都聽得見</small>');
    } else if (SELF[mode]) {
      const K = SELF[mode];
      m.area = [{ x: u.x, y: u.y }];
      if (['feint', 'nap', 'roar', 'drum'].includes(mode)) m.range = E.within(S, u, { feint: 3, nap: 2, roar: E.ROAR, drum: 5 }[mode]).map((v) => ({ x: v.x, y: v.y }));
      html = `<div class="box"><h3>${K.label()}</h3><div>${K.text()}</div>${mode === 'leap' || mode === 'probe' || K.free ? '' : stake()}</div><button class="go" data-c="ok">${ic(iconOf(mode, K))}<span>${K.go()}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
    } else if (mode === 'beg') {
      m.area = [{ x: u.x, y: u.y }];
      html = `<div class="box"><div><strong>馬兒在鬧脾氣，跟牠說什麼？</strong></div><small>${G.quiz ? '答對多一格心情，答錯只多半格。' : '說對多一格心情，說錯只多半格。'}</small></div>${G.quiz
        ? `<button class="go" data-c="ok">${ic('beg')}<span>拜託！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
        : E.bluffLines(S, u, u).map((l, i) => `<button class="wide jeer" data-t="${i}">「${l.text}」</button>`).join('') + `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`}`;
    } else if (mode === 'talk') {
      const T = TALKS[stage().talk.lines], v = E.talkTo(S, u);
      m.area = [{ x: v.x, y: v.y }];
      html = `<div class="box"><div><strong>${T[3]}</strong></div><small>${G.quiz ? '答對加 2，答錯加 1。' : '說得好加 2，說得怪怪的只加 1。'}</small></div>${G.quiz
        ? `<button class="go" data-c="ok">${ic(T[0])}<span>開口！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
        : E.bluffLines(S, u, v).map((l, i) => `<button class="wide jeer" data-t="${i}">「${l.text}」</button>`).join('') + `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`}`;
    } else if (mode === 'debate' && target) {
      const v = E.unitAt(S, target.x, target.y);
      m.range = E.debateTiles(S, u);
      m.area = [target];
      html = u.side
        ? `<div class="box"><h3>嗆${v.name}</h3><div>「${E.topicOf(u).q}」</div><small>會讓他丟面子</small></div><button class="go" data-c="ok">${ic('face')}<span>問倒他！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
        : `<div class="box"><div><strong>${v.name}問：「${E.topicOf(v).q}」</strong></div>${G.quiz ? '<small>答對題目，就能頂得他啞口無言。</small>' : ''}</div>${G.quiz
          ? `<button class="go" data-c="ok">${ic('face')}<span>頂回去！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
          : E.debateLines(S, u, v).map((l, i) => `<button class="wide jeer" data-t="${i}">「${l.text}」</button>`).join('')
            + `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`}`;
    } else if (mode === 'bluff' && target) {
      const v = E.unitAt(S, target.x, target.y);
      m.range = E.bluffTiles(S, u);
      m.area = [target];
      html = `<div class="box"><div><strong>${stage().explain ? '張飛瞪著你：「還有什麼話說？」' : `${v.name}問你：曹操在哪？`}</strong></div>${G.quiz ? `<small>${stage().explain ? '答對題目，他會停下來聽兩回合。' : '答對題目，就能把他騙走兩回合。'}</small>` : ''}</div>${G.quiz
        ? `<button class="go" data-c="ok">${ic(stage().explain ? 'explain' : 'bluff')}<span>${stage().explain ? '好好說！' : '騙他！'}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`
        : E.bluffLines(S, u, v).map((l, i) => `<button class="wide jeer" data-t="${i}">「${l.text}」</button>`).join('') + `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`}`;
    } else if (PICK[mode]) {
      const [list, ask1, ask2] = PICK[mode]; m.range = E[list](S, u);
      const NEW = {
        decoy: ['decoy', '擺假張飛', '敵人看到假人，就會<strong>離開城門衝過來打</strong>。', '站好！', '答錯：稻草綁得鬆，比較快倒'],
        light: ['light', '點火盆', '<strong>兩格內變亮</strong>，打站在亮處的人才會痛。', '點！', '答錯：只有五成機會點著'],
        snuff: ['cancel', '吹熄', '附近<strong>變暗</strong>。', '呼——！', ''],
        pit: ['pit', '挖坑', '敵人踩到就<strong>掉進去，少一回合</strong>。', '開挖！', '答錯：坑挖太淺，只會絆一下'],
        untie: ['untie', '放孟獲回去', '他會說「這次不算」，但是<strong>服氣加 1</strong>。', '鬆綁！', '答錯：話沒說好，只加半格'],
        dare: ['dare', '叫陣', '他會<strong>氣沖沖跑到你面前</strong>，打他更痛。叫完還能攻擊！', '過來！', '答錯：他過來了，但是沒生氣'],
        gift: ['gift', '送裙子', '粉紅色、有蝴蝶結。司馬懿會<strong>氣到直直衝過來</strong>。', '送出去！', '答錯：他慢慢走過來'],
        fuse: ['fuse', '點引線', '<strong>整個山谷燒起來</strong>，裡面的敵人都會受重傷，少一回合。', '點火！', '答錯：火比較小'],
        oil: ['oil', '添油', '燈會亮著，<strong>兩輪內風吹不熄</strong>。', '慢慢倒。', '答錯：燈亮了，但是風還吹得熄'],
        dam: ['dam', '堆沙包', '<strong>水位加 2</strong>，滿了就放水！', '嘿咻！', '答錯：水位只加 1']
      }[mode];
      if (target && NEW) {
        m.area = [target];
        html = `<div class="box"><h3>${NEW[1]}</h3><div>${NEW[2]}</div>${G.quiz && NEW[4] ? `<small>${NEW[4]}</small>` : ''}</div><button class="go" data-c="ok">${ic(NEW[0])}<span>${NEW[3]}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
      }
      else if (target) {
        const v = E.unitAt(S, target.x, target.y);
        m.area = [target];
        html = `<div class="box">${mode === 'stack'
          ? `<h3>疊到${v.name}身上</h3><div>變成 <strong>${E.tower(v) + 2} 層</strong>，攻擊加 ${(E.tower(v) + 1) * 5} 成</div><small>由${v.name}帶著一起行動</small>`
          : mode === 'ask'
            ? `<h3>盤問${v.name}</h3><div>${v.asked ? '第二次了，<strong>他一定露餡！</strong>' : '第一次會讓他矇混過去'}</div>`
            : mode === 'torch'
              ? `<h3>點火</h3><div>把這座糧倉<strong>燒光</strong>，旁邊也會著火</div>${u.guise ? '<small>假鬍子會掉，敵人就認得你了。</small>' : ''}${stake()}`
              : `<h3>打開水閘</h3><div>低處會淹水，敵方有一人<strong>跳槽</strong>過來</div><small>呂布的攻擊也會下降</small>`}</div><button class="go" data-c="ok">${ic(mode === 'ask' ? 'alert' : mode)}<span>${mode === 'stack' ? '疊上去！' : mode === 'ask' ? '口令！' : mode === 'torch' ? '點火！' : '放水！'}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
      }
      else html = back(`<strong>${ask1}</strong><small>${ask2}</small>`);
    } else if (mode === 'card') {
      const K = C.LIST[S.card], note = G.quiz ? '<small>答對才打得開。答錯卡還在，換下一位再試。</small>' : ''; m.area = E.targets(S).map((v) => ({ x: v.x, y: v.y }));
      if (K.pick === 'tile') { m.range = E.cardTiles(S); m.area = target ? [target] : []; }
      html = `<div class="box spell"><img src="assets/ui/card-${S.card}.webp" alt=""><div><h3>${K.name}</h3><div>${K.text}</div>${K.pick === 'tile' && !target ? '<strong>點一格黃色的地方。</strong>' : note}</div></div>${K.pick === 'dir'
        ? `<div class="faces wide">${facesFor().map(([d, s]) => `<button data-w="${d}" aria-label="往${['右下', '左下', '左上', '右上'][s]}吹">${ic('arrow', 'a' + s)}</button>`).join('')}</div><button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`
        : K.pick === 'tile' && !target
          ? `<button data-c="back" class="wide">${ic('cancel')}<span>取消</span></button>`
          : `<button class="go" data-c="ok">${ic('pouch')}<span>打開錦囊！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`}`;
    } else if (mode === 'shoot') {
      const L = E.shotLine(S);
      m.range = L.path;
      m.area = [L.to];
      html = `<div class="box"><h3>轅門射戟</h3><div>路線清空了，一箭定輸贏！</div>${G.quiz ? '<small>答對必中，答錯只有五成機會</small>' : ''}</div><button class="go" data-c="ok">${ic('shoot')}<span>射！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
    } else if (mode === 'lift') {
      m.range = E.liftTiles(S, u); const L = target && thing(target);
      if (L) {
        m.area = [target];
        html = `<div class="box"><h3>${L.name}</h3><div>${L.text}</div>${L.light ? '' : '<small>搬起來要花這次行動，下次輪到他再扔。</small>'}</div><button class="go" data-c="ok">${ic('lift')}<span>搬起來！</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
      }
      else html = back(c.grab && E.on(S, 'grab') ? '選要搬的東西，或要抓的人' : '選要搬的東西');
    } else if (mode === 'throw' || mode === 'toss') {
      const v = mode === 'toss' && S.units[grab]; m.range = v ? E.tossTiles(S, u, v) : E.throwTiles(S, u);
      if (target) {
        const P = v ? E.tossPlan(S, u, v, target.x, target.y) : E.throwPlan(S, u, target.x, target.y); m.area = v ? [target, P.land] : [...P.area, ...P.path];
        const eater = !v && u.carry === 'box' && E.unitAt(S, target.x, target.y), fans = !v && u.carry === 'box' && !eater ? AI.lured(S, target) : [];
        const extra = !v && u.carry === 'box'
          ? (eater
            ? `<div>${eater.name}吃掉它，<strong>體力 +${Math.min(BOX.heal, eater.max - eater.hp)}</strong></div>`
            : fans.length ? `<div>會引來：<strong>${fans.map((f) => f.name).join('、')}</strong></div>` : '<div>附近沒有嘴饞的黃巾小兵。</div>')
          : !v && LIFT[u.carry].push && !S.peace ? domino(target) : '';
        if (S.peace) P.hits.length = 0;
        html = `<div class="box"><h3>${v ? '丟出' + v.name : '扔' + held(u)}</h3>${extra
          || P.hits.map((h) => `<div${h.v.side === u.side ? ' class="own"' : ''}>${h.v.side === u.side ? '自己人 ' : ''}${line(h.v, Math.max(0, h.v.hp - bite(h.dmg, h.v)), Math.max(0, h.v.hp - bite(h.dmg, h.v, false)))}${!v && LIFT[u.carry].blind && h.v.hp > bite(h.dmg, h.v)
            ? (E.canBlind(h.v) ? '，少一回合' : '（這次蓋不住）')
            : ''}</div>`).join('')
          || `<div>${v ? '平安落地，不會受傷。' : '砸不到人，東西會放在那裡。'}</div>`}${!v && c.clumsy && u.carry !== 'box' ? '<small>他看不太清楚，可能會手滑。</small>' : ''}${graded({ type: mode, ...target, v: grab }) ? stake(P.hits.length > 0) : ''}</div><button class="go" data-c="ok">${ic(v ? 'grab' : 'throw')}<span>${v ? '丟出去！' : '扔！'}</span></button><button data-c="back">${ic('cancel')}<span>取消</span></button>`;
      } else html = back(v ? `<strong>要把${v.name}丟去哪裡？</strong><small>${TOSS.text}</small>` : `<strong>${held(u)}要砸哪裡？</strong><small>${u.hot ? '燙手！砸下去會燒起來，還會蔓延。' : LIFT[u.carry].text}</small>`);
    } else if (mode === 'face') {
      html = `<div class="box"><strong>${u.name}要面向哪裡？</strong></div><div class="faces wide">${facesFor().map(([d, s]) => `<button data-f="${d}" aria-pressed="${u.face === d}" aria-label="面向${['右下', '左下', '左上', '右上'][s]}">${ic('arrow', 'a' + s)}</button>`).join('')}</div>${S.moved && S.acted ? '' : `<button data-c="back" class="wide">${ic('undo')}<span>返回</span></button>`}`;
    } else {
      const lifts = S.acted ? [] : E.liftTiles(S, u), can = E.attackTiles(S, u).some((p) => { const v = E.unitAt(S, p.x, p.y); return v && v.side !== u.side; });
      const b = (cmd, icon, label, off, note = '', cls = '') => `<button data-c="${cmd}" class="act ${cls}" ${off ? 'disabled' : ''}>${ic(icon)}<span>${label}</span><small>${note}</small></button>`,
        why = noSkill();
      // 放不了的絕招變灰，按了只看說明
      html = (S.moved && !S.acted && S.prev ? b('undo', 'undo', '收回移動') : b('move', 'move', '移動', S.moved, S.moved ? '走過了' : ''))
        + (u.carry
          ? b('throw', 'throw', '扔', S.acted, S.acted ? '下次再扔' : held(u), S.acted ? '' : 'ready')
          : (stage().debate || c.boat ? '' : b('attack', S.peace ? 'sk-soldier' : 'attack', S.peace ? '推' : '攻擊', S.acted || !can, S.acted ? '行動過了' : can ? '' : '搆不到'))
        + (stage().debate && !c.skill.heal
          ? ''
          : b('skill', 'sk-' + u.k, c.skill.name, S.acted, S.acted ? '' : why || '絕招！', !why && !S.acted ? 'ready' : '').replace('<button', why && !S.acted ? '<button aria-disabled="true"' : '<button')))
        + (lifts.length
          ? b('lift', lifts.every((p) => E.unitAt(S, p.x, p.y)) ? 'grab' : 'lift', '搬', false, [...new Set(lifts.map((p) => (E.unitAt(S, p.x, p.y) ? '人' : thing(p).name)))].slice(0, 2).join('、'))
          : '')
        + (!stage().debate && !stage().river && E.tauntTiles(S, u).length && !S.acted ? b('taunt', 'taunt', '罵', false, '罵陣') : '')
        + (E.stackTiles(S, u).length && !S.acted ? b('stack', 'stack', '疊', false, '疊羅漢', 'ready') : '') + (E.tower(u) ? b('unstack', 'topple', '散', false, '下來') : '')
        + (E.bluffTiles(S, u).length && !S.acted ? b('bluff', stage().explain ? 'explain' : 'bluff', stage().explain ? '解釋' : '騙', false, stage().explain ? '跟張飛說' : '騙路', 'ready') : '')
          + (E.gateTiles(S, u).length && !S.acted && !u.carry ? b('gate', 'gate', '開閘', false, '放水', 'ready') : '')
        + (S.acted ? '' : Object.entries(SELF).filter(([k, K]) => E[K.can](S, u)).map(([k, K]) => b(k, iconOf(k, K), K.label(), false, K.note(), 'ready')).join(''))
        + (E.debateTiles(S, u).length && !S.acted ? b('debate', 'face', '舌戰', false, u.side ? '嗆他' : '頂回去', 'ready') : '')
          + (E.talkTo(S, u) && !S.acted ? b('talk', TALKS[stage().talk.lines][0], TALKS[stage().talk.lines][1], false, TALKS[stage().talk.lines][2], 'ready') : '')
        + (E.askTiles(S, u).length && !S.acted ? b('ask', 'alert', '盤問', false, '有點可疑', 'ready') : '')
          + (E.canBeg(S, u) && !S.acted ? b('beg', 'beg', '求馬', false, `心情 ${S.spur}／${E.NEED}`, 'ready') : '')
          + (E.torchTiles(S, u).length && !S.acted && !u.carry ? b('torch', 'torch', '點火', false, '燒糧倉', 'ready') : '')
        + (S.acted
          ? ''
          : [
            ['decoy', 'decoy', '擺假人', '引他出城'],
            ['light', 'light', '點火', '照亮附近'],
            ['snuff', 'cancel', '吹熄', '變暗'],
            ['dam', 'dam', '堆沙包', '水位上升'],
            ['pit', 'pit', '挖坑', '等他掉進去'],
            ['untie', 'untie', '鬆綁', '放他回去'],
            ['dare', 'dare', '叫陣', '叫他過來'],
            ['gift', 'gift', '送裙子', '氣死他'],
            ['fuse', 'fuse', '點引線', '燒山谷'],
            ['oil', 'oil', '添油', '讓燈亮著']
          ].filter(([k]) => E[k + 'Tiles'](S, u).length).map(([k, i, l, n]) => b(k, i, l, false, n, 'ready')).join(''))
        + (E.canShoot(S, u) && !S.acted ? b('shoot', 'shoot', '射戟', false, '就是現在', 'ready') : '')
        + (S.card && !S.spent
          ? b('card', 'card-' + S.card, '錦囊', false, E.cardWhy(S) ? '等一下' : '不佔行動', E.cardWhy(S) ? '' : 'ready').replace('<button', E.cardWhy(S) ? '<button aria-disabled="true"' : '<button')
          : '')
        + b('face', 'end', '結束回合');
      if (S.peace && E.shotLine(S)) { const L = E.shotLine(S); m.range = L.path.filter((p) => !L.bad.includes(p)); m.area = L.bad; }
    }
    box.innerHTML = `<div class="who ${u.side ? 'foe' : ''}">${pic(u)}<div><strong>${u.name}的回合<small class="joke">${E.broken(S, u.side) ? '大亂！攻防減半' : `「${c.title}」`}</small></strong>${vital(u)}${c.trait ? `<small class="trait">${c.trait.name}：${perk(u.k).tag}</small>` : ''}</div></div>`
      + html;
    const acts = box.querySelectorAll('.act').length;
    box.classList.toggle('five', acts === 5);
    box.classList.toggle('six', acts === 6);
    box.classList.toggle('many', acts > 6);
    box.style.setProperty('--n', acts);
    F.setMarks(m);
    const t = tutorial() || counsel();
    if (t) { clearTimeout(tipTimer); $('#tip').textContent = t; $('#tip').className = 'hint'; $('#tip').hidden = false; } else $('#tip').hidden = true;
    box.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => command(b.dataset.c); });
    box.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { target = { dir: +b.dataset.w }; fire(); }; });
    box.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => jeer(+b.dataset.t); });
    box.querySelectorAll('[data-f]').forEach((b) => { b.onclick = async () => { if (await act({ type: 'end', face: +b.dataset.f })) next(); }; });
  }
  // 會撞退的招式先預演一次，把骨牌、跌落、落水都列出來
  function domino(p) {
    const S = G.S,
      u = me(),
      g = graded({ type: mode, ...p }),
      r = E.rehearse(S, { type: mode, ...p, right: g || undefined }),
      bad = g ? E.rehearse(S, { type: mode, ...p, right: false }).list : [],
      miss = (v) => (g ? (bad.find((o) => o.v === v) || { hp: v.hp }).hp : undefined);
    return r.list.map((h) => `<div${h.v.side === u.side ? ' class="own"' : ''}>${h.v.side === u.side ? '自己人 ' : ''}${line(h.v, h.hp, miss(h.v))}${h.hp && h.soaked ? '，落湯雞' : ''}</div>`).join('')
      + (r.chain > 1 ? `<small>骨牌！連撞 ${r.chain} 人</small>` : '');
  }
  async function jeer(pick, right) {
    if (busy || (!target && mode !== 'beg' && mode !== 'talk')) return;
    if (await act({ type: ['bluff', 'beg', 'talk', 'debate'].includes(mode) ? mode : 'taunt', ...target, pick, right })) after();
  }
  async function command(c) {
    if (busy) return; const u = me(), why = c === 'skill' && noSkill(), k = CLASSES[u.k].skill; if (why) return tip(`${k.name}：${k.text}（${why}）`, 4500);
    if (c === 'card' && E.cardWhy(G.S)) return tip(`${C.LIST[G.S.card].name}：${C.LIST[G.S.card].text}（${E.cardWhy(G.S)}）`, 4500);
    if (c === 'back') { if (SELF[mode] || mode === 'beg' || mode === 'talk') mode = target = null; else if (target) target = null; else mode = mode === 'toss' ? 'lift' : null; return render(); }
    if (c === 'undo') { await act({ type: 'undo' }); return render(); }
    if (c === 'ok') return fire(); if (c === 'unstack') { await act({ type: 'unstack' }); return render(); }
    mode = c; target = null; if (c === 'lift') { const l = E.liftTiles(G.S, u); if (l.length === 1) return pickLift(l[0]); }
    if (c === 'shoot') target = E.shotLine(G.S).to; if (PICK[c]) { const l = E[PICK[c][0]](G.S, u); if (l.length === 1) target = l[0]; }
    if (c === 'taunt') { const l = E.tauntTiles(G.S, u); if (l.length === 1) { target = l[0]; shown = E.unitAt(G.S, l[0].x, l[0].y).id; } }
    if (c === 'skill' && CLASSES[u.k].skill.shape === 'self') target = { x: u.x, y: u.y };
    render();
  }
  function pickLift(p) { const v = E.unitAt(G.S, p.x, p.y); if (v) { mode = 'toss'; grab = v.id; target = null; } else target = p; render(); }
  async function fire() {
    if (mode === 'card') { // 錦囊：答對才打得開，不佔行動
      const t = run, a = { type: 'card', ...target };
      busy = true;
      if (G.quiz) { a.right = await quiz({ head: '答對，錦囊就打得開！', ok: '答對了，錦囊打開了！', no: '答錯了，錦囊打不開。卡片還在，換下一位再試。', go: '打開！' }); if (t !== run) return; }
      busy = false;
      if (await act(a)) after();
      return;
    }
    if (mode === 'taunt') { // 答題模式：答對才罵得中
      const t = run, v = E.unitAt(G.S, target.x, target.y), l = E.tauntLines(G.S, me(), v);
      busy = true;
      const ok = await quiz({ head: '答對，就能罵中痛處！', ok: '答對了，這句戳中痛處！', no: '答錯了，這句沒罵到重點。', go: '開罵' });
      if (t !== run) return;
      busy = false;
      return jeer(l.findIndex((o) => o.ok === ok), ok);
    }
    if (mode === 'bluff') {
      const t = run, l = E.bluffLines(G.S, me(), E.unitAt(G.S, target.x, target.y));
      busy = true;
      const ok = await quiz(stage().explain ? { head: '答對，張飛就聽得進去！', ok: '答對了，他聽進去了！', no: '答錯了，他更生氣了。', go: '開口' } : { head: '答對，就能騙走他！', ok: '答對了，他信了！', no: '答錯了，他起疑心了。', go: '開口' });
      if (t !== run) return;
      busy = false;
      return jeer(l.findIndex((o) => o.ok === ok), ok);
    }
    if (mode === 'talk' || (mode === 'debate' && !me().side)) {
      const t = run, d = mode === 'debate', v = d ? E.unitAt(G.S, target.x, target.y) : E.talkTo(G.S, me()), l = d ? E.debateLines(G.S, me(), v) : E.bluffLines(G.S, me(), v);
      busy = true;
      const ok = await quiz(d ? { head: `答對，就能頂倒${v.name}！`, ok: '答對了，他說不出話來！', no: '答錯了，越描越黑。', go: '開口' } : { head: TALKS[stage().talk.lines][4], ok: '答對了，這句說得漂亮！', no: '答錯了，這句聽起來怪怪的。', go: '開口' });
      if (t !== run) return;
      busy = false;
      return jeer(l.findIndex((o) => o.ok === ok), ok);
    }
    if (mode === 'beg') {
      const t = run, l = E.bluffLines(G.S, me(), me());
      busy = true;
      const ok = await quiz({ head: '答對，馬兒就會心動！', ok: '答對了，馬兒眼睛亮了！', no: '答錯了，馬翻了一個白眼。', go: '開口' });
      if (t !== run) return;
      busy = false;
      return jeer(l.findIndex((o) => o.ok === ok), ok);
    }
    const a = { type: mode, ...target, ...(mode === 'toss' ? { v: grab } : {}) }, token = run; if (mode === 'skill' && !CLASSES[me().k].skill.charge && !helps(a)) return tip('範圍內沒有對象。');
    if (graded(a)) {
      busy = true;
      const K = SELF[mode];
      a.right = await quiz(K || mode === 'torch' ? { head: '答對，效果全開！', ok: '答對了，效果全開！', no: K ? `${K.no}。` : '答錯了，火不一定點得起來。', go: '出手！' } : {}, a);
      if (token !== run) return;
      busy = false;
    }
    if (await act(a)) after();
  }
  async function after() {
    if (G.S.over) return finish();
    if (E.riding(me()) || me().safe || G.S.fell) { if (await act({ type: 'end' })) next(); return; }
    target = null;
    mode = G.S.moved && G.S.acted ? 'face' : mode === 'lift' && !G.S.acted ? 'throw' : null;
    shown = me().id;
    render();
  }
  async function onTile(p) {
    if (!G || busy || G.S.over || !$('#modal').hidden || !$('#talk').hidden) return; const S = G.S, v = E.unitAt(S, p.x, p.y); if (!human()) { if (v) card(v.id); return; } Snd.fx('tap');
    const u = me(), hit = (l) => l.some((q) => q.x === p.x && q.y === p.y);
    if (mode === 'move') { if (hit(E.reach(S, u).filter((q) => q.cost))) { if (await act({ type: 'move', x: p.x, y: p.y })) after(); } else tip('走不到那裡。'); return; }
    if (mode === 'attack') {
      if (v && v.side !== u.side && hit(E.attackTiles(S, u))) { if (target && target.x === p.x && target.y === p.y) return fire(); target = p; shown = v.id; render(); } else tip('那裡沒有可以打的敵人。');
      return;
    }
    if (mode === 'skill') {
      if (CLASSES[u.k].skill.shape === 'self') return;
      if (hit(E.skillTiles(S, u))) {
        if (CLASSES[u.k].skill.heal && !helps(p)) return tip(v && v.side === u.side ? '他的體力是滿的。' : '那裡沒有自己人。');
        if (target && target.x === p.x && target.y === p.y) return fire();
        target = p;
        render();
      }
        else tip('放不到那裡。');
      return;
    }
    if (mode === 'taunt') { if (hit(E.tauntTiles(S, u))) { target = p; shown = v.id; render(); } else tip(v && v.heard ? '他聽膩了，罵不動。' : '那裡沒有罵得到的敵人。'); return; }
    if (PICK[mode]) {
      if (hit(E[PICK[mode][0]](S, u))) { if (mode !== 'bluff' && !(mode === 'debate' && !u.side) && target && target.x === p.x && target.y === p.y) return fire(); target = p; render(); }
        else tip(PICK[mode][3]);
      return;
    }
    if (mode === 'card') {
      if (C.LIST[S.card].pick !== 'tile') return;
      if (!hit(E.cardTiles(S))) return tip('那裡不能放。');
      if (target && target.x === p.x && target.y === p.y) return fire();
      target = p;
      render();
      return;
    }
    if (mode === 'shoot' || mode === 'beg' || mode === 'talk') return; if (SELF[mode]) { if (p.x === u.x && p.y === u.y) fire(); return; }
    if (mode === 'lift') { if (target && target.x === p.x && target.y === p.y) return fire(); if (hit(E.liftTiles(S, u))) pickLift(p); else tip('那個搬不動。'); return; }
    if (mode === 'throw' || mode === 'toss') {
      if (hit(mode === 'toss' ? E.tossTiles(S, u, S.units[grab]) : E.throwTiles(S, u))) { if (target && target.x === p.x && target.y === p.y) return fire(); target = p; render(); } else tip('丟不到那裡。');
      return;
    }
    if (v) { shown = v.id; card(v.id); if (v.side !== u.side) F.setMarks({ range: E.reach(S, v) }); else F.setMarks({}); } else { shown = u.id; render(); }
  }
  function onHover(p) { if (!G || busy || G.S.over || !G.S.units) return; const v = p && E.unitAt(G.S, p.x, p.y); card(v ? v.id : shown === null ? me().id : shown); }

  $('#tl').onclick = () => { F.rotate(-1); if (G && !busy) render(); };
  $('#tr').onclick = () => { F.rotate(1); if (G && !busy) render(); };
  $('#zi').onclick = () => F.zoom(1.25);
  $('#zo').onclick = () => F.zoom(0.8);
  $('#mn').onclick = async () => {
    if (!$('#modal').hidden || !G || G.S.over) return;
    const v = await ask(`<h2>先喘口氣</h2>${syncPanel}<p><strong>軍師提醒　</strong>${briefing()}</p>${report(starsOf(G.S.stage))}<div class="row"><button class="go" data-v="x">${ic('resume')}<span>繼續打</span></button><button data-v="how">${ic('how')}<span>怎麼玩</span></button><button data-v="sound">${ic('noise')}<span>聲音</span></button><button data-v="menu">${ic('home')}<span>回選單</span></button></div>`);
    if (v === 'how') how();
    if (v === 'sound') sound();
    if (v === 'menu') menu();
  };
  // 游標靠近左下角時，資訊卡讓到左上
  $('#field').addEventListener('pointermove', (e) => $('#card').classList.toggle('up', e.clientX < 320 && e.clientY > innerHeight - 190));
  // 不取代原來的答題視窗。用獨立的模態對話框攔住後續操作。
  let closing = null;
  A.bell.pause = async () => {
    closing = document.createElement('dialog');
    closing.id = 'dismissal';
    closing.setAttribute('aria-labelledby', 'dismissTitle');
    closing.innerHTML = `<h2 id="dismissTitle">老師提醒，準備下課</h2><p role="status">正在保存進度，請先別關閉平板。</p><small></small><button hidden type="button"></button>`;
    closing.oncancel = (e) => e.preventDefault();
    document.body.append(closing);
    // 已交卷的行動先結算。E.act 在第一個動畫前就已完整更新戰場。
    if ($('#sheet .qr') && $('#sheet .go')) {
      $('#sheet .go').click();
      closing.showModal();
      await wait(0);
    } else closing.showModal();
    run++; busy = true;
    if (G && !G.S.over) {
      store.set(SAVE, beforeQuestion ? JSON.parse(beforeQuestion) : G);
      closing.querySelector('small').textContent = beforeQuestion ? '尚未送出的題目不計分，下次從出題前繼續。' : '下次用同一個帳號登入，按「繼續」接著玩。';
    }
    F.setCovered(true);
  };
  A.bell.show = (state) => {
    const text = {
      sending: '正在核對雲端進度，請先別關閉平板。',
      waiting: '尚未存好，請保持連線。系統會自動重試。',
      mismatch: '雲端進度不同，請留在這個畫面，告訴老師。',
      storage: '裝置儲存失敗，請保留畫面並告訴老師。',
      expired: '登入已過期，請在原裝置重新登入同一個帳號。',
      safe: '已安全存檔，可以關閉平板。',
    };
    closing.dataset.state = state;
    closing.querySelector('[role=status]').textContent = text[state];
    const btn = closing.querySelector('button');
    btn.hidden = state === 'sending' || state === 'storage';
    btn.textContent = state === 'safe' ? '登出帳號' : state === 'expired' ? '重新登入' : '立即重試';
    btn.onclick = async () => {
      if (state === 'expired') return A.leave();
      if (state !== 'safe') return A.bell.check();
      btn.disabled = true;
      try { await A.logout(); } catch { btn.textContent = '登出失敗，再試一次'; }
      btn.disabled = false;
    };
  };
  A.bell.release = () => { skip.set(true); location.reload(); };
  F.init($('#field'), onTile, onHover, panic, {
    trait: firstTrait,
    odd: firstOdd,
    meter: () => goal(),
    hp: (v) => {
      const el = $('#card');
      if (el.hidden || +el.dataset.id !== v.id) return;
      el.querySelector('.hp i').style.width = `${(v.hp / v.max) * 100}%`;
      el.querySelector('.hp b').textContent = `${v.hp}／${v.max}`;
      if (!v.hp || !v.side) goal();
    }
  });
  if (skip.get()) { skip.set(false); menu(); } else cover();
  KC.debug = { get G() { return G; }, get busy() { return busy; }, onTile };
  A.boot();
})();
