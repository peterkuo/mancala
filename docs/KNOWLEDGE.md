# Mancala (`mancala`) 專案知識庫

> 最後壓縮日期：2026-12-25（`v002` R2 規範升級與 UI 打磨）
> 本檔為 `mancala` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手；壓縮後 ≤ 150 行）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

- （目前無衝突；待實機驗收項見下方第二層與 `docs/HANDOFF.md`）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

> 僅在使用者明確拍板後才可增修或廢止；壓縮時不得自動刪除或改寫。任何 AI 接手前必先完整閱讀此區。

### 專案願景與「為什麼要做」
- 打造秒開、免安裝、可完全離線遊玩且具人類天花板 AI 的經典 **播棋（Mancala / Kalah）** 靜態 Web App，兼顧單機 AI、同機雙人、線上 P2P 觀戰、名局打譜與擺殘局體驗。

### 🏛️ 不可動憲法原則
- 嚴格遵守 `TWO-PLAYER-GAME-SPEC.md` 10 項棋類實作憲法清單，維持單一純 JS 輕量版（MIT 授權，零外部執行期 CDN 依賴）。
- 所有 4 維度變體規則（開局子數 `3/4/5/6`、播撒 `standard/avalanche`、空洞捕獲 `opp-nonempty/always`、先手交換 `pieRule`）必須全鏈路同步至盤面碼（`K4S00|...`）、棋譜匯出、分享連結、P2P 開房與 AI 引擎。
- 刻意不納入西非播棋（Oware / Awale），避免盤面與規則差異過大破壞體驗。

### 🗣️ 真人關鍵原話摘錄（原汁原味保留，公開專案不含個資）
- `2026-12-25`（來自 `TWO-PLAYER-GAME-SPEC.md` 憲法）：「我們提供，使用者可以不用；我們有了不提供，想要的使用者就覺得不貼心。一致的棋類體驗是重要的。」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

> 用白話記錄「AI 知道、但真人未必清楚」的平台限制、隱藏假設、技術取捨代價與未來升級選項。

- `2026-12-25`｜**純 JS AI 已達天花板，無須拆 WASM 特級大師版**｜Mancala (Kalah) 狀態空間遠小於象棋／圍棋，純 JS 搭配 Alpha-Beta + PVS + Zobrist TT + 殘局精算即可在 L6 P95 ~182ms 達到人類頂尖強度，省去數 MB 權重檔與冷啟動延遲｜無須升級 WASM。
- `2026-12-25`｜**線上 P2P 悔棋目前採直接同步**｜現行 `pvp.js` / `app.js` 已實作線上「電腦輔助雙方同意」彈窗，但線上 `undo` 仍採直接送出同步，尚未對齊棋類憲法 #7 的「玩家對戰悔棋須雙方同意」｜下次雙機 P2P 實測排程時補齊 `undo_req`/`undo_res` 協定與同意彈窗。
- `2026-12-25`｜**離線單檔禁字檢查保護**｜`tools/verify.mjs` 會檢查 `offline.html` 不得包含 `location.reload` / `serviceWorker` / `fetch(` 等字串，`tools/history.mjs` 會將 `localStorage.getItem/setItem/removeItem(` 自動加版本前綴並拒絕 `localStorage.clear()`｜錯誤逃生出口一律改用 `history.go(0)` 與逐鍵呼叫 `safeRemoveStorage()`，勿寫 `localStorage.clear()`。
- `2026-12-25`｜**離線單檔 `file://` 分享連結限制**｜本機雙擊開啟 `offline.html` 時 `location.origin` 為 `'null'`，且 `navigator.share` / `navigator.clipboard` 可能受限｜分享工具統一在 `file://` 或 `localhost` 降級回乾淨正式網址 `https://peterkuo.github.io/mancala/`，剪貼簿失敗時自動走隱藏 `textarea` fallback。
- `2026-12-25`｜**R053 雙軌分享入口取捨**｜保留棋類憲法規定的右上角彎箭頭「獨立分享視窗＋QR Code」，同時在視窗內增設原生系統分享鈕 `#shareNativeBtn`，並於終局結算列（高動機處）提供 `#resultShareBtn`，低誤觸且不遮擋棋盤。
- `2026-12-25`｜**公開清單同步待協調**｜`webApps` 與 `@catalog` 鎖先前常有多款 App 並行排隊，R2 批改由協調者統一批次同步，本專案不直接修改 `webApps`。

## ⭐ 第三層：核心決策與踩坑解法（按重要度排序）

### 關鍵決策（為何這樣做）
- **盤面索引與對面洞公式**：`0..5` 為先手 South (`S1..S6`)、`6` 為 South 大洞、`7..12` 為後手 North (`N1..N6`)、`13` 為 North 大洞；任一小洞對面洞恆為 `12 - idx`。
- **Pie Rule（交換規則）**：僅在先手完成第一整個回合（含連走）交棒給後手時開放（`turn === NORTH && turnIndex === 1 && !pieUsed`）；執行 `SWAP` (`move = -1`) 將盤面旋轉 180°（含兩側大洞 `0..6 ↔ 7..13`）並交回 South 行棋，維持底部恆為 South、頂部恆為 North。
- **L1–L6 鎖版參數**：L1(d1/80/n420/b0.45)、L2(d2/350/n190/b0.22)、L3(d3/800/n120/b0)、L4(d5/3200/det)、L5(d8/20000/det)、L6(d22/500000/det)。
- **R2 規範升級與防禦性設計（`v002`）**：補齊 `schemaVersion: 1` 安全降級、全域錯誤逃生出口 `#errorBanner`、CSS Design Tokens（`--line`、`--tap-min: 44px`）、`:focus-visible`、WCAG AA 對比度（`.accent-btn` 改 `#9a6312` 配白字）、`@media (prefers-reduced-motion: reduce)`、Open Graph meta、`?` / `Esc` / `Ctrl/⌘+S` 快捷鍵契約、1.8s 淡出 Toast，並加入 `tools/smoke.mjs` 與 `.github/workflows/verify.yml`。

### 踩坑與解法（防重踩）
- **`connect-four-` 範本殘留導致封存失敗**：`v001` 沿用範本時 `versions.js` 與 `tools/history.mjs` 殘留 `connect-four-` 下載檔名與 `archive:connect-four:` 前綴，導致與 `verify.mjs` 的 `archive:mancala:` 斷言衝突；已於 `v002` 全數更正並成功封存 `history/v001.html`。
- **AI 搜尋防坑**：根節點排序必用 nullish coalescing (`moveScoresMap.get(b) ?? -INF`)，絕不可用 `||`（否則和局 `0` 被誤判 falsy）；`-0` 須以 `|| 0` 正規化為 `+0`。
- **`@paulmillr/qr` (`qr.js`) 參數**：錯誤更正等級字串為 `'medium'`（非 `'M'`）。
- **`.accent-btn` 對比度陷阱**：舊版 `#c98a2c` 配白字僅約 2.9:1（未達 WCAG AA），已調整為 `#9a6312`（對比度 ≥ 5.3:1）。

## 📥 第四層：近期討論收件區（待壓縮）

> 日常討論拍板、解坑、換題、收尾或點名記錄時自動追加於此；滿 10 則、超過 180 行、滿 30 天或里程碑完成時壓縮上移並清空。
- （目前無未壓縮項目）
