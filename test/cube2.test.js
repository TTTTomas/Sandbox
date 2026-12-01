/* 2x2 beginner tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const { isDeepStrictEqual: same } = require('node:util');

global.window = {};
require('../puzzles/cube3.js');
require('../puzzles/cube2.js');
const P = window.PUZZLES.cube2;
const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const S = P.solvedState();

test('a 2x2 is the 8 corners, held white bottom, yellow top, green front', () => {
  assert.equal(P.HOMES.length, 8);
  const colourOn = d => new Set(Object.keys(S).filter(k => S[k][d]).map(k => S[k][d]));
  assert.deepEqual([...colourOn('-y')], ['W']);
  assert.deepEqual([...colourOn('+y')], ['Y']);
  assert.deepEqual([...colourOn('+z')], ['G']);
});

test('every face turn has order 4', () => {
  for (const m of ['R','L','U','D','F','B']) assert.ok(same(run(S, [m,m,m,m]), S), m);
});

test('step 1 is intuitive; 7 OLL and 2 permutation cases', () => {
  assert.ok(P.steps[0].intuitive);
  assert.equal(P.CASES.filter(c => c.group.startsWith('Step 2')).length, 7);
  assert.equal(P.CASES.filter(c => c.group.startsWith('Step 3')).length, 2);
});

test('every case keeps the white layer and its algorithm solves it', () => {
  for (const c of P.CASES){
    assert.ok(P.firstLayerSolved(c.start), c.title);
    assert.ok(!P.isSolved(c.start), c.title);
    assert.ok(P.isSolved(run(c.start, c.toks)), `does not solve: ${c.title}`);
  }
});

test('OLL cases are the 7 distinct orientation patterns with the classic yellow-up counts', () => {
  const TOP = Object.keys(S).filter(k => k.split(',')[1] === '1');
  const pattern = st => {          // where yellow faces on each top corner, the same under U turns
    let best = null, t = st;
    for (let i = 0; i < 4; i++){
      const g = TOP.slice().sort().map(k => Object.keys(t[k]).find(d => t[k][d] === 'Y')).join(' ');
      if (best === null || g < best) best = g;
      t = P.applyToken(t, 'U');
    }
    return best;
  };
  const oll = P.CASES.filter(c => c.group.startsWith('Step 2'));
  assert.equal(new Set(oll.map(c => pattern(c.start))).size, 7);
  const up = Object.fromEntries(oll.map(c => [c.title, P.yellowUp(c.start)]));
  assert.deepEqual(up, { Sune:1, Antisune:1, H:0, Pi:0, U:2, T:2, L:2 });
  for (const c of P.CASES.filter(c => c.group.startsWith('Step 3'))) assert.equal(P.yellowUp(c.start), 4, c.title);
});
