# Mancala (`mancala`) — 專案規範

- 本專案為 `C:\projects\webApp` 下的獨立二人對戰棋類 Web App（MIT 授權，單一純 JS 輕量版）。
- 開工前必讀：
  1. `C:\projects\webApp\webapp-kit\AGENTS.md`
  2. `C:\projects\webApp\webapp-kit\docs\TWO-PLAYER-GAME-SPEC.md`（10 項棋類實作憲法）
  3. `C:\projects\webApp\webapp-kit\docs\KNOWLEDGE-TWO-PLAYER.md`
  4. 本專案 `docs/HANDOFF.md` 與 `docs/KNOWLEDGE.md`
- 常用驗證指令：
  - 預覽：`node tools/preview.mjs 4194 --lan 192.168.1.25`
  - 重建離線檔與基礎檢查：`node tools/offline.mjs && node --test tools/verify.mjs`
  - 品質驗收：`node tools/audit-mancala.mjs && node tools/audit-mutation.mjs`
  - L1–L6 校準：`node tools/calibrate-levels.mjs --games 60`
