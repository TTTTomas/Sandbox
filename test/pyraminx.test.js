/* Pyraminx / last-layer engine tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const { isDeepStrictEqual: same } = require('node:util');

global.window = {};
require('../puzzles/pyraminx.js');
const P = window.PUZZLES.pyraminx;
const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const S = P.solvedState();

test('every turn has order 3, and the prime turn undoes it', () => {
  for (const m of ['U','L','R','B','u','l','r','b'])
    assert.ok(same(run(S, [m,m,m]), S) && same(run(S, [m, m+"'"]), S), m);
});

test('layer turns move a tip, its centre and 3 edges; tip turns move only the tip', () => {
  for (const v of ['U','L','R','B']){
    const moved = P.HOMES.filter(p => P.turns(v, p)).map(P.kind).sort();
    assert.deepEqual(moved, ['centre','edge','edge','edge','tip'], v);
    assert.deepEqual(P.HOMES.filter(p => P.turns(v.toLowerCase(), p)).map(P.kind), ['tip'], v.toLowerCase());
  }
});

test('held WCA-style: U on top, L front-left, R front-right, B at the back, yellow bottom, green front', () => {
  const d = v => P.BASIS.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);
  const [U, L, R, B] = ['U','L','R','B'].map(k => d(P.VERT[k]));
  assert.ok(U[1] > 1.7 && Math.abs(U[0]) < 1e-9 && Math.abs(U[2]) < 1e-9, 'U on top');
  assert.ok(L[0] < 0 && L[2] > 0, 'L front-left');
  assert.ok(R[0] > 0 && R[2] > 0, 'R front-right');
  assert.ok(B[2] < 0 && Math.abs(B[0]) < 1e-9, 'B at the back');
  const Dn = d(P.FACE.D), Fn = d(P.FACE.F);
  assert.ok(Dn[1] < -1.7 && Math.abs(Dn[0]) < 1e-9 && Math.abs(Dn[2]) < 1e-9, 'D face horizontal, at the bottom');
  assert.ok(Fn[2] > 0 && Math.abs(Fn[0]) < 1e-9, 'F face toward the viewer');
  const colourOn = f => S[Object.keys(S).find(k => S[k][f] !== undefined)][f];
  assert.equal(colourOn('D'), 'Y'); assert.equal(colourOn('F'), 'G');
});

test('a U turn moves the front face to the back-left (clockwise seen from above)', () => {
  const M = run(S, ['U']);
  // the top edge on the front face now shows its green sticker on the BL face
  const frontTopEdge = Object.keys(S).find(k => P.TOP_EDGES.includes(k) && S[k].F === 'G');
  const moved = Object.keys(M).find(k => P.TOP_EDGES.includes(k) && Object.values(M[k]).includes('G') && Object.keys(M[k]).includes('BL') && M[k].BL === 'G');
  assert.ok(frontTopEdge && moved);
});

test('all 5 last-layer cases are present, each exactly once', () => {
  assert.equal(P.CASES.length, 5);
  assert.equal(new Set(P.CASES.map(c => c.sig)).size, 5);
});

test('every case has the first layer solved and its algorithm solves it', () => {
  for (const c of P.CASES){
    const start = run(S, P.invertAlg(c.toks));
    assert.ok(P.isFirstLayerSolved(start) && !P.isSolved(start), c.alg);
    assert.ok(P.isSolved(run(start, c.toks)), `does not solve: ${c.alg}`);
  }
});
