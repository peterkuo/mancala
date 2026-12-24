'use strict';

// Pure, immutable Mancala / Kalah rule engine.
// Supports Kalah (6,3)/(6,4)/(6,5)/(6,6), Standard vs Avalanche (Relay) sowing,
// Empty-pit capture rules (opp-nonempty vs always), and Pie Rule (Swap).
const MancalaEngine = (() => {
  const SOUTH = 1;
  const NORTH = 2;
  const DRAW = 0;
  const PITS_PER_SIDE = 6;
  const SOUTH_STORE = 6;
  const NORTH_STORE = 13;
  const BOARD_SIZE = 14;
  const PIE_SWAP = -1;

  const DEFAULT_RULES = Object.freeze({
    seeds: 4,
    sow: 'standard',        // 'standard' | 'avalanche'
    capture: 'opp-nonempty', // 'opp-nonempty' | 'always'
    pieRule: false
  });

  const RULE_PRESETS = Object.freeze({
    standard: Object.freeze({ seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: false }),
    fast: Object.freeze({ seeds: 3, sow: 'standard', capture: 'opp-nonempty', pieRule: false }),
    deep: Object.freeze({ seeds: 5, sow: 'standard', capture: 'opp-nonempty', pieRule: false }),
    balanced: Object.freeze({ seeds: 4, sow: 'standard', capture: 'opp-nonempty', pieRule: true }),
    avalanche: Object.freeze({ seeds: 4, sow: 'avalanche', capture: 'opp-nonempty', pieRule: false })
  });

  function normalizeRules(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const seeds = [3, 4, 5, 6].includes(Number(r.seeds)) ? Number(r.seeds) : 4;
    const sow = r.sow === 'avalanche' ? 'avalanche' : 'standard';
    const capture = r.capture === 'always' ? 'always' : 'opp-nonempty';
    const pieRule = Boolean(r.pieRule);
    return { seeds, sow, capture, pieRule };
  }

  function rulesEqual(a, b) {
    const ra = normalizeRules(a);
    const rb = normalizeRules(b);
    return ra.seeds === rb.seeds && ra.sow === rb.sow && ra.capture === rb.capture && ra.pieRule === rb.pieRule;
  }

  function rulesKey(rules) {
    const r = normalizeRules(rules);
    return `K${r.seeds}${r.sow === 'avalanche' ? 'A' : 'S'}${r.capture === 'always' ? '1' : '0'}${r.pieRule ? '1' : '0'}`;
  }

  function parseRulesKey(code) {
    const m = /^K([3456])([SA])([01])([01])$/.exec(String(code || '').trim());
    if (!m) return null;
    return {
      seeds: Number(m[1]),
      sow: m[2] === 'A' ? 'avalanche' : 'standard',
      capture: m[3] === '1' ? 'always' : 'opp-nonempty',
      pieRule: m[4] === '1'
    };
  }

  const otherPlayer = p => (p === SOUTH ? NORTH : SOUTH);
  const storeOf = p => (p === SOUTH ? SOUTH_STORE : NORTH_STORE);
  const pitStartOf = p => (p === SOUTH ? 0 : 7);
  const oppositePit = idx => 12 - idx;

  function isOwnPit(idx, player) {
    return player === SOUTH ? (idx >= 0 && idx < 6) : (idx >= 7 && idx < 13);
  }

  function absPit(player, pitOffset) {
    return player === SOUTH ? pitOffset : 7 + pitOffset;
  }

  function totalSeeds(pits) {
    let sum = 0;
    for (let i = 0; i < BOARD_SIZE; i++) sum += pits[i];
    return sum;
  }

  function sideSum(pits, player) {
    const base = pitStartOf(player);
    let s = 0;
    for (let i = 0; i < PITS_PER_SIDE; i++) s += pits[base + i];
    return s;
  }

  function createInitialState(rawRules) {
    const rules = normalizeRules(rawRules);
    const pits = new Array(BOARD_SIZE).fill(0);
    for (let i = 0; i < PITS_PER_SIDE; i++) {
      pits[i] = rules.seeds;
      pits[7 + i] = rules.seeds;
    }
    return {
      pits,
      turn: SOUTH,
      ply: 0,
      turnIndex: 0,
      pieUsed: false,
      rules,
      finished: false,
      winner: DRAW,
      lastMove: null,
      moves: [],
      history: []
    };
  }

  function createCustomState(pitsInput, turn, rawRules, opts) {
    const rules = normalizeRules(rawRules);
    if (!Array.isArray(pitsInput) || pitsInput.length !== BOARD_SIZE) return null;
    const pits = new Array(BOARD_SIZE);
    for (let i = 0; i < BOARD_SIZE; i++) {
      const v = Number(pitsInput[i]);
      if (!Number.isInteger(v) || v < 0 || v > 99) return null;
      pits[i] = v;
    }
    const t = turn === NORTH ? NORTH : SOUTH;
    const o = opts || {};
    const state = {
      pits,
      turn: t,
      ply: 0,
      turnIndex: o.pieAvailable ? 1 : 0,
      pieUsed: !o.pieAvailable,
      rules,
      finished: false,
      winner: DRAW,
      lastMove: null,
      moves: [],
      history: []
    };
    const sSum = sideSum(pits, SOUTH);
    const nSum = sideSum(pits, NORTH);
    if (sSum === 0 || nSum === 0) {
      sweepEndgame(state);
    }
    return state;
  }

  function cloneState(state) {
    return {
      pits: state.pits.slice(),
      turn: state.turn,
      ply: state.ply,
      turnIndex: state.turnIndex,
      pieUsed: state.pieUsed,
      rules: { ...state.rules },
      finished: state.finished,
      winner: state.winner,
      lastMove: state.lastMove ? { ...state.lastMove } : null,
      moves: state.moves.slice(),
      history: state.history.map(h => ({
        pits: h.pits.slice(),
        turn: h.turn,
        ply: h.ply,
        turnIndex: h.turnIndex,
        pieUsed: h.pieUsed,
        lastMove: h.lastMove ? { ...h.lastMove } : null
      }))
    };
  }

  function canPieSwap(state) {
    return Boolean(
      state &&
      !state.finished &&
      state.rules &&
      state.rules.pieRule &&
      !state.pieUsed &&
      state.turn === NORTH &&
      state.turnIndex === 1
    );
  }

  function isLegalMove(state, move) {
    if (!state || state.finished) return false;
    if (move === PIE_SWAP) return canPieSwap(state);
    if (!Number.isInteger(move) || move < 0 || move >= PITS_PER_SIDE) return false;
    return state.pits[absPit(state.turn, move)] > 0;
  }

  function getLegalMoves(state) {
    if (!state || state.finished) return [];
    const list = [];
    const base = pitStartOf(state.turn);
    for (let i = 0; i < PITS_PER_SIDE; i++) {
      if (state.pits[base + i] > 0) list.push(i);
    }
    if (canPieSwap(state)) list.push(PIE_SWAP);
    return list;
  }

  function sweepEndgame(state) {
    for (let i = 0; i < PITS_PER_SIDE; i++) {
      state.pits[SOUTH_STORE] += state.pits[i];
      state.pits[i] = 0;
      state.pits[NORTH_STORE] += state.pits[7 + i];
      state.pits[7 + i] = 0;
    }
    state.finished = true;
    if (state.pits[SOUTH_STORE] > state.pits[NORTH_STORE]) state.winner = SOUTH;
    else if (state.pits[NORTH_STORE] > state.pits[SOUTH_STORE]) state.winner = NORTH;
    else state.winner = DRAW;
  }

  function applyMove(state, move, options) {
    if (!isLegalMove(state, move)) return null;
    const recordTrace = Boolean(options && options.recordTrace);
    const prevSnap = {
      pits: state.pits.slice(),
      turn: state.turn,
      ply: state.ply,
      turnIndex: state.turnIndex,
      pieUsed: state.pieUsed,
      lastMove: state.lastMove ? { ...state.lastMove } : null
    };

    const next = {
      pits: state.pits.slice(),
      turn: state.turn,
      ply: state.ply + 1,
      turnIndex: state.turnIndex,
      pieUsed: state.pieUsed,
      rules: { ...state.rules },
      finished: false,
      winner: DRAW,
      lastMove: null,
      moves: state.moves.concat(move),
      history: state.history.concat(prevSnap)
    };

    // Pie Rule swap: rotate board 180° so North assumes South's opening position,
    // and turn passes to South on the opposite side.
    if (move === PIE_SWAP) {
      for (let i = 0; i < 7; i++) {
        const tmp = next.pits[i];
        next.pits[i] = next.pits[7 + i];
        next.pits[7 + i] = tmp;
      }
      next.turn = SOUTH;
      next.turnIndex = state.turnIndex + 1;
      next.pieUsed = true;
      next.lastMove = {
        player: state.turn,
        move: PIE_SWAP,
        absPit: -1,
        extraTurn: false,
        captured: 0,
        capturePit: -1,
        relays: 0,
        trace: recordTrace ? [] : null
      };
      return next;
    }

    const player = state.turn;
    const myStore = storeOf(player);
    const oppStore = storeOf(otherPlayer(player));
    const startPit = absPit(player, move);
    const trace = recordTrace ? [] : null;

    let cur = startPit;
    let extraTurn = false;
    let captured = 0;
    let capturePit = -1;
    let relays = 0;

    if (next.rules.sow === 'avalanche') {
      const MAX_RELAYS = 256;
      while (relays < MAX_RELAYS) {
        let hand = next.pits[cur];
        next.pits[cur] = 0;
        if (trace) trace.push({ type: 'pickup', pit: cur, count: hand });
        while (hand > 0) {
          cur = (cur + 1) % BOARD_SIZE;
          if (cur === oppStore) continue;
          next.pits[cur]++;
          hand--;
          if (trace) trace.push({ type: 'drop', pit: cur, count: next.pits[cur] });
        }
        if (cur === myStore) {
          extraTurn = true;
          break;
        }
        // In Avalanche (Relay), landing in a non-empty small pit picks it up and keeps sowing.
        if (next.pits[cur] > 1) {
          relays++;
          continue;
        }
        break;
      }
    } else {
      let hand = next.pits[cur];
      next.pits[cur] = 0;
      if (trace) trace.push({ type: 'pickup', pit: cur, count: hand });
      while (hand > 0) {
        cur = (cur + 1) % BOARD_SIZE;
        if (cur === oppStore) continue;
        next.pits[cur]++;
        hand--;
        if (trace) trace.push({ type: 'drop', pit: cur, count: next.pits[cur] });
      }

      if (cur === myStore) {
        extraTurn = true;
      } else if (isOwnPit(cur, player) && next.pits[cur] === 1) {
        const opp = oppositePit(cur);
        const oppSeeds = next.pits[opp];
        if (oppSeeds > 0 || next.rules.capture === 'always') {
          captured = next.pits[cur] + oppSeeds;
          capturePit = cur;
          next.pits[myStore] += captured;
          next.pits[cur] = 0;
          next.pits[opp] = 0;
          if (trace) trace.push({ type: 'capture', pit: cur, oppPit: opp, store: myStore, count: captured });
        }
      }
    }

    if (extraTurn) {
      next.turn = player;
    } else {
      next.turn = otherPlayer(player);
      next.turnIndex = state.turnIndex + 1;
      if (state.turn === NORTH && state.turnIndex === 1) {
        next.pieUsed = true;
      }
    }

    const sSum = sideSum(next.pits, SOUTH);
    const nSum = sideSum(next.pits, NORTH);
    if (sSum === 0 || nSum === 0) {
      sweepEndgame(next);
      extraTurn = false;
      if (trace) trace.push({ type: 'sweep' });
    }

    next.lastMove = {
      player,
      move,
      absPit: startPit,
      endPit: cur,
      extraTurn,
      captured,
      capturePit,
      relays,
      trace
    };

    return next;
  }

  function undoMove(state) {
    if (!state || !state.history || state.history.length === 0) return null;
    const prev = state.history[state.history.length - 1];
    return {
      pits: prev.pits.slice(),
      turn: prev.turn,
      ply: prev.ply,
      turnIndex: prev.turnIndex,
      pieUsed: prev.pieUsed,
      rules: { ...state.rules },
      finished: false,
      winner: DRAW,
      lastMove: prev.lastMove ? { ...prev.lastMove } : null,
      moves: state.moves.slice(0, -1),
      history: state.history.slice(0, -1)
    };
  }

  function replayMoves(moves, rawRules, startState) {
    let st = startState ? cloneState(startState) : createInitialState(rawRules);
    if (!Array.isArray(moves)) return null;
    for (let i = 0; i < moves.length; i++) {
      st = applyMove(st, moves[i]);
      if (!st) return null;
    }
    return st;
  }

  // Rotate board 180° (South <-> North) for symmetry verification.
  function rotateState(state) {
    const pits = new Array(BOARD_SIZE);
    for (let i = 0; i < 7; i++) {
      pits[i] = state.pits[7 + i];
      pits[7 + i] = state.pits[i];
    }
    return {
      pits,
      turn: otherPlayer(state.turn),
      ply: state.ply,
      turnIndex: state.turnIndex,
      pieUsed: state.pieUsed,
      rules: { ...state.rules },
      finished: state.finished,
      winner: state.winner === DRAW ? DRAW : otherPlayer(state.winner),
      lastMove: null,
      moves: [],
      history: []
    };
  }

  function positionKey(state) {
    return `${rulesKey(state.rules)}|${state.pits.join(',')}|${state.turn}|${canPieSwap(state) ? 1 : 0}`;
  }

  // Human-readable & compact position code: K4S00|4,4,4,4,4,4:0|4,4,4,4,4,4:0|S
  function encodePosition(state) {
    const sPits = state.pits.slice(0, 6).join(',');
    const nPits = state.pits.slice(7, 13).join(',');
    const turnChar = state.turn === NORTH ? 'N' : 'S';
    const pieFlag = canPieSwap(state) ? 'P' : '';
    return `${rulesKey(state.rules)}|${sPits}:${state.pits[SOUTH_STORE]}|${nPits}:${state.pits[NORTH_STORE]}|${turnChar}${pieFlag}`;
  }

  function decodePosition(code) {
    const str = String(code || '').trim();
    const parts = str.split('|');
    if (parts.length !== 4) return null;
    const rules = parseRulesKey(parts[0]);
    if (!rules) return null;
    const [sSide, sStoreStr] = parts[1].split(':');
    const [nSide, nStoreStr] = parts[2].split(':');
    if (sStoreStr === undefined || nStoreStr === undefined) return null;
    const sNums = sSide.split(',').map(Number);
    const nNums = nSide.split(',').map(Number);
    const sStore = Number(sStoreStr);
    const nStore = Number(nStoreStr);
    if (sNums.length !== 6 || nNums.length !== 6) return null;
    const pits = [...sNums, sStore, ...nNums, nStore];
    const tPart = parts[3].toUpperCase();
    if (!/^[SN]P?$/.test(tPart)) return null;
    const turn = tPart[0] === 'N' ? NORTH : SOUTH;
    const pieAvailable = tPart.endsWith('P');
    return createCustomState(pits, turn, rules, { pieAvailable });
  }

  function formatMoveToken(player, move, meta) {
    if (move === PIE_SWAP) return 'SWAP';
    const prefix = player === NORTH ? 'N' : 'S';
    let tok = `${prefix}${move + 1}`;
    if (meta && meta.captured > 0) tok += '+';
    if (meta && meta.extraTurn) tok += '*';
    return tok;
  }

  function parseMoveToken(raw, expectedPlayer) {
    const clean = String(raw || '').trim().replace(/[*+!?#]+$/g, '').toUpperCase();
    if (!clean) return null;
    if (clean === 'SWAP' || clean === 'PIE') return PIE_SWAP;
    const m = /^([SN])?([1-6])$/.exec(clean);
    if (!m) return null;
    const side = m[1];
    if (side && expectedPlayer) {
      const want = expectedPlayer === NORTH ? 'N' : 'S';
      if (side !== want) return null;
    }
    return Number(m[2]) - 1;
  }

  function exportRecord(state, startState) {
    const lines = [];
    lines.push(`[Game "Mancala/Kalah"]`);
    lines.push(`[Rules "${rulesKey(state.rules)}"]`);
    if (startState) {
      lines.push(`[FEN "${encodePosition(startState)}"]`);
    }
    lines.push(`[Score "${state.pits[SOUTH_STORE]}-${state.pits[NORTH_STORE]}"]`);
    // Replay to get annotated move tokens
    let cur = startState ? cloneState(startState) : createInitialState(state.rules);
    const tokens = [];
    for (let i = 0; i < state.moves.length; i++) {
      const mv = state.moves[i];
      const p = cur.turn;
      const next = applyMove(cur, mv);
      if (!next) break;
      tokens.push(`${i + 1}. ${formatMoveToken(p, mv, next.lastMove)}`);
      cur = next;
    }
    lines.push('');
    lines.push(tokens.join(' '));
    return lines.join('\n').trim();
  }

  function importRecord(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;

    // 1. Direct position code (single line or inside text)
    const direct = decodePosition(raw);
    if (direct) {
      return { startState: direct, state: direct, rules: direct.rules, isCustomStart: true };
    }

    // 2. Parse optional header tags [Rules "..."], [FEN "..."]
    let rules = normalizeRules(DEFAULT_RULES);
    let startState = null;
    let isCustomStart = false;
    const rulesMatch = /\[Rules\s+"([^"]+)"\]/i.exec(raw);
    if (rulesMatch) {
      const parsed = parseRulesKey(rulesMatch[1]);
      if (parsed) rules = parsed;
    }
    const fenMatch = /\[FEN\s+"([^"]+)"\]/i.exec(raw);
    if (fenMatch) {
      const parsedFen = decodePosition(fenMatch[1]);
      if (!parsedFen) return null;
      startState = parsedFen;
      rules = parsedFen.rules;
      isCustomStart = true;
    }

    // Strip header lines and comments
    const body = raw
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\b\d+\./g, ' ')
      .trim();

    if (!body) {
      if (startState) return { startState, state: startState, rules, isCustomStart };
      return null;
    }

    const tokens = body.split(/[\s,;]+/).filter(Boolean);
    let cur = startState ? cloneState(startState) : createInitialState(rules);
    for (const tok of tokens) {
      const mv = parseMoveToken(tok, cur.turn);
      if (mv === null) return null;
      const next = applyMove(cur, mv);
      if (!next) return null;
      cur = next;
    }
    return {
      startState: isCustomStart ? startState : null,
      state: cur,
      rules: cur.rules,
      isCustomStart
    };
  }

  return {
    SOUTH,
    NORTH,
    DRAW,
    PITS_PER_SIDE,
    SOUTH_STORE,
    NORTH_STORE,
    BOARD_SIZE,
    PIE_SWAP,
    DEFAULT_RULES,
    RULE_PRESETS,
    normalizeRules,
    rulesEqual,
    rulesKey,
    parseRulesKey,
    otherPlayer,
    storeOf,
    pitStartOf,
    oppositePit,
    isOwnPit,
    absPit,
    totalSeeds,
    sideSum,
    createInitialState,
    createCustomState,
    cloneState,
    canPieSwap,
    isLegalMove,
    getLegalMoves,
    applyMove,
    undoMove,
    replayMoves,
    rotateState,
    positionKey,
    encodePosition,
    decodePosition,
    formatMoveToken,
    parseMoveToken,
    exportRecord,
    importRecord
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MancalaEngine;
}
