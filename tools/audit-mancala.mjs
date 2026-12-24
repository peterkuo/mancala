#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');
const P2P = require('../pvp.js');
const CLASSICS = require('../classics.js');

// Deterministic Mulberry32 PRNG
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// GATE 1: Independent Reference Model (shares ZERO code with engine.js)
// =========================================================================
function refCreate(rules) {
  const s = rules.seeds;
  return {
    pits: [s, s, s, s, s, s, 0, s, s, s, s, s, s, 0],
    turn: 1,
    turnIndex: 0,
    pieUsed: false,
    finished: false,
    winner: 0
  };
}

function refApply(st, move, rules) {
  const pits = st.pits.slice();
  const p = st.turn;
  let nextTurn = p;
  let turnIndex = st.turnIndex;
  let pieUsed = st.pieUsed;

  if (move === -1) {
    // Pie swap
    const swapped = pits.slice(7, 14).concat(pits.slice(0, 7));
    return { pits: swapped, turn: 1, turnIndex: turnIndex + 1, pieUsed: true, finished: false, winner: 0 };
  }

  const myStore = p === 1 ? 6 : 13;
  const oppStore = p === 1 ? 13 : 6;
  let idx = p === 1 ? move : 7 + move;
  let extra = false;

  if (rules.sow === 'avalanche') {
    let safety = 0;
    while (safety < 256) {
      let k = pits[idx];
      pits[idx] = 0;
      while (k > 0) {
        idx = (idx + 1) % 14;
        if (idx === oppStore) continue;
        pits[idx] += 1;
        k -= 1;
      }
      if (idx === myStore) { extra = true; break; }
      if (pits[idx] > 1) { safety++; continue; }
      break;
    }
  } else {
    let k = pits[idx];
    pits[idx] = 0;
    while (k > 0) {
      idx = (idx + 1) % 14;
      if (idx === oppStore) continue;
      pits[idx] += 1;
      k -= 1;
    }
    if (idx === myStore) {
      extra = true;
    } else {
      const own = p === 1 ? (idx >= 0 && idx <= 5) : (idx >= 7 && idx <= 12);
      if (own && pits[idx] === 1) {
        const opp = 12 - idx;
        if (pits[opp] > 0 || rules.capture === 'always') {
          pits[myStore] += pits[idx] + pits[opp];
          pits[idx] = 0;
          pits[opp] = 0;
        }
      }
    }
  }

  if (!extra) {
    nextTurn = p === 1 ? 2 : 1;
    turnIndex += 1;
    if (p === 2 && st.turnIndex === 1) pieUsed = true;
  }

  const sSum = pits[0] + pits[1] + pits[2] + pits[3] + pits[4] + pits[5];
  const nSum = pits[7] + pits[8] + pits[9] + pits[10] + pits[11] + pits[12];
  let finished = false;
  let winner = 0;
  if (sSum === 0 || nSum === 0) {
    pits[6] += sSum;
    pits[13] += nSum;
    for (let i = 0; i < 6; i++) { pits[i] = 0; pits[7 + i] = 0; }
    finished = true;
    winner = pits[6] > pits[13] ? 1 : (pits[13] > pits[6] ? 2 : 0);
  }
  return { pits, turn: nextTurn, turnIndex, pieUsed, finished, winner };
}

