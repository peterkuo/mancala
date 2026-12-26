# 產品評審團審查意見：`mancala`

> 修繕進度：已於 v003 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**77 / 100**（🟡 75-89 堪用待打磨）｜美學 82 · 介面合理性 76 · 極簡 68 · 傳播 74 · 護城河 84
> 一句總評：核心引擎與品質驗證堪稱精品，但首屏塞滿 20 個按鈕、藏著假動作按鈕與無防呆重開，把好牌打成了工程師儀表板。

---

## 1. 一句總評與五維短評

- **一句總評**：底層引擎與工程品質達到精品水準（L1–L6 校準、殘局精算、12/12 變異測試），但主介面像「工程師全功能儀表板」——把 20 個按鈕與低頻偏好塞滿首屏，反而埋沒了播棋最迷人的手感與策略魅力。

| 評估維度 | 分數 | 一句短評 |
| --- | :---: | --- |
| 🎨 美學與視覺質感 | **82** | 無印暖米綠調與等寬數字極佳，但手機版小洞同時疊 3 層字與彩點偏擁擠，`.board-meta` 破壞棋盤呼吸感。 |
| 🖐️ 互動與介面合理性 | **76** | 播撒逐洞動畫與棋譜回溯流暢，卻存在「本地雙人按 `#swapBtn` 沒反應」、「`#newGameBtn` 無防呆秒清空」、「無鍵盤下棋」三大硬傷。 |
| ✂️ KISS 與 80/20 極簡 | **68** | 主頁常駐 20 個可點控件（含 4 顆外觀鈕與常駐 `#evalStrength`），低頻設定未收進「？」，行話（`seed diff`、`Pie Rule`）外露。 |
| 🚀 病毒傳播與分享 | **74** | 具備終局 `#resultShareBtn` 與獨立 QR 分享窗，但 `#shareNativeBtn` 與終局分享居然把 `#fen=` 盤面碼砍掉，白白浪費戰績／殘局鉤子。 |
| 🛡️ 差異化與護城河 | **84** | 殘局精算＋4 維規則＋8 題名局＋P2P 觀戰實力極強，但缺乏「懸停預覽落點／捕獲」等空間直覺提示，5 秒內看不出比別人強在哪。 |

---

## 2. 七問直擊

### ① 賣點是什麼？誰在什麼情境下最受益？
- **真實賣點**：這不是普通的「消磨時間播棋」，而是目前網頁端少見的**「競技級 Kalah 訓練與對戰場」**——純 JS 跑出 Negamax + PVS + 殘局精算（L6 P95 僅 182ms）、支援 4 維度變體規則（開局子數／Avalanche 連播／空洞捕獲／Pie Rule）、內建 8 題經典開局與陷阱題庫，還能 4 碼 P2P 連線兼 8 人觀戰。
- **核心受眾**：想認真變強的進階玩家、需要變體規則與殘局擺盤的桌遊／策略愛好者、以及遠端揪友對戰的人。
- **賣點模糊處**：首屏完全沒把「會告訴你連走鏈與殘局精算的專家級播棋」講出來；相反地，新手一打開就被 `Lv.4 Expert`、`Kalah (6,4)`、`◎ Eval`、`Lv.6 Grandmaster`、`Study`、`Setup` 淹沒，既不知道它能學陷阱招式，也不敢隨便點。

