# Mancala

Play online: **https://peterkuo.github.io/mancala/**

More apps by TaiOne: https://peterkuo.github.io/webApps/

Classic **Mancala (Kalah)** static Web App built with zero external runtime dependencies, pure-JS Grandmaster AI (Alpha-Beta + PVS + Zobrist TT + Exact Endgame Solver), 4-dimension rule variants, study library, endgame setup, and serverless WebRTC P2P multiplayer with spectators.

## Features

- **Standard Kalah (6,4) & Variants**: Switch between `(6,3)`, `(6,4)`, `(6,5)`, `(6,6)`, **Avalanche (Relay)** sowing, **Empty-Pit Capture** (`opposite > 0` or `always`), and **Pie Rule (Swap)** via one-click presets or custom toggles.
- **Calibrated L1–L6 AI & Live Evaluation**: Pure-JS Negamax Alpha-Beta + PVS + Zobrist Transposition Table + Exact Endgame Solver. Single-player evaluation adapts expected win percentage to your chosen AI level (`opponentLevel`) without hiding blunders, and switches to exact seed difference (`W+8 / D0 / L4`) in solved endgames.
- **Study Library & Endgame Setup**: Curated opening, tactical, endgame, and variant studies (with auto-play, guess mode, and takeover/return), plus an interactive endgame builder with shareable URLs and QR codes.
- **Save / Load & Share**: Export/import position codes (`K4S00|...`) and text move records (`.txt`), plus standalone QR sharing.
- **Online P2P + Spectators**: 4-digit room code & QR join via PeerJS Cloud signaling, up to 8 read-only spectators, and mutual-consent 2P computer assist.
- **Offline-Ready & 18 Languages**: Installable PWA (Safari / Chrome Add to Home Screen) plus downloadable standalone `offline.html`.

## Local Preview & Verification

```sh
node tools/preview.mjs 4194
node tools/offline.mjs
node --test tools/verify.mjs
node tools/audit-mancala.mjs
node tools/audit-mutation.mjs
node tools/calibrate-levels.mjs --games 60
```

## License

MIT License — © 2026 TaiOne.
