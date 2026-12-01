#!/usr/bin/env node
/* Generates the Pyraminx last-layer (last 3 edges) cases and an optimal
   algorithm for each.

   Usage:  node tools/gen-pyraminx-cases.js
   Prints a CASE_ALGS array to paste into puzzles/pyraminx.js.

   Method
   - Sticker permutations for the 8 layer turns are read off the engine in
     puzzles/pyraminx.js (tips follow their centres, so tip turns aren't needed).
   - Breadth-first search over every position reachable with layer turns gives
     each position's optimal distance.
   - Every arrangement of the three top edges (with the rest solved) that the
     search reached is a last-layer position; positions that are the same seen
     from another side (whole puzzle turned about U) are one case.
   - For each case, all optimal solutions are listed and the most comfortable
     wins (fewest B turns, then fewest L turns). */
"use strict";
global.window = {};
require('../puzzles/pyraminx.js');
const P = window.PUZZLES.pyraminx;

// sticker slots, and each move as a permutation of them
const SLOTS = [];
for (const p of P.HOMES) for (const f of P.outerDirs(p)) SLOTS.push(P.vkey(p) + '|' + f);
const SLOTI = new Map(SLOTS.map((s, i) => [s, i]));
const toString = st => SLOTS.map(s => { const [k, f] = s.split('|'); return st[k][f]; }).join('');
const MOVES = ['U',"U'",'L',"L'",'R',"R'",'B',"B'"].map(name => {
  const lab = {};
  for (const s of SLOTS){ const [k, f] = s.split('|'); (lab[k] = lab[k] || {})[f] = String(SLOTI.get(s)); }
  const after = P.applyToken(lab, name), perm = new Array(SLOTS.length);
  for (const k in after) for (const f in after[k]) perm[+after[k][f]] = SLOTI.get(k + '|' + f);
  return { name, perm };
});
const apply = (s, mv) => { const o = new Array(s.length); for (let i = 0; i < s.length; i++) o[mv.perm[i]] = s[i]; return o.join(''); };

const solved = toString(P.solvedState());
const dist = new Map([[solved, 0]]);
let frontier = [solved], depth = 0;
while (frontier.length){
  const next = [];
  for (const s of frontier) for (const mv of MOVES){
    const t = apply(s, mv);
    if (!dist.has(t)){ dist.set(t, depth + 1); next.push(t); }
  }
  frontier = next; depth++;
}
process.stderr.write(`positions: ${dist.size}, deepest: ${depth - 1}\n`);
if (dist.size !== 933120) throw new Error('unexpected Pyraminx state count');

// every arrangement of the 3 top edges, rest solved
const S = P.solvedState(), tops = P.TOP_EDGES;
function permutations(a){ if (a.length <= 1) return [a]; return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i+1)]).map(r => [x, ...r])); }
const found = new Map();
for (const perm of permutations([0,1,2])) for (let flips = 0; flips < 8; flips++){
  const st = JSON.parse(JSON.stringify(S));
  tops.forEach((slot, i) => {
    const piece = S[tops[perm[i]]], faces = Object.keys(S[slot]), cols = Object.values(piece);
    if (flips >> i & 1) cols.reverse();
    st[slot] = { [faces[0]]: cols[0], [faces[1]]: cols[1] };
  });
  const k = toString(st);
  if (k !== solved && dist.has(k)) found.set(k, st);
}
const cases = new Map();
for (const [k, st] of found){
  const sig = P.caseSig(st);
  if (!cases.has(sig)) cases.set(sig, []);
  cases.get(sig).push(k);
}
process.stderr.write(`last-layer positions: ${found.size}, cases: ${cases.size}\n`);

function optimalSolutions(s, cap = 400){
  const out = [];
  (function walk(t, path){
    if (out.length >= cap) return;
    const d = dist.get(t);
    if (d === 0){ out.push(path.slice()); return; }
    for (const mv of MOVES){
      const u = apply(t, mv);
      if (dist.get(u) === d - 1){ path.push(mv.name); walk(u, path); path.pop(); }
    }
  })(s, []);
  return out;
}
const score = alg => alg.length*10 + alg.filter(m => m[0]==='B').length*3 + alg.filter(m => m[0]==='L').length;
const out = [];
for (const [, members] of cases){
  let best = null;
  for (const s of members) for (const alg of optimalSolutions(s)){
    const sc = score(alg), str = alg.join(' ');
    if (!best || sc < best.sc || (sc === best.sc && str < best.str)) best = { sc, str };
  }
  out.push(best.str);
}
out.sort((a, b) => a.split(' ').length - b.split(' ').length || (a < b ? -1 : 1));
console.log('const CASE_ALGS = [\n' + out.map(a => `  "${a}",`).join('\n') + '\n];');