### ② 操作方式與介面配置合理、最佳化了嗎？
- **動線順暢處**：棋盤南／北方向與大洞位置符合標準直覺（己方 `S1–S6` 在下方、己方大洞 `#pit-6` 在右側），逐洞播撒動畫（`animateAndCommitMove`）搭配 `.anim-hit` 與 `.capture-flash` 能讓玩家看清「手裡那把子怎麼灑出去」。
- **明顯卡點與 Bug 級體驗**：
  1. **「交換先後手 `#swapBtn`」在本地雙人模式是假按鈕**：`app.js` 第 1201 行在 `mode === 'local'` 時點 `#swapBtn`，既不禁用、也不翻轉視角或換邊，只會原地彈出一個寫著 `"Swap Sides"` 的 Toast！屬於「按了沒反應」的確定瑕疵。
  2. **「開新局 `#newGameBtn`」主色高高掛在熱區卻零防呆**：`.primary-group` 把唯一的實心強調色按鈕給了 `#newGameBtn`，緊貼在 `#modeBtn`、`.eval-group` 與 `.util-group` 中間；只要誤觸 `New Game`，`startNewGame(null)` 會**瞬間清空 `gameState` 與 `redoStack`**，連一句確認或「復原開局」都沒有，打到一半的 30 步殘局直接蒸發。
  3. **雙下拉選單打架**：頂部 `.top-controls` 有 `#levelSelect`（預設 `Lv.4 Expert`），右側 `.eval-group` 又放一個長得一模一樣的 `#evalStrength`（預設 `Lv.6 Grandmaster`）。就算 `Eval` 根本沒開，它也常駐佔一格，新手完全分不清「現在電腦到底是 Lv.4 還是 Lv.6？」。
  4. **手機單手拇指區被「外觀列」攔腰截斷**：在 `390×844` 直屏下，棋盤底排（`S1–S6`）正下方緊接著 `.board-meta`（`Kalah (6,4)`、`Anim: On`、`Wood`、`Sage`、`Slate` 共 5 顆膠囊鈕），把真正高頻的 `Undo` / `Forward`（`.nav-group`）往拇指較難舒服連續點擊的下方擠。
  5. **手機小洞資訊過載**：`390px` 寬度下每個洞只有約 `44px`，卻同時塞入 `.pit-tag`（`N6`）、`.seed-cloud`（最多 12 顆 6px 彩點）、`.pit-count`（黑底膠囊數字）與開啟評估後的 `.eval-tag`（`W+8` / `54%`），視覺重疊混雜。
  6. **桌面鍵盤流缺席**：`keydown` 只綁了 `Esc` 與 `?`（及 `Ctrl+S`），沒有 `1–6` 對應 `S1–S6` 落子、也沒有 `←` / `→` 回看 `.move-chip` 棋譜或操作 `Study` 上下一步。
  7. **P2P 連線流程殘缺**：在 `#modeDialog` 按 `Create Room` 後 QR Code 藏在 Modal 裡；一旦關掉 Modal，主畫面 `#p2pBanner` 只剩純文字房號。且線上 `doUndo()` 目前仍直接送出同步，尚未實作與電腦輔助相同的「對方同意彈窗」（違反棋類對等體驗）。

### ③ KISS 了嗎？最簡了嗎？
- **尚未做到 80/20 克制**。主畫面扣掉 14 個棋洞與動態棋譜，常駐控件高達 **20 個**（頂部 4 個 ＋ `.board-meta` 5 個 ＋ `.control-panel` 11 個）：
  - **該收進「？」或設定彈窗的低頻項目**：
    1. `.board-meta` 右側的 `#animToggleBtn`（動畫開關）與 3 顆 `.theme-btn`（`Wood / Sage / Slate`）——玩家不會每盤都在切換木頭或石板色，這 4 顆常駐按鈕是主頁瘦身第一刀。
    2. `#language` 語系選單（`index.html` 頂部）——多數人進站只選一次（且已自動偵測 `navigator.languages`），在手機 `390px` 寬度硬塞 `#levelSelect`＋`#language`＋`#shareBtn`＋`#helpBtn`，導致頂欄被迫兩行換行；收進「？」頂端可讓頂欄秒變單行清爽。
  - **重複入口與過渡曝露**：
    - `Study` 與 `Endgame Setup` 在 `.util-group` 已有按鈕，在 `#modeDialog` 裡又列一次；`#rulePill` 與 `#modeBtn` 也都開同一個 `#modeDialog`。
    - `#evalStrength` 在 `evalEnabled === false` 時應隱藏或收斂成小標籤，別讓它常駐冒充第二個難度選單。
  - **去工程師腔文案**：
    - `#exactBanner` 寫 `"Exact endgame solved (seed diff)"`（中文若譯「殘局精算（子差）」也偏硬），一般玩家只想看到「已算清終局勝負：目前領先 8 子」。
    - `#modeDialog` 中的 `Pie Rule (Swap)`、`Sowing Mode`、`Avalanche (Relay)`、`Empty Capture: If opposite > 0` 建議補上一句白話副標（例如「先手過強時，後手第 1 步可選擇交換雙方」）。
    - `index.html` 第 40 行靜態寫死 `v001`（雖 JS 會蓋成 `v002`，建議同步修正避免快閃或原始碼檢視誤判）。

