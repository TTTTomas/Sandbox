#!/usr/bin/env node
/* Generates the Skewb last-layer (L2L) cases and an optimal algorithm for each.

   Usage:  node --max-old-space-size=4096 tools/gen-skewb-cases.js
   Prints a CASE_ALGS array to paste into puzzles/skewb.js.

   Notation (WCA 12h): R, L, U, B turn 120 degrees clockwise (looking at the
   corner) around the bottom-right-back, bottom-front-left, top-back-left and
   bottom-back-left corners. The top-front-right corner never moves.

   The first layer is the white top (centre + 4 corners), which contains that
   fixed corner, so every case starts and ends in the same orientation.

   Method
   - Breadth-first search over the whole puzzle (3,149,280 positions) gives the
     optimal distance of every position.
   - Every placement of the 4 bottom corners and the 5 remaining centres that
     the search reached is a last-layer position. Positions that are the same
     after turning the whole puzzle about the vertical axis are one case.
   - For each case, all optimal solutions of all 4 vertical turns are listed;
     the one that is most comfortable (fewest B turns, then fewest U turns) wins. */
"use strict";

const vk = v => v.join(',');
const DIRS = { '+x':[1,0,0], '-x':[-1,0,0], '+y':[0,1,0], '-y':[0,-1,0], '+z':[0,0,1], '-z':[0,0,-1] };
const dirOf = v => Object.keys(DIRS).find(d => vk(DIRS[d]) === vk(v));
const SOLVED_COLOR = { '+y':'W', '-y':'Y', '+z':'G', '-z':'B', '+x':'R', '-x':'O' };

// rotation by angle about unit axis (Rodrigues), entries rounded (all 0/±1 here)
function rotMatrix(axis, deg){
  const n = Math.hypot(...axis), [x,y,z] = axis.map(a => a/n);
  const t = deg*Math.PI/180, c = Math.cos(t), s = Math.sin(t), C = 1-c;
  return [[c+x*x*C, x*y*C-z*s, x*z*C+y*s],
          [y*x*C+z*s, c+y*y*C, y*z*C-x*s],
          [z*x*C-y*s, z*y*C+x*s, c+z*z*C]].map(r => r.map(Math.round));
}
const mul = (M, v) => M.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);

// sticker slots: 8 corners x 3 + 6 centres x 1 = 30
const SLOTS = [];
for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]){
  const p = [x,y,z];
  for (const d of [[x,0,0],[0,y,0],[0,0,z]]) SLOTS.push({ p, d });
}
for (const d of Object.values(DIRS)) SLOTS.push({ p:d, d });
const SLOTI = new Map(SLOTS.map((s,i) => [vk(s.p)+'|'+vk(s.d), i]));
const slotIndex = (p, d) => SLOTI.get(vk(p)+'|'+vk(d));

const CORNER = { R:[1,-1,-1], L:[-1,-1,1], U:[-1,1,-1], B:[-1,-1,-1] };
const MOVES = [];
for (const f of ['R','L','U','B']) for (const prime of [false, true]){
  const a = CORNER[f], M = rotMatrix(a, prime ? 120 : -120);   // clockwise = -120
  const perm = SLOTS.map(({p, d}) => {
    const moving = p[0]*a[0] + p[1]*a[1] + p[2]*a[2] > 0;
    return moving ? slotIndex(mul(M,p), mul(M,d)) : slotIndex(p, d);
  });
  MOVES.push({ name: f + (prime ? "'" : ''), f, perm });
}
const solved = SLOTS.map(s => SOLVED_COLOR[dirOf(s.d)]).join('');
const apply = (s, mv) => { const o = new Array(30); for (let i=0;i<30;i++) o[mv.perm[i]] = s[i]; return o.join(''); };

/* ---- full breadth-first search ---- */
const dist = new Map([[solved, 0]]);
let frontier = [solved], depth = 0;
while (frontier.length){
  const next = [];
  for (const s of frontier) for (const mv of MOVES){
    const t = apply(s, mv);
    if (!dist.has(t)){ dist.set(t, depth+1); next.push(t); }
  }
  frontier = next; depth++;
}
process.stderr.write(`positions: ${dist.size}, deepest: ${depth-1}\n`);
if (dist.size !== 3149280) throw new Error('unexpected Skewb state count');

