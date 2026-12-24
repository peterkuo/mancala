#!/usr/bin/env node
// GATE 4: Isolated Targeted Mutation Testing (12 P0/P1 Mutants, 100% KILLED target).
// Runs entirely inside an isolated temp directory; NEVER modifies live project files.
import { mkdtempSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const origEngine = readFileSync(join(rootDir, 'engine.js'), 'utf8');
const origPvp = readFileSync(join(rootDir, 'pvp.js'), 'utf8');

const MUTANTS = [
  {
    id: 'M01-skip-opp-store',
    file: 'engine.js',
    find: 'if (cur === oppStore) continue;\n        next.pits[cur]++;',
    replace: 'if (false && cur === oppStore) continue;\n        next.pits[cur]++;'
  },
  {
    id: 'M02-extra-turn-broken',
    file: 'engine.js',
    find: 'if (cur === myStore) {\n        extraTurn = true;',
    replace: 'if (cur === myStore && false) {\n        extraTurn = true;'
  },
  {
    id: 'M03-capture-empty-check',
    file: 'engine.js',
    find: 'else if (isOwnPit(cur, player) && next.pits[cur] === 1)',
    replace: 'else if (isOwnPit(cur, player) && next.pits[cur] === 2)'
  },
  {
    id: 'M04-opposite-pit-offset',
    file: 'engine.js',
    find: 'const oppositePit = idx => 12 - idx;',
    replace: 'const oppositePit = idx => 11 - idx;'
  },
  {
    id: 'M05-capture-when-opp-zero',
    file: 'engine.js',
    find: "if (oppSeeds > 0 || next.rules.capture === 'always')",
    replace: 'if (oppSeeds >= 0)'
  },
  {
    id: 'M06-capture-drop-seeds',
    file: 'engine.js',
    find: 'next.pits[myStore] += captured;',
    replace: 'next.pits[myStore] += 0;'
  },
  {
    id: 'M07-endgame-no-sweep',
    file: 'engine.js',
    find: 'state.pits[SOUTH_STORE] += state.pits[i];',
    replace: 'state.pits[SOUTH_STORE] += 0;'
  },
  {
    id: 'M08-winner-inverted',
    file: 'engine.js',
    find: 'if (state.pits[SOUTH_STORE] > state.pits[NORTH_STORE]) state.winner = SOUTH;',
    replace: 'if (state.pits[SOUTH_STORE] < state.pits[NORTH_STORE]) state.winner = SOUTH;'
  },
  {
    id: 'M09-avalanche-relay-broken',
    file: 'engine.js',
    find: 'if (next.pits[cur] > 1) {\n          relays++;',
    replace: 'if (next.pits[cur] > 3) {\n          relays++;'
  },
  {
    id: 'M10-pie-swap-drops-store',
    file: 'engine.js',
    find: 'for (let i = 0; i < 7; i++) {\n        const tmp = next.pits[i];',
    replace: 'for (let i = 0; i < 6; i++) {\n        const tmp = next.pits[i];'
  },
  {
    id: 'M11-p2p-spectator-bypass',
    file: 'pvp.js',
    find: "if (ctx && ctx.fromSpectator) {\n      return { ok: false, reason: 'spectatorReadOnly' };",
    replace: "if (false && ctx && ctx.fromSpectator) {\n      return { ok: false, reason: 'spectatorReadOnly' };"
  },
  {
    id: 'M12-p2p-dup-seq-bypass',
    file: 'pvp.js',
    find: 'if (!Number.isInteger(packet.seq) || packet.seq !== state.ply)',
    replace: 'if (!Number.isInteger(packet.seq))'
  }
];

const workDir = mkdtempSync(join(tmpdir(), 'mancala-mut-'));
let killed = 0;
let survived = 0;

try {
  // Stage isolated copies of all runtime & audit files
  for (const f of ['engine.js', 'ai.js', 'classics.js', 'pvp.js']) {
    copyFileSync(join(rootDir, f), join(workDir, f));
  }
  const toolsDir = join(workDir, 'tools');
  execFileSync('node', ['-e', `require('fs').mkdirSync(${JSON.stringify(toolsDir)}, {recursive:true})`]);
  copyFileSync(join(rootDir, 'tools', 'audit-mancala.mjs'), join(toolsDir, 'audit-mancala.mjs'));

  console.log(`Running ${MUTANTS.length} isolated P0/P1 mutants in ${workDir}...`);
  for (const m of MUTANTS) {
    // Reset clean files
    writeFileSync(join(workDir, 'engine.js'), origEngine);
    writeFileSync(join(workDir, 'pvp.js'), origPvp);

    const src = m.file === 'engine.js' ? origEngine : origPvp;
    if (!src.includes(m.find)) {
      throw new Error(`Mutant pattern not found for ${m.id}`);
    }
    const mutated = src.replace(m.find, m.replace);
    writeFileSync(join(workDir, m.file), mutated);

    let isKilled = false;
    try {
      execFileSync('node', [join(toolsDir, 'audit-mancala.mjs')], { stdio: 'pipe', timeout: 25000 });
    } catch {
      isKilled = true;
    }

    if (isKilled) {
      killed++;
      console.log(`  [KILLED]   ${m.id}`);
    } else {
      survived++;
      console.log(`  [SURVIVED] ${m.id}`);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

console.log(`\n[GATE 4] Mutation Testing Result: ${killed}/${MUTANTS.length} KILLED (${((killed / MUTANTS.length) * 100).toFixed(1)}%)`);
process.exit(survived === 0 ? 0 : 1);