### ④ 有達到預期的目標嗎？
- **引擎與工程面 100% 達標，甚至超標**：對照 `README.md` 與 `AUDIT_REPORT.md`，6 道品質門檻（2,500 局差分 0 誤差、180° 對稱、12/12 變異殺傷率、16/16 P2P 故障注入、L1–L6 嚴格單調校準、單檔離線 `offline.html`）全部紮實落地，絕非紙上談兵。
- **產品體驗面約達 75%**：距離「一打開就讓人秒懂怎麼玩、玩出成就感、順手分享給朋友」還差最後一哩路——因為技術強項藏在按鈕海裡，而 P2P 悔棋同意與 `2P Local` 的 `#swapBtn` 行為還沒閉環。

### ⑤ 有更好的做法嗎？（跳脫現狀的結構升級）
1. **「落子預覽（Landing Preview）」微互動——播棋真正的靈魂**：當滑鼠懸停（或手機長按／預選）任一己方非空棋洞時，不需開 AI `Eval`，直接由純規則瞬間算出最後一顆子會掉進哪裡：若落進己方大洞 `#pit-6` 就閃一圈暖金光環提示「再走一次！」，若觸發捕獲就把對面敵洞框起來提示「＋9 子捕獲」。這一個改動能讓新手 3 秒看懂播棋規則，爽度直接翻倍。
2. **「主頁 20% 核心動作重組」**：將棋盤下方 `.board-meta` 的 4 顆外觀鈕移入「？」設定區，只留低調的 `#rulePill` 在 `.status-strip` 旁；將 `#newGameBtn` 從實心 `.primary` 改為普通邊框鍵並加上「超過 4 步須二次確認」保護，把主視覺焦點留給棋盤本身與「開始對戰／分享挑戰」。
3. **「可帶盤面的終局戰報分享」**：讓 `#resultShareBtn` 與 `#shareNativeBtn` 一律帶上精簡 `#fen=`（播棋 FEN 僅 ~40 字元）與具體戰績文案（如「我在 Kalah (6,4) 擊敗 Lv.5 大師 28:20！」），讓對方點開直接看到你的終局或殘局盤面，甚至一鍵「接手挑戰這局」。

---

## 3. 六大評審犀利點評

