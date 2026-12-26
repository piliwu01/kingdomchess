// 配樂與音效。瀏覽器規定要先點一下畫面才能出聲；聲音出任何問題都只是安靜，不影響遊戲。
(function () {
  const KC = (globalThis.KC = globalThis.KC || {}), KEY = 'sgxz-sound'; // 音量跟著裝置，不跟帳號
  // 每一關的配樂；沒列到的用那一卷的戰鬥曲
  const STAGE = { hulao: 'boss', xiapi: 'boss', jiameng: 'boss', xiaoyao: 'boss', puyang: 'escape', tanxi: 'escape', changban: 'escape', huarong: 'escape', tongguan: 'escape', yiling: 'escape', changshe: 'night', wuchao: 'night', yuanmen: 'comedy', zhujiu: 'comedy', maolu: 'comedy', shezhan: 'comedy', ganlu: 'comedy', dandao: 'comedy', kongcheng: 'qin', maicheng: 'solemn', wuzhang: 'solemn' };
  const trackOf = (st) => STAGE[st.id] || 'battle' + st.vol;
  const GAIN = { title: 0.8, talk: 0.55, quiz: 0.6, night: 0.55, win: 0.9, lose: 0.9, chapter: 0.9 };
  // 戰場事件配什麼音效：名字，或 [名字, 延後毫秒]
  const EVENT = { sick: 'down', scarecrow: 'pop', jealous: 'thump', fizzle: 'down', gale: 'gust', call: 'drum', sneeze: ['gust', 1000], chill: ['down', 1700], photo: 'pop', cheers: 'up', omen: 'drum', manna: 'whoosh', stampede: 'whoosh', freeze: 'heal', siesta: 'snore', throw: 'whoosh', toss: 'whoosh', lift: 'lift', cast: 'charge', skill: 'skill', heal: 'heal', haste: 'up', miss: 'miss', push: 'slide', eat: 'eat', taunt: 'taunt', debate: 'taunt', mad: 'angry', feud: 'angry', laugh: 'pop', chuckle: 'pop', stack: 'pop', topple: 'whoosh', charm: 'heal', thunder: 'thunder', drum: 'drum', tease: 'drum', flag: 'drum', fury: 'drum', roar: 'roar', wail: 'roar', panic: ['panic', 250], snooze: 'snore', doze: 'snore', nap: 'snore', sleepy: 'snore', cry: 'cry', flood: 'splash', rain: 'splash', ferry: 'splash', windturn: 'gust', pray: 'gust', leap: 'whoosh', launch: 'whoosh', shed: 'whoosh', join: 'whoosh', shot: ['arrow', 700], stick: 'arrow', unlock: 'up', gift: 'up', defect: 'up', lost: 'up', qin: 'up', untie: 'pop', ask: 'pop', probe: 'pop', cower: 'pop', doubt: 'down', expose: 'down', guide: 'rock', maze: 'rock', slip: 'slip' };
  const BURST = { fx0: 'slash', fx1: 'thump', fx2: 'fire', fx3: 'gust', fxt0: 'rock', fxt1: 'crack', fxt2: 'grass', fxt5: 'splash', smash0: 'smash' };
  const UI = ['tap', 'step', 'good', 'bad', 'crit', 'fly'], SILLY = ['fly', 'slip', 'taunt', 'snore', 'pop', 'cry']; // SILLY：肅穆的關卡不放
  const names = [...new Set([...UI, ...Object.values(EVENT).map((v) => (Array.isArray(v) ? v[0] : v)), ...Object.values(BURST)])];

  let set = { on: true, music: 0.6, fx: 0.8 }; try { set = { ...set, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* 用預設 */ }
  let ctx = null, busM = null, busF = null, solemn = false, calm = false;
  let bg = null, asking = false, sting = null, now = null; // bg 目前場景的曲子；asking 答題中；sting 正在放的短曲；now 正在響的音樂
  const box = new Map(), place = {}, recent = {}; // box 解碼好的聲音；place 每首放到哪裡；recent 同一個音效上次響的時間
  const safe = (f) => (...a) => { try { return f(...a); } catch { /* 沒聲音也能玩 */ } };

  function get(path) {
    if (!box.has(path)) box.set(path, fetch(`assets/${path}.mp3`, { priority: 'low' }).then((r) => { if (!r.ok) throw Error(path); return r.arrayBuffer(); }).then((b) => new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); if (p) p.catch(no); })).catch(() => { box.delete(path); return null; }));
    return box.get(path);
  }
  const where = (n) => { const t = ctx.currentTime - n.t0 + n.from, r = KC.tracks[n.name]; return r.to && t > r.to ? r.from + ((t - r.from) % (r.to - r.from)) : t; };
  function hush(sec) { if (!now) return; const n = now; now = null; place[n.name] = where(n); n.src.onended = null; const g = n.gain.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + sec); n.src.stop(t + sec + 0.05); }
  const want = () => (sting ? sting.name : asking ? 'quiz' : bg);
  let musicTimer = 0;
  // 封面和對話若很快跳過，就不用下載整首。短曲、戰鬥和已快取曲目照常播放。
  const refresh = safe(() => {
    clearTimeout(musicTimer);
    const name = want();
    if (ctx && set.on && set.music && ['title', 'talk'].includes(name) && !box.has('music/' + name)) {
      musicTimer = setTimeout(playMusic, 350 + Math.random() * 550);
    } else playMusic();
  });
  const playMusic = safe(() => {
    if (!ctx) return; const name = set.on && set.music > 0 ? want() : null; if (now && now.name === name) return; hush(sting ? 0.25 : 0.5); if (!name) return;
    for (const k of box.keys()) if (k.startsWith('music/') && ![name, bg, 'quiz'].includes(k.slice(6))) box.delete(k); // 解開的音樂很占記憶體，只留用得到的
    get('music/' + name).then(safe((buf) => {
      if (want() !== name || !set.on || !set.music || (now && now.name === name)) return; if (!buf) { if (sting && sting.name === name) over(); return; } hush(0.3);
      const src = ctx.createBufferSource(), gain = ctx.createGain(), r = KC.tracks[name], from = r.once ? 0 : place[name] || 0; src.buffer = buf; if (!r.once) { src.loop = true; src.loopStart = r.from; src.loopEnd = r.to; }
      gain.gain.setValueAtTime(0, ctx.currentTime); gain.gain.linearRampToValueAtTime(GAIN[name] || 0.65, ctx.currentTime + (r.once ? 0.02 : 0.6)); src.connect(gain); gain.connect(busM); src.start(0, from); now = { name, src, gain, from, t0: ctx.currentTime }; if (r.once) src.onended = over;
    }));
  });
  function over() { if (!sting) return; now = null; sting = null; refresh(); }
  const level = safe(() => { if (!ctx) return; const t = ctx.currentTime; busM.gain.setTargetAtTime(set.on ? set.music : 0, t, 0.05); busF.gain.setTargetAtTime(set.on ? set.fx : 0, t, 0.02); });

  // 第一次點畫面才開聲音；切到別的分頁就暫停
  const wake = safe(() => {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { ctx = new C({ sampleRate: 32000 }); } catch { ctx = new C(); } // 取樣率低一點，平板省記憶體
      busM = ctx.createGain(); busF = ctx.createGain(); busM.gain.value = busF.gain.value = 0; const lid = ctx.createDynamicsCompressor(); lid.threshold.value = -10; busM.connect(lid); busF.connect(lid); lid.connect(ctx.destination);
      calm = matchMedia('(prefers-reduced-motion:reduce)').matches; level(); refresh();
      // 常用短音效分批暖機，其他按場景需要取用；靜音時不下載。
      UI.forEach((n, i) => setTimeout(() => {
        if (set.on && set.fx && !document.hidden) get('sfx/' + n);
      }, 200 + i * 280 + Math.random() * 180));
    }
    if (ctx.state !== 'running' && !document.hidden) { const p = ctx.resume(); if (p) p.catch(() => {}); }
  });
  const fx = safe((name, ms = 0) => {
    if (!ctx || ctx.state !== 'running' || !set.on || !set.fx || (solemn && SILLY.includes(name))) return; const t = ctx.currentTime + (calm ? ms / 3 : ms) / 1000; if (recent[name] !== undefined && Math.abs(t - recent[name]) < 0.11) return; recent[name] = t; // 同一個音效不疊在一起
    get('sfx/' + name).then(safe((buf) => { if (!buf || ctx.currentTime > t + 0.3) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = ['good', 'bad', 'heal', 'up', 'down', 'skill'].includes(name) ? 1 : 0.94 + Math.random() * 0.12; g.gain.value = name === 'tap' || name === 'step' ? 0.35 : 0.75; s.connect(g); g.connect(busF); s.start(Math.max(t, ctx.currentTime)); }));
  });
  const event = safe((e) => {
    if (e.t === 'trait') return fx(e.fx === 'crit' ? 'crit' : 'up'); if (e.t === 'attack') return e.ranged && fx('arrow', 260); if (e.t === 'hit') return e.ko && fx('fly', 750);
    if (e.t === 'answer') return !e.right && fx('slip'); if (e.t === 'cheer' || e.t === 'meter') return e.n && fx((e.n > 0) === (e.t === 'cheer') ? 'up' : 'down');
    const v = EVENT[e.t]; if (v) fx(...[].concat(v));
  });
  function change(more) { Object.assign(set, more); try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* 下次用預設 */ } wake(); level(); refresh(); document.documentElement.classList.toggle('muted', !set.on); }
  KC.sound = {
    trackOf, names, get set() { return { ...set }; }, get state() { return { ctx: ctx && ctx.state, want: want(), now: now && now.name, at: now && where(now) }; }, change, fx, event, burst: (k) => { if (BURST[k]) fx(BURST[k]); },
    scene(name, quiet = false) { if (bg !== name) delete place[name]; bg = name; asking = false; sting = null; solemn = quiet; refresh(); }, // 換場景，從頭放
    quiz(on) { asking = on; refresh(); }, // 答題時換成安靜的曲子，答完接回原來的地方
    sting(name, next) { if (solemn) return; delete place[next]; bg = next; asking = false; sting = { name }; refresh(); },
  };
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('muted', !set.on);
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(k, wake, { capture: true, passive: true });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) fx('tap'); }, true);
  document.addEventListener('visibilitychange', safe(() => { if (!ctx) return; const p = document.hidden ? ctx.suspend() : ctx.resume(); if (p) p.catch(() => {}); }));
})();
