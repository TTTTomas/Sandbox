#!/usr/bin/env node
/* Generates the 2x2 CLL cases and an algorithm for each.

   Usage:  node tools/gen-cll-cases.js
   Prints a CLL_ALGS array to paste into puzzles/cube2-cll.js.

   Method
   - Held white bottom: the white layer is solved, the 4 yellow corners can be
     anywhere in the top layer, any twist. Each corner is stored as (position,
     direction of its white/yellow sticker); the white corner at the back-left
     never moves (only R, U and F turns are used).
   - All last-layer states are grouped into cases: two states are the same case
     if they differ by a U turn before the algorithm (pre-AUF) or after it
     (post-AUF). That gives 42 cases (plus solved).
   - IDA* (backward-BFS pruning table to all four AUFs of solved) lists all
     solutions up to optimal + 2 moves in <R, U, F>; each is scored for comfort
     and the best one is kept. No leading U; a final U turn is added if needed so
     the algorithm ends exactly solved. */
"use strict";

const vk = v => v.join(',');
const ROT = {
  R: v => [ v[0],  v[2], -v[1] ],
  U: v => [-v[2],  v[1],  v[0] ],
  F: v => [ v[1], -v[0],  v[2] ],
};
const LAYER = { R:p=>p[0]===1, U:p=>p[1]===1, F:p=>p[2]===1 };

const POS = [];
for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) POS.push([x,y,z]);
const POSI = new Map(POS.map((p,i)=>[vk(p),i]));
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const DIRI = new Map(DIRS.map((d,i)=>[vk(d),i]));
const code = (p,d) => POSI.get(vk(p))*6 + DIRI.get(vk(d));
const decode = c => [POS[Math.floor(c/6)], DIRS[c%6]];

const FACES = ['R','U','F'];
const MOVES = [];
for (const f of FACES) for (const n of [1,2,3])
  MOVES.push({ f, n, name: f + (n===2 ? '2' : n===3 ? "'" : '') });
const TABLE = MOVES.map(m => {
  const t = new Uint8Array(48);
  for (let c=0;c<48;c++){
    let [p,d] = decode(c);
    if (LAYER[m.f](p)) for (let k=0;k<m.n;k++){ p = ROT[m.f](p); d = ROT[m.f](d); }
    t[c] = code(p,d);
  }
  return t;
});
const apply = (s, mi) => s.map(c => TABLE[mi][c]);
const key = s => String.fromCharCode(...s);
const idx = name => MOVES.findIndex(m => m.name === name);
const U1 = idx('U');

// reference sticker: the white (bottom) or yellow (top) one
const SOLVED = POS.map(p => code(p, [0, p[1], 0]));
const TOP = POS.map((p,i)=>i).filter(i => POS[i][1] === 1);
const GOALS = [SOLVED];
for (let k=1;k<4;k++) GOALS.push(apply(GOALS[k-1], U1));
const goalAuf = new Map(GOALS.map((g,k)=>[key(g), k]));

/* ---- pruning table: distance to the nearest goal, up to depth PD ---- */
const PD = 8;
const dist = new Map(GOALS.map(g => [key(g), 0]));
let frontier = GOALS.slice();
for (let d=1; d<=PD; d++){
  const next = [];
  for (const s of frontier) for (let mi=0; mi<MOVES.length; mi++){
    const t = apply(s, mi), k = key(t);
    if (!dist.has(k)){ dist.set(k, d); next.push(t); }
  }
  frontier = next;
}
const h = s => dist.get(key(s)) ?? PD + 1;

/* ---- all last-layer states ---- */
// orientation of a corner = which of its 3 stickers (in a fixed turning order) is white/yellow
const outer = p => [[0,p[1],0],[p[0],0,0],[0,0,p[2]]];
const det = (a,b,c) => a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]);
const order = p => { const [a,b,c] = outer(p); return det(a,b,c) > 0 ? [a,b,c] : [a,c,b]; };
const perms = a => a.length <= 1 ? [a] : a.flatMap((x,i) => perms([...a.slice(0,i), ...a.slice(i+1)]).map(r => [x, ...r]));