- 🎨 **美學與視覺總監**：暖米色底配森林綠確實有無印日用品的耐看感，但你在 `390px` 寬的小圓洞裡疊了洞號、最多 12 顆色點、黑底數字膠囊和評估標籤，簡直像在茶杯裡開夜市；且 `Wood/Sage/Slate` 應該收在設定裡，別掛在棋盤屁股下面搶戲。
- 🖐️ **互動與介面合理性審查員**：`2P Local` 模式下點 `#swapBtn` 只彈出一個寫著自己名字的 Toast，這是明顯的邏輯空包彈；更危險的是 `#newGameBtn` 用了全場唯一的 `.primary` 主色還不設防，拇指一滑就把 30 步棋局秒殺，連 Undo 都救不回來。
- ✂️ **80/20 減法極簡師**：主頁竟然擺了 20 個控件！我一眼看到兩個難度下拉選單（`#levelSelect` 跟 `#evalStrength`），以為電腦有雙重人格；把 `Anim`、3 個配色、`#language` 塞進「？」，再把未開啟 `Eval` 時的 `#evalStrength` 藏起來，頁面立刻年輕十歲。
- 🚀 **病毒傳播與分享顧問**：你們明明做了終局 `#resultShareBtn` 也寫好了 `#fen=` 編碼，結果 `getResultShareUrl()` 卻回傳裸首頁、`shareDialog` 的主分享鈕 `#shareNativeBtn` 也把 `#fen=` 砍掉，跟底下的 `#shareUrlInput` 自相矛盾——這就像把獎盃擦亮了卻忘記刻名字。
- 😈 **魔鬼代言人**：你花那麼大心力做 `12/12` 變異測試和 `2,500` 局無誤差驗證，但九成玩家開局走兩步，根本不知道為什麼對手突然連走三次、也不懂什麼叫 `seed diff`；少了「落子終點預覽」這種低門檻回饋，你的頂級 AI 只是在單方面虐待不會算步數的普通人。
- 🎯 **領域／目標族群專家**：對核心播棋玩家來說，能一鍵切換 `Avalanche`、`Pie Rule`、看 `8` 題經典連走與空洞伏擊題庫、還能看殘局精算子差（`W+8`）是非常夢幻的配置；目前只差補齊線上 P2P 雙方同意悔棋（對齊憲法），以及 `1–6` 鍵盤走子，就能成為真正的 Kalah 標竿工具。

> **⚡ 評審團觀點衝突標註**：
> **✂️ 減法極簡師** 主張砍掉主頁上的 `Study` / `Setup` / `AI Move` 按鈕收進單一選單，維持棋盤極度純淨；但 **🎯 領域專家** 提醒本作屬棋類家族憲法體系，名局打譜與擺殘局屬於高識別核心入口，**折衷解是保留 `#studyBtn` / `#setupBtn` 的直達性，優先把低頻的外觀配色（`Wood/Sage/Slate`）、`Anim` 開關、`#language` 與未啟動時的 `#evalStrength` 移出主畫面**，既守住憲法又不讓介面窒息。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **【修 Bug ＋ 救分享】統一修復 `#swapBtn` 空包彈、`#newGameBtn` 防誤觸與 `#shareNativeBtn` 丟失 `#fen=`**
   - **哪裡改**：`app.js`（`swapBtn`、`startNewGame`、`getResultShareUrl`、`shareNativeBtn`）與 `style.css`（`.primary-group`）。
   - **怎麼改**：
     - `mode === 'local'` 時將 `#swapBtn` 設為 `disabled`（或實作棋盤 180° 視角翻轉並更新按鈕文案為「翻轉視角」）。
     - `#newGameBtn` 降級為一般邊框鈕（不再與低頻區搶主色焦點），且當 `gameState.ply >= 4 && !gameState.finished` 時改為二次確認（「再按一次重開」或小確認框），避免誤觸毀局。
     - `getResultShareUrl()` 改為一般模式可帶 `#fen=`（或區分「分享戰績／盤面」），並讓 `#shareNativeBtn` 與 `#shareUrlInput` 分享完全一致的網址。
   - **改完多爽**：零額外 UI 成本，直接消滅 3 個真實使用地雷，終局分享終於能帶出精準殘局與戰績。

2. **【80/20 大瘦身】清空 `.board-meta` 低頻外觀鈕、條件顯示 `#evalStrength`，並把 `#language` 收進「？」**
   - **哪裡改**：`index.html`（`.top-controls`、`.board-meta`、`.eval-group`、`#helpDialog`）與 `app.js` / `style.css`。
   - **怎麼改**：
     - 把 `#animToggleBtn` 與 3 顆 `.theme-btn`（`Wood / Sage / Slate`）搬進 `#helpDialog`（可改名為「設定與說明」）頂端；`.board-meta` 只保留點擊開規則的 `#rulePill`（或直接併入 `.status-strip` 右側）。
     - `#evalStrength` 僅在 `evalEnabled === true` 時顯示（`hidden = !evalEnabled`），並加上精簡標籤避免與 `#levelSelect` 混淆。
     - 將 `#language` 移入 `#helpDialog` 頂端，讓手機 `390px` 的 `.topbar` 縮回清爽單行。
   - **改完多爽**：首屏立即少掉 6 個常駐控件，手機上棋盤與 `Undo / Forward` 緊密相連，視覺呼吸感與單手可達性大幅提升。

