/* 2x2 Ortega plug-in (advanced). Registers window.PUZZLES.cube2Ortega.

   Uses the 2x2 beginner plug-in (puzzles/cube2.js) for the engine and the
   7 orientation algorithms. Held white bottom, green front.

   Step 1 (white face, side colours may be mixed) is intuitive. Step 2 orients
   the yellow layer (OLL, the same 7 cases as the beginner method). Step 3
   (PBL) permutes both layers at once: 8 cases. For a case with only the
   bottom layer to fix, flip the cube (x2) and use the top-layer algorithm.
   Each case is built as the inverse of its algorithm; the load-time checks
   (and test/cube2-ortega.test.js) confirm each one is what it says. */
(function () {
  "use strict";
  const B = window.PUZZLES.cube2;
  const run = (s, toks) => toks.reduce((a, t) => B.applyToken(a, t), s);
  const PIECE = f => Object.values(f).sort().join('');
  const SOLVED = B.solvedState();

  // A layer's permutation, up to a turn of that layer: 'solved', 'adj'
  // (two neighbouring corners swapped) or 'diag' (two opposite corners swapped).
  const RING = y => [[1,y,1],[1,y,-1],[-1,y,-1],[-1,y,1]].map(p => p.join(','));
  function layerPerm(s, y){
    const r = RING(y), home = r.map(k => PIECE(SOLVED[k])), at = r.map(k => PIECE(s[k]));
    if (at.some(p => !home.includes(p))) return 'mixed';
    let good = 0;
    for (let i = 0; i < 4; i++) if ((home.indexOf(at[(i+1)%4]) - home.indexOf(at[i]) + 4) % 4 === 1) good++;
    return good === 4 ? 'solved' : good === 1 ? 'adj' : good === 0 ? 'diag' : 'mixed';
  }
  const oriented = s => Object.keys(s).every(k => {
    const top = k.split(',')[1] === '1';
    return s[k][top ? '+y' : '-y'] === (top ? 'Y' : 'W');
  });

  const OLL = 'Step 2 · Orient the yellow layer (OLL)', PBL = 'Step 3 · Permute both layers (PBL)';
  const T_PERM = "R U R' U' R' F R2 U' R' U' R U R' F'";
  const Y_PERM = "F R U' R' U' R U R' F' R U R' U' R' F R F'";
  const ADJ_DIAG = "R U' R F2 R' U R'";
  const PBL_DEFS = [
    { title: 'Adj / Adj',   top: 'adj',    bottom: 'adj',    alg: "R2 U' B2 U2 R2 U' R2",
      desc: 'Headlights on both layers. Put both pairs of headlights on the left (turn U and D), then the algorithm.' },
    { title: 'Diag / Diag', top: 'diag',   bottom: 'diag',   alg: 'R2 F2 R2',
      desc: 'No headlights on either layer.' },
    { title: 'Adj / Diag',  top: 'adj',    bottom: 'diag',   alg: ADJ_DIAG,
      desc: 'Headlights on top only. Put them at the back.' },
    { title: 'Diag / Adj',  top: 'diag',   bottom: 'adj',    alg: `x2 ${ADJ_DIAG} x2`,
      desc: 'Headlights on the bottom only. Flip the cube (x2) so they are on top, and do the Adj / Diag algorithm.' },
    { title: 'Adj / –',     top: 'adj',    bottom: 'solved', alg: T_PERM,
      desc: 'Bottom layer solved; headlights on top. Put them on the left.' },
    { title: '– / Adj',     top: 'solved', bottom: 'adj',    alg: `x2 ${T_PERM} x2`,
      desc: 'Top layer solved; headlights on the bottom. Flip the cube (x2), then as Adj / –.' },
    { title: 'Diag / –',    top: 'diag',   bottom: 'solved', alg: Y_PERM,
      desc: 'Bottom layer solved; no headlights on top.' },
    { title: '– / Diag',    top: 'solved', bottom: 'diag',   alg: `x2 ${Y_PERM} x2`,
      desc: 'Top layer solved; no headlights on the bottom. Flip the cube (x2), then as Diag / –.' },
  ];

  const ollCases = B.CASES.filter(c => c.group.startsWith('Step 2')).map(c => ({
    group: OLL, title: c.title, alg: c.alg,
    desc: c.desc,
  }));
  const pblCases = PBL_DEFS.map(d => ({ ...d, group: PBL }));
  const CASES = [...ollCases, ...pblCases].map((d, i) => {
    const toks = B.parseAlg(d.alg);
    return { ...d, toks, num: i + 1, sig: '2x2-ortega:' + d.title, start: run(SOLVED, B.invertAlg(toks)) };
  });

  // load-time checks (the same checks run in test/cube2-ortega.test.js)
  const checkCase = c => {
    if (!B.isSolved(run(c.start, c.toks))) return false;
    if (c.group === OLL) return B.firstLayerSolved(c.start) && B.yellowUp(c.start) < 4;
    return oriented(c.start) && layerPerm(c.start, 1) === c.top && layerPerm(c.start, -1) === c.bottom;
  };
  for (const c of CASES) if (!checkCase(c)) console.error('2x2 Ortega: case does not check out:', c.title);

  window.PUZZLES.cube2Ortega = {
    ...B,
    id: 'cube2Ortega', name: '2x2', level: 'Advanced', method: 'Ortega',
    subtitle: 'face, OLL, PBL · white bottom',
    notation: B.notation + ' x2 turns the whole cube over (like R, twice), so the bottom comes to the top; the last x2 just turns it back. '
            + 'Headlights: two corners on one side whose stickers match.',
    steps: [{
      group: 'Step 1 · White face', intuitive: true,
      text: 'Solved by feel, no algorithm. Make the white face on the bottom; unlike the beginner method the '
          + 'side colours of the white corners do not have to match yet. That is fixed in step 3, together '
          + 'with the top layer.',
    }],
    CASES, checkCase, layerPerm, oriented,
  };
})();
