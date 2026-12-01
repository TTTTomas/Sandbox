/* Skewb beginner plug-in: the 4-step method from speedcube.com.au
   ("How to solve a Skewb in 4 Steps"). Registers window.PUZZLES.skewbBeginner.

   Uses the Skewb engine (puzzles/skewb.js) with the guide's own moves:
   R↓ L↓ R↑ L↑ are the guide's arrows on the two top-front corners, and
   turn→ / turn← turn the whole puzzle about the vertical axis.

   Every step's algorithm is the guide's 4-turn trigger (R↓ L↓ R↑ L↑) and
   puzzle turns. Each case is built backwards from the position the guide says
   the step ends in, and checked below when the page loads. */
(function () {
  "use strict";
  const S = window.PUZZLES.skewb;

  // How the guide holds the puzzle (direction -> colour).
  // Steps 2-3: white bottom, green front (orange right, red left, blue back).
  const WHITE_DOWN = { '+y':'Y', '-y':'W', '+z':'G', '-z':'B', '+x':'O', '-x':'R' };
  // Step 4: yellow left, white right; blue front, red top (as in the guide's picture).
  const STEP4 = { '+y':'R', '-y':'O', '+z':'B', '-z':'G', '+x':'W', '-x':'Y' };

  const TRIGGER = "R↓ L↓ R↑ L↑";
  const run = (st, toks) => toks.reduce((a, t) => S.applyToken(a, t), st);
  const toks = alg => S.parseAlg(alg);
  const centre = (st, d) => st[{ '+x':'1,0,0','-x':'-1,0,0','+y':'0,1,0','-y':'0,-1,0','+z':'0,0,1','-z':'0,0,-1' }[d]][d];
  const DIRS = ['+x','-x','+y','-y','+z','-z'];
  const dirVec = d => ({ '+x':[1,0,0], '-x':[-1,0,0], '+y':[0,1,0], '-y':[0,-1,0], '+z':[0,0,1], '-z':[0,0,-1] })[d];
  const cornerKeys = S.HOMES.filter(p => S.isCorner(p)).map(S.vkey);
  const cornersMatch = (st, ref) => cornerKeys.every(k => S.sameFaces(st[k], ref[k]));
  const solvedCentres = (st, hold) => DIRS.filter(d => centre(st, d) === hold[d]);

  // A case whose algorithm ends with the puzzle solved (turned as the algorithm turns it).
  function solvingCase(def){
    const t = toks(def.alg);
    const end = run(S.solvedState(def.hold), t.filter(x => x.startsWith('turn')));
    return { ...def, toks:t, start: run(end, S.invertAlg(t)) };
  }

  const step4b = solvingCase({
    group: 'Step 4 · Complete the last centres', title: '4b · Three centres to cycle',
    alg: `${TRIGGER} turn→ turn→ ${TRIGGER}`, hold: STEP4,
    desc: 'Hold white and yellow on the left and right, a solved centre at the bottom, and the top centre matching the front corners. Cycles three centres.',
  });

  // Undo an algorithm's whole-puzzle turns, to compare the end with the hold.
  const unturn = (st, t) => run(st, S.invertAlg(t.filter(x => x.startsWith('turn'))));

  // 4a: four unsolved side centres (white and yellow solved). Skewb centres only
  // ever move in even permutations, so with white and yellow in place the four
  // side centres are two swapped pairs. Keep the one the guide describes: after
  // the algorithm, exactly three centres are solved (then regrip and do 4b).
  const step4a = (() => {
    const alg = `${TRIGGER} turn→ turn→ ${TRIGGER}`, t = toks(alg);
    const sides = ['+y','-y','+z','-z'];
    const pairings = [[[0,1],[2,3]], [[0,2],[1,3]], [[0,3],[1,2]]];
    for (const pairs of pairings){
      const start = S.solvedState(STEP4);
      for (const [a, b] of pairs){
        const ka = S.vkey(dirVec(sides[a])), kb = S.vkey(dirVec(sides[b]));
        start[ka] = { [sides[a]]: STEP4[sides[b]] };
        start[kb] = { [sides[b]]: STEP4[sides[a]] };
      }
      const back = unturn(run(start, t), t);
      if (cornersMatch(back, S.solvedState(STEP4)) && solvedCentres(back, STEP4).length === 3)
        return { group: step4b.group, title: '4a · Four unsolved centres', alg, toks:t, hold: STEP4, start, partial: true,
                 desc: 'Four side centres unsolved: hold white and yellow on the left and right. Afterwards three centres are solved; regrip and continue with 4b.' };
    }
    console.error('Skewb beginner: no 4a position found');
    return null;
  })();

  const CASES = [
    solvingCase({ group: 'Step 2 · Orient the yellow corners', title: '2a · No yellow corners up',
      alg: TRIGGER, hold: WHITE_DOWN, dim: 'centres',
      desc: 'White at the bottom, no yellow corner facing up. One trigger orients all four.' }),
    solvingCase({ group: 'Step 2 · Orient the yellow corners', title: '2b · Two yellow corners up',
      alg: `${TRIGGER} turn→ ${TRIGGER}`, hold: WHITE_DOWN, dim: 'centres',
      desc: 'White at the bottom, two yellow corners facing up. Trigger, turn the puzzle, trigger again.' }),
    solvingCase({ group: 'Step 3 · Yellow centre in place', title: '3 · Yellow centre at the back',
      alg: `${TRIGGER} turn→ turn→ ${TRIGGER}`, hold: WHITE_DOWN,
      desc: 'White at the bottom, yellow corners on top, yellow centre at the back.' }),
    step4a,
    step4b,
  ].filter(Boolean);
  CASES.forEach((c, i) => { c.num = i + 1; c.sig = 'skewb-beginner:' + c.title; });

  // load-time checks (the same checks run in test/skewb-beginner.test.js)
  const checkCase = c => {
    const end = run(c.start, c.toks);
    if (!c.partial) return S.isSolvedAnyHold(end);
    const back = unturn(end, c.toks);
    return cornersMatch(back, S.solvedState(c.hold)) && solvedCentres(back, c.hold).length === 3;
  };
  for (const c of CASES) if (!checkCase(c)) console.error('Skewb beginner: case does not check out:', c.title);

  window.PUZZLES.skewbBeginner = {
    ...S,
    id: 'skewbBeginner', model: 'skewb', name: 'Skewb', level: 'Beginner', method: 'Beginner',
    subtitle: '4-step method · white bottom',
    notation: 'The guide’s arrows, puzzle held face-on: R↓ turns the top-front-right corner (front moves '
            + 'to the right), L↓ the top-front-left corner (front moves to the left); R↑ and L↑ turn them back. '
            + 'turn→ turns the whole puzzle so the front goes to the right.',
    views: [ { id:'guide', label:'Guide view', x:-24, y:30 },
             { id:'below', label:'From below', x: 30, y:30 } ],
    steps: [{
      group: 'Step 1 · White first layer', intuitive: true,
      text: 'Solved by feel, no algorithm. Keep the white centre on top and bring the four white corners '
          + 'around it one at a time: move a corner into the bottom layer, twist it so white faces the side '
          + 'you need, then turn it up into place without disturbing the corners already solved. The side '
          + 'colours of the corners must match each other. Then turn the puzzle over: white at the bottom.',
    }],
    CASES, checkCase, TRIGGER, holds: { WHITE_DOWN, STEP4 },
  };
})();