function runGate1Differential() {
  const rng = makeRng(20261225);
  const configs = [
    { name: 'std-6-4', rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false }, games: 1000 },
    { name: 'fast-6-3', rules: { seeds: 3, sow: 'standard', capture: 'opp-nonempty', pieRule: false }, games: 400 },
    { name: 'deep-6-5', rules: { seeds: 5, sow: 'standard', capture: 'opp-nonempty', pieRule: false }, games: 300 },
    { name: 'always-cap', rules: { seeds: 4, sow: 'standard', capture: 'always', pieRule: false }, games: 300 },
    { name: 'pie-rule', rules: { seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: true }, games: 300 },
    { name: 'avalanche', rules: { seeds: 4, sow: 'avalanche', capture: 'opp-nonempty', pieRule: false }, games: 200 }
  ];

  let totalGames = 0;
  let totalPlies = 0;
  for (const cfg of configs) {
    const expectedTotal = cfg.rules.seeds * 12;
    for (let g = 0; g < cfg.games; g++) {
      let eng = E.createInitialState(cfg.rules);
      let ref = refCreate(cfg.rules);
      let guard = 0;
      while (!eng.finished && guard < 400) {
        guard++;
        const legal = E.getLegalMoves(eng);
        assert.ok(legal.length > 0, `No legal moves in unfinished game ${cfg.name}`);
        const mv = legal[Math.floor(rng() * legal.length)];
        eng = E.applyMove(eng, mv);
        ref = refApply(ref, mv, cfg.rules);
        assert.deepEqual(eng.pits, ref.pits, `Pits mismatch in ${cfg.name} g=${g} ply=${guard}`);
        assert.equal(eng.turn, ref.turn, `Turn mismatch in ${cfg.name}`);
        assert.equal(eng.finished, ref.finished, `Finished mismatch in ${cfg.name}`);
        assert.equal(eng.winner, ref.winner, `Winner mismatch in ${cfg.name}`);
        assert.equal(E.totalSeeds(eng.pits), expectedTotal, `Seed conservation violated in ${cfg.name}`);
        totalPlies++;
      }
      totalGames++;
    }
  }
  console.log(`[GATE 1] Differential Reference Model: PASS (${totalGames} games, ${totalPlies} plies across 6 rule variants, 0 mismatches)`);
}

// =========================================================================
// GATE 2: Property-Based Invariants & 180° Symmetry
// =========================================================================
function runGate2Invariants() {
  const rng = makeRng(998877);
  let symmetryChecks = 0;
  let undoChecks = 0;
  let codecChecks = 0;

  for (let g = 0; g < 120; g++) {
    const seeds = [3, 4, 5, 6][g % 4];
    const sow = g % 5 === 0 ? 'avalanche' : 'standard';
    const capture = g % 3 === 0 ? 'always' : 'opp-nonempty';
    const pieRule = g % 4 === 1;
    const rules = { seeds, sow, capture, pieRule };
    let st = E.createInitialState(rules);

    for (let step = 0; step < 30 && !st.finished; step++) {
      const legal = E.getLegalMoves(st);
      const mv = legal[Math.floor(rng() * legal.length)];

      // 180° Rotation Symmetry (for regular pit moves)
      if (mv !== E.PIE_SWAP) {
        const next1 = E.applyMove(st, mv);
        const rotBefore = E.rotateState(st);
        const next2 = E.applyMove(rotBefore, mv);
        assert.ok(next1 && next2);
        const rotAfter1 = E.rotateState(next1);
        assert.deepEqual(rotAfter1.pits, next2.pits, '180° rotation symmetry pits mismatch');
        assert.equal(rotAfter1.turn, next2.turn, '180° rotation symmetry turn mismatch');
        assert.equal(rotAfter1.winner, next2.winner, '180° rotation symmetry winner mismatch');
        symmetryChecks++;
      }

      // Undo symmetry
      const next = E.applyMove(st, mv);
      const undone = E.undoMove(next);
      assert.deepEqual(undone.pits, st.pits, 'Undo pits mismatch');
      assert.equal(undone.turn, st.turn, 'Undo turn mismatch');
      assert.equal(undone.ply, st.ply, 'Undo ply mismatch');
      assert.equal(undone.pieUsed, st.pieUsed, 'Undo pieUsed mismatch');
      undoChecks++;

      // Position code round-trip
      const code = E.encodePosition(next);
      const decoded = E.decodePosition(code);
      assert.ok(decoded, 'Decode failed: ' + code);
      assert.deepEqual(decoded.pits, next.pits);
      assert.equal(decoded.turn, next.turn);
      assert.equal(E.rulesKey(decoded.rules), E.rulesKey(next.rules));
      codecChecks++;

      st = next;
    }

    // Export / Import record round-trip
    if (st.moves.length > 0) {
      const rec = E.exportRecord(st, null);
      const imp = E.importRecord(rec);
      assert.ok(imp, 'Record import failed');
      assert.deepEqual(imp.state.pits, st.pits);
      assert.equal(imp.state.turn, st.turn);
    }

    // Endgame lock check
    if (st.finished) {
      assert.equal(E.getLegalMoves(st).length, 0);
      assert.equal(E.applyMove(st, 0), null);
    }
  }

  // Verify all Classics items
  const items = CLASSICS.getItems();
  assert.ok(items.length >= 8);
  for (const item of items) {
    assert.ok(item.startState && item.moves.length > 0, `Invalid classic ${item.id}`);
  }

  console.log(`[GATE 2] Property Invariants & Symmetry: PASS (${symmetryChecks} symmetry, ${undoChecks} undo, ${codecChecks} codec, ${items.length} classics)`);
}

