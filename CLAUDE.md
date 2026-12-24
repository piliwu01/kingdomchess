# 三國笑戰：Claude 與 Codex 共編交接

最後更新：2026-12-24（台北時間）。固定規則在 [AGENTS.md](AGENTS.md)，先讀那份。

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

- 規則與題庫測試 66 項、登入測試 6 項全過。
- 登入流程以假帳號在瀏覽器走過：密碼錯誤、登入、過關上傳、換裝置續打、登出、換人、換初始密碼、打到一半過期再登入。部署試打包（dry-run）成功。
- 瀏覽器自動打過開放的 36 關（直接出手），全部過關、無錯誤。
- 第四卷與第五卷前四關另以答題出手打過，同樣過關。
- 2026-12-24 六項介面修改後：72 項測試、36 關直接出手與 36 關答題出手都過關，手機、平板、電腦版面看過，拖曳與點格子實測正常。

### 還沒驗證

- 第五卷的兩人模式。
- 第 37–40 關套圖後的畫面；第 40 關只在答題模式跑過，直接出手沒跑過。
- 第五卷挑戰難度的瀏覽器測試（只跑過模擬平衡）。
- 實體平板。
- 用真實帳號登入正式站。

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

### 2. 用真實帳號確認登入

正式站已於 2026-12-23 部署。請老師用自己的帳號和一個學生帳號各登入一次，並在實體平板試玩。AI 不代輸入真實帳密。

### 3. 等老師試玩

第五卷前四關的回饋，以及 2026-12-24 的六項介面修改（見更動紀錄）。

## 登入與部署

正式站：<https://kingdomchess.piliwu.workers.dev>（Cloudflare Workers）

- 登入用題靈冒險的共同帳號（西遊、水滸同一組），由 Cloudflare Worker `chinese-raid` 管理。本遊戲不存密碼，`server/worker.js` 用 service binding `ACCOUNTS` 轉送 `me`、`login`、`logout`、`password`。不要直接讀寫 `chinese-raid-db`。
- 沒登入也能玩，進度只留在那台。沒有帳號服務的地方（本機 8765）不顯示登入鈕。沒登入時的進度不會自動帶進帳號，免得共用平板把別人的進度算進來。
- 進度存在 Durable Object `Progress`，每個帳號一份：過關紀錄與看過的教學取聯集，選項、中途存檔、自訂題庫以最後送到的為準。
- `src/account.js` 負責同步：本機先存，約 12 秒後送出，切到背景時立刻送。登入後 localStorage 的鍵改成 `sgxz@<帳號代碼>-…`，共用平板不會混在一起。
- 送出進度要附帳號代碼，和目前登入的人不同就拒收。登入過期時不打斷戰鬥，回選單才要求重新登入。

本機試登入：`node tests/dev-server.mjs`，開 `http://127.0.0.1:8767`。假帳號寫在 `tests/school.mjs`，關掉就清空。

部署（要先得到老師同意）：

```powershell
node tools/build_site.mjs
npx.cmd wrangler deploy
```

本專案沒有安裝 wrangler，也可用 `D:\waterhero\node_modules\.bin\wrangler.cmd deploy`。`build_site.mjs` 只複製遊戲需要的檔案（約 32 MB），原圖不會上線。推送 GitHub 不會更新正式站。全新網址剛部署時會有幾分鐘間歇 404，等一下就好。

## 程式地圖

| 檔案 | 內容 |
|---|---|
| `src/data.js` | 角色、關卡、台詞、玩法教學。新增關卡從 `STAGES` 加一筆 |
| `src/engine.js` | 純規則。`act(S, action)` 改狀態並回傳事件 |
| `src/ai.js` | 電腦行動 |
| `src/field.js` | 2.5D 戰場繪製，`play` 逐一播放事件 |
| `src/ui.js` | 選單、面板、對話、答題流程 |
| `src/account.js` | 登入狀態與進度同步 |
| `server/worker.js` | 正式站後端：轉送登入、保存進度 |
| `src/questions.js` | 內建題庫、匯入解析、出題順序 |
| `src/sprites.js` | 角色腳底位置，由裁圖工具產生，不要手改 |
| `tests/` | 規則測試、平衡模擬、瀏覽器自動通關 |
| `tools/process_art.py` | 去背與裁切（需要 Pillow、numpy、scipy） |
| `art/raw/`、`art/prompts/` | 生圖原稿與提示詞 |
| `archive/monopoly/` | 最早的大富翁版，已停用，只留存 |

存檔在瀏覽器 localStorage：`sgxz-done` 過關紀錄、`sgxz-save` 中途存檔、`sgxz-opt` 選項、`sgxz-learned` 看過的教學、`sgxz-bank` 自訂題庫、`sgxz-who` 目前登入的人。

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

- 直式畫面會自動放大棋盤並跟著輪到的角色，計算在 `src/field.js` 的 `resize`、`bound`、`focus`；玩家自己縮放過就不再自動調整。
- 窄螢幕（760px 以下）棋盤上方留 74px 給資訊卡和提示。要加高資訊卡時，先看有沒有蓋到棋盤。
- 放不了的絕招只變灰，不用 `disabled`：按下去仍會說明絕招內容和原因。
- `icons21` 第三列畫得偏高，裁切時依空隙重分三列，寫在 `icons()` 裡。
- 只補幾個角色時別重裁全部，用上面的指定角色指令。
- Codex 額度用完會回「You've hit your usage limit」並附恢復時間，短時間重試沒用。
- 背景分頁會限制計時器，自動通關靠 `KC.fast` 接管計時。
- 瀏覽器面板收起時，「目前分頁」會被放慢到像當掉，背景分頁反而正常。自動通關請放在背景分頁跑。

## 更動紀錄

| 日期 | 摘要 |
|---|---|
| 2026-12-24 | 依 Muse 試玩回饋改六項：直式棋盤放大、回合橫幅改小條、無效絕招變灰並說明、預覽並列答錯數字、資訊卡體力即時更新與敵人數、第一關三句提示。已部署（遊戲提交 `2789c61`，版本 `6de01720-1e07-4f26-9fd4-9862fb797cb3`） |
| 2026-12-23 | 加入共同帳號登入與雲端進度，首次部署正式站（遊戲提交 `53df4da`，版本 `59adcfbe-84c3-4b6e-8316-430f25012385`）；GitHub 改為公開 |
| 2026-12-23 | 建立 Git 與交接文件；裁圖工具可只裁指定角色；合併待補的 4 張圖提示詞 |
| 2026-12-23 | 第四卷套圖完成；第五卷前四關開放，後四關鎖住；木筏放大；選單分頁排版修正 |
| 2026-12-22 至 23 | 大富翁版改為純戰棋；完成一至三卷、搬砸、罵陣、便當、答題出手等玩法 |
