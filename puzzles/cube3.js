/* 3x3 puzzle plug-in: cube model, move engine, and the 41 F2L cases.
   Registers itself as window.PUZZLES.cube3 (see the plug-in API in app.js). */
(function () {
  "use strict";

  /* ---------- Colours ---------- */
  const COLORS = {
    W:'#f5f5f5', Y:'#ffd500', G:'#00a651', B:'#0051ba',
    R:'#d0021b', O:'#ff6219',
  };

  /* ---------- Geometry / move engine ----------
     Model space: +x right, +y up, +z front (right-handed).
     A move (R,L,U,D,F,B) is a clockwise quarter turn seen from outside. */
  const DV = { '+x':[1,0,0],'-x':[-1,0,0],'+y':[0,1,0],'-y':[0,-1,0],'+z':[0,0,1],'-z':[0,0,-1] };
  const vkey = v => v.join(',');
  const dirFromVec = v => {
    for (const d in DV){ const u=DV[d]; if(u[0]===v[0]&&u[1]===v[1]&&u[2]===v[2]) return d; }
  };
  const ROT = {
    R: v => [ v[0],  v[2], -v[1] ],
    L: v => [ v[0], -v[2],  v[1] ],
    U: v => [-v[2],  v[1],  v[0] ],
    D: v => [ v[2],  v[1], -v[0] ],
    F: v => [ v[1], -v[0],  v[2] ],
    B: v => [-v[1],  v[0],  v[2] ],
  };
  // whole-cube rotations: x turns like R, y like U, z like F;
  // middle layers: M turns like L, E like D, S like F
  ROT.x = ROT.R; ROT.y = ROT.U; ROT.z = ROT.F;
  ROT.M = ROT.L; ROT.E = ROT.D; ROT.S = ROT.F;
  const LAYER = {
    R: p=>p[0]===1, L: p=>p[0]===-1,
    U: p=>p[1]===1, D: p=>p[1]===-1,
    F: p=>p[2]===1, B: p=>p[2]===-1,
    x: () => true, y: () => true, z: () => true,
    M: p=>p[0]===0, E: p=>p[1]===0, S: p=>p[2]===0,
  };

  const HOMES = [];
  for (let x=-1;x<=1;x++) for (let y=-1;y<=1;y++) for (let z=-1;z<=1;z++)
    if (!(x===0&&y===0&&z===0)) HOMES.push([x,y,z]);

  const outerDirs = p => {
    const d=[];
    if(p[0]===1)d.push('+x'); if(p[0]===-1)d.push('-x');
    if(p[1]===1)d.push('+y'); if(p[1]===-1)d.push('-y');
    if(p[2]===1)d.push('+z'); if(p[2]===-1)d.push('-z');
    return d;
  };

  // state = { posKey : { dir : colorLetter } }
  function solvedState(){
    const s = {};
    for (const p of HOMES){
      const f = {};
      if(p[0]===1)f['+x']='R'; if(p[0]===-1)f['-x']='O';
      if(p[1]===1)f['+y']='Y'; if(p[1]===-1)f['-y']='W';
      if(p[2]===1)f['+z']='G'; if(p[2]===-1)f['-z']='B';
      s[vkey(p)] = f;
    }
    return s;
  }
  function applyOnce(state, letter){
    const rot = ROT[letter], inLayer = LAYER[letter], ns = {};
    for (const k in state){
      const p = k.split(',').map(Number);
      if (inLayer(p)){
        const np = rot(p), nf = {}, f = state[k];
        for (const d in f) nf[ dirFromVec(rot(DV[d])) ] = f[d];
        ns[vkey(np)] = nf;
      } else ns[k] = state[k];
    }
    return ns;
  }
  function applyToken(state, tok){
    const letter = tok[0], mod = tok.slice(1);
    const n = mod==="'" ? 3 : mod==="2" ? 2 : 1;
    for (let i=0;i<n;i++) state = applyOnce(state, letter);
    return state;
  }
  const parseAlg = s => s.trim().split(/\s+/).filter(Boolean);
  const invertTok = t => t.endsWith("'") ? t[0] : t.endsWith("2") ? t : t+"'";
  const invertAlg = toks => toks.slice().reverse().map(invertTok);

  /* ---------- Turning a side by dragging it (app.js) ----------
     The turns a piece takes part in, one per axis. tok(q) names q quarter
     turns (+90° each, right-handed) about that axis: { tok, regrip }. R, U, F
     turn -90° about their axis; L, D, B +90°. The algorithms never turn a
     middle layer and keep the centres in place, so a middle layer turned by
     hand is named as the two outer layers turned the other way, plus a turn of
     the whole cube (regrip): the centres come back home. */
  const LETTERS = [['L','R'], ['D','U'], ['B','F']], SLICE = ['M', 'E', 'S'], NEG = { R:1, U:1, F:1 }, QN = ['', '', '2', "'"];
  const turnName = (letter, q) => { const n = (((letter in NEG ? -q : q) % 4) + 4) % 4; return n ? letter + QN[n] : null; };
  const dragTurns = pos => [0, 1, 2].map(i => {
    const axis = [0, 0, 0]; axis[i] = 1;
    if (pos[i]){
      const letter = LETTERS[i][pos[i] > 0 ? 1 : 0];
      return { axis, step: Math.PI / 2, part: letter, tok: q => { const t = turnName(letter, q); return t && { tok: t, regrip: false }; } };
    }
    return { axis, step: Math.PI / 2, part: SLICE[i], tok: q => {
      const a = turnName(LETTERS[i][1], -q), b = turnName(LETTERS[i][0], -q);
      return a && { tok: [a, b], regrip: true };
    } };
  });
  const qTurns = t => t.endsWith('2') ? 2 : t.endsWith("'") ? 3 : 1;
  // two turns of the same side as one (R R' -> nothing, R R -> R2); null if different sides
  const mergeTurns = (a, b) => {
    if (a[0] !== b[0]) return null;
    const n = (qTurns(a) + qTurns(b)) % 4;
    return n ? [a[0] + QN[n]] : [];
  };
  // x, y, z: the whole cube (like R, U, F)
  const wholeTurn = tok => 'xyz'.includes(tok[0]) ? { axis: [0,1,2].map(i => +(i === 'xyz'.indexOf(tok[0]))),
                                                       deg: -90 * (tok.endsWith('2') ? 2 : tok.endsWith("'") ? -1 : 1) } : null;

  /* ---------- Tracked (coloured) pieces ----------
     White cross (edges + centre), the target corner (W/G/R) and edge (G/R),
     plus every face centre except yellow (a stable colour reference). */
  const TRACKED = new Set(['W','GW','RW','BW','OW','GRW','GR','G','R','B','O']);
  const colorKey = faces => Object.values(faces).slice().sort().join('');
  const isTracked = faces => TRACKED.has(colorKey(faces));

  /* ---------- Case generation & validation ---------- */
  const SOLVED = solvedState();
  const FR_CORNER = '1,-1,1', FR_EDGE = '1,0,1';
  const eqFaces = (a,b) => {
    const ka=Object.keys(a); if(ka.length!==Object.keys(b).length) return false;
    for(const k of ka) if(a[k]!==b[k]) return false; return true;
  };
  function isCleanF2L(state){
    let pairSolved = true;
    for (const k in state){
      const p = k.split(',').map(Number);
      if (p[1]===1) continue;                       // U layer: anything allowed
      if (k===FR_CORNER || k===FR_EDGE){            // the slot itself
        if(!eqFaces(state[k], SOLVED[k])) pairSolved = false;
        continue;
      }
      if (!eqFaces(state[k], SOLVED[k])) return false;  // some other piece disturbed
    }
    return !pairSolved;                              // reject the already-solved case
  }

  const WHERE = { '1,1,1':'front-right', '-1,1,1':'front-left', '1,1,-1':'back-right',
                  '-1,1,-1':'back-left', '0,1,1':'front', '1,1,0':'right', '0,1,-1':'back',
                  '-1,1,0':'left' };
  const FACING = { '+y':'up', '-y':'down', '+z':'front', '-z':'back', '+x':'right', '-x':'left' };

  // Signature of where the pair is (position + sticker directions).
  function pairSig(state){
    let s = '';
    for (const k in state){
      const ck = colorKey(state[k]);
      if (ck==='GRW' || ck==='GR') s += ck + '@' + k + JSON.stringify(state[k]) + ';';
    }
    return s;
  }
  // Same case up to a U turn (AUF) => same canonical signature.
  function caseSig(state){
    let best = null, s = state;
    for (let i=0;i<4;i++){ const g = pairSig(s); if (best===null || g<best) best = g; s = applyOnce(s,'U'); }
    return best;
  }

  function describe(state){
    let cK, eK;
    for (const k in state){
      const ck = colorKey(state[k]);
      if (ck==='GRW') cK = k; else if (ck==='GR') eK = k;
    }
    const cf = state[cK], ef = state[eK];
    let whiteDir; for (const d in cf) if (cf[d]==='W') whiteDir = d;
    let greenDir; for (const d in ef) if (ef[d]==='G') greenDir = d;
    const cornerInU = cK.split(',')[1]==='1';
    const edgeInU   = eK.split(',')[1]==='1';

    let group;
    if (cornerInU && edgeInU) group = whiteDir==='+y' ? 'Pair in top · white up' : 'Pair in top · white to the side';
    else if (cornerInU) group = 'Corner in top · edge in slot';
    else if (edgeInU)   group = 'Corner in slot · edge in top';
    else                group = 'Both pieces in slot';

    const corner = cornerInU
      ? `Corner top ${WHERE[cK]}, white ${FACING[whiteDir]}`
      : (whiteDir==='-y' ? 'Corner in slot, oriented' : `Corner in slot, white ${FACING[whiteDir]}`);
    let edge;
    if (edgeInU){
      const upColor = ef['+y']==='G' ? 'green' : 'red';
      edge = `edge top ${WHERE[eK]}, ${upColor} on top`;
    } else edge = greenDir==='+z' ? 'edge in slot, oriented' : 'edge in slot, flipped';
    return { group, desc: `${corner} · ${edge}` };
  }

  // One algorithm per F2L case (front-right slot), from tools/gen-f2l-cases.js.
  // Each is verified below: the scramble is the inverse of the algorithm, so the
  // algorithm always solves the case it is shown with.
  const CASE_ALGS = [
    "F' U F",
    "F' U' F",
    "R U R'",
    "R U' R'",
    "F' U F R U2 R'",
    "F' U2 F2 R' F' R",
    "R U R' F' U' F",
    "R U' R' F' U' F",
    "R U2 R' F' U2 F",
    "F' U F U R U R'",
    "F' U F U R U' R'",
    "F' U F U' F' U' F",
    "F' U F U2 R U R'",
    "F' U' F U F' U2 F",
    "F' U2 F U F' U' F",
    "F' U2 F U F' U2 F",
    "F2 U2 F U F' U F2",
    "R U R' U F' U' F",
    "R U R' U R U R'",
    "R U R' U R U' R'",
    "R U R' U' F' U' F",
    "R U R' U' R U R'",
    "R U R' U' R U2 R'",
    "R U R' U2 R U R'",
    "R U' R' U F' U' F",
    "R U' R' U R U R'",
    "R U' R' U R U' R'",
    "R U' R' U' R U2 R'",
    "R U' R' U2 F' U' F",
    "R U2 R' U F' U' F",
    "R U2 R' U R U' R'",
    "R U2 R' U' R U R'",
    "R U2 R' U' R U2 R'",
    "R' U2 R2 U R2 U R",
    "R2 U R2 U R2 U2 R2",
    "R2 U2 R' U' R U' R2",
    "R F U R U' R' F' U' R'",
    "R U F R U R' U' F' R'",
    "R U' R U2 F R2 F' U2 R2",
    "R U2 R U R' U R U2 R2",
    "R2 U2 R' U' R U' R' U2 R'",
  ];

  const GROUP_ORDER = ['Pair in top · white to the side', 'Pair in top · white up',
    'Corner in top · edge in slot', 'Corner in slot · edge in top', 'Both pieces in slot'];
  const CASES = [];
  (function build(){
    const seen = new Map();
    CASE_ALGS.forEach(alg => {
      const toks = parseAlg(alg);
      let st = solvedState();
      invertAlg(toks).forEach(t => st = applyToken(st, t));   // scramble = inverse(alg)
      if (!isCleanF2L(st)) { console.error('F2L: not a clean case:', alg); return; }
      const sig = caseSig(st);
      if (seen.has(sig)) { console.error('F2L: duplicate case:', alg, '=', seen.get(sig)); return; }
      seen.set(sig, alg);
      CASES.push({ alg, toks, sig, ...describe(st) });
    });
    CASES.sort((a,b)=> GROUP_ORDER.indexOf(a.group)-GROUP_ORDER.indexOf(b.group)
                    || a.toks.length-b.toks.length);
    CASES.forEach((c,i)=>c.num=i+1);
  })();

  window.PUZZLES = window.PUZZLES || {};
  window.PUZZLES.cube3 = {
    id: 'cube3', name: '3x3', method: 'F2L', subtitle: 'front-right slot · white cross',
    views: [ { id:'topfront', label:'Top / F-R', x:-30, y:-38 },
             { id:'cross',    label:'Cross',     x: 34, y:-38 } ],
    COLORS, HOMES, outerDirs, LAYER, vkey,
    solvedState, applyToken, parseAlg, invertTok, invertAlg,
    isTracked, isCleanF2L, caseSig, CASES,
    sideTurns: true, dragTurns, mergeTurns, wholeTurn,   // a side can be turned by dragging it
    // the logo: on the white centre (a piece is named by its colours)
    LOGO: { colours:'W', face:'W' },
  };
})();
