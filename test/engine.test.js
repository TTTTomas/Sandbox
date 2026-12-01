/* Engine tests. Run: npm test  (or: node --test test/*.test.js) */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../engine.js');
const F = window.F2L;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const run = (state, toks) => toks.reduce((s, t) => F.applyToken(s, t), state);

test('every face turn has order 4', () => {
  for (const m of ['R','L','U','D','F','B'])
    assert.ok(same(run(F.solvedState(), [m,m,m,m]), F.solvedState()), m);
});

test('prime and double turns match quarter turns', () => {
  for (const m of ['R','L','U','D','F','B']){
    assert.ok(same(run(F.solvedState(), [m+"'"]), run(F.solvedState(), [m,m,m])), m+"'");
    assert.ok(same(run(F.solvedState(), [m+'2']), run(F.solvedState(), [m,m])), m+'2');
  }
});

test('known identity: (R U R\' U\')x6 returns to solved', () => {
  const sexy = F.parseAlg("R U R' U'");
  let s = F.solvedState();
  for (let i=0;i<6;i++) s = run(s, sexy);
  assert.ok(same(s, F.solvedState()));
});

test('an algorithm followed by its inverse is the identity', () => {
  for (const c of F.CASES)
    assert.ok(same(run(run(F.solvedState(), c.toks), F.invertAlg(c.toks)), F.solvedState()), c.alg);
});

test('all 41 F2L cases are present, each exactly once', () => {
  assert.equal(F.CASES.length, 41);
  assert.equal(new Set(F.CASES.map(c => c.sig)).size, 41);
});

test('group sizes match the standard breakdown', () => {
  const n = g => F.CASES.filter(c => c.group === g).length;
  assert.equal(n('Pair in top · white to the side') + n('Pair in top · white up'), 24);
  assert.equal(n('Pair in top · white up'), 8);
  assert.equal(n('Corner in top · edge in slot'), 6);
  assert.equal(n('Corner in slot · edge in top'), 6);
  assert.equal(n('Both pieces in slot'), 5);
});

test('every case starts clean and its algorithm solves the pair', () => {
  for (const c of F.CASES){
    const start = run(F.solvedState(), F.invertAlg(c.toks));
    assert.ok(F.isCleanF2L(start), `start not a clean F2L case: ${c.alg}`);
    assert.ok(same(run(start, c.toks), F.solvedState()), `does not solve: ${c.alg}`);
  }
});

test('no algorithm starts or ends with a wasted U turn', () => {
  for (const c of F.CASES){
    assert.notEqual(c.toks[0][0], 'U', `leading U: ${c.alg}`);
    assert.notEqual(c.toks[c.toks.length-1][0], 'U', `trailing U: ${c.alg}`);
  }
});
