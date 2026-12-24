# 專案交接 — Mancala (`mancala`)

## 目標與使用情境
- 建立符合 10 項棋類實作憲法的純靜態二人對戰 **播棋（Mancala / Kalah）** Web App（`v001`，MIT 授權）。
- 支援全裝置（桌機 `1280×800` 雙欄、手機 `390×844` 單欄 0px 溢出），預設標準 Kalah (6,4)，並透過一鍵預設與 4 維度選項支援 `(6,3)/(6,4)/(6,5)/(6,6)`、連播 Avalanche、空洞捕獲變體與先手交換 Pie Rule。

## 使用者已確認的偏好、專案例外及原因
- 單一純 JS 輕量版（MIT）：Alpha-Beta + PVS + Zobrist TT + 殘局精算在純 JS 已達人類天花板（L6 P95 182ms），無須拆出 WASM 特級大師版。
- 10 項憲法清單全數實作、零省略（公開資訊棋類不需 Commit-Reveal）。
- 刻意不納入西非播棋（Oware / Awale），避免盤面與規則差異過大破壞體驗。

## 檔案分工、資料保存、版本與快取機制
- 核心模組：`engine.js`（純不可變規則與編解碼）、`ai.js`（Zobrist TT + PVS + 殘局精算 + `opponentLevel`）、`classics.js`（8 題經典題庫）、`pvp.js`（WebRTC P2P + 8 人觀戰 + 封包驗證）、`app.js`（UI/動畫/互動）、`locales.js`（18 語系）、`qr.js`（`@paulmillr/qr` MIT）。
- 本機保存：`localStorage` 鍵 `mancala:state:v1`、`mancala:lang`、`mancala:theme`。
- 版本：`version.js` = `v001`；`sw.js` 採瀏覽器自動更新／主畫面安裝版手動更新雙軌快取。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/offline.mjs` 產生 `offline.html`，已通過 `tools/verify.mjs` 16/16 驗收（無外部請求、完整內嵌 MIT 授權條款）。
- 圖示由 `tools/icons.mjs` 程式生成原創木質播棋盤 PNG（180/192/512）。

## 本機預覽、測試、建置及發布指令
- 區網預覽（已啟動於背景）：`node tools/preview.mjs 4194 --lan 192.168.1.25` → `http://192.168.1.25:4194`
- 驗收：`node --test tools/verify.mjs`、`node tools/audit-mancala.mjs`、`node tools/audit-mutation.mjs`、`node tools/calibrate-levels.mjs --games 60`

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/mancala`（公開，MIT）
- 分支與 Pages 來源：`main` 根目錄（`/`），`https_enforced: true`
- 正式網址：`https://peterkuo.github.io/mancala/`
- 首版提交：`b0f956cbe6418e4c381b49d3aed0bd59790b6084`（`v001`，GitHub Pages API 查證 `status: built`）
- 清單同步狀態：因發布當下 `webApps` 與 `@catalog` 鎖正由其他 11+ 款 App 批次排隊佔用，尚未寫入；待鎖空閒後執行 `node C:\projects\webApp\webapp-kit\tools\catalog.mjs --add mancala "播棋"` 與 `node C:\projects\webApp\webapp-kit\tools\publish-app.mjs mancala --sync` 即可補齊。

## 已測項目與結果、實機待測項目
- 已測全部通過（詳見 `AUDIT_REPORT.md`）：
  - Gate 1 差分（2,500 局 / 108,483 步 / 6 變體）：PASS
  - Gate 2 不變量與 180° 對稱：PASS
  - Gate 3 戰術回歸、殘局精算與 `opponentLevel`：PASS
  - Gate 4 隔離環境 12 題定向突變：12/12 KILLED (100%)
  - Gate 5 P2P 故障注入（16 題）：PASS
  - Gate 6 `verify.mjs` 16/16 + 實機 Headless Edge 雙視窗 E2E（`1280×800` & `390×844`、0 錯誤、0px 溢出、QR `180×180px`）：PASS
  - L1–L6 校準：87.5% / 79.2% / 75.0% / 69.2% / 67.5%，L3–L6 漏殺 0%，L4–L6 確定性 100%，L6 P95 182.0ms：ALL PASS
- 實機待測：iPhone / Android 實機觸控手感與線上雙機 P2P 掃碼實測。

## 已知限制與下一步
- `mancala` `v001` 已正式發布至 `https://peterkuo.github.io/mancala/`。
- 待補：等 `webApps` / `@catalog` 鎖佇列消化後補登 Local 清單並同步至 `webApps` 公開目錄。
