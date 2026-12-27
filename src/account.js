// 登入狀態與進度同步。沒登入時存檔用原本的鍵；登入後每個帳號各有一份，共用平板不會混在一起。
(function () {
  const KC = (globalThis.KC = globalThis.KC || {}), WHO = 'sgxz-who', KEYS = ['done', 'learned', 'opt', 'save', 'bank', 'stars', 'wrong', 'cards', 'asks', 'hard'], WAIT = 20000, BIG = 800000;
  // 裝置空間滿了寫不進去時，先放在記憶體（held），照樣能玩、能送上雲端；關掉分頁才會不見
  const held = new Map(), raw = {
    get(k) { try { return JSON.parse(held.has(k) ? held.get(k) : localStorage.getItem(k)); } catch { return null; } },
    set(k, v) {
      const gone = v === null || v === undefined;
      held.delete(k);
      try { if (gone) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { held.set(k, JSON.stringify(gone ? null : v)); }
    },
  };
  const union = (a, b) => [...new Set([...(a || []), ...(b || [])])], X = KC.extras, JOIN = { done: union, learned: union, stars: X.mergeStars, wrong: X.mergeWrong, cards: KC.cards.merge, asks: X.mergeAsks, hard: union };
  // 兩邊合起來、不會倒退的進度
  let who = raw.get(WHO), timer = 0, flying = null, edits = 0; // who：{ key, name, role }
  const A = (KC.account = { ready: false, online: false, mustChange: false, note: '', onchange() {} });
  Object.defineProperty(A, 'who', { get: () => who });
  A.at = (k) => (who ? k.replace('sgxz-', `sgxz@${who.key.slice(0, 16)}-`) : k);
  A.read = (k) => raw.get(A.at(k)); A.write = (k, v) => { raw.set(A.at(k), v); A.changed(k); };
  // 題庫很大：裝置放不下就整份不收，維持原來的，也不能標成待上傳
  A.keep = (k, v) => {
    const key = A.at(k), old = held.get(key);
    raw.set(key, v);
    if (!held.has(key)) { A.changed(k); return true; }
    if (old === undefined) held.delete(key); else held.set(key, old);
    return false;
  };
  Object.defineProperty(A, 'storageError', { get: () => [...KEYS, 'dirty'].some((k) => held.has(at(k))) });
  // 平板的時鐘可能不準：用伺服器的時間校正
  let skew = 0; A.now = () => Date.now() + skew;
  function mend() {
    const l = raw.get(at('wrong')), max = A.now() + 12 * 3600000;
    if (Array.isArray(l) && l.some((e) => e.t > max)) raw.set(at('wrong'), l.map((e) => (e.t > max ? { ...e, t: max } : e)));
  }
  // 時鐘太快時記下的未來時間，雲端不收
  const at = (k) => A.at('sgxz-' + k), dirty = () => raw.get(at('dirty')) || {};

  async function api(op, body = {}, extra) {
    let res;
    try {
      res = await fetch('/api/' + op, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-KingdomChess': '1' },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        ...extra
      });
    } catch { throw Object.assign(Error('連線中斷，請再試一次。'), { status: 0 }); }
    const now = Number(res.headers.get('x-now')); if (now) skew = now - Date.now();
    if (!(res.headers.get('content-type') || '').includes('application/json')) throw Object.assign(Error('這裡沒有帳號服務，請用正式網站登入。'), {
      status: res.status >= 500 || [401, 408, 409, 429].includes(res.status) ? res.status : -1
    });
    const o = await res.json(); if (!res.ok) throw Object.assign(Error(o.error || '暫時無法使用，請再試一次。'), { status: res.status }); return o;
  }
  // 本機存檔一有變動就記下來，隔一會兒送出；沒送成的留著，下次再送
  let retries = 0, retryAt = 0, sending = false;
  A.onsync = () => {};
  A.status = () => {
    if (!who) return A.storageError ? 'storage' : 'guest';
    if (A.expired) return 'expired';
    if (sending) return 'sending';
    if (!Object.keys(dirty()).length) return A.note === '還沒同步' ? 'unknown' : 'saved';
    if (A.storageError) return 'storage'; // 裝置和雲端都還沒存到
    return retryAt ? 'retry' : A.note === '還沒同步' ? 'failed' : 'pending';
  };
  function cancelTimer() { clearTimeout(timer); timer = retryAt = 0; }
  function schedule(ms, retry = false) {
    cancelTimer();
    if (retry) retryAt = Date.now() + ms;
    timer = setTimeout(() => {
      timer = retryAt = 0;
      A.flush().catch(() => {});
    }, ms);
  }
  // 只重試暫時性錯誤，讓不同裝置錯開重送，避免同一秒再塞車。
  function failed(e) {
    if (e.status === 401 || e.status === 409) {
      cancelTimer(); A.expired = true; A.note = '請重新登入';
    } else {
      A.note = '還沒同步';
      if (Object.keys(dirty()).length && (!e.status || [408, 429].includes(e.status) || e.status >= 500)) {
        const base = Math.min(30000, 2000 * 2 ** Math.min(retries++, 4));
        schedule(base + Math.floor(Math.random() * 1000), true);
      }
    }
    A.onchange();
  }
  A.changed = (k) => {
    k = k.replace('sgxz-', '');
    if (!who || !KEYS.includes(k)) return;
    raw.set(at('dirty'), { ...dirty(), [k]: ++edits + ':' + Date.now() });
    if (A.expired || retryAt) return;
    if (A.storageError) schedule(1000); else if (!timer) schedule(WAIT);
  };
  // 裝置存不下就趕快送雲端
  function take(cloud) { // 雲端的進度放進本機；本機還沒送出的優先
    const d = dirty(); let news = false;
    for (const k of KEYS) {
      const mine = raw.get(at(k));
      let v = cloud[k];
      if (JOIN[k]) v = JOIN[k](mine, v); else if (d[k] || (k === 'bank' && mine && new Blob([JSON.stringify(mine)]).size > BIG)) continue;
      if (JSON.stringify(v ?? null) === JSON.stringify(mine ?? (JOIN[k] ? JOIN[k]() : null))) continue;
      raw.set(at(k), v);
      news = true;
    }
    return news;
  }
  async function sync(extra) {
    mend();
    const mine = who, d = dirty(), put = {};
    for (const k in d) { const v = raw.get(at(k)); if (k === 'bank' && new Blob([JSON.stringify(v)]).size > BIG) { A.note = '題庫太大，只存在這台'; continue; } put[k] = v; }
    sending = true; A.onsync();
    let cloud;
    try { cloud = await api('progress', { key: mine.key, put, watch: who.role === 'student' && !!A.bell.pause }, extra); }
    catch (e) {
      if (who !== mine) return false;
      failed(e);
      if (A.expired) return false;
      throw e;
    } finally { sending = false; }
    retries = 0;
    if (who !== mine) return false;
    if (cloud.bell !== undefined) A.bell.heard(cloud.bell); const now = dirty(); for (const k in d) if (now[k] === d[k]) delete now[k]; raw.set(at('dirty'), Object.keys(now).length ? now : null);
    A.online = true;
    if (A.note === '還沒同步') A.note = ''; const news = take(cloud); A.onchange(news); return news;
  }
  // 前一筆仍在傳送時先等它完成，再讀最新的 dirty，不讓舊回應抹掉過關進度。
  A.flush = async (extra) => {
    const mine = who;
    while (flying) await flying.catch(() => {});
    if (!who || who !== mine || A.expired || !Object.keys(dirty()).length) return;
    cancelTimer();
    flying = sync(extra);
    try { await flying; } finally { flying = null; A.onsync(); }
  };
  // 登入過期或換人：打到一半先不打斷，回到選單才重新整理
  const leave = (A.leave = () => { cancelTimer(); who = null; raw.set(WHO, null); location.reload(); });
  async function enter(user) { // 換到這個帳號的進度，再重新載入畫面
    if (user.mustChange) { A.mustChange = true; return 'change'; }
    who = { key: user.key, name: user.name, role: user.role };
    raw.set(WHO, who);
    if (held.has(WHO) || (raw.get(WHO) || {}).key !== who.key) { held.delete(WHO); who = null; throw Error('這個瀏覽器不能存檔，沒辦法登入。'); }
    // 不然會一直重新整理
    try { await sync(); } catch { /* 重新載入後會再試 */ } location.reload(); return 'ok';
  }
  A.login = async (username, password) => enter(await api('login', { username, password }));
  A.password = async (currentPassword, password) => { await api('password', { currentPassword, password }); A.mustChange = false; return enter(await api('me')); };
  A.logout = async (force) => { // 回傳 false：還有進度沒送出
    if (who && !force) { cancelTimer(); try { await A.flush(); } catch { return false; } if (!who) return true; }
    await api('logout'); if (who && !Object.keys(dirty()).length) KEYS.forEach((k) => raw.set(at(k), null)); leave(); return true;
  };
  // 老師發布的全校題庫：整台共用一份，登入後才拿來用。版本沒變就不重新下載
  let school = raw.get('sgxz-school') || { version: '' }, asked = 0; const keepSchool = (b) => { school = b; raw.set('sgxz-school', b); };
  A.school = {
    get bank() { return who && school.list ? school : null; }, get info() { return school; }, get teacher() { return !!who && who.role === 'teacher' && A.online; },
    async refresh(force) {
      if (!who || !A.online || A.expired || (!force && Date.now() - asked < 300000)) return false;
      asked = Date.now();
      const b = await api('bank', { action: 'get', version: school.version }, { signal: AbortSignal.timeout(60000) });
      if (b.version === school.version) return false;
      keepSchool(b);
      return true;
    },
    async publish(list, only) { const b = await api('bank', { action: 'publish', version: school.version, list, only }, { signal: AbortSignal.timeout(60000) }); keepSchool({ ...b, list, only }); },
    async recall() { keepSchool(await api('bank', { action: 'recall', version: school.version })); },
  };
  A.klass = { get: (cls, qs) => api('class', { action: 'get', cls, qs }), clear: () => api('class', { action: 'clear' }) }; // 老師看全班狀況
  // 老師只操作選定班級。學生的班級和身分由伺服器決定。
  A.klass.bell = (action, cls, id) => api('bell', { action, cls, id });
  let paused = false, bellId = null, checked = false, checking = false, bellTimer = 0;
  const later = (ms) => {
    clearTimeout(bellTimer);
    bellTimer = setTimeout(() => A.bell.check(), ms);
  };
  // 平時 20～25 秒問一次；存檔的回應會順便帶回通知，剛存過就不用另外問，省雲端用量
  const quiet = () => 20000 + Math.random() * 5000, away = () => typeof document !== 'undefined' && document.hidden;
  A.bell = {
    heard(id) { if (!checking) later(id || bellId ? 0 : quiet()); },
    // ui.js 接手暫停與提示，沒有畫面的測試可自行指定回呼。
    pause: null, show() {}, release() {},
    async check() {
      if (!who || who.role !== 'student' || !A.bell.pause || checking || A.expired) return;
      if (away() && !bellId) return later(quiet()); // 畫面沒打開就先不問，回到遊戲會馬上問
      if (!bellId && A.status() === 'pending') { later(quiet()); await A.flush().catch(() => {}); return; } // 剛好有進度要存，存檔和問通知併成一次
      const mine = who;
      checking = true;
      let next = quiet();
      try {
        const { id } = await api('bell', { action: 'poll', key: mine.key });
        if (mine !== who) return;
        if (!id) {
          if (bellId) {
            // 遲到的通知已結束也要先嘗試送出，不能把離線進度丟掉。
            await A.flush();
            if (A.status() !== 'saved') throw Error('進度尚未送出');
            bellId = null; paused = checked = false; A.bell.release();
          }
          return;
        }
        if (bellId !== id) {
          bellId = id; checked = false;
        }
        if (!paused) {
          await A.bell.pause();
          paused = true;
        }
        if (checked && A.status() === 'saved') return;
        checked = false;
        A.bell.show('sending');
        await A.flush();
        if (mine !== who) return;
        if (A.status() !== 'saved') throw Error('進度尚未送出');
        const expected = {};
        for (const [k, empty] of Object.entries({ save: null, done: [], stars: {}, wrong: [], learned: [], cards: KC.cards.fresh(), asks: [], hard: [] })) {
          expected[k] = raw.get(at(k)) ?? empty;
        }
        const result = await api('progress', { key: mine.key, bell: id, expected });
        if (mine !== who) return;
        if (result.id !== id || !result.verified || A.status() !== 'saved') throw Error('等待核對');
        checked = true;
        A.bell.show('safe');
      } catch (e) {
        if (mine !== who) return;
        if (bellId && !checked) {
          next = 2500 + Math.random() * 1000;
          const expired = A.expired || [401, 409].includes(e.status);
          A.bell.show(expired ? 'expired' : A.storageError ? 'storage' : e.status === 412 ? 'mismatch' : 'waiting');
        }
      } finally {
        if (bellId && checked) next = 8000 + Math.random() * 2000; // 等老師解除時問勤一點，解除後才能早點繼續玩
        checking = false;
        if (mine === who && !A.expired) later(next);
      }
    },
  };
  A.boot = async () => {
    let user; try { user = await api('me'); } catch (e) { A.ready = true; A.online = e.status !== -1; if (who) failed(e); else A.onchange(); return; }
    A.ready = A.online = true; A.mustChange = !!user.mustChange;
    if (!user.role || user.mustChange) { if (who) return leave(); A.onchange(); return; }
    if (!who || who.key !== user.key) return void enter(user).catch((e) => { A.note = e.message; A.onchange(); });
    try { flying = sync(); await flying; } catch { /* 狀態已標示 */ } finally { flying = null; A.onsync(); }
    A.school.refresh(true).catch(() => { /* 先用上次的題庫 */ });
    if (who?.role === 'student') A.bell.check();
  };
  if (typeof document === 'undefined') return;
  addEventListener('storage', (e) => { if (e.key === WHO) location.reload(); }); // 另一個分頁換了帳號
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') A.flush({ keepalive: true }).catch(() => A.flush()).catch(() => {}); });
  addEventListener('online', () => { if (who) { A.flush().catch(() => {}); A.bell.check(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) A.bell.check(); });
})();
