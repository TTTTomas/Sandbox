/* Skewb puzzle plug-in: model, WCA move engine, and the last-layer (L2L) cases.
   Registers itself as window.PUZZLES.skewb (see the plug-in API in app.js).

   Notation (WCA Regulation 12h): R, L, U, B turn 120 degrees clockwise, looking
   at the corner, around the bottom-right-back, bottom-front-left, top-back-left
   and bottom-back-left corners. The top-front-right corner never moves.
   Held white on top, green in front (the WCA scramble orientation). The first
   layer is the white top (centre + 4 corners); it contains the fixed corner, so
   every case starts and ends in the same orientation.

   State format matches the 3x3: { "x,y,z": { "+x": colour, ... } } for the 8
   corners (3 stickers) and 6 centres (1 sticker). */
(function () {
  "use strict";

  const COLORS = { W:'#f5f5f5', Y:'#ffd500', G:'#00a651', B:'#0051ba', R:'#d0021b', O:'#ff6219' };
  const SOLVED_COLOR = { '+y':'W', '-y':'Y', '+z':'G', '-z':'B', '+x':'R', '-x':'O' };
  const DV = { '+x':[1,0,0],'-x':[-1,0,0],'+y':[0,1,0],'-y':[0,-1,0],'+z':[0,0,1],'-z':[0,0,-1] };
  const vkey = v => v.join(',');
  const dirFromVec = v => Object.keys(DV).find(d => vkey(DV[d]) === vkey(v));
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

  // rotation about an axis (Rodrigues), entries rounded: all rotations used here
  // map the cube onto itself, so the matrices are exact 0/±1
  function rotMatrix(axis, deg){
    const n = Math.hypot(...axis), [x,y,z] = axis.map(a => a/n);
    const t = deg*Math.PI/180, c = Math.cos(t), s = Math.sin(t), C = 1-c;
    return [[c+x*x*C, x*y*C-z*s, x*z*C+y*s],
            [y*x*C+z*s, c+y*y*C, y*z*C-x*s],
            [z*x*C-y*s, z*y*C+x*s, c+z*z*C]].map(r => r.map(v => Math.round(v) + 0));
  }
  const mul = (M, v) => M.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);

  const CORNERS = [];
  for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) CORNERS.push([x,y,z]);
  const CENTRES = Object.values(DV);
  const HOMES = CORNERS.concat(CENTRES);
  const outerDirs = p => Object.keys(DV).filter(d => DV[d].some((v,i) => v !== 0 && v === p[i]));
  const isCorner = p => p.every(v => v !== 0);

  // WCA move -> the corner it turns around
  const AXIS = { R:[1,-1,-1], L:[-1,-1,1], U:[-1,1,-1], B:[-1,-1,-1] };
  // pieces a WCA move turns: everything on the corner's side of the cut through the centre
  const moves = (letter, p) => dot(AXIS[letter], p) > 0;

  /* Every token is a rotation: { axis, deg, whole }. Clockwise looking at a
     corner = -120 degrees about the axis pointing out through that corner.
     - WCA: R, L, U, B and their primes.
     - Beginner guide (speedcube.com.au 4-step method, puzzle held face-on): the
       guide's arrows on the two top-front corners. R↓ turns the top-front-right
       corner so the front moves toward the right; L↓ the top-front-left corner so
       the front moves toward the left; R↑ / L↑ turn them back.
     - turn→ / turn←: the whole puzzle about the vertical axis, front face going
       right / left (a regrip, not a move). */
  const TOKENS = {};
  for (const f in AXIS){
    TOKENS[f]     = { axis:AXIS[f], deg:-120 };
    TOKENS[f+"'"] = { axis:AXIS[f], deg: 120 };
  }
  Object.assign(TOKENS, {
    'R↓': { axis:[1,1,1],  deg: 120 }, 'R↑': { axis:[1,1,1],  deg:-120 },
    'L↓': { axis:[-1,1,1], deg:-120 }, 'L↑': { axis:[-1,1,1], deg: 120 },
    'turn→': { axis:[0,1,0], deg: 90, whole:true }, 'turn←': { axis:[0,1,0], deg:-90, whole:true },
  });
  // Any of the 8 corners, for turning by drag: [UFR] is 120° clockwise looking
  // at the up-front-right corner, [UFR]' back. Used for turns no other name covers.
  const CORNER_NAME = c => (c[1] > 0 ? 'U' : 'D') + (c[2] > 0 ? 'F' : 'B') + (c[0] > 0 ? 'R' : 'L');
  for (const c of CORNERS){
    const n = '[' + CORNER_NAME(c) + ']';
    TOKENS[n] = { axis:c, deg:-120 }; TOKENS[n + "'"] = { axis:c, deg:120 };
  }
  const INVERSE = { 'R↓':'R↑', 'R↑':'R↓', 'L↓':'L↑', 'L↑':'L↓', 'turn→':'turn←', 'turn←':'turn→' };
  const ROT = {};
  for (const t in TOKENS) ROT[t] = rotMatrix(TOKENS[t].axis, TOKENS[t].deg);
  const turnSpec = tok => { const t = TOKENS[tok]; if (!t) throw new Error('Skewb: unknown move ' + tok); return t; };
  const turns = (tok, p) => { const t = turnSpec(tok); return t.whole || dot(t.axis, p) > 0; };

  // solved puzzle; colours = { dir: colour } for another way of holding it
  function solvedState(colours = SOLVED_COLOR){
    const s = {};
    for (const p of HOMES){
      const f = {};
      for (const d of outerDirs(p)) f[d] = colours[d];
      s[vkey(p)] = f;
    }
    return s;
  }
  function applyToken(state, tok){
    const M = ROT[tok];
    turnSpec(tok);
    const ns = {};
    for (const k in state){
      const p = k.split(',').map(Number);
      if (!turns(tok, p)){ ns[k] = state[k]; continue; }
      const nf = {};
      for (const d in state[k]) nf[dirFromVec(mul(M, DV[d]))] = state[k][d];
      ns[vkey(mul(M, p))] = nf;
    }
    return ns;
  }
  const parseAlg = s => s.trim().split(/\s+/).filter(Boolean);
  const invertTok = t => INVERSE[t] || (t.endsWith("'") ? t.slice(0, -1) : t + "'");

  /* Turning by drag (app.js). A piece takes part in the turns of the 4 corners
     on its side of each cut. tok(q): q steps of +120° (right-handed) about the
     corner, named as the method's own algorithms name it where they can:
     { tok, regrip }. A corner the method never turns, whose opposite part it does
     turn (the fixed corner's side in WCA notation), is named as that opposite
     part turned back plus a turn of the whole puzzle (regrip). */
  const sameTurn = (t, c, deg) => { const s = TOKENS[t]; return s && !s.whole && vkey(s.axis) === vkey(c) && (s.deg - deg) % 360 === 0; };
  const prefCache = new WeakMap();
  const preferred = P => { if (!prefCache.has(P.CASES)) prefCache.set(P.CASES, [...new Set(P.CASES.flatMap(c => c.toks))]); return prefCache.get(P.CASES); };
  const nameTurn = (P, c, deg) => preferred(P).find(t => sameTurn(t, c, deg))
                               || Object.keys(TOKENS).find(t => t[0] === '[' && sameTurn(t, c, deg));
  function dragTurns(pos){
    const pref = preferred(this);
    return CORNERS.filter(c => dot(c, pos) > 0).map(c => {
      const o = c.map(v => -v);
      return { axis:c, step: 2 * Math.PI / 3, part: nameTurn(this, c, 120), tok: q => {
        const m = ((q % 3) + 3) % 3;
        if (!m) return null;
        const deg = m === 1 ? 120 : -120, t = nameTurn(this, c, deg);
        if (pref.includes(t)) return { tok: t, regrip: false };
        // the opposite part turned back (the same rotation about -c), plus the whole puzzle
        const alt = nameTurn(this, o, deg);
        return pref.includes(alt) ? { tok: alt, regrip: true } : { tok: t, regrip: false };
      } };
    });
  }
  // two turns of the same corner as one; null if different corners
  function mergeTurns(a, b){
    const A = TOKENS[a], B = TOKENS[b];
    if (!A || !B || A.whole || B.whole || vkey(A.axis) !== vkey(B.axis)) return null;
    const d = (((A.deg + B.deg) % 360) + 360) % 360;
    return d ? [nameTurn(this, A.axis, d === 120 ? 120 : -120)] : [];
  }
  const invertAlg = toks => toks.slice().reverse().map(invertTok);

  const SOLVED = solvedState();
  const sameFaces = (a, b) => Object.keys(a).every(d => a[d] === b[d]);
  const isSolved = s => Object.keys(SOLVED).every(k => sameFaces(s[k], SOLVED[k]));
  // solved in any orientation: every face one colour
  const isSolvedAnyHold = s => Object.keys(DV).every(d => {
    const cols = new Set(); for (const k in s) if (s[k][d] !== undefined) cols.add(s[k][d]); return cols.size === 1; });
  // first layer = white top centre + the 4 top corners
  const FIRST_LAYER = HOMES.filter(p => p[1] === 1).map(vkey);
  const isFirstLayerSolved = s => FIRST_LAYER.every(k => sameFaces(s[k], SOLVED[k]));

  // the same case seen after turning the whole puzzle about the vertical axis
  const Y = rotMatrix([0,1,0], 90);
  const COLOR_AFTER_Y = {};
  for (const d in DV) COLOR_AFTER_Y[SOLVED_COLOR[d]] = SOLVED_COLOR[dirFromVec(mul(Y, DV[d]))];
  function turnWholeY(s){
    const o = {};
    for (const k in s){
      const nf = {};
      for (const d in s[k]) nf[dirFromVec(mul(Y, DV[d]))] = COLOR_AFTER_Y[s[k][d]];
      o[vkey(mul(Y, k.split(',').map(Number)))] = nf;
    }
    return o;
  }
  const serial = s => HOMES.map(p => { const f = s[vkey(p)]; return Object.keys(f).sort().map(d => f[d]).join(''); }).join('|');
  function caseSig(s){
    let best = null, t = s;
    for (let i=0;i<4;i++){ const g = serial(t); if (best===null || g<best) best = g; t = turnWholeY(t); }
    return best;
  }

  /* ---- describe a case: what the solver sees in the last layer ---- */
  const BOTTOM_CORNERS = CORNERS.filter(p => p[1] === -1).map(vkey);
  const LAST_CENTRES = ['0,-1,0','0,0,1','0,0,-1','1,0,0','-1,0,0'];
  function describe(s){
    const oriented = BOTTOM_CORNERS.filter(k => s[k]['-y'] === 'Y').length;
    const cornersSolved = BOTTOM_CORNERS.filter(k => sameFaces(s[k], SOLVED[k])).length;
    const centresSolved = LAST_CENTRES.filter(k => sameFaces(s[k], SOLVED[k])).length;
    // only 0, 2 or 4 bottom corners can face yellow-down (orientation parity)
    const corners = oriented === 4 ? 'All 4 corners yellow-down'
                  : oriented === 0 ? 'No corners yellow-down' : '2 corners yellow-down';
    const centreOk = s['0,-1,0']['-y'] === 'Y';
    const group = `${corners} · centre ${centreOk ? 'solved' : 'unsolved'}`;
    return { group, desc: `${cornersSolved}/4 bottom corners solved · ${centresSolved}/5 centres solved` };
  }

  // One optimal algorithm per case, from tools/gen-skewb-cases.js. Verified below:
  // the case is built as the inverse of its algorithm, so it always solves it.
  const CASE_ALGS = [
    "L' U R U'",
    "R U' L' U",
    "L R L R' L' R'",
    "L' R' L' R L R",
    "L U' R' L R U L",
    "L' B L' R' L B' R'",
    "L' B' R L' R' B R'",
    "L' U R U L U R'",
    "R B L' R L B' L",
    "R B' R L R' B L",
    "R U L R L' U' R",
    "R U' L' U' R' U' L",
    "B L R L' B' L R' L'",
    "B L U' L B' R' L' U",
    "B L' U' L U R' B' L",
    "B R U' L' U L B' L'",
    "B R' B' R U R' U' L",
    "B' R' L' R B R' L R",
    "B' R' U R' B L R U'",
    "L B' L B U R' U' L'",
    "L R B L R' L' B' R'",
    "L R B' R' L' R B R'",
    "L R L R' L' U' L' U",
    "L R L' R' L' U' L U",
    "L R U R' U' R' L' R",
    "L R U' L' R' L' R U",
    "L R' L R' L' R L' R",
    "L R' L' U R U' L R'",
    "L R' U R' L' U R' U",
    "L R' U' L U R' L R'",
    "L U B' R B L U R",
    "L U L' R' L' R L U'",
    "L U R B L B' U R",
    "L U R U R' L R U",
    "L U R U' B' L' B L'",
    "L U' L U R' U R' U'",
    "L U' L' U B' L B R'",
    "L U' R' L R U' R U'",
    "L U' R' U R' U L U'",
    "L' B L R L' B' L R'",
    "L' B L R' L' B' L R",
    "L' B R B' U R' U' R",
    "L' B' L' B U R U' L",
    "L' R B' R' L R B R'",
    "L' R L U' L U L' R'",
    "L' R L' R L R' L R'",
    "L' R U L' U R' U R'",
    "L' R U R U' R L' R'",
    "L' R U' L U R' L' R",
    "L' R' L U' L U L R'",
    "L' R' U R U' R L R'",
    "L' U B L U' L B' R'",
    "L' U R U' L' U R U'",
    "L' U R U' R U' L' U",
    "L' U R' U' B' L B L",
    "L' U' L U' R' U L U",
    "R B L R L' B' R' L'",
    "R B' R' L R B R' L'",
    "R B' R' L' R B R' L",
    "R L R' U R' U' R' L",
    "R L' B L R' L' B' L",
    "R L' R U' L' U R L'",
    "R L' U R' U' L R L'",
    "R L' U' L' U L' R L",
    "R L' U' R U' L U' L",
    "R U R' U L U' R' U'",
    "R U' B' R' U R' B L",
    "R' L R U' L' U R' L",
    "R' L' B L R L' B' L",
    "R' U L R' L' U L' U",
    "R' U L U' L U' R' U",
    "R' U' R L R L' R' U",
    "U L' U' R U' R U L'",
    "U R U L' U' R U' R'",
    "U R U' R U' L' U L'",
    "U' L U R' U R' U' L",
    "U' L' U' R U L' U L",
    "U' R U L' U L' U' R",
    "B L U' L U' L' B' U' R'",
    "B L' R U L R L B' U'",
    "B L' U' R' B' L' R U L'",
    "B L' U' R' L' R' L B' U",
    "B' R L' U' R' L' R' B U",
    "B' R U L B R L' U' R",
    "B' R' U R' U R B U L",
    "L B L' U' L U R B' R",
    "L B R U' L' U L B' L",
    "L B' L B L U R U' L'",
    "L B' L U R U' R' B R",
    "L R L R U R' U' R' L",
    "L R L U' L U R L' R'",
    "L R L' U' L U R L' R",
    "L R' L U R U' R' L R",
    "L R' L' R' U R' U' L' R",
    "L R' U L' U' B' U' B R'",
    "L R' U' L' U L' R' L' R",
    "L U R L R L' R' U' R",
    "L U R U' R U' L' U L",
    "L U' B L' B' U' L R' L'",
    "L U' B U' L' U' R B' U'",
    "L U' L' R' L R L U R",
    "L U' R U B U B' L R'",
    "L U' R' L B R U L B'",
    "L' B L' U' L U R' B' L'",
    "L' B U' B' U' R' U L' R",
    "L' B' L B L U R U' L",
    "L' R B' U B U L U' R",
    "L' R' L U R U' R L R",
    "L' R' U L' U R' U L' R'",
    "L' U L R' U L R' L U",
    "L' U' L U R' U R' U' L'",
    "R U' R' L U' R' L R' U'",
    "R' B R' U' L' U L B' L'",
    "R' L R' U' L' U L R' L'",
    "R' L' R U R' U' L' R L'",
    "R' U B' U R U L' B U",
    "R' U L R' B' L' U' R' B",
    "R' U R L R' L' R' U' L'",
    "R' U' L' R' L' R L U L'",
    "U R L' R U L' R U R'",
    "U' L' R L' U' R L' U' L",
    "L R L U L R' L' R' U' R'",
    "L R U R L R' L' R' U' R'",
    "L R' L U' R' L R U L' R'",
    "L R' L' R' L' R L R L R'",
    "L R' U R' L R' L' R U' R",
    "L R' U R' U' R' L U' L U",
    "L U' L U L R' U R' U' R'",
    "L U' R U' L U' L' R L R'",
    "L' B R L' R L R' B' L R'",
    "L' R L R L R' L' R' L' R",
    "L' R U R U' R L' U' L' U",
    "L' R' U L R L' U' R L' R",
    "R L' U' L' U L' R U R U'",
    "R U R U' R L' U' L' U L'",
    "R' L U' L U L R' U R' U'",
  ];

  const GROUP_ORDER = ['All 4 corners yellow-down', '2 corners yellow-down', 'No corners yellow-down']
    .flatMap(g => [g + ' · centre solved', g + ' · centre unsolved']);
  const CASES = [];
  (function build(){
    const seen = new Map();
    CASE_ALGS.forEach(alg => {
      const toks = parseAlg(alg);
      let st = solvedState();
      invertAlg(toks).forEach(t => st = applyToken(st, t));
      if (!isFirstLayerSolved(st) || isSolved(st)) { console.error('Skewb: not a last-layer case:', alg); return; }
      const sig = caseSig(st);
      if (seen.has(sig)) { console.error('Skewb: duplicate case:', alg, '=', seen.get(sig)); return; }
      seen.set(sig, alg);
      CASES.push({ alg, toks, sig, ...describe(st) });
    });
    CASES.sort((a,b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group)
                     || a.toks.length - b.toks.length);
    CASES.forEach((c,i) => c.num = i+1);
  })();

  window.PUZZLES = window.PUZZLES || {};
  window.PUZZLES.skewb = {
    id: 'skewb', name: 'Skewb', level: 'Advanced', method: 'L2L', subtitle: 'last two layers · white first layer on top',
    notation: 'WCA notation, held white top, green front. Each turn is 120° clockwise looking at its corner: '
            + 'R bottom-right-back, L bottom-front-left, U top-back-left, B bottom-back-left.',
    views: [ { id:'last',  label:'Last layer',  x: 30, y:-45 },
             { id:'first', label:'First layer', x:-30, y:-45 } ],
    model: 'skewb',
    COLORS, HOMES, outerDirs, isCorner, AXIS, moves, turns, turnSpec, vkey, sameFaces,
    solvedState, applyToken, parseAlg, invertTok, invertAlg,
    sideTurns: true, dragTurns, mergeTurns,   // a side can be turned by dragging it (Learn mode, for now)
    wholeTurn: tok => { const t = TOKENS[tok]; return t && t.whole ? { axis: t.axis, deg: t.deg } : null; },   // turn→ / turn←
    isSolved, isSolvedAnyHold, isFirstLayerSolved, caseSig, turnWholeY, CASES,
    LOGO: { colours:'W', face:'W' },   // the logo: on the white centre
  };
})();
