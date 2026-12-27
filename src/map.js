// 行軍地圖：選關畫面。加新的一卷：MAPS 與 PARTY 各補一筆，再放橫、直兩張圖。
(function () {
  const KC = globalThis.KC, AT = 'sgxz-at';
  // 座標是佔圖片寬、高的百分比。wide 橫圖、tall 直圖（窄螢幕用）；五卷的路線畫得一樣，只有各排高度略有不同
  // stops 依關卡順序；bend 是走到第幾站前的轉彎點（從 0 起算）；goose、tree 是彩蛋
  const wide = (img, [a, b], tree) => ({ img, stops: [[13, a], [37.4, a], [60.8, a], [84, a], [84, b], [60.5, b], [37.2, b], [12.9, b]], bend: { 4: [96.5, (a + b) / 2] }, goose: [43, 50], tree });
  const tall = (img, [a, b, c, d], tree) => ({
    img,
    stops: [[25.4, a], [74, a], [74, b], [25.4, b], [25.4, c], [74, c], [74, d], [25.4, d]],
    bend: { 2: [96, (a + b) / 2], 4: [4, (b + c) / 2], 6: [96, (c + d) / 2] },
    goose: [51, 36.5],
    tree
  });
  const MAPS = {
    1: { wide: wide('map1', [36.5, 79.6], [27.3, 47]), tall: tall('map1t', [18.5, 42.3, 66.3, 90], [49, 25]) },
    2: { wide: wide('map2', [36.3, 79.5], [26, 45]), tall: tall('map2t', [18.7, 42.3, 66.2, 90], [49, 27.5]) },
    3: { wide: wide('map3', [36.3, 79.5], [25, 45]), tall: tall('map3t', [19, 43, 66.3, 90.4], [50, 27]) },
    4: { wide: wide('map4', [36.3, 80], [26, 45]), tall: tall('map4t', [19.3, 44, 66.3, 90.4], [52, 28.5]) },
    5: { wide: wide('map5', [33.6, 80], [25, 45]), tall: tall('map5t', [18.4, 42.4, 66.3, 90.2], [50, 25]) },
  };
  // 帶隊的人：[從第幾站起, 三個人]，照《三國演義》誰還在就由誰走
  const PARTY = {
    1: [[0, ['liubei', 'guanyu', 'zhangfei']]],
    2: [[0, ['liubei', 'guanyu', 'zhangfei']]],
    3: [[0, ['kongming', 'zhaoyun', 'zhangfei']]],
    4: [[0, ['zhaoyun', 'huangzhong', 'weiyan']]],
    5: [[0, ['kongming', 'zhaoold', 'weiyan']], [4, ['kongming', 'jiangwei', 'weiyan']], [7, ['kongold', 'jiangwei', 'weiyan']]],
  };
  const CALM = ['maicheng', 'yiling', 'wuzhang']; // 這幾站不說笑話
  const crew = (vol, at) => PARTY[vol].filter(([n]) => at >= n).pop()[1], goal = (list) => { const i = list.findIndex((s) => !s.done); return i < 0 ? list.length - 1 : i; };
  // 路上鬥嘴，人都在場才會說
  const WALK = [['zhangfei', '走快一點！俺餓了！'], ['guanyu', '別踩我的鬍子。'], ['liubei', '等等，我鞋帶掉了。'], ['zhangfei', '還要多久才到？'], ['guanyu', '你三步前才問過。'], ['liubei', '不要吵，再吵就回家！'],
    ['kongming', '我早就算到要走路。'], ['kongming', '扇子借你，一次十文。'], ['zhaoyun', '背著阿斗走都比這快。'], ['zhaoyun', '大家跟好，不要走丟。'], ['huangzhong', '誰說老人走不快？'], ['huangzhong', '等等，我的腰！'], ['weiyan', '我知道一條小路！'], ['weiyan', '怎麼又不聽我的？'], ['zhaoold', '想當年，我用跑的。'], ['jiangwei', '丞相，我有做筆記。'], ['jiangwei', '地圖好像拿反了⋯⋯']];
  const POKE = { liubei: ['別戳，我會哭喔。', '下一場，靠你們了。', '嗚嗚，好感動。'], guanyu: ['手，離我的鬍子遠一點。', '關某在想事情。', '嗯。'], zhangfei: ['幹嘛！想打架喔！', '有便當嗎？', '俺沒有睡著！'],
    kongming: ['我早就知道你會戳我。', '噓，我在觀星。', '扇子很貴，別碰。'],
      zhaoyun: ['阿斗不在我這裡。', '隨時可以出發。', '一身是膽，也怕癢。'],
      huangzhong: ['我不老！', '你說什麼？大聲點！', '再戳，我就射箭囉。'],
      weiyan: ['小路真的比較快！', '我沒有要叛變！', '看我後腦勺幹嘛？'],
      zhaoold: ['年輕人，輕一點。', '我還能再打十年。', '銀槍還很亮喔。'],
      jiangwei: ['我在背兵法。', '丞相說要有耐心。', '這題會考嗎？'],
      kongold: ['夜深了，小聲點。', '燈，要顧好。']
    };
  const any = (l) => l[Math.floor(Math.random() * l.length)], wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const xy = (m, f) => { const [a, b] = f(m.wide), [c, d] = f(m.tall); return `--x:${a}%;--y:${b}%;--tx:${c}%;--ty:${d}%`; };
  // list：這一卷的關卡 [{ id, name, open, done, note, stars }]
  function html(vol, list, { ic, lock }) {
    const m = MAPS[vol];
    return `<div class="map"><picture><source media="(max-width:760px)" srcset="assets/${m.tall.img}.webp"><img class="land" src="assets/${m.wide.img}.webp" alt=""></picture>
      ${list.map((s, i) => `<button class="stop${s.open ? '' : ' fog'}${s.done ? ' won' : ''}" data-s="${s.id}" style="${xy(m, (o) => o.stops[i])};--i:${i}" ${s.open ? '' : 'disabled'}>${s.open
        ? ''
        : '<img class="mist" src="assets/ui/cloud.webp" alt=""><img class="mist b" src="assets/ui/cloud.webp" alt="">'}<img class="disc" src="assets/ui/stop.webp" alt="">${s.done ? '<img class="flag" src="assets/ui/victory.webp" alt="">' : ''}<span class="sign">${s.open ? '' : lock}<b>${s.name}</b><small>${s.done ? s.stars : s.note}</small></span></button>`).join('')}
      <button class="egg goose" style="${xy(m, (o) => o.goose)}" aria-label="一隻鵝"><img src="assets/goose0.webp" alt=""></button><button class="egg tree" style="${xy(m, (o) => o.tree)}" aria-label="一棵樹"></button>
      <div class="party">${crew(vol, goal(list)).map((k) => `<button data-p="${k}" aria-label="${k}"><img src="assets/${k}0.webp" alt=""></button>`).join('')}<p class="talkie" hidden></p></div></div>`;
  }
  function start(vol, list, { store, Snd }) {
    const m = MAPS[vol], box = document.querySelector('#menu .map'), party = box.querySelector('.party'), says = box.querySelector('.talkie'), live = () => box.isConnected; let hush = 0;
    const to = goal(list), who = crew(vol, to), seen = store.get(AT) || {}, from = Math.min(to, seen[vol] ?? to), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const put = (i) => { party.setAttribute('style', xy(m, (o) => o.stops[i])); };
    const mid = (o, i) => (o.bend || {})[i] || [0, 1].map((n) => (o.stops[i - 1][n] + o.stops[i][n]) / 2), turn = (i) => party.setAttribute('style', xy(m, (o) => mid(o, i))); // 先走到轉彎處，再走到站
    const say = (k, t, ms = 1900) => { says.textContent = t; says.hidden = false; says.dataset.k = k; clearTimeout(hush); hush = setTimeout(() => { says.hidden = true; }, ms); };
    put(from); store.set(AT, { ...seen, [vol]: to });
    const focus = () => { const b = party.getBoundingClientRect(); if (b.bottom > innerHeight || b.top < 0) party.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); };
    (async () => { // 打贏後走到下一站，雲霧才散開
      if (from === to) return; const next = box.querySelectorAll('.stop')[to]; next.classList.add('hazy'); await wait(500);
      for (let i = from + 1; i <= to; i++) {
        if (!live()) return;
        party.classList.add('go');
        if (!CALM.includes(list[i].id)) { const [k, t] = any(WALK.filter(([w]) => who.includes(w))); say(k, t); }
        Snd.fx('step');
        turn(i);
        await wait(calm ? 30 : 700);
        if (!live()) return;
        Snd.fx('step');
        put(i);
        focus();
        await wait(calm ? 30 : 700);
      }
      if (!live()) return; party.classList.remove('go'); next.classList.remove('hazy'); Snd.fx('whoosh'); say(who[0], CALM.includes(list[to].id) ? `${list[to].name}到了。` : `${list[to].name}到了！`);
    })();
    party.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { say(b.dataset.p, any(POKE[b.dataset.p])); Snd.fx('pop'); hop(b); }; });
    const hop = (el) => { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); };
    const goose = box.querySelector('.goose'), tree = box.querySelector('.tree');
    goose.onclick = () => { Snd.fx('panic'); hop(goose); const p = document.createElement('i'); p.textContent = any(['嘎！', '嘎嘎！', '嘎嘎嘎嘎！']); goose.append(p); setTimeout(() => p.remove(), 1000); };
    tree.onclick = () => {
      if (tree.querySelector('.drop')) return;
      Snd.fx('crack');
      hop(tree);
      const p = document.createElement('img');
      p.className = 'drop';
      p.src = 'assets/bento0.webp';
      p.alt = '便當';
      tree.append(p);
      who.includes('zhangfei') ? say('zhangfei', '便當！是俺的！') : say(who[2], '便當！先搶先贏！');
      setTimeout(() => p.remove(), 2600);
    };
    focus();
  }
  KC.map = { MAPS, html, start };
})();
