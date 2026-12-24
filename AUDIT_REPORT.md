# Mancala (Kalah) — 6-Gate Quality Audit & L1–L6 Calibration Report (`v001`)

Date: 2026-12-25

## 1. 6 Quality Verification Gates

| Gate | Description | Result | Evidence |
| --- | --- | --- | --- |
| **Gate 1** | Independent Reference Model Differential Testing | **PASS** | `tools/audit-mancala.mjs` — 2,500 games / 108,483 plies across 6 rule variants (`(6,4)`, `(6,3)`, `(6,5)`, `always-capture`, `pie-rule`, `avalanche`), 0 mismatches, 100% seed conservation |
| **Gate 2** | Property-Based Invariants & 180° Symmetry | **PASS** | 3,471 180° rotation symmetry checks, 3,477 Undo round-trips, 3,477 position codec round-trips, 8/8 Study classics verified |
| **Gate 3** | AI Tactics, Exact Endgame & `opponentLevel` | **PASS** | Immediate 1-move wins, 11-seed ambush captures, exact endgame solver verified 100% against brute-force minimax (including `0` draw exactness), `opponentLevel` monotonicity & blunder honesty verified |
| **Gate 4** | Isolated Targeted Mutation Testing (12 P0/P1 Mutants) | **PASS** | `tools/audit-mutation.mjs` — **12/12 KILLED (100.0%)** in isolated temp directory |
| **Gate 5** | P2P Fault Injection & Malformed Packet Resistance | **PASS** | 16/16 adversarial cases rejected (spectator write, duplicate/out-of-order seq, stale `matchId`, rules mismatch, wrong turn/side, illegal moves, corrupt sync/FEN, assist consent, resign) |
| **Gate 6** | `webapp-kit` (`verify.mjs`) + Dual-Viewport Real Edge E2E | **PASS** | `verify.mjs` **16/16 PASS** (18 languages, `offline.html`, `sw.js`, `site.js`, `download.js`, `versions.js`); Real Headless Edge E2E **Desktop `1280×800` & Mobile `390×844`**: 0 console/page/HTTP errors, 0px horizontal overflow, QR `<svg>` `180×180px` rendered visible, gameplay/eval(`opponentLevel`)/Study/Setup/Import/Avalanche/Reload all verified |

## 2. L1–L6 Difficulty Calibration (`tools/calibrate-levels.mjs --games 60`)

Seed: `20261225`, 30 balanced 4-ply openings × South/North side swap = 60 games per adjacent pair.

| Pair | W | D | L | Score% | Elo | Status (65%–92%) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| L2 vs L1 | 52 | 1 | 7 | **87.5%** | +338 | PASS |
| L3 vs L2 | 46 | 3 | 11 | **79.2%** | +232 | PASS |
| L4 vs L3 | 44 | 2 | 14 | **75.0%** | +191 | PASS |
| L5 vs L4 | 40 | 3 | 17 | **69.2%** | +140 | PASS |
| L6 vs L5 | 39 | 3 | 18 | **67.5%** | +127 | PASS |

- **Blunder Floor (L3–L6)**: **0.0%** across all tactical win & capture positions.
- **Determinism (L4–L6)**: **3/3 (100%)** identical across 5 repeated runs; **L6 vs `evaluateMoves(6)` = 3/3 (100%)** agreement.
- **Latency (P95)**: L1 `0.0ms`, L2 `0.0ms`, L3 `0.1ms`, L4 `0.6ms`, L5 `4.9ms` (limit `<= 400ms`), L6 **`182.0ms`** (limit `<= 1000ms`).
