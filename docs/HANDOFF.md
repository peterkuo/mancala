# 專案交接 — Mancala (`mancala`)

## 目標與使用情境
- 符合 10 項棋類實作憲法與 `webapp-kit` 最新規範（含 R098–R100）的純靜態二人對戰 **播棋（Mancala / Kalah）** Web App（`v004`，MIT 授權）。
- 支援全裝置（桌機 `1280×800` 雙欄、手機 `390×844` 單欄 0px 溢出），預設標準 Kalah (6,4)，並透過一鍵預設與 4 維度選項支援 `(6,3)/(6,4)/(6,5)/(6,6)`、連播 Avalanche、空洞捕獲變體與先手交換 Pie Rule。

## 使用者已確認的偏好、專案例外及原因
- 單一純 JS 輕量版（MIT）：Alpha-Beta + PVS + Zobrist TT + 殘局精算在純 JS 已達人類天花板（L6 P95 182ms），無須拆出 WASM 特級大師版。
- 10 項憲法清單功能保留；刻意不納入西非播棋（Oware / Awale）。
- R2 本輪（`v002`）使用者授權全權升級最新 `webapp-kit` 規範（`d6540e5`）、UI 打磨、封存 `v001`、補 CI 並自動 `git` & `gh` 發布（不修改 `webApps` 公開清單，由協調者統一批次同步）。

## 檔案分工、資料保存、版本與快取機制
- 核心模組：`engine.js`（純不可變規則與編解碼，本輪未動）、`ai.js`（Zobrist TT + PVS + 殘局精算 + `opponentLevel`，本輪未動）、`classics.js`（8 題經典題庫）、`pvp.js`（WebRTC P2P + 8 人觀戰 + 封包驗證）、`app.js`（UI/動畫/R053 分享/防禦性儲存/全域錯誤逃生/快捷鍵）、`locales.js`（18 語系）、`qr.js`（`@paulmillr/qr` MIT）。
- 本機保存：`localStorage` 鍵 `mancala:state:v1`（含 `schemaVersion: 1`，損毀 JSON 自動清除安全降級）、`mancala:lang`、`mancala:theme`；全域錯誤逃生出口 `#errorBanner` 提供逐鍵重設設定與重新載入（使用 `history.go(0)`）。
- 版本與歷史：`version.js` = `v004`；`history/v002.html`（`b79ba729fba82b258afd9b88f98bd75a8f82d52d`）與 `history/v001.html` 已封存於 `history/index.json`；`sw.js` 採瀏覽器自動更新／主畫面安裝版手動更新雙軌快取。
- CI 自動驗證：`.github/workflows/verify.yml` ＋ `tools/smoke.mjs`（涵蓋 `verify.mjs`、`audit-mancala.mjs`、`audit-mutation.mjs`、Playwright 桌機/手機煙霧測試與 Pages 發布後檢查）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `v003` `offline.html`，已通過 `tools/verify.mjs` 16/16、`fixedHTML(v003)` 與 `stability-smoke` 5/5 門檻（無外部請求、完整內嵌 MIT 授權條款、`file://` 分享連結自動降級至 `https://peterkuo.github.io/mancala/#fen=...`）。
- 圖示由 `tools/icons.mjs` 程式生成原創木質播棋盤 PNG（180/192/512）。

## 本輪（`v004`）Wave 2 對齊紀錄（2026-12-27，`TWO-PLAYER-GAME-SPEC.md` v2＋`R163` 護眼配色）
- **R111/R168 `<dialog>` 排序修復**：將 `#helpDialog` 移至所有 `<dialog>` 最前方，清除 `multi-dialog-help-order` 警告（並順帶修正 `site.js` 更新重整判斷對象）。
- **`R163` 護眼背景與功能區配色**：於「？」偏好設定新增 6 組校準色票與自訂 `<input type="color">`（WCAG 亮度推導 `--surface`/`--surface-2`/`--line`/`--ink`/`--danger` 及各橫幅變數），持久化至 `mancala:bgTheme`／`mancala:bgCustom`（並納入 `#errorResetBtn` 清理），深色微降棋盤亮度濾鏡並附 `evalBasisNote`。
- **`v2` 體驗升級（保留 `engine.js`/`ai.js`/`classics.js` 零更動）**：新增 `#evalBar` 勝率條（絕對於 `#boardWrap` 頂緣 `4px`，0px 擠移）、猜招防洩題（暫停評估並鎖定 `#evalBtn`，退出／接手自動恢復）、線上認輸 3 秒二次確認（`R099`）與 18 語系 11 個新鍵值，重建 `offline.html`（`v004`）。
- **驗收與備註**：`verify.mjs` **16/16 PASS**、`stability-lint` **0 error, 0 warn**（已對齊 `R110/R174` 精確白名單並直接於 `index.html` 靜態掛載 `href="https://peterkuo.github.io/webApps/"`）、`stability-smoke` **8/8 gates PASS**。

