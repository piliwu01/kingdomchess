(function () {
  const KC = (globalThis.KC = globalThis.KC || {});
  const REGIONS = [
    { name: '中原', color: '#c9a15a' }, { name: '荊州', color: '#5f9a72' }, { name: '巴蜀', color: '#6f8a4e' },
    { name: '江東', color: '#4b8f9c' }, { name: '西涼', color: '#d08a4a' }, { name: '河北', color: '#a9bccb' },
  ];
  const c = (name, region, price, toll) => ({ type: 'city', name, region, price, toll });
  const s = (type, name, art) => ({ type, name, art });
  const TILES = [
    s('harvest', '秋收', 0), c('許昌', 0, 260, 90), c('洛陽', 0, 280, 100), c('陳留', 0, 220, 75),
    s('brocade', '錦囊', 1), c('襄陽', 1, 260, 90), c('江陵', 1, 240, 85), c('長沙', 1, 200, 70),
    s('rumor', '流言', 2), c('成都', 2, 280, 100), c('漢中', 2, 240, 85), c('白帝城', 2, 220, 75),
    s('prison', '俘虜營', 3), c('建業', 3, 280, 100), c('柴桑', 3, 240, 85), c('吳郡', 3, 220, 75),
    s('beacon', '烽火台', 4), c('武威', 4, 200, 70), c('天水', 4, 220, 75), c('金城', 4, 200, 70),
    s('recruit', '募兵營', 5), c('鄴城', 5, 280, 100), c('南皮', 5, 220, 75), c('薊城', 5, 200, 70),
  ];
  // def 守力、cost 部署費、upkeep 秋收軍餉、mult 喊話後的過路費倍率
  const KINDS = {
    elite: { name: '精兵', def: 8, cost: 120, upkeep: 35, mult: 2, clue: '炊煙濃密，號角齊整' },
    ambush: { name: '伏兵', def: 5, cost: 80, upkeep: 20, mult: 1.6, clue: '林鳥驚飛，久久不落' },
    weak: { name: '老弱', def: 4, cost: 40, upkeep: 10, mult: 1.2, clue: '旗幟很多，人影很少' },
    empty: { name: '空城', def: 0, cost: 0, upkeep: 0, mult: 1, clue: '城門半開，炊煙稀少' },
  };
  const FACTIONS = [
    { id: 'shu', name: '蜀漢', color: '#3f8f5b', lead: '張飛', trait: '衝動：常強攻', generals: [['張飛', 6, 2], ['關羽', 6, 3], ['諸葛亮', 1, 6]] },
    { id: 'wei', name: '曹魏', color: '#3b6fb0', lead: '曹操', trait: '記仇：記得誰說過謊', generals: [['曹操', 4, 5], ['張遼', 6, 3], ['夏侯惇', 5, 2]] },
    { id: 'wu', name: '東吳', color: '#c4452f', lead: '周瑜', trait: '善詐：最愛虛張聲勢', generals: [['周瑜', 4, 6], ['甘寧', 6, 2], ['孫尚香', 5, 3]] },
    { id: 'jin', name: '司馬氏', color: '#8468a8', lead: '司馬懿', trait: '多疑：怕空城計', generals: [['司馬懿', 3, 6], ['鄧艾', 5, 4], ['鍾會', 4, 5]] },
  ].map((f) => ({ ...f, generals: f.generals.map(([name, might, wit]) => ({ name, might, wit })) }));
  const CARDS = {
    arrows: { name: '草船借箭', text: '下一次強攻，攻勢 +3。', target: null },
    discord: { name: '離間', text: '指定一方，士氣 −2。', target: 'player' },
    fire: { name: '火攻', text: '燒一座敵城，守軍變成老弱。四分之一機率風向逆轉，自損 100 糧。', target: 'enemyCity' },
    insight: { name: '洞察', text: '看穿一座敵城的真正守軍。', target: 'enemyCity' },
  };
  const DESTINIES = {
    fire: { name: '運籌帷幄', text: '用計或火攻成功 2 次' },
    empty: { name: '空城絕唱', text: '讓人向你的空城納貢 2 次' },
    region: { name: '雄據一方', text: '終局時握有一個完整區域' },
    honor: { name: '義薄雲天', text: '終局時士氣至少 8，且沒有武將被俘' },
    conquer: { name: '連戰連捷', text: '強攻得勝 3 次' },
    expose: { name: '洞若觀火', text: '攻破並拆穿 2 次謊言' },
  };
  KC.data = { REGIONS, TILES, KINDS, FACTIONS, CARDS, DESTINIES, KIND_IDS: Object.keys(KINDS) };
})();
