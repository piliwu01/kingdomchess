// 在瀏覽器裡用真正的按鈕與格子自動打完一關（開發用，不進遊戲本體）。
// 用法：載入 coach.js 與本檔後，KC.autoplay({ rate: 答對率, slow: false }) 會一直按到出現結算。
(function () {
  const KC = globalThis.KC, $ = (s) => document.querySelector(s), log = [], sleep = (n) => new Promise((r) => setTimeout(r, n));
  const until = async (f, name) => { for (let i = 0; i < 60000; i++) { const v = f(); if (v) return v; await sleep(20); } throw Error('等不到：' + name); };
  const shown = (s) => { const e = $(s); return e && !e.hidden ? e : null; };
  async function popups(rate, stat) { // 處理對話、小卡、答題；回傳 true 表示已結算
    for (let i = 0; i < 400; i++) {
      if (shown('#talk')) { ($('#talk .skip') || $('#talk')).click(); await sleep(30); continue; }
      if (!shown('#modal')) return false;
      const big = $('#sheet .big'); if (big) return true;
      const hand = [...document.querySelectorAll('#sheet .hand [data-v]')]; if (hand.length && KC.takeCard) { (hand.find((b) => b.dataset.v === KC.takeCard) || hand[Math.floor(Math.random() * hand.length)]).click(); await sleep(30); continue; } // KC.takeCard = 卡名或 true（隨機）：帶錦囊卡上場
      const mode = $('#sheet [data-v="hard"]'); if (mode) { (KC.takeHard ? mode : $('#sheet [data-v="easy"]')).click(); await sleep(30); continue; } // KC.takeHard = true：三星關卡改打挑戰版
      const opts = [...document.querySelectorAll('#sheet .opts [data-v]:not([disabled])')];
      if (opts.length) { stat.asked++; const q = $('#sheet').textContent, l = [...KC.questions.builtin, ...((JSON.parse(localStorage.getItem(KC.account.at('sgxz-bank'))) || {}).list || [])].find((o) => q.includes(o.q) && o.options.every((x) => q.includes(KC.questions.bare(x)))); const right = Math.random() < rate; (opts.find((b) => l && (+b.dataset.v === l.answer) === right) || opts[0]).click(); } else { const go = $('#sheet .go'); if (go) go.click(); }
      await sleep(30);
    } throw Error('小卡關不掉：' + $('#sheet').textContent.slice(0, 60));
  }
  const cmd = async (c) => (await until(() => $(`#cmd [data-c="${c}"]:not([disabled])`), '按鈕 ' + c + '｜' + $('#cmd').textContent.slice(0, 80))).click();
  KC.autoplay = async function ({ rate = 0.7, max = 400, each } = {}) {
    const stat = { asked: 0, used: {}, turns: 0 }, G = () => KC.debug.G, idle = () => !KC.debug.busy && !shown('#modal') && !shown('#talk') && $('#cmd').children.length > 0;
    while (stat.turns++ < max) {
      await until(() => shown('#modal') || shown('#talk') || (idle() && KC.engine.active(G().S).side === 0 && !KC.engine.isMad(KC.engine.active(G().S))), '我方回合'); if (await popups(rate, stat)) break; if (!idle()) continue;
      const S = G().S, me = S.active, turns = G().turns; let list = KC.coach.plan(S);
      if (KC.takeCard && S.card && !S.spent && !S.moved && !S.acted && S.round >= 2 && !KC.engine.cardWhy(S) && $('#cmd [data-c="card"]')) {
        const k = S.card, dir = KC.cards.LIST[k].pick; await cmd('card'); await sleep(20); if (dir === 'tile') { const l = KC.engine.cardTiles(S); if (!l.length) throw Error('沒有格子可放：' + k); KC.debug.onTile(l[Math.floor(Math.random() * l.length)]); await sleep(20); } if (dir === 'dir') $(`#cmd [data-w="${Math.floor(Math.random() * 4)}"]`).click(); else await cmd('ok');
        for (;;) { await sleep(20); if (shown('#modal') || shown('#talk')) { if (await popups(rate, stat)) return done(); continue; } if (!KC.debug.busy) break; } if (S.spent) stat.spell = k; if (S.over || S.active !== me) continue; list = KC.coach.plan(S);
      }
      for (const a of list) {
        if (G().S.over || G().turns !== turns || G().S.active !== me) break; if (each) await each(a, S);
        stat.used[a.type] = (stat.used[a.type] || 0) + 1;
        if (a.type === 'end') { if (!$('#cmd [data-f]')) await cmd('face'); (await until(() => $(`#cmd [data-f="${a.face ?? S.units[me].face}"]`), '面向')).click(); }
        else if (a.type === 'move') { await cmd('move'); KC.debug.onTile(a); }
        else if (a.type === 'lift') { await cmd('lift'); KC.debug.onTile(a); await sleep(20); if ($('#cmd [data-c="ok"]') && !S.units[me].carry && !KC.debug.busy) $('#cmd [data-c="ok"]').click(); }
        else if (a.type === 'toss') { await cmd('lift'); KC.debug.onTile(S.units[a.v]); await sleep(20); KC.debug.onTile(a); await sleep(20); await cmd('ok'); }
        else if (['cower', 'feint', 'nap', 'leap', 'roar', 'turn', 'drum', 'pray', 'launch', 'shed', 'grip', 'wail', 'flag', 'cover', 'splash', 'guide', 'qin', 'sweep', 'twist'].includes(a.type)) { await cmd(a.type); await cmd('ok'); }
        else if (a.type === 'beg' || a.type === 'talk') { await cmd(a.type); await sleep(20); const t = $(`#cmd [data-t="${a.pick}"]`); if (t) t.click(); else await cmd('ok'); }
        else if (a.type === 'taunt' || a.type === 'bluff' || a.type === 'debate') { await cmd(a.type); if (!$('#cmd [data-t]') && !$('#cmd [data-c="ok"]')) KC.debug.onTile(a); await sleep(20); const t = $(`#cmd [data-t="${a.pick}"]`); if (t) t.click(); else await cmd('ok'); }
        else { if (a.type !== 'throw' || $('#cmd [data-c="throw"]')) await cmd(a.type); await sleep(20); if (!$('#cmd [data-c="ok"]')) { KC.debug.onTile(a); await sleep(20); } await cmd('ok'); }
        for (;;) { await sleep(20); if (shown('#modal') || shown('#talk')) { if (await popups(rate, stat)) return done(); continue; } if (!KC.debug.busy) break; }
      }
    }
    return done();
    function done() { const S = G().S; return { stage: S.stage, winner: S.winner, round: S.round, ...stat, card: $('#sheet').textContent.slice(0, 120), log }; }
  };
  KC.fast = (X = 25) => { // 讓畫面時間加速，按鈕與動畫流程不變
    const rp = performance.now.bind(performance), t0 = rp(), map = new Map(), ch = new MessageChannel(); let n = 0; window.errs = []; performance.now = () => t0 + (rp() - t0) * X;
    ch.port1.onmessage = () => { const now = rp(); for (const [id, o] of [...map]) if (o.t <= now) { map.delete(id); try { o.f(); } catch (e) { errs.push(String(e.stack || e)); } } if (map.size) ch.port2.postMessage(0); };
    window.setTimeout = (f, ms = 0) => { map.set(++n, { f, t: rp() + ms / X }); ch.port2.postMessage(0); return n; }; window.clearTimeout = (id) => map.delete(id); let iv = 0; const live = new Map(); window.setInterval = (f, ms) => { const k = ++iv, step = () => { if (!live.has(k)) return; f(); if (live.has(k)) window.setTimeout(step, ms); }; live.set(k, 1); window.setTimeout(step, ms); return k; }; window.clearInterval = (k) => live.delete(k); // 背景分頁會限制 setInterval，一併接管
    window.requestAnimationFrame = (f) => window.setTimeout(() => f(performance.now()), 16);
    window.addEventListener('error', (e) => errs.push(e.message)); window.addEventListener('unhandledrejection', (e) => errs.push(String((e.reason && e.reason.stack) || e.reason)));
  };
  KC.runAll = async (from = 0, to = 99, rate = 0.75) => { // 從選單開始，逐關打到贏（每關最多四次）；結果在 window.res
    window.res = []; window.fin = false; if ($('#enter')) $('#enter').click();
    for (const st of KC.data.STAGES.slice(from, to)) for (let k = 0; k < 4; k++) {
      if (!$(`[data-s="${st.id}"]`)) $(`[data-vol="${st.vol}"]`).click(); $(`[data-s="${st.id}"]`).click(); let r; try { r = await KC.autoplay({ rate }); } catch (e) { res.push({ stage: st.id, err: String(e) }); window.fin = true; return; } res.push(r); $('#sheet [data-v="menu"]').click(); await sleep(400); if (r.winner === 0) break;
    } window.fin = true;
  };
})();