3. **【核心體驗差異化】加入「懸停／聚焦落子終點預覽」與「桌面 1–6 鍵盤走子」**
   - **哪裡改**：`app.js`（`.pit` 的 `pointerenter`/`focus` 事件與全域 `keydown`）與 `style.css`（`.pit.preview-land` / `.pit.preview-extra` / `.pit.preview-capture`）。
   - **怎麼改**：
     - 滑鼠懸停（或鍵盤聚焦）己方非空小洞時，呼叫 `E.applyMove`（`recordTrace: true`）取得終點與捕獲洞：把終點標上柔和外框，若觸發「再走一次」則大洞亮暖金光環，若觸發捕獲則敵洞與己方大洞同時微亮。
     - `keydown` 新增 `1–6`（走 `S1–S6` 或對應己方洞）與 `←` / `→`（對應 `Undo` / `Forward` 或棋譜步進）。
   - **改完多爽**：新手不看說明書就能瞬間體會「再走一次」與「空洞伏擊」的算計快感，電腦玩家也能流暢盲打，正式拉開與市面上陽春播棋 App 的體驗鴻溝。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

- **純 JS 頂尖棋力引擎與殘局精算（`ai.js` / `engine.js`）**：Negamax + PVS + Zobrist TT 能在 182ms 內跑到 L6 天花板，且 `opponentLevel` 會依所選 AI 強度動態校準期待勝率而不掩蓋失誤，進入可解殘局更直接切換成精確子差（`W+8 / D0 / L4`），這是全案最硬核的技術資產。
- **步進播撒 Trace 動畫與防競態鎖定（`animateAndCommitMove`）**：動畫期間鎖定操作、嚴格等最後一顆子落地後才排程 AI 與更新 Eval，完全杜絕快速連點造成狀態錯亂，且同步尊重 `prefers-reduced-motion`。
- **防禦性架構與雙軌離線品質**：`schemaVersion: 1` 毀損自動清除降級、`#errorBanner` 全域錯誤逃生條、`offline.html` 完整單檔無外部請求、以及 `12/12` 變異測試門檻，請務必維持這套安全底座。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 請依序評估並排程 `mancala` `v003` 的「80/20 減法打磨與手感升級」，**嚴禁破壞現有 `engine.js` / `ai.js` 規則與 6 道驗證門檻**：
> 1. **立即修補 3 處行為瑕疵**：(a) 修正 `2P Local` 下 `#swapBtn` 只彈同名 Toast 的假動作（改為禁用或視角翻轉）；(b) `#newGameBtn` 移除實心 `.primary` 強迫焦點並加入「進行中（`ply >= 4`）防誤觸二次確認」；(c) 修正 `#shareNativeBtn` 與 `getResultShareUrl()` 砍掉 `#fen=` 的不一致，讓戰績與當前盤面都能帶參數分享。
> 2. **主頁 80/20 瘦身**：將 `.board-meta` 裡的 `#animToggleBtn`、3 顆 `.theme-btn`（`Wood/Sage/Slate`）及頂部 `#language` 收進 `#helpDialog`（設定與說明），`#evalStrength` 改為開啟 `#evalBtn` 時才展開；同時將 `#exactBanner` 與規則選項文案去工程師腔，並清理 `index.html` 靜態寫死的 `v001`。
> 3. **補齊手感與憲法閉環**：為己方棋洞加上純規則「懸停／聚焦落點與再走／捕獲預覽」、桌面端補上 `1–6` 走子與 `←/→` 棋譜回溯快捷鍵，並把 `docs/KNOWLEDGE.md` 記錄的「P2P 線上 `undo_req`/`undo_res` 雙方同意彈窗」一併補齊；完成後跑過 `verify.mjs`、`audit-mancala.mjs`、`audit-mutation.mjs` 與雙視口實機測試再行封存發布。