/* ---- last-layer positions ---- */
// the 24 rotations of the cube (signed permutation matrices, det +1)
const ROTS = [];
const perms = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
for (const pm of perms) for (const sx of [1,-1]) for (const sy of [1,-1]) for (const sz of [1,-1]){
  const M = [[0,0,0],[0,0,0],[0,0,0]], sg = [sx,sy,sz];
  pm.forEach((c, r) => M[r][c] = sg[r]);
  const det = M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1]) - M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0]) + M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]);
  if (det === 1) ROTS.push(M);
}
const dCorners = [[1,-1,1],[1,-1,-1],[-1,-1,1],[-1,-1,-1]];
const lastCentres = ['-y','+z','-z','+x','-x'];
function permutations(a){ if (a.length<=1) return [a]; return a.flatMap((x,i) => permutations([...a.slice(0,i), ...a.slice(i+1)]).map(r => [x, ...r])); }

const lastLayer = [];
for (const cp of permutations([0,1,2,3])) {
  // each piece h goes to position dCorners[...]; 3 twists each via rotations taking h to p
  const twistsFor = (h, p) => ROTS.filter(M => vk(mul(M,h)) === vk(p));
  const choices = cp.map((pi, hi) => twistsFor(dCorners[hi], dCorners[pi]).map(M => ({ h:dCorners[hi], p:dCorners[pi], M })));
  const combos = choices.reduce((acc, ch) => acc.flatMap(a => ch.map(c => [...a, c])), [[]]);
  for (const combo of combos) for (const centrePerm of permutations(lastCentres)){
    const s = solved.split('');
    for (const { h, p, M } of combo)
      for (const d of [[h[0],0,0],[0,h[1],0],[0,0,h[2]]])
        s[slotIndex(p, mul(M,d))] = SOLVED_COLOR[dirOf(d)];
    lastCentres.forEach((home, i) => { s[slotIndex(DIRS[centrePerm[i]], DIRS[centrePerm[i]])] = SOLVED_COLOR[home]; });
    const k = s.join('');
    if (k !== solved && dist.has(k)) lastLayer.push(k);
  }
}

/* ---- group by turning the whole puzzle about the vertical axis ---- */
const Y = rotMatrix([0,1,0], 90);
const colorAfterY = {}; for (const d in DIRS) colorAfterY[SOLVED_COLOR[d]] = SOLVED_COLOR[dirOf(mul(Y, DIRS[d]))];
function conjY(s){
  const o = new Array(30);
  SLOTS.forEach(({p,d}, i) => { o[slotIndex(mul(Y,p), mul(Y,d))] = colorAfterY[s[i]]; });
  return o.join('');
}
const cases = new Map();
for (const s of new Set(lastLayer)){
  const rots = [s]; for (let i=0;i<3;i++) rots.push(conjY(rots[rots.length-1]));
  const key = rots.slice().sort()[0];
  if (!cases.has(key)) cases.set(key, [...new Set(rots)]);
}
process.stderr.write(`last-layer positions: ${new Set(lastLayer).size}, cases: ${cases.size}\n`);

/* ---- optimal solutions, most comfortable wins ---- */
function optimalSolutions(s, cap = 400){
  const out = [];
  (function walk(t, path){
    if (out.length >= cap) return;
    const d = dist.get(t);
    if (d === 0){ out.push(path.slice()); return; }
    for (const mv of MOVES){
      const u = apply(t, mv);
      if (dist.get(u) === d-1){ path.push(mv.name); walk(u, path); path.pop(); }
    }
  })(s, []);
  return out;
}
const score = alg => alg.length*10 + alg.filter(m => m[0]==='B').length*3 + alg.filter(m => m[0]==='U').length;
const out = [];
for (const [, members] of cases){
  let best = null;
  for (const s of members) for (const alg of optimalSolutions(s)){
    const sc = score(alg), str = alg.join(' ');
    if (!best || sc < best.sc || (sc === best.sc && str < best.str)) best = { sc, str };
  }
  out.push(best.str);
}
out.sort((a,b) => a.split(' ').length - b.split(' ').length || (a < b ? -1 : 1));
console.log('const CASE_ALGS = [\n' + out.map(a => `  "${a}",`).join('\n') + '\n];');
