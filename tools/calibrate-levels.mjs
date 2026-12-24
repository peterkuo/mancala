#!/usr/bin/env node
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return Number(args[idx + 1]);
  return fallback;
}
const GAMES_PER_PAIR = Math.max(2, Math.floor(getArg('--games', 60) / 2) * 2);
const BASE_SEED = getArg('--seed', 20261225);

function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const origRandom = Math.random;
function withSeed(seed, fn) {
  Math.random = makeRng(seed);
  try { return fn(); } finally { Math.random = origRandom; }
}

// Generate diverse, non-duplicate 4-ply balanced openings in standard Kalah (6,4)
function buildOpenings(count, seed) {
  const rng = makeRng(seed);
  const seen = new Set();
  const openings = [];
  let attempts = 0;
  while (openings.length < count && attempts < 6000) {
    attempts++;
    let st = E.createInitialState(E.DEFAULT_RULES);
    const seq = [];
    const len = 4;
    for (let i = 0; i < len && !st.finished; i++) {
      const legal = E.getLegalMoves(st);
      const mv = legal[Math.floor(rng() * legal.length)];
      seq.push(mv);
      st = E.applyMove(st, mv);
    }
    if (st.finished) continue;
    const key = E.positionKey(st);
    if (seen.has(key)) continue;
    const ev = AI.evaluateBoard(st.pits, st.turn, st.rules);
    if (Math.abs(ev) > 450) continue;
    seen.add(key);
    openings.push(seq);
  }
  return openings;
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = arr.slice().sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function formatElo(scoreRate) {
  if (scoreRate >= 0.999) return '+Inf';
  if (scoreRate <= 0.001) return '-Inf';
  const elo = -400 * Math.log10(1 / scoreRate - 1);
  return (elo >= 0 ? '+' : '') + Math.round(elo);
}

const latencyByLevel = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

function playGame(opening, southLevel, northLevel, gameSeed) {
  return withSeed(gameSeed, () => {
    let state = E.replayMoves(opening, E.DEFAULT_RULES);
    let guard = 0;
    while (!state.finished && guard < 250) {
      guard++;
      const lv = state.turn === E.SOUTH ? southLevel : northLevel;
      const t0 = performance.now();
      const chosen = AI.chooseMove(state, lv);
      const dt = performance.now() - t0;
      latencyByLevel[lv].push(dt);
      if (!chosen || !E.isLegalMove(state, chosen.move)) {
        throw new Error(`Illegal move from L${lv}: ${JSON.stringify(chosen)}`);
      }
      state = E.applyMove(state, chosen.move);
    }
    return state.winner;
  });
}

function runLadder(openings) {
  const pairs = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5]];
  console.log('\n1. ADJACENT LADDER (Target: 65.0% - 92.0% score rate)');
  console.log('Pair       | W   | D   | L   | Score% | Elo  | Time   | Status');
  console.log('-----------|-----|-----|-----|--------|------|--------|-------');
  const results = [];
  for (const [hi, lo] of pairs) {
    const pt0 = performance.now();
    let wins = 0, draws = 0, losses = 0;
    for (let i = 0; i < openings.length; i++) {
      const op = openings[i];
      const wA = playGame(op, hi, lo, BASE_SEED + hi * 10000 + lo * 1000 + i * 2);
      if (wA === E.SOUTH) wins++; else if (wA === E.NORTH) losses++; else draws++;

      const wB = playGame(op, lo, hi, BASE_SEED + hi * 10000 + lo * 1000 + i * 2 + 1);
      if (wB === E.NORTH) wins++; else if (wB === E.SOUTH) losses++; else draws++;
    }
    const total = wins + draws + losses;
    const scoreRate = (wins + 0.5 * draws) / total;
    const pass = scoreRate >= 0.65 && scoreRate <= 0.92;
    const sec = ((performance.now() - pt0) / 1000).toFixed(1).padStart(5) + 's';
    const pct = (scoreRate * 100).toFixed(1).padStart(5) + '%';
    const elo = formatElo(scoreRate);
    console.log(
      `${`L${hi} vs L${lo}`.padEnd(10)} | ${String(wins).padStart(3)} | ${String(draws).padStart(3)} | ${String(losses).padStart(3)} | ${pct} | ${elo.padStart(4)} | ${sec} | ${pass ? 'PASS' : 'FAIL'}`
    );
    results.push({ pair: `L${hi} vs L${lo}`, hi, lo, wins, draws, losses, total, scoreRate, elo, pass });
  }
  return results;
}

