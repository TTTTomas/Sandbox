#!/usr/bin/env node
/* Generates the 41 front-right F2L cases and an algorithm for each.

   Usage:  node tools/gen-f2l-cases.js
   Prints a CASE_ALGS array to paste into engine.js.

   Method
   - Only the 12 non-U pieces matter (4 cross edges, 4 D corners, 4 middle
     edges); U-layer pieces are free. Each tracked piece is stored as
     (position, direction of one reference sticker).
   - Every placement of the white/green/red corner and green/red edge in the U
     layer or the front-right slot (149, excluding solved) is grouped by U turns
     into the 41 cases.
   - IDA* (with a backward-BFS pruning table) lists all solutions up to
     optimal + 2 moves; each is scored for comfort and the best one is kept.
     Solutions may not start with U: a leading U turn only repositions the case,
     so the case is shown in the orientation that needs none. */
"use strict";

const vk = v => v.join(',');
const ROT = {
  R: v => [ v[0],  v[2], -v[1] ], L: v => [ v[0], -v[2],  v[1] ],
  U: v => [-v[2],  v[1],  v[0] ], D: v => [ v[2],  v[1], -v[0] ],
  F: v => [ v[1], -v[0],  v[2] ], B: v => [-v[1],  v[0],  v[2] ],
};
const LAYER = { R:p=>p[0]===1, L:p=>p[0]===-1, U:p=>p[1]===1, D:p=>p[1]===-1, F:p=>p[2]===1, B:p=>p[2]===-1 };

// the 20 movable positions (edges + corners)
const POS = [];
for (let x=-1;x<=1;x++) for (let y=-1;y<=1;y++) for (let z=-1;z<=1;z++)
  if (Math.abs(x)+Math.abs(y)+Math.abs(z) >= 2) POS.push([x,y,z]);
const POSI = new Map(POS.map((p,i)=>[vk(p),i]));
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const DIRI = new Map(DIRS.map((d,i)=>[vk(d),i]));
const code = (p,d) => POSI.get(vk(p))*6 + DIRI.get(vk(d));
const decode = c => [POS[Math.floor(c/6)], DIRS[c%6]];

// moves: face + quarter-turn count (1, 2, 3 = prime)
const FACES = ['R','U','F','D','L'];
const MOVES = [];
for (const f of FACES) for (const n of [1,2,3])
  MOVES.push({ f, n, name: f + (n===2 ? '2' : n===3 ? "'" : '') });
const TABLE = MOVES.map(m => {
  const t = new Uint8Array(120);
  for (let c=0;c<120;c++){
    let [p,d] = decode(c);
    if (LAYER[m.f](p)) for (let k=0;k<m.n;k++){ p = ROT[m.f](p); d = ROT[m.f](d); }
    t[c] = code(p,d);
  }
  return t;
});

// tracked pieces: every piece not in the U layer. Reference sticker = the
// piece's D sticker if it has one, else its F/B sticker.
const TRACK = POS.filter(p => p[1] !== 1);
const refDir = p => p[1]===-1 ? [0,-1,0] : [0,0,p[2]];
const SOLVED = TRACK.map(p => code(p, refDir(p)));
const iCorner = TRACK.findIndex(p => vk(p)==='1,-1,1');   // white/green/red corner
const iEdge   = TRACK.findIndex(p => vk(p)==='1,0,1');    // green/red edge (ref = green, +z)
const key = s => String.fromCharCode(...s);
const apply = (s, mi) => s.map(c => TABLE[mi][c]);

/* ---- pruning table: distance from solved, up to depth PD ---- */
const PD = 6;
const dist = new Map([[key(SOLVED), 0]]);
let frontier = [SOLVED];
for (let d=1; d<=PD; d++){
  const next = [];
  for (const s of frontier) for (let mi=0; mi<MOVES.length; mi++){
    const t = apply(s, mi), k = key(t);
    if (!dist.has(k)){ dist.set(k, d); next.push(t); }
  }
  frontier = next;
}
const h = s => dist.get(key(s)) ?? PD + 1;

