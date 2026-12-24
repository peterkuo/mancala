'use strict';

// High-performance pure-JS Mancala / Kalah AI Engine:
// Negamax Alpha-Beta + PVS + Zobrist Transposition Table + Exact Endgame Solver
// + Calibrated L1-L6 Difficulty Ladder + opponentLevel Expected Win-Rate Model.
const MancalaAI = (() => {
  const E = typeof MancalaEngine !== 'undefined' ? MancalaEngine : require('./engine.js');

  const INF = 1000000;
  const EXACT_WIN_BASE = 200000; // Proven terminal / majority win-loss score scale
  const EXACT_SCALE = 100;       // 1 seed diff = 100 points in exact mode

  // Transposition Table (262,144 entries, typed arrays for zero GC overhead)
  const TT_BITS = 18;
  const TT_SIZE = 1 << TT_BITS;
  const TT_MASK = TT_SIZE - 1;
  const TT_EXACT = 1;
  const TT_LOWER = 2;
  const TT_UPPER = 3;

  const ttKeyHi = new Uint32Array(TT_SIZE);
  const ttKeyLo = new Uint32Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Uint8Array(TT_SIZE);
  const ttMove = new Int8Array(TT_SIZE);
  const ttGen = new Uint16Array(TT_SIZE);
  let currentGen = 1;

  // Deterministic Zobrist keys (14 pits x 100 seed counts, turn, pie, rule variant)
  const MAX_SEEDS_ZOB = 100;
  const zobHi = new Uint32Array(14 * MAX_SEEDS_ZOB);
  const zobLo = new Uint32Array(14 * MAX_SEEDS_ZOB);
  let zobTurnHi = 0, zobTurnLo = 0;
  let zobPieHi = 0, zobPieLo = 0;

  (function initZobrist() {
    let s = 0x51a7b3c9 >>> 0;
    const next32 = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
    for (let i = 0; i < zobHi.length; i++) {
      zobHi[i] = next32();
      zobLo[i] = next32();
    }
    zobTurnHi = next32();
    zobTurnLo = next32();
    zobPieHi = next32();
    zobPieLo = next32();
  })();

  function computeHash(pits, turn, pieAvail) {
    let hi = 0;
    let lo = 0;
    for (let i = 0; i < 14; i++) {
      const c = pits[i] < MAX_SEEDS_ZOB ? pits[i] : MAX_SEEDS_ZOB - 1;
      const idx = i * MAX_SEEDS_ZOB + c;
      hi = (hi ^ zobHi[idx]) >>> 0;
      lo = (lo ^ zobLo[idx]) >>> 0;
    }
    if (turn === E.NORTH) {
      hi = (hi ^ zobTurnHi) >>> 0;
      lo = (lo ^ zobTurnLo) >>> 0;
    }
    if (pieAvail) {
      hi = (hi ^ zobPieHi) >>> 0;
      lo = (lo ^ zobPieLo) >>> 0;
    }
    return [hi, lo];
  }

  function clearTT() {
    currentGen = (currentGen + 1) & 0xffff;
    if (currentGen === 0) {
      ttGen.fill(0);
      currentGen = 1;
    }
  }

  // Fast in-place move execution onto a scratch Uint8Array(14) for ultra-fast search
  function fastApply(srcPits, dstPits, turn, move, rules, pieAvail) {
    for (let i = 0; i < 14; i++) dstPits[i] = srcPits[i];

    if (move === E.PIE_SWAP) {
      for (let i = 0; i < 7; i++) {
        const tmp = dstPits[i];
        dstPits[i] = dstPits[7 + i];
        dstPits[7 + i] = tmp;
      }
      return { nextTurn: E.SOUTH, nextPie: false, finished: false, extraTurn: false, captured: 0 };
    }

    const myStore = turn === E.SOUTH ? 6 : 13;
    const oppStore = turn === E.SOUTH ? 13 : 6;
    const startPit = turn === E.SOUTH ? move : 7 + move;
    let cur = startPit;
    let extraTurn = false;
    let captured = 0;

    if (rules.sow === 'avalanche') {
      let relays = 0;
      while (relays < 256) {
        let hand = dstPits[cur];
        dstPits[cur] = 0;
        while (hand > 0) {
          cur = (cur + 1) % 14;
          if (cur === oppStore) continue;
          dstPits[cur]++;
          hand--;
        }
        if (cur === myStore) {
          extraTurn = true;
          break;
        }
        if (dstPits[cur] > 1) {
          relays++;
          continue;
        }
        break;
      }
    } else {
      let hand = dstPits[cur];
      dstPits[cur] = 0;
      while (hand > 0) {
        cur = (cur + 1) % 14;
        if (cur === oppStore) continue;
        dstPits[cur]++;
        hand--;
      }
      if (cur === myStore) {
        extraTurn = true;
      } else if ((turn === E.SOUTH ? cur < 6 : (cur >= 7 && cur < 13)) && dstPits[cur] === 1) {
        const opp = 12 - cur;
        const oppSeeds = dstPits[opp];
        if (oppSeeds > 0 || rules.capture === 'always') {
          captured = dstPits[cur] + oppSeeds;
          dstPits[myStore] += captured;
          dstPits[cur] = 0;
          dstPits[opp] = 0;
        }
      }
    }

    // Check endgame
    let sSum = dstPits[0] + dstPits[1] + dstPits[2] + dstPits[3] + dstPits[4] + dstPits[5];
    let nSum = dstPits[7] + dstPits[8] + dstPits[9] + dstPits[10] + dstPits[11] + dstPits[12];
    if (sSum === 0 || nSum === 0) {
      dstPits[6] += sSum;
      dstPits[13] += nSum;
      dstPits[0] = dstPits[1] = dstPits[2] = dstPits[3] = dstPits[4] = dstPits[5] = 0;
      dstPits[7] = dstPits[8] = dstPits[9] = dstPits[10] = dstPits[11] = dstPits[12] = 0;
      return { nextTurn: extraTurn ? turn : (turn === E.SOUTH ? E.NORTH : E.SOUTH), nextPie: false, finished: true, extraTurn: false, captured };
    }

    const nextTurn = extraTurn ? turn : (turn === E.SOUTH ? E.NORTH : E.SOUTH);
    const nextPie = extraTurn ? pieAvail : false;
    return { nextTurn, nextPie, finished: false, extraTurn, captured };
  }

  // Heuristic evaluation from perspective of `turn` (in centi-seeds; 100 ≈ 1 seed advantage)
  function evaluateBoard(pits, turn, rules) {
    const myStore = turn === E.SOUTH ? pits[6] : pits[13];
    const oppStore = turn === E.SOUTH ? pits[13] : pits[6];
    const myBase = turn === E.SOUTH ? 0 : 7;
    const oppBase = turn === E.SOUTH ? 7 : 0;

    let mySide = 0;
    let oppSide = 0;
    let myExtraReady = 0;
    let myCaptureThreat = 0;
    let myRightWeight = 0;
    let oppRightWeight = 0;

    for (let i = 0; i < 6; i++) {
      const m = pits[myBase + i];
      const o = pits[oppBase + i];
      mySide += m;
      oppSide += o;
      myRightWeight += m * (i + 1);
      oppRightWeight += o * (i + 1);
      if (m === 6 - i) myExtraReady++;
      if (rules.sow === 'standard' && m === 0 && pits[oppBase + (5 - i)] > 0) {
        myCaptureThreat += Math.min(8, pits[oppBase + (5 - i)]);
      }
    }

    const total = myStore + oppStore + mySide + oppSide;
    const half = total / 2;

    // Proven majority win/loss in standard games
    if (myStore > half) {
      return EXACT_WIN_BASE + (myStore - oppStore) * EXACT_SCALE + (mySide - oppSide) * 8;
    }
    if (oppStore > half) {
      return -EXACT_WIN_BASE + (myStore - oppStore) * EXACT_SCALE + (mySide - oppSide) * 8;
    }

    // Standard Kalah positional heuristic:
    // - Store lead is primary (100 per seed)
    // - Side control (keeping seeds on own side to avoid starvation and maintain tempo)
    // - Ready extra turns and rightmost pit density
    let score = (myStore - oppStore) * 115;
    score += (mySide - oppSide) * 28;
    score += myExtraReady * 35;
    score += (myRightWeight - oppRightWeight) * 2;
    score += myCaptureThreat * 6;
    return Math.round(score);
  }

  function terminalScore(pits, turn) {
    const diff = turn === E.SOUTH ? (pits[6] - pits[13]) : (pits[13] - pits[6]);
    if (diff > 0) return EXACT_WIN_BASE + diff * EXACT_SCALE;
    if (diff < 0) return -EXACT_WIN_BASE + diff * EXACT_SCALE;
    return 0;
  }

  function isExactScore(score) {
    return Math.abs(score) >= EXACT_WIN_BASE / 2;
  }

  function scoreToSeedDiff(score) {
    if (score >= EXACT_WIN_BASE / 2) return Math.round((score - EXACT_WIN_BASE) / EXACT_SCALE) || 0;
    if (score <= -EXACT_WIN_BASE / 2) return Math.round((score + EXACT_WIN_BASE) / EXACT_SCALE) || 0;
    return Math.round(score / 115) || 0;
  }

  // Reusable depth-indexed scratch buffers to avoid allocations in hot loop
  const MAX_PLY = 64;
  const scratchPits = Array.from({ length: MAX_PLY + 2 }, () => new Uint8Array(14));

  // Level configurations (tuned & calibrated via tools/calibrate-levels.mjs)
  const LEVEL_CONFIGS = {
    1: { maxDepth: 1,  maxNodes: 80,     noise: 420, blunderProb: 0.45, deterministic: false },
    2: { maxDepth: 2,  maxNodes: 350,    noise: 190, blunderProb: 0.22, deterministic: false },
    3: { maxDepth: 3,  maxNodes: 800,    noise: 120, blunderProb: 0.0,  deterministic: false },
    4: { maxDepth: 5,  maxNodes: 3200,   noise: 0,   blunderProb: 0.0,  deterministic: true  },
    5: { maxDepth: 8,  maxNodes: 20000,  noise: 0,   blunderProb: 0.0,  deterministic: true  },
    6: { maxDepth: 22, maxNodes: 500000, noise: 0,   blunderProb: 0.0,  deterministic: true  }
  };

  // Expected win-rate offset when human plays against AI of level 1..6 (for opponentLevel UI)
  const OPP_MODEL = {
    1: { eloOffset: 420, scale: 260 },
    2: { eloOffset: 280, scale: 280 },
    3: { eloOffset: 165, scale: 310 },
    4: { eloOffset: 85,  scale: 330 },
    5: { eloOffset: 30,  scale: 350 },
    6: { eloOffset: 0,   scale: 360 }
  };

  function scoreToWinProb(score, opponentLevel) {
    // Exact proven loss or win
    if (score >= EXACT_WIN_BASE / 2) {
      return 0.995;
    }
    if (score <= -EXACT_WIN_BASE / 2) {
      // Never hide a proven forced loss even against weak AI
      return opponentLevel && opponentLevel <= 2 ? 0.12 : 0.005;
    }
    const model = (opponentLevel && OPP_MODEL[opponentLevel]) || OPP_MODEL[6];
    // Never mask severe blunders (e.g. down > 6 seeds)
    let offset = model.eloOffset;
    if (score < -500) {
      const penalty = Math.min(1, (-score - 500) / 700);
      offset = Math.round(offset * (1 - 0.85 * penalty));
    }
    const effective = score + offset;
    const p = 1 / (1 + Math.exp(-effective / model.scale));
    return Math.max(0.01, Math.min(0.99, p));
  }

  function generateOrderedMoves(pits, turn, rules, pieAvail, ttBest) {
    const base = turn === E.SOUTH ? 0 : 7;
    const moves = [];
    const scores = [];

    for (let i = 5; i >= 0; i--) {
      const cnt = pits[base + i];
      if (cnt === 0) continue;
      let order = i * 4;
      if (i === ttBest) order += 10000;
      else {
        const distToStore = 6 - i;
        if (cnt === distToStore || (cnt > 13 && (cnt - distToStore) % 13 === 0)) {
          order += 500 + i * 10; // Extra turn priority, rightmost first!
        } else if (rules.sow === 'standard' && cnt < distToStore) {
          const land = base + i + cnt;
          if (pits[land] === 0 && (pits[12 - land] > 0 || rules.capture === 'always')) {
            order += 300 + pits[12 - land] * 15; // Capture priority
          }
        }
      }
      moves.push(i);
      scores.push(order);
    }

    if (pieAvail) {
      moves.push(E.PIE_SWAP);
      scores.push(E.PIE_SWAP === ttBest ? 10000 : 250);
    }

    // Insertion sort descending (at most 7 moves)
    for (let i = 1; i < moves.length; i++) {
      const m = moves[i];
      const sc = scores[i];
      let j = i - 1;
      while (j >= 0 && scores[j] < sc) {
        moves[j + 1] = moves[j];
        scores[j + 1] = scores[j];
        j--;
      }
      moves[j + 1] = m;
      scores[j + 1] = sc;
    }
    return moves;
  }

  function searchPosition(state, cfg) {
    const rules = state.rules;
    const rootPits = scratchPits[0];
    for (let i = 0; i < 14; i++) rootPits[i] = state.pits[i];
    const rootTurn = state.turn;
    const rootPie = E.canPieSwap(state);
    const total = E.totalSeeds(state.pits);
    const half = total / 2;

    clearTT();

    let nodes = 0;
    let aborted = false;
    let hitHorizon = false;
    const maxNodes = cfg.maxNodes;
    let solvedExact = false;

    function negamax(pits, turn, pieAvail, depth, alpha, beta, ply) {
      nodes++;
      if (nodes >= maxNodes) {
        aborted = true;
        return evaluateBoard(pits, turn, rules);
      }

      // Check immediate store majority cutoff (exact win/loss already sealed)
      const myStore = turn === E.SOUTH ? pits[6] : pits[13];
      const oppStore = turn === E.SOUTH ? pits[13] : pits[6];
      const rem = total - myStore - oppStore;
      if (rem === 0) {
        return terminalScore(pits, turn);
      }
      if (depth <= 0 || ply >= MAX_PLY) {
        hitHorizon = true;
        return evaluateBoard(pits, turn, rules);
      }

      // Mate / majority bound pruning: even if all remaining seeds go to opponent, we still win
      const [hHi, hLo] = computeHash(pits, turn, pieAvail);
      const ttIdx = hLo & TT_MASK;
      let ttBest = -2;
      if (ttGen[ttIdx] === currentGen && ttKeyHi[ttIdx] === hHi && ttKeyLo[ttIdx] === hLo) {
        ttBest = ttMove[ttIdx];
        if (ttDepth[ttIdx] >= depth) {
          const sc = ttScore[ttIdx];
          const fl = ttFlag[ttIdx];
          if (fl === TT_EXACT) return sc;
          if (fl === TT_LOWER && sc >= beta) return sc;
          if (fl === TT_UPPER && sc <= alpha) return sc;
        }
      }

      const moves = generateOrderedMoves(pits, turn, rules, pieAvail, ttBest);
      if (moves.length === 0) {
        return terminalScore(pits, turn);
      }

      const origAlpha = alpha;
      let bestScore = -INF;
      let bestMove = moves[0];
      const childPits = scratchPits[ply + 1];

      for (let i = 0; i < moves.length; i++) {
        const mv = moves[i];
        const res = fastApply(pits, childPits, turn, mv, rules, pieAvail);
        let score;

        if (res.finished) {
          score = terminalScore(childPits, turn);
        } else if (res.nextTurn === turn) {
          // Extra turn: same player moves again; do NOT flip sign or alpha/beta!
          // Keep full depth on extra turns in small depth, or decrement by 1 to guarantee termination.
          const nextDepth = depth - 1;
          score = negamax(childPits, turn, res.nextPie, nextDepth, alpha, beta, ply + 1);
        } else {
          // PVS zero-window search after first move
          if (i === 0) {
            score = -negamax(childPits, res.nextTurn, res.nextPie, depth - 1, -beta, -alpha, ply + 1);
          } else {
            score = -negamax(childPits, res.nextTurn, res.nextPie, depth - 1, -alpha - 1, -alpha, ply + 1);
            if (!aborted && score > alpha && score < beta) {
              score = -negamax(childPits, res.nextTurn, res.nextPie, depth - 1, -beta, -alpha, ply + 1);
            }
          }
        }

        if (aborted) return bestScore > -INF ? bestScore : evaluateBoard(pits, turn, rules);

        if (score > bestScore) {
          bestScore = score;
          bestMove = mv;
        }
        if (score > alpha) alpha = score;
        if (alpha >= beta) break;
      }

      if (!aborted) {
        let flag = TT_EXACT;
        if (bestScore <= origAlpha) flag = TT_UPPER;
        else if (bestScore >= beta) flag = TT_LOWER;
        ttKeyHi[ttIdx] = hHi;
        ttKeyLo[ttIdx] = hLo;
        ttScore[ttIdx] = bestScore;
        ttDepth[ttIdx] = depth;
        ttFlag[ttIdx] = flag;
        ttMove[ttIdx] = bestMove;
      }

      return bestScore;
    }

    // Root evaluation of all legal moves with Iterative Deepening
    const legalMoves = generateOrderedMoves(rootPits, rootTurn, rules, rootPie, -2);
    if (legalMoves.length === 0) return { bestMove: null, moveScores: [], depth: 0, nodes: 0, exact: true };

    const moveScoresMap = new Map();
    for (const mv of legalMoves) moveScoresMap.set(mv, 0);

    let completedDepth = 0;
    let bestMove = legalMoves[0];
    let bestScore = -INF;
    let orderedRoot = legalMoves.slice();

    for (let depth = 1; depth <= cfg.maxDepth; depth++) {
      aborted = false;
      hitHorizon = false;
      let iterBestMove = orderedRoot[0];
      let iterBestScore = -INF;
      const iterScores = new Map();
      let allTerminal = true;

      for (let i = 0; i < orderedRoot.length; i++) {
        const mv = orderedRoot[i];
        const childPits = scratchPits[1];
        const res = fastApply(rootPits, childPits, rootTurn, mv, rules, rootPie);
        let sc;
        if (res.finished) {
          sc = terminalScore(childPits, rootTurn);
        } else {
          allTerminal = false;
          if (res.nextTurn === rootTurn) {
            sc = negamax(childPits, rootTurn, res.nextPie, depth - 1, -INF, INF, 1);
          } else {
            sc = -negamax(childPits, res.nextTurn, res.nextPie, depth - 1, -INF, INF, 1);
          }
        }
        if (aborted) break;
        iterScores.set(mv, sc);
        if (sc > iterBestScore) {
          iterBestScore = sc;
          iterBestMove = mv;
        }
      }

      if (!aborted) {
        completedDepth = depth;
        bestMove = iterBestMove;
        bestScore = iterBestScore;
        for (const [m, s] of iterScores) moveScoresMap.set(m, s);
        // Re-order root moves by descending score (use ?? so 0 draw is NOT treated as falsy!)
        orderedRoot.sort((a, b) => (moveScoresMap.get(b) ?? -INF) - (moveScoresMap.get(a) ?? -INF));
        if (allTerminal || !hitHorizon) {
          solvedExact = true;
          break;
        }
      } else {
        break;
      }
    }

    const moveScores = orderedRoot.map(mv => {
      const sc = moveScoresMap.get(mv);
      const exact = solvedExact || isExactScore(sc);
      return {
        move: mv,
        score: sc,
        exact,
        seedDiff: scoreToSeedDiff(sc)
      };
    });

    return { bestMove, bestScore, moveScores, depth: completedDepth, nodes, exact: solvedExact || isExactScore(bestScore) };
  }

  // Immediate tactical check: winning move on the spot (1-move win) or massive immediate capture
  function findImmediateWin(state) {
    const moves = E.getLegalMoves(state);
    for (const mv of moves) {
      const next = E.applyMove(state, mv);
      if (next && next.finished && next.winner === state.turn) return mv;
    }
    return null;
  }

  function chooseMove(state, level) {
    if (!state || state.finished) return null;
    const lv = Math.max(1, Math.min(6, Number(level) || 4));
    const cfg = LEVEL_CONFIGS[lv];
    const legal = E.getLegalMoves(state);
    if (legal.length === 0) return null;
    if (legal.length === 1) {
      return { move: legal[0], score: 0, depth: 1, exact: false };
    }

    // L3-L6: Guarantee 0% blunder on immediate 1-move win
    if (lv >= 3) {
      const winMv = findImmediateWin(state);
      if (winMv !== null) {
        const next = E.applyMove(state, winMv);
        const diff = state.turn === E.SOUTH ? (next.pits[6] - next.pits[13]) : (next.pits[13] - next.pits[6]);
        return { move: winMv, score: EXACT_WIN_BASE + diff * EXACT_SCALE, depth: 1, exact: true };
      }
    }

    const res = searchPosition(state, cfg);

    // Deterministic levels (L4-L6) always play the top move
    if (cfg.deterministic || res.moveScores.length <= 1) {
      return {
        move: res.bestMove,
        score: res.bestScore,
        depth: res.depth,
        nodes: res.nodes,
        exact: res.exact
      };
    }

    // L1-L3 controlled human-like imperfection:
    // L3 never blunders away an immediate proven win or huge tactical gain (> 350 pts)
    const bestSc = res.moveScores[0].score;
    if (cfg.blunderProb > 0 && Math.random() < cfg.blunderProb) {
      const pool = res.moveScores.slice(0, Math.min(res.moveScores.length, lv === 1 ? 4 : 3));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return { move: pick.move, score: pick.score, depth: res.depth, nodes: res.nodes, exact: pick.exact };
    }

    if (cfg.noise > 0) {
      let bestNoisy = res.moveScores[0];
      let bestNoisyVal = -INF;
      for (const item of res.moveScores) {
        // L3 tactical floor: never pick a move that drops > 220 pts below best (preserves captures & extra-turn chains)
        if (lv >= 3 && bestSc - item.score > 220) continue;
        const n = (Math.random() - 0.5) * 2 * cfg.noise;
        const val = item.score + n;
        if (val > bestNoisyVal) {
          bestNoisyVal = val;
          bestNoisy = item;
        }
      }
      return { move: bestNoisy.move, score: bestNoisy.score, depth: res.depth, nodes: res.nodes, exact: bestNoisy.exact };
    }

    return { move: res.bestMove, score: res.bestScore, depth: res.depth, nodes: res.nodes, exact: res.exact };
  }

  // Evaluate all legal moves for the "◎ 評估" feature.
  // Always uses strong search (default strength 6 = Grandmaster) so it never contradicts L6.
  // When `options.opponentLevel` is provided (single-player vs AI), winProb reflects expected win rate vs that AI level.
  function evaluateMoves(state, strength, options) {
    if (!state || state.finished) return [];
    const st = Math.max(4, Math.min(6, Number(strength) || 6));
    const oppLevel = options && options.opponentLevel ? Number(options.opponentLevel) : null;
    const res = searchPosition(state, LEVEL_CONFIGS[st]);
    if (!res.moveScores.length) return [];

    const bestMove = res.moveScores[0].move;
    return res.moveScores.map(item => ({
      move: item.move,
      score: item.score,
      exact: item.exact,
      seedDiff: item.seedDiff,
      winProb: scoreToWinProb(item.score, oppLevel),
      objectiveWinProb: scoreToWinProb(item.score, 6),
      best: item.move === bestMove,
      depth: res.depth
    }));
  }

  return {
    LEVEL_CONFIGS,
    OPP_MODEL,
    EXACT_WIN_BASE,
    evaluateBoard,
    scoreToWinProb,
    scoreToSeedDiff,
    isExactScore,
    chooseMove,
    evaluateMoves
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MancalaAI;
}