// 2. Blunder Floor Suite: Immediate 1-Move Wins & Huge Must-Take Captures
function buildTacticalSuite() {
  const cases = [
    // Immediate 1-move wins (emptying last pit sweeps or reaches >24)
    { name: 'win-sweep-s6', fen: 'K4S00|0,0,0,0,0,1:24|1,0,0,0,0,0:22|S', expected: [5] },
    { name: 'win-sweep-s5', fen: 'K4S00|0,0,0,0,2,0:24|0,1,0,0,0,0:21|S', expected: [4] },
    { name: 'win-capture-end', fen: 'K4S00|0,0,0,1,0,0:19|0,9,0,0,0,0:19|S', expected: [3] },
    { name: 'win-north-s6', fen: 'K4S00|1,0,0,0,0,0:21|0,0,0,0,0,1:25|N', expected: [5] },
    { name: 'win-north-cap', fen: 'K4S00|0,0,8,0,0,0:19|0,0,1,0,0,0:20|N', expected: [2] },
    // Huge empty-pit ambush captures (gain >= 9 seeds vs tiny alternatives, unique capturing pit)
    { name: 'cap-south-s2-to-s5', fen: 'K4S00|1,3,0,0,0,0:10|1,10,1,1,1,3:17|S', expected: [1] },
    { name: 'cap-south-s1-to-s4', fen: 'K4S00|3,0,0,0,1,0:11|1,1,10,1,1,3:16|S', expected: [0] },
    { name: 'cap-north-n2-to-n5', fen: 'K4S00|1,10,1,1,1,3:17|1,3,0,0,0,0:10|N', expected: [1] },
    { name: 'cap-north-n1-to-n4', fen: 'K4S00|1,1,10,1,1,3:16|3,0,0,0,1,0:11|N', expected: [0] },
    { name: 'cap-south-s3-to-s6', fen: 'K4S00|1,1,3,0,0,0:12|11,1,1,1,1,2:14|S', expected: [2] }
  ];
  for (const c of cases) {
    c.state = E.decodePosition(c.fen);
    if (!c.state || c.state.finished) throw new Error(`Invalid tactical case ${c.name}`);
  }
  return cases;
}

function runBlunderFloor() {
  const cases = buildTacticalSuite();
  const report = [];
  for (let lv = 1; lv <= 6; lv++) {
    const trials = lv <= 3 ? 4 : 1;
    let total = 0, blunders = 0;
    const missed = [];
    for (let ci = 0; ci < cases.length; ci++) {
      const tc = cases[ci];
      for (let t = 0; t < trials; t++) {
        total++;
        const chosen = withSeed(BASE_SEED + 800000 + lv * 1000 + ci * 10 + t, () => AI.chooseMove(tc.state, lv));
        if (!tc.expected.includes(chosen.move)) {
          blunders++;
          if (missed.length < 4) missed.push(`${tc.name}(got ${chosen.move})`);
        }
      }
    }
    const rate = blunders / total;
    report.push({ level: lv, blunders, total, rate, pass: lv >= 3 ? blunders === 0 : true, missed });
  }
  return report;
}