// =========================================================================
// GATE 3: AI Tactical Regression & Exact Endgame Verification
// =========================================================================
function runGate3Tactics() {
  // 1. Immediate 1-move win
  const win1 = E.decodePosition('K4S00|0,0,0,0,0,1:24|1,0,0,0,0,0:22|S');
  for (let lv = 3; lv <= 6; lv++) {
    const m = AI.chooseMove(win1, lv);
    assert.equal(m.move, 5, `L${lv} missed immediate win`);
  }

  // 2. Massive empty-pit capture (S2 -> lands in empty S5, captures N2's 10 seeds = +11!)
  const cap1 = E.decodePosition('K4S00|1,3,0,0,0,0:10|1,10,1,1,1,3:17|S');
  for (let lv = 4; lv <= 6; lv++) {
    const m = AI.chooseMove(cap1, lv);
    assert.equal(m.move, 1, `L${lv} missed 11-seed ambush capture (got ${m.move})`);
  }

  // 3. Exact endgame solver verification against brute-force minimax
  function bruteForce(st) {
    if (st.finished) {
      return st.turn === E.SOUTH ? (st.pits[6] - st.pits[13]) : (st.pits[13] - st.pits[6]);
    }
    let best = -999;
    for (const mv of E.getLegalMoves(st)) {
      const next = E.applyMove(st, mv);
      const val = next.turn === st.turn ? bruteForce(next) : -bruteForce(next);
      if (val > best) best = val;
    }
    return best;
  }

  const exactEndgames = [
    'K4S00|0,0,1,0,1,1:22|0,1,0,1,0,1:20|S',
    'K4S00|0,1,0,1,0,2:20|1,0,1,0,1,1:20|S',
    'K4S00|0,0,2,0,0,1:21|0,1,0,2,0,0:21|N'
  ];
  for (const fen of exactEndgames) {
    const st = E.decodePosition(fen);
    const trueDiff = bruteForce(st) || 0;
    const evs = AI.evaluateMoves(st, 6);
    assert.ok(evs.length > 0 && evs[0].exact, `Expected exact solve for ${fen}`);
    assert.equal(evs[0].seedDiff, trueDiff, `Exact seedDiff mismatch on ${fen}: got ${evs[0].seedDiff}, want ${trueDiff}`);
  }

  // 4. opponentLevel monotonicity & blunder honesty
  const start = E.createInitialState(E.DEFAULT_RULES);
  const probs = [];
  for (let lv = 1; lv <= 6; lv++) {
    const ev = AI.evaluateMoves(start, 6, { opponentLevel: lv });
    probs.push(ev[0].winProb);
  }
  for (let i = 0; i < 5; i++) {
    assert.ok(probs[i] >= probs[i + 1], `opponentLevel winProb should decrease as AI gets stronger: ${probs}`);
  }
  assert.ok(probs[0] > 0.75, `vs L1 expected winProb should be friendly (>75%), got ${probs[0]}`);
  // Severe losing position must NOT be masked as winning even vs L1
  const lostProb = AI.scoreToWinProb(-AI.EXACT_WIN_BASE - 600, 1);
  assert.ok(lostProb < 0.25, `Severe proven loss must not be masked vs L1, got ${lostProb}`);

  console.log('[GATE 3] AI Tactics, Exact Endgame & opponentLevel: PASS (0 regressions)');
}

