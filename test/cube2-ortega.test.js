/* 2x2 Ortega tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const { isDeepStrictEqual: same } = require('node:util');

global.window = {};
require('../puzzles/cube3.js');
require('../puzzles/cube2.js');
require('../puzzles/cube2-ortega.js');
const P = window.PUZZLES.cube2Ortega;
const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const S = P.solvedState();

test('whole-cube rotations: x2 twice is nothing, x2 swaps top and bottom', () => {
  assert.ok(same(run(S, ['x2', 'x2']), S));
  assert.ok(same(run(S, ['x', 'x', 'x', 'x']), S));
  const f = run(S, ['x2']);
  assert.ok(Object.keys(f).filter(k => k.split(',')[1] === '1').every(k => f[k]['+y'] === 'W'));
});

test('7 OLL cases and all 8 PBL cases, each once', () => {
  assert.equal(P.CASES.filter(c => c.group.startsWith('Step 2')).length, 7);
  const pbl = P.CASES.filter(c => c.group.startsWith('Step 3'));
  assert.equal(pbl.length, 8);
  assert.equal(new Set(pbl.map(c => c.top + '/' + c.bottom)).size, 8);
  assert.equal(new Set(P.CASES.map(c => c.sig)).size, P.CASES.length);
});

test('every case is what it claims to be, and its algorithm solves it', () => {
  for (const c of P.CASES) assert.ok(P.checkCase(c), c.title);
});

test('PBL cases start oriented with white at the bottom', () => {
  for (const c of P.CASES.filter(c => c.group.startsWith('Step 3')))
    assert.ok(P.oriented(c.start), c.title);
});
