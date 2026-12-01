/* 2x2 CLL tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../puzzles/cube3.js');
require('../puzzles/cube2.js');
require('../puzzles/cube2-cll.js');
const P = window.PUZZLES.cube2CLL;
const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const S = P.solvedState();
const auf = s => [[], ['U'], ['U2'], ["U'"]].map(t => run(s, t));

test('42 cases, each a different case (also allowing a U turn before or after)', () => {
  assert.equal(P.CASES.length, 42);
  // the same case = reachable by a U turn before (pre-AUF) or after (post-AUF) the algorithm
  const key = s => JSON.stringify(Object.keys(s).sort().map(k => [k, Object.entries(s[k]).sort()]));
  const seen = new Map();
  for (const c of P.CASES){
    for (const goal of auf(S)) for (const pre of auf(run(goal, P.invertAlg(c.toks)))){
      const k = key(pre);
      assert.ok(!seen.has(k) || seen.get(k) === c.title, `${c.title} duplicates ${seen.get(k)}`);
      seen.set(k, c.title);
    }
  }
});

test('6 cases per shape (4 for H) and the 2 oriented ones', () => {
  const count = {};
  for (const c of P.CASES) count[c.set] = (count[c.set] || 0) + 1;
  assert.deepEqual(count, { Sune:6, Antisune:6, H:4, Pi:6, U:6, T:6, L:6, Oriented:2 });
  assert.deepEqual(P.CASES.filter(c => c.set === 'Oriented').map(c => c.title).sort(), ['Adjacent swap', 'Diagonal swap']);
});

test('every case keeps the white layer and its algorithm solves it', () => {
  for (const c of P.CASES) assert.ok(P.checkCase(c), c.title);
});
