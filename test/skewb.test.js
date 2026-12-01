/* Skewb / L2L engine tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../puzzles/skewb.js');
const P = window.PUZZLES.skewb;

const { isDeepStrictEqual: same } = require('node:util');   // key order doesn't matter
const run = (state, toks) => toks.reduce((s, t) => P.applyToken(s, t), state);
const MOVES = ['R','L','U','B'];

test('every move has order 3, and the prime move undoes it', () => {
  for (const m of MOVES){
    assert.ok(same(run(P.solvedState(), [m,m,m]), P.solvedState()), m);
    assert.ok(same(run(P.solvedState(), [m, m+"'"]), P.solvedState()), m+"'");
  }
});

test('each move turns 4 corners and 3 centres, including its own corner', () => {
  const AXIS_CORNER = { R:'1,-1,-1', L:'-1,-1,1', U:'-1,1,-1', B:'-1,-1,-1' };
  for (const m of MOVES){
    const moving = P.HOMES.filter(p => P.moves(m, p)).map(p => p.join(','));
    assert.equal(moving.filter(k => k.split(',').every(v => v !== '0')).length, 4, m);
    assert.equal(moving.length, 7, m);
    assert.ok(moving.includes(AXIS_CORNER[m]), m);
  }
});

test('the top-front-right corner never moves (WCA fixed corner)', () => {
  for (const m of MOVES) for (const t of [m, m+"'"]){
    assert.ok(!P.moves(t[0], [1,1,1]), t);
    assert.ok(same(run(P.solvedState(), [t])['1,1,1'], P.solvedState()['1,1,1']), t);
  }
});

test('turning the whole puzzle four times about the vertical axis is the identity', () => {
  const s = run(P.solvedState(), P.parseAlg("R U' L B R'"));
  let t = s; for (let i=0;i<4;i++) t = P.turnWholeY(t);
  assert.ok(same(t, s));
  assert.ok(same(P.turnWholeY(P.solvedState()), P.solvedState()));
});

test('all 136 last-layer cases are present, each exactly once', () => {
  assert.equal(P.CASES.length, 136);
  assert.equal(new Set(P.CASES.map(c => c.sig)).size, 136);
});

test('every case has the first layer solved and its algorithm solves it', () => {
  for (const c of P.CASES){
    const start = run(P.solvedState(), P.invertAlg(c.toks));
    assert.ok(P.isFirstLayerSolved(start), `first layer not solved: ${c.alg}`);
    assert.ok(!P.isSolved(start), `already solved: ${c.alg}`);
    assert.ok(P.isSolved(run(start, c.toks)), `does not solve: ${c.alg}`);
  }
});

test('algorithms only use WCA Skewb moves', () => {
  for (const c of P.CASES) for (const t of c.toks) assert.match(t, /^[RLUB]'?$/, c.alg);
});
