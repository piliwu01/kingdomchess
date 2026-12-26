# AGENTS.md：三國笑戰

Claude 與 Codex 共用的固定規則。目前進度、待辦與踩坑看 [CLAUDE.md](CLAUDE.md)，玩法規格看 [docs/2026-12-22-tactics-design.md](docs/2026-12-22-tactics-design.md)。

## 專案概要

- 類型：2.5D 網頁戰棋，依《三國演義》回目推進，單人對電腦，可純玩也可當課堂答題遊戲。
- 工作資料夾：`D:\kingdomchess`
- 純前端，無套件相依，開發時不用建置。`index.html` 依序載入 `src/*.js`，全部掛在全域 `KC`。
- GitHub：<https://github.com/piliwu01/kingdomchess>（公開）
- 登入用題靈冒險的共同帳號，後端在 `server/worker.js`。
- 正式站：<https://kingdomchess.piliwu.workers.dev>

## 開始前

1. 讀 `CLAUDE.md` 最上面的「目前狀態」與「待辦」。
2. 執行 `git status -sb`、`git log -3 --oneline`、`git diff`。看到不是自己改的未提交變更，先問老師，不要覆蓋或還原。
3. 同一時間只由一個工具改檔。換手前先提交，或在 `CLAUDE.md` 寫明哪些檔案還沒提交。

## 老師定下的規矩

- 回覆與文件一律繁體中文（zh-TW），程式識別字保留原文。
- 美術一律由 Codex 內建的 image_gen 生圖，不用程式或 SVG 代替。畫面文字維持電腦字型，不畫進圖裡。
- 造型、台詞、動畫節奏老師很滿意，沒有要求就不要改。綽號、搞笑對話、絕招說明要保留。
- 好上手優先，難度不要太高。新玩法分散到不同關卡，一次介紹一點。
- 輪到的角色要有明顯特效。資訊卡與面板不可遮住地圖與角色。
- 對話角色與戰鬥頭像一律去背。
- 主將倒下時戰鬥不結束，該方攻防剩 50%。護送類關卡例外，主將倒下就輸。
- 往前打的絕招要能打掉障礙物，建築類打兩次才倒。
- 移動直接點選。答題模式下，攻擊類行動要先答題：答對必中，答錯剩七成威力；普通題答對加一成五、困難題加三成，題目由系統隨機出。
- 每一卷直接做到完成，再請老師試玩。
- 測試完成後，一律關閉為了測試開的本機遊戲伺服器（常用 8765、8766、8767），並確認沒有留著才算收工。不是自己開的，先問老師再關。

## 驗證

```powershell
node --test tests/engine.test.js tests/questions.test.js tests/account.test.mjs tests/extras.test.js tests/cards.test.js
```

- 改到規則、數值或關卡：再跑平衡，例如 `node tests/balance.js 60 play 33 36`（局數、`play` 或 `quiz`、起訖關）。
- 改到畫面或流程：在瀏覽器用 `tests/autoplay.js` 自動打過受影響的關卡，做法見 `CLAUDE.md`。
- 沒跑的檢查要明說，不要寫成已通過。

## Git 與安全

- 老師要求時才提交與推送。只加入本次相關的檔案。
- 部署正式站前要先得到老師同意。推送 GitHub 不等於部署。
- 不自建帳號、不存密碼、不直接讀寫題靈的資料庫。
- repo 是公開的，不得提交密碼、token、API key、`.env`、學生姓名、帳號名單或成績。
- 檔案為 UTF-8。不要用 PowerShell 5.1 的 `Get-Content`／`Set-Content` 改寫中文檔，會變亂碼。

## 收工

在 `CLAUDE.md` 更新「目前狀態」與「更動紀錄」：日期、完成內容、改動檔案、測試結果、未驗證項目、是否已提交。能使用 Obsidian 時同步 `kingdomchess/專案工作流程.md`。
