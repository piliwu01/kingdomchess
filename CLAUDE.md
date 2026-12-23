# 三國笑戰：Claude 與 Codex 共編交接

最後更新：2026-12-23（台北時間）。固定規則在 [AGENTS.md](AGENTS.md)，先讀那份。

## 目前狀態

五卷 40 關的程式都已寫好，**開放 36 關**。最後四關（空城計、木牛流馬、上方谷、五丈原）因為缺 4 張角色圖先鎖住，選單顯示「圖還在畫」。

| 卷 | 關卡 | 狀態 |
|---|---|---|
| 一 菜鳥出道 | 1–8 | 完成 |
| 二 到處寄人籬下 | 9–16 | 完成 |
| 三 赤壁大亂鬥 | 17–24 | 完成 |
| 四 三分天下 | 25–32 | 完成 |
| 五 孔明很忙 | 33–36 | 開放試玩，等老師回饋 |
| 五 孔明很忙 | 37–40 | 程式完成，缺圖鎖住 |

### 已驗證

- 規則與題庫測試 66 項全過。
- 瀏覽器自動打過開放的 36 關（直接出手），全部過關、無錯誤。
- 第四卷與第五卷前四關另以答題出手打過，同樣過關。

### 還沒驗證

- 第五卷的兩人模式。
- 第 37–40 關套圖後的畫面；第 40 關只在答題模式跑過，直接出手沒跑過。
- 第五卷挑戰難度的瀏覽器測試（只跑過模擬平衡）。
- 實體平板。

## 待辦

### 1. 補 4 張角色圖並開放後四關

Codex 額度訊息顯示 2026-12-27 08:07 恢復。

| 檔案（`art/raw/`） | 角色 | 用在 |
|---|---|---|
| `sweeper.png` | 掃地老兵 | 空城計 |
| `woodox.png` | 木牛 | 木牛流馬 |
| `jiangwei.png` | 姜維 | 木牛流馬、上方谷、五丈原 |
| `kongold.png` | 晚年孔明 | 五丈原 |

步驟：

1. 生圖。提示詞已合成一份 `art/prompts/missing4.txt`，會跳過已存在的檔案。在 Git Bash 執行：
   `codex exec --skip-git-repo-check -s workspace-write -C "D:/kingdomchess/art" - < art/prompts/missing4.txt`
   不要直接重跑 `y5`–`y8`，那幾份含已畫好的角色，會蓋掉原圖。
2. 看圖：3 欄 × 2 列六姿勢、洋紅底、沒有文字、沒有出格。
3. 裁切：`python tools/process_art.py sweeper woodox kongold jiangwei`。只動這四個角色與 `src/sprites.js`。
4. 刪掉 `src/data.js` 四關的 `soon: true,`。`src/ui.js` 的鎖關判斷看這個欄位，不必改。
5. 檢查四關畫面：城燈、火藥桶、夜色、雨、琴台、木牛。再跑測試與瀏覽器自動通關（兩種出手方式），並抽查第五卷兩人模式。
6. 更新設計文件的卷表、本檔與 README，請老師試玩。

### 2. 登入沿用共同帳號（老師已指定，尚未開發）

老師要求帳號密碼沿用《西遊》《水滸》的共同帳號。那組帳號由《題靈冒險》後端（Cloudflare Worker `chinese-raid`）管理，學生與老師在三個遊戲用同一組帳密。**本遊戲不自建帳號、不存密碼。**

建議照水滸的做法，參考 `D:\waterhero\server\worker.ts` 的 `account()`、`D:\waterhero\src\ui\account.ts` 與 `D:\waterhero\wrangler.jsonc`：

- 新增一個 Worker，用 service binding `ACCOUNTS` 指向 `chinese-raid`，把 `me`、`login`、`logout`、`password` 轉送過去。
- 轉送時帶標頭 `X-QuizSpirit: 1`，cookie 只轉 `quizspirit_raid_session`。
- `mustChange` 為真時要先換初始密碼才能玩。`role` 分 `teacher` 與 `student`。
- 靜態網頁單獨放 GitHub Pages 無法登入，要部署 Cloudflare Workers 才行。
- 不要直接讀寫 `chinese-raid-db`。

動工前要老師決定：沒登入能不能玩、進度要不要存雲端、課堂題庫由誰匯入。

### 3. 等老師試玩第五卷前四關的回饋

## 程式地圖

| 檔案 | 內容 |
|---|---|
| `src/data.js` | 角色、關卡、台詞、玩法教學。新增關卡從 `STAGES` 加一筆 |
| `src/engine.js` | 純規則。`act(S, action)` 改狀態並回傳事件 |
| `src/ai.js` | 電腦行動 |
| `src/field.js` | 2.5D 戰場繪製，`play` 逐一播放事件 |
| `src/ui.js` | 選單、面板、對話、答題流程 |
| `src/questions.js` | 內建題庫、匯入解析、出題順序 |
| `src/sprites.js` | 角色腳底位置，由裁圖工具產生，不要手改 |
| `tests/` | 規則測試、平衡模擬、瀏覽器自動通關 |
| `tools/process_art.py` | 去背與裁切（需要 Pillow、numpy、scipy） |
| `art/raw/`、`art/prompts/` | 生圖原稿與提示詞 |
| `archive/monopoly/` | 最早的大富翁版，已停用，只留存 |

存檔在瀏覽器 localStorage：`sgxz-done` 過關紀錄、`sgxz-save` 中途存檔、`sgxz-opt` 選項、`sgxz-learned` 看過的教學、`sgxz-bank` 自訂題庫。

## 瀏覽器自動通關

1. 在專案資料夾執行 `python -m http.server 8765 --bind 127.0.0.1`。
2. 開 `http://127.0.0.1:8765`。老師用 `http://localhost:8765` 試玩，兩者存檔分開。**不要清除 localhost 的存檔。**
3. 在主控台執行（要打的關卡必須沒有 `soon`）：

```js
localStorage.setItem('sgxz-done', JSON.stringify(KC.data.STAGES.map(s => s.id)));
localStorage.setItem('sgxz-opt', JSON.stringify({ two: false, quiz: false, hard: false, all: false }));
location.reload();
```

4. 重新整理後載入工具並開跑，範圍從 0 起算、不含結尾：

```js
for (const f of ['peek', 'coach', 'autoplay']) await new Promise(r => { const s = document.createElement('script'); s.src = `tests/${f}.js?${Date.now()}`; s.onload = r; document.head.append(s); });
KC.fast(30); KC.runAll(32, 36, 0.75);
```

5. 等 `window.fin` 為 `true`，看 `window.res` 每關結果與 `window.errs` 是否為空。8 關約 100 秒，32 關約 4–5 分鐘。

`await KC.peek('bazhen')` 可直接跳進某一關截圖。

## 踩坑

- `icons21` 第三列畫得偏高，裁切時依空隙重分三列，寫在 `icons()` 裡。
- 只補幾個角色時別重裁全部，用上面的指定角色指令。
- Codex 額度用完會回「You've hit your usage limit」並附恢復時間，短時間重試沒用。
- 背景分頁會限制計時器，自動通關靠 `KC.fast` 接管計時。

## 更動紀錄

| 日期 | 摘要 |
|---|---|
| 2026-12-23 | 建立 Git 與交接文件；裁圖工具可只裁指定角色；合併待補的 4 張圖提示詞 |
| 2026-12-23 | 第四卷套圖完成；第五卷前四關開放，後四關鎖住；木筏放大；選單分頁排版修正 |
| 2026-12-22 至 23 | 大富翁版改為純戰棋；完成一至三卷、搬砸、罵陣、便當、答題出手等玩法 |