const states = [];
for (const perm of perms(TOP)) for (let t=0; t<81; t++){
  const tw = [t%3, Math.floor(t/3)%3, Math.floor(t/9)%3, Math.floor(t/27)%3];
  if ((tw[0]+tw[1]+tw[2]+tw[3]) % 3) continue;
  const s = SOLVED.slice();
  TOP.forEach((piece, j) => { const p = POS[perm[j]]; s[piece] = code(p, order(p)[tw[j]]); });
  states.push(s);
}

// post-AUF: a U turn after solving relabels the top pieces
const tau = TOP.map(i => SOLVED.indexOf(TABLE[U1][SOLVED[i]]));
const relabel = s => { const r = s.slice(); TOP.forEach((i, j) => { r[i] = s[tau[j]]; }); return r; };
const variants = s => {
  const out = [];
  let a = s;
  for (let i=0;i<4;i++){
    let b = a;
    for (let j=0;j<4;j++){ out.push(b); b = relabel(b); }
    a = apply(a, U1);
  }
  return out;
};
const cases = new Map();
for (const s of states){
  const vs = variants(s), k = vs.map(key).sort()[0];
  if (!cases.has(k)) cases.set(k, vs);
}
for (const g of GOALS) cases.delete(variants(g).map(key).sort()[0]);
if (cases.size !== 42) throw new Error(`expected 42 cases, got ${cases.size}`);

/* ---- IDA*: all solutions up to optimal+SLACK, no leading U ---- */
const SLACK = 2, MAXLEN = 14, CAP = 3000;
function solveAll(start){
  const sols = [], path = [];
  function dfs(s, g, bound, lastFace){
    const hv = h(s);
    if (g + hv > bound) return;
    if (hv === 0){ sols.push({ alg: path.map(i=>MOVES[i].name), auf: goalAuf.get(key(s)) }); return; }
    for (let mi=0; mi<MOVES.length && sols.length<CAP; mi++){
      const m = MOVES[mi];
      if (m.f === lastFace || (g === 0 && m.f === 'U')) continue;
      path.push(mi); dfs(apply(s, mi), g+1, bound, m.f); path.pop();
    }
  }
  let opt = null;
  for (let bound=h(start); bound<=MAXLEN; bound++){
    dfs(start, 0, bound, null);
    if (sols.length && opt===null) opt = bound;
    if (opt!==null && bound >= opt + SLACK) break;
    if (opt===null) sols.length = 0;
  }
  return sols;
}

/* ---- comfort score (lower is better) ---- */
const COST = { R:1, U:1, F:1.6 };
function score(alg){
  let s = 0, prev = null;
  for (const t of alg){
    const f = t[0];
    s += COST[f] + (t.endsWith('2') ? 0.25 : 0);
    if (prev && prev!=='U' && f!=='U' && prev!==f) s += 0.4;   // R then F with no U between
    prev = f;
  }
  return s;
}
// end exactly solved: undo the k quarter U turns the solution ends with (merged into a final U)
const Q = { U:1, U2:2, "U'":3 }, QN = ['', 'U', 'U2', "U'"];
function withAuf(alg, k){
  if (!k) return alg;
  const last = alg[alg.length-1], merge = last[0] === 'U';
  const q = ((merge ? Q[last] : 0) + 4 - k) % 4, body = merge ? alg.slice(0, -1) : alg;
  return q ? [...body, QN[q]] : body;
}

const out = [];
let n = 0;
for (const [, members] of cases){
  const seen = new Set(); let best = null;
  for (const s of members){
    if (seen.has(key(s))) continue; seen.add(key(s));
    for (const { alg, auf } of solveAll(s)){
      const full = withAuf(alg, auf);
      const sc = score(full);
      if (!best || sc < best.sc || (sc === best.sc && full.join(' ') < best.alg.join(' '))) best = { sc, alg: full };
    }
  }
  if (!best) throw new Error('unsolved case');
  out.push(best.alg.join(' '));
  process.stderr.write(`${++n}/42  ${best.alg.join(' ')}\n`);
}
out.sort((a,b) => a.split(' ').length - b.split(' ').length || (a<b?-1:1));
console.log('const CLL_ALGS = [\n' + out.map(a => `  "${a}",`).join('\n') + '\n];');
