/* Skewb beginner (4-step guide) tests. Run: npm test */
"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const { isDeepStrictEqual: same } = require('node:util');

global.window = {};
require('../puzzles/skewb.js');
require('../puzzles/skewb-beginner.js');
const P = window.PUZZLES.skewbBeginner;
const { WHITE_DOWN, STEP4 } = P.holds;

const run = (st, toks) => toks.reduce((a, t) => P.applyToken(a, t), st);
const KEY = { '+x':'1,0,0','-x':'-1,0,0','+y':'0,1,0','-y':'0,-1,0','+z':'0,0,1','-z':'0,0,-1' };
const centre = (st, d) => st[KEY[d]][d];
const corners = P.HOMES.filter(p => P.isCorner(p)).map(P.vkey);
const cornersSolved = (st, hold) => { const ref = P.solvedState(hold); return corners.every(k => same(st[k], ref[k])); };
const byTitle = t => P.CASES.find(c => c.title.startsWith(t));

test('the trigger keeps the four white bottom corners and has order 6', () => {
  const S = P.solvedState(WHITE_DOWN), t = P.parseAlg(P.TRIGGER);
  const after = run(S, t);
  for (const k of corners.filter(k => k.split(',')[1] === '-1')) assert.ok(same(after[k], S[k]), k);
  let s = after, n = 1; while (!same(s, S) && n < 20){ s = run(s, t); n++; }
  assert.equal(n, 6);
});

test('the arrows turn the way the guide draws them', () => {
  const S = P.solvedState(WHITE_DOWN);
  S['0,0,1']['+z'] = '*';                                   // mark the front centre
  const where = st => Object.keys(st).find(k => Object.values(st[k]).includes('*'));
  assert.equal(where(run(S, ['R↓'])), '1,0,0');             // R↓: front goes toward the right
  assert.equal(where(run(S, ['L↓'])), '-1,0,0');            // L↓: front goes toward the left
  assert.equal(where(run(S, ['turn→'])), '1,0,0');          // turn→: front face goes to the right
});

test('up and down arrows undo each other; four puzzle turns are the identity', () => {
  const S = P.solvedState(WHITE_DOWN);
  for (const [a, b] of [['R↓','R↑'], ['L↓','L↑'], ['turn→','turn←']])
    assert.ok(same(run(S, [a, b]), S), a);
  assert.ok(same(run(S, ['turn→','turn→','turn→','turn→']), S));
  assert.ok(P.isSolvedAnyHold(run(S, ['turn→'])));
});

test('step 1 is a collapsed intuitive step; steps 2-4 have 5 cases', () => {
  assert.equal(P.steps.length, 1);
  assert.ok(P.steps[0].intuitive);
  assert.equal(P.CASES.length, 5);
  assert.deepEqual([...new Set(P.CASES.map(c => c.group.split(' · ')[0]))], ['Step 2', 'Step 3', 'Step 4']);
});

test('every case checks out (solves, or for 4a leaves three centres solved)', () => {
  for (const c of P.CASES) assert.ok(P.checkCase(c), c.title);
});

test("each case starts as the guide describes it", () => {
  const up = st => corners.filter(k => k.split(',')[1] === '1' && st[k]['+y'] === 'Y').length;
  const bottomOk = st => corners.filter(k => k.split(',')[1] === '-1').every(k => same(st[k], P.solvedState(WHITE_DOWN)[k]));
  const s2a = byTitle('2a').start, s2b = byTitle('2b').start;
  assert.ok(bottomOk(s2a) && up(s2a) === 0, '2a: white corners solved, no yellow corner up');
  assert.ok(bottomOk(s2b) && up(s2b) === 2, '2b: white corners solved, two yellow corners up');

  const s3 = byTitle('3').start;
  assert.ok(cornersSolved(s3, WHITE_DOWN), '3: all corners solved');
  assert.equal(centre(s3, '-z'), 'Y', '3: yellow centre at the back');

  const s4a = byTitle('4a').start;
  assert.ok(cornersSolved(s4a, STEP4), '4a: corners solved');
  assert.equal(centre(s4a, '+x'), 'W'); assert.equal(centre(s4a, '-x'), 'Y');
  assert.equal(['+y','-y','+z','-z'].filter(d => centre(s4a, d) !== STEP4[d]).length, 4, '4a: four side centres unsolved');

  const s4b = byTitle('4b').start;
  assert.ok(cornersSolved(s4b, STEP4), '4b: corners solved');
  assert.equal(centre(s4b, '+x'), 'W'); assert.equal(centre(s4b, '-x'), 'Y');
  assert.equal(centre(s4b, '-y'), STEP4['-y'], '4b: a solved centre at the bottom');
  assert.equal(centre(s4b, '+y'), STEP4['+z'], '4b: top centre matches the front corners');
});