## 本輪（`v003`）依 `docs/REVIEW.md` 修繕摘要
- **修復 3 處關鍵 Bug 與分享遺漏**：
  - 本地雙人（`2P Local`）點擊 `#swapBtn` 實作 180° 棋盤視角翻轉（`.board-wrap.flipped`）並切換按鈕文案為「翻轉視角」與 Toast 提示，消除空包彈。
  - `#newGameBtn` 移除 `.primary` 主色強迫焦點，並於對局進行中（`ply >= 4` 且未終局）加入 4 秒二次確認防誤觸機制（R099）與 Top-Layer Toast 提示。
  - 修復 `getResultShareUrl()` 與 `#shareNativeBtn` 遺漏 `#fen=` 的不一致，統一保留 `#fen=`（或線上 `?room=`）且終局分享文案帶入規則與比分。
- **主頁 80/20 減法瘦身與文案白話化**：
  - 清空板底 `.board-meta`（將 `#animToggleBtn`、3 顆 `.theme-btn` 與頂部 `#language` 收進 `#helpDialog` 頂端「外觀與偏好設定」區，將 `#rulePill` 併入 `.status-strip` 右側）。
  - `#evalStrength` 改為開啟 `#evalBtn` 時才展開（`.eval-group.eval-off` 單欄收合），避免與 `#levelSelect` 打架。
  - `#exactBanner` 改以白話顯示精算子差（領先／落後／和局）、`#modeDialog` 補上變體規則白話提示、修正 `index.html` 靜態版本殘留 `v001` → `v003`，手機小洞降低彩點干擾提升數字辨識度。
- **核心手感差異化**：
  - 新增純規則「懸停／聚焦落子終點預覽」（落點框、再走一次大洞暖金光環、捕獲敵洞＋大洞光環）。
  - 新增桌面鍵盤流：`1–6` 直接播撒對應己方小洞、`← / →` 悔棋／前進（打譜模式下為上步／下步）。
  - 補齊多語鍵值（`en` / `zh-TW` / `zh-CN` 完整翻譯＋其餘 15 語系安全 fallback）並封存 `history/v002.html`。

## 本輪（`v002`）規範升級、Bug 修復與 UI 打磨
- **修復 3 處範本殘留 Bug**：`versions.js` 與 `tools/history.mjs` 的 `connect-four-` 下載檔名及 `archive:connect-four:` 前綴改為 `mancala-` / `archive:mancala:`，成功解除封存失敗阻塞。
- **防禦性前端與微互動契約**：`schemaVersion: 1` 安全降級、全域 `error`/`unhandledrejection` 自救橫條 `#errorBanner`、Toast 統一 1.8s 自動淡出不擠版面、`Esc` / `?` / `Ctrl/⌘+S` 快捷鍵、`prefers-reduced-motion` 同步關閉 JS 播撒延遲。
- **Design Tokens、無障礙與 Open Graph**：補齊 `--line`、`--tap-min: 44px`、`:focus-visible`（棋洞採暖金白框）、主要互動目標 ≥ 44×44px、修正 `.accent-btn` WCAG AA 對比度（`#9a6312` 配白字 ≥ 5.3:1）、補 `og:type`/`og:title`/`og:description` 與 `author`、補齊 18 語系新鍵與頂部控制列 `aria-label`/`title` 多語更新。
- **R053 分享按鈕**：保留棋類憲法右上角獨立彎箭頭 `#shareBtn` 開啟 QR 分享彈窗，內增 `#shareNativeBtn`（優先 `navigator.share`，失敗/不支援降級剪貼簿＋隱藏 `textarea` fallback 並彈 1.8s Toast）；並於終局結算列新增高動機 `#resultShareBtn`（低誤觸、不遮擋主操作）。
- **四層知識庫**：`docs/KNOWLEDGE.md` 已對齊 `webapp-kit/template/docs/KNOWLEDGE.md` 四層黃金結構並精簡 ≤ 150 行。

