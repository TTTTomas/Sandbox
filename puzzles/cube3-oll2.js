/* 3x3 2-look OLL plug-in. Registers window.PUZZLES.cube3OLL2.

   Uses the 3x3 engine (puzzles/cube3.js). Held white bottom, yellow top, green
   front, with the first two layers solved (F2L). The yellow layer is oriented
   in two looks: step 1 makes the yellow cross (3 edge cases), step 2 turns
   the corners yellow up (7 cases, the same shapes as the 2x2's OLL, with
   algorithms that keep the 3x3's cross). Each case is built as the inverse of
   its algorithm; the load-time checks (and test/cube3-oll2.test.js) confirm
   each one keeps the first two layers and is the shape it says. */
(function () {
  "use strict";
  const C = window.PUZZLES.cube3;
  const run = (s, toks) => toks.reduce((a, t) => C.applyToken(a, t), s);
  const SOLVED = C.solvedState();
  const same = (a, b) => Object.keys(a).every(d => a[d] === b[d]);

  const EDGES = ['1,1,0', '-1,1,0', '0,1,1', '0,1,-1'];
  const CORNERS = ['1,1,1', '1,1,-1', '-1,1,1', '-1,1,-1'];
  const f2lSolved = s => Object.keys(SOLVED).filter(k => k.split(',')[1] !== '1').every(k => same(s[k], SOLVED[k]));
  // yellow edges up: 'cross', 'line', 'L' or 'dot'
  function edgeShape(s){
    const up = EDGES.filter(k => s[k]['+y'] === 'Y').map(k => k.split(',').map(Number));
    if (up.length === 4) return 'cross';
    if (!up.length) return 'dot';
    if (up.length === 2) return up[0][0] + up[1][0] === 0 && up[0][2] + up[1][2] === 0 ? 'line' : 'L';
    return 'odd';
  }
  const cornersUp = s => CORNERS.filter(k => s[k]['+y'] === 'Y').length;

  const EO = 'Step 1 · Yellow cross (edges)', CO = 'Step 2 · Yellow corners';
  const LINE = "F R U R' U' F'", ELL = "F U R U' R' F'";
  const DEFS = [
    { group: EO, title: 'Line', alg: LINE, edges: 'line',
      desc: 'Two yellow edges up, in a line. Hold the line left to right.' },
    { group: EO, title: 'L',    alg: ELL, edges: 'L',
      desc: 'Two yellow edges up, next to each other. Hold them at the back and on the left.' },
    { group: EO, title: 'Dot',  alg: `${LINE} U2 ${ELL}`, edges: 'dot',
      desc: 'No yellow edges up. The line algorithm makes an L; turn the top (U2) and do the L algorithm.' },
    { group: CO, title: 'Sune',     alg: "R U R' U R U2 R'",            up: 1,
      desc: 'One corner yellow up. Hold it front-left; the front-right corner’s yellow faces the front.' },
    { group: CO, title: 'Antisune', alg: "R U2 R' U' R U' R'",          up: 1,
      desc: 'One corner yellow up. Hold it back-right; the front-left corner’s yellow faces the front.' },
    { group: CO, title: 'H',        alg: "R U R' U R U' R' U R U2 R'",  up: 0,
      desc: 'No corner yellow up; the yellow faces left and right in pairs (headlights on both sides).' },
    { group: CO, title: 'Pi',       alg: "R U2 R2 U' R2 U' R2 U2 R",    up: 0,
      desc: 'No corner yellow up; headlights on the left, the right-hand corners facing front and back.' },
    { group: CO, title: 'U',        alg: "R2 D R' U2 R D' R' U2 R'",    up: 2,
      desc: 'Two corners yellow up at the back; the front two face the front (headlights).' },
    { group: CO, title: 'T',        alg: "R U R D R' U' R D' R2",       up: 2,
      desc: 'Two corners yellow up at the front; the back two face left and right.' },
    { group: CO, title: 'L',        alg: "R' F R B' R' F' R B",         up: 2,
      desc: 'Two corners yellow up, diagonally: front-right and back-left. The front-left corner’s yellow faces the front.' },
  ];

  const CASES = DEFS.map((d, i) => {
    const toks = C.parseAlg(d.alg);
    return { ...d, toks, num: i + 1, sig: '3x3-oll2:' + d.group[5] + ':' + d.title, start: run(SOLVED, C.invertAlg(toks)) };
  });

  // load-time checks (the same checks run in test/cube3-oll2.test.js)
  const isSolved = s => Object.keys(SOLVED).every(k => same(s[k], SOLVED[k]));
  const checkCase = c => f2lSolved(c.start) && isSolved(run(c.start, c.toks))
    && (c.group === EO ? edgeShape(c.start) === c.edges : edgeShape(c.start) === 'cross' && cornersUp(c.start) === c.up);
  for (const c of CASES) if (!checkCase(c)) console.error('3x3 2-look OLL: case does not check out:', c.title);

  window.PUZZLES.cube3OLL2 = {
    ...C,
    id: 'cube3OLL2', name: '3x3', method: '2-look OLL', subtitle: 'yellow cross, then corners · white bottom',
    notation: 'Standard notation, held white bottom, green front: R, U, F, D, B turn that face 90° clockwise '
            + '(looking at it), R′ anticlockwise, R2 a half turn.',
    views: [ { id:'top',   label:'Top / F-R',  x:-30, y:-38 },
             { id:'above', label:'From above', x:-62, y:-30 } ],
    isTracked: () => true,             // every piece in colour: the whole yellow layer matters
    steps: [{
      group: 'Before · First two layers', intuitive: true,
      text: 'Solve the white cross and the first two layers first (see F2L), white on the bottom. Then turn '
          + 'the yellow layer yellow-up in two looks: first the edges (the yellow cross), then the corners.',
    }],
    CASES, checkCase, edgeShape, cornersUp, f2lSolved,
  };
})();