// =========================================================================
// GATE 5: P2P Fault Injection & Anti-Cheat Validation
// =========================================================================
function runGate5P2P() {
  const s0 = E.createInitialState(E.DEFAULT_RULES);
  const s1 = E.applyMove(s0, 2); // S3* extra turn (still SOUTH, ply 1)
  const s2 = E.applyMove(s1, 5); // S6 -> now NORTH's turn, ply 2

  // 1. Malformed packets
  assert.equal(P2P.validatePacket(s0, null, {}, E).ok, false);
  assert.equal(P2P.validatePacket(s0, { type: 123 }, {}, E).ok, false);
  assert.equal(P2P.validatePacket(s0, { type: 'unknownOp' }, {}, E).ok, false);

  // 2. Spectator write injection rejected
  assert.equal(
    P2P.validatePacket(s0, { type: 'move', seq: 0, player: E.SOUTH, move: 2 }, { fromSpectator: true }, E).reason,
    'spectatorReadOnly'
  );

  // 3. Duplicate & out-of-order seq
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 1, player: E.NORTH, move: 0 }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'duplicateSeq'
  );
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 5, player: E.NORTH, move: 0 }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'outOfOrderSeq'
  );

  // 4. Stale match replay
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: 0, matchId: 'old_m' }, { expectedRemotePlayer: E.NORTH, matchId: 'cur_m' }, E).reason,
    'staleMatchId'
  );

  // 5. Rules mismatch
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: 0, rulesKey: 'K3S00' }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'rulesMismatch'
  );

  // 6. Wrong turn & spoofed sender side
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.SOUTH, move: 0 }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'wrongTurn'
  );
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: 0 }, { expectedRemotePlayer: E.SOUTH }, E).reason,
    'wrongSenderSide'
  );

  // 7. Illegal move (out of range / empty pit / pie swap when unavailable)
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: 9 }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'illegalMove'
  );
  assert.equal(
    P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: E.PIE_SWAP }, { expectedRemotePlayer: E.NORTH }, E).reason,
    'illegalMove'
  );

  // 8. Valid move accepted
  const okMove = P2P.validatePacket(s2, { type: 'move', seq: 2, player: E.NORTH, move: 0, rulesKey: 'K4S00', matchId: 'cur_m' }, { expectedRemotePlayer: E.NORTH, matchId: 'cur_m' }, E);
  assert.equal(okMove.ok, true);

  // 9. Corrupt sync rejected; valid sync with custom startFen accepted
  assert.equal(P2P.validatePacket(s0, { type: 'sync', moves: [99], hostSide: E.SOUTH }, {}, E).reason, 'corruptSyncReplay');
  assert.equal(P2P.validatePacket(s0, { type: 'sync', moves: [], hostSide: E.SOUTH, startFen: 'BAD_FEN' }, {}, E).reason, 'invalidStartFen');
  const okSync = P2P.validatePacket(s0, { type: 'sync', moves: [2, 5], hostSide: E.SOUTH, rules: E.DEFAULT_RULES, assistMode: 'both' }, {}, E);
  assert.equal(okSync.ok, true);
  assert.equal(okSync.assistMode, 'both');

  // 10. Assist consent & resign packets
  assert.equal(P2P.validatePacket(s0, { type: 'assist_req', assistMode: 'invalid' }, {}, E).ok, false);
  assert.equal(P2P.validatePacket(s0, { type: 'assist_req', assistMode: 'both', reqId: 'r1' }, {}, E).ok, true);
  assert.equal(P2P.validatePacket(s0, { type: 'assist_res', accept: true, assistMode: 'both', reqId: 'r1' }, {}, E).ok, true);
  assert.equal(P2P.validatePacket(s2, { type: 'resign', player: E.NORTH }, { expectedRemotePlayer: E.NORTH }, E).ok, true);

  console.log('[GATE 5] P2P Fault Injection & Validation: PASS (16/16 adversarial cases verified)');
}

runGate1Differential();
runGate2Invariants();
runGate3Tactics();
runGate5P2P();
console.log('ALL AUDIT GATES (1, 2, 3, 5) PASSED.');