## 本機預覽、測試、建置及發布指令
- 預覽：`node tools/preview.mjs 4194`
- 編版／離線檔／封存：`node tools/prepare-preview.mjs`、`node tools/offline.mjs`、`node tools/history.mjs <full-commit-sha>`
- 驗收：`node --test tools/verify.mjs`、`node tools/audit-mancala.mjs`、`node tools/audit-mutation.mjs`、`node tools/calibrate-levels.mjs --games 60`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/mancala`（公開，MIT）
- 分支與 Pages 來源：`main` 根目錄（`/`），`https_enforced: true`
- 正式網址：`https://peterkuo.github.io/mancala/`
- 上一版：`v002`（`b79ba729fba82b258afd9b88f98bd75a8f82d52d`，已封存至 `history/v002.html`）
- 清單同步狀態：本輪已於 `v003` 排入 `directory-queue`（或由總控統一批次同步 `webApps` 公開清單）。

## 已測項目與結果、實機待測項目
- `v003` 全數通過：
  - `tools/verify.mjs`：**16/16 PASS**（18 語系、`offline.html`、`sw.js`、`history/v002.html` & `v001.html` 隔離驗證）
  - `tools/audit-mancala.mjs`：**Gates 1, 2, 3, 5 PASS**（2,500 局 / 108,483 步 0 誤差、180° 對稱、殘局精算、16/16 P2P 故障注入）
  - `tools/audit-mutation.mjs`：**12/12 KILLED (100.0%)**
  - `webapp-kit/tools/stability-lint.mjs mancala`：**0 error(s), 0 warn(s) PASS**
  - `webapp-kit/tools/stability-smoke.mjs mancala`：**5/5 gates PASS**
  - `fixedHTML(v002)`：**PASS**
  - 暫存 Headless Edge CDP 煙霧測試（靜態掃描＋桌面 `1280×800`＋手機 `390×844`＋離線單檔 `file://`）：0 錯誤、0px 溢出、8/8 主按鍵 ≥ 44×44px、`schemaVersion: 1` 還原與損毀 JSON 安全降級、R053 分享降級複製＋1.8s Toast 零版面偏移＋QR 可見、`?` 快捷鍵、歷史面板顯示 `mancala-v001.html`、終局 `#resultShareBtn`、全域錯誤逃生條、`file://` 乾淨正式網址分享 **ALL PASS**。
- L1–L6 校準（`engine.js` / `ai.js` 自 `v001` 未改動，沿用鎖版證據）：87.5% / 79.2% / 75.0% / 69.2% / 67.5%，L3–L6 漏殺 0%，L4–L6 確定性 100%，L6 P95 182.0ms。
- 實機待測：iPhone / Android 實機觸控手感與原生 `navigator.share` 面板、雙機線上 P2P 掃碼實測。

## 已知限制與下一步
- 待日後升級：線上 P2P 悔棋目前採直接同步，建議下次雙機 P2P 改版補上雙方同意彈窗（對齊棋類憲法 #7）。
- 待協調者同步：`webApps` 公開清單版號與簡介同步至 `v002`。

## 2026-12-29 · wave4 MANCALA-P3-001

已修正「連走紀錄的星號缺少就地解釋」。Chrome 本機與離線版回測及專案驗證 16 項通過，靜態檢查無新增項目。v005 僅本機預覽，未提交、未發布。

## T5 靜態回測 · v005

已處理 moreapps-id-nonstandard。Chrome 網頁與離線版、專案測試 16 項及 strict 通過。沿用本機候選，未提交、未發布。
