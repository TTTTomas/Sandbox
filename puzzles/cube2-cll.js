/* 2x2 CLL plug-in (advanced). Registers window.PUZZLES.cube2CLL.

   CLL solves the whole yellow layer in one algorithm, orientation and
   permutation together: 42 cases. The first layer (white bottom) must be a
   fully solved layer, as in the beginner method.

   The algorithms come from tools/gen-cll-cases.js (a solver in R, U, F that
   keeps the most comfortable of the shortest solutions); some differ from the
   popular CLL lists. Cases are sorted into the 7 orientation shapes (named as
   in the beginner method) plus the 2 cases already oriented, and numbered
   within each shape. Each case is built as the inverse of its algorithm, so the
   algorithm always solves it; the load-time checks (and test/cube2-cll.test.js)
   confirm each one keeps the white layer. */
(function () {
  "use strict";
  const B = window.PUZZLES.cube2;
  const run = (s, toks) => toks.reduce((a, t) => B.applyToken(a, t), s);
  const SOLVED = B.solvedState();

  const CLL_ALGS = [
    "R2 U2 R U2 R2",
    "F R U R' U' F'",
    "F' U F U R U' R'",
    "F' U' F U R U R'",
    "F2 R F2 R2 U2 R F2",
    "R F' U' F R' U' R",
    "R U R' U R U2 R'",
    "R U R' U' F' U' F",
    "R U' R' U' F' U F",
    "R U2 R' U' R U' R'",
    "R' U R F' U F R'",
    "F U2 F' U2 F' R U R'",
    "F' U F R' U2 R' U2 R",
    "R U' R' F U2 F U2 F'",
    "R' U2 R U2 R F' U' F",
    "F U R2 U R2 U F U2 R2",
    "F U' R F' R' U F' U' R",
    "F U' R' U F' R' F U' R",
    "F U2 R' U2 R U2 R U2 F'",
    "F' U' F U' R2 U R' U' R2",
    "F' U2 F U R2 U R U' R2",
    "F' U2 F' U' R U2 R' U F2",
    "F2 U R' U' F2 U' R' U2 R",
    "F2 U' R U2 R' U F U2 F",
    "R F U2 R2 U F R' U2 R",
    "R U' R2 U F' U2 F U R2",
    "R U' R2 U R2 U R2 U' R",
    "R2 U R' U2 R U2 R' U R2",
    "R2 U' F' U2 F U' R2 U R'",
    "F U' R U2 R' U' F2 R U R'",
    "F2 U R U R' U2 F2 R U2 R'",
    "F2 U' R U R' U F2 R U' R'",
    "R F' U R2 U2 F' U R U R2",
    "R U2 R U F' U F R U' R2",
    "R U2 R' F2 U2 R U' R' U' F2",
    "R' F' U' F U' R U R' U R",
    "R2 U' F' U R2 U2 F' R U R'",
    "F' U' F U' R' U R' U' R U' R",
    "F2 U' R U' R' U F2 U R U R'",
    "R U' R U' R U R' U R' U R'",
    "R U' R U' R U' R' U R' U R'",
    "R' U R' U R U' R U F' U F",
  ];

  // Orientation shape of the top layer: for each top corner (going round),
  // which of its stickers is yellow, as 0 (up), 1 or 2 (twisted one way or the
  // other). Compared up to a U turn.
  const RING = [[1,1,1],[1,1,-1],[-1,1,-1],[-1,1,1]];
  const det = (a,b,c) => a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]);
  const dirName = v => (v[0] ? (v[0] > 0 ? '+x' : '-x') : v[1] ? (v[1] > 0 ? '+y' : '-y') : (v[2] > 0 ? '+z' : '-z'));
  const twistOrder = p => {
    const a = [0,p[1],0], b = [p[0],0,0], c = [0,0,p[2]];
    return (det(a,b,c) > 0 ? [a,b,c] : [a,c,b]).map(dirName);
  };
  const shape = s => {
    const t = RING.map(p => { const f = s[p.join(',')], o = twistOrder(p); return o.findIndex(d => f[d] === 'Y'); });
    const rots = [0,1,2,3].map(i => [...t.slice(i), ...t.slice(0, i)].join(''));
    return rots.sort()[0];
  };
  const OLL_NAMES = B.CASES.filter(c => c.group.startsWith('Step 2')).map(c => [shape(c.start), c.title]);
  const SHAPE_DESC = {
    Sune: 'Sune shape: one yellow up.', Antisune: 'Antisune shape: one yellow up (mirror of the Sune).',
    H: 'H shape: no yellow up, two pairs of yellow on opposite sides.',
    Pi: 'Pi shape: no yellow up, one pair of yellow on one side.',
    U: 'U shape: two yellow up side by side, the other two facing the same way.',
    T: 'T shape: two yellow up side by side, the other two facing opposite ways.',
    L: 'L shape: two yellow up, diagonally opposite.',
  };
  const shapeName = s => (OLL_NAMES.find(([k]) => k === shape(s)) || [null, 'Oriented'])[1];

  // Recognition: the two top stickers on each side.
  const OPP = { R:'O', O:'R', G:'B', B:'G' };
  const SIDES = [ ['Front','+z',[[ -1,1,1],[1,1,1]]], ['Right','+x',[[1,1,1],[1,1,-1]]],
                  ['Back','-z',[[1,1,-1],[-1,1,-1]]], ['Left','-x',[[-1,1,-1],[-1,1,1]]] ];
  const sideText = (s, d, ps) => {
    const [a, b] = ps.map(p => s[p.join(',')][d]);
    if (a === 'Y' && b === 'Y') return 'both yellow';
    if (a === 'Y' || b === 'Y') return 'one yellow';
    return a === b ? 'bar' : OPP[a] === b ? 'opposite colours' : 'neighbouring colours';
  };
  const recognise = s => SIDES.map(([name, d, ps]) => `${name}: ${sideText(s, d, ps)}`).join(' · ');

  const ORDER = ['Sune','Antisune','H','Pi','U','T','L','Oriented'];
  const built = CLL_ALGS.map(alg => {
    const toks = B.parseAlg(alg), start = run(SOLVED, B.invertAlg(toks));
    return { alg, toks, start, set: shapeName(start) };
  }).sort((a, b) => ORDER.indexOf(a.set) - ORDER.indexOf(b.set) || a.toks.length - b.toks.length || (a.alg < b.alg ? -1 : 1));
  const counter = {};
  const CASES = built.map((c, i) => {
    const n = counter[c.set] = (counter[c.set] || 0) + 1;
    const title = `${c.set} ${n}`;   // the two oriented cases are renamed below
    const shapeText = c.set === 'Oriented' ? 'Yellow on top.' : SHAPE_DESC[c.set];
    return { ...c, num: i + 1, title, group: c.set === 'Oriented' ? 'Oriented (PLL)' : `${c.set} set`,
             sig: '2x2-cll:' + c.alg, desc: `${shapeText} ${recognise(c.start)}.` };
  });
  // the two oriented cases: name them by their permutation
  for (const c of CASES.filter(c => c.set === 'Oriented')){
    const bars = SIDES.filter(([, d, ps]) => sideText(c.start, d, ps) === 'bar').length;
    c.title = bars ? 'Adjacent swap' : 'Diagonal swap';
  }

  // load-time checks (the same checks run in test/cube2-cll.test.js)
  const checkCase = c => B.firstLayerSolved(c.start) && !B.isSolved(c.start) && B.isSolved(run(c.start, c.toks));
  for (const c of CASES) if (!checkCase(c)) console.error('2x2 CLL: case does not check out:', c.title);

  window.PUZZLES.cube2CLL = {
    ...B,
    id: 'cube2CLL', name: '2x2', level: 'Advanced', method: 'CLL',
    subtitle: 'layer, then CLL · white bottom',
    steps: [{
      group: 'Step 1 · White first layer', intuitive: true,
      text: 'Solved by feel, as in the beginner method: the white face on the bottom with the side colours '
          + 'matching. Then one CLL algorithm solves the yellow layer. Recognise the case by its shape (which '
          + 'yellow stickers face up) and the colours on the sides: a bar is two matching stickers on a side.',
    }],
    CASES, checkCase, shape,
  };
})();