function runDeterminism() {
  const midgames = [
    { name: 'mid-1', fen: 'K4S00|2,5,0,5,5,1:6|4,4,4,4,5,5:4|S' },
    { name: 'mid-2', fen: 'K4S00|1,0,6,3,2,4:9|5,2,3,1,4,2:6|N' },
    { name: 'mid-3', fen: 'K4S00|3,2,1,4,0,2:12|2,3,2,1,3,1:12|S' }
  ];
  const levelDet = {};
  for (let lv = 4; lv <= 6; lv++) {
    let ok = 0;
    for (const mg of midgames) {
      const s = E.decodePosition(mg.fen);
      const picks = [];
      for (let r = 0; r < 5; r++) picks.push(AI.chooseMove(s, lv).move);
      if (picks.every(m => m === picks[0])) ok++;
    }
    levelDet[lv] = { ok, total: midgames.length, pass: ok === midgames.length };
  }

  let evalAgree = 0;
  for (const mg of midgames) {
    const s = E.decodePosition(mg.fen);
    const l6 = AI.chooseMove(s, 6);
    const ev = AI.evaluateMoves(s, 6);
    if (ev.length && ev[0].move === l6.move) evalAgree++;
  }
  return { levelDet, evalAgree, evalTotal: midgames.length, evalPass: evalAgree === midgames.length };
}

const tStart = performance.now();
const openings = buildOpenings(GAMES_PER_PAIR / 2, BASE_SEED);
console.log(`Mancala L1-L6 Calibration (seed=${BASE_SEED}, openings=${openings.length}, games/pair=${GAMES_PER_PAIR})`);
console.log('='.repeat(78));

const ladder = runLadder(openings);
const blunders = runBlunderFloor();
console.log('\n2. BLUNDER FLOOR (Target: L3-L6 = 0.0%)');
console.log('Level | Blunders | Total | Rate   | Status');
console.log('------|----------|-------|--------|-------');
for (const b of blunders) {
  const pct = (b.rate * 100).toFixed(1).padStart(5) + '%';
  const extra = b.missed.length ? ` [${b.missed.join(', ')}]` : '';
  console.log(`L${b.level}    | ${String(b.blunders).padStart(8)} | ${String(b.total).padStart(5)} | ${pct} | ${b.pass ? 'PASS' : 'FAIL'}${extra}`);
}

const det = runDeterminism();
console.log('\n3. DETERMINISM & L6 vs evaluateMoves');
for (let lv = 4; lv <= 6; lv++) {
  const d = det.levelDet[lv];
  console.log(`L${lv} (5 runs x ${d.total} midgames): ${d.ok}/${d.total} 100% identical -> ${d.pass ? 'PASS' : 'FAIL'}`);
}
console.log(`L6 vs evaluateMoves(6): ${det.evalAgree}/${det.evalTotal} agree -> ${det.evalPass ? 'PASS' : 'FAIL'}`);

console.log('\n4. LATENCY (Target: L1-L5 P95 <= 400ms, L6 P95 <= 1000ms)');
console.log('Level | Moves | Avg ms | P95 ms | Max ms | Status');
console.log('------|-------|--------|--------|--------|-------');
let latencyPass = true;
for (let lv = 1; lv <= 6; lv++) {
  const arr = latencyByLevel[lv];
  const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const p95 = percentile(arr, 95);
  const max = arr.length ? Math.max(...arr) : 0;
  const limit = lv <= 5 ? 400 : 1000;
  const pass = p95 <= limit;
  if (!pass) latencyPass = false;
  console.log(`L${lv}    | ${String(arr.length).padStart(5)} | ${avg.toFixed(1).padStart(6)} | ${p95.toFixed(1).padStart(6)} | ${max.toFixed(1).padStart(6)} | ${pass ? 'PASS' : 'FAIL'} (<= ${limit}ms)`);
}

const allPass = ladder.every(r => r.pass) && blunders.every(b => b.pass) &&
  det.levelDet[4].pass && det.levelDet[5].pass && det.levelDet[6].pass && det.evalPass && latencyPass;

console.log('\n' + '='.repeat(78));
console.log(`OVERALL: ${allPass ? 'ALL PASS' : 'NEEDS TUNING'} (elapsed ${((performance.now() - tStart) / 1000).toFixed(1)}s)`);
process.exit(allPass ? 0 : 1);
