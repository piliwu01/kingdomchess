// 選單下排的角色攤位：每個功能由一位角色顧著。要換人或換台詞只改 LIST。
(function () {
  const KC = globalThis.KC, D = KC.data;
  // id 是按鈕代號；title 是打開後那一頁的標題，對得上就讓同一位角色站在標題旁；tap 按下去說的話，page 打開後說的話
  const LIST = [
    { id: 'wb', who: 'guanyu', name: '錯題本', title: '錯題本', tap: ['錯了不丟臉，不改才丟臉。', '關某陪你再讀一遍。'], page: '一題一題來，不急。', idle: '今天沒你的事，去玩吧。' },
    { id: 'al', who: 'liubei', name: '圖鑑', title: '搞笑圖鑑', tap: ['這些都是我朋友！大概。', '來來來，我介紹給你認識。'], page: '每一個我都哭著認識的。' },
    { id: 'cd', who: 'kongming', name: '錦囊卡', title: '錦囊卡', tap: ['早就幫你準備好了。', '我算到你會來抽。'], page: '抽到什麼，都在我預料之中。' },
    { id: 'kl', who: 'caocao', name: '全班', title: '全班狀況', tap: ['讓我看看誰沒來。', '全軍點名！'], page: '有人睡著嗎？我聽得到喔。' },
    { id: 'how', who: 'lusu', name: '怎麼玩', title: '怎麼玩', tap: ['別急，我慢慢講。', '我都抄在竹簡上了。'], page: '看不懂沒關係，我也看了三遍。' },
    { id: 'bank', who: 'zhangzhao', name: '題庫', title: '題庫', tap: ['考你一題，敢不敢？', '書都讀完了嗎？'], page: '題目太簡單，可別怪我。' },
    { id: 'snd', who: 'zhangfei', name: '聲音', title: '聲音', tap: ['俺講話很小聲啊！！！', '什麼？你說大聲點！'], page: '調小聲？俺盡量啦！' },
    { id: 'fr', who: 'sweeper', name: '封面', tap: ['慢走，地我剛掃好。', '鞋子擦一擦再出去。'] },
  ];
  const any = (l) => l[Math.floor(Math.random() * l.length)];
  // tags：{ 按鈕代號: [牌子上的字, 要不要醒目] }；沒寫的不舉牌。skip 是這個人看不到的攤位
  const html = (tags, skip = []) => `<div class="stalls">${LIST.filter((o) => !skip.includes(o.id)).map((o) => {
    const [t, hot] = tags[o.id] || [];
    return `<button id="${o.id}" class="stall"><img class="keeper" src="${D.face(o.who)}" alt="">${t ? `<span class="tag${hot ? ' hot' : ''}">${t}</span>` : ''}<span class="plank">${o.name}</span></button>`;
  }).join('')}</div>`;
  function start(Snd) { // 各按鈕的 onclick 先綁好再呼叫：按下去角色先說一句，再打開；再按一次就不等
    const row = document.querySelector('.stalls'), all = [...row.children], calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let wait = 0, due = null;
    const hop = (b, c) => { b.classList.remove('hop', 'peep'); void b.offsetWidth; b.classList.add(c); };
    all.forEach((b, i) => {
      const o = LIST.find((x) => x.id === b.id), open = b.onclick;
      b.onclick = () => {
        clearTimeout(wait); row.querySelectorAll('.chat').forEach((p) => p.remove()); if (due === b) { due = null; return open(); }
        due = b; hop(b, 'hop'); Snd.fx('pop'); const p = document.createElement('span'); p.className = `chat${i < 2 ? ' l' : i > all.length - 3 ? ' r' : ''}`; p.textContent = any(o.tap); b.append(p);
        wait = setTimeout(() => { due = null; if (!row.isConnected) return; p.remove(); if (document.querySelector('#modal').hidden) open(); }, 650);
      };
    });
    if (!calm) (function idle() { setTimeout(() => { if (!row.isConnected) return; if (!due && !document.hidden) hop(any(all), 'peep'); idle(); }, 3500); })(); // 一次只動一個，才不會凌亂
  }
  function greet(sheet) { // 打開後，同一位角色站在標題旁邊
    const h = sheet.querySelector('h2'), o = h && LIST.find((x) => x.title === h.textContent.trim()); if (!o) return;
    const quiet = o.idle && !sheet.querySelector('details');
    h.classList.add('host');
    h.innerHTML = `<img src="${D.face(o.who)}" alt=""><span>${o.title}<small>「${quiet ? o.idle : o.page}」</small></span>`;
  }
  KC.stalls = { LIST, html, start, greet };
})();