/* ---- all case states (pair anywhere in U or the slot), grouped by AUF ---- */
const U_IDX = MOVES.findIndex(m => m.name === 'U');
const cornerSpots = POS.filter(p => p[1]===1 && Math.abs(p[0])+Math.abs(p[2])===2).concat([[1,-1,1]]);
const edgeSpots   = POS.filter(p => p[1]===1 && Math.abs(p[0])+Math.abs(p[2])===1).concat([[1,0,1]]);
const outer = p => DIRS.filter(d => d.some((v,i)=>v!==0 && v===p[i]));
const states = [];
for (const cp of cornerSpots) for (const cd of outer(cp))
  for (const ep of edgeSpots) for (const ed of outer(ep)){
    const s = SOLVED.slice();
    s[iCorner] = code(cp, cd);
    s[iEdge]   = code(ep, ed);
    if (key(s) !== key(SOLVED)) states.push(s);
  }
const orbits = new Map();
for (const s of states){
  let r = s, best = null;
  for (let i=0;i<4;i++){ const k = key(r); if (best===null || k<best) best = k; r = apply(r, U_IDX); }
  if (!orbits.has(best)) orbits.set(best, []);
  orbits.get(best).push(s);
}
if (orbits.size !== 41) throw new Error(`expected 41 cases, got ${orbits.size}`);

/* ---- IDA*: all solutions up to optimal+SLACK, no leading U ---- */
const SLACK = 2, MAXLEN = 13, CAP = 4000;
function solveAll(start){
  const sols = [];
  const path = [];
  function dfs(s, g, bound, lastFace){
    const hv = h(s);
    if (g + hv > bound) return;
    if (hv === 0){ sols.push(path.map(i=>MOVES[i].name)); return; }
    for (let mi=0; mi<MOVES.length && sols.length<CAP; mi++){
      const m = MOVES[mi];
      if (m.f === lastFace) continue;
      if (g === 0 && m.f === 'U') continue;                         // no AUF prefix
      if ((m.f==='L' && lastFace==='R') || (m.f==='D' && lastFace==='U')) continue; // canonical order of commuting faces
      path.push(mi); dfs(apply(s, mi), g+1, bound, m.f); path.pop();
    }
  }
  let opt = null;
  for (let bound=h(start); bound<=MAXLEN; bound++){
    dfs(start, 0, bound, null);
    if (sols.length && opt===null){ opt = bound; }
    if (opt!==null && bound >= opt + SLACK) break;
    if (opt===null) sols.length = 0;
  }
  return { opt, sols };
}

/* ---- comfort score (lower is better) ---- */
const COST = { R:1, U:1, F:1.7, D:1.8, L:2.4 };
function score(alg){
  let s = 0, prev = null, regrips = 0;
  for (const t of alg){
    const f = t[0];
    s += COST[f] + (t.endsWith('2') ? 0.25 : 0);
    if (prev && prev!=='U' && f!=='U' && prev!==f) regrips++;   // e.g. R then F with no U between
    prev = f;
  }
  return s + regrips*0.4;
}

const out = [];
let n = 0;
for (const [, members] of orbits){
  // dedupe the U-rotations of this case
  const reps = []; const seen = new Set();
  for (const s of members){ if (!seen.has(key(s))){ seen.add(key(s)); reps.push(s); } }
  let best = null;
  for (const s of reps){
    const { sols } = solveAll(s);
    for (const a of sols){
      const sc = score(a);
      if (!best || sc < best.sc || (sc===best.sc && a.join(' ') < best.alg.join(' ')))
        best = { sc, alg: a };
    }
  }
  if (!best) throw new Error('unsolved case');
  out.push(best.alg.join(' '));
  process.stderr.write(`${++n}/41  ${best.alg.join(' ')}\n`);
}
out.sort((a,b) => a.split(' ').length - b.split(' ').length || (a<b?-1:1));
console.log('const CASE_ALGS = [\n' + out.map(a => `  "${a}",`).join('\n') + '\n];');
