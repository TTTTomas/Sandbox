/* Pyraminx puzzle plug-in: model, WCA move engine, and the last-layer cases.
   Registers itself as window.PUZZLES.pyraminx (see the plug-in API in app.js).

   Notation (WCA Regulation 12e): held with the bottom face horizontal and the
   front face toward you. U, L, R, B turn the upper / left / right / back two
   layers 120 degrees clockwise (looking at that vertex); u, l, r, b turn only
   the tip. Held yellow bottom, green front (the WCA scramble orientation).

   Geometry: the four vertices are alternate corners of a cube, so every turn is
   an exact rotation. U = (1,1,1), L = (1,-1,-1), R = (-1,1,-1), B = (-1,-1,1).
   Pieces: 4 tips (at the vertices), 4 centres (the three-coloured "axial" pieces
   under the tips, at half the vertex), 6 edges (at the edge midpoints).
   Faces are named by where they are: D (bottom), F (front), BL, BR (back left,
   back right); the face opposite vertex v has outward normal -v.

   State format matches the other puzzles: { "x,y,z": { face: colour } }. */
(function () {
  "use strict";

  const COLORS = { Y:'#ffd500', G:'#00a651', R:'#d0021b', B:'#0051ba' };
  const VERT = { U:[1,1,1], L:[1,-1,-1], R:[-1,1,-1], B:[-1,-1,1] };
  const FACE = { D:[-1,-1,-1], F:[1,1,-1], BL:[1,-1,1], BR:[-1,1,1] };   // normal = -(opposite vertex)
  const SOLVED_COLOR = { D:'Y', F:'G', BL:'R', BR:'B' };
  const vkey = v => v.map(x => x + 0).join(',');
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const faceOf = n => Object.keys(FACE).find(f => vkey(FACE[f]) === vkey(n));

  function rotMatrix(axis, deg){
    const n = Math.hypot(...axis), [x,y,z] = axis.map(a => a/n);
    const t = deg*Math.PI/180, c = Math.cos(t), s = Math.sin(t), C = 1-c;
    return [[c+x*x*C, x*y*C-z*s, x*z*C+y*s],
            [y*x*C+z*s, c+y*y*C, y*z*C-x*s],
            [z*x*C-y*s, z*y*C+x*s, c+z*z*C]].map(r => r.map(v => Math.round(v) + 0));
  }
  const mul = (M, v) => M.map(r => r[0]*v[0] + r[1]*v[1] + r[2]*v[2]);

  const VERTS = Object.values(VERT);
  const TIPS = VERTS.map(v => v.slice());
  const CENTRES = VERTS.map(v => v.map(x => x / 2));
  const EDGES = [];
  for (let i = 0; i < 4; i++) for (let j = i+1; j < 4; j++)
    EDGES.push(VERTS[i].map((x, k) => (x + VERTS[j][k]) / 2));
  const HOMES = TIPS.concat(CENTRES, EDGES);
  // a piece shows on the face opposite vertex w exactly when w·p < 0
  const outerDirs = p => Object.keys(FACE).filter(f => dot(FACE[f].map(x => -x), p) < 0);
  const kind = p => TIPS.some(t => vkey(t) === vkey(p)) ? 'tip' : CENTRES.some(c => vkey(c) === vkey(p)) ? 'centre' : 'edge';

  /* Tokens: { axis, deg, minDot } — a turn rotates every piece with axis·p > minDot.
     Clockwise looking at a vertex = -120 degrees about the axis through it.
     Layer turns: minDot 0 (tip, centre, 3 edges); tip turns: minDot 2 (tip only).
     y: the whole puzzle about the U vertex (clockwise from above), used to treat
     a case seen from another side as the same case. */
  const TOKENS = {};
  for (const v in VERT){
    TOKENS[v]               = { axis:VERT[v], deg:-120, minDot:0 };
    TOKENS[v + "'"]         = { axis:VERT[v], deg: 120, minDot:0 };
    TOKENS[v.toLowerCase()] = { axis:VERT[v], deg:-120, minDot:2 };
    TOKENS[v.toLowerCase() + "'"] = { axis:VERT[v], deg:120, minDot:2 };
  }
  // the rest of the puzzle below a vertex's layer (for turning by drag; not WCA moves)
  for (const v in VERT){
    TOKENS['[' + v + ']'] = { axis:VERT[v].map(x => -x), deg:120, minDot:0 };
    TOKENS['[' + v + "]'"] = { axis:VERT[v].map(x => -x), deg:-120, minDot:0 };
  }
  TOKENS.y = { axis:VERT.U, deg:-120, whole:true };
  TOKENS["y'"] = { axis:VERT.U, deg:120, whole:true };
  const ROT = {};
  for (const t in TOKENS) ROT[t] = rotMatrix(TOKENS[t].axis, TOKENS[t].deg);
  const turnSpec = tok => { const t = TOKENS[tok]; if (!t) throw new Error('Pyraminx: unknown move ' + tok); return t; };
  const turns = (tok, p) => { const t = turnSpec(tok); return t.whole || dot(t.axis, p) > t.minDot; };

  /* Turning by drag (app.js): the turns a piece takes part in, one per vertex.
     tok(q): q steps of +120° (right-handed) about the vertex: { tok, regrip }.
     A tip turns alone (u, l, r, b); a centre or edge turns with its vertex's
     layer (U, L, R, B). Below a vertex's layer is the rest of the puzzle; that
     part turned by hand is named as the layer turned the other way plus a turn
     of the whole puzzle (regrip), as WCA notation only turns the layers. */
  const stepName = (letter, q) => { const m = (((-q) % 3) + 3) % 3; return m ? letter + (m === 2 ? "'" : '') : null; };
  function dragTurns(pos){
    return Object.keys(VERT).map(v => {
      const axis = VERT[v], d = dot(axis, pos);
      if (d > 2) return { axis, step: 2 * Math.PI / 3, part: v.toLowerCase(),
                          tok: q => { const t = stepName(v.toLowerCase(), q); return t && { tok: t, regrip: false }; } };
      if (d > 0) return { axis, step: 2 * Math.PI / 3, part: v,
                          tok: q => { const t = stepName(v, q); return t && { tok: t, regrip: false }; } };
      return { axis, step: 2 * Math.PI / 3, part: '[' + v + ']',
               tok: q => { const t = stepName(v, -q); return t && { tok: t, regrip: true }; } };
    });
  }
  // two turns of the same layer (or tip) as one; null if different
  function mergeTurns(a, b){
    if (a[0] !== b[0] || a[0] === '[') return null;
    const n = ((a.endsWith("'") ? 2 : 1) + (b.endsWith("'") ? 2 : 1)) % 3;
    return n ? [a[0] + (n === 2 ? "'" : '')] : [];
  }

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
    turnSpec(tok);
    const M = ROT[tok], ns = {};
    for (const k in state){
      const p = k.split(',').map(Number);
      if (!turns(tok, p)){ ns[k] = state[k]; continue; }
      const nf = {};
      for (const d in state[k]) nf[faceOf(mul(M, FACE[d]))] = state[k][d];
      ns[vkey(mul(M, p))] = nf;
    }
    return ns;
  }
  const parseAlg = s => s.trim().split(/\s+/).filter(Boolean);
  const invertTok = t => t.endsWith("'") ? t.slice(0, -1) : t + "'";
  const invertAlg = toks => toks.slice().reverse().map(invertTok);

  const SOLVED = solvedState();
  const sameFaces = (a, b) => Object.keys(a).every(d => a[d] === b[d]);
  const isSolved = s => Object.keys(SOLVED).every(k => sameFaces(s[k], SOLVED[k]));

  // turning the whole puzzle about U, with colours renamed back: the same case seen from another side
  const COLOR_AFTER_Y = {};
  for (const f in FACE) COLOR_AFTER_Y[SOLVED_COLOR[f]] = SOLVED_COLOR[faceOf(mul(ROT.y, FACE[f]))];
  const turnWholeU = s => {
    const t = applyToken(s, 'y'), o = {};
    for (const k in t){ o[k] = {}; for (const d in t[k]) o[k][d] = COLOR_AFTER_Y[t[k][d]]; }
    return o;
  };
  const serial = s => HOMES.map(p => { const f = s[vkey(p)]; return Object.keys(f).sort().map(d => f[d]).join(''); }).join('|');
  function caseSig(s){
    let best = null, t = s;
    for (let i = 0; i < 3; i++){ const g = serial(t); if (best === null || g < best) best = g; t = turnWholeU(t); }
    return best;
  }

  /* ---- last layer: the 3 edges around the top vertex ---- */
  const TOP_EDGES = EDGES.filter(e => dot(VERT.U, e) > 0).map(vkey);
  const isFirstLayerSolved = s => Object.keys(SOLVED).every(k => TOP_EDGES.includes(k) || sameFaces(s[k], SOLVED[k]));
  // side faces in the order a U turn moves them (F -> next(F) -> ...)
  const nextFace = f => faceOf(mul(ROT.U, FACE[f]));
  // an edge's reference face: of its two side faces, the one whose next is the other
  const refFace = faces => faces.find(f => faces.includes(nextFace(f)));
  const homeOf = colours => TOP_EDGES.find(k => Object.values(SOLVED[k]).sort().join() === colours.slice().sort().join());
  function describe(s){
    let inPlace = 0, flipped = 0, clockwise = false;
    for (const k of TOP_EDGES){
      const faces = Object.keys(s[k]), home = homeOf(Object.values(s[k]));
      if (home === k) inPlace++;
      else clockwise = vkey(mul(ROT.U, k.split(',').map(Number))) === home;
      // oriented: the piece's reference colour sits on this slot's reference face
      const homeFaces = Object.keys(SOLVED[home]);
      if (s[k][refFace(faces)] !== SOLVED[home][refFace(homeFaces)]) flipped++;
    }
    const flips = flipped === 0 ? 'none flipped' : `${flipped} flipped`;
    if (inPlace === 3) return { group: 'Edges in place · flipped', desc: `All three top edges in place, ${flips}.` };
    const dir = clockwise ? 'clockwise' : 'anticlockwise';
    return { group: `Edges cycle ${dir}`, desc: `The three top edges need to cycle ${dir} (seen from above), ${flips}.` };
  }

  // One optimal algorithm per case, from tools/gen-pyraminx-cases.js. Verified
  // below: the case is built as the inverse of its algorithm, so it always solves it.
  const CASE_ALGS = [
    "L R U R' U' L'",
    "L U R U' R' L'",
    "R U R' U R U R'",
    "R U' R' U' R U' R'",
    "L R' L' R U' R U R'",
  ];

  const GROUP_ORDER = ['Edges cycle clockwise', 'Edges cycle anticlockwise', 'Edges in place · flipped'];
  const CASES = [];
  (function build(){
    const seen = new Map();
    CASE_ALGS.forEach(alg => {
      const toks = parseAlg(alg);
      let st = solvedState();
      invertAlg(toks).forEach(t => st = applyToken(st, t));
      if (!isFirstLayerSolved(st) || isSolved(st)) { console.error('Pyraminx: not a last-layer case:', alg); return; }
      const sig = caseSig(st);
      if (seen.has(sig)) { console.error('Pyraminx: duplicate case:', alg, '=', seen.get(sig)); return; }
      seen.set(sig, alg);
      CASES.push({ alg, toks, sig, ...describe(st) });
    });
    CASES.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.toks.length - b.toks.length);
    CASES.forEach((c, i) => c.num = i + 1);
  })();

  // display frame: U vertex up, front face toward the viewer (rows: screen x, y, z)
  const BASIS = [[-1,1,0].map(x => x/Math.SQRT2), [1,1,1].map(x => x/Math.sqrt(3)), [1,1,-2].map(x => x/Math.sqrt(6))];

  window.PUZZLES = window.PUZZLES || {};
  window.PUZZLES.pyraminx = {
    id: 'pyraminx', model: 'pyraminx', name: 'Pyraminx', method: 'Last layer',
    subtitle: 'last 3 edges · yellow bottom, green front',
    notation: 'WCA notation, held yellow bottom, green front. U, L, R, B turn the upper, left, right and '
            + 'back two layers 120° clockwise looking at that vertex; lowercase u, l, r, b turn just the tip.',
    views: [ { id:'front', label:'Front', x:-16, y:-40 },
             { id:'below', label:'From below', x: 50, y:-40 } ],
    steps: [{
      group: 'Step 1 · Tips, centres and first layer', intuitive: true,
      text: 'Solved by feel, no algorithm. Turn each tip to match the centre piece under it. Turn the centres '
          + 'so their colours line up with each other. Then solve the three yellow bottom edges one at a time '
          + 'without disturbing the centres. What remains is the three edges around the top.',
    }],
    COLORS, VERT, FACE, HOMES, outerDirs, kind, vkey, BASIS, sameFaces,
    turnSpec, turns, solvedState, applyToken, parseAlg, invertTok, invertAlg,
    sideTurns: true, dragTurns, mergeTurns,   // a side can be turned by dragging it
    isSolved, isFirstLayerSolved, caseSig, turnWholeU, describe, TOP_EDGES, CASES,
    // the logo: on the yellow sticker of the centre below the R (front-right) tip;
    LOGO: { at: vkey(CENTRES[2]), face:'Y' },   // centres stay in place (they only twist)
  };
})();
