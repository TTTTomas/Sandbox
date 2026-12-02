/* 3x3 2-look OLL tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../puzzles/cube3.js');
require('../puzzles/cube3-oll2.js');
const P = window.PUZZLES.cube3OLL2;
const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const solved = s => { const S = P.solvedState(); return Object.keys(S).every(k => Object.keys(S[k]).every(d => S[k][d] === s[k][d])); };

test('3 edge cases and 7 corner cases', () => {
  assert.equal(P.CASES.filter(c => c.group.startsWith('Step 1')).length, 3);
  assert.equal(P.CASES.filter(c => c.group.startsWith('Step 2')).length, 7);
  assert.deepEqual(P.CASES.filter(c => c.group.startsWith('Step 1')).map(c => P.edgeShape(c.start)).sort(), ['L', 'dot', 'line']);
});

test('every case keeps the first two layers, is its shape, and its algorithm solves it', () => {
  for (const c of P.CASES){
    assert.ok(P.f2lSolved(c.start), c.title);
    assert.ok(P.checkCase(c), c.title);
    assert.ok(solved(run(c.start, c.toks)), c.title);
  }
});

test('corner cases keep the yellow cross; signatures are unique', () => {
  for (const c of P.CASES.filter(c => c.group.startsWith('Step 2'))) assert.equal(P.edgeShape(c.start), 'cross', c.title);
  assert.equal(new Set(P.CASES.map(c => c.sig)).size, P.CASES.length);
});
