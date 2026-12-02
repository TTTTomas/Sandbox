/* 2x2 puzzle plug-in: beginner method (layer by layer). Registers window.PUZZLES.cube2.

   A 2x2 turns exactly like the corners of a 3x3, so it reuses the 3x3 move
   engine (puzzles/cube3.js) with a state of only the 8 corners. Held white
   bottom, yellow top, green front.

   Step 1 (white first layer) is intuitive. Step 2 orients the yellow layer
   (7 cases), step 3 permutes it (2 cases). Each case is built as the inverse
   of its algorithm, so the algorithm always solves it; the load-time checks
   (and test/cube2.test.js) confirm each case keeps the white layer and is
   the step it claims to be. */
(function () {
  "use strict";
  const C3 = window.PUZZLES.cube3;
  const isCorner = p => p.every(v => v !== 0);
  const HOMES = C3.HOMES.filter(isCorner);
  const KEYS = HOMES.map(C3.vkey);
  const solvedState = () => { const s = C3.solvedState(), o = {}; for (const k of KEYS) o[k] = s[k]; return o; };
  const SOLVED = solvedState();
  const same = (a, b) => Object.keys(a).every(d => a[d] === b[d]);
  const isSolved = s => KEYS.every(k => same(s[k], SOLVED[k]));
  const TOP = KEYS.filter(k => k.split(',')[1] === '1');
  const BOTTOM = KEYS.filter(k => k.split(',')[1] === '-1');
  const firstLayerSolved = s => BOTTOM.every(k => same(s[k], SOLVED[k]));
  const yellowUp = s => TOP.filter(k => s[k]['+y'] === 'Y').length;
  const run = (s, toks) => toks.reduce((a, t) => C3.applyToken(a, t), s);

  const OLL = 'Step 2 · Orient the yellow layer (OLL)', PBL = 'Step 3 · Permute the yellow layer';
  const DEFS = [
    { group: OLL, title: 'Sune',     alg: "R U R' U R U2 R'",                  desc: 'One yellow up. Hold it front-left-top; the yellow to the front-right on the other corners.' },
    { group: OLL, title: 'Antisune', alg: "R U2 R' U' R U' R'",                desc: 'One yellow up, the others turned the other way (mirror of the Sune).' },
    { group: OLL, title: 'H',        alg: "R2 U2 R U2 R2",                     desc: 'No yellow up; two pairs of yellow facing left and right.' },
    { group: OLL, title: 'Pi',       alg: "F R U R' U' R U R' U' F'",          desc: 'No yellow up; one pair facing left, the other two front and back.' },
    { group: OLL, title: 'U',        alg: "F R U R' U' F'",                    desc: 'Two yellow up side by side; the other two facing the same way (headlights).' },
    { group: OLL, title: 'T',        alg: "R U R' U' R' F R F'",               desc: 'Two yellow up side by side; the other two facing opposite ways.' },
    { group: OLL, title: 'L',        alg: "F R U' R' U' R U R' F'",            desc: 'Two yellow up, diagonally opposite.' },
    { group: PBL, title: 'Adjacent swap', alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
      desc: 'Yellow on top; two corners next to each other need to swap. Hold the matching pair (the "headlights") on the left.' },
    { group: PBL, title: 'Diagonal swap', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
      desc: 'Yellow on top; two diagonally opposite corners need to swap. No headlights anywhere.' },
  ];
  const CASES = DEFS.map((d, i) => {
    const toks = C3.parseAlg(d.alg);
    return { ...d, toks, num: i + 1, sig: '2x2-beginner:' + d.title, start: run(solvedState(), C3.invertAlg(toks)) };
  });
  // load-time checks
  for (const c of CASES){
    const ok = firstLayerSolved(c.start) && isSolved(run(c.start, c.toks))
            && (c.group === OLL ? yellowUp(c.start) < 4 : yellowUp(c.start) === 4 && !isSolved(c.start));
    if (!ok) console.error('2x2: case does not check out:', c.title);
  }

  window.PUZZLES.cube2 = {
    id: 'cube2', model: 'cube2', name: '2x2', level: 'Beginner', method: 'Beginner',
    subtitle: 'layer by layer · white bottom',
    notation: 'Standard notation, held white bottom, green front: R, U, F, L turn that face 90° clockwise '
            + '(looking at it), R′ anticlockwise, R2 a half turn.',
    views: [ { id:'topfront', label:'Top / F-R', x:-30, y:-38 },
             { id:'below',    label:'From below', x: 34, y:-38 } ],
    steps: [{
      group: 'Step 1 · White first layer', intuitive: true,
      text: 'Solved by feel, no algorithm. Build the white face on the bottom one corner at a time, so the '
          + 'side colours of neighbouring white corners match. A corner in the top layer above its spot goes '
          + 'in with R U R′ (repeat until it drops in white-side down).',
    }],
    COLORS: C3.COLORS, HOMES, outerDirs: C3.outerDirs, LAYER: C3.LAYER, vkey: C3.vkey,
    isTracked: () => true,
    solvedState, applyToken: C3.applyToken, parseAlg: C3.parseAlg, invertTok: C3.invertTok, invertAlg: C3.invertAlg,
    isSolved, firstLayerSolved, yellowUp, CASES,
    sideTurns: true,       // a side can be turned by dragging it (Learn mode, for now)
    // the logo: on the white of the white-green-red corner, upright toward its green side
    LOGO: { colours:'GRW', face:'W', up:'G' },
  };
})();
